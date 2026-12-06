import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  Clock3,
  CreditCard,
  RotateCcw,
  Search,
  Stethoscope,
  UserRound,
  X,
} from 'lucide-react';
import { EmptyState, ErrorState, LoadingState } from '../components/AsyncStates';
import Modal from '../components/Modal';
import { useAuth } from '../context/useAuth';
import api from '../services/api';

const today = () => new Date().toISOString().slice(0, 10);
const dateValue = (value) => {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10);
};
const inputClass = 'mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-800 outline-none transition focus:border-teal-600 focus:ring-4 focus:ring-teal-600/10';
const labelClass = 'block text-xs font-semibold text-slate-600';
const formatRs = (value) => `Rs. ${new Intl.NumberFormat('en-LK', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
}).format(Number(value) || 0)}`;

const isValidCardNumber = (number) => {
  if (!/^\d{16}$/.test(number)) return false;
  let sum = 0;
  let doubleDigit = false;
  for (let index = number.length - 1; index >= 0; index -= 1) {
    let digit = Number(number[index]);
    if (doubleDigit) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    doubleDigit = !doubleDigit;
  }
  return sum % 10 === 0;
};

const isValidCardExpiry = (expiry) => {
  const match = /^(0[1-9]|1[0-2])\/(\d{2})$/.exec(expiry);
  if (!match) return false;
  const month = Number(match[1]);
  const year = 2000 + Number(match[2]);
  const now = new Date();
  return year > now.getFullYear() || (year === now.getFullYear() && month >= now.getMonth() + 1);
};

