import {Router} from 'express';
import {requireLogin} from './middleware.js';
const router = Router();

// core 11, joining and leaving a waitlist. part d
// add your routes above the export. already mounted at /waitlist in routes/index.js

router
    .route('/')
    .get(requireLogin, async (req, res) => {
        return res.render('waitlist', {title: 'Waitlist', stylesheet: 'waitlist.css'});
    });

router
    .route('/:id')
    .post(requireLogin, async (req, res) => {
        
    });

router
    .route('/:id/leave')
    .post(requireLogin, async (req, res) => {
        let equipmentId = req.params.id;
        try {

        } catch (e) {

        }
    });

router
    .route('/:id/accept')
    .post(requireLogin, async (req, res) => {

    });

router
    .route('/:id/decline')
    .post(requireLogin, async (req, res) => {

    });
export default router;
