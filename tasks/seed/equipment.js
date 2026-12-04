
import {ObjectId} from "mongodb";
import {equipment} from "../../config/mongoCollections.js";
import {createEquipment, setOutOfService, returnToService, retireEquipment} from "../../data/equipment.js";

// equipment. part b
// the status here is only the starting point. the request and loan seeds point the reserved
// and checked out items at their real request and loan
export const seedEquipment = async (seededUsers, seededCatalog) => {
  let adminId = seededUsers.admin._id;
  let c = seededCatalog.categories;
  let l = seededCatalog.locations;

  let all = [];

  // 8 laptops, one of each condition at least
  let laptopConditions = ["new", "good", "good", "fair", "good", "good", "damaged", "poor"];
  for(let i=0; i<8; i++){
    let item = await createEquipment("LAP-00"+(i+1), "Laptop "+(i+1), "Dell", "Latitude", "Laptop for loan", c.laptop._id, l.library._id, {details: "16 GB RAM"}, "laptop", laptopConditions[i]);
    all.push(item);
  }

  // 2 desktops
  for(let i=0; i<2; i++){
    let item = await createEquipment("DSK-00"+(i+1), "Desktop "+(i+1), "HP", "Z4", "Desktop for loan", c.desktop._id, l.engLab._id, {details: "32 GB RAM"}, "desktop", "good");
    all.push(item);
  }

  // 4 monitors
  let monitorConditions = ["good", "good", "fair", "new"];
  for(let i=0; i<4; i++){
    let item = await createEquipment("MON-00"+(i+1), "Monitor "+(i+1), "Dell", "27 inch", "Monitor for loan", c.monitor._id, l.helpDesk._id, {details: "27 inch screen"}, "monitor", monitorConditions[i]);
    all.push(item);
  }

  // 3 projectors
  let projectorConditions = ["good", "good", "poor"];
  for(let i=0; i<3; i++){
    let item = await createEquipment("PRJ-00"+(i+1), "Projector "+(i+1), "Epson", "PowerLite", "Projector for loan", c.projector._id, l.library._id, {}, "projector", projectorConditions[i]);
    all.push(item);
  }

  // 3 cameras
  let cameraConditions = ["good", "new", "fair"];
  for(let i=0; i<3; i++){
    let item = await createEquipment("CAM-00"+(i+1), "Camera "+(i+1), "Canon", "R6", "Camera for loan", c.camera._id, l.library._id, {}, "camera", cameraConditions[i]);
    all.push(item);
  }

  // any item not in here just stays available. "repaired" goes out of service and comes back,
  // so that one has some service history
  let statuses = {};
  statuses["LAP-003"] = "checkedOut";
  statuses["LAP-004"] = "reserved";
  statuses["LAP-005"] = "onOffer";
  statuses["LAP-006"] = "repaired";
  statuses["LAP-007"] = "outOfService";
  statuses["LAP-008"] = "retired";
  statuses["DSK-001"] = "checkedOut";
  statuses["MON-002"] = "checkedOut";
  statuses["PRJ-002"] = "checkedOut";
  statuses["PRJ-003"] = "outOfService";
  statuses["CAM-003"] = "checkedOut";

  const equipmentCollection = await equipment();
  let byStatus = {reserved: [], checkedOut: [], onOffer: []};

  for(let i=0; i<all.length; i++){
    let status = statuses[all[i].assetTag];
    if(status===undefined){
      continue;
    }

    if(status==="outOfService"){
      all[i] = await setOutOfService(all[i]._id, adminId, all[i].condition, "Broken, sent for repair.");
    }else if(status==="retired"){
      all[i] = await retireEquipment(all[i]._id, adminId, "Too old.");
    }else if(status==="repaired"){
      await setOutOfService(all[i]._id, adminId, "poor", "Battery problem.");
      all[i] = await returnToService(all[i]._id, adminId, "good", "Battery replaced.");
    }else{
      // reserved, checkedOut and onOffer. only the status is set here
      // the _id comes back as a string, but mongo stores it as an ObjectId
      await equipmentCollection.updateOne({_id: new ObjectId(all[i]._id)}, {$set: {status: status}});
      all[i].status = status;
      byStatus[status].push(all[i]);
    }
  }

  return {all: all, byStatus: byStatus, count: all.length};
};
