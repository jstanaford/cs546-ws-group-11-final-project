import {Router} from 'express';
const router = Router();

// core 3, the individual equipment page. part c
// add your routes above the export. already mounted at /equipment in routes/index.js
import {getEquipmentById} from '../data/equipment.js';
import {getCategoryById} from '../data/categories.js';
import {getLocationById} from '../data/locations.js';
router
  .route('/:id')
  .get(async (req, res) => {
    try {
        const equipment = await getEquipmentById(req.params.id);
        const location = await getLocationById(equipment.locationId);
        const category = await getCategoryById(equipment.categoryId);
        const isAvailable = equipment.status === 'available';
        const canJoinWaitlist = equipment.status === 'checkedOut';
        res.render('equipment', {
            title: 'Equipment Details',
            stylesheet: 'equipment.css',
            equipment: equipment,
            location: location,
            category: category,
            isAvailable: isAvailable,
            canJoinWaitlist: canJoinWaitlist
        });
    }
    catch (e) {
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
        if (typeof e === 'string' && e.includes('no category with that id')) {
            return res.status(404).render('error', {
                title: 'Category Not Found',
                code: 404,
                message: 'The category associated with this equipment could not be found.'
            });
        }
        if (typeof e === 'string' && e.includes('no location with that id')) {
            return res.status(404).render('error', {
                title: 'Location Not Found',
                code: 404,
                message: 'The location associated with this equipment could not be found.'
            });
        }
        if (typeof e === 'string' && (e.includes('id has to be given') || e.includes('cannot be an empty string'))) {
            return res.status(400).render('error', {
                title: 'Invalid Equipment ID',
                code: 400,
                message: 'An equipment ID must be provided.'
            });
        }
        return res.status(500).render('error', {
            title: 'Server Error',
            code: 500,
            message: 'An unexpected error occurred while retrieving equipment.'
        });
    }
  });

export default router;