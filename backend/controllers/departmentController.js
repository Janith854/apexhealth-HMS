const mongoose = require('mongoose');
const Department = require('../models/Department');
const {
  validateWithSchema,
  createDepartmentSchema,
  updateDepartmentSchema,
} = require('../validators/schemas');

const invalidId = (id) => !mongoose.isValidObjectId(id);

const getDepartments = async (req, res, next) => {
  try {
    const departments = await Department.find({ isActive: true }).sort({ name: 1 });
    return res.json({ departments });
  } catch (error) {
    return next(error);
  }
};

const createDepartment = async (req, res, next) => {
  try {
    const { name, code } = validateWithSchema(createDepartmentSchema, req.body);
    const department = await Department.create({ name, code });
    return res.status(201).json({ department });
  } catch (error) {
    return next(error);
  }
};

const updateDepartment = async (req, res, next) => {
  try {
    if (invalidId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid department ID.' });
    }

    const updates = validateWithSchema(updateDepartmentSchema, req.body);

    const department = await Department.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true,
    });
    if (!department) {
      return res.status(404).json({ message: 'Department not found.' });
    }
    return res.json({ department });
  } catch (error) {
    return next(error);
  }
};

const deactivateDepartment = async (req, res, next) => {
  try {
    if (invalidId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid department ID.' });
    }
    const department = await Department.findByIdAndUpdate(
      req.params.id,
      { isActive: false },
      { new: true, runValidators: true }
    );
    if (!department) {
      return res.status(404).json({ message: 'Department not found.' });
    }
    return res.json({ message: 'Department deactivated successfully.', department });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  getDepartments,
  createDepartment,
  updateDepartment,
  deactivateDepartment,
};
