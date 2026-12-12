import {Router} from 'express';
const router = Router();

// core 1, the landing page. part c
import {getAllEquipment} from '../data/equipment.js';
import {
  getEquipmentRequestStats, getTotalCheckouts,getAvailableEquipmentByCategory
} from '../data/reports.js';
router
  .route('/')
  .get(async (req, res) => {
    try {
      const availableItems = (await getAllEquipment({
        status: 'available'
      })).slice(0, 4);
      const totalCheckouts = await getTotalCheckouts();
      const popularItems = (await getEquipmentRequestStats())
        .filter((item) => item.count > 0)
        .slice(0, 5);
      const availabilityByCategory = await getAvailableEquipmentByCategory();
      res.render('home', {
        title: 'Technology Checkout System',
        stylesheet: 'home.css',
        availableItems: availableItems,
        totalCheckouts: totalCheckouts,
        popularItems: popularItems,
        availabilityByCategory: availabilityByCategory
      });
    } catch (e) {
      res.status(500).render('error', {
        title: 'Error',
        stylesheet: 'error.css',
        code: 500,
        message: 'Unable to load the home page.'
      });
    }
  });

export default router;