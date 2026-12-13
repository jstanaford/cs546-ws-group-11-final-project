import {Router} from 'express';
const router = Router();
import {ObjectId} from 'mongodb';
import * as helpers from '../../helpers/validation.js';
import {
  createEquipment,
  getAllEquipment,
  getEquipmentById,
  updateEquipment,
  retireEquipment,
  reactivateEquipment,
  setOutOfService,
  returnToService,
  ICON_TYPES
} from '../../data/equipment.js';
import {
  createCategory,
  getAllCategories,
  getCategoryById,
  updateCategory,
  setCategoryActive
} from '../../data/categories.js';
import {
  createLocation,
  getAllLocations,
  getLocationById,
  updateLocation,
  setLocationActive
} from '../../data/locations.js';
import {getUserById} from '../../data/users.js';

// core 6, equipment, categories, locations and the policy limits. part b
// already mounted at /admin/equipment in routes/index.js

// a form that fails shows the same page again with the error and what was typed, the same way
// part a's sign in and sign up do.
// a form that works redirects!!!

// the equipment list and its filters
router.route('/').get(async (req, res) => {
  let filters = {};
  filters.search = req.query.search;
  filters.status = req.query.status;
  filters.condition = req.query.condition;
  filters.categoryId = req.query.categoryId;
  filters.locationId = req.query.locationId;

  let allCategories = await getAllCategories();
  let allLocations = await getAllLocations();

  let items = [];
  let error = undefined;
  let code = 200;
  try {
    items = await getAllEquipment(filters);
  } catch (e) {
    error = 'Error: something went wrong on the server';
    code = 500;
    if (typeof e === 'string') {
      error = e;
      code = 400;
    }
  }

  // the table shows names instead of ids
  let categoryNames = {};
  for (let c of allCategories) {
    categoryNames[c._id] = c.name;
  }
  let locationNames = {};
  for (let l of allLocations) {
    locationNames[l._id] = l.name;
  }
  for (let item of items) {
    item.categoryName = categoryNames[item.categoryId];
    item.locationName = locationNames[item.locationId];
  }

  // handlebars has no equals check, so the chosen option is marked here
  let status_options = [];
  for (let s of helpers.ENUMS.equipmentStatus) {
    status_options.push({value: s, label: s, selected: s === filters.status});
  }
  let condition_options = [];
  for (let c of helpers.ENUMS.condition) {
    condition_options.push({value: c, label: c, selected: c === filters.condition});
  }
  let category_options = [];
  for (let c of allCategories) {
    category_options.push({value: c._id, label: c.name, selected: c._id === filters.categoryId});
  }
  let location_options = [];
  for (let l of allLocations) {
    location_options.push({value: l._id, label: l.name, selected: l._id === filters.locationId});
  }

  return res.status(code).render('admin/equipmentList', {
    title: 'Equipment',
    stylesheet: 'adminEquipment.css',
    error: error,
    filters: filters,
    items: items,
    statusOptions: status_options,
    conditionOptions: condition_options,
    categoryOptions: category_options,
    locationOptions: location_options
  });
});

