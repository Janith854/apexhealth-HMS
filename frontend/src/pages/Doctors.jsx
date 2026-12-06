import { useEffect, useState } from 'react';
import { Building2, CalendarClock, Plus, Search, Stethoscope } from 'lucide-react';
import { EmptyState, ErrorState, LoadingState } from '../components/AsyncStates';
import Modal from '../components/Modal';
import { useAuth } from '../context/useAuth';
import api from '../services/api';

const days = [
  { value: 0, label: 'Sunday' },
  { value: 1, label: 'Monday' },
  { value: 2, label: 'Tuesday' },
  { value: 3, label: 'Wednesday' },
  { value: 4, label: 'Thursday' },
  { value: 5, label: 'Friday' },
  { value: 6, label: 'Saturday' },
];

const inputClass = 'mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-800 outline-none transition focus:border-teal-600 focus:ring-4 focus:ring-teal-600/10';
const labelClass = 'block text-xs font-semibold text-slate-600';

function DepartmentForm({ onClose, onSaved }) {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await api.post('/departments', { name: name.trim(), code: code.trim().toUpperCase() });
      onSaved();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to create the department.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal description="Add a department to the public care directory." onClose={onClose} title="Create department" width="max-w-lg">
      <form className="space-y-4 px-5 py-5 sm:px-6" onSubmit={submit}>
        {error && <ErrorState message={error} />}
        <label className={labelClass}>
          Department name
          <input className={inputClass} onChange={(event) => setName(event.target.value)} placeholder="e.g. Cardiology" required value={name} />
        </label>
        <label className={labelClass}>
          Department code
          <input className={inputClass} maxLength={12} onChange={(event) => setCode(event.target.value)} placeholder="e.g. CARD" required value={code} />
        </label>
        <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
          <button className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50" onClick={onClose} type="button">Cancel</button>
          <button className="rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60" disabled={saving} type="submit">
            {saving ? 'Saving…' : 'Create department'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function DoctorForm({ departments, onClose, onSaved }) {
  const [user, setUser] = useState('');
  const [doctorSearch, setDoctorSearch] = useState('');
  const [doctorUsers, setDoctorUsers] = useState([]);
  const [loadingDoctorUsers, setLoadingDoctorUsers] = useState(true);
  const [doctorUsersError, setDoctorUsersError] = useState('');
  const [doctorUsersAttempt, setDoctorUsersAttempt] = useState(0);
  const [department, setDepartment] = useState(departments[0]?._id || '');
  const [specialization, setSpecialization] = useState('');
  const [consultationFee, setConsultationFee] = useState('');
  const [slotDuration, setSlotDuration] = useState('30');
  const [availability, setAvailability] = useState(
    days.map((day) => ({
      ...day,
      enabled: day.value >= 1 && day.value <= 5,
      startTime: '09:00',
      endTime: '17:00',
    })),
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    api.get('/auth/available-doctors', {
      signal: controller.signal,
    })
      .then(({ data }) => setDoctorUsers(data.users))
      .catch((requestError) => {
        if (!controller.signal.aborted) {
          setDoctorUsersError(requestError.response?.data?.message || 'Unable to load available doctor accounts.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingDoctorUsers(false);
      });
    return () => controller.abort();
  }, [doctorUsersAttempt]);

  const retryDoctorUsers = () => {
    setLoadingDoctorUsers(true);
    setDoctorUsersError('');
    setDoctorUsersAttempt((attempt) => attempt + 1);
  };

  const filteredDoctorUsers = doctorUsers.filter((doctorUser) => {
    const query = doctorSearch.trim().toLowerCase();
    return !query || `${doctorUser.name} ${doctorUser.email}`.toLowerCase().includes(query);
  });

  const toggleDay = (dayOfWeek) => {
    setAvailability((current) => current.map((day) => (
      day.value === dayOfWeek ? { ...day, enabled: !day.enabled } : day
    )));
  };
  const updateDayTime = (dayOfWeek, field, value) => {
    setAvailability((current) => current.map((day) => (
      day.value === dayOfWeek ? { ...day, [field]: value } : day
    )));
  };

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    const weeklyAvailability = availability
      .filter((day) => day.enabled)
      .map(({ value, startTime, endTime }) => ({
        dayOfWeek: value,
        startTime,
        endTime,
      }));

    try {
      await api.post('/doctors', {
        user: user.trim(),
        department,
        specialization: specialization.trim(),
        consultationFee: Number(consultationFee),
        slotDuration: Number(slotDuration),
        weeklyAvailability,
      });
      onSaved();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to create the doctor profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      description="Connect an active doctor user account to a department and schedule."
      onClose={onClose}
      title="Add doctor profile"
      width="max-w-3xl"
    >
      <form className="space-y-5 px-5 py-5 sm:px-6" onSubmit={submit}>
        {error && <ErrorState message={error} />}
        {doctorUsersError && <ErrorState message={doctorUsersError} onRetry={retryDoctorUsers} />}
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={`${labelClass} sm:col-span-2`}>
            Search doctor account
            <input
              aria-label="Search doctor accounts"
              className={inputClass}
              onChange={(event) => {
                setDoctorSearch(event.target.value);
                setUser('');
              }}
              placeholder="Search by name or email"
              type="search"
              value={doctorSearch}
            />
          </label>
          <label className={`${labelClass} sm:col-span-2`}>
            Doctor user
            <select
              className={inputClass}
              disabled={loadingDoctorUsers || filteredDoctorUsers.length === 0}
              onChange={(event) => setUser(event.target.value)}
              required
              value={user}
            >
              <option value="">
                {loadingDoctorUsers ? 'Loading doctor accounts…' : filteredDoctorUsers.length ? 'Select a doctor' : 'No matching doctor accounts'}
              </option>
              {filteredDoctorUsers.map((doctorUser) => (
                <option key={doctorUser._id} value={doctorUser._id}>
                  {doctorUser.name} · {doctorUser.email}
                </option>
              ))}
            </select>
            {!loadingDoctorUsers && !doctorUsersError && doctorUsers.length === 0 && (
              <span className="mt-1.5 block text-[11px] font-normal text-slate-400">
                No unlinked active doctor accounts are available. Create a doctor staff account first.
              </span>
            )}
          </label>
          <label className={labelClass}>
            Department
            <select className={inputClass} onChange={(event) => setDepartment(event.target.value)} required value={department}>
              <option value="">Select department</option>
              {departments.map((item) => <option key={item._id} value={item._id}>{item.name}</option>)}
            </select>
          </label>
          <label className={labelClass}>
            Specialization
            <input className={inputClass} onChange={(event) => setSpecialization(event.target.value)} placeholder="e.g. Cardiology" required value={specialization} />
          </label>
          <label className={labelClass}>
            Consultation fee
            <input className={inputClass} min="0" onChange={(event) => setConsultationFee(event.target.value)} required step="0.01" type="number" value={consultationFee} />
          </label>
          <label className={labelClass}>
            Slot duration
            <select className={inputClass} onChange={(event) => setSlotDuration(event.target.value)} value={slotDuration}>
              {[15, 20, 30, 45, 60].map((minutes) => <option key={minutes} value={minutes}>{minutes} minutes</option>)}
            </select>
          </label>
        </div>

        <fieldset className="rounded-2xl border border-slate-200 p-4">
          <legend className="px-2 text-xs font-semibold text-slate-700">Weekly availability</legend>
          <div className="space-y-3">
            {availability.map((day) => (
              <div className="grid items-center gap-3 sm:grid-cols-[145px_1fr_1fr]" key={day.value}>
                <label className="flex items-center gap-2 text-xs font-medium text-slate-600">
                  <input checked={day.enabled} className="h-4 w-4 rounded border-slate-300 accent-teal-700" onChange={() => toggleDay(day.value)} type="checkbox" />
                  {day.label}
                </label>
                <input
                  aria-label={`${day.label} start time`}
                  className={`${inputClass} mt-0`}
                  disabled={!day.enabled}
                  onChange={(event) => updateDayTime(day.value, 'startTime', event.target.value)}
                  type="time"
                  value={day.startTime}
                />
                <input
                  aria-label={`${day.label} end time`}
                  className={`${inputClass} mt-0`}
                  disabled={!day.enabled}
                  onChange={(event) => updateDayTime(day.value, 'endTime', event.target.value)}
                  type="time"
                  value={day.endTime}
                />
              </div>
            ))}
          </div>
        </fieldset>

        <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
          <button className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50" onClick={onClose} type="button">Cancel</button>
          <button className="rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60" disabled={saving || !departments.length || loadingDoctorUsers || !user} type="submit">
            {saving ? 'Saving…' : 'Create doctor profile'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export default function Doctors() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const [departments, setDepartments] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [department, setDepartment] = useState('');
  const [specialization, setSpecialization] = useState('');
  const [loadingDepartments, setLoadingDepartments] = useState(true);
  const [loadingDoctors, setLoadingDoctors] = useState(true);
  const [departmentError, setDepartmentError] = useState('');
  const [doctorError, setDoctorError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [modal, setModal] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    api.get('/departments', { signal: controller.signal })
      .then(({ data }) => setDepartments(data.departments))
      .catch((requestError) => {
        if (!controller.signal.aborted) {
          setDepartmentError(requestError.response?.data?.message || 'Unable to load departments.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingDepartments(false);
      });
    return () => controller.abort();
  }, [refresh]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      api.get('/doctors', {
        params: {
          ...(department ? { department } : {}),
          ...(specialization.trim() ? { specialization: specialization.trim() } : {}),
        },
        signal: controller.signal,
      })
        .then(({ data }) => setDoctors(data.doctors))
        .catch((requestError) => {
          if (!controller.signal.aborted) {
            setDoctorError(requestError.response?.data?.message || 'Unable to load the doctor directory.');
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoadingDoctors(false);
        });
    }, 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [department, refresh, specialization]);

  const saved = () => {
    setModal('');
    setLoadingDepartments(true);
    setLoadingDoctors(true);
    setDepartmentError('');
    setDoctorError('');
    setRefresh((value) => value + 1);
  };

  const reloadDirectory = () => {
    setLoadingDepartments(true);
    setLoadingDoctors(true);
    setDepartmentError('');
    setDoctorError('');
    setRefresh((value) => value + 1);
  };

  const updateDirectoryFilter = (setter, value) => {
    setLoadingDoctors(true);
    setDoctorError('');
    setter(value);
  };

  return (
    <div className="space-y-6">
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-teal-700">Find a specialist</p>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">Doctors</h2>
          <p className="mt-1 text-sm text-slate-500">Browse active doctors by department or specialty.</p>
        </div>
        {isAdmin && (
          <div className="flex flex-wrap gap-2">
            <button className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50" onClick={() => setModal('department')} type="button">
              <Building2 aria-hidden="true" className="h-4 w-4" />
              Add department
            </button>
            <button className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-3.5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800" onClick={() => setModal('doctor')} type="button">
              <Plus aria-hidden="true" className="h-4 w-4" />
              Add doctor
            </button>
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm shadow-slate-900/[0.02] sm:p-5">
        <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(220px,0.65fr)]">
          <label className="relative block">
            <Search aria-hidden="true" className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              aria-label="Filter by specialization"
              className="h-11 w-full rounded-xl border border-slate-200 pl-10 pr-4 text-sm outline-none focus:border-teal-600 focus:ring-4 focus:ring-teal-600/10"
              onChange={(event) => updateDirectoryFilter(setSpecialization, event.target.value)}
              placeholder="Search specialization…"
              value={specialization}
            />
          </label>
          <select
            aria-label="Filter by department"
            className={inputClass.replace('mt-1.5 ', 'mt-0 ')}
            disabled={loadingDepartments}
            onChange={(event) => updateDirectoryFilter(setDepartment, event.target.value)}
            value={department}
          >
            <option value="">All departments</option>
            {departments.map((item) => <option key={item._id} value={item._id}>{item.name}</option>)}
          </select>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>{doctors.length} {doctors.length === 1 ? 'doctor' : 'doctors'} found</span>
          {department && departments.find((item) => item._id === department) && (
            <button className="font-semibold text-teal-700 hover:text-teal-900" onClick={() => updateDirectoryFilter(setDepartment, '')} type="button">
              Clear department filter
            </button>
          )}
        </div>
      </section>

      {departmentError && <ErrorState message={departmentError} onRetry={reloadDirectory} />}
      {doctorError && <ErrorState message={doctorError} onRetry={reloadDirectory} />}

      {loadingDoctors ? (
        <LoadingState label="Loading doctor directory" />
      ) : doctors.length === 0 ? (
        <section className="rounded-2xl border border-slate-200 bg-white">
          <EmptyState
            description={specialization || department ? 'Try adjusting the department or specialty filters.' : 'Active doctor profiles will appear here.'}
            title={specialization || department ? 'No doctors match those filters' : 'No doctors listed yet'}
          />
        </section>
      ) : (
        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {doctors.map((doctor) => (
            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm shadow-slate-900/[0.02] transition hover:-translate-y-0.5 hover:shadow-md" key={doctor._id}>
              <div className="flex items-start justify-between gap-3">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-50 text-teal-700">
                  <Stethoscope aria-hidden="true" className="h-5 w-5" />
                </span>
                <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-emerald-700">Available</span>
              </div>
              <h3 className="mt-4 text-base font-semibold text-slate-900">{doctor.user?.name || 'Doctor'}</h3>
              <p className="mt-1 text-sm font-medium text-teal-700">{doctor.specialization}</p>
              <div className="mt-4 space-y-2 border-t border-slate-100 pt-4 text-xs text-slate-500">
                <p className="flex items-center gap-2">
                  <Building2 aria-hidden="true" className="h-4 w-4 text-slate-400" />
                  {doctor.department?.name || 'Department not listed'}
                </p>
                <p className="flex items-center gap-2">
                  <CalendarClock aria-hidden="true" className="h-4 w-4 text-slate-400" />
                  {doctor.slotDuration} min appointments
                </p>
              </div>
              <div className="mt-4 flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-3">
                <span className="text-xs font-medium text-slate-500">Consultation fee</span>
                <span className="text-sm font-bold text-slate-900">{Number(doctor.consultationFee).toFixed(2)}</span>
              </div>
            </article>
          ))}
        </section>
      )}

      {modal === 'department' && <DepartmentForm onClose={() => setModal('')} onSaved={saved} />}
      {modal === 'doctor' && (
        <DoctorForm departments={departments} onClose={() => setModal('')} onSaved={saved} />
      )}
    </div>
  );
}
