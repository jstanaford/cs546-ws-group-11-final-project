import {Router} from 'express';
import {requireLogin} from './middleware.js';
import {
  waitlistEntriesWithPosition,
  createWaitlistEntry,
  leaveWaitlistQueue,
  acceptWaitlistOffer,
  declineWaitlistOffer
} from '../data/waitlistQueue.js';
const router = Router();

// core 11, joining and leaving a waitlist. part d
// add your routes above the export. already mounted at /waitlist in routes/indexrouterouter
router.route('/').get(requireLogin, async (req, res) => {
  try {
    let userId = req.session.user._id;
    const waitlistEntries = await waitlistEntriesWithPosition(userId);
    return res.render('waitlist', {
      title: 'Waitlist',
      waitlistItems: waitlistEntries,
      stylesheet: 'waitlist.css'
    });
  } catch (e) {
    if (typeof e === 'string') {
      return res.status(400).render('error', {
        title: 'Error',
        error: e,
        stylesheet: 'error.css'
      });
    }
    return res.status(500).render('error', {
      title: 'Error',
      error: e,
      stylesheet: 'error.css'
    });
  }
});

router.route('/:id').post(requireLogin, async (req, res) => {
  try {
    let userId = req.session.user._id;
    let equipmentId = req.params.id;
    let loanType = req.body.loanType;

    await createWaitlistEntry(userId, equipmentId, loanType);
    return res.redirect('/waitlist');
  } catch (e) {
    if (typeof e === 'string') {
      return res.status(400).render('error', {
        title: 'Error',
        error: e,
        stylesheet: 'error.css'
      });
    }
    return res.status(500).render('error', {
      title: 'Error',
      error: e,
      stylesheet: 'error.css'
    });
  }
});

router.route('/:id/leave').post(requireLogin, async (req, res) => {
  try {
    let userId = req.session.user._id;
    let equipmentId = req.params.id;

    await leaveWaitlistQueue(userId, equipmentId);
    return res.redirect('/waitlist');
  } catch (e) {
    if (typeof e === 'string') {
      return res.status(400).render('error', {
        title: 'Error',
        error: e,
        stylesheet: 'error.css'
      });
    }
  }
});

router.route('/:id/accept').post(requireLogin, async (req, res) => {
  try {
    let userId = req.session.user._id;
    let equipmentId = req.params.id;

    await acceptWaitlistOffer(userId, equipmentId);
    return res.redirect('/waitlist');
  } catch (e) {
    if (typeof e === 'string') {
      return res.status(400).render('error', {
        title: 'Error',
        error: e,
        stylesheet: 'error.css'
      });
    }
    return res.status(500).render('error', {
      title: 'Error',
      error: e,
      stylesheet: 'error.css'
    });
  }
});

router.route('/:id/decline').post(requireLogin, async (req, res) => {
  try {
    let userId = req.session.user._id;
    let equipmentId = req.params.id;

    await declineWaitlistOffer(userId, equipmentId);
    return res.redirect('/waitlist');
  } catch (e) {
    if (typeof e === 'string') {
      return res.status(400).render('error', {
        title: 'Error',
        error: e,
        stylesheet: 'error.css'
      });
    }
    return res.status(500).render('error', {
      title: 'Error',
      error: e,
      stylesheet: 'error.css'
    });
  }
});

export default router;
