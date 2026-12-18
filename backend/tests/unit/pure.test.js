const mongoose = require('mongoose');
const {
  parseDate,
  parseTime,
  minutesToTime,
  hasAtMostTwoDecimals,
  parsePagination,
} = require('../../utils/dateTime');
const { recalculateInvoice } = require('../../services/invoiceService');
const {
  validateWithSchema,
  registerSchema,
  createAppointmentSchema,
  recordPaymentSchema,
} = require('../../validators/schemas');
const Doctor = require('../../models/Doctor');

describe('Pure unit tests: dateTime, Zod schemas, invoice math, Doctor availability', () => {
  describe('dateTime utilities', () => {
    test('parseDate validates strict YYYY-MM-DD calendar dates', () => {
      expect(parseDate('2026-12-20')).toEqual(new Date('2026-12-20T00:00:00.000Z'));
      expect(parseDate('2026-02-30')).toBeNull();
      expect(parseDate('20-12-2026')).toBeNull();
      expect(parseDate(null)).toBeNull();
    });

    test('parseTime and minutesToTime convert HH:mm accurately', () => {
      expect(parseTime('09:30')).toBe(570);
      expect(parseTime('24:00')).toBeNull();
      expect(minutesToTime(570)).toBe('09:30');
    });

    test('hasAtMostTwoDecimals checks currency precision', () => {
      expect(hasAtMostTwoDecimals(100)).toBe(true);
      expect(hasAtMostTwoDecimals(19.99)).toBe(true);
      expect(hasAtMostTwoDecimals(19.999)).toBe(false);
    });

    test('parsePagination validates positive integers and bounds', () => {
      expect(parsePagination({ page: '2', limit: '15' })).toEqual({
        page: 2,
        limit: 15,
        skip: 15,
      });
      expect(() => parsePagination({ page: '0', limit: '10' })).toThrow();
      expect(() => parsePagination({ page: '1', limit: '101' })).toThrow();
    });
  });

  describe('Zod request validators', () => {
    test('validates registerSchema and rejects invalid email or short password', () => {
      const valid = validateWithSchema(registerSchema, {
        name: 'Kasun Silva',
        email: 'kasun@example.com',
        password: 'Password123',
      });
      expect(valid.email).toBe('kasun@example.com');

      expect(() =>
        validateWithSchema(registerSchema, {
          name: 'Kasun',
          email: 'not-an-email',
          password: '123',
        })
      ).toThrow();
    });

    test('validates createAppointmentSchema and recordPaymentSchema', () => {
      const id = new mongoose.Types.ObjectId().toString();
      const appt = validateWithSchema(createAppointmentSchema, {
        department: id,
        doctor: id,
        date: '2026-12-25',
        startTime: '09:00',
        endTime: '09:30',
        reason: 'Checkup',
      });
      expect(appt.reason).toBe('Checkup');

      expect(() =>
        validateWithSchema(recordPaymentSchema, {
          amount: 10.123,
          method: 'CASH',
        })
      ).toThrow();
    });
  });

  describe('recalculateInvoice', () => {
    test('computes totals and status using integer cents', () => {
      const invoice = {
        items: [{ amount: 10.1 }, { amount: 20.2 }],
        payments: [{ amount: 10.1 }],
      };
      recalculateInvoice(invoice);
      expect(invoice.totalAmount).toBe(30.3);
      expect(invoice.amountPaid).toBe(10.1);
      expect(invoice.balanceDue).toBe(20.2);
      expect(invoice.status).toBe('PARTIALLY_PAID');
    });

    test('throws 409 when payments exceed total', () => {
      const invoice = {
        items: [{ amount: 50 }],
        payments: [{ amount: 60 }],
      };
      expect(() => recalculateInvoice(invoice)).toThrow('Invoice payments exceed the total amount.');
    });
  });

  describe('Doctor schema availability validation', () => {
    test('rejects overlapping weekly availability windows on the same day', async () => {
      const doctor = new Doctor({
        user: new mongoose.Types.ObjectId(),
        department: new mongoose.Types.ObjectId(),
        specialization: 'Cardiology',
        consultationFee: 2500,
        slotDuration: 30,
        weeklyAvailability: [
          { dayOfWeek: 1, startTime: '09:00', endTime: '12:00' },
          { dayOfWeek: 1, startTime: '11:30', endTime: '14:00' },
        ],
      });

      await expect(doctor.validate()).rejects.toThrow(
        'Weekly availability windows on the same day cannot overlap.'
      );
    });

    test('allows adjacent non-overlapping weekly availability windows on the same day', async () => {
      const doctor = new Doctor({
        user: new mongoose.Types.ObjectId(),
        department: new mongoose.Types.ObjectId(),
        specialization: 'Cardiology',
        consultationFee: 2500,
        slotDuration: 30,
        weeklyAvailability: [
          { dayOfWeek: 1, startTime: '09:00', endTime: '12:00' },
          { dayOfWeek: 1, startTime: '12:00', endTime: '15:00' },
        ],
      });

      await expect(doctor.validate()).resolves.toBeUndefined();
    });
  });
});
