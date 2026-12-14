import {requests, equipment} from '../../config/mongoCollections.js';
import {createRequest} from '../../data/requests.js';
// requests. part d
// seed.js calls this as seedRequests(seededUsers, seededEquipment), so take
// the parameters you need and hang your data off real ids
//
// what the demo needs:
//     a pending request so the admin queue is not empty
//     an approved request that has not been issued
//
// the waitlist is seeded in the equipment seed, see the note further down
export const seedRequests = async (seededUsers, seededEquipment) => {
  // The user ids
  let userId = seededUsers.user._id;
  let userId2 = seededUsers.others[0]._id;

  // The equipment ids
  let equipmentId = seededEquipment.all[0]._id;
  let equipmentId2 = seededEquipment.all[1]._id;

  // Creating a pending request
  const pendingRequest = await createRequest('checkout', userId, equipmentId, 'shortTerm', false);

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
    {
      $set: {
        status: 'approved',
        decidedAt: new Date(),
        decidedBy: userId
      }
    }
  );

  // a real approval also reserves the item, so do the same here or Issue 400s
  const equipmentCollection = await equipment();

  await equipmentCollection.updateOne(
    {_id: approvedRequest.equipmentId},
    {
      $set: {
        status: 'reserved',
        currentRequestId: approvedRequest._id
      }
    }
  );

  // the on offer item and its two person waitlist already get seeded in the equipment seed,
  // which also sets the item's status and currentWaitlistEntryId. making those entries again
  // here just collides, so requests are what this file adds

  return {
    requests: [pendingRequest, approvedRequest],
    count: 2
  };
};
