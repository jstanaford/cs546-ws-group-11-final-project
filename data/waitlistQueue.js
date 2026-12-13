import {waitlistEntries} from '../config/mongoCollections.js';
import * as helpers from '../helpers/validation.js';

// Creates a new waitlist entry for a user and equipment.
export const createWaitlistEntry = async (userId, equipmentId, loanType) => {
  userId = helpers.checkId(userId);
  equipmentId = helpers.checkId(equipmentId);
  loanType = helpers.checkEnum(loanType, 'loanType', helpers.ENUMS.loanType);

  const waitlistCollection = await waitlistEntries();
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
  const entries = await waitlistCollection.find({userId: userId}).toArray();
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
  const activeEntries = entries.filter((entry) => entry.status === 'waiting');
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
  let entriesWithPosition = [];

  for (let entry of entries) {
    const position = await getPositionInWaitlist(userId, entry.equipmentId);
    entriesWithPosition.push({...entry, position: position});
  }

  return entriesWithPosition;
};

export const acceptWaitlistOffer = async (userId, equipmentId) => {
  userId = helpers.checkId(userId);
  equipmentId = helpers.checkId(equipmentId);

  const waitlistCollection = await waitlistEntries();
  let entry = await waitlistCollection.findOne({
    userId: userId,
    equipmentId: equipmentId,
    status: 'offered'
  });
  if (!entry) {
    throw 'Error: waitlist entry could not be found';
  }

  const updateInfo = await waitlistCollection.updateOne(
    {_id: entry._id},
    {$set: {status: 'accepted', resolvedAt: new Date()}}
  );

  if (!updateInfo.modifiedCount) {
    throw 'Error: could not update the waitlist entry';
  }

  return {message: 'Successfully accepted the waitlist offer'};
};

export const declineWaitlistOffer = async (userId, equipmentId) => {
  userId = helpers.checkId(userId);
  equipmentId = helpers.checkId(equipmentId);

  const waitlistCollection = await waitlistEntries();
  let entry = await waitlistCollection.findOne({
    userId: userId,
    equipmentId: equipmentId,
    status: 'offered'
  });
  if (!entry) {
    throw 'Error: waitlist entry could not be found';
  }

  const updateInfo = await waitlistCollection.updateOne(
    {_id: entry._id},
    {$set: {status: 'declined', resolvedAt: new Date()}}
  );

  if (!updateInfo.modifiedCount) {
    throw 'Error: could not update the waitlist entry';
  }

  return {message: 'Successfully declined the waitlist offer'};
};
