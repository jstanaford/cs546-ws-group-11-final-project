import {ObjectId} from 'mongodb';
import {equipment, loans, requests} from '../config/mongoCollections.js';
import {checkEnum, checkId, checkString, ENUMS, sanitize} from '../helpers/validation.js';
import {
  checkBorrowingPolicy,
  extendDueDate,
  getBorrowerAndItemStages,
  getLoanCategory,
  insertLoan,
  nextAvailableState,
  updateCurrent,
  runLoanOperation,
  undoWaitlistOffer
} from './loans.js';
import {createApprovalNotifications} from './notifications.js';
import {releaseOfferedItem} from './requests.js';

export const getRequestQueue = async () => {
  const collection = await requests();
  return collection
    .aggregate([
      {$match: {$or: [{status: 'pending'}, {status: 'approved', type: 'checkout'}]}},
      {$sort: {requestedAt: 1, _id: 1}},
      ...getBorrowerAndItemStages()
    ])
    .toArray();
};

const withRequest = (requestId, status, operation) => {
  const filter = {_id: checkId(requestId, 'request'), status};
  return runLoanOperation(async () => {
    const collection = await requests();
    const request = await collection.findOne(filter);
    if (!request) throw 'This request is no longer in the expected state.';
    return operation(request, (changes) =>
      updateCurrent(collection, filter, {$set: changes}, 'This request has already changed.')
    );
  });
};

const approveRenewal = async (request, item, category, adminId, now) => {
  const collection = await loans();
  const filter = {
    _id: request.loanId,
    equipmentId: item._id,
    userId: request.userId,
    status: 'active',
    loanType: 'shortTerm',
    dueDate: {$type: 'date', $gte: now}
  };
  const loan = await collection.findOne(filter);
  if (!loan) throw 'This loan is no longer eligible for renewal.';
  if ((loan.renewals?.length ?? 0) >= category.renewalLimit) {
    throw 'The renewal limit for this loan has been reached.';
  }
  const newDueDate = extendDueDate(loan.dueDate, category);
  await updateCurrent(
    collection,
    {...filter, dueDate: loan.dueDate, 'renewals.requestId': {$ne: request._id}},
    {
      $set: {dueDate: newDueDate},
      $push: {
        renewals: {
          _id: new ObjectId(),
          requestId: request._id,
          previousDueDate: loan.dueDate,
          newDueDate,
          approvedBy: adminId,
          approvedAt: now
        }
      }
    },
    'This loan can no longer be renewed.'
  );
};

export const approveRequest = (requestId, adminId) => {
  adminId = checkId(adminId, 'administrator');
  return withRequest(requestId, 'pending', async (request, changeRequest) => {
    const now = new Date();
    const inventory = await equipment();
    const item = await inventory.findOne({_id: request.equipmentId});
    if (!item) throw 'The equipment record no longer exists.';
    const category = await getLoanCategory(item);

    const decision = {status: 'approved', decidedAt: now, decidedBy: adminId};
    if (request.type === 'renewal') {
      await changeRequest(decision);
      try {
        await approveRenewal(request, item, category, adminId, now);
      } catch (error) {
        await restoreApproval(request, decision);
        throw error;
      }
    } 
    else {
      checkEnum(request.type, 'request type', ['checkout']);
      await checkBorrowingPolicy(request.userId, category, now);
      const fromWaitlist = request.fromWaitlist === true;
      let claim = {status: 'available'};
      if (fromWaitlist) {
        if (!item.currentWaitlistEntryId) {
          throw 'This waitlist offer is no longer available.';
        }
        claim = {
          status: 'onOffer',
          currentWaitlistEntryId: item.currentWaitlistEntryId
        };
      }
      await updateCurrent(
        inventory,
        {_id: item._id, ...claim, condition: {$ne: 'damaged'}},
        {
          $set: {
            status: 'reserved',
            currentRequestId: request._id,
            currentWaitlistEntryId: null
          }
        },
        fromWaitlist
          ? 'This waitlist offer is no longer available.'
          : 'This equipment is no longer available.'
      );

      try {
        await changeRequest(decision);
      } 
      catch (error) {
        await updateCurrent(
          inventory,
          {_id: item._id, ...reservedFor(request)},
          {
            $set: {
              status: item.status,
              currentRequestId: item.currentRequestId ?? null,
              currentWaitlistEntryId: item.currentWaitlistEntryId ?? null
            }
          },
          'The reservation changed before it could be undone.'
        );
        throw error;
      }
    }

    try {
      await createApprovalNotifications(request._id, item.assetTag, now);
    } catch (error) {
      console.error('Could not send the approval notification:', error);
    }
  });
};

