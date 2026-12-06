const mongoose = require('mongoose');
const Doctor = require('../models/Doctor');
const Department = require('../models/Department');
const User = require('../models/user');
const Appointment = require('../models/Appointment');

const timeToMinutes = (time) => {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
};
const hasAtMostTwoDecimals = (amount) => Math.abs(amount * 100 - Math.round(amount * 100)) < 1e-8;

const minutesToTime = (minutes) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

const validateDoctorReferences = async (userId, departmentId) => {
  if (!mongoose.isValidObjectId(userId) || !mongoose.isValidObjectId(departmentId)) {
    return { status: 400, message: 'Valid user and department IDs are required.' };
  }

  const [user, department] = await Promise.all([
    User.findById(userId).select('role isActive'),
    Department.findById(departmentId).select('isActive'),
  ]);
  if (!user || user.role !== 'DOCTOR' || !user.isActive) {
    return { status: 400, message: 'user must reference an active DOCTOR account.' };
  }
  if (!department || !department.isActive) {
    return { status: 400, message: 'department must reference an active department.' };
  }
  return null;
};

const getDoctors = async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.department) {
      if (!mongoose.isValidObjectId(req.query.department)) {
        return res.status(400).json({ message: 'Invalid department ID.' });
      }
      filter.department = req.query.department;
    }
    if (req.query.specialization) {
      if (typeof req.query.specialization !== 'string' || !req.query.specialization.trim()) {
        return res.status(400).json({ message: 'specialization must be a non-empty string.' });
      }
      const specialization = req.query.specialization.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.specialization = { $regex: specialization, $options: 'i' };
    }

    const doctors = await Doctor.find(filter)
      .populate({ path: 'user', select: 'name isActive', match: { role: 'DOCTOR', isActive: true } })
      .populate({ path: 'department', select: 'name code isActive', match: { isActive: true } })
      .sort({ specialization: 1 });

    return res.json({
      doctors: doctors.filter((doctor) => doctor.user && doctor.department),
    });
  } catch (error) {
    return next(error);
  }
};

const getDoctorById = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid doctor ID.' });
    }
    const doctor = await Doctor.findById(req.params.id)
      .populate({ path: 'user', select: 'name isActive', match: { role: 'DOCTOR', isActive: true } })
      .populate({ path: 'department', select: 'name code isActive', match: { isActive: true } });
    if (!doctor || !doctor.user || !doctor.department) {
      return res.status(404).json({ message: 'Active doctor not found.' });
    }
    return res.json({ doctor });
  } catch (error) {
    return next(error);
  }
};

const createDoctor = async (req, res, next) => {
  try {
    const { user, department, specialization, consultationFee, slotDuration, weeklyAvailability } = req.body;
    const referenceError = await validateDoctorReferences(user, department);
    if (referenceError) {
      return res.status(referenceError.status).json({ message: referenceError.message });
    }
    if (typeof specialization !== 'string' || !specialization.trim()) {
      return res.status(400).json({ message: 'specialization is required.' });
    }
    if (
      typeof consultationFee !== 'number' ||
      !Number.isFinite(consultationFee) ||
      consultationFee < 0 ||
      !hasAtMostTwoDecimals(consultationFee)
    ) {
      return res.status(400).json({ message: 'consultationFee must be a non-negative amount with at most two decimals.' });
    }
    if (!Number.isInteger(slotDuration) || slotDuration < 1) {
      return res.status(400).json({ message: 'slotDuration must be a positive whole number of minutes.' });
    }
    if (weeklyAvailability !== undefined && !Array.isArray(weeklyAvailability)) {
      return res.status(400).json({ message: 'weeklyAvailability must be an array.' });
    }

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
    return res.status(201).json({ doctor });
  } catch (error) {
    return next(error);
  }
};

const updateDoctor = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid doctor ID.' });
    }
    const doctor = await Doctor.findById(req.params.id);
    if (!doctor) {
      return res.status(404).json({ message: 'Doctor not found.' });
    }

    const allowedFields = ['department', 'specialization', 'consultationFee', 'slotDuration', 'weeklyAvailability'];
    const updates = {};
    for (const field of allowedFields) {
      if (Object.prototype.hasOwnProperty.call(req.body, field)) {
        updates[field] = req.body[field];
      }
    }
    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ message: 'Provide doctor profile fields to update.' });
    }
    if ('department' in updates) {
      const referenceError = await validateDoctorReferences(doctor.user, updates.department);
      if (referenceError) {
        return res.status(referenceError.status).json({ message: referenceError.message });
      }
    }
    if ('specialization' in updates && (typeof updates.specialization !== 'string' || !updates.specialization.trim())) {
      return res.status(400).json({ message: 'specialization must be a non-empty string.' });
    }
    if (
      'consultationFee' in updates &&
      (typeof updates.consultationFee !== 'number' ||
        !Number.isFinite(updates.consultationFee) ||
        updates.consultationFee < 0 ||
        !hasAtMostTwoDecimals(updates.consultationFee))
    ) {
      return res.status(400).json({ message: 'consultationFee must be a non-negative amount with at most two decimals.' });
    }
    if ('slotDuration' in updates && (!Number.isInteger(updates.slotDuration) || updates.slotDuration < 1)) {
      return res.status(400).json({ message: 'slotDuration must be a positive whole number of minutes.' });
    }
    if ('weeklyAvailability' in updates && !Array.isArray(updates.weeklyAvailability)) {
      return res.status(400).json({ message: 'weeklyAvailability must be an array.' });
    }

    Object.assign(doctor, updates);
    await doctor.save();
    await doctor.populate([
      { path: 'user', select: 'name email' },
      { path: 'department', select: 'name code' },
    ]);
    return res.json({ doctor });
  } catch (error) {
    return next(error);
  }
};

const getAvailableSlots = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { date } = req.query;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: 'Invalid doctor ID.' });
    }
    if (
      typeof date !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      Number.isNaN(new Date(`${date}T00:00:00.000Z`).getTime()) ||
      new Date(`${date}T00:00:00.000Z`).toISOString().slice(0, 10) !== date
    ) {
      return res.status(400).json({ message: 'date must be a valid date in YYYY-MM-DD format.' });
    }

    const doctor = await Doctor.findById(id).populate({
      path: 'user',
      select: 'isActive role',
      match: { role: 'DOCTOR', isActive: true },
    });
    if (!doctor || !doctor.user) {
      return res.status(404).json({ message: 'Active doctor not found.' });
    }
    const department = await Department.findOne({ _id: doctor.department, isActive: true }).select('_id');
    if (!department) {
      return res.status(404).json({ message: 'Doctor department is inactive.' });
    }

    const requestedDate = new Date(`${date}T00:00:00.000Z`);
    const dayOfWeek = requestedDate.getUTCDay();
    const availability = doctor.weeklyAvailability.filter((item) => item.dayOfWeek === dayOfWeek);
    if (availability.length === 0) {
      return res.json({ doctorId: doctor._id, date, slots: [] });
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
      start: timeToMinutes(appointment.startTime),
      end: timeToMinutes(appointment.endTime),
    }));

    const slots = [];
    const slotKeys = new Set();
    for (const window of availability) {
      const windowStart = timeToMinutes(window.startTime);
      const windowEnd = timeToMinutes(window.endTime);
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

    return res.json({ doctorId: doctor._id, date, slots });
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
