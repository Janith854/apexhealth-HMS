const mongoose = require('mongoose');
const MedicalRecord = require('../models/MedicalRecord');
const Invoice = require('../models/Invoice');
const Appointment = require('../models/Appointment');
const Doctor = require('../models/Doctor');
const Patient = require('../models/Patient');
const User = require('../models/user');

const httpError = (status, message) => Object.assign(new Error(message), { status });

const parseFollowUpDate = (value) => {
  if (value === null || value === '') {
    return null;
  }
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw httpError(400, 'followUpDate must use YYYY-MM-DD format or be null.');
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw httpError(400, 'followUpDate must be a valid calendar date.');
  }
  return date;
};

const recordFields = (body, isCreate) => {
  const fields = {};
  for (const field of ['complaint', 'diagnosis', 'notes', 'prescription']) {
    if (Object.prototype.hasOwnProperty.call(body, field)) {
      fields[field] = body[field];
    }
  }
  if (Object.prototype.hasOwnProperty.call(body, 'followUpDate')) {
    fields.followUpDate = parseFollowUpDate(body.followUpDate);
  }
  if (isCreate && (!fields.complaint || !fields.diagnosis)) {
    throw httpError(400, 'complaint and diagnosis are required.');
  }
  if ('complaint' in fields && (typeof fields.complaint !== 'string' || !fields.complaint.trim())) {
    throw httpError(400, 'complaint must be a non-empty string.');
  }
  if ('diagnosis' in fields && (typeof fields.diagnosis !== 'string' || !fields.diagnosis.trim())) {
    throw httpError(400, 'diagnosis must be a non-empty string.');
  }
  if ('notes' in fields && typeof fields.notes !== 'string') {
    throw httpError(400, 'notes must be a string.');
  }
  if ('prescription' in fields && !Array.isArray(fields.prescription)) {
    throw httpError(400, 'prescription must be an array.');
  }
  return fields;
};

const getTreatingDoctor = async (userId, doctorId, session) => {
  const doctor = await Doctor.findOne({ _id: doctorId, user: userId }).session(session);
  if (!doctor) {
    throw httpError(403, 'Only the treating doctor can manage this medical record.');
  }
  const user = await User.findOne({ _id: userId, role: 'DOCTOR', isActive: true }).session(session);
  if (!user) {
    throw httpError(403, 'The doctor account is inactive.');
  }
  return doctor;
};

const updateCompletionAndInvoice = async (appointment, doctor, session) => {
  if (appointment.status === 'CANCELLED') {
    throw httpError(409, 'A cancelled appointment cannot have a medical record.');
  }
  appointment.status = 'COMPLETED';
  await appointment.save({ session });

  if (appointment.paymentStatus === 'PREPAID') {
    return null;
  }

  let invoice = await Invoice.findOne({
    appointment: appointment._id,
    invoiceType: 'CONSOLIDATED',
  }).session(session);
  if (!invoice) {
    const fee = Math.round((appointment.consultationFee ?? doctor.consultationFee) * 100) / 100;
    [invoice] = await Invoice.create(
      [
        {
          appointment: appointment._id,
          patient: appointment.patient,
          invoiceType: 'CONSOLIDATED',
          items: [{ description: 'Doctor consultation', amount: fee }],
          totalAmount: fee,
          amountPaid: 0,
          balanceDue: fee,
          status: 'UNPAID',
        },
      ],
      { session }
    );
  }
  return invoice;
};

const createMedicalRecord = async (req, res, next) => {
  let session;
  try {
    const { appointmentId } = req.body;
    if (!mongoose.isValidObjectId(appointmentId)) {
      return res.status(400).json({ message: 'A valid appointmentId is required.' });
    }
    const fields = recordFields(req.body, true);
    session = await mongoose.startSession();
    let record;
    let invoice;
    await session.withTransaction(async () => {
      const appointment = await Appointment.findById(appointmentId).session(session);
      if (!appointment) {
        throw httpError(404, 'Appointment not found.');
      }
      const doctor = await getTreatingDoctor(req.user.id, appointment.doctor, session);
      const existing = await MedicalRecord.findOne({ appointment: appointment._id }).session(session);
      if (existing) {
        throw httpError(409, 'A medical record already exists for this appointment; update that record instead.');
      }

      record = new MedicalRecord({
        appointment: appointment._id,
        patient: appointment.patient,
        doctor: doctor._id,
        ...fields,
      });
      await record.save({ session });
      invoice = await updateCompletionAndInvoice(appointment, doctor, session);
    });
    return res.status(201).json({ record, invoice });
  } catch (error) {
    return next(error);
  } finally {
    if (session) {
      await session.endSession();
    }
  }
};

const updateMedicalRecord = async (req, res, next) => {
  let session;
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid medical record ID.' });
    }
    const fields = recordFields(req.body, false);
    if (Object.keys(fields).length === 0) {
      return res.status(400).json({ message: 'Provide medical record fields to update.' });
    }
    session = await mongoose.startSession();
    let record;
    let invoice;
    await session.withTransaction(async () => {
      record = await MedicalRecord.findById(req.params.id).session(session);
      if (!record) {
        throw httpError(404, 'Medical record not found.');
      }
      const doctor = await getTreatingDoctor(req.user.id, record.doctor, session);
      const appointment = await Appointment.findById(record.appointment).session(session);
      if (!appointment) {
        throw httpError(404, 'Linked appointment not found.');
      }
      Object.assign(record, fields);
      await record.save({ session });
      invoice = await updateCompletionAndInvoice(appointment, doctor, session);
    });
    return res.json({ record, invoice });
  } catch (error) {
    return next(error);
  } finally {
    if (session) {
      await session.endSession();
    }
  }
};

const getMedicalRecords = async (req, res, next) => {
  try {
    const filter = {};
    if (req.user.role === 'PATIENT') {
      const patient = await Patient.findOne({ user: req.user.id, isActive: true }).select('_id');
      if (!patient) {
        return res.json({ records: [] });
      }
      filter.patient = patient._id;
    } else {
      const doctor = await Doctor.findOne({ user: req.user.id }).select('_id');
      if (!doctor) {
        return res.json({ records: [] });
      }
      filter.doctor = doctor._id;
      if (req.query.patientId) {
        if (!mongoose.isValidObjectId(req.query.patientId)) {
          return res.status(400).json({ message: 'Invalid patient ID.' });
        }
        filter.patient = req.query.patientId;
      }
    }
    const records = await MedicalRecord.find(filter)
      .populate({ path: 'appointment', select: 'date startTime endTime status' })
      .populate({ path: 'patient', select: 'name mrn' })
      .populate({ path: 'doctor', select: 'specialization user', populate: { path: 'user', select: 'name' } })
      .sort({ createdAt: -1 });
    return res.json({ records });
  } catch (error) {
    return next(error);
  }
};

const getMedicalRecordById = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid medical record ID.' });
    }
    const record = await MedicalRecord.findById(req.params.id)
      .populate({ path: 'appointment', select: 'date startTime endTime status' })
      .populate({ path: 'patient', select: 'name mrn' })
      .populate({ path: 'doctor', select: 'specialization user', populate: { path: 'user', select: 'name' } });
    if (!record) {
      return res.status(404).json({ message: 'Medical record not found.' });
    }
    let authorized = false;
    if (req.user.role === 'PATIENT') {
      authorized = Boolean(await Patient.exists({ _id: record.patient._id, user: req.user.id }));
    } else {
      authorized = Boolean(await Doctor.exists({ _id: record.doctor._id, user: req.user.id }));
    }
    if (!authorized) {
      return res.status(403).json({ message: 'Access denied.' });
    }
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
