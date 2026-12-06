import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  CalendarCheck2,
  CircleDollarSign,
  Stethoscope,
  UsersRound,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../context/useAuth';
import api from '../services/api';

const cardsByRole = {
  ADMIN: [
    { key: 'appointmentsToday', label: "Today's appointments", icon: CalendarCheck2, tone: 'teal' },
    { key: 'activePatients', label: 'Active patients', icon: UsersRound, tone: 'blue' },
    { key: 'activeDoctors', label: 'Active doctors', icon: Stethoscope, tone: 'violet' },
    { key: 'activeDepartments', label: 'Departments', icon: Activity, tone: 'amber' },
  ],
  DOCTOR: [
    { key: 'appointmentsToday', label: "Today's appointments", icon: CalendarCheck2, tone: 'teal' },
    { key: 'scheduledAppointments', label: 'Scheduled appointments', icon: Activity, tone: 'blue' },
    { key: 'completedAppointments', label: 'Completed appointments', icon: CalendarCheck2, tone: 'violet' },
    { key: 'patientCount', label: 'Patients seen', icon: UsersRound, tone: 'amber' },
  ],
  RECEPTIONIST: [
    { key: 'appointmentsToday', label: "Today's appointments", icon: CalendarCheck2, tone: 'teal' },
    { key: 'activePatients', label: 'Active patients', icon: UsersRound, tone: 'blue' },
    { key: 'activeDoctors', label: 'Active doctors', icon: Stethoscope, tone: 'violet' },
    { key: 'outstandingBalance', label: 'Outstanding balance', icon: CircleDollarSign, tone: 'amber' },
  ],
  PATIENT: [
    { key: 'appointmentsToday', label: "Today's appointments", icon: CalendarCheck2, tone: 'teal' },
    { key: 'scheduledAppointments', label: 'Scheduled appointments', icon: Activity, tone: 'blue' },
    { key: 'completedAppointments', label: 'Completed appointments', icon: CalendarCheck2, tone: 'violet' },
    { key: 'outstandingBalance', label: 'Invoice balance', icon: CircleDollarSign, tone: 'amber' },
  ],
};

const tones = {
  teal: 'bg-teal-50 text-teal-700',
  blue: 'bg-blue-50 text-blue-700',
  violet: 'bg-violet-50 text-violet-700',
  amber: 'bg-amber-50 text-amber-700',
};

const statusColors = {
  SCHEDULED: '#0f766e',
  COMPLETED: '#60a5fa',
  CANCELLED: '#f59e0b',
};

const toMetricValue = (key, metrics) => {
  if (key === 'outstandingBalance') return metrics.outstandingInvoices?.balanceDue ?? 0;
  return metrics[key] ?? 0;
};

