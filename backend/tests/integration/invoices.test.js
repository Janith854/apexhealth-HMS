const request = require('supertest');
const bcrypt = require('bcryptjs');
const { app } = require('../../server');
const { connectTestDb, clearTestDb, disconnectTestDb } = require('../setup/testDb');
const User = require('../../models/user');
const Department = require('../../models/Department');
const Doctor = require('../../models/Doctor');
const Patient = require('../../models/Patient');

const nextWeekdayDateString = (targetDayOfWeek) => {
  const date = new Date();
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() + 1);
  while (date.getUTCDay() !== targetDayOfWeek) {
    date.setUTCDate(date.getUTCDate() + 1);
  }
  return date.toISOString().slice(0, 10);
};

describe('Integration tests: Medical Records, Invoices, Payments & Voiding', () => {
  let adminToken;
  let receptionistToken;
  let doctorToken;
  let appointmentId;

  beforeAll(async () => {
    await connectTestDb();
  });

  beforeEach(async () => {
    await clearTestDb();

    const hash = await bcrypt.hash('Password123', 10);
    await User.create([
      { name: 'Admin', email: 'admin@apexhealth.com', passwordHash: hash, role: 'ADMIN' },
      { name: 'Receptionist', email: 'rec@apexhealth.com', passwordHash: hash, role: 'RECEPTIONIST' },
    ]);
    const docUser = await User.create({
      name: 'Dr. Fernando',
      email: 'doc@apexhealth.com',
      passwordHash: hash,
      role: 'DOCTOR',
    });

    const dept = await Department.create({ name: 'Dermatology', code: 'DERM' });
    const doctor = await Doctor.create({
      user: docUser._id,
      department: dept._id,
      specialization: 'Dermatologist',
      consultationFee: 2000,
      slotDuration: 30,
      weeklyAvailability: [{ dayOfWeek: 2, startTime: '09:00', endTime: '12:00' }],
    });

    const patient = await Patient.create({
      mrn: 'MRN-2026-0001',
      name: 'Walk-in Patient',
      dateOfBirth: new Date('1995-05-10T00:00:00.000Z'),
      gender: 'FEMALE',
      phone: '0770001111',
      address: 'Colombo',
      emergencyContact: { name: 'Kasun', phone: '0770002222', relation: 'Spouse' },
    });

    adminToken = (
      await request(app).post('/api/auth/login').send({
        email: 'admin@apexhealth.com',
        password: 'Password123',
      })
    ).body.token;

    receptionistToken = (
      await request(app).post('/api/auth/login').send({
        email: 'rec@apexhealth.com',
        password: 'Password123',
      })
    ).body.token;

    doctorToken = (
      await request(app).post('/api/auth/login').send({
        email: 'doc@apexhealth.com',
        password: 'Password123',
      })
    ).body.token;

    const apptRes = await request(app)
      .post('/api/appointments')
      .set('Authorization', `Bearer ${receptionistToken}`)
      .send({
        department: dept._id.toString(),
        doctor: doctor._id.toString(),
        patient: patient._id.toString(),
        date: nextWeekdayDateString(2),
        startTime: '09:00',
        endTime: '09:30',
        reason: 'Skin rash',
        payNow: false,
      });
    expect(apptRes.status).toBe(201);
    appointmentId = apptRes.body.appointment._id;
  });

  afterAll(async () => {
    await disconnectTestDb();
  });

  test('completes walk-in consultation, adds items, records partial/full payments, and blocks invalid void', async () => {
    // Doctor creates medical record -> completes appointment & generates CONSOLIDATED invoice
    const recordRes = await request(app)
      .post('/api/medical-records')
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({
        appointmentId,
        complaint: 'Itchy rash',
        diagnosis: 'Contact dermatitis',
        prescription: [
          {
            medicineName: 'Hydrocortisone Cream',
            dosage: '1%',
            frequency: 'Twice daily',
            duration: '7 days',
          },
        ],
      });
    expect(recordRes.status).toBe(201);
    expect(recordRes.body.invoice).toBeTruthy();
    const invoiceId = recordRes.body.invoice._id;
    expect(recordRes.body.invoice.totalAmount).toBe(2000);
    expect(recordRes.body.invoice.status).toBe('UNPAID');

    // Receptionist adds lab charge
    const addItemsRes = await request(app)
      .patch(`/api/invoices/${invoiceId}/items`)
      .set('Authorization', `Bearer ${receptionistToken}`)
      .send({
        items: [{ description: 'Skin Biopsy', amount: 500 }],
      });
    expect(addItemsRes.status).toBe(200);
    expect(addItemsRes.body.invoice.totalAmount).toBe(2500);
    expect(addItemsRes.body.invoice.balanceDue).toBe(2500);

    // Overpayment is rejected
    const overpayRes = await request(app)
      .post(`/api/invoices/${invoiceId}/payments`)
      .set('Authorization', `Bearer ${receptionistToken}`)
      .send({ amount: 3000, method: 'CASH' });
    expect(overpayRes.status).toBe(400);

    // Partial payment
    const partialRes = await request(app)
      .post(`/api/invoices/${invoiceId}/payments`)
      .set('Authorization', `Bearer ${receptionistToken}`)
      .send({ amount: 1000, method: 'CARD', cardLast4: '1234' });
    expect(partialRes.status).toBe(200);
    expect(partialRes.body.invoice.status).toBe('PARTIALLY_PAID');
    expect(partialRes.body.invoice.balanceDue).toBe(1500);

    // Admin cannot void an invoice that has payments
    const badVoidRes = await request(app)
      .patch(`/api/invoices/${invoiceId}/void`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ voidReason: 'Mistake' });
    expect(badVoidRes.status).toBe(409);

    // Final payment marks invoice PAID
    const fullPayRes = await request(app)
      .post(`/api/invoices/${invoiceId}/payments`)
      .set('Authorization', `Bearer ${receptionistToken}`)
      .send({ amount: 1500, method: 'CASH' });
    expect(fullPayRes.status).toBe(200);
    expect(fullPayRes.body.invoice.status).toBe('PAID');
    expect(fullPayRes.body.invoice.balanceDue).toBe(0);
  });

  test('allows Admin to void an unpaid invoice and blocks subsequent payments', async () => {
    const recordRes = await request(app)
      .post('/api/medical-records')
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({
        appointmentId,
        complaint: 'Itchy rash',
        diagnosis: 'Mild irritation',
      });
    const invoiceId = recordRes.body.invoice._id;

    const voidRes = await request(app)
      .patch(`/api/invoices/${invoiceId}/void`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ voidReason: 'Fee waived by management' });
    expect(voidRes.status).toBe(200);
    expect(voidRes.body.invoice.status).toBe('VOID');

    const payVoidRes = await request(app)
      .post(`/api/invoices/${invoiceId}/payments`)
      .set('Authorization', `Bearer ${receptionistToken}`)
      .send({ amount: 500, method: 'CASH' });
    expect(payVoidRes.status).toBe(409);
  });
});
