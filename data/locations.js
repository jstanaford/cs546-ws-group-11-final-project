
import {locations} from "../config/mongoCollections.js";
import * as helpers from "../helpers/validation.js";

// the places equipment is kept or issued from. part b

export const createLocation = async (name, building, room) => {
    // checking every field
    name = helpers.checkString(name, "name");
    building = helpers.checkString(building, "building");
    room = helpers.checkString(room, "room");

    // no duplicate names, upper or lower case does not matter
    let locationCollection = await locations();
    let allLocations = await locationCollection.find({}).toArray();
    for(let l of allLocations){
        if(l.name.toLowerCase()===name.toLowerCase()){
            throw "Error: a location with that name already exists";
        }
    }

    let new_location = {};
    new_location.name = name;
    new_location.building = building;
    new_location.room = room;
    new_location.isActive = true;

    let insertInfo = await locationCollection.insertOne(new_location);
    if(!insertInfo.acknowledged || !insertInfo.insertedId){
        throw "Error: could not create the location";
    }

    new_location._id = insertInfo.insertedId.toString();
    return new_location;
};

export const getAllLocations = async () => {
    let locationCollection = await locations();
    let allLocations = await locationCollection.find({}).sort({name: 1}).toArray();
    for(let l of allLocations){
        l._id = l._id.toString();
    }
    return allLocations;
};

export const getLocationById = async (id) => {
    let locationId = helpers.checkId(id, "id");

    let locationCollection = await locations();
    let foundLocation = await locationCollection.findOne({_id: locationId});
    if(foundLocation===null){
        throw "Error: no location with that id";
    }

    foundLocation._id = foundLocation._id.toString();
    return foundLocation;
};

export const updateLocation = async (id, name, building, room) => {
    // checking every field
    let locationId = helpers.checkId(id, "id");
    name = helpers.checkString(name, "name");
    building = helpers.checkString(building, "building");
    room = helpers.checkString(room, "room");

    let locationCollection = await locations();
    let foundLocation = await locationCollection.findOne({_id: locationId});
    if(foundLocation===null){
        throw "Error: no location with that id";
    }

    // no duplicate names, but the location being updated does not count as a duplicate of itself
    let allLocations = await locationCollection.find({}).toArray();
    for(let l of allLocations){
        if(l._id.toString()!==locationId.toString() && l.name.toLowerCase()===name.toLowerCase()){
            throw "Error: a location with that name already exists";
        }
    }

    let updated_fields = {};
    updated_fields.name = name;
    updated_fields.building = building;
    updated_fields.room = room;

    let updatedLocation = await locationCollection.findOneAndUpdate(
        {_id: locationId},
        {$set: updated_fields},
        {returnDocument: "after"}
    );
    if(!updatedLocation){
        throw "Error: could not update the location";
    }

    updatedLocation._id = updatedLocation._id.toString();
    return updatedLocation;
};

// locations are never deleted, turning one off only stops new equipment being added there
export const setLocationActive = async (id, isActive) => {
    let locationId = helpers.checkId(id, "id");
    let active = undefined;
    if(isActive===true || isActive==="true"){
      active = true;
    }else if(isActive===false || isActive==="false"){
      active = false;
    }else{
      throw "Error: isActive has to be true or false";
    }

    let locationCollection = await locations();
    let updatedLocation = await locationCollection.findOneAndUpdate(
        {_id: locationId},
        {$set: {isActive: active}},
        {returnDocument: "after"}
    );
    if(!updatedLocation){
        throw "Error: no location with that id";
    }

    updatedLocation._id = updatedLocation._id.toString();
    return updatedLocation;
};
