import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  KeyRound,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
  addCalendarDays,
  addCalendarInterval,
  applyCatalogItemToServiceFormState,
  applyExplicitServicePrefill,
  buildInitialCatalogItemFormState,
  buildInitialServiceFormState,
  createDefaultDeliveryChecklist,
  EDIT_SERVICE_MODAL_SUBTITLE,
  ExplicitServicePrefillSource,
  formatMoneyMinor,
  formatWorkspaceDate,
  handleServiceFormClientChange,
  hasServiceBillingHistory,
  NEW_SERVICE_MODAL_SUBTITLE,
  parseAmountToMinor,
  prepareOneTimeServiceCharge,
  prepareRecurringServicePeriodCharge,
  prepareServiceRenewalExecution,
  recalculateServiceFormDates,
  resolveAssetType,
  resolveServiceBillingType,
  validateAndBuildCatalogItemPayload,
  validateAndBuildServicePayload,
} from '../domain/businessLogic';
import { generateSafeId, getTodayISO } from '../services/workspaceRepository';
import {
  AssetType,
  BillingInterval,
  Charge,
  ChecklistItem,
  Client,
  ClientStatus,
  CurrencyCode,
  DateFormatPreference,
  OwnershipBilling,
  PackageTemplate,
  PaymentMethod,
  Project,
  ProjectStatus,
  ProjectType,
  Quote,
  RenewalRecord,
  Service,
  ServiceBillingType,
  ServiceCatalogItem,
  ServiceCatalogStatus,
  ServiceCategory,
  ServiceStatus,
  Task,
  TaskBillingClassification,
  TaskPriority,
  TaskStatus,
  Website,
  WebsiteStatus,
} from '../types/domain';

interface DialogFrameProps {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  maxWidthClass?: string;
}

export function DialogFrame({
  title,
  subtitle,
  onClose,
  children,
  maxWidthClass = 'max-w-xl',
}: DialogFrameProps) {
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 overflow-y-auto overscroll-contain z-50 flex items-center justify-center p-4 sm:p-6 bg-black/45 dark:bg-black/68 backdrop-blur-[2px] transition-opacity"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dialog-title"
    >
      <div
        className={`w-full my-auto ${maxWidthClass} rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-solid)] shadow-2xl overflow-hidden flex flex-col max-h-[90dvh]`}
      >
        <div className="px-6 py-4 border-b border-[var(--border-subtle)] bg-[var(--surface-elevated)] flex items-center justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <h2
              id="dialog-title"
              className="yille-section-title text-[var(--text-primary)]"
            >
              {title}
            </h2>
            {subtitle && (
              <p className="text-xs text-[var(--text-muted)] mt-0.5 leading-relaxed">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-2 rounded-xl text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-zinc-200/60 dark:hover:bg-zinc-800/80 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto bg-[var(--surface-solid)] text-[var(--text-primary)]">
          {children}
        </div>
      </div>
    </div>
  );
}

const inputClass =
  'w-full px-3.5 py-2 text-sm rounded-xl border border-zinc-300/90 dark:border-zinc-700/90 bg-white dark:bg-[#141418] text-[#111114] dark:text-[#F5F5F7] placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none focus:border-[var(--yille-focus-ring)] transition-colors';
const labelClass = 'block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5';

// 1. Create / Bootstrap Workspace Modal
export function CreateWorkspaceModal({
  onClose,
  onSubmit,
  presetRainbyte = false,
}: {
  onClose: () => void;
  onSubmit: (data: {
    name: string;
    logoText: string;
    contactEmail: string;
    contactPhone: string;
    billingAddress: string;
    taxId: string;
    defaultCurrency: CurrencyCode;
    timezone: string;
    dateFormat: DateFormatPreference;
  }) => Promise<void>;
  presetRainbyte?: boolean;
}) {
  const [name, setName] = useState(presetRainbyte ? 'Rainbyte Studio' : '');
  const [logoText, setLogoText] = useState(presetRainbyte ? 'RB' : '');
  const [contactEmail, setContactEmail] = useState(
    presetRainbyte ? 'hello@rainbytestudio.gr' : ''
  );
  const [contactPhone, setContactPhone] = useState(presetRainbyte ? '+30 210 440 1200' : '');
  const [billingAddress, setBillingAddress] = useState(
    presetRainbyte ? 'Ερμού 112, Αθήνα 105 54, Ελλάδα' : ''
  );
  const [taxId, setTaxId] = useState(presetRainbyte ? 'EL801948201' : '');
  const [defaultCurrency, setDefaultCurrency] = useState<CurrencyCode>('EUR');
  const [timezone, setTimezone] = useState('Europe/Athens');
  const [dateFormat, setDateFormat] = useState<DateFormatPreference>('DD/MM/YYYY');
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setErr('Workspace name is required.');
      return;
    }
    setSubmitting(true);
    setErr(null);
    try {
      await onSubmit({
        name: name.trim(),
        logoText:
          logoText.trim() ||
          name
            .trim()
            .split(/\s+/)
            .map((w) => w[0])
            .join('')
            .toUpperCase()
            .slice(0, 3),
        contactEmail,
        contactPhone,
        billingAddress,
        taxId,
        defaultCurrency,
        timezone,
        dateFormat,
      });
      onClose();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Failed to create workspace.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DialogFrame
      title={presetRainbyte ? 'Bootstrap Rainbyte Studio Workspace' : 'Create Studio Workspace'}
      subtitle="Each workspace owns its isolated clients, projects, digital assets, renewals, and ledger."
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {err && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{err}</span>
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="sm:col-span-2">
            <label className={labelClass}>Studio or Business Name *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Rainbyte Studio"
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Logo Monogram</label>
            <input
              type="text"
              maxLength={4}
              value={logoText}
              onChange={(e) => setLogoText(e.target.value.toUpperCase())}
              placeholder="RB"
              className={inputClass}
            />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>Contact Email</label>
            <input
              type="email"
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              placeholder="studio@example.com"
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Phone</label>
            <input
              type="text"
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              placeholder="+30 210 ..."
              className={inputClass}
            />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className={labelClass}>Default Currency</label>
            <select
              value={defaultCurrency}
              onChange={(e) => setDefaultCurrency(e.target.value as CurrencyCode)}
              className={inputClass}
            >
              <option value="EUR">EUR (€)</option>
              <option value="USD">USD ($)</option>
              <option value="GBP">GBP (£)</option>
            </select>
          </div>
          <div>
            <label className={labelClass}>Timezone</label>
            <input
              type="text"
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Date Format</label>
            <select
              value={dateFormat}
              onChange={(e) => setDateFormat(e.target.value as DateFormatPreference)}
              className={inputClass}
            >
              <option value="DD/MM/YYYY">DD/MM/YYYY</option>
              <option value="YYYY-MM-DD">YYYY-MM-DD</option>
              <option value="MM/DD/YYYY">MM/DD/YYYY</option>
            </select>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>Tax ID / VAT (ΑΦΜ)</label>
            <input
              type="text"
              value={taxId}
              onChange={(e) => setTaxId(e.target.value)}
              placeholder="EL..."
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Billing Address</label>
            <input
              type="text"
              value={billingAddress}
              onChange={(e) => setBillingAddress(e.target.value)}
              placeholder="Street, City, Country"
              className={inputClass}
            />
          </div>
        </div>
        <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium rounded-lg yille-btn-secondary transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 text-xs font-medium rounded-lg yille-btn-primary transition-colors disabled:opacity-50"
          >
            {submitting ? 'Creating Workspace...' : 'Create Workspace'}
          </button>
        </div>
      </form>
    </DialogFrame>
  );
}

// 2. Client Modal
export function ClientModal({
  initialClient,
  onClose,
  onSubmit,
}: {
  initialClient?: Client;
  onClose: () => void;
  onSubmit: (
    data: Pick<
      Client,
      'name' | 'contactName' | 'email' | 'phone' | 'billingAddress' | 'taxId' | 'notes' | 'status'
    >
  ) => Promise<void>;
}) {
  const [name, setName] = useState(initialClient?.name || '');
  const [contactName, setContactName] = useState(initialClient?.contactName || '');
  const [email, setEmail] = useState(initialClient?.email || '');
  const [phone, setPhone] = useState(initialClient?.phone || '');
  const [billingAddress, setBillingAddress] = useState(initialClient?.billingAddress || '');
  const [taxId, setTaxId] = useState(initialClient?.taxId || '');
  const [notes, setNotes] = useState(initialClient?.notes || '');
  const [status, setStatus] = useState<ClientStatus>(initialClient?.status || 'active');
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setErr('Business or client name is required.');
      return;
    }
    setSubmitting(true);
    setErr(null);
    try {
      await onSubmit({
        name,
        contactName,
        email,
        phone,
        billingAddress,
        taxId,
        notes,
        status,
      });
      onClose();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Failed to save client.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DialogFrame
      title={initialClient ? 'Edit Client' : 'New Client'}
      subtitle="Client records with financial history are archived rather than deleted."
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {err && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
            {err}
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="sm:col-span-2">
            <label className={labelClass}>Business or Client Name *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Kallisto Ceramics Athens"
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Status</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as ClientStatus)}
              className={inputClass}
            >
              <option value="active">Active</option>
              <option value="archived">Archived</option>
            </select>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>Primary Contact Name</label>
            <input
              type="text"
              value={contactName}
              onChange={(e) => setContactName(e.target.value)}
              placeholder="e.g. Ελένη Παπαδοπούλου"
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Tax ID / VAT (Optional)</label>
            <input
              type="text"
              value={taxId}
              onChange={(e) => setTaxId(e.target.value)}
              placeholder="EL099482173"
              className={inputClass}
            />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="contact@client.gr"
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Phone</label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+30 210 ..."
              className={inputClass}
            />
          </div>
        </div>
        <div>
          <label className={labelClass}>Billing Address</label>
          <input
            type="text"
            value={billingAddress}
            onChange={(e) => setBillingAddress(e.target.value)}
            placeholder="Street, Postal Code, City, Country"
            className={inputClass}
          />
        </div>
        <div>
          <label className={labelClass}>Notes</label>
          <textarea
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Communication preferences, billing notes, or studio context..."
            className={inputClass}
          />
        </div>
        <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium rounded-lg yille-btn-secondary"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 text-xs font-medium rounded-lg yille-btn-primary disabled:opacity-50"
          >
            {submitting ? 'Saving...' : 'Save Client'}
          </button>
        </div>
      </form>
    </DialogFrame>
  );
}

