const path = require('path');
const dotenv = require('dotenv');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

dotenv.config({ path: path.join(__dirname, '.env') });

const User = require('./models/user');
const Department = require('./models/Department');
const Doctor = require('./models/Doctor');
const Patient = require('./models/Patient');
const generateMRN = require('./utils/generateMRN');

const departments = [
  { name: 'Pediatrics', code: 'PEDS' },
  { name: 'Neurology', code: 'NEURO' },
  { name: 'Orthopedics', code: 'ORTHO' },
  { name: 'Dermatology', code: 'DERM' },
  { name: 'General Surgery', code: 'SURG' },
];

const doctors = [
  {
    name: 'Dr. Kavindi Perera',
    email: 'kavindi@apexhealth.com',
    departmentCode: 'PEDS',
    specialization: 'Consultant Pediatrician',
    consultationFee: 2500,
    slotDuration: 30,
    weeklyAvailability: [
      { dayOfWeek: 1, startTime: '09:00', endTime: '17:00' },
      { dayOfWeek: 3, startTime: '09:00', endTime: '17:00' },
      { dayOfWeek: 5, startTime: '09:00', endTime: '17:00' },
    ],
  },
  {
    name: 'Dr. Chaminda Bandara',
    email: 'chaminda@apexhealth.com',
    departmentCode: 'NEURO',
    specialization: 'Consultant Neurologist',
    consultationFee: 3500,
    slotDuration: 30,
    weeklyAvailability: [
      { dayOfWeek: 2, startTime: '10:00', endTime: '16:00' },
      { dayOfWeek: 4, startTime: '10:00', endTime: '16:00' },
      { dayOfWeek: 6, startTime: '09:00', endTime: '14:00' },
    ],
  },
  {
    name: 'Dr. Ruwan Jayasinghe',
    email: 'ruwan@apexhealth.com',
    departmentCode: 'ORTHO',
    specialization: 'Orthopedic Surgeon',
    consultationFee: 3000,
    slotDuration: 20,
    weeklyAvailability: [
      { dayOfWeek: 0, startTime: '09:00', endTime: '15:00' },
      { dayOfWeek: 2, startTime: '09:00', endTime: '17:00' },
      { dayOfWeek: 5, startTime: '13:00', endTime: '18:00' },
    ],
  },
  {
    name: 'Dr. Nadeesha Fernando',
    email: 'nadeesha@apexhealth.com',
    departmentCode: 'DERM',
    specialization: 'Consultant Dermatologist',
    consultationFee: 2000,
    slotDuration: 15,
    weeklyAvailability: [
      { dayOfWeek: 1, startTime: '08:30', endTime: '14:30' },
      { dayOfWeek: 4, startTime: '14:00', endTime: '19:00' },
      { dayOfWeek: 6, startTime: '09:00', endTime: '15:00' },
    ],
  },
];

const existingPatientNames = [
  'Isura Kavinda',
  'Tharushi Madushani',
  'Dhananjaya Bandara',
];

const requiredProfileDefaults = (name, existingPatient, linkedUser) => {
  const validBloodGroups = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'UNKNOWN'];
  const existingDate = existingPatient?.dateOfBirth;
  const existingContact = existingPatient?.emergencyContact || {};

  return {
    user: linkedUser?._id || existingPatient?.user || null,
    name,
    dateOfBirth: existingDate instanceof Date && !Number.isNaN(existingDate.getTime())
      ? existingDate
      : new Date('1900-01-01T00:00:00.000Z'),
    gender: ['MALE', 'FEMALE', 'OTHER'].includes(existingPatient?.gender)
      ? existingPatient.gender
      : 'OTHER',
    phone: typeof existingPatient?.phone === 'string' && existingPatient.phone.trim()
      ? existingPatient.phone
      : 'Not provided',
    address: typeof existingPatient?.address === 'string' && existingPatient.address.trim()
      ? existingPatient.address
      : 'Not provided',
    emergencyContact: {
      name: typeof existingContact.name === 'string' && existingContact.name.trim()
        ? existingContact.name
        : 'Not provided',
      phone: typeof existingContact.phone === 'string' && existingContact.phone.trim()
        ? existingContact.phone
        : 'Not provided',
      relation: typeof existingContact.relation === 'string' && existingContact.relation.trim()
        ? existingContact.relation
        : 'Not provided',
    },
    bloodGroup: validBloodGroups.includes(existingPatient?.bloodGroup)
      ? existingPatient.bloodGroup
      : 'UNKNOWN',
    allergies: Array.isArray(existingPatient?.allergies)
      ? existingPatient.allergies.filter((allergy) => typeof allergy === 'string')
      : [],
    isActive: true,
  };
};