// adding equipment
router
  .route('/new')
  .get(async (req, res) => {
    let allCategories = await getAllCategories();
    let allLocations = await getAllLocations();

    // only turned on categories and locations can be picked
    let category_options = [];
    for (let c of allCategories) {
      if (c.isActive) {
        category_options.push({value: c._id, label: c.name, selected: false});
      }
    }
    let location_options = [];
    for (let l of allLocations) {
      if (l.isActive) {
        location_options.push({value: l._id, label: l.name, selected: false});
      }
    }
    let icon_options = [];
    for (let i of ICON_TYPES) {
      icon_options.push({value: i, label: i, selected: false});
    }
    let condition_options = [];
    for (let c of helpers.ENUMS.condition) {
      condition_options.push({value: c, label: c, selected: false});
    }

    return res.render('admin/equipmentForm', {
      title: 'Add Equipment',
      stylesheet: 'adminEquipment.css',
      form: {isEdit: false},
      action: '/admin/equipment/new',
      categoryOptions: category_options,
      locationOptions: location_options,
      iconOptions: icon_options,
      conditionOptions: condition_options
    });
  })
  .post(async (req, res) => {
    let body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return res.status(400).render('error', {
        title: 'Error',
        code: 400,
        message: 'Error: you have to fill the form out'
      });
    }

    try {
      // the specifications box is one "name: value" on each line. a line with no name, or a
      // name that mongo does not like (a . in it or starting with $), is kept as a note
      let specs_text = helpers.sanitize(
        helpers.checkOptionalString(body.specifications, 'specifications')
      );
      let specs = {};
      let note_number = 0;
      let lines = specs_text.split('\n');
      let notes = [];
      for (let line of lines) {
        line = line.trim();
        if (line.length === 0) {
          continue;
        }
        let colon = line.indexOf(':');
        let spec_name = '';
        if (colon !== -1) {
          spec_name = line.slice(0, colon).trim();
        }
        if (
          colon === -1 ||
          spec_name.length === 0 ||
          spec_name.includes('.') ||
          spec_name[0] === '$'
        ) {
          notes.push(line);
        } else {
          specs[spec_name] = line.slice(colon + 1).trim();
        }
      }
      for (let note of notes) {
        note_number = note_number + 1;
        while (specs['note' + note_number] !== undefined) {
          note_number = note_number + 1;
        }
        specs['note' + note_number] = note;
      }

      let item = await createEquipment(
        body.assetTag,
        body.name,
        body.manufacturer,
        body.model,
        body.description,
        body.categoryId,
        body.locationId,
        specs,
        body.iconType,
        body.condition
      );
      return res.redirect('/admin/equipment/' + item._id);
    } catch (e) {
      let message = 'Error: something went wrong on the server';
      let code = 500;
      if (typeof e === 'string') {
        message = e;
        code = 400;
      }

      // handing back what they typed so the form is not blank again
      let allCategories = await getAllCategories();
      let allLocations = await getAllLocations();
      let category_options = [];
      for (let c of allCategories) {
        if (c.isActive) {
          category_options.push({value: c._id, label: c.name, selected: c._id === body.categoryId});
        }
      }
      let location_options = [];
      for (let l of allLocations) {
        if (l.isActive) {
          location_options.push({value: l._id, label: l.name, selected: l._id === body.locationId});
        }
      }
      let icon_options = [];
      for (let i of ICON_TYPES) {
        icon_options.push({value: i, label: i, selected: i === body.iconType});
      }
      let condition_options = [];
      for (let c of helpers.ENUMS.condition) {
        condition_options.push({value: c, label: c, selected: c === body.condition});
      }

      return res.status(code).render('admin/equipmentForm', {
        title: 'Add Equipment',
        stylesheet: 'adminEquipment.css',
        error: message,
        form: body,
        action: '/admin/equipment/new',
        categoryOptions: category_options,
        locationOptions: location_options,
        iconOptions: icon_options,
        conditionOptions: condition_options
      });
    }
  });

// categories. these come before /:id so they are not mistaken for an equipment id

router.route('/categories').get(async (req, res) => {
  let allCategories = await getAllCategories();
  for (let c of allCategories) {
    c.toggleValue = !c.isActive;
    c.toggleLabel = 'Turn On';
    if (c.isActive) {
      c.toggleLabel = 'Turn Off';
    }
  }
  return res.render('admin/categories', {
    title: 'Categories',
    stylesheet: 'adminEquipment.css',
    categories: allCategories
  });
});

router
  .route('/categories/new')
  .get(async (req, res) => {
    return res.render('admin/categoryForm', {
      title: 'Add Category',
      stylesheet: 'adminEquipment.css',
      form: {isEdit: false},
      action: '/admin/equipment/categories/new'
    });
  })
  .post(async (req, res) => {
    let body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return res.status(400).render('error', {
        title: 'Error',
        code: 400,
        message: 'Error: you have to fill the form out'
      });
    }

    try {
      await createCategory(
        body.name,
        body.description,
        body.loanPeriodDays,
        body.renewalLimit,
        body.maxConcurrentPerUser,
        body.waitlistOfferHours,
        body.loanTerms
      );
      return res.redirect('/admin/equipment/categories');
    } catch (e) {
      let message = 'Error: something went wrong on the server';
      let code = 500;
      if (typeof e === 'string') {
        message = e;
        code = 400;
      }
      return res.status(code).render('admin/categoryForm', {
        title: 'Add Category',
        stylesheet: 'adminEquipment.css',
        error: message,
        form: body,
        action: '/admin/equipment/categories/new'
      });
    }
  });

