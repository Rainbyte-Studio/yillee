import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Archive,
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock,
  CreditCard,
  Edit3,
  ExternalLink,
  FileCheck2,
  FileSpreadsheet,
  Filter,
  Globe,
  Info,
  Layers,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Server,
  ShieldAlert,
  Wallet,
  XCircle,
} from 'lucide-react';
import {
  addCalendarDays,
  addCalendarInterval,
  canDeleteSupplier,
  computeExpenseMetricsByCurrency,
  deriveExpensePaymentStatus,
  deriveExpenseScheduleRenewalWindow,
  formatMoneyMinor,
  formatSupplierCategoryLabel,
  formatWorkspaceDate,
  isSharedCostRecord,
  parseAmountToMinor,
  validateExpensePaymentAllocation,
} from '../domain/businessLogic';
import { getTodayISO } from '../services/workspaceRepository';
import {
  BillingInterval,
  Client,
  CurrencyCode,
  DateFormatPreference,
  DerivedExpensePaymentStatus,
  Expense,
  ExpensePayment,
  ExpenseStatus,
  PaymentMethod,
  RecurringExpenseSchedule,
  RecurringExpenseScheduleStatus,
  Service,
  Supplier,
  SupplierCategory,
  SupplierStatus,
  Website,
} from '../types/domain';
import { DialogFrame } from './EntityModals';
import { DemoRecordTag, StatusDotLabel } from './StatusIndicators';

const inputClass =
  'w-full px-3.5 py-2 text-sm rounded-xl border border-zinc-300/90 dark:border-zinc-700/90 bg-white dark:bg-[#141418] text-[#111114] dark:text-[#F5F5F7] placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none focus:border-[var(--yille-focus-ring)] transition-colors';
const labelClass = 'block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5';

export type ExpensesSubView = 'expenses' | 'schedules' | 'renewals' | 'suppliers';

function minorToMajorInput(minor: number): string {
  const safe = Math.max(0, Math.trunc(minor || 0));
  return (safe / 100).toFixed(2);
}

function ExpensePaymentStatusLabel({ status }: { status: DerivedExpensePaymentStatus }) {
  switch (status) {
    case 'paid':
      return <StatusDotLabel tone="emerald" label="Paid" />;
    case 'partially_paid':
      return <StatusDotLabel tone="blue" label="Partially paid" />;
    case 'overdue':
      return <StatusDotLabel tone="red" label="Overdue" />;
    case 'voided':
      return <StatusDotLabel tone="slate" label="Voided" />;
    case 'unpaid':
    default:
      return <StatusDotLabel tone="amber" label="Unpaid" />;
  }
}

// ============================================================================
// 1. Supplier Create / Edit Modal
// ============================================================================
export function SupplierModal({
  initial,
  onClose,
  onSave,
}: {
  initial?: Supplier;
  onClose: () => void;
  onSave: (data: {
    name: string;
    category: SupplierCategory;
    contactEmail: string;
    website: string;
    billingDetails: string;
    notes: string;
    status: SupplierStatus;
  }) => Promise<void>;
}) {
  const [name, setName] = useState(initial?.name || '');
  const [category, setCategory] = useState<SupplierCategory>(initial?.category || 'hosting');
  const [contactEmail, setContactEmail] = useState(initial?.contactEmail || '');
  const [website, setWebsite] = useState(initial?.website || '');
  const [billingDetails, setBillingDetails] = useState(initial?.billingDetails || '');
  const [notes, setNotes] = useState(initial?.notes || '');
  const [status, setStatus] = useState<SupplierStatus>(initial?.status || 'active');
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setErr('Supplier name is required.');
      return;
    }
    setSubmitting(true);
    setErr(null);
    try {
      await onSave({
        name: name.trim(),
        category,
        contactEmail: contactEmail.trim(),
        website: website.trim(),
        billingDetails: billingDetails.trim(),
        notes: notes.trim(),
        status,
      });
      onClose();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Failed to save supplier.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DialogFrame
      title={initial ? 'Edit Supplier' : 'Add Supplier'}
      subtitle="Maintain external hosting, domain registrar, software, and contractor profiles."
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {err && (
          <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{err}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="sm:col-span-2">
            <label className={labelClass}>Supplier Name *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Hetzner Online GmbH, Papaki, Cloudflare"
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Category *</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as SupplierCategory)}
              className={inputClass}
            >
              <option value="hosting">Hosting</option>
              <option value="registrar">Registrar</option>
              <option value="software">Software</option>
              <option value="contractor">Contractor</option>
              <option value="other">Other</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>Contact / Billing Email</label>
            <input
              type="email"
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              placeholder="billing@supplier.example.com"
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Website / Portal URL</label>
            <input
              type="text"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              placeholder="https://..."
              className={inputClass}
            />
          </div>
        </div>

        <div>
          <label className={labelClass}>Account / Billing Reference Details</label>
          <input
            type="text"
            value={billingDetails}
            onChange={(e) => setBillingDetails(e.target.value)}
            placeholder="e.g. Customer ID #44019, EU VAT DE..., SEPA reference"
            className={inputClass}
          />
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1 flex items-center gap-1.5">
            <ShieldAlert className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>Never enter supplier passwords, API secrets, or payment card numbers.</span>
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="sm:col-span-2">
            <label className={labelClass}>Internal Notes</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Notes on support SLAs, billing cycles, or account ownership..."
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Status</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as SupplierStatus)}
              className={inputClass}
            >
              <option value="active">Active</option>
              <option value="archived">Archived</option>
            </select>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-zinc-200/80 dark:border-zinc-800/80">
          <button
            type="button"
            onClick={onClose}
            className="yille-btn-secondary px-4 py-2 rounded-xl text-xs"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="yille-btn-primary px-4 py-2 rounded-xl text-xs"
          >
            {submitting ? 'Saving...' : initial ? 'Save Changes' : 'Add Supplier'}
          </button>
        </div>
      </form>
    </DialogFrame>
  );
}

