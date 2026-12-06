const Appointment = require('../models/Appointment');
const Invoice = require('../models/Invoice');
const Patient = require('../models/Patient');
const Doctor = require('../models/Doctor');
const Department = require('../models/Department');
const User = require('../models/user');

const utcDayStart = (date) => {
  const start = new Date(date);
  start.setUTCHours(0, 0, 0, 0);
  return start;
};

const getAppointmentCharts = async (appointmentFilter) => {
  const today = utcDayStart(new Date());
  const weekStart = new Date(today);
  weekStart.setUTCDate(weekStart.getUTCDate() - 6);
  const dateFilter = { ...appointmentFilter, date: { $gte: weekStart, $lt: new Date(today.getTime() + 86400000) } };

  const [byStatus, byDay, byDepartment] = await Promise.all([
    Appointment.aggregate([
      { $match: appointmentFilter },
      { $group: { _id: '$status', count: { $sum: 1 } } },
      { $project: { _id: 0, status: '$_id', count: 1 } },
      { $sort: { status: 1 } },
    ]),
    Appointment.aggregate([
      { $match: dateFilter },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$date', timezone: 'UTC' } }, count: { $sum: 1 } } },
      { $project: { _id: 0, date: '$_id', count: 1 } },
      { $sort: { date: 1 } },
    ]),
    Appointment.aggregate([
      { $match: appointmentFilter },
      { $lookup: { from: 'doctors', localField: 'doctor', foreignField: '_id', as: 'doctor' } },
      { $unwind: '$doctor' },
      { $lookup: { from: 'departments', localField: 'doctor.department', foreignField: '_id', as: 'department' } },
      { $unwind: '$department' },
      { $group: { _id: '$department.name', count: { $sum: 1 } } },
      { $project: { _id: 0, department: '$_id', count: 1 } },
      { $sort: { department: 1 } },
    ]),
  ]);
  return { appointmentsByStatus: byStatus, appointmentsByDay: byDay, appointmentsByDepartment: byDepartment };
};

const getInvoiceChart = async (invoiceFilter) =>
  Invoice.aggregate([
    { $match: invoiceFilter },
    { $group: { _id: '$status', count: { $sum: 1 }, balanceDue: { $sum: '$balanceDue' } } },
    { $project: { _id: 0, status: '$_id', count: 1, balanceDue: 1 } },
    { $sort: { status: 1 } },
  ]);

const getDashboardStats = async (req, res, next) => {
  try {
    const today = utcDayStart(new Date());
    const tomorrow = new Date(today);
    tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
    let appointmentFilter = {};
    let invoiceFilter = {};
    let patient = null;
    let doctor = null;

    if (req.user.role === 'PATIENT') {
      patient = await Patient.findOne({ user: req.user.id, isActive: true }).select('_id');
      appointmentFilter = { patient: patient ? patient._id : { $in: [] } };
      invoiceFilter = { patient: patient ? patient._id : { $in: [] } };
    } else if (req.user.role === 'DOCTOR') {
      doctor = await Doctor.findOne({ user: req.user.id }).select('_id');
      appointmentFilter = { doctor: doctor ? doctor._id : { $in: [] } };
      invoiceFilter = { patient: { $in: [] } };
    }

    const todayFilter = { ...appointmentFilter, date: { $gte: today, $lt: tomorrow } };
    const [
      appointmentsToday,
      appointmentCharts,
      invoicesByStatus,
      outstandingBalance,
    ] = await Promise.all([
      Appointment.countDocuments({ ...todayFilter, status: 'SCHEDULED' }),
      getAppointmentCharts(appointmentFilter),
      getInvoiceChart(invoiceFilter),
      Invoice.aggregate([
        { $match: { ...invoiceFilter, status: { $in: ['UNPAID', 'PARTIALLY_PAID'] } } },
        { $group: { _id: null, amount: { $sum: '$balanceDue' }, count: { $sum: 1 } } },
      ]),
    ]);
    const { appointmentsByStatus, appointmentsByDay, appointmentsByDepartment } = appointmentCharts;

    const metrics = {
      appointmentsToday,
      scheduledAppointments: appointmentsByStatus.find((item) => item.status === 'SCHEDULED')?.count || 0,
      completedAppointments: appointmentsByStatus.find((item) => item.status === 'COMPLETED')?.count || 0,
      outstandingInvoices: {
        count: outstandingBalance[0]?.count || 0,
        balanceDue: outstandingBalance[0]?.amount || 0,
      },
    };

    if (req.user.role === 'ADMIN' || req.user.role === 'RECEPTIONIST') {
      const [
        activePatients,
        activeDoctorRows,
        activeDepartments,
        totalAppointments,
      ] = await Promise.all([
        Patient.countDocuments({ isActive: true }),
        Doctor.aggregate([
          { $lookup: { from: 'users', localField: 'user', foreignField: '_id', as: 'user' } },
          { $unwind: '$user' },
          { $match: { 'user.role': 'DOCTOR', 'user.isActive': true } },
          { $lookup: { from: 'departments', localField: 'department', foreignField: '_id', as: 'department' } },
          { $unwind: '$department' },
          { $match: { 'department.isActive': true } },
          { $count: 'count' },
        ]),
        Department.countDocuments({ isActive: true }),
        Appointment.countDocuments(),
      ]);
      metrics.activePatients = activePatients;
      metrics.activeDoctors = activeDoctorRows[0]?.count || 0;
      metrics.activeDepartments = activeDepartments;
      metrics.totalAppointments = totalAppointments;
      if (req.user.role === 'ADMIN') {
        metrics.totalUsers = await User.countDocuments();
      }
    } else if (req.user.role === 'DOCTOR') {
      metrics.patientCount = doctor
        ? await Appointment.distinct('patient', { ...appointmentFilter, status: 'COMPLETED' }).then((patients) => patients.length)
        : 0;
    } else {
      metrics.totalAppointments = await Appointment.countDocuments(appointmentFilter);
    }

    return res.json({
      role: req.user.role,
      metrics,
      charts: {
        appointmentsByStatus,
        appointmentsByDay,
        appointmentsByDepartment,
        invoicesByStatus,
      },
    });
  } catch (error) {
    return next(error);
  }
};

module.exports = { getDashboardStats };
