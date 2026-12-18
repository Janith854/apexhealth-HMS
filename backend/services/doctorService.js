const mongoose = require('mongoose');
const Doctor = require('../models/Doctor');
const Department = require('../models/Department');
const User = require('../models/user');
const Appointment = require('../models/Appointment');
const httpError = require('../utils/httpError');
const { parseDate, parseTime, minutesToTime, parsePagination } = require('../utils/dateTime');

const validateDoctorReferences = async (userId, departmentId) => {
  if (!mongoose.isValidObjectId(userId) || !mongoose.isValidObjectId(departmentId)) {
    throw httpError(400, 'Valid user and department IDs are required.');
  }

  const [user, department] = await Promise.all([
    User.findById(userId).select('role isActive'),
    Department.findById(departmentId).select('isActive'),
  ]);
  if (!user || user.role !== 'DOCTOR' || !user.isActive) {
    throw httpError(400, 'user must reference an active DOCTOR account.');
  }
  if (!department || !department.isActive) {
    throw httpError(400, 'department must reference an active department.');
  }
};

const listDoctors = async (query) => {
  const { page, limit, skip } = parsePagination(query, 50);
  const filter = {};

  if (query.department) {
    if (!mongoose.isValidObjectId(query.department)) {
      throw httpError(400, 'Invalid department ID.');
    }
    filter.department = query.department;
  }
  if (query.specialization) {
    if (typeof query.specialization !== 'string' || !query.specialization.trim()) {
      throw httpError(400, 'specialization must be a non-empty string.');
    }
    const specialization = query.specialization.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.specialization = { $regex: specialization, $options: 'i' };
  }

  const doctors = await Doctor.find(filter)
    .populate({ path: 'user', select: 'name isActive', match: { role: 'DOCTOR', isActive: true } })
    .populate({ path: 'department', select: 'name code isActive', match: { isActive: true } })
    .sort({ specialization: 1 });

  const activeDoctors = doctors.filter((doctor) => doctor.user && doctor.department);
  const totalDoctors = activeDoctors.length;
  const paginated = activeDoctors.slice(skip, skip + limit);

  return {
    doctors: paginated,
    currentPage: page,
    totalPages: Math.ceil(totalDoctors / limit),
    totalDoctors,
  };
};

const getDoctor = async (doctorId) => {
  if (!mongoose.isValidObjectId(doctorId)) {
    throw httpError(400, 'Invalid doctor ID.');
  }
  const doctor = await Doctor.findById(doctorId)
    .populate({ path: 'user', select: 'name isActive', match: { role: 'DOCTOR', isActive: true } })
    .populate({ path: 'department', select: 'name code isActive', match: { isActive: true } });
  if (!doctor || !doctor.user || !doctor.department) {
    throw httpError(404, 'Active doctor not found.');
  }
  return doctor;
};

const createDoctorProfile = async (payload) => {
  const { user, department, specialization, consultationFee, slotDuration, weeklyAvailability } = payload;
  await validateDoctorReferences(user, department);

  const doctor = await Doctor.create({
    user,
    department,
    specialization,
    consultationFee,
    slotDuration,
    weeklyAvailability,
  });
  await doctor.populate([
    { path: 'user', select: 'name email' },
    { path: 'department', select: 'name code' },
  ]);
  return doctor;
};

const updateDoctorProfile = async (doctorId, updates) => {
  if (!mongoose.isValidObjectId(doctorId)) {
    throw httpError(400, 'Invalid doctor ID.');
  }
  const doctor = await Doctor.findById(doctorId);
  if (!doctor) {
    throw httpError(404, 'Doctor not found.');
  }

  if ('department' in updates) {
    await validateDoctorReferences(doctor.user, updates.department);
  }

  Object.assign(doctor, updates);
  await doctor.save();
  await doctor.populate([
    { path: 'user', select: 'name email' },
    { path: 'department', select: 'name code' },
  ]);
  return doctor;
};

const computeAvailableSlots = async (doctorId, dateStr) => {
  if (!mongoose.isValidObjectId(doctorId)) {
    throw httpError(400, 'Invalid doctor ID.');
  }
  const requestedDate = parseDate(dateStr);
  if (!requestedDate) {
    throw httpError(400, 'date must be a valid date in YYYY-MM-DD format.');
  }

  const doctor = await Doctor.findById(doctorId).populate({
    path: 'user',
    select: 'isActive role',
    match: { role: 'DOCTOR', isActive: true },
  });
  if (!doctor || !doctor.user) {
    throw httpError(404, 'Active doctor not found.');
  }
  const department = await Department.findOne({ _id: doctor.department, isActive: true }).select('_id');
  if (!department) {
    throw httpError(404, 'Doctor department is inactive.');
  }

  const dayOfWeek = requestedDate.getUTCDay();
  const availability = doctor.weeklyAvailability.filter((item) => item.dayOfWeek === dayOfWeek);
  if (availability.length === 0) {
    return { doctorId: doctor._id, date: dateStr, slots: [] };
  }

  const nextDate = new Date(requestedDate);
  nextDate.setUTCDate(nextDate.getUTCDate() + 1);
  const appointments = await Appointment.find({
    doctor: doctor._id,
    date: { $gte: requestedDate, $lt: nextDate },
    status: { $in: ['SCHEDULED', 'COMPLETED'] },
  })
    .select('startTime endTime')
    .lean();

  const occupied = appointments.map((appointment) => ({
    start: parseTime(appointment.startTime),
    end: parseTime(appointment.endTime),
  }));

  const slots = [];
  const slotKeys = new Set();
  for (const window of availability) {
    const windowStart = parseTime(window.startTime);
    const windowEnd = parseTime(window.endTime);
    for (let start = windowStart; start + doctor.slotDuration <= windowEnd; start += doctor.slotDuration) {
      const end = start + doctor.slotDuration;
      if (occupied.some((appointment) => appointment.start < end && appointment.end > start)) {
        continue;
      }
      const key = `${start}-${end}`;
      if (slotKeys.has(key)) {
        continue;
      }
      slotKeys.add(key);
      slots.push({ startTime: minutesToTime(start), endTime: minutesToTime(end) });
    }
  }

  return { doctorId: doctor._id, date: dateStr, slots };
};

module.exports = {
  listDoctors,
  getDoctor,
  createDoctorProfile,
  updateDoctorProfile,
  computeAvailableSlots,
};