router
  .route('/categories/:id/edit')
  .get(async (req, res) => {
    try {
      let category = await getCategoryById(req.params.id);
      category.isEdit = true;
      return res.render('admin/categoryForm', {
        title: 'Edit Category',
        stylesheet: 'adminEquipment.css',
        form: category,
        action: '/admin/equipment/categories/' + category._id + '/edit'
      });
    } catch (e) {
      let message = 'Error: something went wrong on the server';
      if (typeof e === 'string') {
        message = e;
      }
      return res.status(404).render('error', {title: 'Not Found', code: 404, message: message});
    }
  })
  .post(async (req, res) => {
    let body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return res.status(400).render('error', {
        title: 'Error',
        code: 400,
        message: 'Error: you have to fill the form out'
      });
    }

    try {
      await updateCategory(
        req.params.id,
        body.name,
        body.description,
        body.loanPeriodDays,
        body.renewalLimit,
        body.maxConcurrentPerUser,
        body.waitlistOfferHours,
        body.loanTerms
      );
      return res.redirect('/admin/equipment/categories');
    } catch (e) {
      let message = 'Error: something went wrong on the server';
      let code = 500;
      if (typeof e === 'string') {
        message = e;
        code = 400;
      }
      body.isEdit = true;
      return res.status(code).render('admin/categoryForm', {
        title: 'Edit Category',
        stylesheet: 'adminEquipment.css',
        error: message,
        form: body,
        action: '/admin/equipment/categories/' + req.params.id + '/edit'
      });
    }
  });

router.route('/categories/:id/active').post(async (req, res) => {
  let body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return res.status(400).render('error', {
      title: 'Error',
      code: 400,
      message: 'Error: you have to fill the form out'
    });
  }

  try {
    await setCategoryActive(req.params.id, body.isActive);
    return res.redirect('/admin/equipment/categories');
  } catch (e) {
    let message = 'Error: something went wrong on the server';
    let code = 500;
    if (typeof e === 'string') {
      message = e;
      code = 400;
    }
    return res
      .status(code)
      .render('error', {title: 'Could Not Update', code: code, message: message});
  }
});

// locations

router.route('/locations').get(async (req, res) => {
  let allLocations = await getAllLocations();
  for (let l of allLocations) {
    l.toggleValue = !l.isActive;
    l.toggleLabel = 'Turn On';
    if (l.isActive) {
      l.toggleLabel = 'Turn Off';
    }
  }
  return res.render('admin/locations', {
    title: 'Locations',
    stylesheet: 'adminEquipment.css',
    locations: allLocations
  });
});

router
  .route('/locations/new')
  .get(async (req, res) => {
    return res.render('admin/locationForm', {
      title: 'Add Location',
      stylesheet: 'adminEquipment.css',
      form: {isEdit: false},
      action: '/admin/equipment/locations/new'
    });
  })
  .post(async (req, res) => {
    let body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return res.status(400).render('error', {
        title: 'Error',
        code: 400,
        message: 'Error: you have to fill the form out'
      });
    }

    try {
      await createLocation(body.name, body.building, body.room);
      return res.redirect('/admin/equipment/locations');
    } catch (e) {
      let message = 'Error: something went wrong on the server';
      let code = 500;
      if (typeof e === 'string') {
        message = e;
        code = 400;
      }
      return res.status(code).render('admin/locationForm', {
        title: 'Add Location',
        stylesheet: 'adminEquipment.css',
        error: message,
        form: body,
        action: '/admin/equipment/locations/new'
      });
    }
  });

