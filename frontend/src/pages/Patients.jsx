import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Edit3, Plus, Search, UserRound, UserX } from 'lucide-react';
import { EmptyState, ErrorState, LoadingState } from '../components/AsyncStates';
import Modal from '../components/Modal';
import { useAuth } from '../context/useAuth';
import api from '../services/api';

const pageSize = 10;

const dateForInput = (value) => {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10);
};

const initialForm = (patient) => ({
  user: patient?.user?._id || patient?.user || '',
  name: patient?.name || '',
  dateOfBirth: dateForInput(patient?.dateOfBirth),
  gender: patient?.gender || '',
  phone: patient?.phone || '',
  address: patient?.address || '',
  bloodGroup: patient?.bloodGroup || 'UNKNOWN',
  emergencyName: patient?.emergencyContact?.name || '',
  emergencyPhone: patient?.emergencyContact?.phone || '',
  emergencyRelation: patient?.emergencyContact?.relation || '',
  allergies: patient?.allergies?.join(', ') || '',
});

function PatientForm({ patient, onClose, onSaved }) {
  const [form, setForm] = useState(() => initialForm(patient));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const editing = Boolean(patient);

  const update = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }));

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    const body = {
      name: form.name.trim(),
      dateOfBirth: form.dateOfBirth,
      gender: form.gender,
      phone: form.phone.trim(),
      address: form.address.trim(),
      bloodGroup: form.bloodGroup,
      emergencyContact: {
        name: form.emergencyName.trim(),
        phone: form.emergencyPhone.trim(),
        relation: form.emergencyRelation.trim(),
      },
      allergies: form.allergies.split(',').map((item) => item.trim()).filter(Boolean),
    };
    if (!editing && form.user.trim()) body.user = form.user.trim();

    try {
      if (editing) {
        await api.put(`/patients/${patient._id}`, body);
      } else {
        await api.post('/patients', body);
      }
      onSaved();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to save this patient. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const inputClass = 'mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-800 outline-none transition focus:border-teal-600 focus:ring-4 focus:ring-teal-600/10';
  const labelClass = 'block text-xs font-semibold text-slate-600';

  return (
    <Modal
      description={editing ? 'Update profile and contact information.' : 'Add a patient profile to the hospital directory.'}
      onClose={onClose}
      title={editing ? 'Edit patient' : 'Add patient'}
    >
      <form className="space-y-5 px-5 py-5 sm:px-6" onSubmit={submit}>
        {error && <ErrorState message={error} />}
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={`${labelClass} sm:col-span-2`}>
            Full name
            <input className={inputClass} onChange={update('name')} required value={form.name} />
          </label>
          {!editing && (
            <label className={`${labelClass} sm:col-span-2`}>
              Linked patient user ID <span className="font-normal text-slate-400">(optional for walk-in patients)</span>
              <input className={inputClass} onChange={update('user')} placeholder="MongoDB ObjectId" value={form.user} />
            </label>
          )}
          <label className={labelClass}>
            Date of birth
            <input className={inputClass} max={new Date().toISOString().slice(0, 10)} onChange={update('dateOfBirth')} required type="date" value={form.dateOfBirth} />
          </label>
          <label className={labelClass}>
            Gender
            <select className={inputClass} onChange={update('gender')} required value={form.gender}>
              <option value="">Select gender</option>
              <option value="FEMALE">Female</option>
              <option value="MALE">Male</option>
              <option value="OTHER">Other</option>
            </select>
          </label>
          <label className={labelClass}>
            Phone
            <input className={inputClass} onChange={update('phone')} required value={form.phone} />
          </label>
          <label className={labelClass}>
            Blood group
            <select className={inputClass} onChange={update('bloodGroup')} value={form.bloodGroup}>
              {['UNKNOWN', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((group) => (
                <option key={group} value={group}>{group === 'UNKNOWN' ? 'Unknown' : group}</option>
              ))}
            </select>
          </label>
          <label className={`${labelClass} sm:col-span-2`}>
            Address
            <textarea className={`${inputClass} min-h-20 py-3`} onChange={update('address')} required rows={2} value={form.address} />
          </label>
          <div className="sm:col-span-2">
            <p className="mb-3 text-xs font-semibold text-slate-700">Emergency contact</p>
            <div className="grid gap-4 sm:grid-cols-3">
              <label className={labelClass}>
                Name
                <input className={inputClass} onChange={update('emergencyName')} required value={form.emergencyName} />
              </label>
              <label className={labelClass}>
                Phone
                <input className={inputClass} onChange={update('emergencyPhone')} required value={form.emergencyPhone} />
              </label>
              <label className={labelClass}>
                Relation
                <input className={inputClass} onChange={update('emergencyRelation')} required value={form.emergencyRelation} />
              </label>
            </div>
          </div>
          <label className={`${labelClass} sm:col-span-2`}>
            Allergies <span className="font-normal text-slate-400">(comma separated)</span>
            <input className={inputClass} onChange={update('allergies')} placeholder="e.g. Penicillin, latex" value={form.allergies} />
          </label>
        </div>
        <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
          <button className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50" onClick={onClose} type="button">
            Cancel
          </button>
          <button className="rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60" disabled={saving} type="submit">
            {saving ? 'Saving…' : editing ? 'Save changes' : 'Create patient'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export default function Patients() {
  const { user } = useAuth();
  const canManage = ['ADMIN', 'RECEPTIONIST'].includes(user?.role);
  const [patients, setPatients] = useState([]);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalPatients, setTotalPatients] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [formPatient, setFormPatient] = useState(undefined);
  const [deactivatingId, setDeactivatingId] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      setError('');
      try {
        const { data } = await api.get('/patients', {
          params: { search: search.trim(), page, limit: pageSize },
          signal: controller.signal,
        });
        setPatients(data.patients);
        setTotalPages(Math.max(1, data.totalPages));
        setTotalPatients(data.totalPatients);
      } catch (requestError) {
        if (!controller.signal.aborted) {
          setError(requestError.response?.data?.message || 'Unable to load patients.');
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [page, refresh, search]);

  const deactivate = async (patient) => {
    if (!window.confirm(`Deactivate ${patient.name}? They will no longer appear in active patient searches.`)) return;
    setDeactivatingId(patient._id);
    setError('');
    try {
      await api.patch(`/patients/${patient._id}/deactivate`);
      setRefresh((value) => value + 1);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to deactivate this patient.');
    } finally {
      setDeactivatingId('');
    }
  };

  const saved = () => {
    setFormPatient(undefined);
    setRefresh((value) => value + 1);
  };

  return (
    <div className="space-y-6">
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-teal-700">Care directory</p>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">Patients</h2>
          <p className="mt-1 text-sm text-slate-500">Search patient profiles and keep contact details current.</p>
        </div>
        {canManage && (
          <button className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-teal-800" onClick={() => setFormPatient(null)} type="button">
            <Plus aria-hidden="true" className="h-4 w-4" />
            Add patient
          </button>
        )}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white shadow-sm shadow-slate-900/[0.02]">
        <div className="flex flex-col gap-4 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="relative w-full sm:max-w-md">
            <Search aria-hidden="true" className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              aria-label="Search patients by name, MRN, or phone"
              className="h-11 w-full rounded-xl border border-slate-200 pl-10 pr-4 text-sm outline-none transition placeholder:text-slate-400 focus:border-teal-600 focus:ring-4 focus:ring-teal-600/10"
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Search name, MRN, or phone…"
              value={search}
            />
          </div>
          <p className="text-xs font-medium text-slate-500">
            {totalPatients.toLocaleString()} active {totalPatients === 1 ? 'patient' : 'patients'}
          </p>
        </div>

        {error && <div className="p-4 sm:px-5"><ErrorState message={error} onRetry={() => setRefresh((value) => value + 1)} /></div>}

        {loading ? (
          <LoadingState label="Loading patients" />
        ) : patients.length === 0 ? (
          <EmptyState
            action={canManage && !search ? (
              <button className="text-sm font-semibold text-teal-700 hover:text-teal-900" onClick={() => setFormPatient(null)} type="button">
                Add the first patient
              </button>
            ) : null}
            description={search ? 'Try another name, medical record number, or phone number.' : 'Patient profiles will appear here once they are added.'}
            title={search ? 'No matching patients' : 'No patients yet'}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left">
              <thead className="bg-slate-50/80 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">
                <tr>
                  <th className="px-5 py-3.5">Patient</th>
                  <th className="px-4 py-3.5">Date of birth</th>
                  <th className="px-4 py-3.5">Gender</th>
                  <th className="px-4 py-3.5">Phone</th>
                  <th className="px-4 py-3.5">Blood group</th>
                  {canManage && <th className="px-5 py-3.5 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {patients.map((patient) => (
                  <tr className="transition hover:bg-slate-50/70" key={patient._id}>
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-teal-50 text-teal-700">
                          <UserRound aria-hidden="true" className="h-4 w-4" />
                        </span>
                        <span>
                          <span className="block text-sm font-semibold text-slate-800">{patient.name}</span>
                          <span className="mt-0.5 block text-xs text-slate-400">{patient.mrn}</span>
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-4 text-sm text-slate-600">
                      {patient.dateOfBirth ? new Date(patient.dateOfBirth).toLocaleDateString() : '—'}
                    </td>
                    <td className="px-4 py-4 text-sm capitalize text-slate-600">{patient.gender?.toLowerCase() || '—'}</td>
                    <td className="px-4 py-4 text-sm text-slate-600">{patient.phone || '—'}</td>
                    <td className="px-4 py-4">
                      <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
                        {patient.bloodGroup && patient.bloodGroup !== 'UNKNOWN' ? patient.bloodGroup : 'Unknown'}
                      </span>
                    </td>
                    {canManage && (
                      <td className="px-5 py-4">
                        <div className="flex justify-end gap-2">
                          <button
                            aria-label={`Edit ${patient.name}`}
                            className="rounded-lg p-2 text-slate-500 hover:bg-teal-50 hover:text-teal-700"
                            onClick={() => setFormPatient(patient)}
                            type="button"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            aria-label={`Deactivate ${patient.name}`}
                            className="rounded-lg p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50"
                            disabled={deactivatingId === patient._id}
                            onClick={() => deactivate(patient)}
                            type="button"
                          >
                            <UserX className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {!loading && patients.length > 0 && (
          <footer className="flex items-center justify-between border-t border-slate-100 px-4 py-3.5 sm:px-5">
            <p className="text-xs text-slate-500">Page {page} of {totalPages}</p>
            <div className="flex gap-2">
              <button
                aria-label="Previous page"
                className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                disabled={page <= 1}
                onClick={() => setPage((value) => Math.max(1, value - 1))}
                type="button"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                aria-label="Next page"
                className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                disabled={page >= totalPages}
                onClick={() => setPage((value) => Math.min(totalPages, value + 1))}
                type="button"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </footer>
        )}
      </section>

      {formPatient !== undefined && (
        <PatientForm
          key={formPatient?._id || 'new-patient'}
          onClose={() => setFormPatient(undefined)}
          onSaved={saved}
          patient={formPatient}
        />
      )}
    </div>
  );
}
