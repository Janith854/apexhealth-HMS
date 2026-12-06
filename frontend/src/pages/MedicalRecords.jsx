import { useEffect, useMemo, useState } from 'react';
import {
  ClipboardPlus,
  FileText,
  Plus,
  Printer,
  Stethoscope,
  Trash2,
} from 'lucide-react';
import { EmptyState, ErrorState, LoadingState } from '../components/AsyncStates';
import { useAuth } from '../context/useAuth';
import api from '../services/api';

const inputClass = 'mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-800 outline-none transition focus:border-teal-600 focus:ring-4 focus:ring-teal-600/10';
const labelClass = 'block text-xs font-semibold text-slate-600';
const textAreaClass = `${inputClass} min-h-24 py-3`;

const formatDate = (value) => {
  if (!value) return 'Not specified';
  const date = new Date(`${String(value).slice(0, 10)}T00:00:00`);
  return Number.isNaN(date.getTime()) ? 'Not specified' : date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
};

const appointmentDate = (appointment) => {
  if (!appointment?.date) return 'Date unavailable';
  const date = new Date(`${String(appointment.date).slice(0, 10)}T00:00:00`);
  return Number.isNaN(date.getTime()) ? 'Date unavailable' : date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
};

function PrescriptionPrint({ record }) {
  const appointment = record.appointment;

  return (
    <article className="print-document mx-auto hidden max-w-3xl bg-white p-8 text-slate-900">
      <header className="flex items-start justify-between gap-6 border-b-2 border-teal-800 pb-5">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-teal-800">ApexHealth</p>
          <h1 className="mt-1 text-2xl font-bold">Medical prescription</h1>
          <p className="mt-1 text-sm text-slate-600">Confidential patient document</p>
        </div>
        <div className="text-right text-sm">
          <p className="font-semibold">{record.doctor?.user?.name || 'Treating doctor'}</p>
          <p className="text-slate-600">{record.doctor?.specialization || 'Medical practitioner'}</p>
          <p className="mt-2 text-slate-600">Issued {formatDate(record.createdAt)}</p>
        </div>
      </header>

      <section className="grid grid-cols-2 gap-4 border-b border-slate-200 py-5 text-sm">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Patient</p>
          <p className="mt-1 font-semibold">{record.patient?.name || 'Patient'}</p>
          {record.patient?.mrn && <p className="text-slate-600">MRN: {record.patient.mrn}</p>}
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Consultation</p>
          <p className="mt-1 font-semibold">{appointmentDate(appointment)}</p>
          {appointment?.startTime && <p className="text-slate-600">{appointment.startTime}{appointment.endTime ? `–${appointment.endTime}` : ''}</p>}
        </div>
      </section>

      <section className="space-y-4 border-b border-slate-200 py-5 text-sm">
        <div>
          <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500">Chief complaint</h2>
          <p className="mt-1 leading-6">{record.complaint}</p>
        </div>
        <div>
          <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500">Diagnosis</h2>
          <p className="mt-1 leading-6">{record.diagnosis}</p>
        </div>
        {record.notes && (
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500">Clinical notes</h2>
            <p className="mt-1 whitespace-pre-wrap leading-6">{record.notes}</p>
          </div>
        )}
      </section>

      <section className="py-5">
        <h2 className="text-lg font-bold">Rx</h2>
        {record.prescription?.length ? (
          <table className="mt-3 w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-300 text-xs uppercase tracking-wide text-slate-500">
                <th className="py-2 pr-3">Medicine</th>
                <th className="py-2 pr-3">Dosage</th>
                <th className="py-2 pr-3">Frequency</th>
                <th className="py-2">Duration</th>
              </tr>
            </thead>
            <tbody>
              {record.prescription.map((medicine, index) => (
                <tr className="border-b border-slate-100" key={`${medicine.medicineName}-${index}`}>
                  <td className="py-3 pr-3 font-semibold">{medicine.medicineName}</td>
                  <td className="py-3 pr-3">{medicine.dosage}</td>
                  <td className="py-3 pr-3">{medicine.frequency}</td>
                  <td className="py-3">{medicine.duration}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="mt-2 text-sm text-slate-600">No medicines prescribed.</p>
        )}
      </section>

      {record.followUpDate && (
        <p className="border-t border-slate-200 pt-4 text-sm">
          <span className="font-semibold">Follow-up:</span> {formatDate(record.followUpDate)}
        </p>
      )}

      <footer className="mt-16 border-t border-slate-300 pt-3 text-xs text-slate-500">
        This document contains confidential health information. Keep it secure.
      </footer>
    </article>
  );
}

export default function MedicalRecords() {
  const { user } = useAuth();
  const isDoctor = user?.role === 'DOCTOR';
  const [records, setRecords] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [selectedAppointment, setSelectedAppointment] = useState('');
  const [patientFilter, setPatientFilter] = useState('');
  const [complaint, setComplaint] = useState('');
  const [diagnosis, setDiagnosis] = useState('');
  const [notes, setNotes] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [prescription, setPrescription] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingAppointments, setLoadingAppointments] = useState(isDoctor);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [appointmentError, setAppointmentError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [notice, setNotice] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [printRecord, setPrintRecord] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    api.get('/medical-records', { signal: controller.signal })
      .then(({ data }) => setRecords(data.records))
      .catch((requestError) => {
        if (!controller.signal.aborted) {
          setError(requestError.response?.data?.message || 'Unable to load medical history.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [refresh]);

  useEffect(() => {
    if (!isDoctor) return undefined;
    const controller = new AbortController();
    api.get('/appointments', { params: { status: 'SCHEDULED' }, signal: controller.signal })
      .then(({ data }) => setAppointments(data.appointments))
      .catch((requestError) => {
        if (!controller.signal.aborted) {
          setAppointmentError(requestError.response?.data?.message || 'Unable to load your scheduled consultations.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingAppointments(false);
      });
    return () => controller.abort();
  }, [isDoctor, refresh]);

  useEffect(() => {
    if (!printRecord) return undefined;
    const afterPrint = () => setPrintRecord(null);
    window.addEventListener('afterprint', afterPrint);
    window.print();
    return () => window.removeEventListener('afterprint', afterPrint);
  }, [printRecord]);

  const patientOptions = useMemo(() => {
    const patients = new Map();
    records.forEach((record) => {
      if (record.patient?._id) {
        patients.set(record.patient._id, record.patient);
      }
    });
    return [...patients.values()].sort((first, second) => first.name.localeCompare(second.name));
  }, [records]);

  const visibleRecords = useMemo(() => {
    const filtered = patientFilter
      ? records.filter((record) => record.patient?._id === patientFilter)
      : records;
    return [...filtered].sort((first, second) => new Date(first.createdAt) - new Date(second.createdAt));
  }, [patientFilter, records]);

  const selectedAppointmentData = appointments.find((appointment) => appointment._id === selectedAppointment);

  const updatePrescription = (index, field, value) => {
    setPrescription((current) => current.map((medicine, medicineIndex) => (
      medicineIndex === index ? { ...medicine, [field]: value } : medicine
    )));
  };

  const resetForm = () => {
    setSelectedAppointment('');
    setComplaint('');
    setDiagnosis('');
    setNotes('');
    setFollowUpDate('');
    setPrescription([]);
  };

  const submitRecord = async (event) => {
    event.preventDefault();
    setSaving(true);
    setSaveError('');
    setNotice('');
    const body = {
      appointmentId: selectedAppointment,
      complaint: complaint.trim(),
      diagnosis: diagnosis.trim(),
      notes: notes.trim(),
      followUpDate: followUpDate || null,
      prescription: prescription.map((medicine) => ({
        medicineName: medicine.medicineName.trim(),
        dosage: medicine.dosage.trim(),
        frequency: medicine.frequency.trim(),
        duration: medicine.duration.trim(),
      })),
    };

    try {
      const { data } = await api.post('/medical-records', body);
      const invoiceMessage = data.invoice?._id ? ' An invoice was created for the consultation.' : '';
      setNotice(`Consultation completed and medical record saved.${invoiceMessage}`);
      resetForm();
      setLoading(true);
      setLoadingAppointments(true);
      setRefresh((value) => value + 1);
    } catch (requestError) {
      setSaveError(requestError.response?.data?.message || 'Unable to complete this consultation.');
    } finally {
      setSaving(false);
    }
  };

  const retryHistory = () => {
    setLoading(true);
    setLoadingAppointments(isDoctor);
    setError('');
    setAppointmentError('');
    setRefresh((value) => value + 1);
  };

  return (
    <div className="space-y-6">
      {printRecord && <PrescriptionPrint record={printRecord} />}

      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-teal-700">Clinical care</p>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">Medical records</h2>
          <p className="mt-1 text-sm text-slate-500">
            {isDoctor ? 'Complete consultations and review your patients’ medical history.' : 'Review your medical history and prescriptions.'}
          </p>
        </div>
      </section>

      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status">
          {notice}
        </div>
      )}
      {error && <ErrorState message={error} onRetry={retryHistory} />}

      {isDoctor && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm shadow-slate-900/[0.02] sm:p-6">
          <div className="mb-5 flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
              <ClipboardPlus aria-hidden="true" className="h-5 w-5" />
            </span>
            <div>
              <h3 className="text-base font-semibold text-slate-900">Complete a consultation</h3>
              <p className="mt-1 text-xs text-slate-500">Saving completes the appointment. Prepaid visits are billed only for additional services.</p>
            </div>
          </div>

          {appointmentError && <ErrorState message={appointmentError} onRetry={retryHistory} />}
          {loadingAppointments ? (
            <LoadingState className="py-8" label="Loading scheduled consultations" />
          ) : appointmentError ? null : appointments.length === 0 ? (
            <EmptyState description="Scheduled consultations assigned to you will appear here." title="No consultations to complete" />
          ) : (
            <form className="space-y-5" onSubmit={submitRecord}>
              {saveError && <ErrorState message={saveError} />}
              <label className={labelClass}>
                Scheduled appointment
                <select
                  className={inputClass}
                  onChange={(event) => setSelectedAppointment(event.target.value)}
                  required
                  value={selectedAppointment}
                >
                  <option value="">Select a patient appointment</option>
                  {appointments.map((appointment) => (
                    <option key={appointment._id} value={appointment._id}>
                      {appointment.patient?.name || 'Patient'} · {appointmentDate(appointment)} · {appointment.startTime}
                    </option>
                  ))}
                </select>
              </label>

              {selectedAppointmentData && (
                <div className="flex flex-wrap gap-x-6 gap-y-2 rounded-xl bg-slate-50 px-4 py-3 text-xs text-slate-600">
                  <span><strong className="text-slate-800">Patient:</strong> {selectedAppointmentData.patient?.name || 'Patient'}{selectedAppointmentData.patient?.mrn ? ` · ${selectedAppointmentData.patient.mrn}` : ''}</span>
                  <span><strong className="text-slate-800">Visit reason:</strong> {selectedAppointmentData.reason || 'Not provided'}</span>
                </div>
              )}

              <div className="grid gap-4 md:grid-cols-2">
                <label className={labelClass}>
                  Chief complaint
                  <textarea className={textAreaClass} onChange={(event) => setComplaint(event.target.value)} required value={complaint} />
                </label>
                <label className={labelClass}>
                  Diagnosis
                  <textarea className={textAreaClass} onChange={(event) => setDiagnosis(event.target.value)} required value={diagnosis} />
                </label>
              </div>
              <label className={labelClass}>
                Clinical notes
                <textarea className={`${textAreaClass} min-h-20`} onChange={(event) => setNotes(event.target.value)} value={notes} />
              </label>
              <label className={`${labelClass} max-w-xs`}>
                Follow-up date <span className="font-normal text-slate-400">(optional)</span>
                <input className={inputClass} min={new Date().toISOString().slice(0, 10)} onChange={(event) => setFollowUpDate(event.target.value)} type="date" value={followUpDate} />
              </label>

              <section className="rounded-xl border border-slate-200 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h4 className="text-sm font-semibold text-slate-800">Prescription</h4>
                    <p className="mt-1 text-xs text-slate-500">Add medicines prescribed during this consultation.</p>
                  </div>
                  <button
                    className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 px-3 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-50"
                    onClick={() => setPrescription((current) => [...current, { medicineName: '', dosage: '', frequency: '', duration: '' }])}
                    type="button"
                  >
                    <Plus aria-hidden="true" className="h-4 w-4" />
                    Add medicine
                  </button>
                </div>
                {prescription.length === 0 ? (
                  <p className="mt-4 rounded-lg bg-slate-50 px-4 py-3 text-xs text-slate-500">No medicines added.</p>
                ) : (
                  <div className="mt-4 space-y-3">
                    {prescription.map((medicine, index) => (
                      <div className="grid gap-3 rounded-xl bg-slate-50 p-3 sm:grid-cols-2 xl:grid-cols-[1.2fr_1fr_1fr_1fr_auto]" key={`medicine-${index}`}>
                        <label className={labelClass}>
                          Medicine name
                          <input className={inputClass} onChange={(event) => updatePrescription(index, 'medicineName', event.target.value)} required value={medicine.medicineName} />
                        </label>
                        <label className={labelClass}>
                          Dosage
                          <input className={inputClass} onChange={(event) => updatePrescription(index, 'dosage', event.target.value)} placeholder="e.g. 500 mg" required value={medicine.dosage} />
                        </label>
                        <label className={labelClass}>
                          Frequency
                          <input className={inputClass} onChange={(event) => updatePrescription(index, 'frequency', event.target.value)} placeholder="e.g. Twice daily" required value={medicine.frequency} />
                        </label>
                        <label className={labelClass}>
                          Duration
                          <input className={inputClass} onChange={(event) => updatePrescription(index, 'duration', event.target.value)} placeholder="e.g. 5 days" required value={medicine.duration} />
                        </label>
                        <button
                          aria-label={`Remove medicine ${index + 1}`}
                          className="self-end rounded-lg p-2.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          onClick={() => setPrescription((current) => current.filter((_, medicineIndex) => medicineIndex !== index))}
                          type="button"
                        >
                          <Trash2 aria-hidden="true" className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <div className="flex justify-end border-t border-slate-100 pt-4">
                <button className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60" disabled={saving} type="submit">
                  <Stethoscope aria-hidden="true" className="h-4 w-4" />
                  {saving ? 'Saving consultation…' : 'Complete consultation'}
                </button>
              </div>
            </form>
          )}
        </section>
      )}

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm shadow-slate-900/[0.02]">
        <div className="flex flex-col justify-between gap-3 border-b border-slate-100 px-4 py-4 sm:flex-row sm:items-center sm:px-5">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <FileText aria-hidden="true" className="h-4 w-4 text-teal-700" />
              Medical history timeline
            </h3>
            <p className="mt-1 text-xs text-slate-500">{visibleRecords.length} {visibleRecords.length === 1 ? 'record' : 'records'}</p>
          </div>
          {isDoctor && patientOptions.length > 0 && (
            <label className={`${labelClass} w-full sm:max-w-xs`}>
              Patient
              <select className={inputClass} onChange={(event) => setPatientFilter(event.target.value)} value={patientFilter}>
                <option value="">All my patients</option>
                {patientOptions.map((patient) => (
                  <option key={patient._id} value={patient._id}>{patient.name}{patient.mrn ? ` · ${patient.mrn}` : ''}</option>
                ))}
              </select>
            </label>
          )}
        </div>

        {loading ? (
          <LoadingState label="Loading medical history" />
        ) : error && records.length === 0 ? (
          <div className="px-4 py-8 text-center text-sm text-slate-500">Medical history is unavailable.</div>
        ) : visibleRecords.length === 0 ? (
          <EmptyState
            description={patientFilter ? 'No history is available for this patient yet.' : 'Completed consultations and prescriptions will appear here.'}
            title="No medical records yet"
          />
        ) : (
          <div className="relative space-y-0 px-4 py-5 sm:px-6">
            <div aria-hidden="true" className="absolute bottom-8 left-[2.4rem] top-8 w-px bg-slate-200 sm:left-[2.9rem]" />
            {visibleRecords.map((record) => (
              <article className="relative grid gap-3 pb-6 last:pb-0 sm:grid-cols-[8rem_1fr]" key={record._id}>
                <div className="flex items-start gap-3 sm:block">
                  <span className="relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-4 border-white bg-teal-100 text-teal-800">
                    <ClipboardPlus aria-hidden="true" className="h-3.5 w-3.5" />
                  </span>
                  <p className="pt-1 text-xs font-semibold text-slate-500 sm:pl-0">{formatDate(record.createdAt)}</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-teal-700">{record.patient?.name || 'Patient'}{record.patient?.mrn ? ` · ${record.patient.mrn}` : ''}</p>
                      <h4 className="mt-1 text-sm font-semibold text-slate-900">{record.diagnosis}</h4>
                      <p className="mt-1 text-xs text-slate-500">Complaint: {record.complaint}</p>
                    </div>
                    <button
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                      onClick={() => setPrintRecord(record)}
                      type="button"
                    >
                      <Printer aria-hidden="true" className="h-3.5 w-3.5" />
                      Print
                    </button>
                  </div>
                  {record.notes && <p className="mt-3 whitespace-pre-wrap text-xs leading-5 text-slate-600">{record.notes}</p>}
                  <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-500">
                    {record.doctor?.user?.name && <span>Doctor: {record.doctor.user.name}</span>}
                    {record.followUpDate && <span>Follow-up: {formatDate(record.followUpDate)}</span>}
                    <span>{record.prescription?.length || 0} prescribed {record.prescription?.length === 1 ? 'medicine' : 'medicines'}</span>
                  </div>
                  {record.prescription?.length > 0 && (
                    <ul className="mt-3 flex flex-wrap gap-2">
                      {record.prescription.map((medicine, index) => (
                        <li className="rounded-lg bg-teal-50 px-2.5 py-1.5 text-[11px] text-teal-900" key={`${record._id}-${index}`}>
                          <strong>{medicine.medicineName}</strong> · {medicine.dosage} · {medicine.frequency} · {medicine.duration}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
