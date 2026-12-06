const mongoose = require('mongoose');
const { randomBytes } = require('crypto');
const Appointment = require('../models/Appointment');
const Doctor = require('../models/Doctor');
const Department = require('../models/Department');
const Patient = require('../models/Patient');
const User = require('../models/user');
const Invoice = require('../models/Invoice');

const activeStatuses = ['SCHEDULED', 'COMPLETED'];
const paymentMethods = ['CASH', 'CARD', 'ONLINE'];
const bookingFeeAmount = 250;

const httpError = (status, message) => Object.assign(new Error(message), { status });

const parseDate = (value) => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null;
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? null : date;
};

const dateRange = (date) => {
  const nextDate = new Date(date);
  nextDate.setUTCDate(nextDate.getUTCDate() + 1);
  return { $gte: date, $lt: nextDate };
};

const parseTime = (value) => {
  if (typeof value !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) {
    return null;
  }
  const [hours, minutes] = value.split(':').map(Number);
  return hours * 60 + minutes;
};

const verifySchedule = (doctor, date, startTime, endTime) => {
  const start = parseTime(startTime);
  const end = parseTime(endTime);
  if (start === null || end === null || end <= start) {
    return 'startTime and endTime must be valid HH:mm times with endTime later than startTime.';
  }
  const day = date.getUTCDay();
  const duration = doctor.slotDuration;
  const isAvailable = doctor.weeklyAvailability.some((window) => {
    const windowStart = parseTime(window.startTime);
    const windowEnd = parseTime(window.endTime);
    return (
      window.dayOfWeek === day &&
      start >= windowStart &&
      end <= windowEnd &&
      end - start === duration &&
      (start - windowStart) % duration === 0
    );
  });
  return isAvailable ? null : 'The requested time is not an available appointment slot.';
};

const requireActiveDoctor = async (doctorId, session) => {
  if (!mongoose.isValidObjectId(doctorId)) {
    throw httpError(400, 'Invalid doctor ID.');
  }
  const doctor = await Doctor.findById(doctorId).session(session);
  if (!doctor) {
    throw httpError(404, 'Doctor not found.');
  }
  const [user, department] = await Promise.all([
    User.findOne({ _id: doctor.user, role: 'DOCTOR', isActive: true }).session(session),
    Department.findOne({ _id: doctor.department, isActive: true }).session(session),
  ]);
  if (!user || !department) {
    throw httpError(400, 'The doctor or department is inactive.');
  }
  return doctor;
};

const lockDoctorSchedules = async (doctorIds, session) => {
  const ids = [...new Set(doctorIds.map((id) => id.toString()))].sort();
  for (const id of ids) {
    const result = await Doctor.updateOne({ _id: id }, { $inc: { bookingVersion: 1 } }, { session });
    if (result.matchedCount !== 1) {
      throw httpError(404, 'Doctor not found.');
    }
  }
};

const rejectIfOverlapping = async (doctorId, date, startTime, endTime, session, excludeId) => {
  const filter = {
    doctor: doctorId,
    date: dateRange(date),
    status: { $in: activeStatuses },
    startTime: { $lt: endTime },
    endTime: { $gt: startTime },
  };
  if (excludeId) {
    filter._id = { $ne: excludeId };
  }
  const conflict = await Appointment.findOne(filter).select('_id').session(session);
  if (conflict) {
    throw httpError(409, 'This doctor already has an appointment during the requested time.');
  }
};

const ensureAppointmentAccess = async (appointment, user) => {
  if (user.role === 'ADMIN' || user.role === 'RECEPTIONIST') {
    return true;
  }
  if (user.role === 'PATIENT') {
    const patientId = appointment.patient?._id || appointment.patient;
    return Patient.exists({ _id: patientId, user: user.id });
  }
  if (user.role === 'DOCTOR') {
    const doctorId = appointment.doctor?._id || appointment.doctor;
    return Doctor.exists({ _id: doctorId, user: user.id });
  }
  return false;
};

const populateAppointment = (query) =>
  query
    .populate({ path: 'patient', select: 'name mrn phone' })
    .populate({
      path: 'doctor',
      select: 'specialization consultationFee slotDuration department user',
      populate: [
        { path: 'user', select: 'name' },
        { path: 'department', select: 'name code' },
      ],
    });

