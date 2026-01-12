const express = require('express');
const router = express.Router();
const { createAdvance, listAdvances, updateAdvance, deleteAdvance } = require('../controller/advanceController');
const { protect, authorize } = require('../middleware/auth');

router.use(protect);

router.route('/staff/:staffId')
  .post(authorize('chairman','admin','manager','staff'), createAdvance)
  .get(authorize('chairman','admin','manager','staff','client'), listAdvances);

router.route('/:id')
  .put(authorize('chairman','admin','manager','staff'), updateAdvance)
  .delete(authorize('chairman','admin','manager','staff'), deleteAdvance);

router.route('/')
  .get(authorize('chairman','admin','manager','client'), listAdvances);

module.exports = router;
