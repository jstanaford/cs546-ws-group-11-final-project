import {ObjectId} from 'mongodb';
import {categories, equipment, loans, users, waitlistEntries} from '../config/mongoCollections.js';
import {checkEnum, checkId, checkOptionalString, ENUMS, sanitize} from '../helpers/validation.js';

const DAY = 86400000;
const HOUR = 3600000;
const availableItem = {status: 'available', condition: {$ne: 'damaged'}};

// Serialize Part E writes in this app process. Database filters still guard item ownership.
let lastOperation = Promise.resolve();
export const runLoanOperation = (work) => {
  const result = lastOperation.then(work);
  lastOperation = result.catch(() => {});
  return result;
};

export const updateCurrent = async (collection, filter, update, message) => {
  const result = await collection.updateOne(filter, update);
  if (result.matchedCount !== 1) throw message;
};

const overdueFilter = (now) => ({status: 'active', dueDate: {$type: 'date', $lt: now}});

export const userHasOverdueLoan = async (userId, {now = new Date()} = {}) => {
  const collection = await loans();
  return Boolean(
    await collection.findOne(
      {
        userId: checkId(userId, 'borrower'),
        ...overdueFilter(now)
      },
      {projection: {_id: 1}}
    )
  );
};

export const getLoanCategory = async (item) => {
  const collection = await categories();
  const category = await collection.findOne({_id: item.categoryId});
  if (!category) throw 'This item has no loan policy.';
  return category;
};

export const checkBorrowingPolicy = async (userId, category, now) => {
  const userCollection = await users();
  if (!(await userCollection.findOne({_id: userId, isActive: true}, {projection: {_id: 1}}))) {
    throw 'The borrower account is unavailable.';
  }
  if (await userHasOverdueLoan(userId, {now})) {
    throw 'This borrower has an overdue loan and cannot borrow another item.';
  }
  if (!Number.isInteger(category.maxConcurrentPerUser) || category.maxConcurrentPerUser < 1) {
    throw 'This category has an invalid borrowing limit.';
  }
  const collection = await loans();
  const held = await collection
    .aggregate([
      {$match: {userId, status: 'active'}},
      {$lookup: {from: 'equipment', localField: 'equipmentId', foreignField: '_id', as: 'item'}},
      {$match: {'item.categoryId': category._id}},
      {$count: 'total'}
    ])
    .next();
  if ((held?.total ?? 0) >= category.maxConcurrentPerUser) {
    throw 'This borrower has reached the limit for this equipment category.';
  }
};

export const extendDueDate = (date, category) => {
  if (!Number.isInteger(category.loanPeriodDays) || category.loanPeriodDays < 1) {
    throw 'This category has an invalid loan period.';
  }
  return new Date(date.getTime() + category.loanPeriodDays * DAY);
};

export const insertLoan = async ({
  item,
  userId,
  requestId,
  loanType,
  adminId,
  reservation,
  finishIssue,
  now
}) => {
  const category = await getLoanCategory(item);
  await checkBorrowingPolicy(userId, category, now);
  const loan = {
    _id: new ObjectId(),
    equipmentId: item._id,
    userId,
    requestId,
    loanType,
    issuedAt: now,
    issuedBy: adminId,
    dueDate: loanType === 'shortTerm' ? extendDueDate(now, category) : null,
    renewals: [],
    status: 'active',
    returnedAt: null,
    returnedBy: null,
    returnCondition: null,
    returnNote: null
  };
  const inventory = await equipment();
  const collection = await loans();
  await updateCurrent(
    inventory,
    {_id: item._id, ...reservation},
    {
      $set: {
        status: 'checkedOut',
        currentLoanId: loan._id,
        currentRequestId: null,
        currentWaitlistEntryId: null
      }
    },
    'This item is no longer ready to issue.'
  );
  try {
    await collection.insertOne(loan);
    if (finishIssue) await finishIssue();
  } catch (error) {
    await collection.deleteOne({_id: loan._id, status: 'active'});
    await restoreLoanItem(inventory, item, loan._id);
    throw error;
  }
  return loan;
};

const restoreLoanItem = (inventory, item, loanId) =>
  updateCurrent(
    inventory,
    {_id: item._id, status: 'checkedOut', currentLoanId: loanId},
    {
      $set: {
        status: item.status,
        currentLoanId: item.currentLoanId ?? null,
        currentRequestId: item.currentRequestId ?? null,
        currentWaitlistEntryId: item.currentWaitlistEntryId ?? null
      }
    },
    'The equipment changed before checkout could be undone.'
  );

export const createLoan = (userId, equipmentId, loanType, adminId) => {
  userId = checkId(userId, 'borrower');
  equipmentId = checkId(equipmentId, 'equipment');
  loanType = checkEnum(loanType, 'loan type', ENUMS.loanType);
  adminId = checkId(adminId, 'administrator');

  return runLoanOperation(async () => {
    const inventory = await equipment();
    const item = await inventory.findOne({_id: equipmentId, ...availableItem});
    if (!item) throw 'This equipment is no longer available.';
    return insertLoan({
      item,
      userId,
      requestId: null,
      loanType,
      adminId,
      reservation: availableItem,
      now: new Date()
    });
  });
};

export const getWalkUpOptions = async () => {
  const userCollection = await users();
  const inventory = await equipment();
  const [borrowers, items] = await Promise.all([
    userCollection
      .find({isActive: true}, {projection: {firstName: 1, lastName: 1, email: 1}})
      .sort({lastName: 1, firstName: 1})
      .toArray(),
    inventory
      .find(availableItem, {projection: {name: 1, assetTag: 1}})
      .sort({name: 1})
      .toArray()
  ]);
  return {borrowers, items};
};

