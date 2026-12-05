import {Router} from 'express';
const router = Router();

// core 2, browsing and filtering the catalog. part c
// add your routes above the export. already mounted at /catalog in routes/index.js
//CHANGE
const locations = [
    {
        _id: 'location1',
        name: 'Library'
    },
    {
        _id: 'location2',
        name: 'Computer Lab'
    },
    {
        _id: 'location3',
        name: 'Technology Center'
    }
];

const equipment = [
    {
        name: 'MacBook Pro',
        iconType: 'laptop',
        categoryName: 'Laptops',
        status: 'available',
        locationName: 'Library',
        condition: 'good'
    },
    {
        name: 'Dell Monitor',
        iconType: 'monitor',
        categoryName: 'Monitors',
        status: 'checkedOut',
        locationName: 'Computer Lab',
        condition: 'new'
    },
    {
        name: 'Epson Projector',
        iconType: 'projector',
        categoryName: 'Projectors',
        status: 'reserved',
        locationName: 'Technology Center',
        condition: 'fair'
    },
    {
        name: 'HP Laptop',
        iconType: 'laptop',
        categoryName: 'Laptops',
        status: 'outOfService',
        locationName: 'Library',
        condition: 'damaged'
    }
];
router
  .route('/')
  .get(async (req, res) => {
    try {
      res.render('catalog', {
        title: 'Equipment Catalog',
        stylesheet: 'catalog.css',
        locations: locations,
        equipment: equipment
      });
    } catch (e) {
      res.status(500).json({error: e});
      console.error(e);
    }
  });

export default router;