const restoreApproval = async (request, decision) => {
  const collection = await requests();
  await updateCurrent(
    collection,
    {_id: request._id, ...decision},
    {
      $set: {
        status: 'pending',
        decidedAt: request.decidedAt ?? null,
        decidedBy: request.decidedBy ?? null
      }
    },
    'The decision changed before it could be undone.'
  );
};

export const denyRequest = (requestId, adminId, reason) => {
  adminId = checkId(adminId, 'administrator');
  reason = checkString(reason, 'denial reason');
  if (reason.length > 500) {
    throw 'Denial reasons must be 500 characters or fewer.';
  }
  return withRequest(requestId, 'pending', async (request, changeRequest) => {
    await changeRequest({
      status: 'denied',
      denialReason: sanitize(reason),
      decidedAt: new Date(),
      decidedBy: adminId
    });
    if (request.type !== 'checkout' || request.fromWaitlist !== true) {
      return;
    }
    try {
      await releaseOfferedItem(request);
    } catch (error) {
      const collection = await requests();
      await updateCurrent(
        collection,
        {_id: request._id, status: 'denied'},
        {
          $set: {
            status: 'pending',
            denialReason: request.denialReason ?? null,
            decidedAt: request.decidedAt ?? null,
            decidedBy: request.decidedBy ?? null
          }
        },
        'The denial changed before it could be undone.'
      );
      throw error;
    }
  });
};

const reservedFor = (request) => ({status: 'reserved', currentRequestId: request._id});

export const issueRequest = (requestId, adminId) => {
  adminId = checkId(adminId, 'administrator');
  return withRequest(requestId, 'approved', async (request, changeRequest) => {
    checkEnum(request.type, 'request type', ['checkout']);
    const loanType = checkEnum(request.loanType, 'loan type', ENUMS.loanType);
    const inventory = await equipment();
    const reservation = {...reservedFor(request), condition: {$ne: 'damaged'}};
    const item = await inventory.findOne({_id: request.equipmentId, ...reservation});
    if (!item) throw 'The equipment is no longer reserved for this request.';
    const loan = await insertLoan({
      item,
      userId: request.userId,
      requestId: request._id,
      loanType,
      adminId,
      reservation,
      finishIssue: () => changeRequest({status: 'issued'}),
      now: new Date()
    });
    return loan;
  });
};

export const releaseRequest = (requestId) =>
  withRequest(requestId, 'approved', async (request, changeRequest) => {
    checkEnum(request.type, 'request type', ['checkout']);
    const inventory = await equipment();
    const filter = {_id: request.equipmentId, ...reservedFor(request)};
    const item = await inventory.findOne(filter);
    if (!item) throw 'The equipment is no longer reserved for this request.';
    const now = new Date();
    await changeRequest({status: 'released'});
    try {
      const next = await nextAvailableState(item, now);
      try {
        await updateCurrent(
          inventory,
          filter,
          {$set: {...next, currentRequestId: null}},
          'The equipment is no longer reserved for this request.'
        );
      } catch (error) {
        await undoWaitlistOffer(next, now);
        throw error;
      }
    } catch (error) {
      const collection = await requests();
      await updateCurrent(
        collection,
        {_id: request._id, status: 'released'},
        {$set: {status: 'approved'}},
        'The release changed before it could be undone.'
      );
      throw error;
    }
  });