// 3. Project Modal (with Delivery Checklist & explicit note that completing a project does NOT auto-activate services)
export function ProjectModal({
  initialProject,
  clients,
  websites,
  defaultCurrency,
  defaultClientId,
  onClose,
  onSubmit,
}: {
  initialProject?: Project;
  clients: Client[];
  websites: Website[];
  defaultCurrency: CurrencyCode;
  defaultClientId?: string;
  onClose: () => void;
  onSubmit: (
    data: Pick<
      Project,
      | 'clientId'
      | 'name'
      | 'description'
      | 'projectType'
      | 'status'
      | 'agreedFeeMinor'
      | 'currency'
      | 'startDate'
      | 'targetDate'
      | 'websiteId'
      | 'notes'
      | 'checklist'
    >
  ) => Promise<void>;
}) {
  const today = getTodayISO();
  const [clientId, setClientId] = useState(
    initialProject?.clientId || defaultClientId || clients[0]?.id || ''
  );
  const [name, setName] = useState(initialProject?.name || '');
  const [description, setDescription] = useState(initialProject?.description || '');
  const [projectType, setProjectType] = useState<ProjectType>(
    initialProject?.projectType || 'website'
  );
  const [status, setStatus] = useState<ProjectStatus>(initialProject?.status || 'in_progress');
  const [feeInput, setFeeInput] = useState(
    initialProject ? (initialProject.agreedFeeMinor / 100).toFixed(2) : '2000.00'
  );
  const [currency, setCurrency] = useState<CurrencyCode>(
    initialProject?.currency || defaultCurrency
  );
  const [startDate, setStartDate] = useState(initialProject?.startDate || today);
  const [targetDate, setTargetDate] = useState(
    initialProject?.targetDate || addCalendarDays(today, 30)
  );
  const [websiteId, setWebsiteId] = useState(initialProject?.websiteId || '');
  const [notes, setNotes] = useState(initialProject?.notes || '');
  const [checklist, setChecklist] = useState<ChecklistItem[]>(
    initialProject?.checklist && initialProject.checklist.length > 0
      ? initialProject.checklist
      : createDefaultDeliveryChecklist(initialProject?.projectType || 'website')
  );
  const [newCheckItem, setNewCheckItem] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const clientWebsites = websites.filter((w) => !clientId || w.clientId === clientId);

  const handleResetChecklistToPreset = (type: ProjectType) => {
    setChecklist(createDefaultDeliveryChecklist(type));
  };

  const handleAddChecklistItem = () => {
    if (!newCheckItem.trim()) return;
    setChecklist((prev) => [
      ...prev,
      {
        id: `chk_${Date.now().toString(36)}`,
        label: newCheckItem.trim().slice(0, 160),
        completed: false,
      },
    ]);
    setNewCheckItem('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientId) {
      setErr('Please select a client.');
      return;
    }
    if (!name.trim()) {
      setErr('Project name is required.');
      return;
    }
    setSubmitting(true);
    setErr(null);
    try {
      await onSubmit({
        clientId,
        name,
        description,
        projectType,
        status,
        agreedFeeMinor: Math.max(0, parseAmountToMinor(feeInput)),
        currency,
        startDate,
        targetDate,
        websiteId,
        notes,
        checklist,
      });
      onClose();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Failed to save project.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DialogFrame
      title={initialProject ? 'Edit Project' : 'New Project'}
      subtitle="Track delivery milestones and agreed one-time project fees. Completing a project never activates recurring services without confirmation."
      onClose={onClose}
      maxWidthClass="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {err && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
            {err}
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>Client *</label>
            <select
              required
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              className={inputClass}
            >
              <option value="">Select client...</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass}>Linked Asset (Optional)</label>
            <select
              value={websiteId}
              onChange={(e) => setWebsiteId(e.target.value)}
              className={inputClass}
            >
              <option value="">None linked yet</option>
              {clientWebsites.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                  {w.url ? ` (${w.url})` : ''}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="sm:col-span-2">
            <label className={labelClass}>Project Name *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Kallisto E-Commerce Store"
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Project Type</label>
            <select
              value={projectType}
              onChange={(e) => {
                const nextType = e.target.value as ProjectType;
                setProjectType(nextType);
                if (!initialProject) handleResetChecklistToPreset(nextType);
              }}
              className={inputClass}
            >
              <option value="website">Website</option>
              <option value="ecommerce">E-commerce</option>
              <option value="redesign">Redesign</option>
              <option value="custom">Custom</option>
            </select>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className={labelClass}>Status</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as ProjectStatus)}
              className={inputClass}
            >
              <option value="planned">Planned</option>
              <option value="in_progress">In progress</option>
              <option value="awaiting_client">Awaiting client</option>
              <option value="ready_for_review">Ready for review</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>
          <div>
            <label className={labelClass}>Agreed One-Time Fee</label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={feeInput}
              onChange={(e) => setFeeInput(e.target.value)}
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
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>Start Date</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Target Completion Date</label>
            <input
              type="date"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              className={inputClass}
            />
          </div>
        </div>
        <div>
          <label className={labelClass}>Description</label>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Scope summary and deliverables..."
            className={inputClass}
          />
        </div>

        {/* Reusable Delivery Checklist */}
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Delivery Checklist ({checklist.filter((c) => c.completed).length}/{checklist.length})
            </span>
            <button
              type="button"
              onClick={() => handleResetChecklistToPreset(projectType)}
              className="text-xs yille-link"
            >
              Load {projectType} template
            </button>
          </div>
          <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
            {checklist.map((item, index) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 text-xs py-1 px-2 rounded hover:bg-slate-100 dark:hover:bg-slate-900"
              >
                <label className="flex items-center gap-2.5 cursor-pointer flex-1">
                  <input
                    type="checkbox"
                    checked={item.completed}
                    onChange={(e) => {
                      const next = [...checklist];
                      next[index] = { ...item, completed: e.target.checked };
                      setChecklist(next);
                    }}
                    className="rounded border-zinc-300 accent-[#0066CC] dark:accent-[#0A84FF]"
                  />
                  <span
                    className={
                      item.completed
                        ? 'line-through text-slate-400 dark:text-slate-500'
                        : 'text-slate-700 dark:text-slate-200'
                    }
                  >
                    {item.label}
                  </span>
                </label>
                <button
                  type="button"
                  onClick={() => setChecklist(checklist.filter((_, idx) => idx !== index))}
                  aria-label="Remove checklist item"
                  className="text-slate-400 hover:text-red-600 p-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={newCheckItem}
              onChange={(e) => setNewCheckItem(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddChecklistItem();
                }
              }}
              placeholder="Add checklist item..."
              className={inputClass}
            />
            <button
              type="button"
              onClick={handleAddChecklistItem}
              className="px-3 py-2 text-xs font-medium rounded-lg yille-btn-secondary whitespace-nowrap shrink-0"
            >
              Add Item
            </button>
          </div>
        </div>

        <div>
          <label className={labelClass}>Notes</label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Internal delivery notes..."
            className={inputClass}
          />
        </div>
        <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium rounded-lg yille-btn-secondary"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 text-xs font-medium rounded-lg yille-btn-primary disabled:opacity-50"
          >
            {submitting ? 'Saving...' : 'Save Project'}
          </button>
        </div>
      </form>
    </DialogFrame>
  );
}

