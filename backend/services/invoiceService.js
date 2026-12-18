const mongoose = require('mongoose');
const Invoice = require('../models/Invoice');
const Patient = require('../models/Patient');
const Appointment = require('../models/Appointment');
const httpError = require('../utils/httpError');
const { parsePagination } = require('../utils/dateTime');

const toCents = (amount) => Math.round((amount + Number.EPSILON) * 100);
const fromCents = (amount) => amount / 100;

const recalculateInvoice = (invoice) => {
  const totalCents = invoice.items.reduce((sum, item) => sum + toCents(item.amount), 0);
  const paidCents = invoice.payments.reduce((sum, payment) => sum + toCents(payment.amount), 0);
  if (paidCents > totalCents) {
    throw httpError(409, 'Invoice payments exceed the total amount.');
  }
  invoice.totalAmount = fromCents(totalCents);
  invoice.amountPaid = fromCents(paidCents);
  invoice.balanceDue = fromCents(totalCents - paidCents);
  invoice.status = paidCents === 0 ? 'UNPAID' : paidCents === totalCents ? 'PAID' : 'PARTIALLY_PAID';
};

const populateInvoice = (query) =>
  query
    .populate({ path: 'appointment', select: 'date startTime endTime status' })
    .populate({ path: 'patient', select: 'name mrn' })
    .populate({ path: 'payments.recordedBy', select: 'name' });

const listInvoices = async (query, currentUser) => {
  const { page, limit, skip } = parsePagination(query, 50);
  const filter = {};

  if (query.status) {
    if (!['UNPAID', 'PARTIALLY_PAID', 'PAID', 'VOID'].includes(query.status)) {
      throw httpError(400, 'Invalid invoice status.');
    }
    filter.status = query.status;
  }
  if (currentUser.role === 'PATIENT') {
    const patient = await Patient.findOne({ user: currentUser.id }).select('_id');
    if (!patient) {
      return { invoices: [], currentPage: page, totalPages: 0, totalInvoices: 0 };
    }
    filter.patient = patient._id;
  }

  const [totalInvoices, invoices] = await Promise.all([
    Invoice.countDocuments(filter),
    populateInvoice(Invoice.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit)),
  ]);

  return {
    invoices,
    currentPage: page,
    totalPages: Math.ceil(totalInvoices / limit),
    totalInvoices,
  };
};

const getInvoice = async (invoiceId, currentUser) => {
  if (!mongoose.isValidObjectId(invoiceId)) {
    throw httpError(400, 'Invalid invoice ID.');
  }
  const invoice = await populateInvoice(Invoice.findById(invoiceId));
  if (!invoice) {
    throw httpError(404, 'Invoice not found.');
  }
  if (
    currentUser.role === 'PATIENT' &&
    !(await Patient.exists({ _id: invoice.patient._id, user: currentUser.id }))
  ) {
    throw httpError(403, 'Access denied.');
  }
  return invoice;
};

