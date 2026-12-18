const { z } = require('zod');
const mongoose = require('mongoose');
const httpError = require('../utils/httpError');
const { parseDate, hasAtMostTwoDecimals } = require('../utils/dateTime');

const objectIdSchema = z
  .string({ required_error: 'ID is required.' })
  .refine((val) => mongoose.isValidObjectId(val), { message: 'Invalid ID format.' });

const dateStringSchema = z
  .string({ required_error: 'date is required.' })
  .refine((val) => parseDate(val) !== null, {
    message: 'date must be a valid date in YYYY-MM-DD format.',
  });

const timeStringSchema = z
  .string({ required_error: 'Time is required.' })
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Time must be in HH:mm format.');

const nonEmptyString = (label) =>
  z.string({ required_error: `${label} is required.` }).trim().min(1, `${label} must be a non-empty string.`);

const twoDecimalPositiveAmount = (label) =>
  z
    .number({ required_error: `${label} is required.` })
    .refine((n) => Number.isFinite(n) && n > 0 && hasAtMostTwoDecimals(n), {
      message: `${label} must be positive and have at most two decimals.`,
    });

const twoDecimalNonNegativeAmount = (label) =>
  z
    .number({ required_error: `${label} is required.` })
    .refine((n) => Number.isFinite(n) && n >= 0 && hasAtMostTwoDecimals(n), {
      message: `${label} must be a non-negative amount with at most two decimals.`,
    });

const validateWithSchema = (schema, data) => {
  const result = schema.safeParse(data);
  if (!result.success) {
    const firstIssue = result.error.issues[0];
    throw httpError(400, firstIssue?.message || 'Invalid request data.');
  }
  return result.data;
};

// Auth schemas
const registerSchema = z.object({
  name: nonEmptyString('name'),
  email: z.string({ required_error: 'email is required.' }).trim().email('Provide a valid email address.'),
  password: z
    .string({ required_error: 'password is required.' })
    .min(8, 'Provide a valid email and a password of at least 8 characters.'),
  dateOfBirth: z
    .union([z.string(), z.date(), z.null()])
    .optional()
    .refine((val) => val === undefined || val === null || !Number.isNaN(new Date(val).getTime()), {
      message: 'Provide a valid dateOfBirth.',
    }),
  gender: z.enum(['MALE', 'FEMALE', 'OTHER']).optional(),
  phone: z.string().trim().min(1, 'phone cannot be empty.').optional(),
  address: z.string().trim().min(1, 'address cannot be empty.').optional(),
  emergencyContact: z
    .object({
      name: z.string().trim().min(1).optional(),
      phone: z.string().trim().min(1).optional(),
      relation: z.string().trim().min(1).optional(),
    })
    .nullable()
    .optional(),
  bloodGroup: z.enum(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'UNKNOWN']).optional(),
  allergies: z.array(z.string()).optional(),
});

const loginSchema = z.object({
  email: z.string({ required_error: 'email is required.' }).trim().email('Provide a valid email and a password of at least 8 characters.'),
  password: z
    .string({ required_error: 'password is required.' })
    .min(8, 'Provide a valid email and a password of at least 8 characters.'),
});

const createStaffSchema = z.object({
  name: nonEmptyString('name'),
  email: z.string({ required_error: 'email is required.' }).trim().email('Provide a valid email address.'),
  password: z
    .string({ required_error: 'password is required.' })
    .min(8, 'Provide a valid email and a password of at least 8 characters.'),
  role: z.enum(['ADMIN', 'DOCTOR', 'RECEPTIONIST'], {
    errorMap: () => ({ message: 'Invalid role. Must be ADMIN, DOCTOR, or RECEPTIONIST.' }),
  }),
});

// Patient schemas
const emergencyContactSchema = z.object({
  name: nonEmptyString('emergencyContact.name'),
  phone: nonEmptyString('emergencyContact.phone'),
  relation: nonEmptyString('emergencyContact.relation'),
});

const createPatientSchema = z.object({
  user: objectIdSchema.nullable().optional(),
  name: nonEmptyString('name'),
  dateOfBirth: z
    .union([z.string(), z.date()])
    .refine((val) => !Number.isNaN(new Date(val).getTime()), { message: 'Valid dateOfBirth is required.' }),
  gender: z.enum(['MALE', 'FEMALE', 'OTHER']),
  phone: nonEmptyString('phone'),
  address: nonEmptyString('address'),
  emergencyContact: emergencyContactSchema,
  bloodGroup: z.enum(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'UNKNOWN']).optional(),
  allergies: z.array(z.string()).optional(),
});

const updatePatientSchema = z
  .object({
    name: nonEmptyString('name').optional(),
    dateOfBirth: z
      .union([z.string(), z.date()])
      .refine((val) => !Number.isNaN(new Date(val).getTime()), { message: 'Valid dateOfBirth is required.' })
      .optional(),
    gender: z.enum(['MALE', 'FEMALE', 'OTHER']).optional(),
    phone: nonEmptyString('phone').optional(),
    address: nonEmptyString('address').optional(),
    emergencyContact: emergencyContactSchema.optional(),
    bloodGroup: z.enum(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'UNKNOWN']).optional(),
    allergies: z.array(z.string()).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide patient profile fields to update.',
  });

