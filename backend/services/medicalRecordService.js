const mongoose = require('mongoose');
const MedicalRecord = require('../models/MedicalRecord');
const Invoice = require('../models/Invoice');
const Appointment = require('../models/Appointment');
const Doctor = require('../models/Doctor');
const Patient = require('../models/Patient');
const User = require('../models/user');
const httpError = require('../utils/httpError');
const { parseDate, parsePagination } = require('../utils/dateTime');

const normalizeFollowUpDate = (value) => {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  const parsed = parseDate(value);
  if (!parsed) {
    throw httpError(400, 'followUpDate must use YYYY-MM-DD format or be null.');
  }
  return parsed;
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

const createRecord = async (payload, currentUser) => {
  const { appointmentId, followUpDate, ...rest } = payload;
  const fields = { ...rest };
  if (followUpDate !== undefined) {
    fields.followUpDate = normalizeFollowUpDate(followUpDate);
  }

  const session = await mongoose.startSession();
  let record;
  let invoice;
  try {
    await session.withTransaction(async () => {
      const appointment = await Appointment.findById(appointmentId).session(session);
      if (!appointment) {
        throw httpError(404, 'Appointment not found.');
      }
      const doctor = await getTreatingDoctor(currentUser.id, appointment.doctor, session);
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
  } finally {
    await session.endSession();
  }

  return { record, invoice };
};

const updateRecord = async (recordId, payload, currentUser) => {
  if (!mongoose.isValidObjectId(recordId)) {
    throw httpError(400, 'Invalid medical record ID.');
  }
  const { followUpDate, ...rest } = payload;
  const fields = { ...rest };
  if (followUpDate !== undefined) {
    fields.followUpDate = normalizeFollowUpDate(followUpDate);
  }

  const session = await mongoose.startSession();
  let record;
  let invoice;
  try {
    await session.withTransaction(async () => {
      record = await MedicalRecord.findById(recordId).session(session);
      if (!record) {
        throw httpError(404, 'Medical record not found.');
      }
      const doctor = await getTreatingDoctor(currentUser.id, record.doctor, session);
      const appointment = await Appointment.findById(record.appointment).session(session);
      if (!appointment) {
        throw httpError(404, 'Linked appointment not found.');
      }
      Object.assign(record, fields);
      await record.save({ session });
      invoice = await updateCompletionAndInvoice(appointment, doctor, session);
    });
  } finally {
    await session.endSession();
  }

  return { record, invoice };
};

const listRecords = async (query, currentUser) => {
  const { page, limit, skip } = parsePagination(query, 50);
  const filter = {};

  if (currentUser.role === 'PATIENT') {
    const patient = await Patient.findOne({ user: currentUser.id, isActive: true }).select('_id');
    if (!patient) {
      return { records: [], currentPage: page, totalPages: 0, totalRecords: 0 };
    }
    filter.patient = patient._id;
  } else {
    const doctor = await Doctor.findOne({ user: currentUser.id }).select('_id');
    if (!doctor) {
      return { records: [], currentPage: page, totalPages: 0, totalRecords: 0 };
    }
    filter.doctor = doctor._id;
    if (query.patientId) {
      if (!mongoose.isValidObjectId(query.patientId)) {
        throw httpError(400, 'Invalid patient ID.');
      }
      filter.patient = query.patientId;
    }
  }

  const [totalRecords, records] = await Promise.all([
    MedicalRecord.countDocuments(filter),
    MedicalRecord.find(filter)
      .populate({ path: 'appointment', select: 'date startTime endTime status' })
      .populate({ path: 'patient', select: 'name mrn' })
      .populate({ path: 'doctor', select: 'specialization user', populate: { path: 'user', select: 'name' } })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
  ]);

  return {
    records,
    currentPage: page,
    totalPages: Math.ceil(totalRecords / limit),
    totalRecords,
  };
};

const getRecord = async (recordId, currentUser) => {
  if (!mongoose.isValidObjectId(recordId)) {
    throw httpError(400, 'Invalid medical record ID.');
  }
  const record = await MedicalRecord.findById(recordId)
    .populate({ path: 'appointment', select: 'date startTime endTime status' })
    .populate({ path: 'patient', select: 'name mrn' })
    .populate({ path: 'doctor', select: 'specialization user', populate: { path: 'user', select: 'name' } });
  if (!record) {
    throw httpError(404, 'Medical record not found.');
  }
  let authorized = false;
  if (currentUser.role === 'PATIENT') {
    authorized = Boolean(await Patient.exists({ _id: record.patient._id, user: currentUser.id }));
  } else {
    authorized = Boolean(await Doctor.exists({ _id: record.doctor._id, user: currentUser.id }));
  }
  if (!authorized) {
    throw httpError(403, 'Access denied.');
  }
  return record;
};

module.exports = {
  createRecord,
  updateRecord,
  listRecords,
  getRecord,
};
