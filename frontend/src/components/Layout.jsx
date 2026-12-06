import { useState } from 'react';
import {
  Activity,
  Building2,
  CalendarDays,
  ClipboardPlus,
  FileHeart,
  LayoutDashboard,
  LogOut,
  Menu,
  ReceiptText,
  Stethoscope,
  UsersRound,
  X,
} from 'lucide-react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/useAuth';

const navigationByRole = {
  ADMIN: [
    { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard },
    { label: 'Patients', to: '/patients', icon: UsersRound },
    { label: 'Doctors', to: '/doctors', icon: Stethoscope },
    { label: 'Departments', to: '/departments', icon: Building2 },
    { label: 'Appointments', to: '/appointments', icon: CalendarDays },
    { label: 'Billing', to: '/invoices', icon: ReceiptText },
  ],
  DOCTOR: [
    { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard },
    { label: 'Doctors', to: '/doctors', icon: Stethoscope },
    { label: 'Patients', to: '/patients', icon: UsersRound },
    { label: 'Appointments', to: '/appointments', icon: CalendarDays },
    { label: 'Medical records', to: '/medical-records', icon: FileHeart },
  ],
  RECEPTIONIST: [
    { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard },
    { label: 'Patients', to: '/patients', icon: UsersRound },
    { label: 'Doctors', to: '/doctors', icon: Stethoscope },
    { label: 'Appointments', to: '/appointments', icon: CalendarDays },
    { label: 'Billing', to: '/invoices', icon: ReceiptText },
  ],
  PATIENT: [
    { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard },
    { label: 'Doctors', to: '/doctors', icon: Stethoscope },
    { label: 'Appointments', to: '/appointments', icon: CalendarDays },
    { label: 'Medical records', to: '/medical-records', icon: ClipboardPlus },
    { label: 'My invoices', to: '/invoices', icon: ReceiptText },
  ],
};

const pageTitles = {
  '/dashboard': 'Dashboard',
  '/patients': 'Patients',
  '/doctors': 'Doctors',
  '/departments': 'Departments',
  '/appointments': 'Appointments',
  '/medical-records': 'Medical records',
  '/invoices': 'Billing',
};

const initialsFor = (name = '') =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('') || 'AH';

export default function Layout() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const navigation = navigationByRole[user?.role] ?? [];
  const pageTitle = pageTitles[location.pathname] ?? 'ApexHealth';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {sidebarOpen && (
        <button
          aria-label="Close navigation menu"
          className="fixed inset-0 z-30 bg-slate-950/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          type="button"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[270px] flex-col border-r border-slate-200 bg-white transition-transform duration-200 lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-[76px] items-center justify-between border-b border-slate-100 px-6">
          <NavLink aria-label="ApexHealth dashboard" className="flex items-center gap-3" to="/dashboard">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-700 text-white shadow-sm">
              <Activity aria-hidden="true" className="h-5 w-5" />
            </span>
            <span>
              <span className="block text-[17px] font-bold tracking-tight text-slate-900">ApexHealth</span>
              <span className="block text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">
                Care management
              </span>
            </span>
          </NavLink>
          <button
            aria-label="Close navigation"
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 lg:hidden"
            onClick={() => setSidebarOpen(false)}
            type="button"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="px-5 pb-2 pt-7">
          <p className="px-3 text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400">Workspace</p>
        </div>
        <nav aria-label="Main navigation" className="flex-1 space-y-1 px-3">
          {navigation.map(({ label, to, icon: Icon }) => (
            <NavLink
              key={to}
              className={({ isActive }) =>
                `group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                  isActive
                    ? 'bg-teal-50 text-teal-800'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`
              }
              end={to === '/dashboard'}
              onClick={() => setSidebarOpen(false)}
              to={to}
            >
              <Icon aria-hidden="true" className="h-[18px] w-[18px] shrink-0" />
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="m-4 rounded-2xl bg-teal-50 p-4">
          <div className="mb-2 flex h-9 w-9 items-center justify-center rounded-xl bg-white text-teal-700 shadow-sm">
            <Activity aria-hidden="true" className="h-4 w-4" />
          </div>
          <p className="text-xs font-semibold text-slate-800">Care, connected.</p>
          <p className="mt-1 text-[11px] leading-5 text-slate-500">
            A clearer view of every step in the patient journey.
          </p>
        </div>
      </aside>

      <div className="min-h-screen lg:pl-[270px]">
        <header className="sticky top-0 z-20 flex h-[76px] items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-7 lg:px-9">
          <div className="flex items-center gap-3">
            <button
              aria-label="Open navigation"
              className="rounded-xl p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              onClick={() => setSidebarOpen(true)}
              type="button"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-slate-400">ApexHealth</p>
              <h1 className="mt-0.5 text-base font-semibold text-slate-900">{pageTitle}</h1>
            </div>
          </div>

          <div className="flex items-center gap-3 sm:gap-4">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-semibold text-slate-800">{user?.name}</p>
              <p className="mt-0.5 text-[11px] font-medium capitalize text-slate-500">
                {user?.role?.toLowerCase()}
              </p>
            </div>
            <span
              aria-label={`Signed in as ${user?.name}`}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-teal-100 text-xs font-bold text-teal-800"
            >
              {initialsFor(user?.name)}
            </span>
            <button
              className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
              onClick={logout}
              type="button"
            >
              <LogOut aria-hidden="true" className="h-4 w-4" />
              <span className="hidden sm:inline">Log out</span>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-7 sm:py-8 lg:px-9">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
