import {equipment, requests, loans, locations} from '../config/mongoCollections.js';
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

export const getEquipmentByCategory = async () => {
  const equipmentCollection = await equipment();
  const allEquipment = await equipmentCollection.find({}).toArray();
  const allCategories = await getAllCategories();
  const equipmentByCategory = [];
  for (let category of allCategories) {
    equipmentByCategory.push({
      name: category.name,
      count: 0
    });
  }
  for (let item of allEquipment) {
    for (let i = 0; i < allCategories.length; i++) {
      if (item.categoryId.toString() === allCategories[i]._id.toString()) {
        equipmentByCategory[i].count++;
        break;
      }
    }
  }
  return equipmentByCategory;
};

export const getEquipmentByCondition = async () => {
  const equipmentCollection = await equipment();
  const allEquipment = await equipmentCollection.find({}).toArray();
  const conditions = ['new', 'good', 'fair', 'poor', 'damaged'];
  const equipmentByCondition = [];
  for (let condition of conditions) {
    equipmentByCondition.push({
      name: condition,
      count: 0
    });
  }
  for (let item of allEquipment) {
    for (let result of equipmentByCondition) {
      if (item.condition === result.name) {
        result.count++;
        break;
      }
    }
  }
  return equipmentByCondition;
};

export const getEquipmentByLocation = async () => {
  const equipmentCollection = await equipment();
  const allEquipment = await equipmentCollection.find({}).toArray();
  const locationCollection = await locations();
  const allLocations = await locationCollection.find({}).toArray();
  const equipmentByLocation = [];
  for (let location of allLocations) {
    equipmentByLocation.push({
      name: location.name,
      count: 0
    });
  }
  for (let item of allEquipment) {
    for (let i = 0; i < allLocations.length; i++) {
      if (item.locationId.toString() === allLocations[i]._id.toString()) {
        equipmentByLocation[i].count++;
        break;
      }
    }
  }
  return equipmentByLocation;
};
export const getBadEquipment = async () => {
  const equipmentCollection = await equipment();
  const allEquipment = await equipmentCollection.find({}).toArray();
  const badEquipment = allEquipment.filter(
    (equipment) => equipment.condition === 'poor' || equipment.condition === 'damaged'
  );
  return badEquipment;
};
export const getEquipmentByManufacturer = async () => {
  const equipmentCollection = await equipment();
  const allEquipment = await equipmentCollection.find({}).toArray();
  const equipmentByManufacturer = {};
  for (let item of allEquipment) {
    let manufacturer = 'Unknown';
    if (item.manufacturer && item.manufacturer.trim().length !== 0) {
      manufacturer = item.manufacturer.trim().toLowerCase();
    }
    if (equipmentByManufacturer[manufacturer]) {
      equipmentByManufacturer[manufacturer]++;
    } else {
      equipmentByManufacturer[manufacturer] = 1;
    }
  }
  const result = [];
  for (let manufacturer in equipmentByManufacturer) {
    result.push({
      name: manufacturer,
      count: equipmentByManufacturer[manufacturer]
    });
  }
  return result;
};
