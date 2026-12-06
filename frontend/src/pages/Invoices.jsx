import { useEffect, useState } from 'react';
import {
  CreditCard,
  FileText,
  Plus,
  Printer,
  ReceiptText,
  Trash2,
  X,
} from 'lucide-react';
import { EmptyState, ErrorState, LoadingState } from '../components/AsyncStates';
import Modal from '../components/Modal';
import { useAuth } from '../context/useAuth';
import api from '../services/api';

const formatAmount = (value) => new Intl.NumberFormat(undefined, {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
}).format(Number(value) || 0);
const hasAtMostTwoDecimals = (value) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-8;
const inputClass = 'mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-800 outline-none transition focus:border-teal-600 focus:ring-4 focus:ring-teal-600/10';
const labelClass = 'block text-xs font-semibold text-slate-600';

const formatDate = (value) => {
  if (!value) return '—';
  const date = new Date(`${String(value).slice(0, 10)}T00:00:00`);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
};

const statusClass = {
  UNPAID: 'bg-amber-50 text-amber-800',
  PARTIALLY_PAID: 'bg-blue-50 text-blue-800',
  PAID: 'bg-emerald-50 text-emerald-800',
  VOID: 'bg-slate-100 text-slate-600',
};
const invoiceTypeLabel = (type) =>
  type === 'BOOKING_PREPAY' ? 'Booking Pre-Pay' : 'Post-Checkup';

