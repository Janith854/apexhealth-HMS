const User = require('../models/user');
const Patient = require('../models/Patient');
const Doctor = require('../models/Doctor');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const generateMRN = require('../utils/generateMRN');

// Generate JWT Token
const generateToken = (id, role) => {
  return jwt.sign({ id, role }, process.env.JWT_SECRET, {
    expiresIn: '7d',
  });
};

const validateCredentials = ({ name, email, password }, includeName = false) => {
  if (
    (includeName && (typeof name !== 'string' || !name.trim())) ||
    typeof email !== 'string' ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    typeof password !== 'string' ||
    password.length < 8
  ) {
    return 'Provide a valid email and a password of at least 8 characters.';
  }
  return null;
};

// @desc    Register a new patient
// @route   POST /api/auth/register
const registerPatient = async (req, res, next) => {
  let session;
  try {
    const {
      name,
      email,
      password,
      dateOfBirth,
      gender,
      phone,
      address,
      emergencyContact,
      bloodGroup,
      allergies,
    } = req.body;
    const validationError = validateCredentials(req.body, true);
    if (validationError) {
      return res.status(400).json({ message: validationError });
    }
    const validBloodGroups = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'UNKNOWN'];
    const validGenders = ['MALE', 'FEMALE', 'OTHER'];
    const emergencyContactProvided = emergencyContact !== undefined && emergencyContact !== null;
    const parsedDateOfBirth = dateOfBirth ? new Date(dateOfBirth) : null;
    if (
      (dateOfBirth !== undefined && dateOfBirth !== null && (!parsedDateOfBirth || Number.isNaN(parsedDateOfBirth.getTime()))) ||
      (gender !== undefined && !validGenders.includes(gender)) ||
      (phone !== undefined && (typeof phone !== 'string' || !phone.trim())) ||
      (address !== undefined && (typeof address !== 'string' || !address.trim())) ||
      (emergencyContactProvided && (
        typeof emergencyContact !== 'object' ||
        Array.isArray(emergencyContact) ||
        ['name', 'phone', 'relation'].some((field) => (
          emergencyContact[field] !== undefined &&
          (typeof emergencyContact[field] !== 'string' || !emergencyContact[field].trim())
        ))
      )) ||
      (bloodGroup !== undefined && !validBloodGroups.includes(bloodGroup)) ||
      (allergies !== undefined && (
        !Array.isArray(allergies) ||
        allergies.some((allergy) => typeof allergy !== 'string')
      ))
    ) {
      return res.status(400).json({ message: 'Provide valid patient profile details.' });
    }

    const userExists = await User.findOne({ email });
    if (userExists) {
      return res.status(400).json({ message: 'Email address is already registered.' });
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    let user;
    session = await mongoose.startSession();
    await session.withTransaction(async () => {
      [user] = await User.create(
        [{ name: name.trim(), email, passwordHash, role: 'PATIENT' }],
        { session }
      );
      const patient = new Patient({
        user: user._id,
        mrn: await generateMRN(session),
        name: name.trim(),
        dateOfBirth: parsedDateOfBirth || new Date('1900-01-01T00:00:00.000Z'),
        gender: gender || 'OTHER',
        phone: phone?.trim() || 'Not provided',
        address: address?.trim() || 'Not provided',
        emergencyContact: {
          name: emergencyContact?.name?.trim() || 'Not provided',
          phone: emergencyContact?.phone?.trim() || 'Not provided',
          relation: emergencyContact?.relation?.trim() || 'Not provided',
        },
        bloodGroup: bloodGroup || 'UNKNOWN',
        allergies: allergies || [],
      });
      await patient.save({ session });
    });

    return res.status(201).json({
      _id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      token: generateToken(user._id, user.role),
    });
  } catch (error) {
    return next(error);
  } finally {
    if (session) {
      await session.endSession();
    }
  }
};

// @desc    Authenticate user & get token
// @route   POST /api/auth/login
const loginUser = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const validationError = validateCredentials(req.body);
    if (validationError) {
      return res.status(400).json({ message: validationError });
    }

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    if (!user.isActive) {
      return res.status(403).json({ message: 'Your account has been deactivated. Please contact Admin.' });
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    return res.json({
      _id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      token: generateToken(user._id, user.role),
    });
  } catch (error) {
    return next(error);
  }
};

// @desc    Create staff user (Admin only)
// @route   POST /api/auth/create-staff
const createStaffUser = async (req, res, next) => {
  try {
    const { name, email, password, role } = req.body;

    const validationError = validateCredentials(req.body, true);
    if (validationError) {
      return res.status(400).json({ message: validationError });
    }
    if (!['ADMIN', 'DOCTOR', 'RECEPTIONIST'].includes(role)) {
      return res.status(400).json({ message: 'Invalid role. Must be ADMIN, DOCTOR, or RECEPTIONIST.' });
    }

    const userExists = await User.findOne({ email });
    if (userExists) {
      return res.status(400).json({ message: 'Email address is already registered.' });
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    const user = await User.create({
      name,
      email,
      passwordHash,
      role,
    });

    return res.status(201).json({
      message: `${role} account created successfully!`,
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (error) {
    return next(error);
  }
};

const getAvailableDoctorUsers = async (req, res, next) => {
  try {
    const linkedDoctorUsers = await Doctor.distinct('user');
    const users = await User.find({
      role: 'DOCTOR',
      isActive: true,
      _id: { $nin: linkedDoctorUsers },
    })
      .select('name email role')
      .sort({ name: 1, email: 1 });
    return res.json({ users });
  } catch (error) {
    return next(error);
  }
};

module.exports = { registerPatient, loginUser, createStaffUser, getAvailableDoctorUsers };