// 4. Digital Asset Modal (Websites, E-commerce stores, Web applications, Custom assets)
export function WebsiteModal({
  initialWebsite,
  clients,
  defaultClientId,
  onClose,
  onSubmit,
}: {
  initialWebsite?: Website;
  clients: Client[];
  defaultClientId?: string;
  onClose: () => void;
  onSubmit: (
    data: Pick<
      Website,
      | 'clientId'
      | 'assetType'
      | 'name'
      | 'url'
      | 'platform'
      | 'hostingProvider'
      | 'registrar'
      | 'status'
      | 'ownershipBilling'
      | 'credentialRef'
      | 'notes'
    >
  ) => Promise<void>;
}) {
  const [clientId, setClientId] = useState(
    initialWebsite?.clientId || defaultClientId || clients[0]?.id || ''
  );
  const [assetType, setAssetType] = useState<AssetType>(
    initialWebsite ? resolveAssetType(initialWebsite) : 'website'
  );
  const [name, setName] = useState(initialWebsite?.name || '');
  const [url, setUrl] = useState(initialWebsite?.url ?? '');
  const [platform, setPlatform] = useState(initialWebsite?.platform ?? '');
  const [hostingProvider, setHostingProvider] = useState(
    initialWebsite?.hostingProvider ?? ''
  );
  const [registrar, setRegistrar] = useState(initialWebsite?.registrar ?? '');
  const [status, setStatus] = useState<WebsiteStatus>(initialWebsite?.status || 'live');
  const [ownershipBilling, setOwnershipBilling] = useState<OwnershipBilling>(
    initialWebsite?.ownershipBilling || 'studio_managed'
  );
  const [credentialRef, setCredentialRef] = useState(initialWebsite?.credentialRef || '');
  const [notes, setNotes] = useState(initialWebsite?.notes || '');
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const nameLabel =
    assetType === 'ecommerce_store'
      ? 'Store Name *'
      : assetType === 'web_application'
      ? 'Application Name *'
      : assetType === 'custom'
      ? 'Asset Name *'
      : 'Website Name *';

  const namePlaceholder =
    assetType === 'ecommerce_store'
      ? 'e.g. Kallisto Ceramics Online Shop'
      : assetType === 'web_application'
      ? 'e.g. Kallisto Wholesale B2B Portal'
      : assetType === 'custom'
      ? 'e.g. Custom ERP Sync Service'
      : 'e.g. Kallisto Ceramics Website';

  const urlLabel =
    assetType === 'web_application'
      ? 'Application URL / Endpoint (Optional)'
      : assetType === 'custom'
      ? 'Reference URL / Endpoint (Optional)'
      : 'Production URL (Optional)';

  const urlPlaceholder =
    assetType === 'web_application'
      ? 'https://app.example.gr'
      : assetType === 'custom'
      ? 'https://api.example.gr or internal identifier'
      : 'https://example.gr';

  const platformLabel =
    assetType === 'ecommerce_store'
      ? 'Storefront Platform'
      : assetType === 'web_application'
      ? 'Application Stack'
      : assetType === 'custom'
      ? 'Technology / Environment (Optional)'
      : 'CMS / Web Platform';

  const platformPlaceholder =
    assetType === 'ecommerce_store'
      ? 'Shopify, WooCommerce, Custom Hydrogen'
      : assetType === 'web_application'
      ? 'React, Next.js, Node.js, TypeScript'
      : assetType === 'custom'
      ? 'Workers, Docker, Custom API...'
      : 'WordPress, Astro, Next.js, Webflow';

  const hostingLabel =
    assetType === 'custom' ? 'Infrastructure Provider (Optional)' : 'Hosting Provider';

  const registrarLabel =
    assetType === 'web_application' || assetType === 'custom'
      ? 'Domain Registrar (If applicable)'
      : 'Domain Registrar (Optional)';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientId) {
      setErr('Please select a client.');
      return;
    }
    if (!name.trim()) {
      setErr('Asset name is required.');
      return;
    }
    setSubmitting(true);
    setErr(null);
    try {
      await onSubmit({
        clientId,
        assetType,
        name,
        url: url.trim(),
        platform: platform.trim(),
        hostingProvider: hostingProvider.trim(),
        registrar: registrar.trim(),
        status,
        ownershipBilling,
        credentialRef,
        notes,
      });
      onClose();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Failed to save digital asset.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DialogFrame
      title={initialWebsite ? 'Edit Digital Asset' : 'New Digital Asset'}
      subtitle="Websites, stores, and applications managed over time — distinct from construction projects."
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {err && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
            {err}
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className={labelClass}>Client *</label>
            <select
              required
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              className={inputClass}
            >
              <option value="">Select client...</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass}>Asset Type *</label>
            <select
              value={assetType}
              onChange={(e) => setAssetType(e.target.value as AssetType)}
              className={inputClass}
            >
              <option value="website">Website</option>
              <option value="ecommerce_store">E-commerce store</option>
              <option value="web_application">Web application</option>
              <option value="custom">Custom</option>
            </select>
          </div>
          <div>
            <label className={labelClass}>Operational Status</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as WebsiteStatus)}
              className={inputClass}
            >
              <option value="launching">Launching</option>
              <option value="live">Live</option>
              <option value="maintenance">Maintenance</option>
              <option value="retired">Retired</option>
            </select>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>{nameLabel}</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={namePlaceholder}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>{urlLabel}</label>
            <input
              type="text"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder={urlPlaceholder}
              className={inputClass}
            />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className={labelClass}>{platformLabel}</label>
            <input
              type="text"
              value={platform}
              onChange={(e) => setPlatform(e.target.value)}
              placeholder={platformPlaceholder}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>{hostingLabel}</label>
            <input
              type="text"
              value={hostingProvider}
              onChange={(e) => setHostingProvider(e.target.value)}
              placeholder="Hetzner, Vercel, Cloudflare"
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>{registrarLabel}</label>
            <input
              type="text"
              value={registrar}
              onChange={(e) => setRegistrar(e.target.value)}
              placeholder={
                assetType === 'web_application' || assetType === 'custom'
                  ? 'Optional (if custom domain)'
                  : 'Papaki, Cloudflare, Namecheap'
              }
              className={inputClass}
            />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>Ownership &amp; Billing Responsibility</label>
            <select
              value={ownershipBilling}
              onChange={(e) => setOwnershipBilling(e.target.value as OwnershipBilling)}
              className={inputClass}
            >
              <option value="studio_managed">Studio managed &amp; rebilled to client</option>
              <option value="client_direct">Client pays provider directly</option>
              <option value="shared">Shared (Studio hosting / Client domain)</option>
            </select>
          </div>
          <div>
            <label className={labelClass}>Password Manager Vault Reference</label>
            <div className="relative">
              <input
                type="text"
                value={credentialRef}
                onChange={(e) => setCredentialRef(e.target.value)}
                placeholder="1Password://Studio-Vault/Item-Name"
                className={inputClass}
              />
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-1">
              <KeyRound className="w-3 h-3 shrink-0" />
              Reference external vault item only. Never store plaintext passwords.
            </p>
          </div>
        </div>
        <div>
          <label className={labelClass}>Technical &amp; Management Notes</label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="DNS notes, deployment setup, backup schedule..."
            className={inputClass}
          />
        </div>
        <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium rounded-lg yille-btn-secondary"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 text-xs font-medium rounded-lg yille-btn-primary disabled:opacity-50"
          >
            {submitting ? 'Saving...' : 'Save Asset'}
          </button>
        </div>
      </form>
    </DialogFrame>
  );
}

