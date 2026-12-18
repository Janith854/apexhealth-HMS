const mongoose = require('mongoose');
const { randomBytes } = require('crypto');
const Appointment = require('../models/Appointment');
const Doctor = require('../models/Doctor');
const Department = require('../models/Department');
const Patient = require('../models/Patient');
const User = require('../models/user');
const Invoice = require('../models/Invoice');
const httpError = require('../utils/httpError');
const {
  parseDate,
  utcTodayStart,
  dateRange,
  parseTime,
  parsePagination,
} = require('../utils/dateTime');

const activeStatuses = ['SCHEDULED', 'COMPLETED'];
const paymentMethods = ['CASH', 'CARD', 'ONLINE'];
const bookingFeeAmount = 250;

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

const bookAppointment = async (payload, currentUser) => {
  const {
    department: departmentId,
    doctor: doctorId,
    date: dateValue,
    startTime,
    endTime,
    reason,
    payNow,
    paymentMethod,
    cardLast4,
    patient: patientId,
  } = payload;

  if (currentUser.role === 'PATIENT' && payNow !== true) {
    throw httpError(400, 'Online patient bookings must be paid at booking.');
  }
  if (payNow === true && !paymentMethods.includes(paymentMethod)) {
    throw httpError(400, 'paymentMethod must be CASH, CARD, or ONLINE when paying now.');
  }
  if (payNow === true && paymentMethod === 'CARD' && (typeof cardLast4 !== 'string' || !/^\d{4}$/.test(cardLast4))) {
    throw httpError(400, 'Provide the last four card digits when paying by card.');
  }

  const date = parseDate(dateValue);
  if (!date) {
    throw httpError(400, 'date must be a valid date in YYYY-MM-DD format.');
  }
  if (date < utcTodayStart()) {
    throw httpError(400, 'Appointments cannot be booked for past dates.');
  }

  const patient = currentUser.role === 'PATIENT'
    ? await Patient.findOne({ user: currentUser.id, isActive: true })
    : await Patient.findOne({ _id: patientId, isActive: true });

  if (!patient) {
    throw httpError(
      currentUser.role === 'PATIENT' ? 404 : 400,
      currentUser.role === 'PATIENT' ? 'Patient profile not found.' : 'A valid active patient ID is required.'
    );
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

      const bookingType = currentUser.role === 'PATIENT' ? 'ONLINE' : 'WALK_IN';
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
              payments: [
                {
                  amount: totalAmount,
                  method: paymentMethod,
                  ...(paymentMethod === 'CARD' ? { cardLast4 } : {}),
                  recordedBy: currentUser.id,
                  paidAt: new Date(),
                },
              ],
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

  return populateAppointment(Appointment.findById(appointmentId));
};

const listAppointments = async (query, currentUser) => {
  const { page, limit, skip } = parsePagination(query, 50);
  const filter = {};

  if (query.date) {
    const date = parseDate(query.date);
    if (!date) {
      throw httpError(400, 'date must be a valid date in YYYY-MM-DD format.');
    }
    filter.date = dateRange(date);
  }
  if (query.status) {
    if (!['SCHEDULED', 'COMPLETED', 'CANCELLED'].includes(query.status)) {
      throw httpError(400, 'Invalid appointment status.');
    }
    filter.status = query.status;
  }
  if (query.doctor) {
    if (!mongoose.isValidObjectId(query.doctor)) {
      throw httpError(400, 'Invalid doctor ID.');
    }
    filter.doctor = query.doctor;
  }

  if (currentUser.role === 'PATIENT') {
    const patient = await Patient.findOne({ user: currentUser.id }).select('_id');
    if (!patient) {
      return { appointments: [], currentPage: page, totalPages: 0, totalAppointments: 0 };
    }
    filter.patient = patient._id;
  } else if (currentUser.role === 'DOCTOR') {
    const doctor = await Doctor.findOne({ user: currentUser.id }).select('_id');
    if (!doctor) {
      return { appointments: [], currentPage: page, totalPages: 0, totalAppointments: 0 };
    }
    filter.doctor = doctor._id;
  }

  const [totalAppointments, appointments] = await Promise.all([
    Appointment.countDocuments(filter),
    populateAppointment(
      Appointment.find(filter).sort({ date: 1, startTime: 1 }).skip(skip).limit(limit)
    ),
  ]);

  return {
    appointments,
    currentPage: page,
    totalPages: Math.ceil(totalAppointments / limit),
    totalAppointments,
  };
};

const getAppointment = async (appointmentId, currentUser) => {
  if (!mongoose.isValidObjectId(appointmentId)) {
    throw httpError(400, 'Invalid appointment ID.');
  }
  const appointment = await populateAppointment(Appointment.findById(appointmentId));
  if (!appointment) {
    throw httpError(404, 'Appointment not found.');
  }
  if (!(await ensureAppointmentAccess(appointment, currentUser))) {
    throw httpError(403, 'Access denied.');
  }
  return appointment;
};

const cancelAppointmentById = async (appointmentId, cancelReason, currentUser) => {
  if (!mongoose.isValidObjectId(appointmentId)) {
    throw httpError(400, 'Invalid appointment ID.');
  }
  const appointment = await Appointment.findById(appointmentId);
  if (!appointment) {
    throw httpError(404, 'Appointment not found.');
  }
  if (!(await ensureAppointmentAccess(appointment, currentUser))) {
    throw httpError(403, 'Access denied.');
  }
  const cancelled = await Appointment.findOneAndUpdate(
    { _id: appointment._id, status: 'SCHEDULED' },
    { $set: { status: 'CANCELLED', cancelReason: cancelReason.trim() } },
    { new: true, runValidators: true }
  );
  if (!cancelled) {
    throw httpError(409, 'Only scheduled appointments can be cancelled.');
  }
  return populateAppointment(Appointment.findById(cancelled._id));
};

const rescheduleAppointmentById = async (appointmentId, payload, currentUser) => {
  if (!mongoose.isValidObjectId(appointmentId)) {
    throw httpError(400, 'Invalid appointment ID.');
  }
  const date = parseDate(payload.date);
  if (!date) {
    throw httpError(400, 'date must be a valid date in YYYY-MM-DD format.');
  }
  if (date < utcTodayStart()) {
    throw httpError(400, 'Appointments cannot be rescheduled to past dates.');
  }

  const current = await Appointment.findById(appointmentId);
  if (!current) {
    throw httpError(404, 'Appointment not found.');
  }
  if (!(await ensureAppointmentAccess(current, currentUser))) {
    throw httpError(403, 'Access denied.');
  }
  if (current.status !== 'SCHEDULED') {
    throw httpError(409, 'Only scheduled appointments can be rescheduled.');
  }

  const nextDoctorId = payload.doctor || current.doctor;
  const nextStartTime = payload.startTime;
  const nextEndTime = payload.endTime;
  const departmentId = payload.department;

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

  return populateAppointment(Appointment.findById(current._id));
};

module.exports = {
  bookAppointment,
  listAppointments,
  getAppointment,
  cancelAppointmentById,
  rescheduleAppointmentById,
};
