import {Router} from 'express';
const router = Router();
import {getEquipmentByAssetTag} from '../../data/equipment.js';
import {getCategoryById} from '../../data/categories.js';
import {getLocationById} from '../../data/locations.js';

// extra 1, the asset tag quick lookup. part b
// already mounted at /admin/lookup in routes/index.js

router.route('/').get(async (req, res) => {
  let assetTag = req.query.assetTag;

  // nothing typed yet, just show the box
  if (assetTag === undefined) {
    return res.render('admin/lookup', {
      title: 'Asset Tag Lookup',
      stylesheet: 'adminEquipment.css'
    });
  }

  // something was sent but it is not a real asset tag
  if (typeof assetTag !== 'string' || assetTag.trim().length === 0) {
    return res.status(400).render('admin/lookup', {
      title: 'Asset Tag Lookup',
      stylesheet: 'adminEquipment.css',
      error: 'Error: you have to enter an asset tag'
    });
  }
  assetTag = assetTag.trim();

  try {
    let item = await getEquipmentByAssetTag(assetTag);
    let category = await getCategoryById(item.categoryId);
    let location = await getLocationById(item.locationId);

    return res.render('admin/lookup', {
      title: 'Asset Tag Lookup',
      stylesheet: 'adminEquipment.css',
      assetTag: assetTag,
      item: item,
      categoryName: category.name,
      locationName: location.name + ', ' + location.building + ' ' + location.room
    });
  } catch (e) {
    let message = 'Error: something went wrong on the server';

    let code = 500;
    // the tag was fine, there is just no item with it
    if (typeof e === 'string') {
      message = e;
      code = 404;
    }
    return res.status(code).render('admin/lookup', {
      title: 'Asset Tag Lookup',
      stylesheet: 'adminEquipment.css',
      assetTag: assetTag,
      error: message
    });
  }
});

export default router;
