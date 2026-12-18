const mongoose = require('mongoose');
const { connectTestDb, clearTestDb, disconnectTestDb } = require('../setup/testDb');
const {
  parseDate,
  parseTime,
  minutesToTime,
  hasAtMostTwoDecimals,
  parsePagination,
} = require('../../utils/dateTime');
const { recalculateInvoice } = require('../../services/invoiceService');
const generateMRN = require('../../utils/generateMRN');
const Doctor = require('../../models/Doctor');

describe('Unit tests: utils, schemas, and MRN generation', () => {
  beforeAll(async () => {
    await connectTestDb();
  });

  afterEach(async () => {
    await clearTestDb();
  });

  afterAll(async () => {
    await disconnectTestDb();
  });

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

  describe('generateMRN atomic counter', () => {
    test('generates unique sequential MRNs under concurrent calls', async () => {
      const mrns = await Promise.all([
        generateMRN(),
        generateMRN(),
        generateMRN(),
        generateMRN(),
        generateMRN(),
      ]);

      const unique = new Set(mrns);
      expect(unique.size).toBe(5);
      const year = new Date().getFullYear();
      for (const mrn of mrns) {
        expect(mrn).toMatch(new RegExp(`^MRN-${year}-\\d{4}$`));
      }
    });
  });
});
