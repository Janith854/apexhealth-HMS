const request = require('supertest');
const bcrypt = require('bcryptjs');
const { app } = require('../../server');
const { connectTestDb, clearTestDb, disconnectTestDb } = require('../setup/testDb');
const User = require('../../models/user');

describe('Integration tests: Auth, RBAC, Validation & Error Handling', () => {
  beforeAll(async () => {
    await connectTestDb();
  });

  afterEach(async () => {
    await clearTestDb();
  });

  afterAll(async () => {
    await disconnectTestDb();
  });

  test('registers a new patient and prevents duplicate email registration', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Nimal Perera',
      email: 'nimal@example.com',
      password: 'Password123',
      gender: 'MALE',
      phone: '0771234567',
    });

    expect(res.status).toBe(201);
    expect(res.body.role).toBe('PATIENT');
    expect(res.body.token).toBeTruthy();

    const duplicate = await request(app).post('/api/auth/register').send({
      name: 'Nimal Duplicate',
      email: 'nimal@example.com',
      password: 'Password123',
    });
    expect(duplicate.status).toBe(400);
    expect(duplicate.body.message).toMatch(/already registered/i);
  });

  test('rejects invalid registration payload via Zod validation', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Short Pass',
      email: 'bad-email',
      password: '123',
    });

    expect(res.status).toBe(400);
    expect(res.body.message).toBeTruthy();
  });

  test('enforces RBAC on staff creation and blocks deactivated users', async () => {
    const adminHash = await bcrypt.hash('AdminPass123', 10);
    await User.create({
      name: 'System Admin',
      email: 'admin@apexhealth.com',
      passwordHash: adminHash,
      role: 'ADMIN',
    });

    const patientRes = await request(app).post('/api/auth/register').send({
      name: 'Patient User',
      email: 'patient@example.com',
      password: 'Password123',
    });
    const patientToken = patientRes.body.token;

    const forbidden = await request(app)
      .post('/api/auth/create-staff')
      .set('Authorization', `Bearer ${patientToken}`)
      .send({
        name: 'New Doctor',
        email: 'doc@apexhealth.com',
        password: 'Password123',
        role: 'DOCTOR',
      });
    expect(forbidden.status).toBe(403);

    const adminLogin = await request(app).post('/api/auth/login').send({
      email: 'admin@apexhealth.com',
      password: 'AdminPass123',
    });
    expect(adminLogin.status).toBe(200);

    const staffRes = await request(app)
      .post('/api/auth/create-staff')
      .set('Authorization', `Bearer ${adminLogin.body.token}`)
      .send({
        name: 'Dr. Silva',
        email: 'silva@apexhealth.com',
        password: 'Password123',
        role: 'DOCTOR',
      });
    expect(staffRes.status).toBe(201);
    expect(staffRes.body.user.role).toBe('DOCTOR');

    // Deactivate patient and ensure existing token is rejected
    await User.updateOne({ email: 'patient@example.com' }, { $set: { isActive: false } });
    const blocked = await request(app)
      .get('/api/appointments')
      .set('Authorization', `Bearer ${patientToken}`);
    expect(blocked.status).toBe(403);
  });

  test('blocks NoSQL operators, unsupported query params, and unauthenticated requests', async () => {
    const noToken = await request(app).get('/api/appointments');
    expect(noToken.status).toBe(401);

    const nosqlBody = await request(app)
      .post('/api/auth/login')
      .send({ email: { $ne: '' }, password: 'Password123' });
    expect(nosqlBody.status).toBe(400);

    const badQuery = await request(app).get('/api/doctors?unknownParam=1');
    expect(badQuery.status).toBe(400);
    expect(badQuery.body.message).toMatch(/Unsupported query parameter/i);
  });
});