const createAppointment = async (req, res, next) => {
  try {
    const { department: departmentId, doctor: doctorId, date: dateValue, startTime, endTime, reason } = req.body;
    const { payNow, paymentMethod, cardLast4 } = req.body;
    if (payNow !== undefined && typeof payNow !== 'boolean') {
      return res.status(400).json({ message: 'payNow must be a boolean.' });
    }
    if (req.user.role === 'PATIENT' && payNow !== true) {
      return res.status(400).json({ message: 'Online patient bookings must be paid at booking.' });
    }
    if (payNow === true && !paymentMethods.includes(paymentMethod)) {
      return res.status(400).json({ message: 'paymentMethod must be CASH, CARD, or ONLINE when paying now.' });
    }
    if (payNow === true && paymentMethod === 'CARD' && (typeof cardLast4 !== 'string' || !/^\d{4}$/.test(cardLast4))) {
      return res.status(400).json({ message: 'Provide the last four card digits when paying by card.' });
    }
    const date = parseDate(dateValue);
    if (!date) {
      return res.status(400).json({ message: 'date must be a valid date in YYYY-MM-DD format.' });
    }
    if (typeof reason !== 'string' || !reason.trim()) {
      return res.status(400).json({ message: 'reason is required.' });
    }
    if (!mongoose.isValidObjectId(departmentId)) {
      return res.status(400).json({ message: 'A valid department ID is required.' });
    }
    const patient = req.user.role === 'PATIENT'
      ? await Patient.findOne({ user: req.user.id, isActive: true })
      : await Patient.findOne({ _id: req.body.patient, isActive: true });
    if (!patient) {
      return res.status(req.user.role === 'PATIENT' ? 404 : 400).json({
        message: req.user.role === 'PATIENT' ? 'Patient profile not found.' : 'A valid active patient ID is required.',
      });
    }

    let appointmentId;
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        await lockDoctorSchedules([doctorId], session);
        const doctor = await requireActiveDoctor(doctorId, session);
        if (doctor.department.toString() !== departmentId) {
          throw httpError(400, 'The doctor does not belong to the selected department.');
        }
        const scheduleError = verifySchedule(doctor, date, startTime, endTime);
        if (scheduleError) {
          throw httpError(400, scheduleError);
        }
        await rejectIfOverlapping(doctor._id, date, startTime, endTime, session);

        const bookingType = req.user.role === 'PATIENT' ? 'ONLINE' : 'WALK_IN';
        const bookingFee = bookingType === 'ONLINE' || payNow === true ? bookingFeeAmount : 0;
        const consultationFee = Math.round(doctor.consultationFee * 100) / 100;
        const transactionRef = payNow === true
          ? `TXN-${Date.now()}-${randomBytes(4).toString('hex').toUpperCase()}`
          : undefined;
        const appointment = new Appointment({
          patient: patient._id,
          doctor: doctor._id,
          date,
          startTime,
          endTime,
          reason: reason.trim(),
          bookingType,
          paymentStatus: payNow === true ? 'PREPAID' : 'PENDING_PAYMENT',
          bookingFee,
          consultationFee,
          ...(transactionRef ? { transactionRef } : {}),
        });
        await appointment.save({ session });
        if (payNow === true) {
          const totalAmount = Math.round((consultationFee + bookingFee) * 100) / 100;
          await Invoice.create(
            [
              {
                appointment: appointment._id,
                patient: patient._id,
                invoiceType: 'BOOKING_PREPAY',
                transactionRef,
                items: [
                  { description: 'Consultation Fee', amount: consultationFee },
                  { description: 'Hospital Booking Fee', amount: bookingFee },
                ],
                totalAmount,
                amountPaid: totalAmount,
                balanceDue: 0,
                status: 'PAID',
                payments: [{
                  amount: totalAmount,
                  method: paymentMethod,
                  ...(paymentMethod === 'CARD' ? { cardLast4 } : {}),
                  recordedBy: req.user.id,
                  paidAt: new Date(),
                }],
              },
            ],
            { session }
          );
        }
        appointmentId = appointment._id;
      });
    } finally {
      await session.endSession();
    }
    const appointment = await populateAppointment(Appointment.findById(appointmentId));
    return res.status(201).json({ appointment });
  } catch (error) {
    return next(error);
  }
};