export default function Dashboard() {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const cards = useMemo(() => cardsByRole[user?.role] ?? [], [user?.role]);
  const appointmentsByDay = stats?.charts?.appointmentsByDay ?? [];
  const appointmentsByStatus = stats?.charts?.appointmentsByStatus ?? [];
  const displayName = user?.name?.trim().split(/\s+/)[0] || 'there';

  useEffect(() => {
    const controller = new AbortController();
    api.get('/dashboard/stats', { signal: controller.signal })
      .then(({ data }) => setStats(data))
      .catch((requestError) => {
        if (!controller.signal.aborted) {
          setError(requestError.response?.data?.message || 'Dashboard information is temporarily unavailable.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [attempt, user?.role]);

  const retryStats = () => {
    setLoading(true);
    setError('');
    setAttempt((value) => value + 1);
  };

  const metrics = stats?.metrics ?? {};

  return (
    <div className="space-y-7">
      <section className="overflow-hidden rounded-3xl bg-gradient-to-br from-teal-800 via-teal-700 to-cyan-800 px-6 py-7 text-white shadow-sm sm:px-8 sm:py-9">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-teal-100">Your care workspace</p>
        <div className="mt-3 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">Good to see you, {displayName}.</h2>
            <p className="mt-2 max-w-xl text-sm leading-6 text-teal-50/80">
              Here&apos;s a quick look at what&apos;s happening across your ApexHealth workspace.
            </p>
          </div>
          <span className="inline-flex w-fit items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-teal-50">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />
            {user?.role?.toLowerCase()} workspace
          </span>
        </div>
      </section>

      <section>
        <div className="mb-4 flex items-end justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-900">At a glance</h3>
            <p className="mt-1 text-sm text-slate-500">A summary tailored to your role.</p>
          </div>
          {loading && <span className="text-xs font-medium text-slate-400">Refreshing summary…</span>}
        </div>
        {error && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700" role="alert">
            <span>{error}</span>
            <button className="font-semibold underline underline-offset-2" onClick={retryStats} type="button">
              Try again
            </button>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {cards.map(({ key, label, icon: Icon, tone }) => (
            <article key={key} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm shadow-slate-900/[0.02]">
              <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${tones[tone]}`}>
                <Icon aria-hidden="true" className="h-[18px] w-[18px]" />
              </span>
              <p className="mt-5 text-2xl font-semibold tracking-tight text-slate-900">
                {loading || error ? '—' : key === 'outstandingBalance'
                  ? Number(toMetricValue(key, metrics)).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                  : Number(toMetricValue(key, metrics)).toLocaleString()}
              </p>
              <p className="mt-1 text-sm text-slate-500">{label}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="grid gap-4 xl:grid-cols-2">
        <article className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <div className="mb-5">
            <h3 className="text-sm font-semibold text-slate-900">Appointment activity</h3>
            <p className="mt-1 text-xs text-slate-500">Appointments over the last seven days</p>
          </div>
          {error ? (
            <div className="flex h-64 items-center justify-center rounded-xl bg-slate-50 px-5 text-center text-sm text-slate-500">
              Appointment chart data is unavailable.
            </div>
          ) : loading ? (
            <div className="h-64 animate-pulse rounded-xl bg-slate-50" />
          ) : appointmentsByDay.length ? (
            <ResponsiveContainer height={256} width="100%">
              <BarChart data={appointmentsByDay} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  axisLine={false}
                  dataKey="date"
                  tick={{ fill: '#94a3b8', fontSize: 11 }}
                  tickFormatter={(value) => new Date(`${value}T00:00:00`).toLocaleDateString(undefined, { weekday: 'short' })}
                  tickLine={false}
                />
                <YAxis allowDecimals={false} axisLine={false} tick={{ fill: '#94a3b8', fontSize: 11 }} tickLine={false} />
                <Tooltip
                  contentStyle={{ border: '1px solid #e2e8f0', borderRadius: 12, fontSize: 12 }}
                  labelFormatter={(value) => new Date(`${value}T00:00:00`).toLocaleDateString()}
                />
                <Bar dataKey="count" fill="#0f766e" name="Appointments" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-64 items-center justify-center rounded-xl bg-slate-50 px-5 text-center text-sm text-slate-500">
              No appointment activity to chart yet.
            </div>
          )}
        </article>

        <article className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <div className="mb-2">
            <h3 className="text-sm font-semibold text-slate-900">Appointment status</h3>
            <p className="mt-1 text-xs text-slate-500">Breakdown across your accessible appointments</p>
          </div>
          {error ? (
            <div className="flex h-64 items-center justify-center rounded-xl bg-slate-50 px-5 text-center text-sm text-slate-500">
              Appointment chart data is unavailable.
            </div>
          ) : loading ? (
            <div className="h-64 animate-pulse rounded-xl bg-slate-50" />
          ) : appointmentsByStatus.length ? (
            <div className="grid items-center gap-2 sm:grid-cols-[1fr_0.8fr]">
              <ResponsiveContainer height={250} width="100%">
                <PieChart>
                  <Pie
                    data={appointmentsByStatus}
                    dataKey="count"
                    innerRadius={58}
                    nameKey="status"
                    outerRadius={90}
                    paddingAngle={3}
                  >
                    {appointmentsByStatus.map((entry) => (
                      <Cell fill={statusColors[entry.status] || '#94a3b8'} key={entry.status} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ border: '1px solid #e2e8f0', borderRadius: 12, fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
              <div className="space-y-3 pb-2">
                {appointmentsByStatus.map(({ status, count }) => (
                  <div className="flex items-center justify-between gap-3" key={status}>
                    <span className="flex items-center gap-2 text-xs font-medium capitalize text-slate-600">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: statusColors[status] || '#94a3b8' }} />
                      {status.toLowerCase()}
                    </span>
                    <span className="text-sm font-semibold text-slate-900">{count.toLocaleString()}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex h-64 items-center justify-center rounded-xl bg-slate-50 px-5 text-center text-sm text-slate-500">
              No appointment statuses to summarize yet.
            </div>
          )}
        </article>
      </section>

      {!error && user?.role === 'ADMIN' && stats?.charts?.appointmentsByDepartment?.length > 0 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <h3 className="text-sm font-semibold text-slate-900">Appointments by department</h3>
          <p className="mt-1 text-xs text-slate-500">A comparison across hospital departments</p>
          <div className="mt-4">
            <ResponsiveContainer height={240} width="100%">
              <BarChart data={stats.charts.appointmentsByDepartment} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" vertical={false} />
                <XAxis axisLine={false} dataKey="department" tick={{ fill: '#64748b', fontSize: 11 }} tickLine={false} />
                <YAxis allowDecimals={false} axisLine={false} tick={{ fill: '#94a3b8', fontSize: 11 }} tickLine={false} />
                <Tooltip contentStyle={{ border: '1px solid #e2e8f0', borderRadius: 12, fontSize: 12 }} />
                <Bar dataKey="count" fill="#38b2ac" name="Appointments" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}
    </div>
  );
}