router
  .route('/locations/:id/edit')
  .get(async (req, res) => {
    try {
      let location = await getLocationById(req.params.id);
      location.isEdit = true;
      return res.render('admin/locationForm', {
        title: 'Edit Location',
        stylesheet: 'adminEquipment.css',
        form: location,
        action: '/admin/equipment/locations/' + location._id + '/edit'
      });
    } catch (e) {
      let message = 'Error: something went wrong on the server';
      if (typeof e === 'string') {
        message = e;
      }
      return res.status(404).render('error', {title: 'Not Found', code: 404, message: message});
    }
  })
  .post(async (req, res) => {
    let body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return res.status(400).render('error', {
        title: 'Error',
        code: 400,
        message: 'Error: you have to fill the form out'
      });
    }

    try {
      await updateLocation(req.params.id, body.name, body.building, body.room);
      return res.redirect('/admin/equipment/locations');
    } catch (e) {
      let message = 'Error: something went wrong on the server';
      let code = 500;
      if (typeof e === 'string') {
        message = e;
        code = 400;
      }
      body.isEdit = true;
      return res.status(code).render('admin/locationForm', {
        title: 'Edit Location',
        stylesheet: 'adminEquipment.css',
        error: message,
        form: body,
        action: '/admin/equipment/locations/' + req.params.id + '/edit'
      });
    }
  });

router.route('/locations/:id/active').post(async (req, res) => {
  let body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return res.status(400).render('error', {
      title: 'Error',
      code: 400,
      message: 'Error: you have to fill the form out'
    });
  }

  try {
    await setLocationActive(req.params.id, body.isActive);
    return res.redirect('/admin/equipment/locations');
  } catch (e) {
    let message = 'Error: something went wrong on the server';
    let code = 500;
    if (typeof e === 'string') {
      message = e;
      code = 400;
    }
    return res
      .status(code)
      .render('error', {title: 'Could Not Update', code: code, message: message});
  }
});

// one piece of equipment

router.route('/:id').get(async (req, res) => {
  let id = req.params.id.trim();
  if (!ObjectId.isValid(id)) {
    return res
      .status(404)
      .render('error', {title: 'Not Found', code: 404, message: 'Error: id is not a valid id'});
  }

  try {
    let item = await getEquipmentById(id);
    let category = await getCategoryById(item.categoryId);
    let location = await getLocationById(item.locationId);

    let specs = [];
    let specKeys = Object.keys(item.specifications);
    for (let k of specKeys) {
      specs.push({key: k, value: item.specifications[k]});
    }

    // newest entry first
    let history = [];
    for (let i = item.serviceHistory.length - 1; i >= 0; i--) {
      let entry = item.serviceHistory[i];
      let adminName = 'Unknown';
      try {
        let admin = await getUserById(entry.recordedBy);
        adminName = admin.firstName + ' ' + admin.lastName;
      } catch (e) {
        // the name is only for display, so a missing account just shows Unknown
        console.log(e);
        adminName = 'Unknown';
      }
      let one_entry = {};
      one_entry.eventType = entry.eventType;
      one_entry.condition = entry.condition;
      one_entry.note = entry.note;
      one_entry.recordedBy = adminName;
      one_entry.recordedAt = entry.recordedAt.toLocaleString();
      history.push(one_entry);
    }

    let conditionOptions = [];
    for (let c of helpers.ENUMS.condition) {
      conditionOptions.push({value: c, label: c});
    }

    return res.render('admin/equipmentDetail', {
      title: item.name,
      stylesheet: 'adminEquipment.css',
      item: item,
      categoryName: category.name,
      locationName: location.name + ', ' + location.building + ' ' + location.room,
      createdAt: item.createdAt.toLocaleString(),
      specs: specs,
      history: history,
      conditionOptions: conditionOptions,
      canOutOfService: item.status === 'available',
      canReturnToService: item.status === 'outOfService',
      canRetire: item.status === 'available' || item.status === 'outOfService',
      canReactivate: item.status === 'retired'
    });
  } catch (e) {
    if (typeof e === 'string') {
      return res.status(404).render('error', {title: 'Not Found', code: 404, message: e});
    }
    return res.status(500).render('error', {
      title: 'Error',
      code: 500,
      message: 'Error: something went wrong on the server'
    });
  }
});