function BookingPaymentStep({ amount, error, saving, onBack, onPay }) {
  const [cardNumber, setCardNumber] = useState('');
  const [expiry, setExpiry] = useState('');
  const [cvv, setCvv] = useState('');
  const [validationError, setValidationError] = useState('');

  const submit = (event) => {
    event.preventDefault();
    if (!isValidCardNumber(cardNumber)) {
      setValidationError('Enter a valid 16-digit card number.');
      return;
    }
    if (!isValidCardExpiry(expiry)) {
      setValidationError('Enter a valid, unexpired expiry date in MM/YY format.');
      return;
    }
    if (!/^\d{3,4}$/.test(cvv)) {
      setValidationError('Enter a valid 3- or 4-digit CVV.');
      return;
    }
    setValidationError('');
    onPay({ cardLast4: cardNumber.slice(-4) });
  };

  return (
    <Modal description="Enter simulated card details to prepay your appointment." onClose={onBack} title="Payment checkout" width="max-w-lg">
      <form className="space-y-5 px-5 py-5 sm:px-6" onSubmit={submit}>
        {(validationError || error) && <ErrorState message={validationError || error} />}
        <div className="rounded-2xl border border-teal-100 bg-teal-50 p-4">
          <div className="flex items-center justify-between text-sm text-slate-600">
            <span>Due now</span>
            <strong className="text-xl text-slate-900">{formatRs(amount)}</strong>
          </div>
          <p className="mt-2 text-xs text-teal-900">Payment simulation only. Full card details stay in this browser; only the last four digits are sent.</p>
        </div>
        <label className={labelClass}>
          Card number
          <input
            autoComplete="cc-number"
            className={inputClass}
            inputMode="numeric"
            maxLength={19}
            onChange={(event) => {
              setCardNumber(event.target.value.replace(/\D/g, '').slice(0, 16));
              setValidationError('');
            }}
            placeholder="4242 4242 4242 4242"
            required
            value={cardNumber.replace(/(\d{4})(?=\d)/g, '$1 ')}
          />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={labelClass}>
            Expiry
            <input
              autoComplete="cc-exp"
              className={inputClass}
              inputMode="numeric"
              maxLength={5}
              onChange={(event) => {
                const digits = event.target.value.replace(/\D/g, '').slice(0, 4);
                setExpiry(digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits);
                setValidationError('');
              }}
              placeholder="MM/YY"
              required
              value={expiry}
            />
          </label>
          <label className={labelClass}>
            CVV
            <input
              autoComplete="cc-csc"
              className={inputClass}
              inputMode="numeric"
              maxLength={4}
              onChange={(event) => {
                setCvv(event.target.value.replace(/\D/g, '').slice(0, 4));
                setValidationError('');
              }}
              placeholder="123"
              required
              value={cvv}
            />
          </label>
        </div>
        <div className="flex justify-between gap-3 border-t border-slate-100 pt-4">
          <button className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50" onClick={onBack} type="button">
            <ArrowLeft aria-hidden="true" className="h-4 w-4" />
            Back
          </button>
          <button className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60" disabled={saving} type="submit">
            <CreditCard aria-hidden="true" className="h-4 w-4" />
            {saving ? 'Processing…' : `Pay ${formatRs(amount)}`}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function BookingModal({ role, departments, onClose, onBooked }) {
  const requiresPatientSelection = ['ADMIN', 'RECEPTIONIST'].includes(role);
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [patientSearch, setPatientSearch] = useState('');
  const [patientResults, setPatientResults] = useState([]);
  const [loadingPatients, setLoadingPatients] = useState(requiresPatientSelection);
  const [patientError, setPatientError] = useState('');
  const [payNow, setPayNow] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState('CASH');
  const [counterCardLast4, setCounterCardLast4] = useState('');
  const [checkoutStep, setCheckoutStep] = useState('booking');
  const [receipt, setReceipt] = useState(null);
  const [department, setDepartment] = useState('');
  const [doctor, setDoctor] = useState('');
  const [date, setDate] = useState(today);
  const [reason, setReason] = useState('');
  const [doctors, setDoctors] = useState([]);
  const [slots, setSlots] = useState([]);
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [loadingDoctors, setLoadingDoctors] = useState(false);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [saving, setSaving] = useState(false);
  const [doctorError, setDoctorError] = useState('');
  const [slotError, setSlotError] = useState('');
  const [error, setError] = useState('');
  const selectedDoctor = doctors.find((item) => item._id === doctor);
  const consultationFee = Number(selectedDoctor?.consultationFee || 0);
  const bookingFee = role === 'PATIENT' || payNow ? 250 : 0;
  const totalPayable = consultationFee + bookingFee;

  useEffect(() => {
    if (!requiresPatientSelection || selectedPatient) {
      return undefined;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoadingPatients(true);
      setPatientError('');
      try {
        const { data } = await api.get('/patients', {
          params: { search: patientSearch.trim(), page: 1, limit: 10 },
          signal: controller.signal,
        });
        setPatientResults(data.patients);
      } catch (requestError) {
        if (!controller.signal.aborted) {
          setPatientError(requestError.response?.data?.message || 'Unable to search patients.');
        }
      } finally {
        if (!controller.signal.aborted) setLoadingPatients(false);
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [patientSearch, requiresPatientSelection, selectedPatient]);

  useEffect(() => {
    if (!department) {
      return undefined;
    }
    const controller = new AbortController();
    api.get('/doctors', { params: { department }, signal: controller.signal })
      .then(({ data }) => setDoctors(data.doctors))
      .catch((requestError) => {
        if (!controller.signal.aborted) {
          setDoctorError(requestError.response?.data?.message || 'Unable to load doctors for this department.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingDoctors(false);
      });
    return () => controller.abort();
  }, [department]);

  useEffect(() => {
    if (!doctor || !date) {
      return undefined;
    }
    const controller = new AbortController();
    api.get(`/doctors/${doctor}/available-slots`, { params: { date }, signal: controller.signal })
      .then(({ data }) => setSlots(data.slots))
      .catch((requestError) => {
        if (!controller.signal.aborted) {
          setSlotError(requestError.response?.data?.message || 'Unable to load available slots.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingSlots(false);
      });
    return () => controller.abort();
  }, [date, doctor]);

  const createBooking = async ({ collectPayment, method, cardLast4 }) => {
    setSaving(true);
    setError('');
    const body = {
      department,
      doctor,
      date,
      startTime: selectedSlot.startTime,
      endTime: selectedSlot.endTime,
      reason: reason.trim(),
      payNow: collectPayment,
    };
    if (requiresPatientSelection) body.patient = selectedPatient._id;
    if (collectPayment) {
      body.paymentMethod = method;
      if (cardLast4) body.cardLast4 = cardLast4;
    }

    try {
      const { data } = await api.post('/appointments', body);
      if (role === 'PATIENT') {
        setReceipt({
          transactionRef: data.appointment.transactionRef,
          appointmentId: data.appointment._id,
          amount: totalPayable,
        });
        setCheckoutStep('receipt');
      } else {
        onBooked();
      }
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to book this appointment.');
    } finally {
      setSaving(false);
    }
  };

  const submit = async (event) => {
    event.preventDefault();
    if (requiresPatientSelection && !selectedPatient) {
      setError('Search for and select a patient before booking.');
      return;
    }
    if (!selectedSlot) {
      setError('Select an available time slot before booking.');
      return;
    }
    if (role === 'PATIENT') {
      setError('');
      setCheckoutStep('payment');
      return;
    }
    if (payNow && paymentMethod === 'CARD' && !/^\d{4}$/.test(counterCardLast4)) {
      setError('Enter the last four card digits for the counter card payment.');
      return;
    }
    await createBooking({
      collectPayment: payNow,
      method: paymentMethod,
      cardLast4: paymentMethod === 'CARD' ? counterCardLast4 : undefined,
    });
  };

  if (checkoutStep === 'payment') {
    return (
      <BookingPaymentStep
        amount={totalPayable}
        error={error}
        onBack={() => {
          setError('');
          setCheckoutStep('booking');
        }}
        onPay={(payment) => createBooking({ collectPayment: true, method: 'CARD', ...payment })}
        saving={saving}
      />
    );
  }

  if (checkoutStep === 'receipt') {
    return (
      <Modal description="Your appointment payment was recorded successfully." onClose={onBooked} title="Payment receipt" width="max-w-lg">
        <div className="space-y-5 px-5 py-5 sm:px-6">
          <div className="flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
            <CheckCircle2 aria-hidden="true" className="h-7 w-7 shrink-0 text-emerald-700" />
            <div>
              <p className="text-sm font-semibold text-emerald-900">Appointment prepaid</p>
              <p className="mt-1 text-xs text-emerald-800">Paid {formatRs(receipt.amount)}</p>
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 p-4 text-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Transaction reference</p>
            <p className="mt-1 break-all font-mono font-semibold text-slate-900">{receipt.transactionRef}</p>
            <p className="mt-3 text-xs text-slate-500">Appointment ID: {receipt.appointmentId}</p>
          </div>
          <div className="flex justify-end border-t border-slate-100 pt-4">
            <button className="rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800" onClick={onBooked} type="button">
              Done
            </button>
          </div>
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      description="Choose a department, doctor, date, and available time."
      onClose={onClose}
      title="Book an appointment"
      width="max-w-2xl"
    >
      <form className="space-y-5 px-5 py-5 sm:px-6" onSubmit={submit}>
        {error && <ErrorState message={error} />}
        {requiresPatientSelection && (
          <div className="space-y-2">
            <label className={labelClass} htmlFor="appointment-patient-search">Patient</label>
            {selectedPatient ? (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-teal-200 bg-teal-50 px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-800">{selectedPatient.name}</p>
                  <p className="mt-1 text-xs text-slate-600">{selectedPatient.mrn} · {selectedPatient.phone}</p>
                </div>
                <button
                  className="shrink-0 text-xs font-semibold text-teal-800 hover:text-teal-950"
                  onClick={() => {
                    setSelectedPatient(null);
                    setPatientSearch('');
                    setPatientResults([]);
                    setLoadingPatients(true);
                  }}
                  type="button"
                >
                  Change
                </button>
              </div>
            ) : (
              <>
                <div className="relative">
                  <Search aria-hidden="true" className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    aria-autocomplete="list"
                    aria-controls="appointment-patient-results"
                    aria-expanded={patientResults.length > 0}
                    autoComplete="off"
                    className={`${inputClass} pl-10`}
                    id="appointment-patient-search"
                    onChange={(event) => {
                      setPatientSearch(event.target.value);
                      setPatientResults([]);
                      setPatientError('');
                      setLoadingPatients(true);
                    }}
                    placeholder="Search by name, MRN, or phone"
                    role="combobox"
                    value={patientSearch}
                  />
                </div>
                {patientError ? (
                  <ErrorState message={patientError} />
                ) : loadingPatients ? (
                  <p className="px-1 text-xs text-slate-500">Searching patients…</p>
                ) : patientResults.length === 0 ? (
                  <p className="px-1 text-xs text-slate-500">No active patients found. Try a name, MRN, or phone number.</p>
                ) : (
                  <div
                    className="max-h-48 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-sm"
                    id="appointment-patient-results"
                    role="listbox"
                  >
                    {patientResults.map((item) => (
                      <button
                        aria-selected={false}
                        className="block w-full rounded-lg px-3 py-2 text-left hover:bg-teal-50 focus:bg-teal-50 focus:outline-none"
                        key={item._id}
                        onClick={() => {
                          setSelectedPatient(item);
                          setPatientSearch('');
                          setPatientResults([]);
                          setLoadingPatients(false);
                          setError('');
                        }}
                        role="option"
                        type="button"
                      >
                        <span className="block text-sm font-medium text-slate-800">{item.name}</span>
                        <span className="mt-0.5 block text-xs text-slate-500">{item.mrn} · {item.phone}</span>
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <label className={labelClass}>
            1. Department
            <select
              className={inputClass}
              onChange={(event) => {
                const nextDepartment = event.target.value;
                setDepartment(nextDepartment);
                setDoctors([]);
                setLoadingDoctors(Boolean(nextDepartment));
                setDoctorError('');
                setDoctor('');
                setSelectedSlot(null);
                setSlots([]);
                setLoadingSlots(false);
                setSlotError('');
              }}
              required
              value={department}
            >
              <option value="">Select department</option>
              {departments.map((item) => <option key={item._id} value={item._id}>{item.name}</option>)}
            </select>
          </label>
          <label className={labelClass}>
            2. Doctor
            <select
              className={inputClass}
              disabled={!department || loadingDoctors}
              onChange={(event) => {
                const nextDoctor = event.target.value;
                setDoctor(nextDoctor);
                setSelectedSlot(null);
                setSlots([]);
                setLoadingSlots(Boolean(nextDoctor && date));
                setSlotError('');
              }}
              required
              value={doctor}
            >
              <option value="">{loadingDoctors ? 'Loading doctors…' : 'Select doctor'}</option>
              {doctors.map((item) => <option key={item._id} value={item._id}>{item.user?.name} · {item.specialization}</option>)}
            </select>
          </label>
          <label className={labelClass}>
            3. Date
            <input
              className={inputClass}
              min={today()}
              onChange={(event) => {
                const nextDate = event.target.value;
                setDate(nextDate);
                setSelectedSlot(null);
                setSlots([]);
                setLoadingSlots(Boolean(doctor && nextDate));
                setSlotError('');
              }}
              required
              type="date"
              value={date}
            />
          </label>
          <label className={labelClass}>
            Reason for visit
            <input className={inputClass} maxLength={500} onChange={(event) => setReason(event.target.value)} placeholder="Briefly describe the reason" required value={reason} />
          </label>
        </div>

        {requiresPatientSelection && (
          <section className="space-y-3 rounded-2xl border border-slate-200 p-4">
            <h3 className="text-sm font-semibold text-slate-800">Payment timing</h3>
            <label className="flex cursor-pointer items-start gap-3 text-sm text-slate-700">
              <input checked={payNow} className="mt-0.5 accent-teal-700" name="payment-timing" onChange={() => setPayNow(true)} type="radio" />
              <span><strong>Collect Payment Now</strong> <span className="text-slate-500">(Counter Cash/Card)</span></span>
            </label>
            <label className="flex cursor-pointer items-start gap-3 text-sm text-slate-700">
              <input checked={!payNow} className="mt-0.5 accent-teal-700" name="payment-timing" onChange={() => setPayNow(false)} type="radio" />
              <span><strong>Pay After Checkup</strong> <span className="text-slate-500">(no booking fee)</span></span>
            </label>
            {payNow && (
              <div className="grid gap-3 border-t border-slate-100 pt-3 sm:grid-cols-2">
                <label className={labelClass}>
                  Counter payment method
                  <select className={inputClass} onChange={(event) => setPaymentMethod(event.target.value)} value={paymentMethod}>
                    <option value="CASH">Cash</option>
                    <option value="CARD">Card</option>
                  </select>
                </label>
                {paymentMethod === 'CARD' && (
                  <label className={labelClass}>
                    Card last four digits
                    <input
                      className={inputClass}
                      inputMode="numeric"
                      maxLength={4}
                      onChange={(event) => setCounterCardLast4(event.target.value.replace(/\D/g, '').slice(0, 4))}
                      pattern="\d{4}"
                      placeholder="1234"
                      required
                      value={counterCardLast4}
                    />
                  </label>
                )}
              </div>
            )}
          </section>
        )}

        <section className="rounded-2xl border border-teal-100 bg-teal-50/70 p-4">
          <h3 className="text-sm font-semibold text-slate-800">Fee breakdown</h3>
          <dl className="mt-3 space-y-2 text-sm">
            <div className="flex justify-between gap-3 text-slate-600">
              <dt>Doctor Consultation Fee</dt>
              <dd className="font-medium text-slate-800">{doctor ? formatRs(consultationFee) : 'Select a doctor'}</dd>
            </div>
            <div className="flex justify-between gap-3 text-slate-600">
              <dt>Hospital / Booking Fee</dt>
              <dd className="font-medium text-slate-800">{formatRs(bookingFee)}</dd>
            </div>
            <div className="flex justify-between gap-3 border-t border-teal-100 pt-2 font-semibold text-slate-900">
              <dt>Total Payable{requiresPatientSelection && !payNow ? ' (after checkup)' : ''}</dt>
              <dd>{formatRs(totalPayable)}</dd>
            </div>
          </dl>
        </section>

        {doctorError && <ErrorState message={doctorError} />}
        {slotError && <ErrorState message={slotError} />}

        <section className="rounded-2xl border border-slate-200 p-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-800">4. Available times</h3>
              <p className="mt-1 text-xs text-slate-500">{doctor && date ? `Slots for ${date}` : 'Choose a doctor and date to see open slots.'}</p>
            </div>
            {loadingSlots && <span className="text-xs text-slate-400">Checking…</span>}
          </div>
          {loadingSlots ? (
            <LoadingState className="py-7" label="Checking availability" />
          ) : !doctor || !date ? null : slots.length === 0 ? (
            <p className="mt-4 rounded-xl bg-slate-50 px-4 py-5 text-center text-sm text-slate-500">
              No available slots on this date. Try another date.
            </p>
          ) : (
            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {slots.map((slot) => {
                const active = selectedSlot?.startTime === slot.startTime;
                return (
                  <button
                    aria-pressed={active}
                    className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${
                      active ? 'border-teal-700 bg-teal-700 text-white' : 'border-slate-200 text-slate-600 hover:border-teal-500 hover:bg-teal-50 hover:text-teal-800'
                    }`}
                    key={`${slot.startTime}-${slot.endTime}`}
                    onClick={() => setSelectedSlot(slot)}
                    type="button"
                  >
                    <Clock3 aria-hidden="true" className="h-3.5 w-3.5" />
                    {slot.startTime} – {slot.endTime}
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
          <button className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50" onClick={onClose} type="button">Cancel</button>
          <button className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60" disabled={saving || !selectedSlot} type="submit">
            <CalendarPlus aria-hidden="true" className="h-4 w-4" />
            {saving
              ? 'Booking…'
              : role === 'PATIENT'
                ? 'Proceed to Payment'
                : payNow
                  ? 'Collect payment & book'
                  : 'Book — pay after checkup'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function CancelModal({ appointment, onClose, onCancelled }) {
  const [cancelReason, setCancelReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await api.patch(`/appointments/${appointment._id}/cancel`, { cancelReason: cancelReason.trim() });
      onCancelled();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to cancel this appointment.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal description="Please provide a reason. The appointment will be marked as cancelled." onClose={onClose} title="Cancel appointment" width="max-w-lg">
      <form className="space-y-4 px-5 py-5 sm:px-6" onSubmit={submit}>
        {error && <ErrorState message={error} />}
        <p className="rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-600">
          {appointment.date ? new Date(appointment.date).toLocaleDateString() : ''} · {appointment.startTime} · {appointment.doctor?.user?.name}
        </p>
        <label className={labelClass}>
          Cancellation reason
          <textarea className={`${inputClass} min-h-24 py-3`} maxLength={500} onChange={(event) => setCancelReason(event.target.value)} required rows={3} value={cancelReason} />
        </label>
        <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
          <button className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50" onClick={onClose} type="button">Keep appointment</button>
          <button className="rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60" disabled={saving} type="submit">
            {saving ? 'Cancelling…' : 'Confirm cancellation'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function RescheduleModal({ appointment, departments, onClose, onRescheduled }) {
  const initialDepartment = appointment.doctor?.department?._id || appointment.doctor?.department || '';
  const [department, setDepartment] = useState(initialDepartment);
  const [doctor, setDoctor] = useState(appointment.doctor?._id || appointment.doctor || '');
  const [date, setDate] = useState(dateValue(appointment.date) || today());
  const [doctors, setDoctors] = useState([]);
  const [slots, setSlots] = useState([]);
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [loadingDoctors, setLoadingDoctors] = useState(Boolean(initialDepartment));
  const [loadingSlots, setLoadingSlots] = useState(Boolean(doctor && date));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!department) {
      return undefined;
    }
    const controller = new AbortController();
    api.get('/doctors', { params: { department }, signal: controller.signal })
      .then(({ data }) => setDoctors(data.doctors))
      .catch((requestError) => {
        if (!controller.signal.aborted) setError(requestError.response?.data?.message || 'Unable to load doctors.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingDoctors(false);
      });
    return () => controller.abort();
  }, [department]);

  useEffect(() => {
    if (!doctor || !date) {
      return undefined;
    }
    const controller = new AbortController();
    api.get(`/doctors/${doctor}/available-slots`, { params: { date }, signal: controller.signal })
      .then(({ data }) => setSlots(data.slots))
      .catch((requestError) => {
        if (!controller.signal.aborted) setError(requestError.response?.data?.message || 'Unable to load available slots.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingSlots(false);
      });
    return () => controller.abort();
  }, [date, doctor]);

  const submit = async (event) => {
    event.preventDefault();
    if (!selectedSlot) {
      setError('Select an available time slot.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await api.put(`/appointments/${appointment._id}/reschedule`, {
        department,
        doctor,
        date,
        startTime: selectedSlot.startTime,
        endTime: selectedSlot.endTime,
      });
      onRescheduled();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to reschedule this appointment.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal description="Choose an available slot. The server will re-check for conflicts." onClose={onClose} title="Reschedule appointment" width="max-w-2xl">
      <form className="space-y-5 px-5 py-5 sm:px-6" onSubmit={submit}>
        {error && <ErrorState message={error} />}
        <div className="grid gap-4 sm:grid-cols-3">
          <label className={labelClass}>
            Department
            <select
              className={inputClass}
              onChange={(event) => {
                const nextDepartment = event.target.value;
                setDepartment(nextDepartment);
                setDoctors([]);
                setLoadingDoctors(Boolean(nextDepartment));
                setDoctor('');
                setSelectedSlot(null);
                setSlots([]);
                setLoadingSlots(false);
                setError('');
              }}
              required
              value={department}
            >
              <option value="">Select department</option>
              {departments.map((item) => <option key={item._id} value={item._id}>{item.name}</option>)}
            </select>
          </label>
          <label className={labelClass}>
            Doctor
            <select
              className={inputClass}
              disabled={!department || loadingDoctors}
              onChange={(event) => {
                const nextDoctor = event.target.value;
                setDoctor(nextDoctor);
                setSelectedSlot(null);
                setSlots([]);
                setLoadingSlots(Boolean(nextDoctor && date));
                setError('');
              }}
              required
              value={doctor}
            >
              <option value="">{loadingDoctors ? 'Loading…' : 'Select doctor'}</option>
              {doctors.map((item) => <option key={item._id} value={item._id}>{item.user?.name} · {item.specialization}</option>)}
            </select>
          </label>
          <label className={labelClass}>
            New date
            <input
              className={inputClass}
              min={today()}
              onChange={(event) => {
                const nextDate = event.target.value;
                setDate(nextDate);
                setSelectedSlot(null);
                setSlots([]);
                setLoadingSlots(Boolean(doctor && nextDate));
                setError('');
              }}
              required
              type="date"
              value={date}
            />
          </label>
        </div>
        {loadingSlots ? (
          <LoadingState label="Checking available times" />
        ) : !doctor ? (
          <p className="rounded-xl bg-slate-50 px-4 py-5 text-center text-sm text-slate-500">Choose a doctor to see available times.</p>
        ) : slots.length === 0 ? (
          <p className="rounded-xl bg-slate-50 px-4 py-5 text-center text-sm text-slate-500">No free slots on this date. Try another date.</p>
        ) : (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {slots.map((slot) => (
              <button
                aria-pressed={selectedSlot?.startTime === slot.startTime}
                className={`rounded-xl border px-3 py-2.5 text-xs font-semibold ${
                  selectedSlot?.startTime === slot.startTime ? 'border-teal-700 bg-teal-700 text-white' : 'border-slate-200 text-slate-600 hover:border-teal-500 hover:bg-teal-50'
                }`}
                key={`${slot.startTime}-${slot.endTime}`}
                onClick={() => setSelectedSlot(slot)}
                type="button"
              >
                {slot.startTime} – {slot.endTime}
              </button>
            ))}
          </div>
        )}
        <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
          <button className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50" onClick={onClose} type="button">Cancel</button>
          <button className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60" disabled={saving || !selectedSlot} type="submit">
            <RotateCcw aria-hidden="true" className="h-4 w-4" />
            {saving ? 'Saving…' : 'Save new time'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

const statusClass = {
  SCHEDULED: 'bg-blue-50 text-blue-700',
  COMPLETED: 'bg-emerald-50 text-emerald-700',
  CANCELLED: 'bg-slate-100 text-slate-500',
};

export default function Appointments() {
  const { user } = useAuth();
  const canBook = ['PATIENT', 'RECEPTIONIST', 'ADMIN'].includes(user?.role);
  const [departments, setDepartments] = useState([]);
  const [departmentError, setDepartmentError] = useState('');
  const [appointments, setAppointments] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [filterDate, setFilterDate] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [filterDoctor, setFilterDoctor] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadingDoctors, setLoadingDoctors] = useState(true);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [modal, setModal] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    api.get('/departments', { signal: controller.signal })
      .then(({ data }) => setDepartments(data.departments))
      .catch((requestError) => {
        if (!controller.signal.aborted) setDepartmentError(requestError.response?.data?.message || 'Unable to load departments.');
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    api.get('/doctors', { signal: controller.signal })
      .then(({ data }) => setDoctors(data.doctors))
      .catch(() => {
        if (!controller.signal.aborted) setDoctors([]);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingDoctors(false);
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const params = {
      ...(filterDate ? { date: filterDate } : {}),
      ...(filterStatus ? { status: filterStatus } : {}),
      ...(filterDoctor ? { doctor: filterDoctor } : {}),
    };
    api.get('/appointments', { params, signal: controller.signal })
      .then(({ data }) => setAppointments(data.appointments))
      .catch((requestError) => {
        if (!controller.signal.aborted) setError(requestError.response?.data?.message || 'Unable to load appointments.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [filterDate, filterDoctor, filterStatus, refresh]);

  const saved = () => {
    setModal(null);
    setLoading(true);
    setError('');
    setRefresh((value) => value + 1);
  };

  const updateFilter = (setter, value) => {
    setLoading(true);
    setError('');
    setter(value);
  };

  const retryAppointments = () => {
    setLoading(true);
    setError('');
    setRefresh((value) => value + 1);
  };

  return (
    <div className="space-y-6">
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-teal-700">Care coordination</p>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">Appointments</h2>
          <p className="mt-1 text-sm text-slate-500">Review schedules, find available times, and manage visits.</p>
        </div>
        {canBook && (
          <button className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-teal-800" onClick={() => setModal({ type: 'book' })} type="button">
            <CalendarPlus aria-hidden="true" className="h-4 w-4" />
            Book appointment
          </button>
        )}
      </section>

      {departmentError && canBook && <ErrorState message={departmentError} />}

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm shadow-slate-900/[0.02] sm:p-5">
        <div className="mb-4 flex items-center gap-2">
          <Search aria-hidden="true" className="h-4 w-4 text-slate-400" />
          <p className="text-sm font-semibold text-slate-800">Filter appointments</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <label className={labelClass}>
            Date
            <input className={inputClass} onChange={(event) => updateFilter(setFilterDate, event.target.value)} type="date" value={filterDate} />
          </label>
          <label className={labelClass}>
            Status
            <select className={inputClass} onChange={(event) => updateFilter(setFilterStatus, event.target.value)} value={filterStatus}>
              <option value="">All statuses</option>
              <option value="SCHEDULED">Scheduled</option>
              <option value="COMPLETED">Completed</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
          </label>
          <label className={labelClass}>
            Doctor
            <select className={inputClass} disabled={loadingDoctors} onChange={(event) => updateFilter(setFilterDoctor, event.target.value)} value={filterDoctor}>
              <option value="">{loadingDoctors ? 'Loading doctors…' : 'All doctors'}</option>
              {doctors.map((doctor) => <option key={doctor._id} value={doctor._id}>{doctor.user?.name} · {doctor.specialization}</option>)}
            </select>
          </label>
        </div>
      </section>

      {error && <ErrorState message={error} onRetry={retryAppointments} />}

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm shadow-slate-900/[0.02]">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-4 sm:px-5">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Appointment list</h3>
            <p className="mt-1 text-xs text-slate-500">{appointments.length} {appointments.length === 1 ? 'appointment' : 'appointments'}</p>
          </div>
          {filterDate || filterDoctor || filterStatus ? (
            <button
              className="text-xs font-semibold text-teal-700 hover:text-teal-900"
              onClick={() => {
                updateFilter(setFilterDate, '');
                updateFilter(setFilterDoctor, '');
                updateFilter(setFilterStatus, '');
              }}
              type="button"
            >
              Clear filters
            </button>
          ) : null}
        </div>
        {loading ? (
          <LoadingState label="Loading appointments" />
        ) : appointments.length === 0 ? (
          <EmptyState
            description={filterDate || filterDoctor || filterStatus ? 'Try removing one or more filters.' : 'Appointments you can access will appear here.'}
            title={filterDate || filterDoctor || filterStatus ? 'No matching appointments' : 'No appointments yet'}
          />
        ) : (
          <div className="divide-y divide-slate-100">
            {appointments.map((appointment) => (
              <article className="flex flex-col gap-4 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5" key={appointment._id}>
                <div className="flex min-w-0 items-start gap-3">
                  <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                    <CalendarDays aria-hidden="true" className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-sm font-semibold text-slate-900">
                        {appointment.patient?.name || 'Your appointment'}
                      </h4>
                      <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${statusClass[appointment.status] || 'bg-slate-100 text-slate-600'}`}>
                        {appointment.status?.toLowerCase()}
                      </span>
                      <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${
                        appointment.paymentStatus === 'PREPAID' || appointment.paymentStatus === 'PAID'
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-amber-50 text-amber-800'
                      }`}>
                        {appointment.paymentStatus === 'PREPAID'
                          ? 'PREPAID'
                          : appointment.paymentStatus === 'PAID'
                            ? 'PAID'
                            : 'PAY AT HOSPITAL'}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-500">{appointment.reason}</p>
                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1.5">
                        <CalendarDays aria-hidden="true" className="h-3.5 w-3.5" />
                        {appointment.date ? new Date(appointment.date).toLocaleDateString() : 'Date unavailable'}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Clock3 aria-hidden="true" className="h-3.5 w-3.5" />
                        {appointment.startTime} – {appointment.endTime}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Stethoscope aria-hidden="true" className="h-3.5 w-3.5" />
                        {appointment.doctor?.user?.name || 'Doctor'}
                      </span>
                      {appointment.patient?.mrn && (
                        <span className="inline-flex items-center gap-1.5">
                          <UserRound aria-hidden="true" className="h-3.5 w-3.5" />
                          {appointment.patient.mrn}
                        </span>
                      )}
                    </div>
                    {appointment.cancelReason && (
                      <p className="mt-2 text-xs text-slate-400">Cancellation: {appointment.cancelReason}</p>
                    )}
                  </div>
                </div>
                {appointment.status === 'SCHEDULED' && (
                  <div className="flex shrink-0 gap-2 pl-[52px] sm:pl-0">
                    <button
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:border-teal-200 hover:bg-teal-50 hover:text-teal-800"
                      onClick={() => setModal({ type: 'reschedule', appointment })}
                      type="button"
                    >
                      <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" />
                      Reschedule
                    </button>
                    <button
                      className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                      onClick={() => setModal({ type: 'cancel', appointment })}
                      type="button"
                    >
                      <X aria-hidden="true" className="h-3.5 w-3.5" />
                      Cancel
                    </button>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      {modal?.type === 'book' && (
        <BookingModal
          departments={departments}
          onBooked={saved}
          onClose={() => setModal(null)}
          role={user?.role}
        />
      )}
      {modal?.type === 'cancel' && (
        <CancelModal appointment={modal.appointment} onCancelled={saved} onClose={() => setModal(null)} />
      )}
      {modal?.type === 'reschedule' && (
        <RescheduleModal
          appointment={modal.appointment}
          departments={departments}
          onClose={() => setModal(null)}
          onRescheduled={saved}
        />
      )}
    </div>
  );
}
