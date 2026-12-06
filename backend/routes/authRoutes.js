const express = require('express');
const router = express.Router();
const {
  registerPatient,
  loginUser,
  createStaffUser,
  getAvailableDoctorUsers,
} = require('../controllers/authController');
const { protect, authorizeRoles } = require('../middleware/authMiddleware');

router.post('/register', registerPatient);
router.post('/login', loginUser);
router.post('/create-staff', protect, authorizeRoles('ADMIN'), createStaffUser);
router.get('/available-doctors', protect, authorizeRoles('ADMIN'), getAvailableDoctorUsers);

module.exports = router;