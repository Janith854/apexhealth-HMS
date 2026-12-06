const mongoose = require('mongoose');
const Invoice = require('../models/Invoice');
const Patient = require('../models/Patient');
const Appointment = require('../models/Appointment');

const paymentMethods = ['CASH', 'CARD', 'ONLINE'];
const httpError = (status, message) => Object.assign(new Error(message), { status });
const toCents = (amount) => Math.round((amount + Number.EPSILON) * 100);
const fromCents = (amount) => amount / 100;
const hasAtMostTwoDecimals = (amount) => Math.abs(amount * 100 - Math.round(amount * 100)) < 1e-8;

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

const getInvoices = async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.status) {
      if (!['UNPAID', 'PARTIALLY_PAID', 'PAID', 'VOID'].includes(req.query.status)) {
        return res.status(400).json({ message: 'Invalid invoice status.' });
      }
      filter.status = req.query.status;
    }
    if (req.user.role === 'PATIENT') {
      const patient = await Patient.findOne({ user: req.user.id }).select('_id');
      if (!patient) {
        return res.json({ invoices: [] });
      }
      filter.patient = patient._id;
    }
    const invoices = await populateInvoice(Invoice.find(filter).sort({ createdAt: -1 }));
    return res.json({ invoices });
  } catch (error) {
    return next(error);
  }
};

const getInvoiceById = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid invoice ID.' });
    }
    const invoice = await populateInvoice(Invoice.findById(req.params.id));
    if (!invoice) {
      return res.status(404).json({ message: 'Invoice not found.' });
    }
    if (
      req.user.role === 'PATIENT' &&
      !(await Patient.exists({ _id: invoice.patient._id, user: req.user.id }))
    ) {
      return res.status(403).json({ message: 'Access denied.' });
    }
    return res.json({ invoice });
  } catch (error) {
    return next(error);
  }
};

const addInvoiceItems = async (req, res, next) => {
  let session;
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid invoice ID.' });
    }
    const { items } = req.body;
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: 'items must be a non-empty array.' });
    }
    for (const item of items) {
      if (
        !item ||
        typeof item.description !== 'string' ||
        !item.description.trim() ||
        typeof item.amount !== 'number' ||
        !Number.isFinite(item.amount) ||
        item.amount <= 0 ||
        !hasAtMostTwoDecimals(item.amount)
      ) {
        return res.status(400).json({ message: 'Each item needs a description and a positive amount with at most two decimals.' });
      }
    }

    session = await mongoose.startSession();
    let invoiceId;
    await session.withTransaction(async () => {
      const invoice = await Invoice.findById(req.params.id).session(session);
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
          postConsultationInvoice.items.push(...items.map(({ description, amount }) => ({
            description: description.trim(),
            amount: fromCents(toCents(amount)),
          })));
          recalculateInvoice(postConsultationInvoice);
          await postConsultationInvoice.save({ session });
        }
        invoiceId = postConsultationInvoice._id;
        return;
      }
      if (!['UNPAID', 'PARTIALLY_PAID'].includes(invoice.status)) {
        throw httpError(409, 'Items can only be added to unpaid or partially paid invoices.');
      }
      invoice.items.push(...items.map(({ description, amount }) => ({
        description: description.trim(),
        amount: fromCents(toCents(amount)),
      })));
      recalculateInvoice(invoice);
      await invoice.save({ session });
      invoiceId = invoice._id;
    });
    const invoice = await populateInvoice(Invoice.findById(invoiceId));
    return res.json({ invoice });
  } catch (error) {
    return next(error);
  } finally {
    if (session) {
      await session.endSession();
    }
  }
};

const recordPayment = async (req, res, next) => {
  let session;
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid invoice ID.' });
    }
    const { amount, method } = req.body;
    if (
      typeof amount !== 'number' ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      !hasAtMostTwoDecimals(amount)
    ) {
      return res.status(400).json({ message: 'amount must be positive and have at most two decimals.' });
    }
    if (!paymentMethods.includes(method)) {
      return res.status(400).json({ message: 'method must be CASH, CARD, or ONLINE.' });
    }

    session = await mongoose.startSession();
    let invoiceId;
    await session.withTransaction(async () => {
      const invoice = await Invoice.findById(req.params.id).session(session);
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
        paidAt: new Date(),
        recordedBy: req.user.id,
      });
      recalculateInvoice(invoice);
      await invoice.save({ session });
      if (
        invoice.invoiceType !== 'BOOKING_PREPAY' &&
        invoice.status === 'PAID'
      ) {
        await Appointment.updateOne(
          { _id: invoice.appointment, paymentStatus: { $ne: 'PREPAID' } },
          { $set: { paymentStatus: 'PAID' } },
          { session }
        );
      }
      invoiceId = invoice._id;
    });
    const invoice = await populateInvoice(Invoice.findById(invoiceId));
    return res.json({ invoice });
  } catch (error) {
    return next(error);
  } finally {
    if (session) {
      await session.endSession();
    }
  }
};

const voidInvoice = async (req, res, next) => {
  let session;
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid invoice ID.' });
    }
    if (typeof req.body.voidReason !== 'string' || !req.body.voidReason.trim()) {
      return res.status(400).json({ message: 'voidReason is required.' });
    }
    session = await mongoose.startSession();
    let invoiceId;
    await session.withTransaction(async () => {
      const invoice = await Invoice.findById(req.params.id).session(session);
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
      invoice.voidReason = req.body.voidReason.trim();
      await invoice.save({ session });
      invoiceId = invoice._id;
    });
    const invoice = await populateInvoice(Invoice.findById(invoiceId));
    return res.json({ invoice });
  } catch (error) {
    return next(error);
  } finally {
    if (session) {
      await session.endSession();
    }
  }
};

module.exports = {
  getInvoices,
  getInvoiceById,
  addInvoiceItems,
  recordPayment,
  voidInvoice,
};
