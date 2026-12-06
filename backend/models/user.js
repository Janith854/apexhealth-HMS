const mongoose = require("mongoose");

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
  },
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
  },
  passwordHash: {
    type: String,
    required: true
  },
    role: {
      type: String,
      enum: ['ADMIN', 'DOCTOR', 'RECEPTIONIST', 'PATIENT'], // මේ Roles 4 විතරයි පුළුවන්
      default: 'PATIENT',
    },
    isActive: {
      type: Boolean,
      default: true,
  },
  },
  { timestamps: true
  }
);

module.exports = mongoose.model("User", userSchema);