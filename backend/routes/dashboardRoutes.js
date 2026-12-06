const express = require('express');
const { getDashboardStats } = require('../controllers/dashboardController');
const { protect, authorizeRoles } = require('../middleware/authMiddleware');

const router = express.Router();

router.get(
  '/stats',
  protect,
  authorizeRoles('ADMIN', 'DOCTOR', 'RECEPTIONIST', 'PATIENT'),
  getDashboardStats
);

module.exports = router;
