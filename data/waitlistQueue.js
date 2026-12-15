import {equipment, waitlistEntries, loans} from '../config/mongoCollections.js';
import {createRequest, formatDateTime} from './requests.js';
import * as helpers from '../helpers/validation.js';
import {nextAvailableState, runLoanOperation, updateCurrent} from './loans.js';

// Creates a new waitlist entry for a user and equipment.
export const createWaitlistEntry = async (userId, equipmentId, loanType) => {
  userId = helpers.checkId(userId);
  equipmentId = helpers.checkId(equipmentId);
  loanType = helpers.checkEnum(loanType, 'loanType', helpers.ENUMS.loanType);

  const loanCollection = await loans();

  const activeLoan = await loanCollection.findOne({
    userId: userId,
    equipmentId: equipmentId,
    status: 'active'
  });

  if (activeLoan) {
    throw 'Error: You cannot join the waitlist for an equipment you currently have checked out.';
  }

  const waitlistCollection = await waitlistEntries();

  const entryExist = await waitlistCollection.findOne({
    userId: userId,
    equipmentId: equipmentId,
    status: {$in: ['waiting', 'offered']}
  });

  if (entryExist) {
    throw 'Error: You are already in the waitlist for this equipment';
  }

  const waitlistEntry = {
    equipmentId: equipmentId,
    userId: userId,
    loanType: loanType,
    status: 'waiting',
    joinedAt: new Date(),
    offeredAt: null,
    offerExpiresAt: null,
    resolvedAt: null
  };

  const insertInfo = await waitlistCollection.insertOne(waitlistEntry);
  if (!insertInfo.acknowledged || !insertInfo.insertedId) {
    throw 'Error: could not create the waitlist entry';
  }

  let insertedEntry = await waitlistCollection.findOne({_id: insertInfo.insertedId});
  if (!insertedEntry) {
    throw 'Error: waitlist entry was created but could not be found after';
  }

  return insertedEntry;
};

// Leaves the waitlist queue for a equipment item and update the status of the waitlist entry to 'cancelled'.
export const leaveWaitlistQueue = async (userId, equipmentId) => {
  userId = helpers.checkId(userId);
  equipmentId = helpers.checkId(equipmentId);

  const waitlistCollection = await waitlistEntries();
  const cancelledEntry = await waitlistCollection.findOne({
    userId: userId,
    equipmentId: equipmentId,
    status: 'waiting'
  });
  if (!cancelledEntry) {
    throw 'Error: user is not in the waitlist for the given equipment';
  }

  const updateInfo = await waitlistCollection.updateOne(
    {_id: cancelledEntry._id},
    {$set: {status: 'cancelled', resolvedAt: new Date()}}
  );
  if (!updateInfo.modifiedCount) {
    throw 'Error: could not update the waitlist entry';
  }

  return {message: 'Successfully left the waitlist queue'};
};

// Gets all waitlist entries for a user, sorted by joinedAt
export const getWaitlistEntriesByUserId = async (userId) => {
  userId = helpers.checkId(userId);

  const waitlistCollection = await waitlistEntries();
  const entries = await waitlistCollection
    .find({userId: userId, status: {$in: ['waiting', 'offered']}})
    .toArray();
  entries.sort((entry1, entry2) => entry1.joinedAt - entry2.joinedAt);

  return entries;
};

export const getWaitlistEntriesByEquipmentId = async (equipmentId) => {
  equipmentId = helpers.checkId(equipmentId);

  const waitlistCollection = await waitlistEntries();
  const entries = await waitlistCollection.find({equipmentId: equipmentId}).toArray();
  entries.sort((entry1, entry2) => entry1.joinedAt - entry2.joinedAt);

  return entries;
};

// Gets the position of a user in the waitlist for an equipment item.
export const getPositionInWaitlist = async (userId, equipmentId) => {
  userId = helpers.checkId(userId);
  equipmentId = helpers.checkId(equipmentId);

  const entries = await getWaitlistEntriesByEquipmentId(equipmentId);
  const activeEntries = entries.filter(
    (entry) => entry.status === 'waiting' || entry.status === 'offered'
  );
  const position = activeEntries.findIndex(
    (entry) => entry.userId.toString() === userId.toString()
  );
  if (position === -1) {
    throw 'Error: user is not in the waitlist for the given equipment';
  }

  return position + 1; // +1 because position starts at 1
};

