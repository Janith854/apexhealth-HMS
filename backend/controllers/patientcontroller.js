const Patient = require('../models/Patient');
const mongoose = require('mongoose');
const User = require('../models/user');
const generateMRN = require('../utils/generateMRN');
const { parsePagination } = require('../utils/dateTime');
const {
  validateWithSchema,
  createPatientSchema,
  updatePatientSchema,
} = require('../validators/schemas');

// @desc    Create a new patient profile (Receptionist / Admin)
// @route   POST /api/patients
const createPatient = async (req, res, next) => {
  try {
    const data = validateWithSchema(createPatientSchema, req.body);
    const {
      user,
      name,
      dateOfBirth,
      gender,
      phone,
      address,
      emergencyContact,
      bloodGroup,
      allergies,
    } = data;

    if (user) {
      const linkedUser = await User.findById(user).select('role');
      if (!linkedUser || linkedUser.role !== 'PATIENT') {
        return res.status(400).json({ message: 'user must reference an existing PATIENT account.' });
      }
      if (await Patient.exists({ user })) {
        return res.status(409).json({ message: 'A patient profile already exists for this user.' });
      }
    }

    const mrn = await generateMRN();

    const patient = await Patient.create({
      user: user || null,
      mrn,
      name,
      dateOfBirth,
      gender,
      phone,
      address,
      emergencyContact,
      bloodGroup,
      allergies,
    });

    return res.status(201).json(patient);
  } catch (error) {
    return next(error);
  }
};

// @desc    Get all patients with search & pagination (Receptionist / Admin / Doctor)
// @route   GET /api/patients?search=kasun&page=1&limit=10
const getPatients = async (req, res, next) => {
  try {
    const { search = '' } = req.query;
    const { page: pageNumber, limit: pageSize, skip } = parsePagination(req.query, 10);
    const escapedSearch = String(search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    const query = {
      isActive: true,
      $or: [
        { name: { $regex: escapedSearch, $options: 'i' } },
        { mrn: { $regex: escapedSearch, $options: 'i' } },
        { phone: { $regex: escapedSearch, $options: 'i' } },
      ],
    };

    const [total, patients] = await Promise.all([
      Patient.countDocuments(query),
      Patient.find(query).skip(skip).limit(pageSize).sort({ createdAt: -1 }),
    ]);

    return res.json({
      patients,
      currentPage: pageNumber,
      totalPages: Math.ceil(total / pageSize),
      totalPatients: total,
    });
  } catch (error) {
    return next(error);
  }
};

// @desc    Get single patient by ID
// @route   GET /api/patients/:id
const getPatientById = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid patient ID.' });
    }
    const patient = await Patient.findById(req.params.id).populate('user', 'name email');

    if (!patient) {
      return res.status(404).json({ message: 'Patient not found.' });
    }

    if (req.user.role === 'PATIENT' && patient.user?._id.toString() !== req.user.id) {
      return res.status(403).json({ message: 'Access denied: You can only view your own profile.' });
    }

    return res.json(patient);
  } catch (error) {
    return next(error);
  }
};

// @desc    Update patient profile
// @route   PUT /api/patients/:id
const updatePatient = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid patient ID.' });
    }
    const patient = await Patient.findById(req.params.id);

    if (!patient) {
      return res.status(404).json({ message: 'Patient not found.' });
    }

    if (req.user.role === 'PATIENT' && patient.user?.toString() !== req.user.id) {
      return res.status(403).json({ message: 'Access denied: You can only update your own profile.' });
    }

    const updates = validateWithSchema(updatePatientSchema, req.body);

    const updatedPatient = await Patient.findByIdAndUpdate(
      req.params.id,
      updates,
      { new: true, runValidators: true }
    );

    return res.json(updatedPatient);
  } catch (error) {
    return next(error);
  }
};

// @desc    Deactivate patient (Soft delete - Admin / Receptionist)
// @route   PATCH /api/patients/:id/deactivate
const deactivatePatient = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid patient ID.' });
    }
    const patient = await Patient.findByIdAndUpdate(
      req.params.id,
      { isActive: false },
      { new: true }
    );

    if (!patient) {
      return res.status(404).json({ message: 'Patient not found.' });
    }

    return res.json({ message: 'Patient deactivated successfully.', patient });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  createPatient,
  getPatients,
  getPatientById,
  updatePatient,
  deactivatePatient,
};
