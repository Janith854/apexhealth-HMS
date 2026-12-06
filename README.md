# ApexHealth Hospital Management API

REST API for ApexHealth, built with Node.js, Express, and MongoDB/Mongoose. It covers patient authentication and records, departments, doctors, appointments, medical records, invoices, and role-based dashboard statistics.

## Requirements

- Node.js 20 or newer
- MongoDB Atlas, or a local MongoDB replica set (transactions are used for appointment booking, medical-record completion, and invoice updates)

## Setup

1. Open a terminal in `backend`.
2. Install dependencies:

   ```powershell
   npm install
   ```

3. Copy `.env.example` to `.env` and set your values:

   ```dotenv
   PORT=5000
   MONGO_URI=mongodb://127.0.0.1:27017/apexhealth
   JWT_SECRET=replace-with-a-long-random-secret
   ```

   For MongoDB Atlas, use its replica-set connection string for `MONGO_URI`. Do not commit `.env`.

4. When upgrading an existing database, run the one-time invoice migration before starting the API:

   ```powershell
   node .\migrateInvoiceTypes.js
   ```

   This preserves existing invoices as `CONSOLIDATED` and replaces the old one-invoice-per-appointment index with one invoice per appointment and invoice type.

5. Start the server:

   ```powershell
   npm run dev
   ```

   Production start: `npm start`. The API listens on `http://localhost:5000` by default.

The first administrator must be provisioned directly in MongoDB (with a bcrypt `passwordHash`) or through a controlled seed process. Public registration only creates `PATIENT` users. Create staff with `POST /api/auth/create-staff` after an administrator can log in.

To seed the sample departments, doctor and receptionist accounts, and patient profiles, run the script from the repository root with a seed password supplied through the environment:

```powershell
$env:SEED_PASSWORD = '<seed-account-password>'
node .\backend\seed.js
Remove-Item Env:\SEED_PASSWORD
```

The script loads `MONGO_URI` from `backend/.env`, is safe to rerun, and does not store the seed password in source. Use it only with a development database and replace seeded credentials before deployment.

## Conventions

- JSON request and response bodies; dates use `YYYY-MM-DD` and appointment times use 24-hour `HH:mm`.
- `dayOfWeek` in doctor availability uses JavaScript numbering: Sunday `0` through Saturday `6`. Scheduling dates and weekly availability use UTC.
- Private endpoints require `Authorization: Bearer <JWT>`.
- Invalid input returns `400`, unauthenticated requests `401`, role/ownership failures `403`, missing records `404`, and duplicate/conflicting operations `409`.
- Appointment double-booking checks include overlapping intervals for the same doctor and date. Cancelled appointments no longer reserve a slot.
- Appointment creation, medical-record completion, and invoice changes use MongoDB transactions.

## API Endpoints

`{id}` is a MongoDB ObjectId. Endpoints not marked public require a JWT.

### Authentication

| Method | Path | Access |
|---|---|---|
| POST | `/api/auth/register` | Public, patient registration |
| POST | `/api/auth/login` | Public |
| POST | `/api/auth/create-staff` | ADMIN |
| GET | `/api/auth/available-doctors` | ADMIN, active doctor accounts without profiles |

```json
// POST /api/auth/register
{ "name": "Avery Patel", "email": "avery@example.com", "password": "change-this-password" }
```

Patient registration also creates a linked patient profile and MRN. Optional profile fields include `dateOfBirth`, `gender`, `phone`, `address`, `emergencyContact`, `bloodGroup`, and `allergies`; omitted fields receive placeholders that can be updated from patient management.

```json
// POST /api/auth/create-staff
{ "name": "Morgan Chen", "email": "morgan@example.com", "password": "change-this-password", "role": "DOCTOR" }
```

`role` is used only for staff creation and must be `ADMIN`, `DOCTOR`, or `RECEPTIONIST`. Registration ignores any client-supplied role and creates a `PATIENT`.

The admin-only available-doctors list returns active doctor accounts that do not yet have a doctor profile.

```json
// POST /api/auth/login
{ "email": "avery@example.com", "password": "change-this-password" }
```

### Patients

