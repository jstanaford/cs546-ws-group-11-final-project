import {equipment, requests, loans} from '../config/mongoCollections.js';
import {getAllCategories} from './categories.js';

export const getTotalCheckouts = async () => {
    const loanCollection = await loans();
    return await loanCollection.countDocuments({});
};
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
export const getAvailableEquipmentByCategory = async () => {
  const equipmentCollection = await equipment();
  const availableEquipment = await equipmentCollection.find({status: 'available'}).toArray();
  const allCategories = await getAllCategories();
  const availabilityByCategory = [];
  for (let category of allCategories) {
    availabilityByCategory.push({
      name: category.name,
      count: 0
    });
  }
  for (let item of availableEquipment) {
    for (let category of allCategories) {
      if (item.categoryId.toString() === category._id.toString()) {
        for (let result of availabilityByCategory) {
          if (result.name === category.name) {
            result.count++;
            break;
          }
        }
        break;
      }
    }
  }
  return availabilityByCategory;
};