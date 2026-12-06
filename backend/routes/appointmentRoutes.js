const express = require('express');
const {
  createAppointment,
  getAppointments,
  getAppointmentById,
  cancelAppointment,
  rescheduleAppointment,
} = require('../controllers/appointmentController');
const { protect, authorizeRoles } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(protect);
router.get('/', authorizeRoles('PATIENT', 'DOCTOR', 'RECEPTIONIST', 'ADMIN'), getAppointments);
router.post('/', authorizeRoles('PATIENT', 'RECEPTIONIST', 'ADMIN'), createAppointment);
router.get('/:id', authorizeRoles('PATIENT', 'DOCTOR', 'RECEPTIONIST', 'ADMIN'), getAppointmentById);
router.patch('/:id/cancel', authorizeRoles('PATIENT', 'DOCTOR', 'RECEPTIONIST', 'ADMIN'), cancelAppointment);
router.put('/:id/reschedule', authorizeRoles('PATIENT', 'DOCTOR', 'RECEPTIONIST', 'ADMIN'), rescheduleAppointment);

module.exports = router;