| Method | Path | Access |
|---|---|---|
| POST | `/api/patients` | RECEPTIONIST, ADMIN |
| GET | `/api/patients?search=&page=1&limit=10` | RECEPTIONIST, ADMIN, DOCTOR |
| GET | `/api/patients/{id}` | Authenticated; patients may access their own profile |
| PUT | `/api/patients/{id}` | RECEPTIONIST, ADMIN, own PATIENT |
| PATCH | `/api/patients/{id}/deactivate` | RECEPTIONIST, ADMIN |

```json
// POST /api/patients
{
  "user": "665000000000000000000001",
  "name": "Jordan Lee",
  "dateOfBirth": "1990-04-15",
  "gender": "OTHER",
  "phone": "+1-555-0100",
  "address": "10 Main Street",
  "emergencyContact": { "name": "Alex Lee", "phone": "+1-555-0101", "relation": "Sibling" },
  "bloodGroup": "O+",
  "allergies": ["Penicillin"]
}
```

`user` is optional for walk-in patients. The server generates `mrn`. Patient updates accept only profile fields shown above (except `user`).

```json
// PUT /api/patients/{id}
{ "phone": "+1-555-0102", "address": "12 Main Street" }
```

### Departments

| Method | Path | Access |
|---|---|---|
| GET | `/api/departments` | Public; active departments |
| POST | `/api/departments` | ADMIN |
| PUT | `/api/departments/{id}` | ADMIN |
| PATCH | `/api/departments/{id}/deactivate` | ADMIN |

```json
// POST /api/departments
{ "name": "Cardiology", "code": "CARD" }
```

`PUT` accepts `name`, `code`, and/or `isActive`.

```json
// PUT /api/departments/{id}
{ "name": "Cardiology and Vascular", "isActive": true }
```

### Doctors

| Method | Path | Access |
|---|---|---|
| GET | `/api/doctors?department={departmentId}&specialization=cardiology` | Public |
| GET | `/api/doctors/{id}` | Public |
| GET | `/api/doctors/{id}/available-slots?date=2026-12-10` | Public |
| POST | `/api/doctors` | ADMIN |
| PUT | `/api/doctors/{id}` | ADMIN |

```json
// POST /api/doctors
{
  "user": "665000000000000000000002",
  "department": "665000000000000000000003",
  "specialization": "Cardiology",
  "consultationFee": 125.00,
  "slotDuration": 30,
  "weeklyAvailability": [
    { "dayOfWeek": 1, "startTime": "09:00", "endTime": "12:00" }
  ]
}
```

`user` must reference a `DOCTOR` user. Available slots return `{ "doctorId": "...", "date": "YYYY-MM-DD", "slots": [{ "startTime": "09:00", "endTime": "09:30" }] }`, excluding booked `SCHEDULED` and `COMPLETED` appointments.

```json
// PUT /api/doctors/{id}
{
  "consultationFee": 140,
  "weeklyAvailability": [
    { "dayOfWeek": 1, "startTime": "10:00", "endTime": "13:00" }
  ]
}
```

### Appointments

| Method | Path | Access |
|---|---|---|
| POST | `/api/appointments` | PATIENT, RECEPTIONIST, ADMIN |
| GET | `/api/appointments?date=YYYY-MM-DD&doctor={doctorId}&status=SCHEDULED` | All roles; results are role-filtered |
| GET | `/api/appointments/{id}` | All roles; ownership checked |
| PATCH | `/api/appointments/{id}/cancel` | All roles; ownership checked |
| PUT | `/api/appointments/{id}/reschedule` | All roles; ownership checked |

```json
// POST /api/appointments
{
  "patient": "665000000000000000000004",
  "department": "665000000000000000000003",
  "doctor": "665000000000000000000005",
  "date": "2026-12-10",
  "startTime": "09:00",
  "endTime": "09:30",
  "reason": "Annual checkup",
  "payNow": true,
  "paymentMethod": "CARD",
  "cardLast4": "4242"
}
```

