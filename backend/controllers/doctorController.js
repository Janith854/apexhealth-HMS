const doctorService = require('../services/doctorService');
const {
  validateWithSchema,
  createDoctorSchema,
  updateDoctorSchema,
} = require('../validators/schemas');

const getDoctors = async (req, res, next) => {
  try {
    const result = await doctorService.listDoctors(req.query);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
};

const getDoctorById = async (req, res, next) => {
  try {
    const doctor = await doctorService.getDoctor(req.params.id);
    return res.json({ doctor });
  } catch (error) {
    return next(error);
  }
};

const createDoctor = async (req, res, next) => {
  try {
    const payload = validateWithSchema(createDoctorSchema, req.body);
    const doctor = await doctorService.createDoctorProfile(payload);
    return res.status(201).json({ doctor });
  } catch (error) {
    return next(error);
  }
};

const updateDoctor = async (req, res, next) => {
  try {
    const updates = validateWithSchema(updateDoctorSchema, req.body);
    const doctor = await doctorService.updateDoctorProfile(req.params.id, updates);
    return res.json({ doctor });
  } catch (error) {
    return next(error);
  }
};

const getAvailableSlots = async (req, res, next) => {
  try {
    const result = await doctorService.computeAvailableSlots(req.params.id, req.query.date);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  getDoctors,
  getDoctorById,
  createDoctor,
  updateDoctor,
  getAvailableSlots,
};
