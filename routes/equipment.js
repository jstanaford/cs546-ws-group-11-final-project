import {Router} from 'express';
const router = Router();

// core 3, the individual equipment page. part c
// add your routes above the export. already mounted at /equipment in routes/index.js
//CHANGE
router
  .route('/:id')
  .get(async (req, res) => {
    try {
        const equipment = {
    _id: req.params.id,
    name: 'MacBook Pro 14',
    description: 'Apple laptop for academic and development work.',
    iconType: 'laptop',
    model: 'M3 Pro',
    manufacturer: 'Apple',
    status: 'available',
    condition: 'good',
    specifications: {
        Processor: 'M3 Pro',
        Memory: '18GB',
        Storage: '512GB'
    }
};

const location = {
    name: 'Library Service Desk',
    building: 'Samuel C. Williams Library',
    room: '1st Floor'
};

const category = {
    name: 'Laptop'
};
      res.render('equipment', {
          title: 'Equipment Details',
          stylesheet: 'equipment.css',
          equipment: equipment,
          location: location,
          category: category
      });
    } catch (e) {
      res.status(500).json({error: e});
      console.error(e)
    }
  });

export default router;
