import {categories} from '../config/mongoCollections.js';
import * as helpers from '../helpers/validation.js';

// the borrowing rules for each kind of equipment. part b

export const createCategory = async (
  name,
  description,
  loanPeriodDays,
  renewalLimit,
  maxConcurrentPerUser,
  waitlistOfferHours,
  loanTerms
) => {
  // checking every field
  name = helpers.checkString(name, 'name');
  description = helpers.sanitize(helpers.checkOptionalString(description, 'description'));
  loanPeriodDays = helpers.checkWholeNumber(loanPeriodDays, 'loanPeriodDays', 1, 365);
  renewalLimit = helpers.checkWholeNumber(renewalLimit, 'renewalLimit', 0, 10);
  maxConcurrentPerUser = helpers.checkWholeNumber(
    maxConcurrentPerUser,
    'maxConcurrentPerUser',
    1,
    10
  );
  waitlistOfferHours = helpers.checkWholeNumber(waitlistOfferHours, 'waitlistOfferHours', 1, 168);
  loanTerms = helpers.sanitize(helpers.checkString(loanTerms, 'loanTerms'));

  // no duplicate names, upper or lower case does not matter
  let categoryCollection = await categories();
  let allCategories = await categoryCollection.find({}).toArray();
  for (let c of allCategories) {
    if (c.name.toLowerCase() === name.toLowerCase()) {
      throw 'Error: a category with that name already exists';
    }
  }

  let new_category = {};
  new_category.name = name;
  new_category.description = description;
  new_category.loanPeriodDays = loanPeriodDays;
  new_category.renewalLimit = renewalLimit;
  new_category.maxConcurrentPerUser = maxConcurrentPerUser;
  new_category.waitlistOfferHours = waitlistOfferHours;
  new_category.loanTerms = loanTerms;
  new_category.isActive = true;

  let insertInfo = await categoryCollection.insertOne(new_category);
  if (!insertInfo.acknowledged || !insertInfo.insertedId) {
    throw 'Error: could not create the category';
  }

  new_category._id = insertInfo.insertedId.toString();
  return new_category;
};

export const getAllCategories = async () => {
  let categoryCollection = await categories();
  let allCategories = await categoryCollection.find({}).sort({name: 1}).toArray();
  for (let c of allCategories) {
    c._id = c._id.toString();
  }
  return allCategories;
};

export const getCategoryById = async (id) => {
  let categoryId = helpers.checkId(id, 'id');

  let categoryCollection = await categories();
  let foundCategory = await categoryCollection.findOne({_id: categoryId});
  if (foundCategory === null) {
    throw 'Error: no category with that id';
  }

  foundCategory._id = foundCategory._id.toString();
  return foundCategory;
};

export const updateCategory = async (
  id,
  name,
  description,
  loanPeriodDays,
  renewalLimit,
  maxConcurrentPerUser,
  waitlistOfferHours,
  loanTerms
) => {
  // checking every field
  let categoryId = helpers.checkId(id, 'id');
  name = helpers.checkString(name, 'name');
  description = helpers.sanitize(helpers.checkOptionalString(description, 'description'));
  loanPeriodDays = helpers.checkWholeNumber(loanPeriodDays, 'loanPeriodDays', 1, 365);
  renewalLimit = helpers.checkWholeNumber(renewalLimit, 'renewalLimit', 0, 10);
  maxConcurrentPerUser = helpers.checkWholeNumber(
    maxConcurrentPerUser,
    'maxConcurrentPerUser',
    1,
    10
  );
  waitlistOfferHours = helpers.checkWholeNumber(waitlistOfferHours, 'waitlistOfferHours', 1, 168);
  loanTerms = helpers.sanitize(helpers.checkString(loanTerms, 'loanTerms'));

  let categoryCollection = await categories();
  let foundCategory = await categoryCollection.findOne({_id: categoryId});
  if (foundCategory === null) {
    throw 'Error: no category with that id';
  }

  // no duplicate names, but the category being updated does not count as a duplicate of itself
  let allCategories = await categoryCollection.find({}).toArray();
  for (let c of allCategories) {
    if (c._id.toString() !== categoryId.toString() && c.name.toLowerCase() === name.toLowerCase()) {
      throw 'Error: a category with that name already exists';
    }
  }

  let updated_fields = {};
  updated_fields.name = name;
  updated_fields.description = description;
  updated_fields.loanPeriodDays = loanPeriodDays;
  updated_fields.renewalLimit = renewalLimit;
  updated_fields.maxConcurrentPerUser = maxConcurrentPerUser;
  updated_fields.waitlistOfferHours = waitlistOfferHours;
  updated_fields.loanTerms = loanTerms;

  let updatedCategory = await categoryCollection.findOneAndUpdate(
    {_id: categoryId},
    {$set: updated_fields},
    {returnDocument: 'after'}
  );

  if (!updatedCategory) {
    throw 'Error: could not update the category';
  }

  updatedCategory._id = updatedCategory._id.toString();
  return updatedCategory;
};

// categories are never deleted, turning one off only stops new equipment being added to it
export const setCategoryActive = async (id, isActive) => {
  let categoryId = helpers.checkId(id, 'id');
  let active = undefined;
  if (isActive === true || isActive === 'true') {
    active = true;
  } else if (isActive === false || isActive === 'false') {
    active = false;
  } else {
    throw 'Error: isActive has to be true or false';
  }

  let categoryCollection = await categories();
  let updatedCategory = await categoryCollection.findOneAndUpdate(
    {_id: categoryId},
    {$set: {isActive: active}},
    {returnDocument: 'after'}
  );
  if (!updatedCategory) {
    throw 'Error: no category with that id';
  }

  updatedCategory._id = updatedCategory._id.toString();
  return updatedCategory;
};