// 5. Service Modal (Supports both One-time and Recurring Client Services + Catalog Prefill)
export function ServiceModal({
  initialService,
  clients,
  websites,
  projects = [],
  serviceCatalogItems = [],
  quotes = [],
  packageTemplates = [],
  existingCharges = [],
  existingRenewals = [],
  workspaceId,
  defaultCurrency,
  workspaceTimezone = 'Europe/Athens',
  workspaceDateFormat = 'DD/MM/YYYY',
  defaultClientId,
  defaultWebsiteId,
  defaultProjectId,
  defaultBillingType,
  initialPrefill,
  catalogItemPrefill,
  onOpenNewClient,
  onClose,
  onSubmit,
}: {
  initialService?: Service;
  clients: Client[];
  websites: Website[];
  projects?: Project[];
  serviceCatalogItems?: ServiceCatalogItem[];
  quotes?: Quote[];
  packageTemplates?: PackageTemplate[];
  existingCharges?: Charge[];
  existingRenewals?: RenewalRecord[];
  workspaceId?: string;
  defaultCurrency: CurrencyCode;
  workspaceTimezone?: string;
  workspaceDateFormat?: DateFormatPreference;
  defaultClientId?: string;
  defaultWebsiteId?: string;
  defaultProjectId?: string;
  defaultBillingType?: ServiceBillingType;
  initialPrefill?: ExplicitServicePrefillSource;
  catalogItemPrefill?: ServiceCatalogItem;
  onOpenNewClient?: () => void;
  onClose: () => void;
  onSubmit: (
    data: Pick<
      Service,
      | 'clientId'
      | 'websiteId'
      | 'projectId'
      | 'name'
      | 'description'
      | 'category'
      | 'billingType'
      | 'sellingPriceMinor'
      | 'directCostMinor'
      | 'currency'
      | 'billingInterval'
      | 'startDate'
      | 'performedDate'
      | 'coverageStartDate'
      | 'coverageEndDate'
      | 'nextRenewalDate'
      | 'paymentDueDate'
      | 'provider'
      | 'providerRenewalDate'
      | 'providerAutoRenew'
      | 'status'
      | 'sourceCatalogItemId'
      | 'sourceQuoteId'
      | 'sourceQuoteLineItemId'
      | 'linkedChargeId'
      | 'notes'
    >,
    options?: { idempotencyServiceId?: string }
  ) => Promise<void>;
}) {
  const authorizedClients = useMemo(
    () => (workspaceId ? clients.filter((c) => c.workspaceId === workspaceId) : clients),
    [clients, workspaceId]
  );

  const authorizedWebsites = useMemo(
    () => (workspaceId ? websites.filter((w) => w.workspaceId === workspaceId) : websites),
    [websites, workspaceId]
  );

  const authorizedProjects = useMemo(
    () => (workspaceId ? projects.filter((p) => p.workspaceId === workspaceId) : projects),
    [projects, workspaceId]
  );

  const activeCatalogItems = useMemo(
    () =>
      serviceCatalogItems.filter(
        (item) => (!workspaceId || item.workspaceId === workspaceId) && item.status === 'active'
      ),
    [serviceCatalogItems, workspaceId]
  );

  const [formState, setFormState] = useState(() =>
    buildInitialServiceFormState({
      workspaceId,
      defaultCurrency,
      workspaceTimezone,
      clients: authorizedClients,
      websites: authorizedWebsites,
      projects: authorizedProjects,
      initialService,
      defaultClientId,
      defaultWebsiteId,
      defaultProjectId,
      defaultBillingType,
      explicitPrefill: initialPrefill,
      catalogItemPrefill,
    })
  );

  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const idempotencyServiceIdRef = useRef<string>(generateSafeId('srv'));
  const [err, setErr] = useState<string | null>(null);

  // Reset form state cleanly whenever the target service or context changes
  useEffect(() => {
    submittingRef.current = false;
    idempotencyServiceIdRef.current = generateSafeId('srv');
    setSubmitting(false);
    setErr(null);
    setFormState(
      buildInitialServiceFormState({
        workspaceId,
        defaultCurrency,
        workspaceTimezone,
        clients: authorizedClients,
        websites: authorizedWebsites,
        projects: authorizedProjects,
        initialService,
        defaultClientId,
        defaultWebsiteId,
        defaultProjectId,
        defaultBillingType,
        explicitPrefill: initialPrefill,
        catalogItemPrefill,
      })
    );
  }, [
    initialService?.id,
    initialService?.status,
    defaultClientId,
    defaultWebsiteId,
    defaultProjectId,
    defaultBillingType,
    catalogItemPrefill?.id,
    defaultCurrency,
    workspaceId,
    workspaceTimezone,
  ]);

  const clientWebsites = useMemo(
    () =>
      formState.clientId
        ? authorizedWebsites.filter((w) => w.clientId === formState.clientId)
        : [],
    [authorizedWebsites, formState.clientId]
  );

  const clientProjects = useMemo(
    () =>
      formState.clientId
        ? authorizedProjects.filter((p) => p.clientId === formState.clientId)
        : [],
    [authorizedProjects, formState.clientId]
  );

  const billingTypeLockedByHistory = useMemo(
    () =>
      Boolean(
        initialService &&
          hasServiceBillingHistory(initialService, existingCharges, existingRenewals)
      ),
    [initialService, existingCharges, existingRenewals]
  );

  // Available explicit prefill sources (items from Accepted/Sent Quotes or active Package Templates)
  const availablePrefillSources = useMemo(() => {
    if (initialService) return [];
    const list: Array<{ key: string; label: string; source: ExplicitServicePrefillSource }> = [];

    const relevantQuotes = quotes.filter(
      (q) =>
        (!workspaceId || q.workspaceId === workspaceId) &&
        q.isCurrentRevision &&
        (q.status === 'accepted' || q.status === 'sent') &&
        (!formState.clientId || q.clientId === formState.clientId)
    );

    for (const q of relevantQuotes) {
      for (const li of q.lineItems) {
        list.push({
          key: `quote:${q.id}:${li.id}`,
          label: `Quote ${q.quoteNumber} — ${li.description} (${
            li.itemType === 'recurring'
              ? `${formatMoneyMinor(li.lineTotalMinor, q.currency)}/${li.billingInterval || 'annual'}`
              : `${formatMoneyMinor(li.lineTotalMinor, q.currency)} one-time`
          })`,
          source: {
            sourceType: 'quote',
            sourceId: q.id,
            sourceLabel: `${q.quoteNumber} (${q.title})`,
            currency: q.currency,
            clientId: q.clientId,
            lineItem: li,
            recurringStartConditions: q.recurringStartConditions,
          },
        });
      }
    }

    const activeTemplates = packageTemplates.filter(
      (t) => (!workspaceId || t.workspaceId === workspaceId) && t.status === 'active'
    );

    for (const t of activeTemplates) {
      for (const li of t.defaultLineItems) {
        list.push({
          key: `template:${t.id}:${li.id}`,
          label: `Template "${t.name}" — ${li.description} (${
            li.itemType === 'recurring'
              ? `${formatMoneyMinor(li.lineTotalMinor, t.currency)}/${li.billingInterval || 'annual'}`
              : `${formatMoneyMinor(li.lineTotalMinor, t.currency)} one-time`
          })`,
          source: {
            sourceType: 'package_template',
            sourceId: t.id,
            sourceLabel: t.name,
            currency: t.currency,
            lineItem: li,
            recurringStartConditions: t.defaultRecurringStartConditions,
          },
        });
      }
    }

    return list;
  }, [initialService, quotes, packageTemplates, workspaceId, formState.clientId]);

  const handleBillingTypeSwitch = (nextType: ServiceBillingType) => {
    if (billingTypeLockedByHistory) return;
    setFormState((prev) => {
      if (prev.billingType === nextType) return prev;
      let nextStatus = prev.status;
      if (nextType === 'one_time') {
        if (!['proposed', 'in_progress', 'completed', 'cancelled'].includes(nextStatus)) {
          nextStatus = nextStatus === 'active' ? 'in_progress' : 'proposed';
        }
      } else {
        if (!['proposed', 'pending_activation', 'active', 'paused', 'cancelled'].includes(nextStatus)) {
          nextStatus = 'proposed';
        }
      }
      return {
        ...prev,
        billingType: nextType,
        status: nextStatus,
      };
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;

    const validation = validateAndBuildServicePayload({
      state: formState,
      authorizedClients,
      authorizedWebsites,
      authorizedProjects,
      existingService: initialService,
      existingCharges,
      existingRenewals,
    });

    if (!validation.valid) {
      setErr(validation.error);
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    setErr(null);
    try {
      await onSubmit(validation.payload, {
        idempotencyServiceId: initialService ? undefined : idempotencyServiceIdRef.current,
      });
      onClose();
    } catch (error) {
      submittingRef.current = false;
      setErr(error instanceof Error ? error.message : 'Failed to save service.');
    } finally {
      setSubmitting(false);
    }
  };

  const isCreating = !initialService;
  const isOneTime = formState.billingType === 'one_time';

  return (
    <DialogFrame
      title={initialService ? 'Edit Service' : 'New Service'}
      subtitle={
        isCreating
          ? isOneTime
            ? 'Create a one-time service agreed with a client. Charges are created explicitly when ready to bill.'
            : NEW_SERVICE_MODAL_SUBTITLE
          : EDIT_SERVICE_MODAL_SUBTITLE
      }
      onClose={onClose}
      maxWidthClass="max-w-2xl"
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {err && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
            {err}
          </div>
        )}

        {isCreating && authorizedClients.length === 0 && (
          <div className="p-4 rounded-xl border border-amber-200 dark:border-amber-900/70 bg-amber-50/90 dark:bg-amber-950/40 text-xs text-amber-900 dark:text-amber-200 space-y-2.5">
            <div className="font-semibold">A client record is required first</div>
            <p className="text-amber-800 dark:text-amber-300 leading-relaxed">
              Every client service belongs to a specific client organization. Create a client
              record first, then add its one-time or recurring services.
            </p>
            {onOpenNewClient && (
              <div>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenNewClient();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg yille-btn-primary"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create a Client First</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* 1. Billing Type Selector & Catalog Item Selector at the top of the form */}
        <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                Billing Type *
              </label>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isOneTime
                  ? 'One-time client service (audit, migration, setup, fix). Excluded from recurring ARR/MRR and renewal queues.'
                  : 'Recurring client service (hosting, care plan, domain, license) with coverage periods and renewals.'}
              </p>
            </div>
            <div
              className="inline-flex items-center p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/80 shrink-0"
              role="group"
              aria-label="Service billing type"
            >
              <button
                type="button"
                disabled={billingTypeLockedByHistory}
                onClick={() => handleBillingTypeSwitch('recurring')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all ${
                  !isOneTime
                    ? 'bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] shadow-xs font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                } disabled:opacity-50`}
              >
                Recurring
              </button>
              <button
                type="button"
                disabled={billingTypeLockedByHistory}
                onClick={() => handleBillingTypeSwitch('one_time')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all ${
                  isOneTime
                    ? 'bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] shadow-xs font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                } disabled:opacity-50`}
              >
                One-time
              </button>
            </div>
          </div>

          {billingTypeLockedByHistory && (
            <div className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50/80 dark:bg-amber-950/40 px-2.5 py-1.5 rounded-lg border border-amber-200/70 dark:border-amber-900/60">
              Billing type is locked because this service already has linked charges or renewal history. Create a new service if the billing model has changed.
            </div>
          )}

          {isCreating && (activeCatalogItems.length > 0 || availablePrefillSources.length > 0) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200/80 dark:border-slate-800/80">
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    Copy from Service Catalog (Optional)
                  </label>
                  {formState.sourceCatalogItemId && (
                    <span className="text-[10px] font-medium text-[#0066CC] dark:text-[#0A84FF]">
                      Catalog snapshot copied
                    </span>
                  )}
                </div>
                <select
                  aria-label="Select catalog item"
                  value={formState.sourceCatalogItemId || ''}
                  onChange={(e) => {
                    const catalogId = e.target.value;
                    if (!catalogId) {
                      setFormState((prev) => ({
                        ...prev,
                        sourceCatalogItemId: '',
                        prefillAttribution:
                          prev.prefillAttribution?.sourceType === 'catalog_item'
                            ? null
                            : prev.prefillAttribution,
                      }));
                      return;
                    }
                    const found = activeCatalogItems.find((c) => c.id === catalogId);
                    if (found) {
                      setFormState((prev) => applyCatalogItemToServiceFormState(prev, found));
                    }
                  }}
                  className={inputClass}
                >
                  <option value="">Custom service (enter details manually)</option>
                  {activeCatalogItems.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name} ({item.billingType === 'one_time' ? 'One-time' : item.billingInterval}{' '}
                      · {formatMoneyMinor(item.defaultPriceMinor, item.currency)})
                    </option>
                  ))}
                </select>
              </div>

              {availablePrefillSources.length > 0 && (
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                      Or Prefill from Quote / Template
                    </label>
                    {formState.prefillAttribution &&
                      formState.prefillAttribution.sourceType !== 'catalog_item' && (
                        <span className="text-[10px] font-medium text-[#0066CC] dark:text-[#0A84FF]">
                          {formState.prefillAttribution.sourceLabel}
                        </span>
                      )}
                  </div>
                  <select
                    aria-label="Prefill from quote or package template"
                    value={
                      formState.prefillAttribution &&
                      formState.prefillAttribution.sourceType !== 'catalog_item'
                        ? `${
                            formState.prefillAttribution.sourceType === 'quote'
                              ? 'quote'
                              : 'template'
                          }:${formState.prefillAttribution.sourceId}:${
                            formState.prefillAttribution.lineItemId
                          }`
                        : ''
                    }
                    onChange={(e) => {
                      const selectedKey = e.target.value;
                      if (!selectedKey) {
                        setFormState((prev) => ({
                          ...buildInitialServiceFormState({
                            workspaceId,
                            defaultCurrency,
                            workspaceTimezone,
                            clients: authorizedClients,
                            websites: authorizedWebsites,
                            projects: authorizedProjects,
                            defaultClientId: prev.clientId || defaultClientId,
                            defaultWebsiteId: prev.websiteId || defaultWebsiteId,
                            defaultProjectId: prev.projectId || defaultProjectId,
                            defaultBillingType: prev.billingType,
                          }),
                        }));
                        return;
                      }
                      const found = availablePrefillSources.find((item) => item.key === selectedKey);
                      if (found) {
                        setFormState((prev) =>
                          applyExplicitServicePrefill(prev, found.source, authorizedClients)
                        );
                      }
                    }}
                    className={inputClass}
                  >
                    <option value="">None</option>
                    {availablePrefillSources.map((item) => (
                      <option key={item.key} value={item.key}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className={labelClass}>Client *</label>
            <select
              required
              disabled={authorizedClients.length === 0}
              value={formState.clientId}
              onChange={(e) =>
                setFormState((prev) =>
                  handleServiceFormClientChange(
                    prev,
                    e.target.value,
                    authorizedWebsites,
                    authorizedProjects
                  )
                )
              }
              className={inputClass}
            >
              <option value="">Select client...</option>
              {authorizedClients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass}>Linked Asset (Optional)</label>
            <select
              disabled={!formState.clientId}
              value={formState.websiteId}
              onChange={(e) =>
                setFormState((prev) => ({ ...prev, websiteId: e.target.value }))
              }
              className={inputClass}
            >
              <option value="">
                {formState.clientId
                  ? 'Client-level service (no specific asset)'
                  : 'Select a client first'}
              </option>
              {clientWebsites.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                  {w.url ? ` (${w.url})` : ''}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass}>Linked Project (Optional)</label>
            <select
              disabled={!formState.clientId}
              value={formState.projectId}
              onChange={(e) =>
                setFormState((prev) => ({ ...prev, projectId: e.target.value }))
              }
              className={inputClass}
            >
              <option value="">
                {formState.clientId ? 'No linked project' : 'Select a client first'}
              </option>
              {clientProjects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="sm:col-span-2">
            <label className={labelClass}>Service Name *</label>
            <input
              type="text"
              required
              value={formState.name}
              onChange={(e) => setFormState((prev) => ({ ...prev, name: e.target.value }))}
              placeholder={
                isOneTime
                  ? 'e.g. Technical SEO Audit, Server Migration, Landing Page Fix'
                  : 'e.g. Annual Managed Hosting & Support'
              }
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Category</label>
            <select
              value={formState.category}
              onChange={(e) =>
                setFormState((prev) => ({
                  ...prev,
                  category: e.target.value as ServiceCategory,
                }))
              }
              className={inputClass}
            >
              <option value="hosting">Hosting</option>
              <option value="support">Support / Maintenance</option>
              <option value="care">Care Plan</option>
              <option value="domain">Domain</option>
              <option value="license">Plugin / Software License</option>
              <option value="custom">Custom / Studio Work</option>
            </select>
          </div>
        </div>

        <div>
          <label className={labelClass}>Agreed Service Description / Scope (Optional)</label>
          <input
            type="text"
            value={formState.description}
            onChange={(e) => setFormState((prev) => ({ ...prev, description: e.target.value }))}
            placeholder="Snapshot of agreed scope or deliverables for this client..."
            className={inputClass}
          />
        </div>

        <div
          className={`grid grid-cols-1 ${
            isOneTime ? 'sm:grid-cols-3' : 'sm:grid-cols-4'
          } gap-4`}
        >
          <div>
            <label className={labelClass}>{isOneTime ? 'Agreed Price *' : 'Selling Price *'}</label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              required
              placeholder="0.00"
              value={formState.sellingPriceInput}
              onChange={(e) =>
                setFormState((prev) => ({ ...prev, sellingPriceInput: e.target.value }))
              }
              className={`${inputClass} tabular-nums`}
            />
          </div>
          <div>
            <label className={labelClass}>Direct Cost (Optional)</label>
            <input
              type="number"
              step="0.01"
              min="0"
              placeholder="Optional"
              value={formState.directCostInput}
              onChange={(e) =>
                setFormState((prev) => ({ ...prev, directCostInput: e.target.value }))
              }
              className={`${inputClass} tabular-nums`}
            />
          </div>
          <div>
            <label className={labelClass}>Currency</label>
            <select
              value={formState.currency}
              onChange={(e) =>
                setFormState((prev) => ({
                  ...prev,
                  currency: e.target.value as CurrencyCode,
                }))
              }
              className={inputClass}
            >
              <option value="EUR">EUR (€)</option>
              <option value="USD">USD ($)</option>
              <option value="GBP">GBP (£)</option>
            </select>
          </div>
          {!isOneTime && (
            <div>
              <label className={labelClass}>Billing Interval</label>
              <select
                value={formState.billingInterval}
                onChange={(e) => {
                  const nextInt = e.target.value as BillingInterval;
                  setFormState((prev) =>
                    recalculateServiceFormDates(prev, {
                      field: 'billingInterval',
                      value: nextInt,
                    })
                  );
                }}
                className={inputClass}
              >
                <option value="monthly">Monthly</option>
                <option value="annual">Annual (Every year)</option>
                <option value="biennial">Every 2 years</option>
              </select>
            </div>
          )}
        </div>

        {isOneTime ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50">
            <div>
              <label className={labelClass}>Scheduled or Performed Date (Optional)</label>
              <input
                type="date"
                value={formState.performedDate}
                onChange={(e) =>
                  setFormState((prev) => ({
                    ...prev,
                    performedDate: e.target.value,
                    startDate: e.target.value || prev.startDate,
                  }))
                }
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Operational Status</label>
              <select
                value={formState.status}
                onChange={(e) =>
                  setFormState((prev) => ({
                    ...prev,
                    status: e.target.value as ServiceStatus,
                  }))
                }
                className={inputClass}
              >
                <option value="proposed">Proposed</option>
                <option value="in_progress">In progress</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>
            <div className="sm:col-span-2 text-[11px] text-slate-500 dark:text-slate-400">
              Creating or completing a one-time service never silently creates a financial charge.
              Use the explicit &ldquo;Create charge&rdquo; action when you are ready to bill the client.
            </div>
          </div>
        ) : (
          <>
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                <span>
                  Coverage &amp; client billing dates (Workspace timezone: {workspaceTimezone})
                </span>
                <span>
                  Display format: {workspaceDateFormat} (
                  {formatWorkspaceDate(formState.coverageStartDate, workspaceDateFormat)} →{' '}
                  {formatWorkspaceDate(formState.nextRenewalDate, workspaceDateFormat)})
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                <div>
                  <label className={labelClass}>Service Start Date</label>
                  <input
                    type="date"
                    value={formState.startDate}
                    onChange={(e) =>
                      setFormState((prev) =>
                        recalculateServiceFormDates(prev, {
                          field: 'startDate',
                          value: e.target.value,
                        })
                      )
                    }
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Coverage Start</label>
                  <input
                    type="date"
                    value={formState.coverageStartDate}
                    onChange={(e) =>
                      setFormState((prev) =>
                        recalculateServiceFormDates(prev, {
                          field: 'coverageStartDate',
                          value: e.target.value,
                        })
                      )
                    }
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Next Renewal Date</label>
                  <input
                    type="date"
                    value={formState.nextRenewalDate}
                    onChange={(e) =>
                      setFormState((prev) =>
                        recalculateServiceFormDates(prev, {
                          field: 'nextRenewalDate',
                          value: e.target.value,
                        })
                      )
                    }
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Client Payment Due Date</label>
                  <input
                    type="date"
                    value={formState.paymentDueDate}
                    onChange={(e) =>
                      setFormState((prev) =>
                        recalculateServiceFormDates(prev, {
                          field: 'paymentDueDate',
                          value: e.target.value,
                        })
                      )
                    }
                    className={inputClass}
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50">
              <div>
                <label className={labelClass}>Upstream Provider (Optional)</label>
                <input
                  type="text"
                  value={formState.provider}
                  onChange={(e) =>
                    setFormState((prev) => ({ ...prev, provider: e.target.value }))
                  }
                  placeholder="Optional (e.g. Hetzner, Papaki, Cloudflare)"
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Provider Renewal Date (Optional)</label>
                <input
                  type="date"
                  value={formState.providerRenewalDate}
                  onChange={(e) =>
                    setFormState((prev) =>
                      recalculateServiceFormDates(prev, {
                        field: 'providerRenewalDate',
                        value: e.target.value,
                      })
                    )
                  }
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Service Status</label>
                <select
                  value={formState.status}
                  onChange={(e) =>
                    setFormState((prev) => ({
                      ...prev,
                      status: e.target.value as ServiceStatus,
                    }))
                  }
                  className={inputClass}
                >
                  <option value="proposed">Proposed (Inactive — awaiting activation)</option>
                  <option value="pending_activation">Pending activation (Inactive)</option>
                  <option value="active">Active</option>
                  <option value="paused">Paused</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>
              <div className="sm:col-span-3 flex flex-col gap-1.5 pt-1">
                <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formState.providerAutoRenew}
                    onChange={(e) =>
                      setFormState((prev) => ({
                        ...prev,
                        providerAutoRenew: e.target.checked,
                      }))
                    }
                    className="rounded border-zinc-300 accent-[#0066CC] dark:accent-[#0A84FF]"
                  />
                  <span>
                    Provider auto-renew enabled (independent of client payment due dates)
                  </span>
                </label>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {formState.status === 'active'
                    ? 'Active: this service will immediately count toward active recurring revenue and appear in renewal queues.'
                    : 'Inactive until activated: saving as Proposed or Pending activation records the service without counting it as active recurring revenue until you explicitly activate it.'}
                </p>
              </div>
            </div>
          </>
        )}

        <div>
          <label className={labelClass}>Internal Notes</label>
          <textarea
            rows={2}
            value={formState.notes}
            onChange={(e) => setFormState((prev) => ({ ...prev, notes: e.target.value }))}
            placeholder="Internal notes, SLA details, or implementation instructions..."
            className={inputClass}
          />
        </div>

        <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium rounded-lg yille-btn-secondary"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting || (isCreating && authorizedClients.length === 0)}
            className="px-4 py-2 text-xs font-medium rounded-lg yille-btn-primary disabled:opacity-50"
          >
            {submitting ? 'Saving...' : 'Save Service'}
          </button>
        </div>
      </form>
    </DialogFrame>
  );
}

// 6. Idempotent Service Renewal Modal
export function RenewServiceModal({
  service,
  clientName,
  existingRenewals,
  onClose,
  onConfirm,
}: {
  service: Service;
  clientName: string;
  existingRenewals: RenewalRecord[];
  onClose: () => void;
  onConfirm: (params: { paymentTermsDays: number; notes: string }) => Promise<void>;
}) {
  const [paymentTermsDays, setPaymentTermsDays] = useState(14);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const preview = prepareServiceRenewalExecution({
    service,
    existingRenewals,
    actorUid: 'preview_user',
    nowISO: new Date().toISOString(),
    issueDateISO: getTodayISO(),
    paymentTermsDays,
    notes,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErr(null);
    try {
      await onConfirm({ paymentTermsDays, notes });
      onClose();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Renewal failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DialogFrame
      title="Record Service Renewal & Client Charge"
      subtitle={`${service.name} · ${clientName}`}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {err && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
            {err}
          </div>
        )}
        {preview.alreadyExists && (
          <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-900 text-xs text-amber-800 dark:text-amber-300">
            This coverage period ({preview.renewalRecord.coverageStart} →{' '}
            {preview.renewalRecord.coverageEnd}) has already been recorded. Duplicate renewals are
            blocked automatically.
          </div>
        )}

        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-2.5 text-xs">
          <div className="flex justify-between">
            <span className="text-slate-500 dark:text-slate-400">New Coverage Period</span>
            <span className="font-mono font-medium text-slate-900 dark:text-slate-100 tabular-nums">
              {preview.renewalRecord.coverageStart} → {preview.renewalRecord.coverageEnd}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500 dark:text-slate-400">
              Agreed Selling Price (Snapshot)
            </span>
            <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              {formatMoneyMinor(service.sellingPriceMinor, service.currency)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500 dark:text-slate-400">
              Estimated Direct Provider Cost (Snapshot)
            </span>
            <span className="font-mono text-slate-700 dark:text-slate-300 tabular-nums">
              {service.directCostMinor !== null && service.directCostMinor !== undefined
                ? formatMoneyMinor(service.directCostMinor, service.currency)
                : 'Not set'}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500 dark:text-slate-400">Generated Client Charge Due</span>
            <span className="font-mono text-slate-900 dark:text-slate-100 tabular-nums">
              {preview.chargeRecord.dueDate}
            </span>
          </div>
        </div>

        <div>
          <label className={labelClass}>Payment Due Offset (Days from Coverage Start)</label>
          <input
            type="number"
            min="0"
            max="90"
            value={paymentTermsDays}
            onChange={(e) => setPaymentTermsDays(parseInt(e.target.value, 10) || 0)}
            className={`${inputClass} tabular-nums`}
          />
        </div>
        <div>
          <label className={labelClass}>Renewal Snapshot Notes</label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional notes stored on this historical renewal record..."
            className={inputClass}
          />
        </div>

        <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium rounded-lg yille-btn-secondary"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting || preview.alreadyExists}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg yille-btn-primary disabled:opacity-50"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{submitting ? 'Recording...' : 'Confirm Renewal & Create Charge'}</span>
          </button>
        </div>
      </form>
    </DialogFrame>
  );
}

// 7. Manual Charge Modal
export function ManualChargeModal({
  clients,
  defaultCurrency,
  defaultClientId,
  prefillDescription,
  onClose,
  onSubmit,
}: {
  clients: Client[];
  defaultCurrency: CurrencyCode;
  defaultClientId?: string;
  prefillDescription?: string;
  onClose: () => void;
  onSubmit: (data: {
    clientId: string;
    sourceType: Charge['sourceType'];
    description: string;
    issueDate: string;
    dueDate: string;
    currency: CurrencyCode;
    amountMinor: number;
    externalInvoiceRef: string;
  }) => Promise<void>;
}) {
  const today = getTodayISO();
  const [clientId, setClientId] = useState(defaultClientId || clients[0]?.id || '');
  const [sourceType, setSourceType] = useState<Charge['sourceType']>('additional_work');
  const [description, setDescription] = useState(prefillDescription || '');
  const [issueDate, setIssueDate] = useState(today);
  const [dueDate, setDueDate] = useState(addCalendarDays(today, 14));
  const [currency, setCurrency] = useState<CurrencyCode>(defaultCurrency);
  const [amountInput, setAmountInput] = useState('150.00');
  const [externalInvoiceRef, setExternalInvoiceRef] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountMinor = parseAmountToMinor(amountInput);
    if (!clientId) {
      setErr('Please select a client.');
      return;
    }
    if (!description.trim()) {
      setErr('Charge description is required.');
      return;
    }
    if (amountMinor <= 0) {
      setErr('Charge amount must be greater than zero.');
      return;
    }
    setSubmitting(true);
    setErr(null);
    try {
      await onSubmit({
        clientId,
        sourceType,
        description,
        issueDate,
        dueDate,
        currency,
        amountMinor,
        externalInvoiceRef,
      });
      onClose();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Failed to create charge.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DialogFrame
      title="New Client Charge"
      subtitle="Track money owed for one-time projects, recurring renewals, or additional billable work."
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {err && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
            {err}
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>Client *</label>
            <select
              required
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              className={inputClass}
            >
              <option value="">Select client...</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass}>Charge Source</label>
            <select
              value={sourceType}
              onChange={(e) => setSourceType(e.target.value as Charge['sourceType'])}
              className={inputClass}
            >
              <option value="additional_work">Additional billable work</option>
              <option value="project">One-time project fee</option>
              <option value="service_renewal">Recurring service charge</option>
            </select>
          </div>
        </div>
        <div>
          <label className={labelClass}>Description *</label>
          <input
            type="text"
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="e.g. Custom ERP webhook integration (4h billable)"
            className={inputClass}
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className={labelClass}>Amount *</label>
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
            <label className={labelClass}>External Invoice Ref</label>
            <input
              type="text"
              value={externalInvoiceRef}
              onChange={(e) => setExternalInvoiceRef(e.target.value)}
              placeholder="e.g. RB-2026-052"
              className={inputClass}
            />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>Issue Date</label>
            <input
              type="date"
              value={issueDate}
              onChange={(e) => setIssueDate(e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Due Date</label>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className={inputClass}
            />
          </div>
        </div>
        <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium rounded-lg yille-btn-secondary"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 text-xs font-medium rounded-lg yille-btn-primary disabled:opacity-50"
          >
            {submitting ? 'Creating...' : 'Create Charge'}
          </button>
        </div>
      </form>
    </DialogFrame>
  );
}

// 8. Record Payment / Correction Modal
export function RecordPaymentModal({
  charge,
  clientName,
  onClose,
  onSubmit,
}: {
  charge: Charge;
  clientName: string;
  onClose: () => void;
  onSubmit: (data: {
    amountMinor: number;
    paymentDate: string;
    method: PaymentMethod;
    reference: string;
    notes: string;
    isCorrection: boolean;
  }) => Promise<void>;
}) {
  const [amountInput, setAmountInput] = useState((charge.remainingMinor / 100).toFixed(2));
  const [paymentDate, setPaymentDate] = useState(getTodayISO());
  const [method, setMethod] = useState<PaymentMethod>('bank_transfer');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [isCorrection, setIsCorrection] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountMinor = parseAmountToMinor(amountInput);
    setSubmitting(true);
    setErr(null);
    try {
      await onSubmit({
        amountMinor,
        paymentDate,
        method,
        reference,
        notes,
        isCorrection,
      });
      onClose();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Failed to record payment.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DialogFrame
      title="Record Payment Allocation"
      subtitle={`${charge.description} · ${clientName}`}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {err && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
            {err}
          </div>
        )}
        <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 grid grid-cols-3 gap-3 text-xs">
          <div>
            <span className="text-slate-500 dark:text-slate-400 block">Charge Total</span>
            <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              {formatMoneyMinor(charge.amountMinor, charge.currency)}
            </span>
          </div>
          <div>
            <span className="text-slate-500 dark:text-slate-400 block">Allocated So Far</span>
            <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
              {formatMoneyMinor(charge.paidMinor, charge.currency)}
            </span>
          </div>
          <div>
            <span className="text-slate-500 dark:text-slate-400 block">Remaining Balance</span>
            <span className="font-mono font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
              {formatMoneyMinor(charge.remainingMinor, charge.currency)}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>
              Payment Amount ({charge.currency}) *
            </label>
            <input
              type="number"
              step="0.01"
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
            <label className={labelClass}>Method</label>
            <select
              value={method}
              onChange={(e) => setMethod(e.target.value as PaymentMethod)}
              className={inputClass}
            >
              <option value="bank_transfer">Bank transfer (SEPA / Wire)</option>
              <option value="card">Card</option>
              <option value="cash">Cash</option>
              <option value="other">Other</option>
            </select>
          </div>
          <div>
            <label className={labelClass}>Bank / Transaction Reference</label>
            <input
              type="text"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="e.g. SEPA-982341"
              className={inputClass}
            />
          </div>
        </div>

        <div>
          <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={isCorrection}
              onChange={(e) => setIsCorrection(e.target.checked)}
              className="rounded border-zinc-300 accent-[#0066CC] dark:accent-[#0A84FF]"
            />
            <span>
              Explicit correction entry (allows negative adjustment while preserving payment audit
              history)
            </span>
          </label>
        </div>

        <div>
          <label className={labelClass}>Notes</label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Partial deposit, final settlement, or correction reason..."
            className={inputClass}
          />
        </div>

        <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium rounded-lg yille-btn-secondary"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 text-xs font-medium rounded-lg yille-btn-primary disabled:opacity-50"
          >
            {submitting ? 'Recording...' : 'Record Payment'}
          </button>
        </div>
      </form>
    </DialogFrame>
  );
}

// 9. Task Modal
export function TaskModal({
  initialTask,
  clients,
  projects,
  websites,
  services,
  defaultAssignee,
  defaultClientId,
  onClose,
  onSubmit,
}: {
  initialTask?: Task;
  clients: Client[];
  projects: Project[];
  websites: Website[];
  services: Service[];
  defaultAssignee: string;
  defaultClientId?: string;
  onClose: () => void;
  onSubmit: (
    data: Pick<
      Task,
      | 'clientId'
      | 'projectId'
      | 'websiteId'
      | 'serviceId'
      | 'title'
      | 'description'
      | 'dueDate'
      | 'priority'
      | 'assigneeName'
      | 'status'
      | 'billingClassification'
      | 'timeSpentMinutes'
    >
  ) => Promise<void>;
}) {
  const [title, setTitle] = useState(initialTask?.title || '');
  const [description, setDescription] = useState(initialTask?.description || '');
  const [clientId, setClientId] = useState(initialTask?.clientId || defaultClientId || '');
  const [projectId, setProjectId] = useState(initialTask?.projectId || '');
  const [websiteId, setWebsiteId] = useState(initialTask?.websiteId || '');
  const [serviceId, setServiceId] = useState(initialTask?.serviceId || '');
  const [dueDate, setDueDate] = useState(
    initialTask?.dueDate || addCalendarDays(getTodayISO(), 3)
  );
  const [priority, setPriority] = useState<TaskPriority>(initialTask?.priority || 'medium');
  const [assigneeName, setAssigneeName] = useState(
    initialTask?.assigneeName || defaultAssignee || 'Studio Team'
  );
  const [status, setStatus] = useState<TaskStatus>(initialTask?.status || 'todo');
  const [billingClassification, setBillingClassification] = useState<TaskBillingClassification>(
    initialTask?.billingClassification || 'standard'
  );
  const [timeSpentMinutes, setTimeSpentMinutes] = useState(
    String(initialTask?.timeSpentMinutes ?? 0)
  );
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setErr('Task title is required.');
      return;
    }
    setSubmitting(true);
    setErr(null);
    try {
      await onSubmit({
        clientId,
        projectId,
        websiteId,
        serviceId,
        title,
        description,
        dueDate,
        priority,
        assigneeName,
        status,
        billingClassification,
        timeSpentMinutes: Math.max(0, parseInt(timeSpentMinutes, 10) || 0),
      });
      onClose();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Failed to save task.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DialogFrame
      title={initialTask ? 'Edit Task' : 'New Task'}
      subtitle="Link tasks to clients, projects, assets, or services. Recording billable work never silently creates a charge."
      onClose={onClose}
      maxWidthClass="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {err && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
            {err}
          </div>
        )}
        <div>
          <label className={labelClass}>Task Title *</label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Configure Greek & EU shipping zones"
            className={inputClass}
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className={labelClass}>Status</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as TaskStatus)}
              className={inputClass}
            >
              <option value="todo">To do</option>
              <option value="in_progress">In progress</option>
              <option value="waiting">Waiting</option>
              <option value="done">Done</option>
            </select>
          </div>
          <div>
            <label className={labelClass}>Priority</label>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as TaskPriority)}
              className={inputClass}
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </select>
          </div>
          <div>
            <label className={labelClass}>Due Date</label>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className={inputClass}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>Client (Optional)</label>
            <select
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              className={inputClass}
            >
              <option value="">No specific client</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass}>Project (Optional)</label>
            <select
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className={inputClass}
            >
              <option value="">No specific project</option>
              {projects
                .filter((p) => !clientId || p.clientId === clientId)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>Asset (Optional)</label>
            <select
              value={websiteId}
              onChange={(e) => setWebsiteId(e.target.value)}
              className={inputClass}
            >
              <option value="">No specific asset</option>
              {websites
                .filter((w) => !clientId || w.clientId === clientId)
                .map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
            </select>
          </div>
          <div>
            <label className={labelClass}>Service (Optional)</label>
            <select
              value={serviceId}
              onChange={(e) => setServiceId(e.target.value)}
              className={inputClass}
            >
              <option value="">No specific service</option>
              {services
                .filter((s) => !clientId || s.clientId === clientId)
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)]">
          <div>
            <label className={labelClass}>Support Classification</label>
            <select
              value={billingClassification}
              onChange={(e) =>
                setBillingClassification(e.target.value as TaskBillingClassification)
              }
              className={inputClass}
            >
              <option value="standard">Standard project task</option>
              <option value="included_in_package">Included in service package</option>
              <option value="billable_extra">Additional billable work</option>
            </select>
          </div>
          <div>
            <label className={labelClass}>Time Spent (Minutes)</label>
            <input
              type="number"
              min="0"
              value={timeSpentMinutes}
              onChange={(e) => setTimeSpentMinutes(e.target.value)}
              className={`${inputClass} tabular-nums`}
            />
          </div>
          <div>
            <label className={labelClass}>Assignee</label>
            <input
              type="text"
              value={assigneeName}
              onChange={(e) => setAssigneeName(e.target.value)}
              className={inputClass}
            />
          </div>
        </div>

        <div>
          <label className={labelClass}>Description</label>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Task details or support ticket context..."
            className={inputClass}
          />
        </div>

        <div className="flex items-center justify-end gap-3 pt-4 border-t border-[var(--border-subtle)]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium rounded-lg yille-btn-secondary"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 text-xs font-medium rounded-lg yille-btn-primary disabled:opacity-50"
          >
            {submitting ? 'Saving...' : 'Save Task'}
          </button>
        </div>
      </form>
    </DialogFrame>
  );
}

// 10. Explicit Confirmation Modal when Completing a Project with Pending Services
export function ConfirmProjectCompletionServicesModal({
  project,
  pendingServices,
  onClose,
  onCompleteProjectOnly,
  onCompleteAndActivateServices,
}: {
  project: Project;
  pendingServices: Service[];
  onClose: () => void;
  onCompleteProjectOnly: () => Promise<void>;
  onCompleteAndActivateServices: (startDateISO: string) => Promise<void>;
}) {
  const [activationDate, setActivationDate] = useState(getTodayISO());
  const [submitting, setSubmitting] = useState(false);

  return (
    <DialogFrame
      title="Complete Project & Review Recurring Services"
      subtitle={`"${project.name}" has ${pendingServices.length} linked service(s) awaiting activation.`}
      onClose={onClose}
    >
      <div className="space-y-4 text-xs text-zinc-600 dark:text-zinc-300">
        <p>
          Completing a project in Yille never automatically activates recurring services unless you
          explicitly confirm their start date.
        </p>
        <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] space-y-2">
          {pendingServices.map((srv) => (
            <div key={srv.id} className="flex items-center justify-between">
              <span className="font-medium text-[#111114] dark:text-[#F5F5F7]">{srv.name}</span>
              <span className="font-mono tabular-nums">
                {formatMoneyMinor(srv.sellingPriceMinor, srv.currency)} / {srv.billingInterval}
              </span>
            </div>
          ))}
        </div>
        <div>
          <label className={labelClass}>Confirmed Service Activation Start Date</label>
          <input
            type="date"
            value={activationDate}
            onChange={(e) => setActivationDate(e.target.value)}
            className={inputClass}
          />
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-4 border-t border-[var(--border-subtle)]">
          <button
            type="button"
            disabled={submitting}
            onClick={async () => {
              setSubmitting(true);
              await onCompleteProjectOnly();
              setSubmitting(false);
              onClose();
            }}
            className="px-3.5 py-2 text-xs font-medium rounded-lg yille-btn-secondary"
          >
            Complete Project Only (Keep Services Pending)
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={async () => {
              setSubmitting(true);
              await onCompleteAndActivateServices(activationDate);
              setSubmitting(false);
              onClose();
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg yille-btn-primary"
          >
            <Check className="w-3.5 h-3.5" />
            <span>Complete & Activate Services on {activationDate}</span>
          </button>
        </div>
      </div>
    </DialogFrame>
  );
}

// 10. Service Catalog Item Modal (Studio-only reusable catalog definition)
export function ServiceCatalogItemModal({
  initialItem,
  defaultCurrency,
  defaultBillingType = 'recurring',
  onClose,
  onSubmit,
}: {
  initialItem?: ServiceCatalogItem;
  defaultCurrency: CurrencyCode;
  defaultBillingType?: ServiceBillingType;
  onClose: () => void;
  onSubmit: (
    data: Pick<
      ServiceCatalogItem,
      | 'name'
      | 'description'
      | 'category'
      | 'billingType'
      | 'defaultPriceMinor'
      | 'currency'
      | 'billingInterval'
      | 'directCostMinor'
      | 'defaultScope'
      | 'status'
    >
  ) => Promise<void>;
}) {
  const [formState, setFormState] = useState(() =>
    buildInitialCatalogItemFormState({
      defaultCurrency,
      initialItem,
      defaultBillingType,
    })
  );
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const isOneTime = formState.billingType === 'one_time';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateAndBuildCatalogItemPayload(formState);
    if (!validation.valid) {
      setErr(validation.error);
      return;
    }

    setSubmitting(true);
    setErr(null);
    try {
      await onSubmit(validation.payload);
      onClose();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Failed to save catalog item.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DialogFrame
      title={initialItem ? 'Edit Catalog Item' : 'New Catalog Item'}
      subtitle="Define a reusable studio offering. Catalog items do not require a client and never create financial obligations until used."
      onClose={onClose}
      maxWidthClass="max-w-xl"
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {err && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
            {err}
          </div>
        )}

        <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
              Billing Type *
            </label>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {isOneTime
                ? 'One-time offering (e.g. Technical SEO Audit, Server Migration, Landing Page Fix).'
                : 'Recurring offering (e.g. Annual Managed Hosting, Monthly Care Plan, Domain Renewal).'}
            </p>
          </div>
          <div
            className="inline-flex items-center p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/80 shrink-0"
            role="group"
            aria-label="Catalog item billing type"
          >
            <button
              type="button"
              onClick={() => setFormState((prev) => ({ ...prev, billingType: 'recurring' }))}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all ${
                !isOneTime
                  ? 'bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] shadow-xs font-semibold'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Recurring
            </button>
            <button
              type="button"
              onClick={() => setFormState((prev) => ({ ...prev, billingType: 'one_time' }))}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all ${
                isOneTime
                  ? 'bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] shadow-xs font-semibold'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              One-time
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="sm:col-span-2">
            <label className={labelClass}>Catalog Item Name *</label>
            <input
              type="text"
              required
              value={formState.name}
              onChange={(e) => setFormState((prev) => ({ ...prev, name: e.target.value }))}
              placeholder={
                isOneTime
                  ? 'e.g. Speed Optimization, Technical Audit, Analytics Setup'
                  : 'e.g. Annual Hosting, Monthly Maintenance, Care Plan'
              }
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Category</label>
            <select
              value={formState.category}
              onChange={(e) =>
                setFormState((prev) => ({
                  ...prev,
                  category: e.target.value as ServiceCategory,
                }))
              }
              className={inputClass}
            >
              <option value="hosting">Hosting</option>
              <option value="support">Support / Maintenance</option>
              <option value="care">Care Plan</option>
              <option value="domain">Domain</option>
              <option value="license">Plugin / Software License</option>
              <option value="custom">Custom / Studio Work</option>
            </select>
          </div>
        </div>

        <div>
          <label className={labelClass}>Description</label>
          <input
            type="text"
            value={formState.description}
            onChange={(e) => setFormState((prev) => ({ ...prev, description: e.target.value }))}
            placeholder="Brief summary copied to quotes and client services..."
            className={inputClass}
          />
        </div>

        <div
          className={`grid grid-cols-1 ${
            isOneTime ? 'sm:grid-cols-3' : 'sm:grid-cols-4'
          } gap-4`}
        >
          <div>
            <label className={labelClass}>Default Selling Price *</label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              required
              placeholder="0.00"
              value={formState.defaultPriceInput}
              onChange={(e) =>
                setFormState((prev) => ({ ...prev, defaultPriceInput: e.target.value }))
              }
              className={`${inputClass} tabular-nums`}
            />
          </div>
          <div>
            <label className={labelClass}>Est. Direct Cost (Optional)</label>
            <input
              type="number"
              step="0.01"
              min="0"
              placeholder="Optional"
              value={formState.directCostInput}
              onChange={(e) =>
                setFormState((prev) => ({ ...prev, directCostInput: e.target.value }))
              }
              className={`${inputClass} tabular-nums`}
            />
          </div>
          <div>
            <label className={labelClass}>Currency</label>
            <select
              value={formState.currency}
              onChange={(e) =>
                setFormState((prev) => ({
                  ...prev,
                  currency: e.target.value as CurrencyCode,
                }))
              }
              className={inputClass}
            >
              <option value="EUR">EUR (€)</option>
              <option value="USD">USD ($)</option>
              <option value="GBP">GBP (£)</option>
            </select>
          </div>
          {!isOneTime && (
            <div>
              <label className={labelClass}>Billing Interval</label>
              <select
                value={formState.billingInterval}
                onChange={(e) =>
                  setFormState((prev) => ({
                    ...prev,
                    billingInterval: e.target.value as BillingInterval,
                  }))
                }
                className={inputClass}
              >
                <option value="monthly">Monthly</option>
                <option value="annual">Annual (Every year)</option>
                <option value="biennial">Every 2 years</option>
              </select>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="sm:col-span-2">
            <label className={labelClass}>Default Scope / Included Work (Optional)</label>
            <textarea
              rows={2}
              value={formState.defaultScope}
              onChange={(e) => setFormState((prev) => ({ ...prev, defaultScope: e.target.value }))}
              placeholder="Deliverables, SLA terms, or standard inclusions..."
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Catalog Status</label>
            <select
              value={formState.status}
              onChange={(e) =>
                setFormState((prev) => ({
                  ...prev,
                  status: e.target.value as ServiceCatalogStatus,
                }))
              }
              className={inputClass}
            >
              <option value="active">Active</option>
              <option value="archived">Archived</option>
            </select>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
              Archiving hides this item from new selection without altering existing services or quotes.
            </p>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium rounded-lg yille-btn-secondary"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 text-xs font-medium rounded-lg yille-btn-primary disabled:opacity-50"
          >
            {submitting ? 'Saving...' : 'Save Catalog Item'}
          </button>
        </div>
      </form>
    </DialogFrame>
  );
}

// 11. Explicit Service Charge Creation & Existing Charge Link Modal
export function CreateServiceChargeModal({
  service,
  client,
  existingCharges,
  existingRenewals = [],
  activateRecurringOnConfirm = false,
  onClose,
  onCreateCharge,
  onLinkExistingCharge,
  onInspectCharge,
}: {
  service: Service;
  client: Client;
  existingCharges: Charge[];
  existingRenewals?: RenewalRecord[];
  activateRecurringOnConfirm?: boolean;
  onClose: () => void;
  onCreateCharge: (params: {
    issueDateISO: string;
    dueDateISO: string;
    description: string;
    externalInvoiceRef: string;
    activateService?: boolean;
  }) => Promise<void>;
  onLinkExistingCharge?: (chargeId: string) => Promise<void>;
  onInspectCharge?: (chargeId: string) => void;
}) {
  const today = getTodayISO();
  const billingType = resolveServiceBillingType(service);
  const isOneTime = billingType === 'one_time';

  const [mode, setMode] = useState<'create' | 'link'>('create');
  const [issueDateISO, setIssueDateISO] = useState(today);
  const [dueDateISO, setDueDateISO] = useState(
    !isOneTime && service.paymentDueDate ? service.paymentDueDate : addCalendarDays(today, 14)
  );
  const [description, setDescription] = useState(
    isOneTime
      ? service.description
        ? `${service.name} — ${service.description}`
        : `${service.name} (One-time service)`
      : `${service.name} (${service.coverageStartDate || today} → ${
          service.coverageEndDate || service.nextRenewalDate || ''
        })`
  );
  const [externalInvoiceRef, setExternalInvoiceRef] = useState('');
  const [selectedExistingChargeId, setSelectedExistingChargeId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  // Check if a charge already exists for this service / period
  const preview = useMemo(() => {
    if (isOneTime) {
      return prepareOneTimeServiceCharge({
        service,
        existingCharges,
        actorUid: 'preview_user',
        nowISO: new Date().toISOString(),
        issueDateISO,
        dueDateISO,
        description,
        externalInvoiceRef,
      });
    }
    return prepareRecurringServicePeriodCharge({
      service,
      existingCharges,
      existingRenewals,
      actorUid: 'preview_user',
      nowISO: new Date().toISOString(),
      issueDateISO,
      dueDateISO,
      description,
      externalInvoiceRef,
    });
  }, [
    isOneTime,
    service,
    existingCharges,
    existingRenewals,
    issueDateISO,
    dueDateISO,
    description,
    externalInvoiceRef,
  ]);

  // Eligible existing charges for this client (e.g. quote conversion or project initial charge) that can cover a one-time service
  const linkableClientCharges = useMemo(() => {
    if (!isOneTime) return [];
    return existingCharges.filter(
      (c) =>
        !c.isVoid &&
        c.workspaceId === service.workspaceId &&
        c.clientId === service.clientId &&
        c.id !== preview.existingCharge?.id
    );
  }, [isOneTime, existingCharges, service.workspaceId, service.clientId, preview.existingCharge?.id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErr(null);
    try {
      if (mode === 'link' && isOneTime && onLinkExistingCharge) {
        if (!selectedExistingChargeId) {
          setErr('Please select an existing client charge to link.');
          setSubmitting(false);
          return;
        }
        await onLinkExistingCharge(selectedExistingChargeId);
        onClose();
        return;
      }

      await onCreateCharge({
        issueDateISO,
        dueDateISO,
        description: description.trim(),
        externalInvoiceRef: externalInvoiceRef.trim(),
        activateService: activateRecurringOnConfirm,
      });
      onClose();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Failed to create charge.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DialogFrame
      title={
        isOneTime
          ? 'Create Client Charge for One-Time Service'
          : activateRecurringOnConfirm
          ? 'Activate Recurring Service & Bill First Period'
          : 'Bill Current Coverage Period'
      }
      subtitle={`${service.name} · ${client.name}`}
      onClose={onClose}
      maxWidthClass="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {err && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
            {err}
          </div>
        )}

        {preview.alreadyExists && preview.existingCharge && (
          <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-900 text-xs text-amber-800 dark:text-amber-300 space-y-2">
            <div className="font-semibold">
              {isOneTime
                ? 'This one-time service already has an active linked charge.'
                : `This coverage period (${service.coverageStartDate} → ${
                    service.coverageEndDate || service.nextRenewalDate
                  }) has already been billed.`}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span>
                Existing charge: <strong>{preview.existingCharge.description}</strong> (
                {formatMoneyMinor(
                  preview.existingCharge.amountMinor,
                  preview.existingCharge.currency
                )}
                )
              </span>
              {onInspectCharge && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onInspectCharge(preview.existingCharge!.id);
                  }}
                  className="px-2.5 py-1 text-xs font-semibold rounded-md yille-btn-secondary"
                >
                  Open Existing Charge
                </button>
              )}
            </div>
          </div>
        )}

        {/* Confirmation Summary Box */}
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-2 text-xs">
          <div className="flex justify-between gap-3">
            <span className="text-slate-500 dark:text-slate-400">Client</span>
            <span className="font-semibold text-slate-900 dark:text-slate-100">{client.name}</span>
          </div>
          <div className="flex justify-between gap-3">
            <span className="text-slate-500 dark:text-slate-400">Service</span>
            <span className="font-medium text-slate-900 dark:text-slate-100">
              {service.name} ({isOneTime ? 'One-time' : `Recurring · ${service.billingInterval}`})
            </span>
          </div>
          {!isOneTime && (
            <div className="flex justify-between gap-3">
              <span className="text-slate-500 dark:text-slate-400">Coverage Period</span>
              <span className="font-mono text-slate-900 dark:text-slate-100 tabular-nums">
                {service.coverageStartDate} → {service.coverageEndDate || service.nextRenewalDate}
              </span>
            </div>
          )}
          <div className="flex justify-between gap-3">
            <span className="text-slate-500 dark:text-slate-400">Agreed Amount &amp; Currency</span>
            <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              {formatMoneyMinor(service.sellingPriceMinor, service.currency)} ({service.currency})
            </span>
          </div>
        </div>

        {isOneTime && linkableClientCharges.length > 0 && !preview.alreadyExists && (
          <div className="flex items-center gap-2 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs">
            <button
              type="button"
              onClick={() => setMode('create')}
              className={`flex-1 py-1.5 px-3 rounded-md font-medium transition-all ${
                mode === 'create'
                  ? 'bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Create Dedicated Charge
            </button>
            <button
              type="button"
              onClick={() => setMode('link')}
              className={`flex-1 py-1.5 px-3 rounded-md font-medium transition-all ${
                mode === 'link'
                  ? 'bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Link Existing Quote / Project Charge ({linkableClientCharges.length})
            </button>
          </div>
        )}

        {mode === 'link' && isOneTime ? (
          <div className="space-y-3">
            <p className="text-xs text-slate-600 dark:text-slate-400">
              If an existing quote conversion or project charge already covers this one-time
              service, link it here instead of billing the client twice.
            </p>
            <div>
              <label className={labelClass}>Select Existing Client Charge *</label>
              <select
                required
                value={selectedExistingChargeId}
                onChange={(e) => setSelectedExistingChargeId(e.target.value)}
                className={inputClass}
              >
                <option value="">Choose an existing charge for {client.name}...</option>
                {linkableClientCharges.map((chg) => (
                  <option key={chg.id} value={chg.id}>
                    {chg.description} — {formatMoneyMinor(chg.amountMinor, chg.currency)} (Issued{' '}
                    {chg.issueDate})
                  </option>
                ))}
              </select>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div>
              <label className={labelClass}>Charge Description *</label>
              <input
                type="text"
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className={inputClass}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
              <label className={labelClass}>External Invoice / Receipt Reference (Optional)</label>
              <input
                type="text"
                value={externalInvoiceRef}
                onChange={(e) => setExternalInvoiceRef(e.target.value)}
                placeholder="e.g. INV-2026-042"
                className={inputClass}
              />
            </div>
          </div>
        )}

        <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium rounded-lg yille-btn-secondary"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting || (mode === 'create' && preview.alreadyExists)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg yille-btn-primary disabled:opacity-50"
          >
            <Check className="w-3.5 h-3.5" />
            <span>
              {submitting
                ? 'Processing...'
                : mode === 'link'
                ? 'Link Existing Charge'
                : activateRecurringOnConfirm
                ? 'Activate & Create Charge'
                : 'Confirm & Create Charge'}
            </span>
          </button>
        </div>
      </form>
    </DialogFrame>
  );
}

