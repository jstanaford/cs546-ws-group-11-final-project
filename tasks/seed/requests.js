import {requests} from '../../config/mongoCollections.js';
import {createRequest} from '../../data/requests.js';
// requests and waitlist entries. part d
// seed.js calls this as seedRequests(seededUsers, seededEquipment), so take
// the parameters you need and hang your data off real ids
//
// what the demo needs:
//     a pending request so the admin queue is not empty
//     an approved request that has not been issued
//     a waitlist with more than one person on it
export const seedRequests = async (seededUsers, seededEquipment) => {
  let userId = seededUsers.user._id;
  let userId2 = seededUsers.others[0]._id;
  let userId3 = seededUsers.others[1]._id;
  let equipmentId = seededEquipment.all[0]._id;
  let equipmentId2 = seededEquipment.all[1]._id;

  const pendingRequest = await createRequest('checkout', userId, equipmentId, 'shortTerm', false);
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
    {$set: {status: 'approved', decidedAt: new Date(), decidedBy: userId}}
  );

  return {
    requests: [pendingRequest, approvedRequest],
    count: 2
  };
};
