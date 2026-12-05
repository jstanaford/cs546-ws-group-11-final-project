import {Router} from 'express';
const router = Router();

// core 1, the landing page. part c
/*
CHANGE*/
const availableItems = [
    { name: 'Laptop', quantity: 5 },
    { name: 'Tablet', quantity: 10 }
];

const popularItems = [
    { name: 'Smartphone', checkouts: 15 },
    { name: 'Camera', checkouts: 8 }
];
router
  .route('/')
  .get(async (req, res) => {
    try {
      res.render('home', {
          title: 'Technology Checkout System',
          stylesheet: 'home.css',
          availableItems: availableItems,
          popularItems: popularItems
      });
    } catch (e) {
      res.status(500).json({error: e});
      console.error(e)
    }
  });

export default router;
