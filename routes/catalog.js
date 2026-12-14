import {Router} from 'express';
const router = Router();

import {getAllEquipment} from '../data/equipment.js';
import {getAllCategories} from '../data/categories.js';
import {getAllLocations} from '../data/locations.js';

// core 2, browsing and filtering the catalog. part c
// add your routes above the export. already mounted at /catalog in routes/index.js

router
  .route('/')
  .get(async (req, res) => {
    try {
        const locations = await getAllLocations();
        const equipment = await getAllEquipment({
            search: req.query.search,
            status: req.query.filterAvailable,
            condition: req.query.filterCondition,
            locationId: req.query.filterLocation
        });
        let sortBy="default";
        if(req.query.sortBy){
            sortBy = req.query.sortBy;
        }
        if (sortBy === 'nameAsc') {
            equipment.sort((a, b) => a.name.localeCompare(b.name));
        }
        else if (sortBy === 'nameDesc') {
            equipment.sort((a, b) => b.name.localeCompare(a.name));
        }
        else if (sortBy === 'availability') {
            equipment.sort((a, b) => {
                if (a.status === 'available' && b.status !== 'available'){
                    return -1;
                }
                if (a.status !== 'available' && b.status === 'available'){
                    return 1;
                }
                return a.name.localeCompare(b.name);
            });
        }
        else if (sortBy === 'conditionAsc') {
            equipment.sort((a, b) => a.condition.localeCompare(b.condition));
        }
        else if (sortBy === 'conditionDesc') {
            equipment.sort((a, b) => b.condition.localeCompare(a.condition));
        }
        const categories = await getAllCategories();
        equipment.forEach(item => {
            const location = locations.find(location => location._id.toString() === item.locationId.toString());
            if (location) {
            item.locationName = location.name;
            } else {
            item.locationName = 'Unknown';
            }
        });
        if (sortBy === 'locationAsc') {
            equipment.sort((a, b) => a.locationName.localeCompare(b.locationName));
        }
        else if (sortBy === 'locationDesc') {
            equipment.sort((a, b) => b.locationName.localeCompare(a.locationName));
        }
        equipment.forEach(item => {
            const category = categories.find(category => category._id.toString() === item.categoryId.toString());
            if (category) {
            item.categoryName = category.name;
            } else {
            item.categoryName = 'Unknown';
            }
        });
        res.render('catalog', {
            title: 'Equipment Catalog',
            stylesheet: 'catalog.css',
            locations: locations,
            equipment: equipment,
            categories: categories,
            sortDefault: sortBy === 'default',
            sortNameAsc: sortBy === 'nameAsc',
            sortNameDesc: sortBy === 'nameDesc',
            sortAvailability: sortBy === 'availability',
            sortConditionAsc: sortBy === 'conditionAsc',
            sortConditionDesc: sortBy === 'conditionDesc',
            sortLocationAsc: sortBy === 'locationAsc',
            sortLocationDesc: sortBy === 'locationDesc'
        });
        } catch (e) {
        // a string is a validation failure from the data layer, so thats the users bad input
        if (typeof e === 'string') {
            return res.status(400).render('error', {
                title: 'Error',
                stylesheet: 'error.css',
                code: 400,
                message: e
            });
        }
        res.status(500).render('error', {
            title: 'Error',
            stylesheet: 'error.css',
            code: 500,
            message: 'Unable to load the equipment catalog.'
        });
        }
  });

export default router;