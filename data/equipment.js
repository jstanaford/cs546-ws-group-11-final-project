import {ObjectId} from 'mongodb';
import {equipment} from '../config/mongoCollections.js';
import * as helpers from '../helpers/validation.js';
import {getCategoryById} from './categories.js';
import {getLocationById} from './locations.js';
import {nextAvailableState, undoWaitlistOffer, runLoanOperation} from './loans.js';

// the placeholder icons the catalog can show instead of a photo
export const ICON_TYPES = [
  'laptop',
  'desktop',
  'monitor',
  'dock',
  'projector',
  'cart',
  'camera',
  'other'
];

// every piece of equipment and its status. part b owns this file, so the other parts call the
// functions here instead of writing the status field themselves

export const createEquipment = async (
  assetTag,
  name,
  manufacturer,
  model,
  description,
  categoryId,
  locationId,
  specifications,
  iconType,
  condition
) => {
  // checking every field
  assetTag = helpers.checkString(assetTag, 'assetTag').toUpperCase();
  name = helpers.checkString(name, 'name');
  manufacturer = helpers.checkString(manufacturer, 'manufacturer');
  model = helpers.checkString(model, 'model');
  description = helpers.sanitize(helpers.checkOptionalString(description, 'description'));
  let catId = helpers.checkId(categoryId, 'categoryId');
  let locId = helpers.checkId(locationId, 'locationId');
  // specifications is an object of key and value pairs, like {memory: "16 GB"}
  if (specifications === undefined || specifications === null) {
    specifications = {};
  }
  if (typeof specifications !== 'object' || Array.isArray(specifications)) {
    throw 'Error: specifications has to be an object';
  }
  let cleaned_specs = {};
  for (let k of Object.keys(specifications)) {
    let value = specifications[k];
    if (typeof value === 'string') {
      value = value.trim();
    }
    cleaned_specs[k.trim()] = value;
  }
  specifications = cleaned_specs;
  iconType = helpers.checkEnum(iconType, 'iconType', ICON_TYPES);
  condition = helpers.checkEnum(condition, 'condition', helpers.ENUMS.condition);

  // the category and location have to exist and be turned on
  let category = await getCategoryById(catId);
  if (!category.isActive) {
    throw 'Error: that category is turned off';
  }
  let location = await getLocationById(locId);
  if (!location.isActive) {
    throw 'Error: that location is turned off';
  }

  let new_item = {};
  new_item.assetTag = assetTag;
  new_item.name = name;
  new_item.manufacturer = manufacturer;
  new_item.model = model;
  new_item.description = description;
  new_item.categoryId = catId;
  new_item.locationId = locId;
  new_item.specifications = specifications;
  new_item.iconType = iconType;
  new_item.status = 'available';
  new_item.condition = condition;
  new_item.currentLoanId = null;
  new_item.currentRequestId = null;
  new_item.currentWaitlistEntryId = null;
  new_item.serviceHistory = [];
  new_item.createdAt = new Date();

  let equipmentCollection = await equipment();
  let insert_info = undefined;
  try {
    insert_info = await equipmentCollection.insertOne(new_item);
  } catch (e) {
    // 11000 is the unique index on assetTag saying no
    if (e.code === 11000) {
      throw 'Error: an item with that asset tag already exists';
    }
    throw 'Error: could not create the equipment';
  }
  if (!insert_info.acknowledged || !insert_info.insertedId) {
    throw 'Error: could not create the equipment';
  }

  new_item._id = insert_info.insertedId.toString();
  new_item.categoryId = catId.toString();
  new_item.locationId = locId.toString();
  return new_item;
};

