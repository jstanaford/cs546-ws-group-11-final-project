import {ObjectId} from 'mongodb';
import {requests, loans, equipment, categories} from '../config/mongoCollections.js';
import * as helpers from '../helpers/validation.js';
import {nextAvailableState, runLoanOperation, undoWaitlistOffer, updateCurrent} from './loans.js';

// Creates a new request for user, either checkout or renewal.
// When an offer from the waitlist is accepted then a request is created with fromWaitlist set to true.
export const createRequest = async (type, userId, equipmentId, loanType, fromWaitlist) => {
  type = helpers.checkString(type, 'type');
  type = helpers.checkEnum(type, 'type', helpers.ENUMS.requestType);
  userId = helpers.checkId(userId);
  equipmentId = helpers.checkId(equipmentId);

  loanType = helpers.checkEnum(loanType, 'loanType', helpers.ENUMS.loanType);
  if (fromWaitlist === undefined || typeof fromWaitlist !== 'boolean') {
    throw 'Error: fromWaitlist has to be provided and of type boolean';
  }

  let loanId = null;

  const equipmentCollection = await equipment();
  let equip = await equipmentCollection.findOne({_id: equipmentId});
  if (!equip) {
    throw 'Error: equipment could not be found';
  }

  const requestCollection = await requests();

  const requestExists = await requestCollection.findOne({
    userId: userId,
    equipmentId: equipmentId,
    type: type,
    status: 'pending'
  });

  if (requestExists) {
    throw 'Error: a pending request of this type already exists for this user and equipment';
  }

  if (type === 'renewal') {
    const loanCollection = await loans();
    let loan = await loanCollection.findOne({
      userId: userId,
      equipmentId: equipmentId,
      status: 'active'
    });
    if (!loan) {
      throw 'Error: loan could not be found';
    }
    // If renewal the loan type should match the loan type of the active loan
    if (loan.loanType !== loanType) {
      throw 'Error: loan type does not match the loan type of the active loan';
    }
    // Can't renew an equipment that is not currently checked out
    if (equip.status !== 'checkedOut') {
      throw 'Error: equipment is not currently checked out so cannot be renewed';
    }
    // Check for the renewal limit of the equipment category
    if (await renewalLimitReached(loan._id)) {
      throw "Error: this loan cannot be renewed because it has reached it's renewal limit";
    }
    // Check if the user has any overdue loans
    if ((await overdueLoans(userId)).length > 0) {
      throw 'Error: user has overdue loans and cannot renew this loan';
    }
    loanId = loan._id;
  }

  if (type === 'checkout') {
    const overdue = await overdueLoans(userId);
    //added to make sure to block overdue users from making a checkout request
    if (overdue.length > 0) {
      throw 'You have an overdue loan and cannot submit a new checkout request.';
    }
    if (fromWaitlist) {
      if (equip.status !== 'onOffer' || !equip.currentWaitlistEntryId) {
        throw 'Error: this waitlist offer is no longer available';
      }
    } else {
      if (equip.status !== 'available') {
        throw 'Error: equipment is not available';
      }
    }
  }

  const newRequest = {
    type: type,
    userId: userId,
    equipmentId: equipmentId,
    loanId: loanId,
    loanType: loanType,
    status: 'pending',
    fromWaitlist: fromWaitlist,
    termsAcceptedAt: new Date(),
    requestedAt: new Date(),
    decidedAt: null,
    decidedBy: null,
    denialReason: null
  };

  const insertInfo = await requestCollection.insertOne(newRequest);
  if (!insertInfo.acknowledged || !insertInfo.insertedId) {
    throw 'Error: could not create the request';
  }

  let insertedRequest = await requestCollection.findOne({_id: insertInfo.insertedId});
  if (!insertedRequest) {
    throw 'Error: request was created but could not be found after';
  }

  return insertedRequest;
};