router
  .route('/:id/edit')
  .get(async (req, res) => {
    let id = req.params.id.trim();
    if (!ObjectId.isValid(id)) {
      return res
        .status(404)
        .render('error', {title: 'Not Found', code: 404, message: 'Error: id is not a valid id'});
    }

    try {
      let item = await getEquipmentById(id);
      item.isEdit = true;

      // the specifications go back into the box as one "name: value" on each line
      let spec_lines = [];
      let spec_keys = Object.keys(item.specifications);
      for (let k of spec_keys) {
        spec_lines.push(k + ': ' + item.specifications[k]);
      }
      item.specifications = spec_lines.join('\n');

      let allCategories = await getAllCategories();
      let allLocations = await getAllLocations();

      // a turned off one is only listed if the item already has it
      let category_options = [];
      for (let c of allCategories) {
        if (c.isActive || c._id === item.categoryId) {
          category_options.push({value: c._id, label: c.name, selected: c._id === item.categoryId});
        }
      }
      let location_options = [];
      for (let l of allLocations) {
        if (l.isActive || l._id === item.locationId) {
          location_options.push({value: l._id, label: l.name, selected: l._id === item.locationId});
        }
      }
      let icon_options = [];
      for (let i of ICON_TYPES) {
        icon_options.push({value: i, label: i, selected: i === item.iconType});
      }

      return res.render('admin/equipmentForm', {
        title: 'Edit Equipment',
        stylesheet: 'adminEquipment.css',
        form: item,
        action: '/admin/equipment/' + item._id + '/edit',
        categoryOptions: category_options,
        locationOptions: location_options,
        iconOptions: icon_options
      });
    } catch (e) {
      if (typeof e === 'string') {
        return res.status(404).render('error', {title: 'Not Found', code: 404, message: e});
      }
      return res.status(500).render('error', {
        title: 'Error',
        code: 500,
        message: 'Error: something went wrong on the server'
      });
    }
  })
  .post(async (req, res) => {
    let id = req.params.id.trim();
    if (!ObjectId.isValid(id)) {
      return res
        .status(404)
        .render('error', {title: 'Not Found', code: 404, message: 'Error: id is not a valid id'});
    }
    let body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return res.status(400).render('error', {
        title: 'Error',
        code: 400,
        message: 'Error: you have to fill the form out'
      });
    }

    try {
      // the specifications box is one "name: value" on each line. a line with no name, or a
      // name that mongo does not like (a . in it or starting with $), is kept as a note
      let specsText = helpers.sanitize(
        helpers.checkOptionalString(body.specifications, 'specifications')
      );
      let specs = {};
      let note_number = 0;
      let lines = specsText.split('\n');
      let notes = [];
      for (let line of lines) {
        line = line.trim();
        if (line.length === 0) {
          continue;
        }
        let colon = line.indexOf(':');
        let spec_name = '';
        if (colon !== -1) {
          spec_name = line.slice(0, colon).trim();
        }
        if (
          colon === -1 ||
          spec_name.length === 0 ||
          spec_name.includes('.') ||
          spec_name[0] === '$'
        ) {
          notes.push(line);
        } else {
          specs[spec_name] = line.slice(colon + 1).trim();
        }
      }
      for (let note of notes) {
        note_number = note_number + 1;
        while (specs['note' + note_number] !== undefined) {
          note_number = note_number + 1;
        }
        specs['note' + note_number] = note;
      }

      // every field in the form is sent, so every key is checked
      let update_object = {};
      update_object.assetTag = body.assetTag;
      update_object.name = body.name;
      update_object.manufacturer = body.manufacturer;
      update_object.model = body.model;
      update_object.description = body.description;
      update_object.categoryId = body.categoryId;
      update_object.locationId = body.locationId;
      update_object.specifications = specs;
      update_object.iconType = body.iconType;

      await updateEquipment(id, update_object);
      return res.redirect('/admin/equipment/' + id);
    } catch (e) {
      let message = 'Error: something went wrong on the server';
      let code = 500;
      if (typeof e === 'string') {
        message = e;
        code = 400;
      }

      // handing back what they typed so the form is not blank again
      let allCategories = await getAllCategories();
      let allLocations = await getAllLocations();
      let category_options = [];
      for (let c of allCategories) {
        if (c.isActive || c._id === body.categoryId) {
          category_options.push({value: c._id, label: c.name, selected: c._id === body.categoryId});
        }
      }
      let location_options = [];
      for (let l of allLocations) {
        if (l.isActive || l._id === body.locationId) {
          location_options.push({value: l._id, label: l.name, selected: l._id === body.locationId});
        }
      }
      let icon_options = [];
      for (let i of ICON_TYPES) {
        icon_options.push({value: i, label: i, selected: i === body.iconType});
      }
      body.isEdit = true;

      return res.status(code).render('admin/equipmentForm', {
        title: 'Edit Equipment',
        stylesheet: 'adminEquipment.css',
        error: message,
        form: body,
        action: '/admin/equipment/' + id + '/edit',
        categoryOptions: category_options,
        locationOptions: location_options,
        iconOptions: icon_options
      });
    }
  });

