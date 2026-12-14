import {requests, waitlistEntries} from '../../config/mongoCollections.js';
import {createRequest} from '../../data/requests.js';
import {createWaitlistEntry} from '../../data/waitlistQueue.js';
// requests and waitlist entries. part d
// seed.js calls this as seedRequests(seededUsers, seededEquipment), so take
// the parameters you need and hang your data off real ids
//
// what the demo needs:
//     a pending request so the admin queue is not empty
//     an approved request that has not been issued
//     a waitlist with more than one person on it
export const seedRequests = async (seededUsers, seededEquipment) => {
  // The user ids
  let userId = seededUsers.user._id;
  let userId2 = seededUsers.others[0]._id;
  let userId3 = seededUsers.others[1]._id;

  // The equipment ids
  let equipmentId = seededEquipment.all[0]._id;
  let equipmentId2 = seededEquipment.all[1]._id;

  // Creating a pending request
  const pendingRequest = await createRequest(
    'checkout', 
    userId, 
    equipmentId, 
    'shortTerm', 
    false
  );

  // Creating a approved request
  const approvedRequest = await createRequest(
    'checkout',
    userId2,
    equipmentId2,
    'shortTerm',
    false
  );

  const requestCollection = await requests();

  await requestCollection.updateOne(
    {_id: approvedRequest._id},
    {$set: {
      status: 'approved', 
      decidedAt: new Date(), 
      decidedBy: userId
    }}
  );

  
  const offeredItem = seededEquipment.all.find(
    (item) => item.assetTag === 'LAP-005'
  );

  const firstEntry = await createWaitlistEntry(
    userId,
    offeredItem._id,
    'shortTerm'
  );

  const secondEntry = await createWaitlistEntry(
    userId3,
    offeredItem._id,
    'shortTerm'
  );

  const waitlistCollection = await waitlistEntries();
  const offeredAt = new Date();
  const offerExpiresAt = new Date(offeredAt.getTime() + 24 * 60 * 60 * 1000);

  await waitlistCollection.updateOne(
    {_id: firstEntry._id},
    {$set: {status: 'offered', offeredAt: offeredAt, offerExpiresAt: offerExpiresAt}}
  );

  return {
    requests: [pendingRequest, approvedRequest],
    waitlist: [firstEntry, secondEntry],
    count: 4
  };
};