const getAppointments = async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.date) {
      const date = parseDate(req.query.date);
      if (!date) {
        return res.status(400).json({ message: 'date must be a valid date in YYYY-MM-DD format.' });
      }
      filter.date = dateRange(date);
    }
    if (req.query.status) {
      if (!['SCHEDULED', 'COMPLETED', 'CANCELLED'].includes(req.query.status)) {
        return res.status(400).json({ message: 'Invalid appointment status.' });
      }
      filter.status = req.query.status;
    }
    if (req.query.doctor) {
      if (!mongoose.isValidObjectId(req.query.doctor)) {
        return res.status(400).json({ message: 'Invalid doctor ID.' });
      }
      filter.doctor = req.query.doctor;
    }
    if (req.user.role === 'PATIENT') {
      const patient = await Patient.findOne({ user: req.user.id }).select('_id');
      if (!patient) {
        return res.json({ appointments: [] });
      }
      filter.patient = patient._id;
    } else if (req.user.role === 'DOCTOR') {
      const doctor = await Doctor.findOne({ user: req.user.id }).select('_id');
      if (!doctor) {
        return res.json({ appointments: [] });
      }
      filter.doctor = doctor._id;
    }

    const appointments = await populateAppointment(
      Appointment.find(filter).sort({ date: 1, startTime: 1 })
    );
    return res.json({ appointments });
  } catch (error) {
    return next(error);
  }
};

const getAppointmentById = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid appointment ID.' });
    }
    const appointment = await populateAppointment(Appointment.findById(req.params.id));
    if (!appointment) {
      return res.status(404).json({ message: 'Appointment not found.' });
    }
    if (!(await ensureAppointmentAccess(appointment, req.user))) {
      return res.status(403).json({ message: 'Access denied.' });
    }
    return res.json({ appointment });
  } catch (error) {
    return next(error);
  }
};

const cancelAppointment = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid appointment ID.' });
    }
    if (typeof req.body.cancelReason !== 'string' || !req.body.cancelReason.trim()) {
      return res.status(400).json({ message: 'cancelReason is required.' });
    }
    const appointment = await Appointment.findById(req.params.id);
    if (!appointment) {
      return res.status(404).json({ message: 'Appointment not found.' });
    }
    if (!(await ensureAppointmentAccess(appointment, req.user))) {
      return res.status(403).json({ message: 'Access denied.' });
    }
    const cancelled = await Appointment.findOneAndUpdate(
      { _id: appointment._id, status: 'SCHEDULED' },
      { $set: { status: 'CANCELLED', cancelReason: req.body.cancelReason.trim() } },
      { new: true, runValidators: true }
    );
    if (!cancelled) {
      return res.status(409).json({ message: 'Only scheduled appointments can be cancelled.' });
    }
    const result = await populateAppointment(Appointment.findById(cancelled._id));
    return res.json({ appointment: result });
  } catch (error) {
    return next(error);
  }
};

const rescheduleAppointment = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid appointment ID.' });
    }
    const date = parseDate(req.body.date);
    if (!date) {
      return res.status(400).json({ message: 'date must be a valid date in YYYY-MM-DD format.' });
    }
    const current = await Appointment.findById(req.params.id);
    if (!current) {
      return res.status(404).json({ message: 'Appointment not found.' });
    }
    if (!(await ensureAppointmentAccess(current, req.user))) {
      return res.status(403).json({ message: 'Access denied.' });
    }
    if (current.status !== 'SCHEDULED') {
      return res.status(409).json({ message: 'Only scheduled appointments can be rescheduled.' });
    }

    const nextDoctorId = req.body.doctor || current.doctor;
    const nextStartTime = req.body.startTime;
    const nextEndTime = req.body.endTime;
    const departmentId = req.body.department;
    if (departmentId && !mongoose.isValidObjectId(departmentId)) {
      return res.status(400).json({ message: 'Invalid department ID.' });
    }

    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        await lockDoctorSchedules([current.doctor, nextDoctorId], session);
        const doctor = await requireActiveDoctor(nextDoctorId, session);
        if (departmentId && doctor.department.toString() !== departmentId) {
          throw httpError(400, 'The doctor does not belong to the selected department.');
        }
        const scheduleError = verifySchedule(doctor, date, nextStartTime, nextEndTime);
        if (scheduleError) {
          throw httpError(400, scheduleError);
        }
        const appointment = await Appointment.findOne({
          _id: current._id,
          status: 'SCHEDULED',
        }).session(session);
        if (!appointment) {
          throw httpError(409, 'Only scheduled appointments can be rescheduled.');
        }
        await rejectIfOverlapping(doctor._id, date, nextStartTime, nextEndTime, session, appointment._id);
        appointment.doctor = doctor._id;
        appointment.date = date;
        appointment.startTime = nextStartTime;
        appointment.endTime = nextEndTime;
        await appointment.save({ session });
      });
    } finally {
      await session.endSession();
    }
    const appointment = await populateAppointment(Appointment.findById(current._id));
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
