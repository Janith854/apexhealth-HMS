const Patient = require('../models/Patient');
const mongoose = require('mongoose');
const User = require('../models/user');
const generateMRN = require('../utils/generateMRN');

// @desc    Create a new patient profile (Receptionist / Admin)
// @route   POST /api/patients
const createPatient = async (req, res, next) => {
  try {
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
    } = req.body;

    if (
      typeof name !== 'string' || !name.trim() ||
      typeof phone !== 'string' || !phone.trim() ||
      typeof address !== 'string' || !address.trim() ||
      !['MALE', 'FEMALE', 'OTHER'].includes(gender) ||
      !dateOfBirth || Number.isNaN(new Date(dateOfBirth).getTime()) ||
      !emergencyContact ||
      typeof emergencyContact.name !== 'string' || !emergencyContact.name.trim() ||
      typeof emergencyContact.phone !== 'string' || !emergencyContact.phone.trim() ||
      typeof emergencyContact.relation !== 'string' || !emergencyContact.relation.trim() ||
      (allergies !== undefined && (!Array.isArray(allergies) || allergies.some((item) => typeof item !== 'string')))
    ) {
      return res.status(400).json({ message: 'Provide valid patient details and emergency contact information.' });
    }
    if (user) {
      if (!mongoose.isValidObjectId(user)) {
        return res.status(400).json({ message: 'Invalid user ID.' });
      }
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
    const { search = '', page = 1, limit = 10 } = req.query;
    const pageNumber = Number(page);
    const pageSize = Number(limit);
    if (
      !Number.isInteger(pageNumber) || pageNumber < 1 ||
      !Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100 ||
      typeof search !== 'string'
    ) {
      return res.status(400).json({ message: 'page must be a positive integer and limit must be between 1 and 100.' });
    }
    const escapedSearch = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    const query = {
      isActive: true,
      $or: [
        { name: { $regex: escapedSearch, $options: 'i' } },
        { mrn: { $regex: escapedSearch, $options: 'i' } },
        { phone: { $regex: escapedSearch, $options: 'i' } },
      ],
    };

    const total = await Patient.countDocuments(query);
    const patients = await Patient.find(query)
      .skip((pageNumber - 1) * pageSize)
      .limit(pageSize)
      .sort({ createdAt: -1 });

    res.json({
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

    // If logged-in user is a PATIENT, ensure they can only view their own profile
    if (req.user.role === 'PATIENT' && patient.user?._id.toString() !== req.user.id) {
      return res.status(403).json({ message: 'Access denied: You can only view your own profile.' });
    }

    res.json(patient);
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

    // If logged-in user is a PATIENT, ensure they can only update their own profile
    if (req.user.role === 'PATIENT' && patient.user?.toString() !== req.user.id) {
      return res.status(403).json({ message: 'Access denied: You can only update your own profile.' });
    }

    const allowedFields = [
      'name',
      'dateOfBirth',
      'gender',
      'phone',
      'address',
      'emergencyContact',
      'bloodGroup',
      'allergies',
    ];
    const updates = {};
    for (const field of allowedFields) {
      if (Object.prototype.hasOwnProperty.call(req.body, field)) {
        updates[field] = req.body[field];
      }
    }
    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ message: 'Provide patient profile fields to update.' });
    }

    const updatedPatient = await Patient.findByIdAndUpdate(
      req.params.id,
      updates,
      { new: true, runValidators: true }
    );

    res.json(updatedPatient);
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

    res.json({ message: 'Patient deactivated successfully.', patient });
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