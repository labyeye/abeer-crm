const express = require('express');
const router = express.Router();
const { protect, authorize } = require('../middleware/auth');
const { getCategories, createCategory, deleteCategory, updateCategory } = require('../controller/serviceCategoryController');

// All routes require authentication
router.use(protect);

router.get('/', authorize('chairman', 'admin', 'manager'), getCategories);
router.post('/', authorize('chairman', 'admin', 'manager'), createCategory);
router.put('/:id', authorize('chairman', 'admin', 'manager'), updateCategory);
router.delete('/:id', authorize('chairman', 'admin'), deleteCategory);

module.exports = router;
