const mongoose = require('mongoose');

const weeklyAvailabilitySchema = new mongoose.Schema(
  {
    dayOfWeek: {
      type: Number,
      required: true,
      min: 0,
      max: 6,
    },
    startTime: {
      type: String,
      required: true,
      match: /^([01]\d|2[0-3]):[0-5]\d$/,
    },
    endTime: {
      type: String,
      required: true,
      match: /^([01]\d|2[0-3]):[0-5]\d$/,
    },
  },
  { _id: false }
);

weeklyAvailabilitySchema.pre('validate', function validateAvailability() {
  if (typeof this.startTime === 'string' && typeof this.endTime === 'string') {
    const [startHour, startMinute] = this.startTime.split(':').map(Number);
    const [endHour, endMinute] = this.endTime.split(':').map(Number);
    const start = startHour * 60 + startMinute;
    const end = endHour * 60 + endMinute;

    if (end <= start) {
      this.invalidate('endTime', 'Availability endTime must be later than startTime.');
    }
  }
});

const doctorSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    department: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Department',
      required: true,
    },
    specialization: {
      type: String,
      required: true,
      trim: true,
    },
    consultationFee: {
      type: Number,
      required: true,
      min: 0,
    },
    slotDuration: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: 'slotDuration must be a whole number of minutes.',
      },
    },
    bookingVersion: {
      type: Number,
      default: 0,
      select: false,
    },
    weeklyAvailability: {
      type: [weeklyAvailabilitySchema],
      default: [],
    },
  },
  { timestamps: true }
);

doctorSchema.pre('validate', function validateNonOverlappingAvailability() {
  if (!Array.isArray(this.weeklyAvailability) || this.weeklyAvailability.length < 2) {
    return;
  }

  const byDay = new Map();
  for (const window of this.weeklyAvailability) {
    if (
      typeof window?.dayOfWeek !== 'number' ||
      typeof window?.startTime !== 'string' ||
      typeof window?.endTime !== 'string'
    ) {
      continue;
    }
    const list = byDay.get(window.dayOfWeek) || [];
    list.push(window);
    byDay.set(window.dayOfWeek, list);
  }

  for (const windows of byDay.values()) {
    if (windows.length < 2) continue;
    const sorted = [...windows].sort((a, b) => a.startTime.localeCompare(b.startTime));
    for (let i = 1; i < sorted.length; i += 1) {
      if (sorted[i].startTime < sorted[i - 1].endTime) {
        this.invalidate(
          'weeklyAvailability',
          'Weekly availability windows on the same day cannot overlap.'
        );
        return;
      }
    }
  }
});

doctorSchema.index({ department: 1, specialization: 1 });

module.exports = mongoose.model('Doctor', doctorSchema);
