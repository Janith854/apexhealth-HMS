const mongoose = require('mongoose');

const appointmentSchema = new mongoose.Schema(
  {
    patient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Patient',
      required: true,
    },
    doctor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Doctor',
      required: true,
    },
    date: {
      type: Date,
      required: true,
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
    reason: {
      type: String,
      required: true,
      trim: true,
    },
    bookingType: {
      type: String,
      enum: ['ONLINE', 'WALK_IN'],
      default: 'ONLINE',
      required: true,
    },
    paymentStatus: {
      type: String,
      enum: ['PREPAID', 'PENDING_PAYMENT', 'PAID'],
      default: 'PENDING_PAYMENT',
      required: true,
    },
    bookingFee: {
      type: Number,
      min: 0,
      default: 250,
      required: true,
    },
    consultationFee: {
      type: Number,
      min: 0,
    },
    transactionRef: {
      type: String,
      trim: true,
      unique: true,
      sparse: true,
    },
    status: {
      type: String,
      enum: ['SCHEDULED', 'COMPLETED', 'CANCELLED'],
      default: 'SCHEDULED',
      required: true,
    },
    cancelReason: {
      type: String,
      trim: true,
      default: null,
    },
  },
  { timestamps: true }
);

appointmentSchema.pre('validate', function validateTimeRange() {
  if (this.startTime && this.endTime) {
    const [startHour, startMinute] = this.startTime.split(':').map(Number);
    const [endHour, endMinute] = this.endTime.split(':').map(Number);
    if (endHour * 60 + endMinute <= startHour * 60 + startMinute) {
      this.invalidate('endTime', 'endTime must be later than startTime.');
    }
  }
});

appointmentSchema.index({ doctor: 1, date: 1, status: 1, startTime: 1, endTime: 1 });
appointmentSchema.index({ patient: 1, date: -1 });
appointmentSchema.index({ status: 1, date: 1 });

module.exports = mongoose.model('Appointment', appointmentSchema);