function PrintableInvoice({ invoice }) {
  return (
    <article className="print-document mx-auto hidden max-w-3xl bg-white p-8 text-slate-900">
      <header className="flex items-start justify-between gap-6 border-b-2 border-teal-800 pb-5">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-teal-800">ApexHealth</p>
          <h1 className="mt-1 text-2xl font-bold">Hospital invoice</h1>
          <p className="mt-1 text-sm text-slate-600">Patient billing statement</p>
        </div>
        <div className="text-right text-sm">
          <p className="font-semibold">Invoice</p>
          <p className="font-mono text-xs text-slate-600">{invoice._id}</p>
          <p className="mt-2 text-slate-600">Issued {formatDate(invoice.createdAt)}</p>
          <p className="mt-1 text-slate-600">{invoiceTypeLabel(invoice.invoiceType)}</p>
          {invoice.transactionRef && <p className="mt-1 font-mono text-xs text-slate-600">Ref: {invoice.transactionRef}</p>}
          <p className="mt-1 font-semibold">{invoice.status?.replace('_', ' ')}</p>
        </div>
      </header>

      <section className="grid grid-cols-2 gap-4 border-b border-slate-200 py-5 text-sm">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Bill to</p>
          <p className="mt-1 font-semibold">{invoice.patient?.name || 'Patient'}</p>
          {invoice.patient?.mrn && <p className="text-slate-600">MRN: {invoice.patient.mrn}</p>}
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Appointment</p>
          <p className="mt-1 font-semibold">{formatDate(invoice.appointment?.date)}</p>
          {invoice.appointment?.startTime && <p className="text-slate-600">{invoice.appointment.startTime}{invoice.appointment.endTime ? `–${invoice.appointment.endTime}` : ''}</p>}
        </div>
      </section>

      <table className="mt-5 w-full border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-slate-300 text-xs uppercase tracking-wide text-slate-500">
            <th className="py-2 pr-4">Description</th>
            <th className="py-2 text-right">Amount</th>
          </tr>
        </thead>
        <tbody>
          {invoice.items?.map((item) => (
            <tr className="border-b border-slate-100" key={item._id}>
              <td className="py-3 pr-4">{item.description}</td>
              <td className="py-3 text-right">{formatAmount(item.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <section className="ml-auto mt-5 w-full max-w-xs space-y-2 border-t border-slate-200 pt-4 text-sm">
        <div className="flex justify-between"><span>Total</span><strong>{formatAmount(invoice.totalAmount)}</strong></div>
        <div className="flex justify-between"><span>Amount paid</span><span>{formatAmount(invoice.amountPaid)}</span></div>
        <div className="flex justify-between border-t border-slate-200 pt-2 text-base"><strong>Balance due</strong><strong>{formatAmount(invoice.balanceDue)}</strong></div>
      </section>

      {invoice.voidReason && (
        <p className="mt-5 rounded-lg border border-slate-200 p-3 text-sm">
          <strong>Void reason:</strong> {invoice.voidReason}
        </p>
      )}

      <section className="mt-8 border-t border-slate-200 pt-4">
        <h2 className="text-sm font-bold">Payment history</h2>
        {invoice.payments?.length ? (
          <table className="mt-2 w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-3">Date</th>
                <th className="py-2 pr-3">Method</th>
                <th className="py-2 pr-3">Recorded by</th>
                <th className="py-2 text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {invoice.payments.map((payment) => (
                <tr className="border-b border-slate-100" key={payment._id}>
                  <td className="py-2 pr-3">{formatDate(payment.paidAt)}</td>
                  <td className="py-2 pr-3">{payment.method}{payment.cardLast4 ? ` · •••• ${payment.cardLast4}` : ''}</td>
                  <td className="py-2 pr-3">{payment.recordedBy?.name || 'Staff'}</td>
                  <td className="py-2 text-right">{formatAmount(payment.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <p className="mt-2 text-xs text-slate-500">No payments recorded.</p>}
      </section>

      <footer className="mt-12 border-t border-slate-300 pt-3 text-xs text-slate-500">
        Thank you for choosing ApexHealth. Please retain this statement for your records.
      </footer>
    </article>
  );
}

function InvoiceDetails({ invoice, onClose, onPrint }) {
  return (
    <Modal description="Invoice details, balance, and payment history." onClose={onClose} title="Invoice details" width="max-w-3xl">
      <div className="space-y-5 px-5 py-5 sm:px-6">
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl bg-slate-50 p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Patient</p>
            <p className="mt-1 text-sm font-semibold text-slate-900">{invoice.patient?.name || 'Patient'}</p>
            {invoice.patient?.mrn && <p className="mt-0.5 text-xs text-slate-500">MRN: {invoice.patient.mrn}</p>}
          </div>
          <div className="rounded-xl bg-slate-50 p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Invoice date</p>
            <p className="mt-1 text-sm font-semibold text-slate-900">{formatDate(invoice.createdAt)}</p>
          </div>
          <div className="rounded-xl bg-slate-50 p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Status</p>
            <p className="mt-1 text-sm font-semibold text-slate-900">{invoice.status?.replace('_', ' ')}</p>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 px-4 py-3 text-xs">
          <p><span className="font-semibold text-slate-500">Invoice type:</span> <span className="font-semibold text-slate-800">{invoiceTypeLabel(invoice.invoiceType)}</span></p>
          {invoice.transactionRef && <p className="mt-1 break-all"><span className="font-semibold text-slate-500">Transaction reference:</span> <span className="font-mono text-slate-700">{invoice.transactionRef}</span></p>}
        </div>

        <section>
          <h3 className="text-sm font-semibold text-slate-800">Invoice items</h3>
          <div className="mt-2 divide-y divide-slate-100 rounded-xl border border-slate-200">
            {invoice.items?.map((item) => (
              <div className="flex justify-between gap-4 px-4 py-3 text-sm" key={item._id}>
                <span className="text-slate-600">{item.description}</span>
                <span className="font-semibold text-slate-900">{formatAmount(item.amount)}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="ml-auto max-w-xs space-y-2 text-sm">
          <div className="flex justify-between text-slate-500"><span>Total</span><span>{formatAmount(invoice.totalAmount)}</span></div>
          <div className="flex justify-between text-slate-500"><span>Paid</span><span>{formatAmount(invoice.amountPaid)}</span></div>
          <div className="flex justify-between border-t border-slate-200 pt-2 font-semibold text-slate-900"><span>Balance due</span><span>{formatAmount(invoice.balanceDue)}</span></div>
        </section>

        <section>
          <h3 className="text-sm font-semibold text-slate-800">Payment history</h3>
          {!invoice.payments?.length ? (
            <p className="mt-2 rounded-xl bg-slate-50 px-4 py-3 text-xs text-slate-500">No payments recorded.</p>
          ) : (
            <div className="mt-2 divide-y divide-slate-100 rounded-xl border border-slate-200">
              {invoice.payments.map((payment) => (
                <div className="flex flex-wrap justify-between gap-2 px-4 py-3 text-xs" key={payment._id}>
                  <span className="text-slate-600">{formatDate(payment.paidAt)} · {payment.method}{payment.cardLast4 ? ` •••• ${payment.cardLast4}` : ''} · {payment.recordedBy?.name || 'Staff'}</span>
                  <strong className="text-slate-900">{formatAmount(payment.amount)}</strong>
                </div>
              ))}
            </div>
          )}
        </section>

        {invoice.voidReason && (
          <p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600"><strong>Void reason:</strong> {invoice.voidReason}</p>
        )}

        <div className="flex justify-end border-t border-slate-100 pt-4">
          <button className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50" onClick={onPrint} type="button">
            <Printer aria-hidden="true" className="h-4 w-4" />
            Print invoice
          </button>
        </div>
      </div>
    </Modal>
  );
}

function AddItemsModal({ onClose, onSave, saving }) {
  const [items, setItems] = useState([{ description: '', amount: '' }]);
  const [error, setError] = useState('');

  const updateItem = (index, key, value) => {
    setItems((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, [key]: value } : item));
  };

  const submit = (event) => {
    event.preventDefault();
    const parsed = items.map((item) => ({ description: item.description.trim(), amount: Number(item.amount) }));
    if (parsed.some((item, index) => (
      !item.description ||
      !Number.isFinite(item.amount) ||
      item.amount <= 0 ||
      !/^\d+(\.\d{1,2})?$/.test(items[index].amount)
    ))) {
      setError('Enter a description and a positive amount with up to two decimal places for each item.');
      return;
    }
    setError('');
    onSave(parsed);
  };

  return (
    <Modal description="Add one or more billable services to this invoice." onClose={onClose} title="Add invoice items" width="max-w-2xl">
      <form className="space-y-4 px-5 py-5 sm:px-6" onSubmit={submit}>
        {error && <ErrorState message={error} />}
        <div className="space-y-3">
          {items.map((item, index) => (
            <div className="grid gap-3 rounded-xl bg-slate-50 p-3 sm:grid-cols-[1fr_10rem_auto]" key={`invoice-item-${index}`}>
              <label className={labelClass}>
                Description
                <input className={inputClass} onChange={(event) => updateItem(index, 'description', event.target.value)} required value={item.description} />
              </label>
              <label className={labelClass}>
                Amount
                <input className={inputClass} min="0.01" onChange={(event) => updateItem(index, 'amount', event.target.value)} required step="0.01" type="number" value={item.amount} />
              </label>
              <button
                aria-label={`Remove item ${index + 1}`}
                className="self-end rounded-lg p-2.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                disabled={items.length === 1}
                onClick={() => setItems((current) => current.filter((_, itemIndex) => itemIndex !== index))}
                type="button"
              >
                <Trash2 aria-hidden="true" className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
        <button className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 hover:text-teal-900" onClick={() => setItems((current) => [...current, { description: '', amount: '' }])} type="button">
          <Plus aria-hidden="true" className="h-4 w-4" />
          Add another item
        </button>
        <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
          <button className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50" onClick={onClose} type="button">Cancel</button>
          <button className="rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60" disabled={saving} type="submit">
            {saving ? 'Saving…' : 'Save items'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function PaymentModal({ balance, onClose, onSave, saving }) {
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('CASH');
  const [error, setError] = useState('');

  const submit = (event) => {
    event.preventDefault();
    const paymentAmount = Number(amount);
    if (!Number.isFinite(paymentAmount) || paymentAmount <= 0 || !hasAtMostTwoDecimals(paymentAmount)) {
      setError('Enter a positive payment amount with up to two decimal places.');
      return;
    }
    if (paymentAmount > balance) {
      setError(`Payment cannot exceed the remaining balance of ${formatAmount(balance)}.`);
      return;
    }
    setError('');
    onSave({ amount: paymentAmount, method });
  };

  return (
    <Modal description="Record a payment against the remaining invoice balance." onClose={onClose} title="Record payment" width="max-w-lg">
      <form className="space-y-4 px-5 py-5 sm:px-6" onSubmit={submit}>
        {error && <ErrorState message={error} />}
        <p className="rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-600">
          Remaining balance: <strong className="text-slate-900">{formatAmount(balance)}</strong>
        </p>
        <label className={labelClass}>
          Amount
          <input className={inputClass} max={balance} min="0.01" onChange={(event) => setAmount(event.target.value)} required step="0.01" type="number" value={amount} />
        </label>
        <label className={labelClass}>
          Payment method
          <select className={inputClass} onChange={(event) => setMethod(event.target.value)} value={method}>
            <option value="CASH">Cash</option>
            <option value="CARD">Card</option>
            <option value="ONLINE">Online</option>
          </select>
        </label>
        <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
          <button className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50" onClick={onClose} type="button">Cancel</button>
          <button className="rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60" disabled={saving} type="submit">
            {saving ? 'Recording…' : 'Record payment'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function VoidModal({ onClose, onSave, saving }) {
  const [voidReason, setVoidReason] = useState('');
  const [error, setError] = useState('');

  const submit = (event) => {
    event.preventDefault();
    if (!voidReason.trim()) {
      setError('Enter a reason for voiding this invoice.');
      return;
    }
    setError('');
    onSave({ voidReason: voidReason.trim() });
  };

  return (
    <Modal description="Only invoices with no recorded payments can be voided." onClose={onClose} title="Void invoice" width="max-w-lg">
      <form className="space-y-4 px-5 py-5 sm:px-6" onSubmit={submit}>
        {error && <ErrorState message={error} />}
        <label className={labelClass}>
          Reason for voiding
          <textarea className={`${inputClass} min-h-24 py-3`} onChange={(event) => setVoidReason(event.target.value)} required value={voidReason} />
        </label>
        <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
          <button className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50" onClick={onClose} type="button">Keep invoice</button>
          <button className="rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60" disabled={saving} type="submit">
            {saving ? 'Voiding…' : 'Confirm void'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export default function Invoices() {
  const { user } = useAuth();
  const isReceptionist = user?.role === 'RECEPTIONIST';
  const isAdmin = user?.role === 'ADMIN';
  const [invoices, setInvoices] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [saving, setSaving] = useState(false);
  const [activeAction, setActiveAction] = useState(null);
  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [printInvoice, setPrintInvoice] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    api.get('/invoices', {
      params: statusFilter ? { status: statusFilter } : {},
      signal: controller.signal,
    })
      .then(({ data }) => setInvoices(data.invoices))
      .catch((requestError) => {
        if (!controller.signal.aborted) {
          setError(requestError.response?.data?.message || 'Unable to load invoices.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [refresh, statusFilter]);

  useEffect(() => {
    if (!printInvoice) return undefined;
    const afterPrint = () => setPrintInvoice(null);
    window.addEventListener('afterprint', afterPrint);
    window.print();
    return () => window.removeEventListener('afterprint', afterPrint);
  }, [printInvoice]);

  const reload = () => {
    setLoading(true);
    setError('');
    setActionError('');
    setNotice('');
    setRefresh((value) => value + 1);
  };

  const runAction = async (endpoint, method, body, successMessage) => {
    if (!activeAction?.invoice) return;
    setSaving(true);
    setActionError('');
    setNotice('');
    try {
      const { data } = await api.request({
        url: endpoint,
        method,
        data: body,
      });
      setSelectedInvoice(data.invoice);
      setActiveAction(null);
      setNotice(successMessage);
      setLoading(true);
      setRefresh((value) => value + 1);
    } catch (requestError) {
      setActionError(requestError.response?.data?.message || 'Unable to update this invoice.');
    } finally {
      setSaving(false);
    }
  };

  const openAction = (type, invoice) => {
    setActionError('');
    setActiveAction({ type, invoice });
  };

  const outstanding = invoices.reduce((sum, invoice) => sum + (invoice.status === 'VOID' ? 0 : Number(invoice.balanceDue || 0)), 0);

  return (
    <div className="space-y-6">
      {printInvoice && <PrintableInvoice invoice={printInvoice} />}

      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-teal-700">Billing</p>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">Invoices</h2>
          <p className="mt-1 text-sm text-slate-500">Review charges, balances, and recorded payments.</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Outstanding in view</p>
          <p className="mt-1 text-lg font-bold text-slate-900">{formatAmount(outstanding)}</p>
        </div>
      </section>

      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status">
          {notice}
        </div>
      )}
      {error && <ErrorState message={error} onRetry={reload} />}
      {actionError && <ErrorState message={actionError} />}

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm shadow-slate-900/[0.02]">
        <div className="flex flex-col justify-between gap-3 border-b border-slate-100 px-4 py-4 sm:flex-row sm:items-center sm:px-5">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <ReceiptText aria-hidden="true" className="h-4 w-4 text-teal-700" />
              Invoice list
            </h3>
            <p className="mt-1 text-xs text-slate-500">{invoices.length} {invoices.length === 1 ? 'invoice' : 'invoices'}</p>
          </div>
          <label className={`${labelClass} w-full sm:max-w-52`}>
            Status
            <select
              className={inputClass}
              onChange={(event) => {
                setStatusFilter(event.target.value);
                setLoading(true);
                setError('');
              }}
              value={statusFilter}
            >
              <option value="">All statuses</option>
              <option value="UNPAID">Unpaid</option>
              <option value="PARTIALLY_PAID">Partially paid</option>
              <option value="PAID">Paid</option>
              <option value="VOID">Void</option>
            </select>
          </label>
        </div>

        {loading ? (
          <LoadingState label="Loading invoices" />
        ) : error && invoices.length === 0 ? (
          <div className="px-4 py-8 text-center text-sm text-slate-500">Invoice data is unavailable.</div>
        ) : invoices.length === 0 ? (
          <EmptyState
            description={statusFilter ? 'Try another status filter to see other invoices.' : 'Booking prepayments and post-checkup invoices will appear here.'}
            title="No invoices found"
          />
        ) : (
          <div className="divide-y divide-slate-100">
            {invoices.map((invoice) => (
              <article className="flex flex-col gap-4 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5" key={invoice._id}>
                <div className="flex min-w-0 items-start gap-3">
                  <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                    <FileText aria-hidden="true" className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-sm font-semibold text-slate-900">{invoice.patient?.name || 'Patient'}</h4>
                      <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide ${statusClass[invoice.status] || statusClass.UNPAID}`}>
                        {invoice.status?.replace('_', ' ')}
                      </span>
                      <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${
                        invoice.invoiceType === 'BOOKING_PREPAY' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800'
                      }`}>
                        {invoiceTypeLabel(invoice.invoiceType)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">{invoice.patient?.mrn ? `MRN ${invoice.patient.mrn} · ` : ''}Issued {formatDate(invoice.createdAt)} · {invoice.items?.length || 0} line items</p>
                    {invoice.transactionRef && <p className="mt-1 break-all font-mono text-[11px] text-slate-500">Ref: {invoice.transactionRef}</p>}
                    <p className="mt-1 text-xs text-slate-500">
                      {invoice.payments?.length || 0} {invoice.payments?.length === 1 ? 'payment' : 'payments'} recorded
                      {invoice.payments?.length > 0 && ` · latest ${formatDate(invoice.payments[invoice.payments.length - 1].paidAt)}`}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-x-5 gap-y-3 sm:justify-end">
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-right text-xs sm:block">
                    <span className="text-slate-500">Total</span>
                    <span className="font-semibold text-slate-800">{formatAmount(invoice.totalAmount)}</span>
                    <span className="text-slate-500 sm:ml-3">Due</span>
                    <span className="font-bold text-slate-900">{formatAmount(invoice.balanceDue)}</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50" onClick={() => setSelectedInvoice(invoice)} type="button">
                      View
                    </button>
                    {isReceptionist && (
                      <>
                        {(
                          ['UNPAID', 'PARTIALLY_PAID'].includes(invoice.status) ||
                          (invoice.invoiceType === 'BOOKING_PREPAY' && invoice.appointment?.status === 'COMPLETED')
                        ) && (
                          <button className="inline-flex items-center gap-1 rounded-lg border border-teal-200 px-3 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-50" onClick={() => openAction('items', invoice)} type="button">
                            <Plus aria-hidden="true" className="h-3.5 w-3.5" />
                            Add items
                          </button>
                        )}
                        {['UNPAID', 'PARTIALLY_PAID'].includes(invoice.status) && Number(invoice.balanceDue) > 0 && (
                          <button className="inline-flex items-center gap-1 rounded-lg bg-teal-700 px-3 py-2 text-xs font-semibold text-white hover:bg-teal-800" onClick={() => openAction('payment', invoice)} type="button">
                            <CreditCard aria-hidden="true" className="h-3.5 w-3.5" />
                            Record payment
                          </button>
                        )}
                      </>
                    )}
                    {isAdmin && invoice.status === 'UNPAID' && Number(invoice.amountPaid) === 0 && (
                      <button className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50" onClick={() => openAction('void', invoice)} type="button">
                        <X aria-hidden="true" className="h-3.5 w-3.5" />
                        Void
                      </button>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {selectedInvoice && (
        <InvoiceDetails
          invoice={selectedInvoice}
          onClose={() => setSelectedInvoice(null)}
          onPrint={() => {
            setSelectedInvoice(null);
            setPrintInvoice(selectedInvoice);
          }}
        />
      )}

      {activeAction?.type === 'items' && (
        <AddItemsModal
          onClose={() => setActiveAction(null)}
          onSave={(items) => runAction(`/invoices/${activeAction.invoice._id}/items`, 'PATCH', { items }, 'Invoice items added.')}
          saving={saving}
        />
      )}
      {activeAction?.type === 'payment' && (
        <PaymentModal
          balance={Number(activeAction.invoice.balanceDue)}
          onClose={() => setActiveAction(null)}
          onSave={(payment) => runAction(`/invoices/${activeAction.invoice._id}/payments`, 'POST', payment, 'Payment recorded successfully.')}
          saving={saving}
        />
      )}
      {activeAction?.type === 'void' && (
        <VoidModal
          onClose={() => setActiveAction(null)}
          onSave={(payload) => runAction(`/invoices/${activeAction.invoice._id}/void`, 'PATCH', payload, 'Invoice voided.')}
          saving={saving}
        />
      )}
    </div>
  );
}
