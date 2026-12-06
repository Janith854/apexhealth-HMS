const express = require('express');
const {
  getDepartments,
  createDepartment,
  updateDepartment,
  deactivateDepartment,
} = require('../controllers/departmentController');
const { protect, authorizeRoles } = require('../middleware/authMiddleware');

const router = express.Router();

router.get('/', getDepartments);
router.post('/', protect, authorizeRoles('ADMIN'), createDepartment);
router.put('/:id', protect, authorizeRoles('ADMIN'), updateDepartment);
router.patch('/:id/deactivate', protect, authorizeRoles('ADMIN'), deactivateDepartment);

module.exports = router;