// Retrieves a request by its id
export const getRequestById = async (id) => {
  let requestId = helpers.checkId(id);

  const requestCollection = await requests();
  let request = await requestCollection.findOne({_id: requestId});
  if (!request) {
    throw 'Error: no request with that id';
  }
  return request;
};

// Retrieves all requests in the system
export const getAllRequests = async () => {
  const requestCollection = await requests();
  return await requestCollection.find({}).toArray();
};

// Retrieves all pending requests for a specific user
export const getUserPendingRequests = async (userId) => {
  userId = helpers.checkId(userId);

  const requestCollection = await requests();
  const equipmentCollection = await equipment();

  // Gets all the pending request for a specific user
  let pendingRequests = await requestCollection.find({userId: userId, status: 'pending'}).toArray();

  let requestsWithEquip = [];

  // Have each request be attached with the equipment that it is requesting for
  for (let request of pendingRequests) {
    let equipment = await equipmentCollection.findOne({_id: request.equipmentId});
    let equipmentItem = withSpecifications(equipment);
    requestsWithEquip.push({
      ...request,
      equipment: equipmentItem,
      requestedAt: formatDateTime(request.requestedAt)
    });
  }

  return requestsWithEquip;
};

// Hands an item that is held for an accepted waitlist offer to the next person, or frees it
export const releaseOfferedItem = async (request) => {
  const inventory = await equipment();
  const item = await inventory.findOne({
    _id: request.equipmentId,
    status: 'onOffer',
    currentWaitlistEntryId: {$ne: null}
  });
  if (!item) return;
  const now = new Date();
  const next = await nextAvailableState(item, now);
  try {
    await updateCurrent(
      inventory,
      {_id: item._id, status: 'onOffer', currentWaitlistEntryId: item.currentWaitlistEntryId},
      {$set: next},
      'This waitlist offer changed before it could be released.'
    );
  } catch (error) {
    await undoWaitlistOffer(next, now);
    throw error;
  }
};

// Cancels a pending request, user does this from their dashboard
export const cancelRequest = (requestId, userId) => {
  requestId = helpers.checkId(requestId);
  userId = helpers.checkId(userId);

  return runLoanOperation(async () => {
    const requestCollection = await requests();

    // Update the status to cancelled
    const cancelledRequest = await requestCollection.findOneAndUpdate(
      {
        _id: new ObjectId(requestId),
        userId: new ObjectId(userId),
        status: 'pending'
      },
      {$set: {status: 'cancelled'}},
      {returnDocument: 'after'}
    );

    if (!cancelledRequest) {
      throw 'Error: request could not be found or could not be cancelled';
    }

    if (cancelledRequest.type === 'checkout' && cancelledRequest.fromWaitlist === true) {
      try {
        await releaseOfferedItem(cancelledRequest);
      } catch (error) {
        await requestCollection.updateOne(
          {_id: cancelledRequest._id, status: 'cancelled'},
          {$set: {status: 'pending'}}
        );
        throw error;
      }
    }

    return cancelledRequest;
  });
};

// Retrieves the checkout history for a specific user
export const getCheckoutHistory = async (userId) => {
  userId = helpers.checkId(userId);

  const loanCollection = await loans();
  const equipmentCollection = await equipment();
  const requestCollection = await requests();
  const loanHistory = await loanCollection.find({userId: userId}).sort({issuedAt: -1}).toArray();
  if (!loanHistory) {
    throw 'Error: could not retrieve loan history';
  }
  let loansWithEquipment = [];
  for (let loan of loanHistory) {
    const equipment = await equipmentCollection.findOne({_id: loan.equipmentId});
    if (!equipment) {
      throw 'Error: could not find equipment';
    }

    let equipmentItem = withSpecifications(equipment);
    let request = null;

    if (loan.requestId) {
      request = await requestCollection.findOne({_id: loan.requestId});
    }
    loansWithEquipment.push({
      ...loan,
      equipment: equipmentItem,
      type: request ? request.type : 'Walk-up',
      returnedAt: loan.returnedAt ? formatDateTime(loan.returnedAt) : 'Not yet returned',
      requestedAt: request ? formatDateTime(request.requestedAt) : 'No request was made (walk-up)'
    });
  }

  return loansWithEquipment;
};

