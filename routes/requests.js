import {Router} from 'express';
const router = Router();
import {createRequest, cancelRequest, getActiveLoans, getUserPendingRequests, getCheckoutHistory} from '../data/requests.js';
import {requireLogin} from './middleware.js';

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
        let equipmentId = req.params.id;
        return res.render('checkoutRequest', {title: 'Checkout Request', confirmation: false, equipmentId: equipmentId, stylesheet: 'request.css'});
    })
    .post(requireLogin, async (req, res) => {
        let requestInfo = req.body;
        if (!requestInfo || typeof requestInfo !== 'object') {
            return res.status(400).json({error: 'Please fill out the form.'});
        }

        if (!requestInfo.loanType || (requestInfo.loanType !== 'shortTerm' && requestInfo.loanType !== 'longTerm')) {
            return res.status(400).json({error: 'Please select a loan type.'})
        }

        if (requestInfo.agree !== true) {
            return res.status(400).json({error: 'Please agree to the loan terms.'});
        }
        try {
            const request = await createRequest(
                'checkout', 
                req.session.user._id, 
                req.params.id, 
                requestInfo.loanType, 
                false
            );
            return res.status(200).json({
                message: 'Your request has been submitted! What you can expect next is an admin will review your request and either approve or deny it. You can cancel the request at anytime on your dashboard.'
            });
        } catch (e) {
            if (typeof e === 'string') {
                return res.status(400).json({error: e});
            }
            return res.status(500).json({error: 'An error occurred while submitting the request.'});
        }
    });

router
    .route('/:id/cancel')
    .post(requireLogin, async (req, res) => {
        try {
            let cancelledRequest = await cancelRequest(req.params.id, req.session.user._id);
            return res.redirect('/dashboard');
        } catch (e) {
            if (typeof e === 'string') {
                return await renderDashboard(req, res, e);
            }
            return res.status(500).render('error', {title: '500 Error', code: 500, message: e});
        }
    });

router
    .route('/:id/renewal')
    .post(requireLogin, async (req, res) => {
        try {
            let renewalRequest = await createRequest(
                'renewal',
                req.session.user._id,
                req.params.id,
                req.body.loanType,
                false
            );
            return res.redirect('/dashboard');
        } catch (e) {
            if (typeof e === 'string') {
                return await renderDashboard(req, res, e);
            }
            return res.status(500).render('error', {title: '500 Error', code: 500, message: e});
        }
    });
export default router;
