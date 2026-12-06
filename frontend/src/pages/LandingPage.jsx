import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  Baby,
  Bone,
  Brain,
  CalendarCheck,
  ChevronRight,
  Clock,
  CreditCard,
  Eye,
  FileText,
  HeartPulse,
  Mail,
  MapPin,
  Menu,
  Microscope,
  Phone,
  Receipt,
  ShieldCheck,
  Stethoscope,
  Users,
  X,
} from 'lucide-react';
import heroDoctors from '../assets/hero-doctors.png.png';
import { useAuth } from '../context/useAuth';
import api from '../services/api';

const departmentImageModules = import.meta.glob('../assets/department/*', {
  eager: true,
  import: 'default',
});

const DEPARTMENT_IMAGES = Object.entries(departmentImageModules).reduce((acc, [path, src]) => {
  const fileName = path.split('/').pop()?.toLowerCase() || '';
  const baseKey = fileName.split('.')[0];
  if (baseKey) acc[baseKey] = src;
  return acc;
}, {});

const DEPARTMENT_DESCRIPTIONS = {
  cardiology:
    'Comprehensive heart care, ECG diagnostics, and interventional cardiology for all ages.',
  dermatology:
    'Clinical skin, hair, and nail treatments alongside advanced dermatological screenings.',
  'general surgery':
    'Minimally invasive and inpatient surgical procedures led by experienced surgical teams.',
  neurology:
    'Specialized diagnosis and treatment for brain, spine, and nervous system disorders.',
  orthopedics:
    'Joint replacement, sports injury rehabilitation, and specialized bone and spine care.',
  'outpatient department':
    'Walk-in and scheduled primary consultations, health screenings, and follow-up care.',
  opd: 'Walk-in and scheduled primary consultations, health screenings, and follow-up care.',
  pediatrics:
    'Compassionate preventive, developmental, and acute care for infants, children, and teens.',
};

const NAV_LINKS = [
  { label: 'Home', href: '#home' },
  { label: 'Departments', href: '#departments' },
  { label: 'How It Works', href: '#how-it-works' },
  { label: 'Our Doctors', href: '#doctors' },
  { label: 'Contact', href: '#contact' },
];

const FALLBACK_DEPARTMENTS = [
  {
    id: 'cardiology',
    name: 'Cardiology',
    description: DEPARTMENT_DESCRIPTIONS.cardiology,
  },
  {
    id: 'dermatology',
    name: 'Dermatology',
    description: DEPARTMENT_DESCRIPTIONS.dermatology,
  },
  {
    id: 'general-surgery',
    name: 'General Surgery',
    description: DEPARTMENT_DESCRIPTIONS['general surgery'],
  },
  {
    id: 'neurology',
    name: 'Neurology',
    description: DEPARTMENT_DESCRIPTIONS.neurology,
  },
  {
    id: 'orthopedics',
    name: 'Orthopedics',
    description: DEPARTMENT_DESCRIPTIONS.orthopedics,
  },
  {
    id: 'outpatient-department',
    name: 'Outpatient Department',
    description: DEPARTMENT_DESCRIPTIONS['outpatient department'],
  },
  {
    id: 'pediatrics',
    name: 'Pediatrics',
    description: DEPARTMENT_DESCRIPTIONS.pediatrics,
  },
];

function getDepartmentImage(name = '') {
  const lower = name.toLowerCase().trim();
  if (lower.includes('outpatient') || lower === 'opd') return DEPARTMENT_IMAGES.opd;
  if (lower.includes('general surgery') || lower.includes('surgery')) {
    return DEPARTMENT_IMAGES['general-surgery'];
  }
  const slug = lower.replace(/\s+/g, '-');
  return DEPARTMENT_IMAGES[slug] || DEPARTMENT_IMAGES[lower] || null;
}

function getDepartmentDescription(dept) {
  const lower = (dept?.name || '').toLowerCase().trim();
  return (
    DEPARTMENT_DESCRIPTIONS[lower] ||
    dept?.description ||
    'Comprehensive diagnostic and specialist consultation services.'
  );
}