// every filter is optional, an empty one is ignored so a blank form field does nothing.
// each filter takes one value or a list of values
// this helps part c's filter for the user side since its different then the admin one.
export const getAllEquipment = async (filters) => {
  let query = {};
  let search = '';
  if (filters !== undefined && filters !== null) {
    search = helpers.checkOptionalString(filters.search, 'search');

    // status, condition, categoryId and locationId can each be one value or a list of values.
    // the catalog sends checkboxes so several can be checked.
    // an item matches any value in a list
    let status_list = filters.status;
    if (status_list === undefined || status_list === null) {
      status_list = [];
    }
    if (!Array.isArray(status_list)) {
      status_list = [status_list];
    }
    let checked_status = [];
    for (let s of status_list) {
      s = helpers.checkOptionalString(s, 'status');
      if (s.length > 0) {
        checked_status.push(helpers.checkEnum(s, 'status', helpers.ENUMS.equipmentStatus));
      }
    }
    if (checked_status.length > 0) {
      query.status = {$in: checked_status};
    }
    let condition_list = filters.condition;

    if (condition_list === undefined || condition_list === null) {
      condition_list = [];
    }

    if (!Array.isArray(condition_list)) {
      condition_list = [condition_list];
    }
    let checked_conditions = [];
    for (let c of condition_list) {
      c = helpers.checkOptionalString(c, 'condition');
      if (c.length > 0) {
        checked_conditions.push(helpers.checkEnum(c, 'condition', helpers.ENUMS.condition));
      }
    }
    if (checked_conditions.length > 0) {
      query.condition = {$in: checked_conditions};
    }
    let category_list = filters.categoryId;
    if (category_list === undefined || category_list === null) {
      category_list = [];
    }
    if (!Array.isArray(category_list)) {
      category_list = [category_list];
    }
    let checked_categories = [];
    for (let c of category_list) {
      c = helpers.checkOptionalString(c, 'categoryId');

      if (c.length > 0) {
        checked_categories.push(helpers.checkId(c, 'categoryId'));
      }
    }
    if (checked_categories.length > 0) {
      query.categoryId = {$in: checked_categories};
    }

    let location_list = filters.locationId;
    if (location_list === undefined || location_list === null) {
      location_list = [];
    }
    if (!Array.isArray(location_list)) {
      location_list = [location_list];
    }
    let checked_locations = [];
    for (let l of location_list) {
      l = helpers.checkOptionalString(l, 'locationId');
      if (l.length > 0) {
        checked_locations.push(helpers.checkId(l, 'locationId'));
      }
    }

    if (checked_locations.length > 0) {
      query.locationId = {$in: checked_locations};
    }
  }

  let equipmentCollection = await equipment();
  let allItems = await equipmentCollection.find(query).sort({name: 1, assetTag: 1}).toArray();

  // the name search is done here so a typed . or * is just a normal character
  let result = [];
  for (let item of allItems) {
    if (search.length === 0 || item.name.toLowerCase().includes(search.toLowerCase())) {
      item._id = item._id.toString();
      item.categoryId = item.categoryId.toString();
      item.locationId = item.locationId.toString();
      if (item.currentLoanId !== null) {
        item.currentLoanId = item.currentLoanId.toString();
      }
      if (item.currentRequestId !== null) {
        item.currentRequestId = item.currentRequestId.toString();
      }
      if (item.currentWaitlistEntryId !== null) {
        item.currentWaitlistEntryId = item.currentWaitlistEntryId.toString();
      }
      for (let h of item.serviceHistory) {
        h._id = h._id.toString();
        h.recordedBy = h.recordedBy.toString();
      }
      result.push(item);
    }
  }
  return result;
};

export const getEquipmentById = async (id) => {
  let itemId = helpers.checkId(id, 'id');

  let equipmentCollection = await equipment();
  let foundItem = await equipmentCollection.findOne({_id: itemId});
  if (foundItem === null) {
    throw 'Error: no equipment with that id';
  }

  foundItem._id = foundItem._id.toString();
  foundItem.categoryId = foundItem.categoryId.toString();
  foundItem.locationId = foundItem.locationId.toString();
  if (foundItem.currentLoanId !== null) {
    foundItem.currentLoanId = foundItem.currentLoanId.toString();
  }
  if (foundItem.currentRequestId !== null) {
    foundItem.currentRequestId = foundItem.currentRequestId.toString();
  }
  if (foundItem.currentWaitlistEntryId !== null) {
    foundItem.currentWaitlistEntryId = foundItem.currentWaitlistEntryId.toString();
  }
  for (let h of foundItem.serviceHistory) {
    h._id = h._id.toString();
    h.recordedBy = h.recordedBy.toString();
  }
  return foundItem;
};