export const getBorrowerAndItemStages = () => [
  {
    $lookup: {
      from: 'users',
      localField: 'userId',
      foreignField: '_id',
      as: 'borrower',
      pipeline: [{$project: {firstName: 1, lastName: 1, email: 1}}]
    }
  },
  {
    $lookup: {
      from: 'equipment',
      localField: 'equipmentId',
      foreignField: '_id',
      as: 'item',
      pipeline: [{$project: {name: 1, assetTag: 1, condition: 1}}]
    }
  },
  {$set: {borrower: {$first: '$borrower'}, item: {$first: '$item'}}}
];

export const getActiveLoans = async () => {
  const collection = await loans();
  return collection
    .aggregate([
      {$match: {status: 'active'}},
      {$sort: {issuedAt: -1, _id: 1}},
      ...getBorrowerAndItemStages()
    ])
    .toArray();
};

export const getOverdueLoans = async (search = '') => {
  const now = new Date();
  const term = checkOptionalString(search, 'search').toLowerCase();
  if (term.length > 100) throw 'Search must be 100 characters or fewer.';
  const collection = await loans();
  const entries = await collection
    .aggregate([
      {$match: overdueFilter(now)},
      {$sort: {dueDate: 1, _id: 1}},
      ...getBorrowerAndItemStages()
    ])
    .toArray();
  return entries
    .filter(
      ({borrower, item}) =>
        !term ||
        [
          borrower && `${borrower.firstName} ${borrower.lastName}`,
          borrower?.email,
          item?.name,
          item?.assetTag
        ].some((value) => value?.toLowerCase().includes(term))
    )
    .map((loan) => ({...loan, daysOverdue: Math.ceil((now - loan.dueDate) / DAY)}));
};

export const nextAvailableState = async (item, now) => {
  if (item.condition === 'damaged') {
    return {status: 'outOfService', currentWaitlistEntryId: null};
  }
  const queue = await waitlistEntries();
  const next = await queue.findOne(
    {equipmentId: item._id, status: 'waiting'},
    {sort: {joinedAt: 1, _id: 1}}
  );
  if (!next) return {status: 'available', currentWaitlistEntryId: null};

  const category = await getLoanCategory(item);
  if (!Number.isFinite(category.waitlistOfferHours) || category.waitlistOfferHours <= 0) {
    throw 'This category has an invalid waitlist offer window.';
  }
  await updateCurrent(
    queue,
    {_id: next._id, status: 'waiting'},
    {
      $set: {
        status: 'offered',
        offeredAt: now,
        offerExpiresAt: new Date(now.getTime() + category.waitlistOfferHours * HOUR),
        resolvedAt: null
      }
    },
    'The waitlist changed. Please try again.'
  );
  return {status: 'onOffer', currentWaitlistEntryId: next._id};
};

export const undoWaitlistOffer = async (state, offeredAt) => {
  if (!state.currentWaitlistEntryId) return;
  const queue = await waitlistEntries();
  await queue.updateOne(
    {_id: state.currentWaitlistEntryId, status: 'offered', offeredAt},
    {$set: {status: 'waiting', offeredAt: null, offerExpiresAt: null, resolvedAt: null}}
  );
};

export const processReturn = (loanId, condition, note, adminId) => {
  loanId = checkId(loanId, 'loan');
  adminId = checkId(adminId, 'administrator');
  condition = checkEnum(condition, 'return condition', ENUMS.condition);
  note = checkOptionalString(note, 'return note');
  if (note.length > 500) throw 'Return notes must be 500 characters or fewer.';
  note = sanitize(note);

  return runLoanOperation(async () => {
    const now = new Date();
    const collection = await loans();
    const inventory = await equipment();
    const loan = await collection.findOne({_id: loanId, status: 'active'});
    if (!loan) throw 'This loan has already been returned or does not exist.';
    const itemFilter = {_id: loan.equipmentId, status: 'checkedOut', currentLoanId: loanId};
    const item = await inventory.findOne(itemFilter);
    if (!item) throw 'The item is no longer assigned to this loan.';

    const record = {condition, note, recordedBy: adminId, recordedAt: now};
    const entries = [{...record, _id: new ObjectId(), eventType: 'return'}];
    if (condition === 'damaged') {
      entries.push({...record, _id: new ObjectId(), eventType: 'outOfService'});
    }
    const returned = {
      status: 'returned',
      returnedAt: now,
      returnedBy: adminId,
      returnCondition: condition,
      returnNote: note
    };
    await updateCurrent(
      collection,
      {_id: loanId, status: 'active'},
      {$set: returned},
      'This loan has already been returned.'
    );
    try {
      const next = await nextAvailableState({...item, condition}, now);
      try {
        await updateCurrent(
          inventory,
          itemFilter,
          {
            $set: {...next, condition, currentLoanId: null, currentRequestId: null},
            $push: {serviceHistory: {$each: entries}}
          },
          'The item is no longer assigned to this loan.'
        );
      } catch (error) {
        await undoWaitlistOffer(next, now);
        throw error;
      }
      return next.status;
    } catch (error) {
      await updateCurrent(
        collection,
        {_id: loanId, ...returned},
        {
          $set: {
            status: 'active',
            returnedAt: null,
            returnedBy: null,
            returnCondition: null,
            returnNote: null
          }
        },
        'The return changed before it could be undone.'
      );
      throw error;
    }
  });
};
