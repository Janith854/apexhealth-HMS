const request = require('supertest');
const bcrypt = require('bcryptjs');
const { app } = require('../../server');
const { connectTestDb, clearTestDb, disconnectTestDb } = require('../setup/testDb');
const User = require('../../models/user');
const Department = require('../../models/Department');
const Doctor = require('../../models/Doctor');

const nextWeekdayDateString = (targetDayOfWeek) => {
  const date = new Date();
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() + 1);
  while (date.getUTCDay() !== targetDayOfWeek) {
    date.setUTCDate(date.getUTCDate() + 1);
  }
  return date.toISOString().slice(0, 10);
};

describe('Integration tests: Appointment Booking & Double-Booking Prevention', () => {
  let patientToken;
  let otherPatientToken;
  let department;
  let doctor;
  let bookingDate;

  beforeAll(async () => {
    await connectTestDb();
  });

  beforeEach(async () => {
    await clearTestDb();

    const docUser = await User.create({
      name: 'Dr. Kavindi',
      email: 'kavindi@apexhealth.com',
      passwordHash: await bcrypt.hash('DoctorPass123', 10),
      role: 'DOCTOR',
    });

    department = await Department.create({ name: 'Cardiology', code: 'CARD' });
    doctor = await Doctor.create({
      user: docUser._id,
      department: department._id,
      specialization: 'Cardiologist',
      consultationFee: 3000,
      slotDuration: 30,
      weeklyAvailability: [{ dayOfWeek: 1, startTime: '09:00', endTime: '12:00' }],
    });
    bookingDate = nextWeekdayDateString(1);

    const p1 = await request(app).post('/api/auth/register').send({
      name: 'Patient One',
      email: 'p1@example.com',
      password: 'Password123',
    });
    patientToken = p1.body.token;

    const p2 = await request(app).post('/api/auth/register').send({
      name: 'Patient Two',
      email: 'p2@example.com',
      password: 'Password123',
    });
    otherPatientToken = p2.body.token;
  });

  afterAll(async () => {
    await disconnectTestDb();
  });

  test('rejects past-date appointment bookings', async () => {
    const res = await request(app)
      .post('/api/appointments')
      .set('Authorization', `Bearer ${patientToken}`)
      .send({
        department: department._id.toString(),
        doctor: doctor._id.toString(),
        date: '2020-01-06',
        startTime: '09:00',
        endTime: '09:30',
        reason: 'Routine checkup',
        payNow: true,
        paymentMethod: 'ONLINE',
      });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/past dates/i);
  });

  test('books an available slot and prevents concurrent double-booking', async () => {
    const payload = {
      department: department._id.toString(),
      doctor: doctor._id.toString(),
      date: bookingDate,
      startTime: '09:00',
      endTime: '09:30',
      reason: 'Chest checkup',
      payNow: true,
      paymentMethod: 'CARD',
      cardLast4: '4242',
    };

    const [res1, res2] = await Promise.all([
      request(app)
        .post('/api/appointments')
        .set('Authorization', `Bearer ${patientToken}`)
        .send(payload),
      request(app)
        .post('/api/appointments')
        .set('Authorization', `Bearer ${otherPatientToken}`)
        .send(payload),
    ]);

    const statuses = [res1.status, res2.status].sort();
    expect(statuses).toEqual([201, 409]);

    const listRes = await request(app)
      .get('/api/appointments?page=1&limit=10')
      .set('Authorization', `Bearer ${patientToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.currentPage).toBe(1);
    expect(typeof listRes.body.totalAppointments).toBe('number');
  });

  test('supports rescheduling, cancellation, and blocks unauthorized access', async () => {
    const bookRes = await request(app)
      .post('/api/appointments')
      .set('Authorization', `Bearer ${patientToken}`)
      .send({
        department: department._id.toString(),
        doctor: doctor._id.toString(),
        date: bookingDate,
        startTime: '09:30',
        endTime: '10:00',
        reason: 'Follow-up',
        payNow: true,
        paymentMethod: 'ONLINE',
      });
    expect(bookRes.status).toBe(201);
    const appointmentId = bookRes.body.appointment._id;

    // Another patient cannot access or cancel this appointment
    const forbidden = await request(app)
      .get(`/api/appointments/${appointmentId}`)
      .set('Authorization', `Bearer ${otherPatientToken}`);
    expect(forbidden.status).toBe(403);

    const reschedule = await request(app)
      .put(`/api/appointments/${appointmentId}/reschedule`)
      .set('Authorization', `Bearer ${patientToken}`)
      .send({
        date: bookingDate,
        startTime: '10:00',
        endTime: '10:30',
      });
    expect(reschedule.status).toBe(200);
    expect(reschedule.body.appointment.startTime).toBe('10:00');

    const cancel = await request(app)
      .patch(`/api/appointments/${appointmentId}/cancel`)
      .set('Authorization', `Bearer ${patientToken}`)
      .send({ cancelReason: 'Schedule conflict' });
    expect(cancel.status).toBe(200);
    expect(cancel.body.appointment.status).toBe('CANCELLED');
  });
});
