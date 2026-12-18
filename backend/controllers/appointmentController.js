const appointmentService = require('../services/appointmentService');
const {
  validateWithSchema,
  createAppointmentSchema,
  rescheduleAppointmentSchema,
  cancelAppointmentSchema,
} = require('../validators/schemas');

const createAppointment = async (req, res, next) => {
  try {
    const payload = validateWithSchema(createAppointmentSchema, req.body);
    const appointment = await appointmentService.bookAppointment(payload, req.user);
    return res.status(201).json({ appointment });
  } catch (error) {
    return next(error);
  }
};

const getAppointments = async (req, res, next) => {
  try {
    const result = await appointmentService.listAppointments(req.query, req.user);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
};

const getAppointmentById = async (req, res, next) => {
  try {
    const appointment = await appointmentService.getAppointment(req.params.id, req.user);
    return res.json({ appointment });
  } catch (error) {
    return next(error);
  }
};

const cancelAppointment = async (req, res, next) => {
  try {
    const { cancelReason } = validateWithSchema(cancelAppointmentSchema, req.body);
    const appointment = await appointmentService.cancelAppointmentById(
      req.params.id,
      cancelReason,
      req.user
    );
    return res.json({ appointment });
  } catch (error) {
    return next(error);
  }
};

const rescheduleAppointment = async (req, res, next) => {
  try {
    const payload = validateWithSchema(rescheduleAppointmentSchema, req.body);
    const appointment = await appointmentService.rescheduleAppointmentById(
      req.params.id,
      payload,
      req.user
    );
    return res.json({ appointment });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  createAppointment,
  getAppointments,
  getAppointmentById,
  cancelAppointment,
  rescheduleAppointment,
};
