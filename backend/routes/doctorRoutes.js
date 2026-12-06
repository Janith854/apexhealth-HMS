const express = require('express');
const {
  getDoctors,
  getDoctorById,
  createDoctor,
  updateDoctor,
  getAvailableSlots,
} = require('../controllers/doctorController');
const { protect, authorizeRoles } = require('../middleware/authMiddleware');

const router = express.Router();

router.get('/', getDoctors);
router.post('/', protect, authorizeRoles('ADMIN'), createDoctor);
router.get('/:id/available-slots', getAvailableSlots);
router.get('/:id', getDoctorById);
router.put('/:id', protect, authorizeRoles('ADMIN'), updateDoctor);

module.exports = router;