// Department schemas
const createDepartmentSchema = z.object({
  name: nonEmptyString('name'),
  code: nonEmptyString('code'),
});

const updateDepartmentSchema = z
  .object({
    name: nonEmptyString('name').optional(),
    code: nonEmptyString('code').optional(),
    isActive: z.boolean({ invalid_type_error: 'isActive must be a boolean.' }).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide name, code, or isActive to update.',
  });

// Doctor schemas
const weeklyAvailabilityItemSchema = z.object({
  dayOfWeek: z.number().int().min(0).max(6),
  startTime: timeStringSchema,
  endTime: timeStringSchema,
});

const createDoctorSchema = z.object({
  user: objectIdSchema,
  department: objectIdSchema,
  specialization: nonEmptyString('specialization'),
  consultationFee: twoDecimalNonNegativeAmount('consultationFee'),
  slotDuration: z.number().int('slotDuration must be a positive whole number of minutes.').min(1),
  weeklyAvailability: z.array(weeklyAvailabilityItemSchema).optional(),
});

const updateDoctorSchema = z
  .object({
    department: objectIdSchema.optional(),
    specialization: nonEmptyString('specialization').optional(),
    consultationFee: twoDecimalNonNegativeAmount('consultationFee').optional(),
    slotDuration: z.number().int('slotDuration must be a positive whole number of minutes.').min(1).optional(),
    weeklyAvailability: z.array(weeklyAvailabilityItemSchema).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide doctor profile fields to update.',
  });

// Appointment schemas
const createAppointmentSchema = z.object({
  department: objectIdSchema,
  doctor: objectIdSchema,
  patient: objectIdSchema.optional(),
  date: dateStringSchema,
  startTime: timeStringSchema,
  endTime: timeStringSchema,
  reason: nonEmptyString('reason'),
  payNow: z.boolean({ invalid_type_error: 'payNow must be a boolean.' }).optional(),
  paymentMethod: z.enum(['CASH', 'CARD', 'ONLINE']).optional(),
  cardLast4: z.string().regex(/^\d{4}$/, 'Provide the last four card digits when paying by card.').optional(),
});

const rescheduleAppointmentSchema = z.object({
  date: dateStringSchema,
  startTime: timeStringSchema,
  endTime: timeStringSchema,
  doctor: objectIdSchema.optional(),
  department: objectIdSchema.optional(),
});

const cancelAppointmentSchema = z.object({
  cancelReason: nonEmptyString('cancelReason'),
});

// Medical record schemas
const prescriptionItemSchema = z.object({
  medicineName: nonEmptyString('medicineName'),
  dosage: nonEmptyString('dosage'),
  frequency: nonEmptyString('frequency'),
  duration: nonEmptyString('duration'),
});

const followUpDateSchema = z
  .union([z.string(), z.null()])
  .optional()
  .refine((val) => val === undefined || val === null || val === '' || parseDate(val) !== null, {
    message: 'followUpDate must use YYYY-MM-DD format or be null.',
  });

const createMedicalRecordSchema = z.object({
  appointmentId: objectIdSchema,
  complaint: nonEmptyString('complaint'),
  diagnosis: nonEmptyString('diagnosis'),
  notes: z.string().optional(),
  followUpDate: followUpDateSchema,
  prescription: z.array(prescriptionItemSchema).optional(),
});

const updateMedicalRecordSchema = z
  .object({
    complaint: nonEmptyString('complaint').optional(),
    diagnosis: nonEmptyString('diagnosis').optional(),
    notes: z.string().optional(),
    followUpDate: followUpDateSchema,
    prescription: z.array(prescriptionItemSchema).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide medical record fields to update.',
  });

// Invoice schemas
const addInvoiceItemsSchema = z.object({
  items: z
    .array(
      z.object({
        description: nonEmptyString('description'),
        amount: twoDecimalPositiveAmount('amount'),
      })
    )
    .min(1, 'items must be a non-empty array.'),
});

const recordPaymentSchema = z
  .object({
    amount: twoDecimalPositiveAmount('amount'),
    method: z.enum(['CASH', 'CARD', 'ONLINE'], {
      errorMap: () => ({ message: 'method must be CASH, CARD, or ONLINE.' }),
    }),
    cardLast4: z.string().regex(/^\d{4}$/, 'cardLast4 must be 4 digits.').optional(),
  });

const voidInvoiceSchema = z.object({
  voidReason: nonEmptyString('voidReason'),
});

module.exports = {
  objectIdSchema,
  validateWithSchema,
  registerSchema,
  loginSchema,
  createStaffSchema,
  createPatientSchema,
  updatePatientSchema,
  createDepartmentSchema,
  updateDepartmentSchema,
  createDoctorSchema,
  updateDoctorSchema,
  createAppointmentSchema,
  rescheduleAppointmentSchema,
  cancelAppointmentSchema,
  createMedicalRecordSchema,
  updateMedicalRecordSchema,
  addInvoiceItemsSchema,
  recordPaymentSchema,
  voidInvoiceSchema,
};