const addItemsToInvoice = async (invoiceIdParam, items) => {
  if (!mongoose.isValidObjectId(invoiceIdParam)) {
    throw httpError(400, 'Invalid invoice ID.');
  }

  const session = await mongoose.startSession();
  let invoiceId;
  try {
    await session.withTransaction(async () => {
      const invoice = await Invoice.findById(invoiceIdParam).session(session);
      if (!invoice) {
        throw httpError(404, 'Invoice not found.');
      }
      if (invoice.invoiceType === 'BOOKING_PREPAY') {
        const appointment = await Appointment.findById(invoice.appointment).session(session);
        if (!appointment) {
          throw httpError(404, 'Linked appointment not found.');
        }
        if (appointment.status !== 'COMPLETED') {
          throw httpError(409, 'Post-checkup charges can only be added after the appointment is completed.');
        }
        let postConsultationInvoice = await Invoice.findOne({
          appointment: appointment._id,
          invoiceType: 'POST_CONSULTATION',
        }).session(session);
        if (postConsultationInvoice && !['UNPAID', 'PARTIALLY_PAID'].includes(postConsultationInvoice.status)) {
          throw httpError(409, 'Additional items cannot be added to a paid or void post-checkup invoice.');
        }
        if (!postConsultationInvoice) {
          const itemRows = items.map(({ description, amount }) => ({
            description: description.trim(),
            amount: fromCents(toCents(amount)),
          }));
          const totalAmount = fromCents(itemRows.reduce((sum, item) => sum + toCents(item.amount), 0));
          [postConsultationInvoice] = await Invoice.create(
            [
              {
                appointment: appointment._id,
                patient: invoice.patient,
                invoiceType: 'POST_CONSULTATION',
                items: itemRows,
                totalAmount,
                amountPaid: 0,
                balanceDue: totalAmount,
                status: 'UNPAID',
              },
            ],
            { session }
          );
        } else {
          postConsultationInvoice.items.push(
            ...items.map(({ description, amount }) => ({
              description: description.trim(),
              amount: fromCents(toCents(amount)),
            }))
          );
          recalculateInvoice(postConsultationInvoice);
          await postConsultationInvoice.save({ session });
        }
        invoiceId = postConsultationInvoice._id;
        return;
      }

      if (!['UNPAID', 'PARTIALLY_PAID'].includes(invoice.status)) {
        throw httpError(409, 'Items can only be added to unpaid or partially paid invoices.');
      }
      invoice.items.push(
        ...items.map(({ description, amount }) => ({
          description: description.trim(),
          amount: fromCents(toCents(amount)),
        }))
      );
      recalculateInvoice(invoice);
      await invoice.save({ session });
      invoiceId = invoice._id;
    });
  } finally {
    await session.endSession();
  }

  return populateInvoice(Invoice.findById(invoiceId));
};

const recordInvoicePayment = async (invoiceIdParam, { amount, method, cardLast4 }, currentUser) => {
  if (!mongoose.isValidObjectId(invoiceIdParam)) {
    throw httpError(400, 'Invalid invoice ID.');
  }

  const session = await mongoose.startSession();
  let invoiceId;
  try {
    await session.withTransaction(async () => {
      const invoice = await Invoice.findById(invoiceIdParam).session(session);
      if (!invoice) {
        throw httpError(404, 'Invoice not found.');
      }
      if (invoice.status === 'VOID') {
        throw httpError(409, 'Payments cannot be recorded on a void invoice.');
      }
      recalculateInvoice(invoice);
      const paymentCents = toCents(amount);
      const balanceCents = toCents(invoice.balanceDue);
      if (paymentCents > balanceCents) {
        throw httpError(400, 'Payment amount cannot exceed the remaining balance.');
      }
      invoice.payments.push({
        amount: fromCents(paymentCents),
        method,
        ...(method === 'CARD' && cardLast4 ? { cardLast4 } : {}),
        paidAt: new Date(),
        recordedBy: currentUser.id,
      });
      recalculateInvoice(invoice);
      await invoice.save({ session });

      if (invoice.invoiceType !== 'BOOKING_PREPAY' && invoice.status === 'PAID') {
        await Appointment.updateOne(
          { _id: invoice.appointment, paymentStatus: { $ne: 'PREPAID' } },
          { $set: { paymentStatus: 'PAID' } },
          { session }
        );
      }
      invoiceId = invoice._id;
    });
  } finally {
    await session.endSession();
  }

  return populateInvoice(Invoice.findById(invoiceId));
};

const voidInvoiceById = async (invoiceIdParam, voidReason) => {
  if (!mongoose.isValidObjectId(invoiceIdParam)) {
    throw httpError(400, 'Invalid invoice ID.');
  }

  const session = await mongoose.startSession();
  let invoiceId;
  try {
    await session.withTransaction(async () => {
      const invoice = await Invoice.findById(invoiceIdParam).session(session);
      if (!invoice) {
        throw httpError(404, 'Invoice not found.');
      }
      if (invoice.status === 'VOID') {
        throw httpError(409, 'Invoice is already void.');
      }
      recalculateInvoice(invoice);
      if (toCents(invoice.amountPaid) !== 0) {
        throw httpError(409, 'An invoice can only be voided when no payments have been recorded.');
      }
      invoice.status = 'VOID';
      invoice.voidReason = voidReason.trim();
      await invoice.save({ session });
      invoiceId = invoice._id;
    });
  } finally {
    await session.endSession();
  }

  return populateInvoice(Invoice.findById(invoiceId));
};

module.exports = {
  recalculateInvoice,
  listInvoices,
  getInvoice,
  addItemsToInvoice,
  recordInvoicePayment,
  voidInvoiceById,
};
