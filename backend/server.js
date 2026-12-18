const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
require('dotenv').config();
const aiRoutes = require('./routes/airoutes');

const authRoutes = require('./routes/authRoutes');
const patientRoutes = require('./routes/patientRoutes');
const departmentRoutes = require('./routes/departmentRoutes');
const doctorRoutes = require('./routes/doctorRoutes');
const appointmentRoutes = require('./routes/appointmentRoutes');
const medicalRecordRoutes = require('./routes/medicalRecordRoutes');
const invoiceRoutes = require('./routes/invoiceRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');
const validateInput = require('./middleware/inputValidation');
const { notFound, errorHandler } = require('./middleware/errorMiddleware');

const app = express();

const allowedOrigins = (process.env.CLIENT_ORIGIN || 'http://localhost:5173,http://127.0.0.1:5173')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(Object.assign(new Error('Origin not allowed by CORS.'), { status: 403 }));
    },
    credentials: true,
  })
);
app.use(express.json({ limit: '10mb' }));
app.use(validateInput);

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/patients', patientRoutes);
app.use('/api/departments', departmentRoutes);
app.use('/api/doctors', doctorRoutes);
app.use('/api/appointments', appointmentRoutes);
app.use('/api/medical-records', medicalRecordRoutes);
app.use('/api/invoices', invoiceRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/ai', aiRoutes);

app.get('/', (req, res) => {
  res.send('ApexHealth API Server is running...');
});

app.use(notFound);
app.use(errorHandler);

const validateEnv = () => {
  if (!process.env.MONGO_URI || !process.env.MONGO_URI.trim()) {
    throw new Error('MONGO_URI must be set before starting the API.');
  }
  if (!process.env.JWT_SECRET || !process.env.JWT_SECRET.trim()) {
    throw new Error('JWT_SECRET must be set before starting the API.');
  }
};

const start = async () => {
  validateEnv();
  await mongoose.connect(process.env.MONGO_URI);
  const port = process.env.PORT || 5000;
  return app.listen(port, () => {
    console.log(`🚀 ApexHealth API server is running on port ${port}...`);
  });
};

if (require.main === module) {
  start()
    .then(() => console.log('✅ MongoDB Database connected successfully!'))
    .catch((err) => {
      console.error('❌ Failed to start server:', err.message);
      process.exit(1);
    });
}

module.exports = { app, start };