export const waitlistEntriesWithPosition = async (userId) => {
  userId = helpers.checkId(userId);

  const entries = await getWaitlistEntriesByUserId(userId);
  const equipmentCollection = await equipment();

  let entriesWithPosition = [];

  for (let entry of entries) {
    const position = await getPositionInWaitlist(userId, entry.equipmentId);
    const equipmentItem = await equipmentCollection.findOne({_id: entry.equipmentId});
    if (!equipmentItem) {
      throw 'Error: could not find equipment';
    }

    entriesWithPosition.push({
      ...entry,
      position: position,
      equipmentName: equipmentItem.name,
      joinedAt: formatDateTime(entry.joinedAt),
      offered: entry.status === 'offered'
    });
  }

  return entriesWithPosition;
};

export const acceptWaitlistOffer = async (userId, equipmentId) => {
  userId = helpers.checkId(userId);
  equipmentId = helpers.checkId(equipmentId);

  const waitlistCollection = await waitlistEntries();
  const equipmentCollection = await equipment();

  const now = new Date();
  const entry = await waitlistCollection.findOne({
    userId: userId,
    equipmentId: equipmentId,
    status: 'offered',
    offerExpiresAt: {$gt: now}
  });

  if (!entry) {
    throw 'Error: waitlist offer has expired or could not be found';
  }

  const item = await equipmentCollection.findOne({
    _id: equipmentId,
    status: 'onOffer',
    currentWaitlistEntryId: entry._id
  });

  if (!item) {
    throw 'Error: equipment is no longer available for this offer';
  }

  const request = await createRequest('checkout', userId, equipmentId, entry.loanType, true);

  const updateInfo = await waitlistCollection.updateOne(
    {
      _id: entry._id,
      userId: userId,
      status: 'offered',
      offerExpiresAt: {$gt: now}
    },
    {
      $set: {status: 'accepted', resolvedAt: new Date()}
    }
  );

  if (updateInfo.modifiedCount !== 1) {
    throw 'Error: could not update the waitlist entry';
  }

  return {message: 'Successfully accepted the waitlist offer.', request: request};
};

export const declineWaitlistOffer = async (userId, equipmentId) => {
  userId = helpers.checkId(userId);
  equipmentId = helpers.checkId(equipmentId);

  return runLoanOperation(async () => {
    const now = new Date();

    const waitlistCollection = await waitlistEntries();
    const equipmentCollection = await equipment();

    const entry = await waitlistCollection.findOne({
      userId: userId,
      equipmentId: equipmentId,
      status: 'offered',
      offerExpiresAt: {$gt: now}
    });

    if (!entry) {
      throw 'Error: waitlist offer could not be found or has expired';
    }

    const item = await equipmentCollection.findOne({
      _id: equipmentId,
      status: 'onOffer',
      currentWaitlistEntryId: entry._id
    });

    if (!item) {
      throw 'Error: equipment is no longer being offered to you';
    }

    await updateCurrent(
      waitlistCollection,
      {
        _id: entry._id,
        userId: userId,
        status: 'offered'
      },
      {
        $set: {status: 'declined', resolvedAt: now}
      },
      'The waitlist offer has already changed'
    );

    try {
      const next = await nextAvailableState(item, now);
      await updateCurrent(
        equipmentCollection,
        {
          _id: equipmentId,
          status: 'onOffer',
          currentWaitlistEntryId: entry._id
        },
        {
          $set: {...next, currentRequestId: null}
        },
        'The equipment offer has already changed'
      );
      return {message: 'You have successfully declined the offer.'};
    } catch (e) {
      const updatedEntry = await waitlistCollection.findOne({
        _id: entry._id,
        status: 'declined',
        resolvedAt: now
      });
      if (updatedEntry) {
        await waitlistCollection.updateOne(
          {
            _id: entry._id,
            status: 'declined'
          },
          {
            $set: {status: 'offered', resolvedAt: null}
          }
        );
      }
      throw e;
    }
  });
};