// Retrieves all active loans for a specific user
export const getActiveLoans = async (userId) => {
  userId = helpers.checkId(userId);
  let activeLoans = (await getCheckoutHistory(userId)).filter((loan) => loan.status === 'active');

  return activeLoans;
};

// Retrieves all overdue loans for a specific user
export const overdueLoans = async (userId) => {
  userId = helpers.checkId(userId);
  let activeLoans = await getActiveLoans(userId);
  let overdueLoans = activeLoans.filter((loan) => loan.dueDate && loan.dueDate < new Date());

  return overdueLoans;
};

// Checks to see if a loan has reached its renewal limit
export const renewalLimitReached = async (loanId) => {
  loanId = helpers.checkId(loanId);

  const loanCollection = await loans();
  let loan = await loanCollection.findOne({_id: loanId});
  if (!loan) {
    throw 'Error: could not find loan';
  }

  const equipmentCollection = await equipment();
  let equip = await equipmentCollection.findOne({_id: loan.equipmentId});
  if (!equip) {
    throw 'Error: could not find equipment';
  }

  const categoryCollection = await categories();
  let category = await categoryCollection.findOne({_id: new ObjectId(equip.categoryId)});
  if (!category) {
    throw 'Error: could not find category';
  }

  let renewLimReach = false;
  if (loan.renewals.length >= category.renewalLimit) {
    renewLimReach = true;
  }
  return renewLimReach;
};

// Retrieves all active loans with their renewal status associated
export const getActiveLoansWithRenewalStatus = async (userId) => {
  userId = helpers.checkId(userId);
  let activeLoans = await getActiveLoans(userId);

  let loansWithRenewalStatus = [];

  const requestCollection = await requests();

  for (let loan of activeLoans) {
    let renewLimReach = await renewalLimitReached(loan._id);

    let pendingRenewal = await requestCollection.findOne({
      loanId: loan._id,
      type: 'renewal',
      status: 'pending'
    });

    loansWithRenewalStatus.push({
      ...loan,
      dueDate: loan.dueDate ? formatDateTime(loan.dueDate) : 'No due date',
      renewalAvailable: !renewLimReach && !pendingRenewal,
      renewalPending: pendingRenewal !== null,
      isShortTerm: loan.loanType === 'shortTerm'
    });
  }

  return loansWithRenewalStatus;
};

export const getUserApprovedRequests = async (userId) => {
  userId = helpers.checkId(userId);

  const requestCollection = await requests();
  const equipmentCollection = await equipment();
  const approvedRequests = await requestCollection
    .find({userId: userId, status: 'approved', type: 'checkout'})
    .toArray();

  let requestsWithEquipment = [];

  for (let request of approvedRequests) {
    const equipment = await equipmentCollection.findOne({_id: request.equipmentId});
    let equipmentItem = withSpecifications(equipment);
    requestsWithEquipment.push({
      ...request,
      equipment: equipmentItem,
      requestedAt: formatDateTime(request.requestedAt),
      decidedAt: request.decidedAt ? formatDateTime(request.decidedAt) : 'Not yet approved'
    });
  }

  return requestsWithEquipment;
};

export const withSpecifications = (equipment) => {
  if (!equipment) {
    throw 'Error: no equipment';
  }
  return {
    ...equipment,
    hasSpecifications: equipment.specifications && Object.keys(equipment.specifications).length > 0
  };
};

export const formatDateTime = (date) => {
  if (!date) {
    throw 'Error: date not provided';
  }
  let day = String(date.getDate()).padStart(2, '0');
  let month = String(date.getMonth() + 1).padStart(2, '0');
  let year = date.getFullYear();

  return year + '-' + month + '-' + day;
};