// these two are sent by the page without reloading, so they answer with json. the answer has
// what the page needs to update itself: the new status and condition and the new history line
router.route('/:id/outofservice').post(async (req, res) => {
  let id = req.params.id.trim();
  if (!ObjectId.isValid(id)) {
    return res.status(400).json({error: 'Error: id is not a valid id'});
  }
  let body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return res.status(400).json({error: 'Error: request body must be a JSON object'});
  }

  try {
    let updated_item = await setOutOfService(id, req.session.user._id, body.condition, body.note);
    let last_entry = updated_item.serviceHistory[updated_item.serviceHistory.length - 1];
    return res.json({
      status: updated_item.status,
      condition: updated_item.condition,
      entry: {
        eventType: last_entry.eventType,
        condition: last_entry.condition,
        note: last_entry.note,
        recordedBy: req.session.user.firstName + ' ' + req.session.user.lastName,
        recordedAt: last_entry.recordedAt.toLocaleString()
      }
    });
  } catch (e) {
    if (typeof e === 'string') {
      return res.status(400).json({error: e});
    }
    return res.status(500).json({error: 'Error: something went wrong on the server'});
  }
});

router.route('/:id/returntoservice').post(async (req, res) => {
  let id = req.params.id.trim();
  if (!ObjectId.isValid(id)) {
    return res.status(400).json({error: 'Error: id is not a valid id'});
  }
  let body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return res.status(400).json({error: 'Error: request body must be a JSON object'});
  }

  try {
    let updated_item = await returnToService(id, req.session.user._id, body.condition, body.note);
    let last_entry = updated_item.serviceHistory[updated_item.serviceHistory.length - 1];
    return res.json({
      status: updated_item.status,
      condition: updated_item.condition,
      entry: {
        eventType: last_entry.eventType,
        condition: last_entry.condition,
        note: last_entry.note,
        recordedBy: req.session.user.firstName + ' ' + req.session.user.lastName,
        recordedAt: last_entry.recordedAt.toLocaleString()
      }
    });
  } catch (e) {
    if (typeof e === 'string') {
      return res.status(400).json({error: e});
    }
    return res.status(500).json({error: 'Error: something went wrong on the server'});
  }
});

router.route('/:id/retire').post(async (req, res) => {
  let id = req.params.id.trim();
  if (!ObjectId.isValid(id)) {
    return res
      .status(404)
      .render('error', {title: 'Not Found', code: 404, message: 'Error: id is not a valid id'});
  }
  let body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return res.status(400).render('error', {
      title: 'Error',
      code: 400,
      message: 'Error: you have to fill the form out'
    });
  }

  try {
    await retireEquipment(id, req.session.user._id, body.note);
    return res.redirect('/admin/equipment/' + id);
  } catch (e) {
    if (typeof e === 'string') {
      return res.status(400).render('error', {title: 'Could Not Retire', code: 400, message: e});
    }
    return res.status(500).render('error', {
      title: 'Error',
      code: 500,
      message: 'Error: something went wrong on the server'
    });
  }
});

router.route('/:id/reactivate').post(async (req, res) => {
  let id = req.params.id.trim();
  if (!ObjectId.isValid(id)) {
    return res
      .status(404)
      .render('error', {title: 'Not Found', code: 404, message: 'Error: id is not a valid id'});
  }
  let body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return res.status(400).render('error', {
      title: 'Error',
      code: 400,
      message: 'Error: you have to fill the form out'
    });
  }

  try {
    await reactivateEquipment(id, req.session.user._id, body.note);
    return res.redirect('/admin/equipment/' + id);
  } catch (e) {
    if (typeof e === 'string') {
      return res
        .status(400)
        .render('error', {title: 'Could Not Reactivate', code: 400, message: e});
    }
    return res.status(500).render('error', {
      title: 'Error',
      code: 500,
      message: 'Error: something went wrong on the server'
    });
  }
});

export default router;
