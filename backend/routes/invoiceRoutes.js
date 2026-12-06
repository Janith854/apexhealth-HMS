const express = require('express');
const {
  getInvoices,
  getInvoiceById,
  addInvoiceItems,
  recordPayment,
  voidInvoice,
} = require('../controllers/invoiceController');
const { protect, authorizeRoles } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(protect);
router.get('/', authorizeRoles('ADMIN', 'RECEPTIONIST', 'PATIENT'), getInvoices);
router.get('/:id', authorizeRoles('ADMIN', 'RECEPTIONIST', 'PATIENT'), getInvoiceById);
router.patch('/:id/items', authorizeRoles('RECEPTIONIST'), addInvoiceItems);
router.post('/:id/payments', authorizeRoles('RECEPTIONIST'), recordPayment);
router.patch('/:id/void', authorizeRoles('ADMIN'), voidInvoice);

module.exports = router;
