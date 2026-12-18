const medicalRecordService = require('../services/medicalRecordService');
const {
  validateWithSchema,
  createMedicalRecordSchema,
  updateMedicalRecordSchema,
} = require('../validators/schemas');

const createMedicalRecord = async (req, res, next) => {
  try {
    const payload = validateWithSchema(createMedicalRecordSchema, req.body);
    const result = await medicalRecordService.createRecord(payload, req.user);
    return res.status(201).json(result);
  } catch (error) {
    return next(error);
  }
};

const updateMedicalRecord = async (req, res, next) => {
  try {
    const payload = validateWithSchema(updateMedicalRecordSchema, req.body);
    const result = await medicalRecordService.updateRecord(req.params.id, payload, req.user);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
};

const getMedicalRecords = async (req, res, next) => {
  try {
    const result = await medicalRecordService.listRecords(req.query, req.user);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
};

const getMedicalRecordById = async (req, res, next) => {
  try {
    const record = await medicalRecordService.getRecord(req.params.id, req.user);
    return res.json({ record });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  createMedicalRecord,
  updateMedicalRecord,
  getMedicalRecords,
  getMedicalRecordById,
};