// ============================================================================
// 2. Expense Create / Edit Modal
// ============================================================================
export function ExpenseModal({
  initial,
  suppliers,
  websites,
  services,
  clients,
  defaultCurrency,
  defaultSupplierId,
  defaultAssetId,
  defaultServiceId,
  onClose,
  onSave,
}: {
  initial?: Expense;
  suppliers: Supplier[];
  websites: Website[];
  services: Service[];
  clients: Client[];
  defaultCurrency: CurrencyCode;
  defaultSupplierId?: string;
  defaultAssetId?: string;
  defaultServiceId?: string;
  onClose: () => void;
  onSave: (data: {
    supplierId: string;
    description: string;
    category: SupplierCategory;
    currency: CurrencyCode;
    amountMinor: number;
    issueDate: string;
    dueDate: string;
    coverageStartDate: string;
    coverageEndDate: string;
    supplierInvoiceRef: string;
    notes: string;
    linkedAssetIds: string[];
    linkedServiceIds: string[];
    status: ExpenseStatus;
  }) => Promise<void>;
}) {
  const todayISO = getTodayISO();
  const activeSuppliers = useMemo(
    () => suppliers.filter((s) => s.status === 'active' || s.id === initial?.supplierId),
    [suppliers, initial]
  );

  const [supplierId, setSupplierId] = useState(
    initial?.supplierId || defaultSupplierId || activeSuppliers[0]?.id || ''
  );
  const selectedSupplier = useMemo(
    () => suppliers.find((s) => s.id === supplierId),
    [suppliers, supplierId]
  );

  const [description, setDescription] = useState(initial?.description || '');
  const [category, setCategory] = useState<SupplierCategory>(
    initial?.category || selectedSupplier?.category || 'hosting'
  );
  const [currency, setCurrency] = useState<CurrencyCode>(initial?.currency || defaultCurrency);
  const [amountInput, setAmountInput] = useState(
    initial ? minorToMajorInput(initial.amountMinor) : ''
  );
  const [issueDate, setIssueDate] = useState(initial?.issueDate || todayISO);
  const [dueDate, setDueDate] = useState(initial?.dueDate || addCalendarDays(todayISO, 14));
  const [coverageStartDate, setCoverageStartDate] = useState(initial?.coverageStartDate || '');
  const [coverageEndDate, setCoverageEndDate] = useState(initial?.coverageEndDate || '');
  const [supplierInvoiceRef, setSupplierInvoiceRef] = useState(
    initial?.supplierInvoiceRef || ''
  );
  const [notes, setNotes] = useState(initial?.notes || '');
  const [linkedAssetIds, setLinkedAssetIds] = useState<string[]>(
    initial?.linkedAssetIds || (defaultAssetId ? [defaultAssetId] : [])
  );
  const [linkedServiceIds, setLinkedServiceIds] = useState<string[]>(
    initial?.linkedServiceIds || (defaultServiceId ? [defaultServiceId] : [])
  );
  const [status, setStatus] = useState<ExpenseStatus>(initial?.status || 'active');
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const clientMap = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);

  const toggleAssetLink = (id: string) => {
    setLinkedAssetIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleServiceLink = (id: string) => {
    setLinkedServiceIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const sharedEvaluation = useMemo(
    () => isSharedCostRecord({ linkedAssetIds, linkedServiceIds }, websites, services),
    [linkedAssetIds, linkedServiceIds, websites, services]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supplierId) {
      setErr('Select a supplier for this expense.');
      return;
    }
    if (!description.trim()) {
      setErr('Expense description is required.');
      return;
    }
    const amountMinor = parseAmountToMinor(amountInput);
    if (amountMinor < 0) {
      setErr('Expense amount cannot be negative.');
      return;
    }
    setSubmitting(true);
    setErr(null);
    try {
      await onSave({
        supplierId,
        description: description.trim(),
        category,
        currency,
        amountMinor,
        issueDate,
        dueDate,
        coverageStartDate,
        coverageEndDate,
        supplierInvoiceRef: supplierInvoiceRef.trim(),
        notes: notes.trim(),
        linkedAssetIds,
        linkedServiceIds,
        status,
      });
      onClose();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Failed to save expense.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DialogFrame
      title={initial ? 'Edit Expense' : 'Record Expense'}
      subtitle="Record a specific studio cost occurrence. Counted once in workspace expense totals regardless of linked assets or services."
      onClose={onClose}
      maxWidthClass="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {err && (
          <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{err}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="sm:col-span-2">
            <label className={labelClass}>Supplier *</label>
            <select
              required
              value={supplierId}
              onChange={(e) => {
                const nextId = e.target.value;
                setSupplierId(nextId);
                const sup = suppliers.find((s) => s.id === nextId);
                if (sup && !initial) {
                  setCategory(sup.category);
                }
              }}
              className={inputClass}
            >
              <option value="">Select supplier...</option>
              {activeSuppliers.map((sup) => (
                <option key={sup.id} value={sup.id}>
                  {sup.name} ({formatSupplierCategoryLabel(sup.category)})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass}>Category *</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as SupplierCategory)}
              className={inputClass}
            >
              <option value="hosting">Hosting</option>
              <option value="registrar">Registrar</option>
              <option value="software">Software</option>
              <option value="contractor">Contractor</option>
              <option value="other">Other</option>
            </select>
          </div>
        </div>

        <div>
          <label className={labelClass}>Expense Description *</label>
          <input
            type="text"
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="e.g. Hetzner Cloud EU Production Node — Annual Invoice"
            className={inputClass}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div>
            <label className={labelClass}>Amount *</label>
            <input
              type="number"
              step="0.01"
              min="0"
              required
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              placeholder="0.00"
              className={`${inputClass} tabular-nums`}
            />
          </div>
          <div>
            <label className={labelClass}>Currency</label>
            <select
              value={currency}
              disabled={Boolean(initial && initial.paidMinor > 0)}
              onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
              className={inputClass}
            >
              <option value="EUR">EUR (€)</option>
              <option value="USD">USD ($)</option>
              <option value="GBP">GBP (£)</option>
            </select>
          </div>
          <div>
            <label className={labelClass}>Issue Date *</label>
            <input
              type="date"
              required
              value={issueDate}
              onChange={(e) => setIssueDate(e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Payment Due Date *</label>
            <input
              type="date"
              required
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className={inputClass}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className={labelClass}>Coverage Start (Optional)</label>
            <input
              type="date"
              value={coverageStartDate}
              onChange={(e) => setCoverageStartDate(e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Coverage End (Optional)</label>
            <input
              type="date"
              value={coverageEndDate}
              onChange={(e) => setCoverageEndDate(e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Supplier Invoice / Ref #</label>
            <input
              type="text"
              value={supplierInvoiceRef}
              onChange={(e) => setSupplierInvoiceRef(e.target.value)}
              placeholder="e.g. HTZ-2026-88412"
              className={inputClass}
            />
          </div>
        </div>

        {/* Link to Assets and Services */}
        <div className="p-3.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/60 dark:bg-zinc-900/40 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                Link to Managed Assets &amp; Client Services (Optional)
              </h3>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Linking one shared server or license to multiple assets/services labels it as Shared without multiplying the cost.
              </p>
            </div>
            {sharedEvaluation.isShared && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-blue-50 dark:bg-blue-950/60 text-[#0066DD] dark:text-[#52A3FF] border border-blue-200/70 dark:border-blue-800/60 shrink-0">
                <Layers className="w-3 h-3" />
                Shared ({sharedEvaluation.totalLinks} links)
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <span className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                Digital Assets ({linkedAssetIds.length} selected)
              </span>
              <div className="max-h-32 overflow-y-auto rounded-lg border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-[#141418] p-2 space-y-1">
                {websites.length === 0 ? (
                  <p className="text-[11px] text-zinc-400 py-1 px-1">No digital assets in workspace.</p>
                ) : (
                  websites.map((asset) => {
                    const cli = clientMap.get(asset.clientId);
                    const checked = linkedAssetIds.includes(asset.id);
                    return (
                      <label
                        key={asset.id}
                        className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer hover:bg-zinc-100/70 dark:hover:bg-zinc-800/60 px-1.5 py-1 rounded"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleAssetLink(asset.id)}
                          className="rounded border-zinc-300 dark:border-zinc-700"
                        />
                        <span className="truncate">
                          {asset.name}{' '}
                          {cli ? (
                            <span className="text-zinc-400 dark:text-zinc-500">· {cli.name}</span>
                          ) : null}
                        </span>
                      </label>
                    );
                  })
                )}
              </div>
            </div>

            <div>
              <span className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                Recurring Services ({linkedServiceIds.length} selected)
              </span>
              <div className="max-h-32 overflow-y-auto rounded-lg border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-[#141418] p-2 space-y-1">
                {services.length === 0 ? (
                  <p className="text-[11px] text-zinc-400 py-1 px-1">
                    No recurring services in workspace.
                  </p>
                ) : (
                  services.map((srv) => {
                    const cli = clientMap.get(srv.clientId);
                    const checked = linkedServiceIds.includes(srv.id);
                    return (
                      <label
                        key={srv.id}
                        className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer hover:bg-zinc-100/70 dark:hover:bg-zinc-800/60 px-1.5 py-1 rounded"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleServiceLink(srv.id)}
                          className="rounded border-zinc-300 dark:border-zinc-700"
                        />
                        <span className="truncate">
                          {srv.name}{' '}
                          {cli ? (
                            <span className="text-zinc-400 dark:text-zinc-500">· {cli.name}</span>
                          ) : null}
                        </span>
                      </label>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="sm:col-span-2">
            <label className={labelClass}>Notes</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Internal notes on coverage, cost center, or external invoice location..."
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Record Status</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as ExpenseStatus)}
              className={inputClass}
            >
              <option value="active">Active</option>
              <option value="archived">Archived</option>
            </select>
          </div>
        </div>

        {/* Deferred Receipt/Invoice Attachment Notice */}
        <div className="p-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-zinc-900/40 flex items-start gap-2.5 text-[11px] text-zinc-600 dark:text-zinc-400">
          <Info className="w-4 h-4 text-zinc-500 shrink-0 mt-0.5" />
          <div>
            <span className="font-medium text-zinc-800 dark:text-zinc-200">
              Receipt &amp; invoice file attachments:
            </span>{' '}
            Cloud file storage is not enabled in this workspace environment. Record the supplier’s
            invoice number in <span className="font-medium">Supplier Invoice / Ref #</span> above;
            binary PDF/image receipt uploads are deferred.
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-zinc-200/80 dark:border-zinc-800/80">
          <button
            type="button"
            onClick={onClose}
            className="yille-btn-secondary px-4 py-2 rounded-xl text-xs"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="yille-btn-primary px-4 py-2 rounded-xl text-xs"
          >
            {submitting ? 'Saving...' : initial ? 'Save Expense' : 'Record Expense'}
          </button>
        </div>
      </form>
    </DialogFrame>
  );
}

// ============================================================================
// 3. Supplier Payment Modal (Partial / Full Payment or Correction)
// ============================================================================
export function SupplierPaymentModal({
  expense,
  supplierName,
  onClose,
  onRecordPayment,
}: {
  expense: Expense;
  supplierName: string;
  onClose: () => void;
  onRecordPayment: (data: {
    amountMinor: number;
    paymentDate: string;
    method: PaymentMethod;
    reference: string;
    notes: string;
    isCorrection: boolean;
  }) => Promise<void>;
}) {
  const todayISO = getTodayISO();
  const [isCorrection, setIsCorrection] = useState(false);
  const [amountInput, setAmountInput] = useState(
    minorToMajorInput(expense.remainingMinor > 0 ? expense.remainingMinor : expense.paidMinor)
  );
  const [paymentDate, setPaymentDate] = useState(todayISO);
  const [method, setMethod] = useState<PaymentMethod>('bank_transfer');
  const [reference, setReference] = useState(expense.supplierInvoiceRef || '');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const rawMinor = Math.abs(parseAmountToMinor(amountInput));
    const signedMinor = isCorrection ? -rawMinor : rawMinor;
    const check = validateExpensePaymentAllocation(
      expense,
      signedMinor,
      expense.currency,
      isCorrection
    );
    if (!check.valid) {
      setErr(check.error || 'Invalid supplier payment amount.');
      return;
    }

    setSubmitting(true);
    setErr(null);
    try {
      await onRecordPayment({
        amountMinor: signedMinor,
        paymentDate,
        method,
        reference: reference.trim(),
        notes: notes.trim(),
        isCorrection,
      });
      onClose();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Failed to record supplier payment.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DialogFrame
      title={isCorrection ? 'Record Supplier Payment Reversal' : 'Record Supplier Payment'}
      subtitle={`${supplierName} · ${expense.description}`}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {err && (
          <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{err}</span>
          </div>
        )}

        <div className="p-3.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/40 grid grid-cols-3 gap-3 text-xs">
          <div>
            <span className="text-zinc-500 dark:text-zinc-400 block">Total Expense</span>
            <span className="font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
              {formatMoneyMinor(expense.amountMinor, expense.currency)}
            </span>
          </div>
          <div>
            <span className="text-zinc-500 dark:text-zinc-400 block">Paid to Supplier</span>
            <span className="font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
              {formatMoneyMinor(expense.paidMinor, expense.currency)}
            </span>
          </div>
          <div>
            <span className="text-zinc-500 dark:text-zinc-400 block">Remaining Payable</span>
            <span className="font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
              {formatMoneyMinor(expense.remainingMinor, expense.currency)}
            </span>
          </div>
        </div>

        {expense.paidMinor > 0 && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setIsCorrection(false);
                setAmountInput(minorToMajorInput(expense.remainingMinor));
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                !isCorrection
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 border-transparent'
                  : 'border-zinc-300 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400'
              }`}
            >
              Standard Payment
            </button>
            <button
              type="button"
              onClick={() => {
                setIsCorrection(true);
                setAmountInput(minorToMajorInput(expense.paidMinor));
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                isCorrection
                  ? 'bg-amber-600 text-white border-transparent'
                  : 'border-zinc-300 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400'
              }`}
            >
              Reverse / Correct Paid Amount
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>
              {isCorrection
                ? `Reversal Amount (${expense.currency}) *`
                : `Payment Amount (${expense.currency}) *`}
            </label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              required
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              className={`${inputClass} tabular-nums`}
            />
          </div>
          <div>
            <label className={labelClass}>Payment Date *</label>
            <input
              type="date"
              required
              value={paymentDate}
              onChange={(e) => setPaymentDate(e.target.value)}
              className={inputClass}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>Payment Method</label>
            <select
              value={method}
              onChange={(e) => setMethod(e.target.value as PaymentMethod)}
              className={inputClass}
            >
              <option value="bank_transfer">Bank transfer / SEPA</option>
              <option value="card">Studio card</option>
              <option value="cash">Cash</option>
              <option value="other">Other</option>
            </select>
          </div>
          <div>
            <label className={labelClass}>Transaction / Invoice Reference</label>
            <input
              type="text"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="e.g. SEPA-88412 or Card last 4"
              className={inputClass}
            />
          </div>
        </div>

        <div>
          <label className={labelClass}>Notes</label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={
              isCorrection
                ? 'Reason for reversing or correcting supplier payment...'
                : 'Optional payment note...'
            }
            className={inputClass}
          />
        </div>

        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
          Recording a supplier payment updates this expense’s payable balance only. It never alters
          client payments, client charges, or client service statuses.
        </p>

        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-zinc-200/80 dark:border-zinc-800/80">
          <button
            type="button"
            onClick={onClose}
            className="yille-btn-secondary px-4 py-2 rounded-xl text-xs"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="yille-btn-primary px-4 py-2 rounded-xl text-xs"
          >
            {submitting
              ? 'Recording...'
              : isCorrection
              ? 'Record Payment Reversal'
              : 'Record Supplier Payment'}
          </button>
        </div>
      </form>
    </DialogFrame>
  );
}

// ============================================================================
// 4. Recurring Expense Schedule Modal
// ============================================================================
export function RecurringExpenseScheduleModal({
  initial,
  suppliers,
  websites,
  services,
  clients,
  defaultCurrency,
  defaultSupplierId,
  onClose,
  onSave,
}: {
  initial?: RecurringExpenseSchedule;
  suppliers: Supplier[];
  websites: Website[];
  services: Service[];
  clients: Client[];
  defaultCurrency: CurrencyCode;
  defaultSupplierId?: string;
  onClose: () => void;
  onSave: (data: {
    supplierId: string;
    description: string;
    category: SupplierCategory;
    currency: CurrencyCode;
    expectedAmountMinor: number;
    billingInterval: BillingInterval;
    nextRenewalDate: string;
    providerAutoRenew: boolean;
    reminderLeadDays: number;
    status: RecurringExpenseScheduleStatus;
    linkedAssetIds: string[];
    linkedServiceIds: string[];
    notes: string;
  }) => Promise<void>;
}) {
  const todayISO = getTodayISO();
  const activeSuppliers = useMemo(
    () => suppliers.filter((s) => s.status === 'active' || s.id === initial?.supplierId),
    [suppliers, initial]
  );

  const [supplierId, setSupplierId] = useState(
    initial?.supplierId || defaultSupplierId || activeSuppliers[0]?.id || ''
  );
  const selectedSupplier = useMemo(
    () => suppliers.find((s) => s.id === supplierId),
    [suppliers, supplierId]
  );

  const [description, setDescription] = useState(initial?.description || '');
  const [category, setCategory] = useState<SupplierCategory>(
    initial?.category || selectedSupplier?.category || 'hosting'
  );
  const [currency, setCurrency] = useState<CurrencyCode>(initial?.currency || defaultCurrency);
  const [expectedAmountInput, setExpectedAmountInput] = useState(
    initial ? minorToMajorInput(initial.expectedAmountMinor) : ''
  );
  const [billingInterval, setBillingInterval] = useState<BillingInterval>(
    initial?.billingInterval || 'annual'
  );
  const [nextRenewalDate, setNextRenewalDate] = useState(
    initial?.nextRenewalDate || addCalendarDays(todayISO, 30)
  );
  const [providerAutoRenew, setProviderAutoRenew] = useState(
    initial?.providerAutoRenew ?? true
  );
  const [reminderLeadDays, setReminderLeadDays] = useState(
    String(initial?.reminderLeadDays ?? 30)
  );
  const [status, setStatus] = useState<RecurringExpenseScheduleStatus>(
    initial?.status || 'active'
  );
  const [linkedAssetIds, setLinkedAssetIds] = useState<string[]>(initial?.linkedAssetIds || []);
  const [linkedServiceIds, setLinkedServiceIds] = useState<string[]>(
    initial?.linkedServiceIds || []
  );
  const [notes, setNotes] = useState(initial?.notes || '');
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const clientMap = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);

  const toggleAssetLink = (id: string) => {
    setLinkedAssetIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleServiceLink = (id: string) => {
    setLinkedServiceIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supplierId) {
      setErr('Select a supplier for this recurring schedule.');
      return;
    }
    if (!description.trim()) {
      setErr('Schedule description is required.');
      return;
    }
    const expectedAmountMinor = parseAmountToMinor(expectedAmountInput);
    if (expectedAmountMinor < 0) {
      setErr('Expected amount cannot be negative.');
      return;
    }
    setSubmitting(true);
    setErr(null);
    try {
      await onSave({
        supplierId,
        description: description.trim(),
        category,
        currency,
        expectedAmountMinor,
        billingInterval,
        nextRenewalDate,
        providerAutoRenew,
        reminderLeadDays: Math.max(0, Math.min(365, parseInt(reminderLeadDays, 10) || 30)),
        status,
        linkedAssetIds,
        linkedServiceIds,
        notes: notes.trim(),
      });
      onClose();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Failed to save recurring schedule.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DialogFrame
      title={initial ? 'Edit Recurring Expense Schedule' : 'Add Recurring Expense Schedule'}
      subtitle="Track expected supplier renewals (monthly, annual, or every two years). Schedules are forecasts until you explicitly create an expense occurrence."
      onClose={onClose}
      maxWidthClass="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {err && (
          <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{err}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="sm:col-span-2">
            <label className={labelClass}>Supplier *</label>
            <select
              required
              value={supplierId}
              onChange={(e) => {
                const nextId = e.target.value;
                setSupplierId(nextId);
                const sup = suppliers.find((s) => s.id === nextId);
                if (sup && !initial) {
                  setCategory(sup.category);
                }
              }}
              className={inputClass}
            >
              <option value="">Select supplier...</option>
              {activeSuppliers.map((sup) => (
                <option key={sup.id} value={sup.id}>
                  {sup.name} ({formatSupplierCategoryLabel(sup.category)})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass}>Category *</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as SupplierCategory)}
              className={inputClass}
            >
              <option value="hosting">Hosting</option>
              <option value="registrar">Registrar</option>
              <option value="software">Software</option>
              <option value="contractor">Contractor</option>
              <option value="other">Other</option>
            </select>
          </div>
        </div>

        <div>
          <label className={labelClass}>Schedule Description *</label>
          <input
            type="text"
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="e.g. Hetzner Cloud EU Production Cluster, .gr Registry Renewal"
            className={inputClass}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div>
            <label className={labelClass}>Expected Amount *</label>
            <input
              type="number"
              step="0.01"
              min="0"
              required
              value={expectedAmountInput}
              onChange={(e) => setExpectedAmountInput(e.target.value)}
              placeholder="0.00"
              className={`${inputClass} tabular-nums`}
            />
          </div>
          <div>
            <label className={labelClass}>Currency</label>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
              className={inputClass}
            >
              <option value="EUR">EUR (€)</option>
              <option value="USD">USD ($)</option>
              <option value="GBP">GBP (£)</option>
            </select>
          </div>
          <div>
            <label className={labelClass}>Frequency *</label>
            <select
              value={billingInterval}
              onChange={(e) => setBillingInterval(e.target.value as BillingInterval)}
              className={inputClass}
            >
              <option value="monthly">Monthly</option>
              <option value="annual">Annual</option>
              <option value="biennial">Every two years</option>
            </select>
          </div>
          <div>
            <label className={labelClass}>Next Renewal Date *</label>
            <input
              type="date"
              required
              value={nextRenewalDate}
              onChange={(e) => setNextRenewalDate(e.target.value)}
              className={inputClass}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
          <div>
            <label className={labelClass}>Reminder Lead Time (Days)</label>
            <input
              type="number"
              min="0"
              max="365"
              value={reminderLeadDays}
              onChange={(e) => setReminderLeadDays(e.target.value)}
              className={`${inputClass} tabular-nums`}
            />
          </div>
          <div>
            <label className={labelClass}>Schedule Status</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as RecurringExpenseScheduleStatus)}
              className={inputClass}
            >
              <option value="active">Active</option>
              <option value="paused">Paused</option>
              <option value="ended">Ended</option>
            </select>
          </div>
          <div className="pt-5">
            <label className="inline-flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={providerAutoRenew}
                onChange={(e) => setProviderAutoRenew(e.target.checked)}
                className="rounded border-zinc-300 dark:border-zinc-700"
              />
              <span>Supplier auto-renews billing</span>
            </label>
          </div>
        </div>

        {/* Link to Assets and Services */}
        <div className="p-3.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/60 dark:bg-zinc-900/40 space-y-3">
          <div>
            <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              Linked Managed Assets &amp; Client Services (Optional)
            </h3>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Expense occurrences created from this schedule automatically inherit these asset and service links.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <span className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                Digital Assets ({linkedAssetIds.length} selected)
              </span>
              <div className="max-h-28 overflow-y-auto rounded-lg border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-[#141418] p-2 space-y-1">
                {websites.map((asset) => {
                  const cli = clientMap.get(asset.clientId);
                  return (
                    <label
                      key={asset.id}
                      className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer hover:bg-zinc-100/70 dark:hover:bg-zinc-800/60 px-1.5 py-1 rounded"
                    >
                      <input
                        type="checkbox"
                        checked={linkedAssetIds.includes(asset.id)}
                        onChange={() => toggleAssetLink(asset.id)}
                        className="rounded border-zinc-300 dark:border-zinc-700"
                      />
                      <span className="truncate">
                        {asset.name} {cli ? `· ${cli.name}` : ''}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
            <div>
              <span className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                Recurring Services ({linkedServiceIds.length} selected)
              </span>
              <div className="max-h-28 overflow-y-auto rounded-lg border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-[#141418] p-2 space-y-1">
                {services.map((srv) => {
                  const cli = clientMap.get(srv.clientId);
                  return (
                    <label
                      key={srv.id}
                      className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer hover:bg-zinc-100/70 dark:hover:bg-zinc-800/60 px-1.5 py-1 rounded"
                    >
                      <input
                        type="checkbox"
                        checked={linkedServiceIds.includes(srv.id)}
                        onChange={() => toggleServiceLink(srv.id)}
                        className="rounded border-zinc-300 dark:border-zinc-700"
                      />
                      <span className="truncate">
                        {srv.name} {cli ? `· ${cli.name}` : ''}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        <div>
          <label className={labelClass}>Notes</label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Notes on renewal terms, cancellation notice window, or linked server capacity..."
            className={inputClass}
          />
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-zinc-200/80 dark:border-zinc-800/80">
          <button
            type="button"
            onClick={onClose}
            className="yille-btn-secondary px-4 py-2 rounded-xl text-xs"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="yille-btn-primary px-4 py-2 rounded-xl text-xs"
          >
            {submitting ? 'Saving...' : initial ? 'Save Schedule' : 'Create Schedule'}
          </button>
        </div>
      </form>
    </DialogFrame>
  );
}

// ============================================================================
// 5. Explicit "Create Expense for This Period" Confirmation Modal
// ============================================================================
export function CreateExpenseFromScheduleModal({
  schedule,
  supplierName,
  onClose,
  onConfirm,
}: {
  schedule: RecurringExpenseSchedule;
  supplierName: string;
  onClose: () => void;
  onConfirm: (params: {
    issueDateISO: string;
    dueDateISO: string;
    supplierInvoiceRef: string;
    overrideAmountMinor: number;
    notes: string;
  }) => Promise<void>;
}) {
  const todayISO = getTodayISO();
  const coverageStart = schedule.nextRenewalDate;
  const coverageEnd = addCalendarInterval(coverageStart, schedule.billingInterval);

  const [amountInput, setAmountInput] = useState(
    minorToMajorInput(schedule.expectedAmountMinor)
  );
  const [issueDateISO, setIssueDateISO] = useState(todayISO);
  const [dueDateISO, setDueDateISO] = useState(coverageStart || todayISO);
  const [supplierInvoiceRef, setSupplierInvoiceRef] = useState('');
  const [notes, setNotes] = useState(schedule.notes || '');
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const overrideAmountMinor = parseAmountToMinor(amountInput);
    if (overrideAmountMinor < 0) {
      setErr('Expense amount cannot be negative.');
      return;
    }
    setSubmitting(true);
    setErr(null);
    try {
      await onConfirm({
        issueDateISO,
        dueDateISO,
        supplierInvoiceRef: supplierInvoiceRef.trim(),
        overrideAmountMinor,
        notes: notes.trim(),
      });
      onClose();
    } catch (error) {
      setErr(
        error instanceof Error ? error.message : 'Failed to create expense occurrence.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DialogFrame
      title="Create Expense for This Period"
      subtitle={`${supplierName} · ${schedule.description}`}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {err && (
          <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{err}</span>
          </div>
        )}

        <div className="p-3.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/40 space-y-1.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-zinc-500 dark:text-zinc-400">Coverage Period</span>
            <span className="font-medium text-zinc-900 dark:text-zinc-100 tabular-nums">
              {coverageStart} → {coverageEnd}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-zinc-500 dark:text-zinc-400">Next Schedule Renewal After Creation</span>
            <span className="font-medium text-[#0066DD] dark:text-[#52A3FF] tabular-nums">
              {coverageEnd}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className={labelClass}>Actual Amount ({schedule.currency}) *</label>
            <input
              type="number"
              step="0.01"
              min="0"
              required
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              className={`${inputClass} tabular-nums`}
            />
          </div>
          <div>
            <label className={labelClass}>Issue Date *</label>
            <input
              type="date"
              required
              value={issueDateISO}
              onChange={(e) => setIssueDateISO(e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Payment Due Date *</label>
            <input
              type="date"
              required
              value={dueDateISO}
              onChange={(e) => setDueDateISO(e.target.value)}
              className={inputClass}
            />
          </div>
        </div>

        <div>
          <label className={labelClass}>Supplier Invoice / Reference #</label>
          <input
            type="text"
            value={supplierInvoiceRef}
            onChange={(e) => setSupplierInvoiceRef(e.target.value)}
            placeholder="e.g. HTZ-2026-91042"
            className={inputClass}
          />
        </div>

        <div>
          <label className={labelClass}>Notes</label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional note for this period's expense..."
            className={inputClass}
          />
        </div>

        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
          This action creates an unpaid Expense occurrence for {coverageStart} → {coverageEnd} and
          advances the schedule’s next renewal date to {coverageEnd}. Repeated clicks for the same
          period are idempotent and never create duplicates.
        </p>

        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-zinc-200/80 dark:border-zinc-800/80">
          <button
            type="button"
            onClick={onClose}
            className="yille-btn-secondary px-4 py-2 rounded-xl text-xs"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="yille-btn-primary px-4 py-2 rounded-xl text-xs"
          >
            {submitting ? 'Creating...' : 'Create Expense for This Period'}
          </button>
        </div>
      </form>
    </DialogFrame>
  );
}

// ============================================================================
// 6. Main Expenses & Suppliers View (Embedded inside Billing)
// ============================================================================
export function ExpensesAndSuppliersSection({
  suppliers,
  expenses,
  expensePayments,
  schedules,
  websites,
  services,
  clients,
  defaultCurrency,
  dateFormat,
  onSaveSupplier,
  onArchiveSupplier,
  onSaveExpense,
  onVoidExpense,
  onRecordSupplierPayment,
  onSaveSchedule,
  onCreateExpenseFromSchedule,
}: {
  suppliers: Supplier[];
  expenses: Expense[];
  expensePayments: ExpensePayment[];
  schedules: RecurringExpenseSchedule[];
  websites: Website[];
  services: Service[];
  clients: Client[];
  defaultCurrency: CurrencyCode;
  dateFormat: DateFormatPreference;
  onSaveSupplier: (
    data: {
      name: string;
      category: SupplierCategory;
      contactEmail: string;
      website: string;
      billingDetails: string;
      notes: string;
      status: SupplierStatus;
    },
    existing?: Supplier
  ) => Promise<void>;
  onArchiveSupplier: (supplier: Supplier, nextStatus: SupplierStatus) => Promise<void>;
  onSaveExpense: (
    data: {
      supplierId: string;
      description: string;
      category: SupplierCategory;
      currency: CurrencyCode;
      amountMinor: number;
      issueDate: string;
      dueDate: string;
      coverageStartDate: string;
      coverageEndDate: string;
      supplierInvoiceRef: string;
      notes: string;
      linkedAssetIds: string[];
      linkedServiceIds: string[];
      status: ExpenseStatus;
    },
    existing?: Expense
  ) => Promise<void>;
  onVoidExpense: (expense: Expense, reason: string) => Promise<void>;
  onRecordSupplierPayment: (
    expense: Expense,
    supplierName: string,
    data: {
      amountMinor: number;
      paymentDate: string;
      method: PaymentMethod;
      reference: string;
      notes: string;
      isCorrection: boolean;
    }
  ) => Promise<void>;
  onSaveSchedule: (
    data: {
      supplierId: string;
      description: string;
      category: SupplierCategory;
      currency: CurrencyCode;
      expectedAmountMinor: number;
      billingInterval: BillingInterval;
      nextRenewalDate: string;
      providerAutoRenew: boolean;
      reminderLeadDays: number;
      status: RecurringExpenseScheduleStatus;
      linkedAssetIds: string[];
      linkedServiceIds: string[];
      notes: string;
    },
    existing?: RecurringExpenseSchedule
  ) => Promise<void>;
  onCreateExpenseFromSchedule: (
    schedule: RecurringExpenseSchedule,
    supplierName: string,
    params: {
      issueDateISO: string;
      dueDateISO: string;
      supplierInvoiceRef: string;
      overrideAmountMinor: number;
      notes: string;
    }
  ) => Promise<void>;
}) {
  const todayISO = getTodayISO();
  const [subView, setSubView] = useState<ExpensesSubView>('expenses');
  const [selectedMetricCurrency, setSelectedMetricCurrency] =
    useState<CurrencyCode>(defaultCurrency);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [supplierFilter, setSupplierFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState<SupplierCategory | 'all'>('all');
  const [paymentStatusFilter, setPaymentStatusFilter] = useState<
    DerivedExpensePaymentStatus | 'all'
  >('all');
  const [dueWindowFilter, setDueWindowFilter] = useState<
    'all' | 'overdue' | 'due_30' | 'this_month'
  >('all');
  const [linkedEntityFilter, setLinkedEntityFilter] = useState('all');
  const [currencyFilter, setCurrencyFilter] = useState<CurrencyCode | 'all'>('all');

  // Modals state
  const [supplierModalState, setSupplierModalState] = useState<{
    open: boolean;
    supplier?: Supplier;
  }>({ open: false });
  const [expenseModalState, setExpenseModalState] = useState<{
    open: boolean;
    expense?: Expense;
    defaultSupplierId?: string;
  }>({ open: false });
  const [paymentModalExpense, setPaymentModalExpense] = useState<Expense | null>(null);
  const [scheduleModalState, setScheduleModalState] = useState<{
    open: boolean;
    schedule?: RecurringExpenseSchedule;
    defaultSupplierId?: string;
  }>({ open: false });
  const [createPeriodSchedule, setCreatePeriodSchedule] =
    useState<RecurringExpenseSchedule | null>(null);
  const [voidingExpense, setVoidingExpense] = useState<Expense | null>(null);
  const [voidReasonInput, setVoidReasonInput] = useState('');

  const supplierMap = useMemo(
    () => new Map(suppliers.map((s) => [s.id, s])),
    [suppliers]
  );
  const websiteMap = useMemo(
    () => new Map(websites.map((w) => [w.id, w])),
    [websites]
  );
  const serviceMap = useMemo(
    () => new Map(services.map((s) => [s.id, s])),
    [services]
  );

  const expenseMetrics = useMemo(
    () =>
      computeExpenseMetricsByCurrency({
        expenses,
        expensePayments,
        schedules,
        referenceDateISO: todayISO,
        primaryCurrency: defaultCurrency,
      }),
    [expenses, expensePayments, schedules, todayISO, defaultCurrency]
  );

  const activeCurrencySummary =
    expenseMetrics.byCurrency[selectedMetricCurrency] ||
    expenseMetrics.byCurrency[defaultCurrency];

  const filteredExpenses = useMemo(() => {
    const currentMonthPrefix = todayISO.slice(0, 7);
    const in30DaysISO = addCalendarDays(todayISO, 30);

    return expenses.filter((exp) => {
      const sup = supplierMap.get(exp.supplierId);
      const derivedStatus = deriveExpensePaymentStatus(exp, todayISO);

      if (supplierFilter !== 'all' && exp.supplierId !== supplierFilter) return false;
      if (categoryFilter !== 'all' && exp.category !== categoryFilter) return false;
      if (paymentStatusFilter !== 'all' && derivedStatus !== paymentStatusFilter) return false;
      if (currencyFilter !== 'all' && exp.currency !== currencyFilter) return false;

      if (dueWindowFilter === 'overdue' && derivedStatus !== 'overdue') return false;
      if (
        dueWindowFilter === 'due_30' &&
        !(exp.remainingMinor > 0 && exp.dueDate >= todayISO && exp.dueDate <= in30DaysISO)
      ) {
        return false;
      }
      if (dueWindowFilter === 'this_month' && !exp.dueDate.startsWith(currentMonthPrefix)) {
        return false;
      }

      if (linkedEntityFilter !== 'all') {
        if (linkedEntityFilter.startsWith('asset:')) {
          const aid = linkedEntityFilter.slice(6);
          if (!(exp.linkedAssetIds || []).includes(aid)) return false;
        } else if (linkedEntityFilter.startsWith('service:')) {
          const sid = linkedEntityFilter.slice(8);
          if (!(exp.linkedServiceIds || []).includes(sid)) return false;
        }
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchDesc = exp.description.toLowerCase().includes(q);
        const matchSup = (sup?.name || '').toLowerCase().includes(q);
        const matchRef = (exp.supplierInvoiceRef || '').toLowerCase().includes(q);
        if (!matchDesc && !matchSup && !matchRef) return false;
      }
      return true;
    });
  }, [
    expenses,
    supplierMap,
    todayISO,
    supplierFilter,
    categoryFilter,
    paymentStatusFilter,
    currencyFilter,
    dueWindowFilter,
    linkedEntityFilter,
    searchQuery,
  ]);

  const filteredSchedules = useMemo(() => {
    return schedules.filter((sch) => {
      const sup = supplierMap.get(sch.supplierId);
      if (supplierFilter !== 'all' && sch.supplierId !== supplierFilter) return false;
      if (categoryFilter !== 'all' && sch.category !== categoryFilter) return false;
      if (currencyFilter !== 'all' && sch.currency !== currencyFilter) return false;

      if (linkedEntityFilter !== 'all') {
        if (linkedEntityFilter.startsWith('asset:')) {
          const aid = linkedEntityFilter.slice(6);
          if (!(sch.linkedAssetIds || []).includes(aid)) return false;
        } else if (linkedEntityFilter.startsWith('service:')) {
          const sid = linkedEntityFilter.slice(8);
          if (!(sch.linkedServiceIds || []).includes(sid)) return false;
        }
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        if (
          !sch.description.toLowerCase().includes(q) &&
          !(sup?.name || '').toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [
    schedules,
    supplierMap,
    supplierFilter,
    categoryFilter,
    currencyFilter,
    linkedEntityFilter,
    searchQuery,
  ]);

  const filteredSuppliers = useMemo(() => {
    return suppliers.filter((sup) => {
      if (categoryFilter !== 'all' && sup.category !== categoryFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        if (
          !sup.name.toLowerCase().includes(q) &&
          !sup.contactEmail.toLowerCase().includes(q) &&
          !sup.billingDetails.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [suppliers, categoryFilter, searchQuery]);

  return (
    <div className="space-y-6">
      {/* Per-Currency Expense Metrics Header */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Studio Expenses &amp; Supplier Commitments
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Tracked strictly on the studio cost side — never subtracted from client charges or labeled as net profit.
            </p>
          </div>
          {expenseMetrics.activeCurrencies.length > 1 && (
            <div className="inline-flex items-center gap-1 p-1 rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-100/70 dark:bg-zinc-900/60">
              {expenseMetrics.activeCurrencies.map((curr) => (
                <button
                  key={curr}
                  type="button"
                  onClick={() => setSelectedMetricCurrency(curr)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                    selectedMetricCurrency === curr
                      ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-xs'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                  }`}
                >
                  {curr}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="yille-solid-card p-4 rounded-2xl">
            <span className="text-xs text-zinc-500 dark:text-zinc-400 block">
              Supplier payments this month ({activeCurrencySummary.currency})
            </span>
            <p className="text-xl font-semibold text-zinc-900 dark:text-zinc-100 mt-1 tabular-nums">
              {formatMoneyMinor(
                activeCurrencySummary.supplierPaymentsThisMonthMinor,
                activeCurrencySummary.currency
              )}
            </p>
            <span className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1 block">
              Actual supplier settlements recorded in {todayISO.slice(0, 7)}
            </span>
          </div>

          <div className="yille-solid-card p-4 rounded-2xl">
            <span className="text-xs text-zinc-500 dark:text-zinc-400 block">
              Outstanding expense balance ({activeCurrencySummary.currency})
            </span>
            <p className="text-xl font-semibold text-zinc-900 dark:text-zinc-100 mt-1 tabular-nums">
              {formatMoneyMinor(
                activeCurrencySummary.outstandingExpenseMinor,
                activeCurrencySummary.currency
              )}
            </p>
            <span className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1 block">
              Unpaid balance across recorded expenses
            </span>
          </div>

          <div className="yille-solid-card p-4 rounded-2xl">
            <span className="text-xs text-zinc-500 dark:text-zinc-400 block">
              Overdue expense balance ({activeCurrencySummary.currency})
            </span>
            <p
              className={`text-xl font-semibold mt-1 tabular-nums ${
                activeCurrencySummary.overdueExpenseMinor > 0
                  ? 'text-red-600 dark:text-red-400'
                  : 'text-zinc-900 dark:text-zinc-100'
              }`}
            >
              {formatMoneyMinor(
                activeCurrencySummary.overdueExpenseMinor,
                activeCurrencySummary.currency
              )}
            </p>
            <span className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1 block">
              {expenseMetrics.overdueExpenses.length} unpaid expense(s) past due date
            </span>
          </div>

          <div className="yille-solid-card p-4 rounded-2xl">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-zinc-500 dark:text-zinc-400">
                Expected recurring costs ({activeCurrencySummary.currency})
              </span>
              <span className="text-[10px] font-medium uppercase tracking-wider px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400">
                Forecast
              </span>
            </div>
            <p className="text-xl font-semibold text-zinc-900 dark:text-zinc-100 mt-1 tabular-nums">
              {formatMoneyMinor(
                activeCurrencySummary.expectedAnnualizedRecurringCostMinor,
                activeCurrencySummary.currency
              )}
              <span className="text-xs font-normal text-zinc-500 dark:text-zinc-400">/yr</span>
            </p>
            <span className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1 block tabular-nums">
              ≈{' '}
              {formatMoneyMinor(
                activeCurrencySummary.expectedMonthlyRecurringCostMinor,
                activeCurrencySummary.currency
              )}
              /mo across active schedules
            </span>
          </div>
        </div>
      </div>

      {/* Distinct Actionable Banners: Expected Renewal Date Passed vs Unpaid Expense Overdue */}
      {(expenseMetrics.expectedRenewalPassedSchedules.length > 0 ||
        expenseMetrics.overdueExpenses.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
          {expenseMetrics.expectedRenewalPassedSchedules.length > 0 && (
            <div className="p-4 rounded-2xl border border-amber-300/80 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30 flex items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <CalendarClock className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
                  <h3 className="text-xs font-semibold text-amber-950 dark:text-amber-200">
                    Expected renewal date passed ({expenseMetrics.expectedRenewalPassedSchedules.length})
                  </h3>
                </div>
                <p className="text-xs text-amber-900/90 dark:text-amber-300/90">
                  A recurring schedule’s expected renewal date has passed, but no expense occurrence
                  has been recorded for that period yet.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSubView('renewals')}
                className="yille-btn-secondary px-3 py-1.5 rounded-xl text-xs shrink-0"
              >
                Review Renewals
              </button>
            </div>
          )}

          {expenseMetrics.overdueExpenses.length > 0 && (
            <div className="p-4 rounded-2xl border border-red-300/80 dark:border-red-900/70 bg-red-50/70 dark:bg-red-950/30 flex items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
                  <h3 className="text-xs font-semibold text-red-950 dark:text-red-200">
                    Unpaid expense overdue ({expenseMetrics.overdueExpenses.length})
                  </h3>
                </div>
                <p className="text-xs text-red-900/90 dark:text-red-300/90">
                  Recorded supplier expense occurrences have an unpaid balance past their due date.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSubView('expenses');
                  setPaymentStatusFilter('overdue');
                }}
                className="yille-btn-secondary px-3 py-1.5 rounded-xl text-xs shrink-0"
              >
                Filter Overdue
              </button>
            </div>
          )}
        </div>
      )}

      {/* Secondary Sub-Navigation & Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-100/70 dark:bg-zinc-900/60">
          <button
            type="button"
            onClick={() => setSubView('expenses')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              subView === 'expenses'
                ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-xs'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
            }`}
          >
            Expenses ({expenses.filter((e) => e.status !== 'voided').length})
          </button>
          <button
            type="button"
            onClick={() => setSubView('schedules')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              subView === 'schedules'
                ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-xs'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
            }`}
          >
            Recurring schedules ({schedules.filter((s) => s.status === 'active').length})
          </button>
          <button
            type="button"
            onClick={() => setSubView('renewals')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              subView === 'renewals'
                ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-xs'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
            }`}
          >
            Upcoming renewals ({expenseMetrics.upcomingScheduleRenewals.length})
          </button>
          <button
            type="button"
            onClick={() => setSubView('suppliers')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              subView === 'suppliers'
                ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-xs'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
            }`}
          >
            Suppliers ({suppliers.filter((s) => s.status === 'active').length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSupplierModalState({ open: true })}
            className="yille-btn-secondary px-3.5 py-2 rounded-xl text-xs inline-flex items-center gap-1.5"
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>Add Supplier</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (suppliers.length === 0) {
                setSupplierModalState({ open: true });
              } else {
                setScheduleModalState({ open: true });
              }
            }}
            className="yille-btn-secondary px-3.5 py-2 rounded-xl text-xs inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Add Recurring Schedule</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (suppliers.length === 0) {
                setSupplierModalState({ open: true });
              } else {
                setExpenseModalState({ open: true });
              }
            }}
            className="yille-btn-primary px-3.5 py-2 rounded-xl text-xs inline-flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Record Expense</span>
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="yille-solid-card p-3.5 rounded-2xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search description, supplier, ref..."
            className={`${inputClass} pl-8 py-1.5 text-xs`}
          />
        </div>

        <select
          value={supplierFilter}
          onChange={(e) => setSupplierFilter(e.target.value)}
          className={`${inputClass} py-1.5 text-xs`}
        >
          <option value="all">All suppliers</option>
          {suppliers.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value as SupplierCategory | 'all')}
          className={`${inputClass} py-1.5 text-xs`}
        >
          <option value="all">All categories</option>
          <option value="hosting">Hosting</option>
          <option value="registrar">Registrar</option>
          <option value="software">Software</option>
          <option value="contractor">Contractor</option>
          <option value="other">Other</option>
        </select>

        {subView === 'expenses' ? (
          <select
            value={paymentStatusFilter}
            onChange={(e) =>
              setPaymentStatusFilter(e.target.value as DerivedExpensePaymentStatus | 'all')
            }
            className={`${inputClass} py-1.5 text-xs`}
          >
            <option value="all">All payment statuses</option>
            <option value="unpaid">Unpaid</option>
            <option value="partially_paid">Partially paid</option>
            <option value="overdue">Overdue</option>
            <option value="paid">Paid</option>
            <option value="voided">Voided</option>
          </select>
        ) : (
          <select
            value={dueWindowFilter}
            onChange={(e) =>
              setDueWindowFilter(
                e.target.value as 'all' | 'overdue' | 'due_30' | 'this_month'
              )
            }
            className={`${inputClass} py-1.5 text-xs`}
          >
            <option value="all">All due windows</option>
            <option value="overdue">Overdue</option>
            <option value="due_30">Due within 30 days</option>
            <option value="this_month">Due this month</option>
          </select>
        )}

        <select
          value={linkedEntityFilter}
          onChange={(e) => setLinkedEntityFilter(e.target.value)}
          className={`${inputClass} py-1.5 text-xs`}
        >
          <option value="all">All linked assets &amp; services</option>
          {websites.length > 0 && (
            <optgroup label="Digital Assets">
              {websites.map((w) => (
                <option key={`asset:${w.id}`} value={`asset:${w.id}`}>
                  Asset: {w.name}
                </option>
              ))}
            </optgroup>
          )}
          {services.length > 0 && (
            <optgroup label="Recurring Services">
              {services.map((s) => (
                <option key={`service:${s.id}`} value={`service:${s.id}`}>
                  Service: {s.name}
                </option>
              ))}
            </optgroup>
          )}
        </select>

        <select
          value={currencyFilter}
          onChange={(e) => setCurrencyFilter(e.target.value as CurrencyCode | 'all')}
          className={`${inputClass} py-1.5 text-xs`}
        >
          <option value="all">All currencies</option>
          <option value="EUR">EUR (€)</option>
          <option value="USD">USD ($)</option>
          <option value="GBP">GBP (£)</option>
        </select>
      </div>

      {/* SUBVIEW 1: EXPENSES */}
      {subView === 'expenses' && (
        <div className="yille-solid-card rounded-2xl overflow-hidden">
          {filteredExpenses.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                No studio expenses match the current view
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">
                Record one-off or period supplier bills here, link them to managed assets or services, and track partial or full supplier payments.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-zinc-200/80 dark:border-zinc-800/80 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 bg-zinc-50/60 dark:bg-zinc-900/40">
                    <th className="py-3 px-4">Expense &amp; Supplier</th>
                    <th className="py-3 px-3">Category</th>
                    <th className="py-3 px-3">Linked Assets / Services</th>
                    <th className="py-3 px-3">Due / Coverage</th>
                    <th className="py-3 px-3 text-right">Amount</th>
                    <th className="py-3 px-3 text-right">Paid / Remaining</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70 text-xs">
                  {filteredExpenses.map((exp) => {
                    const sup = supplierMap.get(exp.supplierId);
                    const pStatus = deriveExpensePaymentStatus(exp, todayISO);
                    const sharedInfo = isSharedCostRecord(exp, websites, services);
                    const paymentsForExpense = expensePayments.filter(
                      (p) => p.expenseId === exp.id
                    );

                    return (
                      <tr
                        key={exp.id}
                        className="hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40 transition-colors"
                      >
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-zinc-900 dark:text-zinc-100">
                              {exp.description}
                            </span>
                            {exp.isDemo && <DemoRecordTag />}
                          </div>
                          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 flex flex-wrap items-center gap-2">
                            <span>{sup?.name || 'Supplier'}</span>
                            {exp.supplierInvoiceRef && (
                              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800">
                                Ref: {exp.supplierInvoiceRef}
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="py-3.5 px-3 text-zinc-700 dark:text-zinc-300">
                          {formatSupplierCategoryLabel(exp.category)}
                        </td>

                        <td className="py-3.5 px-3">
                          <div className="flex flex-wrap items-center gap-1">
                            {sharedInfo.isShared && (
                              <span
                                title="Linked to multiple assets or services — counted once in studio totals"
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-blue-50 dark:bg-blue-950/60 text-[#0066DD] dark:text-[#52A3FF] border border-blue-200/70 dark:border-blue-800/60"
                              >
                                <Layers className="w-2.5 h-2.5" />
                                Shared
                              </span>
                            )}
                            {(exp.linkedAssetIds || []).map((aid) => {
                              const w = websiteMap.get(aid);
                              return w ? (
                                <span
                                  key={aid}
                                  className="px-1.5 py-0.5 rounded text-[10px] bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300"
                                >
                                  {w.name}
                                </span>
                              ) : null;
                            })}
                            {(exp.linkedServiceIds || []).map((sid) => {
                              const s = serviceMap.get(sid);
                              return s ? (
                                <span
                                  key={sid}
                                  className="px-1.5 py-0.5 rounded text-[10px] bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300"
                                >
                                  {s.name}
                                </span>
                              ) : null;
                            })}
                            {sharedInfo.totalLinks === 0 && (
                              <span className="text-[11px] text-zinc-400">Studio general</span>
                            )}
                          </div>
                        </td>

                        <td className="py-3.5 px-3 tabular-nums">
                          <div className="text-zinc-900 dark:text-zinc-100">
                            Due {formatWorkspaceDate(exp.dueDate, dateFormat)}
                          </div>
                          {exp.coverageStartDate && exp.coverageEndDate && (
                            <div className="text-[10px] text-zinc-500">
                              {formatWorkspaceDate(exp.coverageStartDate, dateFormat)} →{' '}
                              {formatWorkspaceDate(exp.coverageEndDate, dateFormat)}
                            </div>
                          )}
                        </td>

                        <td className="py-3.5 px-3 text-right font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                          {formatMoneyMinor(exp.amountMinor, exp.currency)}
                        </td>

                        <td className="py-3.5 px-3 text-right tabular-nums">
                          <div className="text-emerald-700 dark:text-emerald-400">
                            Paid: {formatMoneyMinor(exp.paidMinor, exp.currency)}
                          </div>
                          <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                            Rem: {formatMoneyMinor(exp.remainingMinor, exp.currency)}
                          </div>
                        </td>

                        <td className="py-3.5 px-3">
                          <ExpensePaymentStatusLabel status={pStatus} />
                          {paymentsForExpense.length > 0 && (
                            <div className="text-[10px] text-zinc-400 mt-0.5">
                              {paymentsForExpense.length} payment entry(s)
                            </div>
                          )}
                        </td>

                        <td className="py-3.5 px-4 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {exp.status !== 'voided' && (
                              <button
                                type="button"
                                onClick={() => setPaymentModalExpense(exp)}
                                className="yille-btn-secondary px-2.5 py-1 rounded-lg text-[11px]"
                              >
                                {exp.remainingMinor > 0 ? 'Record Payment' : 'Adjust Payment'}
                              </button>
                            )}
                            {exp.status !== 'voided' && (
                              <button
                                type="button"
                                onClick={() =>
                                  setExpenseModalState({ open: true, expense: exp })
                                }
                                className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                                title="Edit expense"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {exp.status !== 'voided' && exp.paidMinor === 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  setVoidingExpense(exp);
                                  setVoidReasonInput('');
                                }}
                                className="p-1.5 rounded-lg text-zinc-500 hover:text-red-600 dark:hover:text-red-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                                title="Void expense"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* SUBVIEW 2 & 3: RECURRING SCHEDULES & UPCOMING RENEWALS */}
      {(subView === 'schedules' || subView === 'renewals') && (
        <div className="yille-solid-card rounded-2xl overflow-hidden">
          {filteredSchedules.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                No recurring expense schedules found
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">
                Add recurring supplier schedules (monthly, annual, or every two years) to monitor upcoming supplier renewals and generate period expenses explicitly.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-zinc-200/80 dark:border-zinc-800/80 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 bg-zinc-50/60 dark:bg-zinc-900/40">
                    <th className="py-3 px-4">Schedule &amp; Supplier</th>
                    <th className="py-3 px-3">Frequency</th>
                    <th className="py-3 px-3">Linked Assets / Services</th>
                    <th className="py-3 px-3">Next Renewal</th>
                    <th className="py-3 px-3 text-right">Expected Cost (Forecast)</th>
                    <th className="py-3 px-3">Renewal State</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70 text-xs">
                  {filteredSchedules
                    .filter((sch) => {
                      if (subView !== 'renewals') return true;
                      const win = deriveExpenseScheduleRenewalWindow(sch, expenses, todayISO);
                      return (
                        win.window === 'expected_renewal_passed' ||
                        win.window === 'due_soon' ||
                        (win.daysUntilRenewal !== null && win.daysUntilRenewal <= 60)
                      );
                    })
                    .map((sch) => {
                      const sup = supplierMap.get(sch.supplierId);
                      const evalWin = deriveExpenseScheduleRenewalWindow(
                        sch,
                        expenses,
                        todayISO
                      );
                      const sharedInfo = isSharedCostRecord(sch, websites, services);

                      return (
                        <tr
                          key={sch.id}
                          className="hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40 transition-colors"
                        >
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-2">
                              <span className="font-medium text-zinc-900 dark:text-zinc-100">
                                {sch.description}
                              </span>
                              {sch.isDemo && <DemoRecordTag />}
                            </div>
                            <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                              {sup?.name || 'Supplier'} · {formatSupplierCategoryLabel(sch.category)}
                            </div>
                          </td>

                          <td className="py-3.5 px-3 text-zinc-700 dark:text-zinc-300">
                            {sch.billingInterval === 'monthly'
                              ? 'Monthly'
                              : sch.billingInterval === 'annual'
                              ? 'Annual'
                              : 'Every two years'}
                            <div className="text-[10px] text-zinc-400">
                              {sch.providerAutoRenew ? 'Auto-renew on' : 'Manual renewal'}
                            </div>
                          </td>

                          <td className="py-3.5 px-3">
                            <div className="flex flex-wrap items-center gap-1">
                              {sharedInfo.isShared && (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-blue-50 dark:bg-blue-950/60 text-[#0066DD] dark:text-[#52A3FF] border border-blue-200/70 dark:border-blue-800/60">
                                  <Layers className="w-2.5 h-2.5" />
                                  Shared ({sharedInfo.totalLinks})
                                </span>
                              )}
                              {(sch.linkedAssetIds || []).map((aid) => {
                                const w = websiteMap.get(aid);
                                return w ? (
                                  <span
                                    key={aid}
                                    className="px-1.5 py-0.5 rounded text-[10px] bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300"
                                  >
                                    {w.name}
                                  </span>
                                ) : null;
                              })}
                              {(sch.linkedServiceIds || []).map((sid) => {
                                const s = serviceMap.get(sid);
                                return s ? (
                                  <span
                                    key={sid}
                                    className="px-1.5 py-0.5 rounded text-[10px] bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300"
                                  >
                                    {s.name}
                                  </span>
                                ) : null;
                              })}
                              {sharedInfo.totalLinks === 0 && (
                                <span className="text-[11px] text-zinc-400">Studio general</span>
                              )}
                            </div>
                          </td>

                          <td className="py-3.5 px-3 tabular-nums">
                            <div className="font-medium text-zinc-900 dark:text-zinc-100">
                              {formatWorkspaceDate(sch.nextRenewalDate, dateFormat)}
                            </div>
                            {evalWin.daysUntilRenewal !== null && (
                              <div className="text-[10px] text-zinc-500">
                                {evalWin.daysUntilRenewal < 0
                                  ? `${Math.abs(evalWin.daysUntilRenewal)}d ago`
                                  : evalWin.daysUntilRenewal === 0
                                  ? 'Today'
                                  : `In ${evalWin.daysUntilRenewal}d`}
                              </div>
                            )}
                          </td>

                          <td className="py-3.5 px-3 text-right font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                            {formatMoneyMinor(sch.expectedAmountMinor, sch.currency)}
                          </td>

                          <td className="py-3.5 px-3">
                            {evalWin.window === 'expected_renewal_passed' ? (
                              <StatusDotLabel
                                tone="amber"
                                label="Expected renewal date passed"
                              />
                            ) : evalWin.window === 'due_soon' ? (
                              <StatusDotLabel tone="blue" label="Renewal due soon" />
                            ) : evalWin.window === 'upcoming' ? (
                              <StatusDotLabel tone="emerald" label="Active schedule" />
                            ) : (
                              <StatusDotLabel tone="slate" label={sch.status} />
                            )}
                          </td>

                          <td className="py-3.5 px-4 text-right">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {sch.status === 'active' && (
                                <button
                                  type="button"
                                  onClick={() => setCreatePeriodSchedule(sch)}
                                  className="yille-btn-primary px-2.5 py-1 rounded-lg text-[11px]"
                                >
                                  Create expense for this period
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  setScheduleModalState({ open: true, schedule: sch })
                                }
                                className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                                title="Edit schedule"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* SUBVIEW 4: SUPPLIERS */}
      {subView === 'suppliers' && (
        <div className="yille-solid-card rounded-2xl overflow-hidden">
          {filteredSuppliers.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                No suppliers found
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">
                Add your studio’s hosting providers, domain registrars, software vendors, and contractors.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-zinc-200/80 dark:border-zinc-800/80 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 bg-zinc-50/60 dark:bg-zinc-900/40">
                    <th className="py-3 px-4">Supplier</th>
                    <th className="py-3 px-3">Category</th>
                    <th className="py-3 px-3">Contact &amp; Billing Reference</th>
                    <th className="py-3 px-3 text-right">Linked Records</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70 text-xs">
                  {filteredSuppliers.map((sup) => {
                    const supExpenses = expenses.filter(
                      (e) => e.supplierId === sup.id && e.status !== 'voided'
                    );
                    const supSchedules = schedules.filter(
                      (s) => s.supplierId === sup.id && s.status === 'active'
                    );
                    const deletable = canDeleteSupplier(sup.id, expenses, schedules);

                    return (
                      <tr
                        key={sup.id}
                        className="hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40 transition-colors"
                      >
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-zinc-900 dark:text-zinc-100">
                              {sup.name}
                            </span>
                            {sup.isDemo && <DemoRecordTag />}
                          </div>
                          {sup.website && (
                            <a
                              href={sup.website}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[11px] text-[#0066DD] dark:text-[#52A3FF] hover:underline inline-flex items-center gap-1 mt-0.5"
                            >
                              <span>{sup.website}</span>
                              <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          )}
                        </td>

                        <td className="py-3.5 px-3 text-zinc-700 dark:text-zinc-300">
                          {formatSupplierCategoryLabel(sup.category)}
                        </td>

                        <td className="py-3.5 px-3">
                          {sup.contactEmail && (
                            <div className="text-zinc-800 dark:text-zinc-200">
                              {sup.contactEmail}
                            </div>
                          )}
                          {sup.billingDetails && (
                            <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                              {sup.billingDetails}
                            </div>
                          )}
                        </td>

                        <td className="py-3.5 px-3 text-right tabular-nums">
                          <div className="text-zinc-900 dark:text-zinc-100">
                            {supExpenses.length} expense(s)
                          </div>
                          <div className="text-[11px] text-zinc-500">
                            {supSchedules.length} active schedule(s)
                          </div>
                        </td>

                        <td className="py-3.5 px-3">
                          <StatusDotLabel
                            tone={sup.status === 'active' ? 'emerald' : 'slate'}
                            label={sup.status === 'active' ? 'Active' : 'Archived'}
                          />
                        </td>

                        <td className="py-3.5 px-4 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setExpenseModalState({
                                  open: true,
                                  defaultSupplierId: sup.id,
                                })
                              }
                              className="yille-btn-secondary px-2.5 py-1 rounded-lg text-[11px]"
                            >
                              + Expense
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setSupplierModalState({ open: true, supplier: sup })
                              }
                              className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                              title="Edit supplier"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onArchiveSupplier(
                                  sup,
                                  sup.status === 'active' ? 'archived' : 'active'
                                )
                              }
                              className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                              title={
                                sup.status === 'active'
                                  ? deletable
                                    ? 'Archive supplier'
                                    : 'Archive supplier (referenced by expenses/schedules; deletion prevented)'
                                  : 'Restore supplier'
                              }
                            >
                              {sup.status === 'active' ? (
                                <Archive className="w-3.5 h-3.5" />
                              ) : (
                                <RotateCcw className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Modals */}
      {supplierModalState.open && (
        <SupplierModal
          initial={supplierModalState.supplier}
          onClose={() => setSupplierModalState({ open: false })}
          onSave={async (data) => {
            await onSaveSupplier(data, supplierModalState.supplier);
          }}
        />
      )}

      {expenseModalState.open && (
        <ExpenseModal
          initial={expenseModalState.expense}
          suppliers={suppliers}
          websites={websites}
          services={services}
          clients={clients}
          defaultCurrency={defaultCurrency}
          defaultSupplierId={expenseModalState.defaultSupplierId}
          onClose={() => setExpenseModalState({ open: false })}
          onSave={async (data) => {
            await onSaveExpense(data, expenseModalState.expense);
          }}
        />
      )}

      {paymentModalExpense && (
        <SupplierPaymentModal
          expense={paymentModalExpense}
          supplierName={
            supplierMap.get(paymentModalExpense.supplierId)?.name || 'Supplier'
          }
          onClose={() => setPaymentModalExpense(null)}
          onRecordPayment={async (data) => {
            await onRecordSupplierPayment(
              paymentModalExpense,
              supplierMap.get(paymentModalExpense.supplierId)?.name || 'Supplier',
              data
            );
          }}
        />
      )}

      {scheduleModalState.open && (
        <RecurringExpenseScheduleModal
          initial={scheduleModalState.schedule}
          suppliers={suppliers}
          websites={websites}
          services={services}
          clients={clients}
          defaultCurrency={defaultCurrency}
          defaultSupplierId={scheduleModalState.defaultSupplierId}
          onClose={() => setScheduleModalState({ open: false })}
          onSave={async (data) => {
            await onSaveSchedule(data, scheduleModalState.schedule);
          }}
        />
      )}

      {createPeriodSchedule && (
        <CreateExpenseFromScheduleModal
          schedule={createPeriodSchedule}
          supplierName={
            supplierMap.get(createPeriodSchedule.supplierId)?.name || 'Supplier'
          }
          onClose={() => setCreatePeriodSchedule(null)}
          onConfirm={async (params) => {
            await onCreateExpenseFromSchedule(
              createPeriodSchedule,
              supplierMap.get(createPeriodSchedule.supplierId)?.name || 'Supplier',
              params
            );
          }}
        />
      )}

      {voidingExpense && (
        <DialogFrame
          title="Void Studio Expense"
          subtitle={`Mark "${voidingExpense.description}" as voided while preserving audit history.`}
          onClose={() => setVoidingExpense(null)}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await onVoidExpense(
                voidingExpense,
                voidReasonInput.trim() || 'Voided by user'
              );
              setVoidingExpense(null);
            }}
            className="space-y-4"
          >
            <div>
              <label className={labelClass}>Reason for Voiding *</label>
              <input
                type="text"
                required
                value={voidReasonInput}
                onChange={(e) => setVoidReasonInput(e.target.value)}
                placeholder="e.g. Duplicate supplier bill or credit note issued"
                className={inputClass}
              />
            </div>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setVoidingExpense(null)}
                className="yille-btn-secondary px-4 py-2 rounded-xl text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl text-xs font-medium bg-red-600 hover:bg-red-700 text-white transition-colors"
              >
                Confirm Void
              </button>
            </div>
          </form>
        </DialogFrame>
      )}
    </div>
  );
}
