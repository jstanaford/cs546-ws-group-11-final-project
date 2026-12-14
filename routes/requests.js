import {Router} from 'express';
const router = Router();
import {
  createRequest,
  cancelRequest,
  getActiveLoans,
  getUserPendingRequests,
  getCheckoutHistory
} from '../data/requests.js';
import {requireLogin} from './middleware.js';
import {getEquipmentById} from '../data/equipment.js';

// core 4, requesting a checkout and cancelling one. part d
// add your routes above the export. already mounted at /requests in routes/index.js

const renderDashboard = async (req, res, error = null) => {
  const userId = req.session.user._id;
  const activeLoans = await getActiveLoans(userId);
  const pendingRequests = await getUserPendingRequests(userId);
  const checkoutHistory = await getCheckoutHistory(userId);

  return res.status(error ? 400 : 200).render('dashboard', {
    title: 'Equipment Dashboard',
    stylesheet: 'dashboard.css',
    currentEquip: activeLoans.length !== 0,
    equipment: activeLoans,
    pendingRequest: pendingRequests.length !== 0,
    request: pendingRequests,
    checkoutHistory: checkoutHistory,
    error: error
  });
};

router
  .route('/:id')
  .get(requireLogin, async (req, res) => {
    try {
      // getEquipmentById checks the id and that the item exists, same as the equipment page
      const equipment = await getEquipmentById(req.params.id);
      let equipmentId = equipment._id;
      return res.render('checkoutRequest', {
        title: 'Checkout Request',
        confirmation: false,
        equipmentId: equipmentId,
        stylesheet: 'request.css'
      });
    } catch (e) {
      if (typeof e === 'string' && e.includes('no equipment with that id')) {
        return res.status(404).render('error', {
          title: 'Equipment Not Found',
          code: 404,
          message: 'The requested equipment could not be found.'
        });
      }
      if (typeof e === 'string' && e.includes('is not a valid id')) {
        return res.status(400).render('error', {
          title: 'Invalid Equipment ID',
          code: 400,
          message: 'The provided equipment ID is invalid.'
        });
      }
      return res.status(500).render('error', {
        title: 'Server Error',
        code: 500,
        message: 'An unexpected error occurred while loading the checkout request.'
      });
    }
  })
  .post(requireLogin, async (req, res) => {
    let requestInfo = req.body;
    if (!requestInfo || typeof requestInfo !== 'object') {
      return res.status(400).json({error: 'Please fill out the form.'});
    }

    if (
      !requestInfo.loanType ||
      (requestInfo.loanType !== 'shortTerm' && requestInfo.loanType !== 'longTerm')
    ) {
      return res.status(400).json({error: 'Please select a loan type.'});
    }

    if (requestInfo.agree !== true) {
      return res.status(400).json({error: 'Please agree to the loan terms.'});
    }
    try {
      await createRequest(
        'checkout',
        req.session.user._id,
        req.params.id,
        requestInfo.loanType,
        false
      );
      return res.status(200).json({
        message:
          'Your request has been submitted! What you can expect next is an admin will review your request and either approve or deny it. You can cancel the request at anytime on your dashboard.'
      });
    } catch (e) {
      if (typeof e === 'string') {
        return res.status(400).json({error: e});
      }
      return res.status(500).json({error: 'An error occurred while submitting the request.'});
    }
  });

router.route('/:id/cancel').post(requireLogin, async (req, res) => {
  try {
    await cancelRequest(req.params.id, req.session.user._id);
    return res.redirect('/dashboard');
  } catch (e) {
    if (typeof e === 'string') {
      return await renderDashboard(req, res, e);
    }
    return res.status(500).render('error', {title: '500 Error', code: 500, message: e});
  }
});

router.route('/:id/renewal').post(requireLogin, async (req, res) => {
  try {
    await createRequest('renewal', req.session.user._id, req.params.id, req.body.loanType, false);
    return res.redirect('/dashboard');
  } catch (e) {
    if (typeof e === 'string') {
      return await renderDashboard(req, res, e);
    }
    return res.status(500).render('error', {title: '500 Error', code: 500, message: e});
  }
});
export default router;
