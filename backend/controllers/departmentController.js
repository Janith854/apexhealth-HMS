const mongoose = require('mongoose');
const Department = require('../models/Department');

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
    const { name, code } = req.body;
    if (typeof name !== 'string' || !name.trim() || typeof code !== 'string' || !code.trim()) {
      return res.status(400).json({ message: 'name and code are required.' });
    }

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

    const updates = {};
    for (const field of ['name', 'code', 'isActive']) {
      if (Object.prototype.hasOwnProperty.call(req.body, field)) {
        updates[field] = req.body[field];
      }
    }
    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ message: 'Provide name, code, or isActive to update.' });
    }
    if ('name' in updates && (typeof updates.name !== 'string' || !updates.name.trim())) {
      return res.status(400).json({ message: 'name must be a non-empty string.' });
    }
    if ('code' in updates && (typeof updates.code !== 'string' || !updates.code.trim())) {
      return res.status(400).json({ message: 'code must be a non-empty string.' });
    }
    if ('isActive' in updates && typeof updates.isActive !== 'boolean') {
      return res.status(400).json({ message: 'isActive must be a boolean.' });
    }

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
