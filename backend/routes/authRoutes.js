const express = require('express');
const router = express.Router();
const {
  registerPatient,
  loginUser,
  createStaffUser,
  getAvailableDoctorUsers,
} = require('../controllers/authController');
const { protect, authorizeRoles } = require('../middleware/authMiddleware');
const { authRateLimiter } = require('../middleware/rateLimitMiddleware');

router.post('/register', authRateLimiter, registerPatient);
router.post('/login', authRateLimiter, loginUser);
router.post('/create-staff', protect, authorizeRoles('ADMIN'), createStaffUser);
router.get('/available-doctors', protect, authorizeRoles('ADMIN'), getAvailableDoctorUsers);

module.exports = router;