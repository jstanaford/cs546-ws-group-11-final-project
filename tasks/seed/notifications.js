import {equipment, notifications, requests, users} from '../../config/mongoCollections.js';

// extra 2, the notification center. part a
//
// a notification points at a request, so this runs last. it reads the requests collection
// rather than taking them off seededRequests, because that way it does not depend on what
// shape another part's seed decides to return and it starts producing data the moment
// somebody seeds an approved request.
//
// no requests yet means no notifications, and that is correct rather than something to work
// around. faking a requestId would leave a pointer to a document that does not exist
export const seedNotifications = async () => {
  const userCollection = await users();
  let adminCursor = userCollection.find({role: 'admin', isActive: true}, {projection: {_id: 1}});
  let admins = await adminCursor.toArray();

  if (admins.length === 0) {
    return {count: 0};
  }

  // anything that has been approved has been through the approve flow, which is what writes
  // a notification in the first place
  const requestCollection = await requests();
  let requestCursor = requestCollection
    .find({status: {$in: ['approved', 'issued', 'released']}})
    .sort({decidedAt: -1, _id: -1})
    .limit(4);
  let approvedRequests = await requestCursor.toArray();

  if (approvedRequests.length === 0) {
    return {count: 0};
  }

  const equipmentCollection = await equipment();
  let newNotifications = [];
  let position = 0;

  for (const request of approvedRequests) {
    let item = await equipmentCollection.findOne(
      {_id: request.equipmentId},
      {projection: {assetTag: 1}}
    );

    let assetTag = 'an item';
    if (item !== null) {
      assetTag = item.assetTag;
    }

    let decidedAt = request.decidedAt;
    if (decidedAt === undefined || decidedAt === null) {
      decidedAt = new Date();
    }

    // the newest two stay unread so the unread count on the page is worth looking at, and
    // the older ones come through already read
    let isRead = position >= 2;

    admins.forEach((admin) => {
      newNotifications.push({
        adminId: admin._id,
        type: 'requestApproved',
        message: `Request for ${assetTag} was approved.`,
        requestId: request._id,
        isRead: isRead,
        createdAt: decidedAt
      });
    });

    position = position + 1;
  }

  const notificationCollection = await notifications();
  let insertInfo = await notificationCollection.insertMany(newNotifications);

  return {count: insertInfo.insertedCount};
};
