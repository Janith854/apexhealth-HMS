const express = require('express');
const {
  createMedicalRecord,
  updateMedicalRecord,
  getMedicalRecords,
  getMedicalRecordById,
} = require('../controllers/medicalRecordController');
const { protect, authorizeRoles } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(protect, authorizeRoles('DOCTOR', 'PATIENT'));
router.get('/', getMedicalRecords);
router.post('/', authorizeRoles('DOCTOR'), createMedicalRecord);
router.get('/:id', getMedicalRecordById);
router.put('/:id', authorizeRoles('DOCTOR'), updateMedicalRecord);

module.exports = router;