const ensurePatientProfile = async (name) => {
  const linkedUser = await User.findOne({ name, role: 'PATIENT' }).select('_id');
  let patient = linkedUser
    ? await Patient.findOne({ user: linkedUser._id })
    : null;
  if (!patient) {
    patient = await Patient.findOne({ name });
  }

  const hadPatient = Boolean(patient);
  const mrnIsValid = typeof patient?.mrn === 'string' && /^MRN-\d{4}-\d+$/.test(patient.mrn);
  const profile = requiredProfileDefaults(name, patient, linkedUser);
  if (!mrnIsValid) {
    profile.mrn = await generateMRN();
  } else {
    profile.mrn = patient.mrn;
  }

  const filter = patient
    ? { _id: patient._id }
    : linkedUser
      ? { user: linkedUser._id }
      : { name, user: null };
  patient = await Patient.findOneAndUpdate(
    filter,
    { $set: profile },
    { upsert: !hadPatient, new: true, runValidators: true, setDefaultsOnInsert: true }
  );

  return { patient, created: !hadPatient };
};

const ensureSeedData = async () => {
  const seedPassword = process.env.SEED_PASSWORD;
  if (!process.env.MONGO_URI) {
    throw new Error('MONGO_URI must be set in backend/.env or the environment.');
  }
  if (!seedPassword) {
    throw new Error('Set SEED_PASSWORD in the environment before running this seed script.');
  }

  await mongoose.connect(process.env.MONGO_URI);
  const passwordHash = await bcrypt.hash(seedPassword, 10);
  const summary = {
    departments: { created: 0, updated: 0 },
    users: { created: 0, updated: 0 },
    doctorProfiles: { created: 0, updated: 0 },
    patients: { created: 0, updated: 0 },
  };
  const departmentByCode = new Map();

  for (const department of departments) {
    const existed = await Department.exists({ code: department.code });
    const savedDepartment = await Department.findOneAndUpdate(
      { code: department.code },
      { $set: { ...department, isActive: true } },
      { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true }
    );
    departmentByCode.set(department.code, savedDepartment);
    summary.departments[existed ? 'updated' : 'created'] += 1;
    console.log(`Department ${existed ? 'updated' : 'created'}: ${department.name} (${department.code})`);
  }

  const ensureUser = async ({ name, email, role }) => {
    const existed = await User.exists({ email });
    const user = await User.findOneAndUpdate(
      { email },
      { $set: { name, email, role, isActive: true, passwordHash } },
      { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true }
    );
    summary.users[existed ? 'updated' : 'created'] += 1;
    console.log(`${role} user ${existed ? 'updated' : 'created'}: ${name} (${email})`);
    return user;
  };

  const doctorUsers = new Map();
  for (const doctor of doctors) {
    doctorUsers.set(doctor.email, await ensureUser({ ...doctor, role: 'DOCTOR' }));
  }
  await ensureUser({
    name: 'Malsha Senanayake',
    email: 'reception@apexhealth.com',
    role: 'RECEPTIONIST',
  });

  for (const doctor of doctors) {
    const user = doctorUsers.get(doctor.email);
    const department = departmentByCode.get(doctor.departmentCode);
    const existed = await Doctor.exists({ user: user._id });
    await Doctor.findOneAndUpdate(
      { user: user._id },
      {
        $set: {
          user: user._id,
          department: department._id,
          specialization: doctor.specialization,
          consultationFee: doctor.consultationFee,
          slotDuration: doctor.slotDuration,
          weeklyAvailability: doctor.weeklyAvailability,
        },
      },
      { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true }
    );
    summary.doctorProfiles[existed ? 'updated' : 'created'] += 1;
    console.log(`Doctor profile ${existed ? 'updated' : 'created'}: ${doctor.name}`);
  }

  for (const name of existingPatientNames) {
    const result = await ensurePatientProfile(name);
    summary.patients[result.created ? 'created' : 'updated'] += 1;
    console.log(`Patient profile ${result.created ? 'created' : 'updated'}: ${name} (${result.patient.mrn})`);
  }

  console.log('Seed completed:', JSON.stringify(summary, null, 2));
};

ensureSeedData()
  .then(async () => {
    await mongoose.disconnect();
    process.exit(0);
  })
  .catch(async (error) => {
    console.error('Seed failed:', error.message);
    try {
      await mongoose.disconnect();
    } catch (disconnectError) {
      console.error('Failed to disconnect from MongoDB:', disconnectError.message);
    }
    process.exit(1);
  });
