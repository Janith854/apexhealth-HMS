const mongoose = require('mongoose');

const invoiceItemSchema = new mongoose.Schema(
  {
    description: {
      type: String,
      required: true,
      trim: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  { _id: true }
);

const paymentSchema = new mongoose.Schema(
  {
    amount: {
      type: Number,
      required: true,
      min: 0.01,
    },
    method: {
      type: String,
      enum: ['CASH', 'CARD', 'ONLINE'],
      required: true,
    },
    cardLast4: {
      type: String,
      match: /^\d{4}$/,
    },
    paidAt: {
      type: Date,
      default: Date.now,
    },
    recordedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  { _id: true }
);

const invoiceSchema = new mongoose.Schema(
  {
    appointment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Appointment',
      required: true,
    },
    patient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Patient',
      required: true,
    },
    items: {
      type: [invoiceItemSchema],
      default: [],
    },
    invoiceType: {
      type: String,
      enum: ['BOOKING_PREPAY', 'POST_CONSULTATION', 'CONSOLIDATED'],
      default: 'CONSOLIDATED',
      required: true,
    },
    transactionRef: {
      type: String,
      trim: true,
      unique: true,
      sparse: true,
    },
    totalAmount: {
      type: Number,
      required: true,
      min: 0,
    },
    amountPaid: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    balanceDue: {
      type: Number,
      required: true,
      min: 0,
    },
    status: {
      type: String,
      enum: ['UNPAID', 'PARTIALLY_PAID', 'PAID', 'VOID'],
      default: 'UNPAID',
      required: true,
    },
    voidReason: {
      type: String,
      trim: true,
      default: null,
    },
    payments: {
      type: [paymentSchema],
      default: [],
    },
  },
  { timestamps: true }
);

invoiceSchema.index({ patient: 1, createdAt: -1 });
invoiceSchema.index({ appointment: 1, invoiceType: 1 }, { unique: true });
invoiceSchema.index({ status: 1, createdAt: -1 });

module.exports = mongoose.model('Invoice', invoiceSchema);