export const getEquipmentByAssetTag = async (assetTag) => {
  assetTag = helpers.checkString(assetTag, 'assetTag').toUpperCase();

  let equipmentCollection = await equipment();
  let foundItem = await equipmentCollection.findOne({assetTag: assetTag});
  if (foundItem === null) {
    throw 'Error: no equipment with that asset tag';
  }

  foundItem._id = foundItem._id.toString();
  foundItem.categoryId = foundItem.categoryId.toString();
  foundItem.locationId = foundItem.locationId.toString();
  if (foundItem.currentLoanId !== null) {
    foundItem.currentLoanId = foundItem.currentLoanId.toString();
  }
  if (foundItem.currentRequestId !== null) {
    foundItem.currentRequestId = foundItem.currentRequestId.toString();
  }
  if (foundItem.currentWaitlistEntryId !== null) {
    foundItem.currentWaitlistEntryId = foundItem.currentWaitlistEntryId.toString();
  }
  for (let h of foundItem.serviceHistory) {
    h._id = h._id.toString();
    h.recordedBy = h.recordedBy.toString();
  }
  return foundItem;
};

// only the keys that are sent get checked and changed, the rest stay the same.
// status and condition are not allowed here, they change through the functions below
export const updateEquipment = async (id, updateObject) => {
  if (id === undefined || id === null) {
    throw 'Error: id needs to be passed';
  }
  if (updateObject === undefined || updateObject === null) {
    throw 'Error: updateObject needs to be passed';
  }
  let itemId = helpers.checkId(id, 'id');
  if (typeof updateObject !== 'object' || Array.isArray(updateObject)) {
    throw 'Error: updateObject needs to be an object';
  }
  let obj_keys = Object.keys(updateObject);
  if (obj_keys.length === 0) {
    throw 'Error: updateObject can not be an empty object with no keys';
  }
  let allowed_keys = [
    'assetTag',
    'name',
    'manufacturer',
    'model',
    'description',
    'categoryId',
    'locationId',
    'specifications',
    'iconType'
  ];
  for (let k of obj_keys) {
    if (
      k === '_id' ||
      k === 'status' ||
      k === 'condition' ||
      k === 'serviceHistory' ||
      k === 'createdAt'
    ) {
      throw 'Error: the key ' + k + ' can not be updated here';
    }
    if (!allowed_keys.includes(k)) {
      throw 'Error: the key ' + k + ' can not be updated';
    }
  }

  let equipmentCollection = await equipment();
  let oldItem = await equipmentCollection.findOne({_id: itemId});
  if (oldItem === null) {
    throw 'Error: no equipment with that id';
  }

  // every key that was sent is checked, then put in here for the set
  let all_checked_keys = {};

  if (obj_keys.includes('assetTag')) {
    all_checked_keys.assetTag = helpers
      .checkString(updateObject.assetTag, 'assetTag')
      .toUpperCase();
  }
  if (obj_keys.includes('name')) {
    all_checked_keys.name = helpers.checkString(updateObject.name, 'name');
  }
  if (obj_keys.includes('manufacturer')) {
    all_checked_keys.manufacturer = helpers.checkString(updateObject.manufacturer, 'manufacturer');
  }
  if (obj_keys.includes('model')) {
    all_checked_keys.model = helpers.checkString(updateObject.model, 'model');
  }
  if (obj_keys.includes('description')) {
    all_checked_keys.description = helpers.sanitize(
      helpers.checkOptionalString(updateObject.description, 'description')
    );
  }
  if (obj_keys.includes('specifications')) {
    // specifications is an object of key and value pairs, like {memory: "16 GB"}
    let specs = updateObject.specifications;
    if (specs === undefined || specs === null) {
      specs = {};
    }
    if (typeof specs !== 'object' || Array.isArray(specs)) {
      throw 'Error: specifications has to be an object';
    }
    let cleaned_specs = {};
    for (let k of Object.keys(specs)) {
      let value = specs[k];
      if (typeof value === 'string') {
        value = value.trim();
      }
      cleaned_specs[k.trim()] = value;
    }
    all_checked_keys.specifications = cleaned_specs;
  }
  if (obj_keys.includes('iconType')) {
    all_checked_keys.iconType = helpers.checkEnum(updateObject.iconType, 'iconType', ICON_TYPES);
  }

  // a turned off category or location is only ok if the item already has it
  if (obj_keys.includes('categoryId')) {
    let catId = helpers.checkId(updateObject.categoryId, 'categoryId');
    let category = await getCategoryById(catId);
    if (!category.isActive && catId.toString() !== oldItem.categoryId.toString()) {
      throw 'Error: that category is turned off';
    }
    all_checked_keys.categoryId = catId;
  }
  if (obj_keys.includes('locationId')) {
    let locId = helpers.checkId(updateObject.locationId, 'locationId');
    let location = await getLocationById(locId);
    if (!location.isActive && locId.toString() !== oldItem.locationId.toString()) {
      throw 'Error: that location is turned off';
    }
    all_checked_keys.locationId = locId;
  }

  let updated_item = undefined;
  try {
    updated_item = await equipmentCollection.findOneAndUpdate(
      {_id: itemId},
      {$set: all_checked_keys},
      {returnDocument: 'after'}
    );
  } catch (e) {
    if (e.code === 11000) {
      throw 'Error: an item with that asset tag already exists';
    }
    throw 'Error: could not update the equipment';
  }
  if (!updated_item) {
    throw 'Error: could not update the equipment';
  }

  updated_item._id = updated_item._id.toString();
  updated_item.categoryId = updated_item.categoryId.toString();
  updated_item.locationId = updated_item.locationId.toString();
  if (updated_item.currentLoanId !== null) {
    updated_item.currentLoanId = updated_item.currentLoanId.toString();
  }
  if (updated_item.currentRequestId !== null) {
    updated_item.currentRequestId = updated_item.currentRequestId.toString();
  }
  if (updated_item.currentWaitlistEntryId !== null) {
    updated_item.currentWaitlistEntryId = updated_item.currentWaitlistEntryId.toString();
  }
  for (let h of updated_item.serviceHistory) {
    h._id = h._id.toString();
    h.recordedBy = h.recordedBy.toString();
  }
  return updated_item;
};

