const invoiceService = require('../services/invoiceService');
const {
  validateWithSchema,
  addInvoiceItemsSchema,
  recordPaymentSchema,
  voidInvoiceSchema,
} = require('../validators/schemas');

const getInvoices = async (req, res, next) => {
  try {
    const result = await invoiceService.listInvoices(req.query, req.user);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
};

const getInvoiceById = async (req, res, next) => {
  try {
    const invoice = await invoiceService.getInvoice(req.params.id, req.user);
    return res.json({ invoice });
  } catch (error) {
    return next(error);
  }
};

const addInvoiceItems = async (req, res, next) => {
  try {
    const { items } = validateWithSchema(addInvoiceItemsSchema, req.body);
    const invoice = await invoiceService.addItemsToInvoice(req.params.id, items);
    return res.json({ invoice });
  } catch (error) {
    return next(error);
  }
};

const recordPayment = async (req, res, next) => {
  try {
    const payload = validateWithSchema(recordPaymentSchema, req.body);
    const invoice = await invoiceService.recordInvoicePayment(req.params.id, payload, req.user);
    return res.json({ invoice });
  } catch (error) {
    return next(error);
  }
};

const voidInvoice = async (req, res, next) => {
  try {
    const { voidReason } = validateWithSchema(voidInvoiceSchema, req.body);
    const invoice = await invoiceService.voidInvoiceById(req.params.id, voidReason);
    return res.json({ invoice });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  getInvoices,
  getInvoiceById,
  addInvoiceItems,
  recordPayment,
  voidInvoice,
};
