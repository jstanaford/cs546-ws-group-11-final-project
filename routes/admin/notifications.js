import {Router} from 'express';
const router = Router();
import {
  getNotificationsForAdmin,
  getUnreadCount,
  setNotificationRead
} from '../../data/notifications.js';

// extra 2, the notification center. part a
// already mounted at /admin/notifications behind the admin check in routes/index.js, so there
// is no role check written in this file
//
// the read toggle is our ajax form. it answers json and the page updates the one row in place
// rather than reloading, because losing your scroll position every time you read something
// makes a long list unusable

router.route('/').get(async (req, res) => {
  try {
    const allNotifications = await getNotificationsForAdmin(req.session.user._id);
    const unreadCount = await getUnreadCount(req.session.user._id);

    return res.render('admin/notifications', {
      title: 'Notifications',
      stylesheet: 'notifications.css',
      notifications: allNotifications,
      notificationCount: allNotifications.length,
      unreadCount: unreadCount,
      hasNotifications: allNotifications.length > 0
    });
  } catch (e) {
    return res.status(500).render('error', {
      title: 'Something Went Wrong',
      code: 500,
      message: e
    });
  }
});

// extra 2.b. the adminId goes into the data function so one administrator cannot mark
// somebody else's copy, even by posting an id that does not belong to them
router.route('/:notificationId/read').post(async (req, res) => {
  try {
    if (!req.body || typeof req.body !== 'object') {
      throw 'Error: isRead has to be sent with the request';
    }

    // json from fetch arrives as a real boolean, a form field would arrive as a string, so
    // this accepts either rather than trusting one shape
    let isRead = req.body.isRead;
    if (typeof isRead === 'string') {
      isRead = isRead === 'true';
    }

    const notification = await setNotificationRead(
      req.params.notificationId,
      req.session.user._id,
      isRead
    );

    // the script posts json, the plain form posts a urlencoded body. answering json to a
    // form post would put raw json on the screen for anyone with javascript off, so the
    // two get different answers and both of them work
    if (!req.is('application/json')) {
      return res.redirect('/admin/notifications');
    }

    const unreadCount = await getUnreadCount(req.session.user._id);

    return res.json({
      _id: notification._id,
      isRead: notification.isRead,
      unreadCount: unreadCount
    });
  } catch (e) {
    if (!req.is('application/json')) {
      return res.status(400).render('error', {
        title: 'Something Went Wrong',
        code: 400,
        message: e
      });
    }

    return res.status(400).json({error: e});
  }
});

export default router;