// only an available item can go out of service, because anything reserved, checked out or on
// offer has someone attached to it
export const setOutOfService = async (id, adminId, condition, note) => {
  let itemId = helpers.checkId(id, 'id');
  let adminObjectId = helpers.checkId(adminId, 'adminId');
  condition = helpers.checkEnum(condition, 'condition', helpers.ENUMS.condition);
  note = helpers.sanitize(helpers.checkString(note, 'note'));

  let equipmentCollection = await equipment();
  let foundItem = await equipmentCollection.findOne({_id: itemId});
  if (foundItem === null) {
    throw 'Error: no equipment with that id';
  }
  if (foundItem.status !== 'available') {
    throw 'Error: only an available item can be taken out of service';
  }

  let Service_History_entry = {};
  Service_History_entry._id = new ObjectId();
  Service_History_entry.eventType = 'outOfService';
  Service_History_entry.condition = condition;
  Service_History_entry.note = note;
  Service_History_entry.recordedBy = adminObjectId;
  Service_History_entry.recordedAt = new Date();

  // the old status is in the filter, so if someone else changed the item a second ago this
  // does not go through
  let updated_item = await equipmentCollection.findOneAndUpdate(
    {_id: itemId, status: 'available'},
    {
      $set: {status: 'outOfService', condition: condition},
      $push: {serviceHistory: Service_History_entry}
    },
    {returnDocument: 'after'}
  );
  if (!updated_item) {
    throw 'Error: the item was changed by someone else, please try again';
  }

  updated_item._id = updated_item._id.toString();
  updated_item.categoryId = updated_item.categoryId.toString();
  updated_item.locationId = updated_item.locationId.toString();
  if (updated_item.currentLoanId !== null) {
    updated_item.currentLoanId = updated_item.currentLoanId.toString();
  }
  if (updated_item.currentRequestId !== null) {
    updated_item.currentRequestId = updated_item.currentRequestId.toString();
  }
  if (updated_item.currentWaitlistEntryId !== null) {
    updated_item.currentWaitlistEntryId = updated_item.currentWaitlistEntryId.toString();
  }
  for (let h of updated_item.serviceHistory) {
    h._id = h._id.toString();
    h.recordedBy = h.recordedBy.toString();
  }
  return updated_item;
};

