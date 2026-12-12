import {notifications, users} from '../config/mongoCollections.js';
import * as helpers from '../helpers/validation.js';

// extra 2, the notification center. part a
//
// the proposal says read state is per administrator, so one approval writes one document for
// each active administrator rather than one shared document with a list of who has read it.
// that is why every function here takes an adminId and filters on it. an administrator can
// only ever see or change their own copy

// what a notification looks like going out to a template. the dates come back as Date
// objects, which handlebars prints in full, so the readable version gets built here
const presentNotification = (notification) => {
  if (notification === null || notification === undefined) {
    return notification;
  }

  return {
    _id: notification._id.toString(),
    adminId: notification.adminId.toString(),
    type: notification.type,
    message: notification.message,
    requestId: notification.requestId === null ? null : notification.requestId.toString(),
    isRead: notification.isRead,
    createdAt: notification.createdAt,
    createdOn: notification.createdAt.toLocaleString('en-US', {
      dateStyle: 'medium',
      timeStyle: 'short'
    })
  };
};

// this is the one part e calls from the approve flow. it fans the approval out to every
// active administrator and returns how many it wrote, so the caller can log it if it wants.
// it does not throw when there are no administrators, because an approval should not fail
// just because nobody is left to notify
export const createApprovalNotifications = async (requestId, assetTag, createdAt) => {
  let requestObjectId = helpers.checkId(requestId, 'requestId');
  assetTag = helpers.sanitize(helpers.checkString(assetTag, 'assetTag'));

  let stamp = createdAt;
  if (stamp === undefined || stamp === null) {
    stamp = new Date();
  }
  if (!(stamp instanceof Date) || isNaN(stamp.getTime())) {
    throw 'Error: createdAt has to be a valid date';
  }

  const userCollection = await users();
  let adminCursor = userCollection.find({role: 'admin', isActive: true}, {projection: {_id: 1}});
  let admins = await adminCursor.toArray();

  if (admins.length === 0) {
    return {count: 0};
  }

  let newNotifications = [];

  admins.forEach((admin) => {
    newNotifications.push({
      adminId: admin._id,
      type: 'requestApproved',
      message: `Request for ${assetTag} was approved.`,
      requestId: requestObjectId,
      isRead: false,
      createdAt: stamp
    });
  });

  const notificationCollection = await notifications();
  let insertInfo = await notificationCollection.insertMany(newNotifications);

  if (insertInfo.insertedCount !== newNotifications.length) {
    throw 'Error: could not write the approval notifications';
  }

  return {count: insertInfo.insertedCount};
};

// extra 2.a and 2.c. newest first, and only the ones belonging to this administrator
export const getNotificationsForAdmin = async (adminId) => {
  let adminObjectId = helpers.checkId(adminId, 'adminId');

  const notificationCollection = await notifications();
  let notificationCursor = notificationCollection
    .find({adminId: adminObjectId})
    .sort({createdAt: -1, _id: -1});
  let allNotifications = await notificationCursor.toArray();

  let notificationListPlaceholder = [];

  allNotifications.forEach((notification) => {
    notificationListPlaceholder.push(presentNotification(notification));
  });

  return notificationListPlaceholder;
};

// the unread tally for one administrator. the adminId and isRead index covers this exactly
export const getUnreadCount = async (adminId) => {
  let adminObjectId = helpers.checkId(adminId, 'adminId');

  const notificationCollection = await notifications();
  return await notificationCollection.countDocuments({adminId: adminObjectId, isRead: false});
};

export const getNotificationById = async (id, adminId) => {
  let notificationId = helpers.checkId(id, 'id');
  let adminObjectId = helpers.checkId(adminId, 'adminId');

  const notificationCollection = await notifications();
  let found = await notificationCollection.findOne({_id: notificationId, adminId: adminObjectId});

  if (found === null) {
    throw 'Error: no notification with that id on this account';
  }

  return presentNotification(found);
};

// extra 2.b, and it goes both directions so a read notification can be put back to unread.
// the adminId is part of the filter and not just checked beforehand, so one administrator
// cannot change somebody else's copy even by posting an id that is not theirs
export const setNotificationRead = async (id, adminId, isRead) => {
  let notificationId = helpers.checkId(id, 'id');
  let adminObjectId = helpers.checkId(adminId, 'adminId');

  if (typeof isRead !== 'boolean') {
    throw 'Error: isRead must be true or false';
  }

  const notificationCollection = await notifications();
  let updatedInfo = await notificationCollection.findOneAndUpdate(
    {_id: notificationId, adminId: adminObjectId},
    {$set: {isRead: isRead}},
    {returnDocument: 'after'}
  );

  if (updatedInfo === null) {
    throw 'Error: no notification with that id on this account';
  }

  return presentNotification(updatedInfo);
};