Patient booking derives `patient` from the authenticated account and requires `payNow: true`; only the last four card digits are accepted for simulated card payments. Receptionists and admins provide a patient ID and may set `payNow: false` to collect payment after the checkup. `payNow: true` requires `paymentMethod` (`CASH`, `CARD`, or `ONLINE`); card payments also require `cardLast4`. Online bookings and bookings paid immediately include a Rs. 250 booking fee. The department must match the selected doctor. Rescheduling requires `date`, `startTime`, and `endTime`; optionally provide a new `doctor` and matching `department`.

```json
// PATCH /api/appointments/{id}/cancel
{ "cancelReason": "Patient requested cancellation" }
```

```json
// PUT /api/appointments/{id}/reschedule
{ "date": "2026-12-11", "startTime": "10:00", "endTime": "10:30" }
```

An overlapping booking/reschedule returns `409 Conflict`. Only a medical-record save completes an appointment.

### Medical records and prescriptions

| Method | Path | Access |
|---|---|---|
| GET | `/api/medical-records?patientId={patientId}` | DOCTOR (own records/history) or PATIENT (own records) |
| GET | `/api/medical-records/{id}` | Treating DOCTOR or owning PATIENT |
| POST | `/api/medical-records` | DOCTOR (treating doctor only) |
| PUT | `/api/medical-records/{id}` | DOCTOR (treating doctor only) |

Receptionists and other unauthorized roles receive `403`; clinical routes do not permit administrative access.

```json
// POST /api/medical-records
{
  "appointmentId": "665000000000000000000006",
  "complaint": "Recurring headache",
  "diagnosis": "Tension headache",
  "notes": "Rest and hydration advised.",
  "followUpDate": "2026-12-17",
  "prescription": [
    { "medicineName": "Example medicine", "dosage": "500 mg", "frequency": "Twice daily", "duration": "5 days" }
  ]
}
```

Saving a record atomically completes its appointment. Non-prepaid appointments receive an `UNPAID` `CONSOLIDATED` invoice with the consultation fee; prepaid appointments do not receive a duplicate consultation charge. Receptionists can add post-checkup extra items to create a separate `POST_CONSULTATION` invoice. Update requests accept `complaint`, `diagnosis`, `notes`, `followUpDate`, and/or `prescription`.

```json
// PUT /api/medical-records/{id}
{ "notes": "Symptoms improved; continue current care.", "followUpDate": "2026-12-24" }
```

### Invoices and payments

| Method | Path | Access |
|---|---|---|
| GET | `/api/invoices?status=UNPAID` | ADMIN, RECEPTIONIST, PATIENT (own invoices) |
| GET | `/api/invoices/{id}` | ADMIN, RECEPTIONIST, owning PATIENT |
| PATCH | `/api/invoices/{id}/items` | RECEPTIONIST |
| POST | `/api/invoices/{id}/payments` | RECEPTIONIST |
| PATCH | `/api/invoices/{id}/void` | ADMIN |

```json
// PATCH /api/invoices/{id}/items
{ "items": [{ "description": "Laboratory test", "amount": 35.5 }] }
```

```json
// POST /api/invoices/{id}/payments
{ "amount": 50, "method": "CARD" }
```

`method` must be `CASH`, `CARD`, or `ONLINE`. Invoices are labeled `BOOKING_PREPAY`, `POST_CONSULTATION`, or `CONSOLIDATED`; booking prepay invoices include a transaction reference. Totals, amount paid, balance, and payment status are calculated by the server; payments greater than the balance are rejected.

```json
// PATCH /api/invoices/{id}/void
{ "voidReason": "Duplicate invoice" }
```

Only invoices with no recorded payments can be voided.

### Dashboard

| Method | Path | Access |
|---|---|---|
| GET | `/api/dashboard/stats` | ADMIN, DOCTOR, RECEPTIONIST, PATIENT |

Returns role-scoped `metrics` and chart arrays for appointment status, the previous seven UTC days, department appointments, and invoice status. Patients and doctors see only their own appointment metrics; doctors do not receive billing data.

## Example authenticated request

```powershell
curl.exe -H "Authorization: Bearer <JWT>" http://localhost:5000/api/dashboard/stats
```

## Health check

`GET /` returns a short message when the server is running.
