import {Router} from 'express';
const router = Router();
import {
  getAllUsers,
  getUserById,
  createUser,
  updateUser,
  setUserRole,
  setUserActive,
  removeUser
} from '../../data/users.js';

// core 10, managing accounts and the admin role. part a
// already mounted at /admin/accounts behind the admin check in routes/index.js, so there is
// no role check written in this file

// anything that changes data redirects when it succeeds, so a refresh cannot post the form
// a second time. that means the success line has to survive one hop, and the session is
// where it waits. reading it also clears it so it shows up once and not on every page after
const takeMessage = (req) => {
  let message = req.session.accountsMessage;
  if (message === undefined) {
    return undefined;
  }

  delete req.session.accountsMessage;
  return message;
};

// the list page gets rendered from a few different places, so it is one function.
// handlebars cannot compare two values on its own, so the two flags each row needs get
// worked out here instead of in the template
const renderList = async (req, res, extras) => {
  const allUsers = await getAllUsers();

  let adminCount = 0;
  let rows = [];

  allUsers.forEach((user) => {
    if (user.role === 'admin') {
      adminCount = adminCount + 1;
    }

    rows.push({
      _id: user._id,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      role: user.role,
      adminNotes: user.adminNotes,
      isActive: user.isActive,
      isAdmin: user.role === 'admin',
      isSelf: user._id === req.session.user._id
    });
  });

  let page = {
    title: 'Account Management',
    stylesheet: 'accounts.css',
    accounts: rows,
    accountCount: rows.length,
    adminCount: adminCount
  };

  let carried = takeMessage(req);
  if (carried !== undefined) {
    page.success = carried;
  }

  if (extras !== undefined) {
    Object.keys(extras).forEach((key) => {
      page[key] = extras[key];
    });
  }

  return res.render('admin/accounts', page);
};

router
  .route('/')
  .get(async (req, res) => {
    try {
      return await renderList(req, res);
    } catch (e) {
      return res.status(500).render('error', {
        title: 'Something Went Wrong',
        code: 500,
        message: e
      });
    }
  })
  .post(async (req, res) => {
    // core 10.b, an admin making an account for somebody. unlike sign up this one can set
    // the role and the notes straight away
    let formInfo = req.body;

    if (!formInfo || typeof formInfo !== 'object') {
      try {
        res.status(400);
        return await renderList(req, res, {error: 'Error: you have to fill the form out'});
      } catch (e) {
        return res
          .status(500)
          .render('error', {title: 'Something Went Wrong', code: 500, message: e});
      }
    }

    try {
      const newUser = await createUser(
        formInfo.firstName,
        formInfo.lastName,
        formInfo.email,
        formInfo.password,
        formInfo.role,
        formInfo.adminNotes
      );

      req.session.accountsMessage = `Created the account for ${newUser.firstName} ${newUser.lastName}`;
      return res.redirect('/admin/accounts');
    } catch (e) {
      try {
        // handing back what they typed so the form is not blank again, except the password
        res.status(400);
        return await renderList(req, res, {
          error: e,
          showForm: true,
          firstName: formInfo.firstName,
          lastName: formInfo.lastName,
          email: formInfo.email,
          adminNotes: formInfo.adminNotes
        });
      } catch (e2) {
        return res
          .status(500)
          .render('error', {title: 'Something Went Wrong', code: 500, message: e2});
      }
    }
  });

router
  .route('/:userId')
  .get(async (req, res) => {
    try {
      const account = await getUserById(req.params.userId);

      return res.render('admin/account', {
        title: `${account.firstName} ${account.lastName}`,
        stylesheet: 'accounts.css',
        account: account,
        isSelf: account._id === req.session.user._id,
        success: takeMessage(req)
      });
    } catch (e) {
      return res.status(404).render('error', {
        title: 'Account Not Found',
        code: 404,
        message: e
      });
    }
  })
  .post(async (req, res) => {
    // core 10.b and 10.c, editing the name, the email and the notes
    let formInfo = req.body;

    try {
      if (!formInfo || typeof formInfo !== 'object') {
        throw 'Error: you have to fill the form out';
      }

      const account = await updateUser(
        req.params.userId,
        formInfo.firstName,
        formInfo.lastName,
        formInfo.email,
        formInfo.adminNotes
      );

      req.session.accountsMessage = `Saved the changes to ${account.firstName} ${account.lastName}`;
      return res.redirect(`/admin/accounts/${req.params.userId}`);
    } catch (e) {
      try {
        const account = await getUserById(req.params.userId);
        return res.status(400).render('admin/account', {
          title: `${account.firstName} ${account.lastName}`,
          stylesheet: 'accounts.css',
          account: account,
          isSelf: account._id === req.session.user._id,
          error: e
        });
      } catch (e2) {
        return res
          .status(404)
          .render('error', {title: 'Account Not Found', code: 404, message: e2});
      }
    }
  });

// core 10.d. a post and not a get, because this changes data
router.route('/:userId/role').post(async (req, res) => {
  try {
    const account = await setUserRole(req.params.userId, req.body.role, req.session.user._id);

    req.session.accountsMessage = `${account.firstName} ${account.lastName} is now ${account.role === 'admin' ? 'an administrator' : 'a standard user'}`;
    return res.redirect('/admin/accounts');
  } catch (e) {
    try {
      res.status(400);
      return await renderList(req, res, {error: e});
    } catch (e2) {
      return res
        .status(500)
        .render('error', {title: 'Something Went Wrong', code: 500, message: e2});
    }
  }
});

router.route('/:userId/active').post(async (req, res) => {
  try {
    // comes off a hidden field as a string, so compare rather than trust it
    const isActive = req.body.isActive === 'true';
    const account = await setUserActive(req.params.userId, isActive, req.session.user._id);

    req.session.accountsMessage = `${account.firstName} ${account.lastName} is now ${account.isActive ? 'active' : 'deactivated'}`;
    return res.redirect('/admin/accounts');
  } catch (e) {
    try {
      res.status(400);
      return await renderList(req, res, {error: e});
    } catch (e2) {
      return res
        .status(500)
        .render('error', {title: 'Something Went Wrong', code: 500, message: e2});
    }
  }
});

// the delete that is sometimes a deactivate, depending on whether the account has any loans
router.route('/:userId/delete').post(async (req, res) => {
  try {
    const result = await removeUser(req.params.userId, req.session.user._id);

    let message = `Deleted the account for ${result.user.firstName} ${result.user.lastName}`;
    if (result.outcome === 'deactivated') {
      message = `${result.user.firstName} ${result.user.lastName} has ${result.loanCount} loan records, so the account was deactivated instead of deleted and the history was kept`;
    }

    req.session.accountsMessage = message;
    return res.redirect('/admin/accounts');
  } catch (e) {
    try {
      res.status(400);
      return await renderList(req, res, {error: e});
    } catch (e2) {
      return res
        .status(500)
        .render('error', {title: 'Something Went Wrong', code: 500, message: e2});
    }
  }
});

export default router;
