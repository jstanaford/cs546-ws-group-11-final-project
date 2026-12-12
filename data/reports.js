import {equipment, requests} from '../config/mongoCollections.js';

export const getEquipmentRequestStats = async () => {
  const equipmentCollection = await equipment();
  const requestCollection = await requests();
  const allEquipment = await equipmentCollection.find({}).toArray();
  const allRequests = await requestCollection.find({type: 'checkout'}).toArray();
  const results = allEquipment.map((item) => {
    const requestCount = allRequests.filter((request) => {
      return request.equipmentId.toString() === item._id.toString();
    }).length;

    return {
      ...item,
      count: requestCount
    };
  });
  results.sort((a, b) => b.count - a.count);
  return results;
};