function getDepartmentIcon(name = '') {
  const lower = name.toLowerCase();
  if (lower.includes('cardio') || lower.includes('heart')) return HeartPulse;
  if (lower.includes('neuro') || lower.includes('brain')) return Brain;
  if (lower.includes('pediat') || lower.includes('child')) return Baby;
  if (lower.includes('ortho') || lower.includes('bone')) return Bone;
  if (lower.includes('ophthal') || lower.includes('eye')) return Eye;
  if (lower.includes('diag') || lower.includes('lab') || lower.includes('patho')) return Microscope;
  return Stethoscope;
}

function formatFee(fee) {
  const numeric = Number(fee);
  if (!Number.isFinite(numeric) || numeric <= 0) return 'Rs. 2,500';
  return `Rs. ${numeric.toLocaleString('en-LK')}`;
}

export default function LandingPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [departments, setDepartments] = useState([]);
  const [deptLoading, setDeptLoading] = useState(true);
  const [doctors, setDoctors] = useState([]);
  const [doctorsLoading, setDoctorsLoading] = useState(true);

  const bookingTarget = user ? '/appointments' : '/login';

  useEffect(() => {
    let active = true;

    async function loadLandingData() {
      try {
        const [deptRes, docRes] = await Promise.allSettled([
          api.get('/departments'),
          api.get('/doctors'),
        ]);

        if (!active) return;

        if (deptRes.status === 'fulfilled') {
          const list = deptRes.value?.data?.departments || deptRes.value?.data || [];
          setDepartments(Array.isArray(list) && list.length > 0 ? list : FALLBACK_DEPARTMENTS);
        } else {
          setDepartments(FALLBACK_DEPARTMENTS);
        }

        if (docRes.status === 'fulfilled') {
          const list = docRes.value?.data?.doctors || docRes.value?.data || [];
          setDoctors(Array.isArray(list) ? list : []);
        } else {
          setDoctors([]);
        }
      } finally {
        if (active) {
          setDeptLoading(false);
          setDoctorsLoading(false);
        }
      }
    }

    loadLandingData();
    return () => {
      active = false;
    };
  }, []);

  const handleBookClick = () => {
    setMobileMenuOpen(false);
    navigate(bookingTarget);
  };

  return (
    <div className="min-h-screen bg-white text-slate-900">
      {/* 1. Sticky Header */}
      <header className="sticky top-0 z-50 border-b border-slate-100 bg-white/95 shadow-sm backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
          <a href="#home" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-600 text-white shadow-sm">
              <HeartPulse className="h-5 w-5" />
            </span>
            <span className="text-xl font-extrabold tracking-tight text-slate-900">
              Apex<span className="text-teal-600">Health</span>
            </span>
          </a>

          <nav className="hidden items-center gap-7 md:flex">
            {NAV_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="text-sm font-medium text-slate-600 transition-colors hover:text-teal-600"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="hidden items-center gap-3 md:flex">
            {user ? (
              <Link
                to="/dashboard"
                className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:border-teal-600 hover:text-teal-700"
              >
                Dashboard
              </Link>
            ) : (
              <Link
                to="/login"
                className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:border-teal-600 hover:text-teal-700"
              >
                Login
              </Link>
            )}
            <button
              type="button"
              onClick={handleBookClick}
              className="inline-flex items-center gap-1 rounded-xl bg-rose-500 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-rose-600"
            >
              Book An Appointment
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <button
            type="button"
            aria-label="Toggle navigation menu"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="inline-flex items-center justify-center rounded-lg border border-slate-200 p-2 text-slate-700 md:hidden"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {/* Mobile Menu Drawer */}
        {mobileMenuOpen && (
          <div className="border-t border-slate-100 bg-white px-4 py-4 md:hidden">
            <div className="flex flex-col gap-3">
              {NAV_LINKS.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-lg px-2 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-teal-600"
                >
                  {item.label}
                </a>
              ))}
              <div className="mt-2 flex flex-col gap-2 border-t border-slate-100 pt-3">
                {user ? (
                  <Link
                    to="/dashboard"
                    onClick={() => setMobileMenuOpen(false)}
                    className="rounded-xl border border-slate-200 px-4 py-2.5 text-center text-sm font-semibold text-slate-700"
                  >
                    Dashboard
                  </Link>
                ) : (
                  <Link
                    to="/login"
                    onClick={() => setMobileMenuOpen(false)}
                    className="rounded-xl border border-slate-200 px-4 py-2.5 text-center text-sm font-semibold text-slate-700"
                  >
                    Login
                  </Link>
                )}
                <button
                  type="button"
                  onClick={handleBookClick}
                  className="inline-flex items-center justify-center gap-1 rounded-xl bg-rose-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-600"
                >
                  Book An Appointment
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        )}
      </header>

      {/* 2. Hero Section */}
      <section
        id="home"
        className="relative overflow-hidden bg-gradient-to-br from-slate-900 via-teal-900 to-teal-700 pb-20 pt-14 text-white sm:pt-20 lg:pb-24"
      >
        {/* Subtle decorative dot-grid overlay */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-20"
          style={{
            backgroundImage: 'radial-gradient(rgba(255,255,255,0.45) 1px, transparent 1px)',
            backgroundSize: '24px 24px',
          }}
        />

        <div className="relative mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-2 lg:gap-14 lg:px-8">
          <div className="max-w-xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-teal-400/30 bg-teal-500/20 px-3.5 py-1 text-xs font-semibold uppercase tracking-wider text-teal-100">
              <ShieldCheck className="h-3.5 w-3.5" />
              Trusted Digital Hospital Care
            </span>

            <h1 className="mt-5 text-4xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-6xl">
              Your Health Is{' '}
              <span
                className="block text-teal-300"
                style={{ WebkitTextStroke: '1px rgba(255,255,255,0.35)' }}
              >
                Our Priority.
              </span>
            </h1>

            <p className="mt-5 text-base leading-relaxed text-slate-200 sm:text-lg">
              Experience seamless eChannelling, verified specialists, and unified digital medical
              records—designed to get you the right care without the wait.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={handleBookClick}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500 px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-rose-950/30 transition-all hover:bg-rose-600"
              >
                Book An Appointment
                <ChevronRight className="h-4 w-4" />
              </button>
              <a
                href="#doctors"
                className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-5 py-3.5 text-sm font-semibold text-white backdrop-blur-sm transition-colors hover:bg-white/20"
              >
                Meet Our Doctors
              </a>
            </div>
          </div>

          <div className="relative flex items-center justify-center lg:justify-end">
            <div
              aria-hidden="true"
              className="absolute -bottom-6 right-6 h-64 w-64 rounded-full bg-teal-400/20 blur-3xl"
            />
            <div className="relative z-10 w-full max-w-xl overflow-hidden rounded-2xl border border-white/15 bg-slate-900/20 shadow-2xl aspect-[16/10] sm:aspect-video">
              <img
                src={heroDoctors}
                alt="ApexHealth medical specialists team"
                className="h-full w-full object-cover object-[center_20%]"
              />
            </div>
          </div>
        </div>
      </section>

      {/* 3. Overlapping Floating Feature Bar */}
      <section className="relative z-20 mx-auto -mt-12 max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="grid gap-6 rounded-2xl border border-slate-100 bg-white p-6 shadow-xl sm:grid-cols-3 sm:p-8">
          <div className="flex items-start gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-600">
              <Clock className="h-6 w-6" />
            </span>
            <div>
              <h3 className="text-base font-bold text-slate-900">24/7 Emergency Care</h3>
              <p className="mt-1 text-sm text-slate-600">
                Round-the-clock trauma, ICU, and rapid triage response teams.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-600">
              <ShieldCheck className="h-6 w-6" />
            </span>
            <div>
              <h3 className="text-base font-bold text-slate-900">Verified Specialists</h3>
              <p className="mt-1 text-sm text-slate-600">
                Board-certified consultants across major medical and surgical departments.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-600">
              <CreditCard className="h-6 w-6" />
            </span>
            <div>
              <h3 className="text-base font-bold text-slate-900">Instant Online Pre-Pay</h3>
              <p className="mt-1 text-sm text-slate-600">
                Transparent consultation fees with instant digital receipts.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Medical Departments */}
      <section id="departments" className="bg-white py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-teal-600">
              Specialized Care
            </p>
            <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
              Medical Departments
            </h2>
            <p className="mt-3 text-base text-slate-600">
              Choose a department to explore available specialists and book your consultation.
            </p>
          </div>

          {deptLoading ? (
            <div className="mt-12 flex flex-wrap justify-center gap-6">
              {[1, 2, 3, 4, 5, 6, 7].map((item) => (
                <div
                  key={item}
                  className="h-72 w-full animate-pulse rounded-2xl border border-slate-200/80 bg-slate-50 md:w-[calc(50%-12px)] lg:w-[calc(33.333%-16px)]"
                />
              ))}
            </div>
          ) : (
            <div className="mt-12 flex flex-wrap justify-center gap-6">
              {departments.map((dept) => {
                const Icon = getDepartmentIcon(dept.name);
                const imageSrc = getDepartmentImage(dept.name);
                const description = getDepartmentDescription(dept);

                return (
                  <button
                    key={dept.id || dept.name}
                    type="button"
                    onClick={handleBookClick}
                    className="group flex w-full flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-teal-200 hover:shadow-md md:w-[calc(50%-12px)] lg:w-[calc(33.333%-16px)]"
                  >
                    <div className="relative h-44 w-full overflow-hidden bg-gradient-to-br from-teal-700 via-teal-600 to-slate-800">
                      {imageSrc ? (
                        <img
                          src={imageSrc}
                          alt={`${dept.name} department`}
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-white/25">
                          <Icon className="h-16 w-16" />
                        </div>
                      )}
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-900/50 via-slate-900/10 to-transparent"
                      />
                    </div>

                    <div className="relative z-10 -mt-6 ml-5 flex h-11 w-11 items-center justify-center rounded-xl bg-white p-2.5 text-teal-600 shadow-md transition-colors group-hover:bg-teal-600 group-hover:text-white">
                      <Icon className="h-6 w-6" />
                    </div>

                    <div className="flex flex-1 flex-col px-6 pb-6 pt-3">
                      <h3 className="text-lg font-bold text-slate-900">{dept.name}</h3>
                      <p className="mt-2 line-clamp-2 text-sm text-slate-600">{description}</p>
                      <span className="mt-auto inline-flex items-center gap-1 pt-4 text-sm font-semibold text-teal-700 group-hover:text-teal-800">
                        Book Consultation
                        <ChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* 5. How It Works */}
      <section id="how-it-works" className="bg-slate-50 py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-teal-600">
              Simple eChannelling
            </p>
            <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
              How It Works
            </h2>
            <p className="mt-3 text-base text-slate-600">
              Book your hospital visit in three fast, transparent steps.
            </p>
          </div>

          <div className="mt-12 grid gap-8 md:grid-cols-3">
            {[
              {
                step: '01',
                title: 'Select Specialist & Time Slot',
                description:
                  'Browse verified doctors by department, review consultation fees, and pick an available slot.',
                icon: CalendarCheck,
              },
              {
                step: '02',
                title: 'Secure Upfront Pre-Pay Checkout',
                description:
                  'Confirm your booking with transparent upfront payment and zero hidden hospital counter queues.',
                icon: CreditCard,
              },
              {
                step: '03',
                title: 'Instant Digital Receipt & Consultation',
                description:
                  'Receive your digital receipt immediately and check in smoothly for your consultation.',
                icon: Receipt,
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.step}
                  className="relative rounded-2xl border border-slate-200/80 bg-white p-7 shadow-sm"
                >
                  <div className="flex items-center justify-between">
                    <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-teal-50 text-teal-600">
                      <Icon className="h-6 w-6" />
                    </span>
                    <span className="text-2xl font-extrabold text-slate-200">{item.step}</span>
                  </div>
                  <h3 className="mt-5 text-lg font-bold text-slate-900">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.description}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 6. Meet Our Specialists */}
      <section id="doctors" className="bg-white py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-teal-600">
                Expert Medical Team
              </p>
              <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
                Meet Our Specialists
              </h2>
            </div>
            <button
              type="button"
              onClick={handleBookClick}
              className="inline-flex items-center gap-1 rounded-xl bg-rose-500 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-rose-600"
            >
              Book An Appointment
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {doctorsLoading ? (
            <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((item) => (
                <div
                  key={item}
                  className="h-56 animate-pulse rounded-2xl border border-slate-200/80 bg-slate-50 p-6"
                />
              ))}
            </div>
          ) : doctors.length === 0 ? (
            <div className="mt-10 rounded-2xl border border-slate-200/80 bg-slate-50 p-8 text-center">
              <p className="text-sm font-medium text-slate-600">
                Specialist schedules are being updated. Sign in to view live availability and book.
              </p>
              <button
                type="button"
                onClick={handleBookClick}
                className="mt-4 inline-flex items-center gap-1 rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-700"
              >
                Go to Booking
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {doctors.slice(0, 6).map((doc) => {
                const fullName =
                  doc.name ||
                  [doc.firstName, doc.lastName].filter(Boolean).join(' ') ||
                  'Specialist Doctor';
                const departmentName =
                  doc.department?.name || doc.departmentName || doc.specialization || 'General Medicine';
                const availability =
                  doc.availability || doc.availableDays || 'Mon – Sat · By Appointment';

                return (
                  <div
                    key={doc.id || fullName}
                    className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm transition-shadow hover:shadow-md"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                          <Stethoscope className="h-6 w-6" />
                        </span>
                        <span className="rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-700">
                          {formatFee(doc.consultationFee ?? doc.fee)}
                        </span>
                      </div>
                      <h3 className="mt-4 text-lg font-bold text-slate-900">{fullName}</h3>
                      <p className="mt-1 text-sm font-medium text-teal-700">{departmentName}</p>
                      <p className="mt-3 flex items-center gap-1.5 text-xs text-slate-500">
                        <Clock className="h-3.5 w-3.5 text-slate-400" />
                        {availability}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={handleBookClick}
                      className="mt-6 inline-flex w-full items-center justify-center gap-1 rounded-xl bg-rose-500 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-rose-600"
                    >
                      Book Now
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* 7. Why Choose ApexHealth */}
      <section className="bg-slate-50 py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-teal-600">
              Built For Modern Care
            </p>
            <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
              Why Choose ApexHealth
            </h2>
          </div>

          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                title: 'Digital Medical Records (Auto-MRN)',
                description:
                  'Every patient receives a unified Medical Record Number for instant history access.',
                icon: FileText,
              },
              {
                title: 'Automated Consolidated Billing',
                description:
                  'Clear, itemized invoices combining consultations, diagnostics, and pharmacy.',
                icon: Receipt,
              },
              {
                title: 'Specialized Diagnostics',
                description:
                  'Integrated laboratory and imaging workflows with fast digital reporting.',
                icon: Activity,
              },
              {
                title: 'Role-Based Care Coordination',
                description:
                  'Seamless collaboration between doctors, receptionists, and care teams.',
                icon: Users,
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm"
                >
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-50 text-teal-600">
                    <Icon className="h-5 w-5" />
                  </span>
                  <h3 className="mt-4 text-base font-bold text-slate-900">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.description}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 8. Contact & Footer */}
      <footer id="contact" className="bg-slate-900 text-slate-300">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-3 lg:px-8">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-600 text-white">
                <HeartPulse className="h-5 w-5" />
              </span>
              <span className="text-xl font-extrabold tracking-tight text-white">
                Apex<span className="text-teal-400">Health</span>
              </span>
            </div>
            <p className="mt-4 text-sm leading-relaxed text-slate-400">
              Modern hospital management, eChannelling, and digital patient care built for speed,
              clarity, and clinical excellence.
            </p>
          </div>

          <div>
            <h4 className="text-sm font-bold uppercase tracking-wider text-white">Quick Links</h4>
            <ul className="mt-4 space-y-2.5 text-sm">
              {NAV_LINKS.map((item) => (
                <li key={item.href}>
                  <a href={item.href} className="transition-colors hover:text-teal-400">
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h4 className="text-sm font-bold uppercase tracking-wider text-white">Contact Us</h4>
            <ul className="mt-4 space-y-3 text-sm">
              <li className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-teal-400" />
                <span>120 Hospital Road, Colombo 08, Sri Lanka</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Phone className="h-4 w-4 shrink-0 text-teal-400" />
                <span>24/7 Emergency Hotline: +94 11 234 5678</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Mail className="h-4 w-4 shrink-0 text-teal-400" />
                <span>care@apexhealth.lk</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="border-t border-slate-800 px-4 py-5 text-center text-xs text-slate-500">
          © {new Date().getFullYear()} ApexHealth Hospital Management System. All rights reserved.
        </div>
      </footer>
    </div>
  );
}
