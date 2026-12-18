const User = require('../models/user');
const Patient = require('../models/Patient');
const Doctor = require('../models/Doctor');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const generateMRN = require('../utils/generateMRN');
const {
  validateWithSchema,
  registerSchema,
  loginSchema,
  createStaffSchema,
} = require('../validators/schemas');

// Generate JWT Token
const generateToken = (id, role) => {
  return jwt.sign({ id, role }, process.env.JWT_SECRET, {
    expiresIn: '7d',
  });
};

// @desc    Register a new patient
// @route   POST /api/auth/register
const registerPatient = async (req, res, next) => {
  let session;
  try {
    const data = validateWithSchema(registerSchema, req.body);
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
    } = data;

    const normalizedEmail = email.toLowerCase();
    const userExists = await User.findOne({ email: normalizedEmail });
    if (userExists) {
      return res.status(400).json({ message: 'Email address is already registered.' });
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    let user;
    session = await mongoose.startSession();
    await session.withTransaction(async () => {
      [user] = await User.create(
        [{ name, email: normalizedEmail, passwordHash, role: 'PATIENT' }],
        { session }
      );
      const patient = new Patient({
        user: user._id,
        mrn: await generateMRN(session),
        name,
        dateOfBirth: dateOfBirth ? new Date(dateOfBirth) : new Date('1900-01-01T00:00:00.000Z'),
        gender: gender || 'OTHER',
        phone: phone || 'Not provided',
        address: address || 'Not provided',
        emergencyContact: {
          name: emergencyContact?.name || 'Not provided',
          phone: emergencyContact?.phone || 'Not provided',
          relation: emergencyContact?.relation || 'Not provided',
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
    const { email, password } = validateWithSchema(loginSchema, req.body);
    const user = await User.findOne({ email: email.toLowerCase() });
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
    const { name, email, password, role } = validateWithSchema(createStaffSchema, req.body);
    const normalizedEmail = email.toLowerCase();

    const userExists = await User.findOne({ email: normalizedEmail });
    if (userExists) {
      return res.status(400).json({ message: 'Email address is already registered.' });
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    const user = await User.create({
      name,
      email: normalizedEmail,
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