export const returnToService = async (id, adminId, condition, note) => {
  let itemId = helpers.checkId(id, 'id');
  let adminObjectId = helpers.checkId(adminId, 'adminId');
  condition = helpers.checkEnum(condition, 'condition', helpers.ENUMS.condition);
  note = helpers.sanitize(helpers.checkOptionalString(note, 'note'));
  if (condition === 'damaged') {
    throw 'Error: an item cannot return to service as damaged';
  }

  // runs one at a time with the loan and return code, so a waitlist offer is never made twice
  return runLoanOperation(async () => {
    let equipmentCollection = await equipment();
    let foundItem = await equipmentCollection.findOne({_id: itemId});
    if (foundItem === null) {
      throw 'Error: no equipment with that id';
    }
    if (foundItem.status !== 'outOfService') {
      throw 'Error: only an item that is out of service can be returned to service';
    }

    // the first person waiting gets an offer, if nobody is waiting the item is available.
    // nextAvailableState is part e's code in data/loans.js, it also sets when the offer runs out
    let now = new Date();
    let next = await nextAvailableState(
      {_id: foundItem._id, categoryId: foundItem.categoryId, condition: condition},
      now
    );

    let Service_History_entry = {};
    Service_History_entry._id = new ObjectId();
    Service_History_entry.eventType = 'repairComplete';
    Service_History_entry.condition = condition;
    Service_History_entry.note = note;
    Service_History_entry.recordedBy = adminObjectId;
    Service_History_entry.recordedAt = now;

    let updated_item = await equipmentCollection.findOneAndUpdate(
      {_id: itemId, status: 'outOfService'},
      {
        $set: {
          status: next.status,
          currentWaitlistEntryId: next.currentWaitlistEntryId,
          condition: condition
        },
        $push: {serviceHistory: Service_History_entry}
      },
      {returnDocument: 'after'}
    );
    if (!updated_item) {
      // the offer was already made, so it is taken back
      await undoWaitlistOffer(next, now);
      throw 'Error: the item was changed by someone else, please try again';
    }

    updated_item._id = updated_item._id.toString();
    updated_item.categoryId = updated_item.categoryId.toString();
    updated_item.locationId = updated_item.locationId.toString();
    if (updated_item.currentLoanId !== null) {
      updated_item.currentLoanId = updated_item.currentLoanId.toString();
    }
    if (updated_item.currentRequestId !== null) {
      updated_item.currentRequestId = updated_item.currentRequestId.toString();
    }
    if (updated_item.currentWaitlistEntryId !== null) {
      updated_item.currentWaitlistEntryId = updated_item.currentWaitlistEntryId.toString();
    }
    for (let h of updated_item.serviceHistory) {
      h._id = h._id.toString();
      h.recordedBy = h.recordedBy.toString();
    }
    return updated_item;
  });
};

