import {ObjectId} from 'mongodb';
import {equipment, requests, waitlistEntries} from '../../config/mongoCollections.js';
import {
  createEquipment,
  setOutOfService,
  returnToService,
  retireEquipment
} from '../../data/equipment.js';

// equipment. part b
// the status here is only the starting point. the request and loan seeds point the reserved
// and checked out items at their real request and loan
export const seedEquipment = async (seededUsers, seededCatalog) => {
  let adminId = seededUsers.admin._id;
  let c = seededCatalog.categories;
  let l = seededCatalog.locations;

  let all = [];

  // 8 laptops, one of each condition at least
  let laptopConditions = ['new', 'good', 'good', 'fair', 'good', 'good', 'damaged', 'poor'];
  for (let i = 0; i < 8; i++) {
    let item = await createEquipment(
      'LAP-00' + (i + 1),
      'Laptop ' + (i + 1),
      'Dell',
      'Latitude',
      'Laptop for loan',
      c.laptop._id,
      l.library._id,
      {ram: '16 GB'},
      'laptop',
      laptopConditions[i]
    );
    all.push(item);
  }

  // 2 desktops
  for (let i = 0; i < 2; i++) {
    let item = await createEquipment(
      'DSK-00' + (i + 1),
      'Desktop ' + (i + 1),
      'HP',
      'Z4',
      'Desktop for loan',
      c.desktop._id,
      l.engLab._id,
      {ram: '32 GB'},
      'desktop',
      'good'
    );
    all.push(item);
  }

  // 4 monitors
  let monitorConditions = ['good', 'good', 'fair', 'new'];
  for (let i = 0; i < 4; i++) {
    let item = await createEquipment(
      'MON-00' + (i + 1),
      'Monitor ' + (i + 1),
      'Dell',
      '27 inch',
      'Monitor for loan',
      c.monitor._id,
      l.helpDesk._id,
      {size: '27 inch'},
      'monitor',
      monitorConditions[i]
    );
    all.push(item);
  }

  // 3 projectors
  let projectorConditions = ['good', 'good', 'poor'];
  for (let i = 0; i < 3; i++) {
    let item = await createEquipment(
      'PRJ-00' + (i + 1),
      'Projector ' + (i + 1),
      'Epson',
      'PowerLite',
      'Projector for loan',
      c.projector._id,
      l.library._id,
      {},
      'projector',
      projectorConditions[i]
    );
    all.push(item);
  }

  // 3 cameras
  let cameraConditions = ['good', 'new', 'fair'];
  for (let i = 0; i < 3; i++) {
    let item = await createEquipment(
      'CAM-00' + (i + 1),
      'Camera ' + (i + 1),
      'Canon',
      'R6',
      'Camera for loan',
      c.camera._id,
      l.library._id,
      {},
      'camera',
      cameraConditions[i]
    );
    all.push(item);
  }

  // any item not in here just stays available. "repaired" goes out of service and comes back,
  // so that one has some service history
  let statuses = {};
  statuses['LAP-003'] = 'checkedOut';
  statuses['LAP-004'] = 'reserved';
  statuses['LAP-005'] = 'onOffer';
  statuses['LAP-006'] = 'repaired';
  statuses['LAP-007'] = 'outOfService';
  statuses['LAP-008'] = 'retired';
  statuses['DSK-001'] = 'checkedOut';
  statuses['MON-002'] = 'checkedOut';
  statuses['PRJ-002'] = 'checkedOut';
  statuses['PRJ-003'] = 'outOfService';
  statuses['CAM-003'] = 'checkedOut';

  const equipmentCollection = await equipment();
  let byStatus = {reserved: [], checkedOut: [], onOffer: []};

  for (let i = 0; i < all.length; i++) {
    let status = statuses[all[i].assetTag];
    if (status === undefined) {
      continue;
    }

    if (status === 'outOfService') {
      all[i] = await setOutOfService(
        all[i]._id,
        adminId,
        all[i].condition,
        'Broken, sent for repair.'
      );
    } else if (status === 'retired') {
      all[i] = await retireEquipment(all[i]._id, adminId, 'Too old.');
    } else if (status === 'repaired') {
      await setOutOfService(all[i]._id, adminId, 'poor', 'Battery problem.');
      all[i] = await returnToService(all[i]._id, adminId, 'good', 'Battery replaced.');
    } else {
      // reserved, checkedOut and onOffer. only the status is set here
      // the _id comes back as a string, but mongo stores it as an ObjectId
      await equipmentCollection.updateOne(
        {_id: new ObjectId(all[i]._id)},
        {$set: {status: status}}
      );
      all[i].status = status;
      byStatus[status].push(all[i]);
    }
  }

  // finding each item by its asset tag
  let byTag = {};
  for (let item of all) {
    byTag[item.assetTag] = item;
  }

  // the people the seeded loans, request and waitlist belong to
  let maya = seededUsers.user._id;
  let omar = seededUsers.others[0]._id;
  let priya = seededUsers.others[1]._id;
  let day = 24 * 60 * 60 * 1000;
  let hour = 60 * 60 * 1000;
  let now = Date.now();

  // the five checked out items each need a loan. the loan itself is made by part e's seed,
  // this gives the item its currentLoanId and hands part e the details in loanFixtures.
  // dueInDays is how long from now it is due, a negative number means it is overdue
  let loans = [
    {tag: 'LAP-003', userId: priya, loanType: 'shortTerm', issuedDaysAgo: 7, dueInDays: 7},
    {tag: 'DSK-001', userId: omar, loanType: 'longTerm', issuedDaysAgo: 30, dueInDays: null},
    {tag: 'MON-002', userId: maya, loanType: 'shortTerm', issuedDaysAgo: 17, dueInDays: 13},
    {tag: 'PRJ-002', userId: priya, loanType: 'shortTerm', issuedDaysAgo: 10, dueInDays: -7},
    {tag: 'CAM-003', userId: maya, loanType: 'shortTerm', issuedDaysAgo: 6, dueInDays: 1}
  ];
  let loanFixtures = [];
  for (let l of loans) {
    let item = byTag[l.tag];
    let loanId = new ObjectId();
    let dueDate = null;
    if (l.dueInDays !== null) {
      dueDate = new Date(now + l.dueInDays * day);
    }
    await equipmentCollection.updateOne(
      {_id: new ObjectId(item._id)},
      {$set: {currentLoanId: loanId}}
    );
    item.currentLoanId = loanId.toString();

    let thefixture = {};
    thefixture.equipmentId = item._id;
    thefixture.userId = l.userId;
    thefixture.loanType = l.loanType;
    thefixture.issuedAt = new Date(now - l.issuedDaysAgo * day);
    thefixture.dueDate = dueDate;
    loanFixtures.push(thefixture);
  }

  // the reserved item has an approved request that nobody has picked up yet
  let requestCollection = await requests();
  let reservedItem = byTag['LAP-004'];
  let approved_request = {};

  approved_request.type = 'checkout';
  approved_request.userId = new ObjectId(omar);
  approved_request.equipmentId = new ObjectId(reservedItem._id);
  approved_request.loanId = null;
  approved_request.loanType = 'shortTerm';
  approved_request.status = 'approved';
  approved_request.fromWaitlist = false;
  approved_request.termsAcceptedAt = new Date(now - 2 * day);
  approved_request.requestedAt = new Date(now - 2 * day);
  approved_request.decidedAt = new Date(now - 1 * day);
  approved_request.decidedBy = new ObjectId(adminId);
  approved_request.denialReason = null;

  let requestInfo = await requestCollection.insertOne(approved_request);
  await equipmentCollection.updateOne(
    {_id: new ObjectId(reservedItem._id)},
    {$set: {currentRequestId: requestInfo.insertedId}}
  );
  reservedItem.currentRequestId = requestInfo.insertedId.toString();

  // the on offer item has a waitlist. the first person has the offer, the second is still waiting.
  // the offer runs out after the category's waitlistOfferHours
  let waitlistCollection = await waitlistEntries();
  let offeredItem = byTag['LAP-005'];
  let offeredAt = new Date(now - 1 * hour);

  let offered_entry = {};
  offered_entry.equipmentId = new ObjectId(offeredItem._id);
  offered_entry.userId = new ObjectId(maya);
  offered_entry.loanType = 'shortTerm';

  offered_entry.status = 'offered';
  offered_entry.joinedAt = new Date(now - 3 * day);
  offered_entry.offeredAt = offeredAt;
  offered_entry.offerExpiresAt = new Date(offeredAt.getTime() + c.laptop.waitlistOfferHours * hour);
  offered_entry.resolvedAt = null;
  let offeredInfo = await waitlistCollection.insertOne(offered_entry);

  let waiting_entry = {};
  waiting_entry.equipmentId = new ObjectId(offeredItem._id);
  waiting_entry.userId = new ObjectId(priya);
  waiting_entry.loanType = 'shortTerm';
  waiting_entry.status = 'waiting';
  waiting_entry.joinedAt = new Date(now - 2 * day);
  waiting_entry.offeredAt = null;
  waiting_entry.offerExpiresAt = null;

  waiting_entry.resolvedAt = null;

  await waitlistCollection.insertOne(waiting_entry);

  await equipmentCollection.updateOne(
    {_id: new ObjectId(offeredItem._id)},
    {$set: {currentWaitlistEntryId: offeredInfo.insertedId}}
  );

  offeredItem.currentWaitlistEntryId = offeredInfo.insertedId.toString();

  return {all: all, byStatus: byStatus, loanFixtures: loanFixtures, count: all.length};
};
