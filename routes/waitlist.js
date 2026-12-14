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

router.route('/:id')
    .get(requireLogin, async (req, res) => {
        let equipmentId = req.params.id;
        return res.render('waitlistRequest', {
            title: 'Join Waitlist',
            confirmation: false,
            equipmentId: equipmentId,
            stylesheet: 'waitlist.css'
        });
    })
    .post(requireLogin, async (req, res) => {
    try {
        let requestInfo = req.body;
        if (!requestInfo || typeof requestInfo !== 'object') {
        return res.status(400).json({error: 'Please fill out the form.'});
        }
        
        if (!requestInfo.loanType || (requestInfo.loanType !== 'shortTerm' && requestInfo.loanType !== 'longTerm')) {
        return res.status(400).json({error: 'Please select a loan type.'});
        }
        
        if (requestInfo.agree !== true) {
        return res.status(400).json({error: 'Please agree to the loan terms.'});
        }

        const waitlistEntry = await createWaitlistEntry(req.session.user._id, req.params.id, requestInfo.loanType);
        return res.status(200).json({
            message:
            'You have joined the queue! You can view your position on the waitlist at your waitlist views and choose if you want to leave the queue.'
        });
    } catch (e) {
        if (typeof e === 'string') {
        return res.status(400).json({error: e});
        }
        return res.status(500).json({error: 'An error occurred while submitting the request.'});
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

    const result = await acceptWaitlistOffer(userId, equipmentId);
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

    const result = await declineWaitlistOffer(userId, equipmentId);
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