// retiring keeps the item and its history, nothing is ever deleted
export const retireEquipment = async (id, adminId, note) => {
  let itemId = helpers.checkId(id, 'id');
  let adminObjectId = helpers.checkId(adminId, 'adminId');
  note = helpers.sanitize(helpers.checkOptionalString(note, 'note'));

  let equipmentCollection = await equipment();
  let foundItem = await equipmentCollection.findOne({_id: itemId});
  if (foundItem === null) {
    throw 'Error: no equipment with that id';
  }
  if (foundItem.status !== 'available' && foundItem.status !== 'outOfService') {
    throw 'Error: only an available or out of service item can be retired';
  }

  let Service_History_entry = {};
  Service_History_entry._id = new ObjectId();
  Service_History_entry.eventType = 'retired';
  Service_History_entry.condition = foundItem.condition;
  Service_History_entry.note = note;
  Service_History_entry.recordedBy = adminObjectId;
  Service_History_entry.recordedAt = new Date();

  let updated_item = await equipmentCollection.findOneAndUpdate(
    {_id: itemId, status: foundItem.status},
    {$set: {status: 'retired'}, $push: {serviceHistory: Service_History_entry}},
    {returnDocument: 'after'}
  );
  if (!updated_item) {
    throw 'Error: the item was changed by someone else, please try again';
  }

  updated_item._id = updated_item._id.toString();
  updated_item.categoryId = updated_item.categoryId.toString();
  updated_item.locationId = updated_item.locationId.toString();
  if (updated_item.currentLoanId !== null) {
    updated_item.currentLoanId = updated_item.currentLoanId.toString();
  }
  if (updated_item.currentRequestId !== null) {
    updated_item.currentRequestId = updated_item.currentRequestId.toString();
  }
  if (updated_item.currentWaitlistEntryId !== null) {
    updated_item.currentWaitlistEntryId = updated_item.currentWaitlistEntryId.toString();
  }
  for (let h of updated_item.serviceHistory) {
    h._id = h._id.toString();
    h.recordedBy = h.recordedBy.toString();
  }
  return updated_item;
};

export const reactivateEquipment = async (id, adminId, note) => {
  let itemId = helpers.checkId(id, 'id');
  let adminObjectId = helpers.checkId(adminId, 'adminId');
  note = helpers.sanitize(helpers.checkOptionalString(note, 'note'));

  // runs one at a time with the loan and return code, so a waitlist offer is never made twice
  return runLoanOperation(async () => {
    let equipmentCollection = await equipment();
    let foundItem = await equipmentCollection.findOne({_id: itemId});
    if (foundItem === null) {
      throw 'Error: no equipment with that id';
    }
    if (foundItem.status !== 'retired') {
      throw 'Error: only a retired item can be reactivated';
    }

    // the first person waiting gets an offer, if nobody is waiting the item is available.
    // an item that is still damaged goes to out of service instead
    let now = new Date();
    let next = await nextAvailableState(foundItem, now);

    let Service_History_entry = {};
    Service_History_entry._id = new ObjectId();
    Service_History_entry.eventType = 'reactivated';
    Service_History_entry.condition = foundItem.condition;
    Service_History_entry.note = note;
    Service_History_entry.recordedBy = adminObjectId;
    Service_History_entry.recordedAt = now;

    let updated_item = await equipmentCollection.findOneAndUpdate(
      {_id: itemId, status: 'retired'},
      {
        $set: {status: next.status, currentWaitlistEntryId: next.currentWaitlistEntryId},
        $push: {serviceHistory: Service_History_entry}
      },
      {returnDocument: 'after'}
    );
    if (!updated_item) {
      // the offer was already made, so it is taken back
      await undoWaitlistOffer(next, now);
      throw 'Error: the item was changed by someone else, please try again';
    }

    updated_item._id = updated_item._id.toString();
    updated_item.categoryId = updated_item.categoryId.toString();
    updated_item.locationId = updated_item.locationId.toString();
    if (updated_item.currentLoanId !== null) {
      updated_item.currentLoanId = updated_item.currentLoanId.toString();
    }
    if (updated_item.currentRequestId !== null) {
      updated_item.currentRequestId = updated_item.currentRequestId.toString();
    }
    if (updated_item.currentWaitlistEntryId !== null) {
      updated_item.currentWaitlistEntryId = updated_item.currentWaitlistEntryId.toString();
    }
    for (let h of updated_item.serviceHistory) {
      h._id = h._id.toString();
      h.recordedBy = h.recordedBy.toString();
    }
    return updated_item;
  });
};
