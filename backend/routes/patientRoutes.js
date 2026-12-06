const express = require('express');
const router = express.Router();
const {
  createPatient,
  getPatients,
  getPatientById,
  updatePatient,
  deactivatePatient,
} = require('../controllers/PatientController');
const { protect, authorizeRoles } = require('../middleware/authMiddleware');

router.post('/', protect, authorizeRoles('RECEPTIONIST', 'ADMIN'), createPatient);
router.get('/', protect, authorizeRoles('RECEPTIONIST', 'ADMIN', 'DOCTOR'), getPatients);
router.get('/:id', protect, getPatientById);
router.put('/:id', protect, authorizeRoles('RECEPTIONIST', 'ADMIN', 'PATIENT'), updatePatient);
router.patch('/:id/deactivate', protect, authorizeRoles('RECEPTIONIST', 'ADMIN'), deactivatePatient);

module.exports = router;