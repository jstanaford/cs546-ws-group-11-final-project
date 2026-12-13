import {Router} from 'express';
import {requireLogin} from './middleware.js';
import {getUserPendingRequests, getCheckoutHistory, getActiveLoansWithRenewalStatus} from '../data/requests.js';

const router = Router();

// core 5, a user's own equipment dashboard. part d
// add your routes above the export. already mounted at /dashboard in routes/index.js

router
    .route('/')
    .get(requireLogin, async (req, res) => {
        try {
            const userId = req.session.user._id;

            const activeLoans = await getActiveLoansWithRenewalStatus(userId);
            const currentEquip = activeLoans.length > 0;
            
            const allPendingRequests = await getUserPendingRequests(userId);
            const pendingRequest = allPendingRequests.length > 0;

            const checkoutHistory = await getCheckoutHistory(userId);

            return res.render('dashboard', {
                title: 'Equipment Dashboard', 
                stylesheet: 'dashboard.css',
                currentEquip: currentEquip,
                equipment: activeLoans,
                pendingRequest: pendingRequest,
                request: allPendingRequests,
                checkoutHistory: checkoutHistory
            });
        } catch (e) {
            return res.status(500).render('error', {title: '500 Error', code: 500, message: e});
        }
    });

export default router;
