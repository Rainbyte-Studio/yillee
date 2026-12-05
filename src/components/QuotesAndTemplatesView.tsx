import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CalendarClock,
  Check,
  CheckCircle2,
  CheckSquare,
  Clock,
  Eye,
  FilePlus2,
  FileText,
  FolderKanban,
  LayoutGrid,
  List,
  Lock,
  MessageSquare,
  Package,
  Phone,
  Plus,
  Printer,
  RefreshCw,
  Send,
  Trash2,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import {
  addCalendarDays,
  buildClientFacingQuoteDocument,
  computeQuotesSalesSummary,
  computeQuoteTotals,
  createQuoteLineItemFromCatalogItem,
  deriveQuoteEffectiveStatus,
  deriveQuoteFollowUpState,
  filterQuotesForStudioView,
  formatMoneyMinor,
  formatQuoteContactChannelLabel,
  formatQuoteDeclineReasonLabel,
  formatQuoteRecurringSummary,
  formatWorkspaceDate,
  getWorkspaceTodayISO,
  isQuoteEligibleForSalesFollowUp,
  normalizeQuoteLineItem,
  parseAmountToMinor,
  QUOTE_DECLINE_REASON_OPTIONS,
  QuoteConversionServiceInput,
} from '../domain/businessLogic';
import { getTodayISO } from '../services/workspaceRepository';
import {
  BillingInterval,
  Charge,
  Client,
  CurrencyCode,
  PackageTemplate,
  PackageTemplateStatus,
  Project,
  ProjectType,
  Quote,
  QuoteCommunicationLog,
  QuoteContactChannel,
  QuoteDeclineReasonCategory,
  QuoteFollowUpNextActionDecision,
  QuoteLineItem,
  QuoteLineItemType,
  QuoteStatus,
  Service,
  ServiceCatalogItem,
  ServiceCategory,
  Task,
  Workspace,
  WorkspaceMember,
} from '../types/domain';
import { DialogFrame as ModalShell } from './EntityModals';
import { QuoteStatusLabel } from './StatusIndicators';

const TAX_STATEMENT_PRESETS = [
  'Prices exclude applicable VAT (24%).',
  'Prices include applicable taxes.',
  'Reverse charge / intra-EU B2B supply.',
];

function minorToMajorInput(minor: number): string {
  const safe = Math.max(0, Math.trunc(minor || 0));
  return (safe / 100).toFixed(2);
}

function formatBillingIntervalLabel(interval: BillingInterval, short = false): string {
  if (interval === 'monthly') return short ? '/mo' : 'Monthly';
  if (interval === 'biennial') return short ? '/2yr' : 'Biennial (2 yr)';
  return short ? '/yr' : 'Annual';
}

function formatServiceCategoryLabel(cat: ServiceCategory): string {
  switch (cat) {
    case 'hosting':
      return 'Managed Hosting';
    case 'support':
      return 'Care & Support';
    case 'domain':
      return 'Domain';
    case 'license':
      return 'License';
    case 'custom':
    default:
      return 'Custom';
  }
}

function createBlankLineItem(itemType: QuoteLineItemType, index: number): QuoteLineItem {
  return {
    id: `qli_${Date.now().toString(36)}_${index}_${Math.random().toString(36).slice(2, 6)}`,
    itemType,
    description: '',
    quantity: 1,
    unitPriceMinor: 0,
    lineTotalMinor: 0,
    billingInterval: itemType === 'recurring' ? 'annual' : undefined,
    serviceCategory: itemType === 'recurring' ? 'hosting' : undefined,
    startConditionNote:
      itemType === 'recurring' ? 'Starts upon launch or explicit activation' : undefined,
  };
}

// ============================================================================
// 1. Quote Draft Editor Modal
// ============================================================================
export function QuoteEditorModal({
  workspace,
  clients,
  packageTemplates,
  serviceCatalogItems = [],
  initialQuote,
  defaultClientId,
  initialTemplate,
  onClose,
  onSaveDraft,
}: {
  workspace: Workspace;
  clients: Client[];
  packageTemplates: PackageTemplate[];
  serviceCatalogItems?: ServiceCatalogItem[];
  initialQuote?: Quote;
  defaultClientId?: string;
  initialTemplate?: PackageTemplate;
  onClose: () => void;
  onSaveDraft: (params: {
    existingQuote?: Quote;
    data: {
      clientId: string;
      title: string;
      currency: CurrencyCode;
      issueDate: string;
      validUntilDate: string;
      lineItems: QuoteLineItem[];
      scopeAndDeliverables: string;
      exclusions: string;
      paymentTerms: string;
      recurringStartConditions: string;
      taxHandlingStatement: string;
      clientFacingNotes: string;
      internalNotes: string;
    };
  }) => Promise<Quote>;
}) {
  const todayISO = getTodayISO();
  const activeClients = useMemo(
    () => clients.filter((c) => c.status === 'active' || c.id === initialQuote?.clientId),
    [clients, initialQuote]
  );
  const activeTemplates = useMemo(
    () => packageTemplates.filter((t) => t.status === 'active'),
    [packageTemplates]
  );
  const activeCatalogItems = useMemo(
    () => serviceCatalogItems.filter((item) => item.status === 'active'),
    [serviceCatalogItems]
  );
  const [selectedCatalogItemToAdd, setSelectedCatalogItemToAdd] = useState<string>('');

  const [clientId, setClientId] = useState(
    initialQuote?.clientId || defaultClientId || activeClients[0]?.id || ''
  );
  const [title, setTitle] = useState(
    initialQuote?.title || initialTemplate?.name || ''
  );
  const [currency, setCurrency] = useState<CurrencyCode>(
    initialQuote?.currency || initialTemplate?.currency || workspace.defaultCurrency
  );
  const [issueDate, setIssueDate] = useState(initialQuote?.issueDate || todayISO);
  const [validUntilDate, setValidUntilDate] = useState(
    initialQuote?.validUntilDate ||
      addCalendarDays(todayISO, initialTemplate?.defaultValidityDays || 30)
  );

  const [lineItems, setLineItems] = useState<QuoteLineItem[]>(() => {
    if (initialQuote && initialQuote.lineItems.length > 0) {
      return initialQuote.lineItems.map((li) => normalizeQuoteLineItem(li));
    }
    if (initialTemplate && initialTemplate.defaultLineItems.length > 0) {
      return initialTemplate.defaultLineItems.map((li, idx) =>
        normalizeQuoteLineItem({
          ...li,
          id: `qli_tpl_${idx + 1}_${Math.random().toString(36).slice(2, 6)}`,
        })
      );
    }
    return [createBlankLineItem('one_time', 1)];
  });

  const [unitPriceInputs, setUnitPriceInputs] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    const initialList =
      initialQuote?.lineItems || initialTemplate?.defaultLineItems || [];
    for (const item of initialList) {
      map[item.id] = minorToMajorInput(item.unitPriceMinor);
    }
    return map;
  });

  const [taxHandlingStatement, setTaxHandlingStatement] = useState(
    initialQuote?.taxHandlingStatement ??
      initialTemplate?.defaultTaxHandlingStatement ??
      'Prices exclude applicable VAT (24%).'
  );
  const [scopeAndDeliverables, setScopeAndDeliverables] = useState(
    initialQuote?.scopeAndDeliverables ??
      initialTemplate?.defaultScopeAndDeliverables ??
      ''
  );
  const [exclusions, setExclusions] = useState(
    initialQuote?.exclusions ?? initialTemplate?.defaultExclusions ?? ''
  );
  const [paymentTerms, setPaymentTerms] = useState(
    initialQuote?.paymentTerms ??
      initialTemplate?.defaultPaymentTerms ??
      '50% deposit upon acceptance, 50% upon project completion.'
  );
  const [recurringStartConditions, setRecurringStartConditions] = useState(
    initialQuote?.recurringStartConditions ??
      initialTemplate?.defaultRecurringStartConditions ??
      'Recurring services are proposed and only begin upon project launch or explicit activation.'
  );
  const [clientFacingNotes, setClientFacingNotes] = useState(
    initialQuote?.clientFacingNotes ?? ''
  );
  const [internalNotes, setInternalNotes] = useState(initialQuote?.internalNotes ?? '');
  const [selectedTemplateToApply, setSelectedTemplateToApply] = useState<string>(
    initialTemplate?.id || ''
  );

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const normalizedItems = useMemo(
    () =>
      lineItems.map((item) => {
        const rawInput = unitPriceInputs[item.id];
        const unitPriceMinor =
          rawInput !== undefined ? parseAmountToMinor(rawInput) : item.unitPriceMinor;
        return normalizeQuoteLineItem({
          ...item,
          unitPriceMinor,
        });
      }),
    [lineItems, unitPriceInputs]
  );

  const totals = useMemo(() => computeQuoteTotals(normalizedItems), [normalizedItems]);

  const handleApplyTemplate = (mode: 'replace' | 'append') => {
    const tpl = activeTemplates.find((t) => t.id === selectedTemplateToApply);
    if (!tpl) return;
    const cloned = tpl.defaultLineItems.map((item, idx) =>
      normalizeQuoteLineItem({
        ...item,
        id: `qli_tpl_${Date.now().toString(36)}_${idx + 1}`,
      })
    );
    const nextItems = mode === 'append' ? [...normalizedItems, ...cloned] : cloned;
    setLineItems(nextItems);
    const nextPriceMap: Record<string, string> = {};
    for (const item of nextItems) {
      nextPriceMap[item.id] = minorToMajorInput(item.unitPriceMinor);
    }
    setUnitPriceInputs(nextPriceMap);
    if (!title.trim() || mode === 'replace') {
      setTitle(tpl.name);
    }
    setCurrency(tpl.currency);
    setValidUntilDate(
      addCalendarDays(issueDate || todayISO, Math.max(1, tpl.defaultValidityDays || 30))
    );
    setTaxHandlingStatement(tpl.defaultTaxHandlingStatement);
    setScopeAndDeliverables(tpl.defaultScopeAndDeliverables);
    setExclusions(tpl.defaultExclusions);
    setPaymentTerms(tpl.defaultPaymentTerms);
    setRecurringStartConditions(tpl.defaultRecurringStartConditions);
  };

  const addLineItem = (itemType: QuoteLineItemType) => {
    const next = createBlankLineItem(itemType, lineItems.length + 1);
    setLineItems((prev) => [...prev, next]);
    setUnitPriceInputs((prev) => ({ ...prev, [next.id]: '0.00' }));
  };

  const addCatalogItemToQuote = (catalogId: string) => {
    const found = activeCatalogItems.find((c) => c.id === catalogId);
    if (!found) return;
    const next = createQuoteLineItemFromCatalogItem(found, { index: lineItems.length + 1 });
    setLineItems((prev) => {
      // Replace single blank item if untouched
      if (prev.length === 1 && !prev[0].description.trim() && prev[0].unitPriceMinor === 0) {
        return [next];
      }
      return [...prev, next];
    });
    setUnitPriceInputs((prev) => ({
      ...prev,
      [next.id]: minorToMajorInput(next.unitPriceMinor),
    }));
    setSelectedCatalogItemToAdd('');
  };

  const updateLineItem = (id: string, patch: Partial<QuoteLineItem>) => {
    setLineItems((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const merged = { ...item, ...patch };
        if (merged.itemType === 'one_time') {
          delete merged.billingInterval;
        } else {
          merged.billingInterval = merged.billingInterval || 'annual';
          merged.serviceCategory = merged.serviceCategory || 'hosting';
        }
        return normalizeQuoteLineItem(merged);
      })
    );
  };

  const removeLineItem = (id: string) => {
    if (lineItems.length <= 1) return;
    setLineItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientId) {
      setError('Please select a client.');
      return;
    }
    if (!title.trim()) {
      setError('Quote title is required.');
      return;
    }
    const validLineItems = normalizedItems.filter((item) => item.description.trim().length > 0);
    if (validLineItems.length === 0) {
      setError('Add at least one line item with a description.');
      return;
    }
    if (validUntilDate < issueDate) {
      setError('Valid-until date must be on or after the issue date.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await onSaveDraft({
        existingQuote: initialQuote,
        data: {
          clientId,
          title: title.trim(),
          currency,
          issueDate,
          validUntilDate,
          lineItems: validLineItems,
          taxHandlingStatement: taxHandlingStatement.trim(),
          scopeAndDeliverables: scopeAndDeliverables.trim(),
          exclusions: exclusions.trim(),
          paymentTerms: paymentTerms.trim(),
          recurringStartConditions: recurringStartConditions.trim(),
          clientFacingNotes: clientFacingNotes.trim(),
          internalNotes: internalNotes.trim(),
        },
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save quote draft');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell
      title={
        initialQuote
          ? `Edit ${initialQuote.quoteNumber}${
              initialQuote.revisionNumber > 1 ? ` (Rev ${initialQuote.revisionNumber})` : ''
            }`
          : 'New Quote Draft'
      }
      subtitle="Prepare one-time project work, proposed recurring services, deliverables, and payment terms. One-time and recurring figures remain clearly separated."
      onClose={onClose}
      maxWidthClass="max-w-4xl"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {error && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 text-xs text-red-600 dark:text-red-300">
            {error}
          </div>
        )}

        {/* Reusable Package Template Selector */}
        {activeTemplates.length > 0 && (
          <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="text-xs font-semibold text-[#111114] dark:text-[#F5F5F7] flex items-center gap-1.5">
                <Package className="w-3.5 h-3.5 text-zinc-500" />
                <span>Apply reusable package template</span>
              </div>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Populate line items, scope, exclusions, and payment terms from a saved studio
                template. You can customize everything freely afterward.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <select
                value={selectedTemplateToApply}
                onChange={(e) => setSelectedTemplateToApply(e.target.value)}
                aria-label="Select package template"
                className="px-3 py-1.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
              >
                <option value="">Select template...</option>
                {activeTemplates.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    {tpl.name} ({tpl.currency})
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={!selectedTemplateToApply}
                onClick={() => handleApplyTemplate('replace')}
                className="px-3 py-1.5 text-xs font-medium rounded-lg yille-btn-secondary disabled:opacity-50"
              >
                Apply template
              </button>
              <button
                type="button"
                disabled={!selectedTemplateToApply}
                onClick={() => handleApplyTemplate('append')}
                className="px-2.5 py-1.5 text-xs font-medium rounded-lg yille-btn-secondary disabled:opacity-50"
              >
                + Append items
              </button>
            </div>
          </div>
        )}

        {/* Core Metadata */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
          <div className="sm:col-span-5">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Client *
            </label>
            <select
              required
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            >
              {activeClients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-5">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Quote Title / Subject *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Website Design, Development & Annual Care"
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Currency *
            </label>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            >
              <option value="EUR">EUR (€)</option>
              <option value="USD">USD ($)</option>
              <option value="GBP">GBP (£)</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Issue Date *
            </label>
            <input
              type="date"
              required
              value={issueDate}
              onChange={(e) => setIssueDate(e.target.value)}
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Valid Until *
            </label>
            <input
              type="date"
              required
              value={validUntilDate}
              onChange={(e) => setValidUntilDate(e.target.value)}
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        {/* Line Items Section */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-xs font-semibold text-[#111114] dark:text-[#F5F5F7] uppercase tracking-wider">
                Commercial Line Items ({currency})
              </h4>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Add one-time project deliverables and recurring service items. Quantities must be
                whole integers.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {activeCatalogItems.length > 0 && (
                <select
                  aria-label="Add item from Service Catalog"
                  value={selectedCatalogItemToAdd}
                  onChange={(e) => {
                    if (e.target.value) addCatalogItemToQuote(e.target.value);
                  }}
                  className="px-2.5 py-1.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
                >
                  <option value="">+ Add from Catalog...</option>
                  {activeCatalogItems.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name} ({cat.billingType === 'one_time' ? 'One-time' : cat.billingInterval}{' '}
                      · {formatMoneyMinor(cat.defaultPriceMinor, cat.currency)})
                    </option>
                  ))}
                </select>
              )}
              <button
                type="button"
                onClick={() => addLineItem('one_time')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg yille-btn-secondary"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add one-time item</span>
              </button>
              <button
                type="button"
                onClick={() => addLineItem('recurring')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg yille-btn-secondary"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Add recurring service</span>
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {normalizedItems.map((item, idx) => (
              <div
                key={item.id}
                className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-start">
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                      Item Type
                    </label>
                    <select
                      value={item.itemType}
                      onChange={(e) =>
                        updateLineItem(item.id, { itemType: e.target.value as QuoteLineItemType })
                      }
                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
                    >
                      <option value="one_time">One-time work</option>
                      <option value="recurring">Recurring service</option>
                    </select>
                  </div>

                  <div className="sm:col-span-5">
                    <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                      Description #{idx + 1} *
                    </label>
                    <input
                      type="text"
                      required
                      value={item.description}
                      onChange={(e) => updateLineItem(item.id, { description: e.target.value })}
                      placeholder={
                        item.itemType === 'one_time'
                          ? 'e.g. Website design and development'
                          : 'e.g. Annual Care & Managed Hosting'
                      }
                      className="w-full px-3 py-1.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
                    />
                  </div>

                  <div className="sm:col-span-1">
                    <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                      Qty
                    </label>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      required
                      value={item.quantity}
                      onChange={(e) =>
                        updateLineItem(item.id, {
                          quantity: Math.max(1, Math.round(Number(e.target.value) || 1)),
                        })
                      }
                      className="w-full px-2 py-1.5 text-xs font-mono rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                      Unit Price ({currency})
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      required
                      value={
                        unitPriceInputs[item.id] !== undefined
                          ? unitPriceInputs[item.id]
                          : minorToMajorInput(item.unitPriceMinor)
                      }
                      onChange={(e) => {
                        const val = e.target.value;
                        setUnitPriceInputs((prev) => ({ ...prev, [item.id]: val }));
                        updateLineItem(item.id, {
                          unitPriceMinor: parseAmountToMinor(val),
                        });
                      }}
                      className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
                    />
                  </div>

                  <div className="sm:col-span-2 flex items-end justify-between gap-2 pt-5">
                    <div className="text-right flex-1">
                      <div className="text-xs font-mono font-semibold text-[#111114] dark:text-[#F5F5F7] tabular-nums">
                        {formatMoneyMinor(item.lineTotalMinor, currency)}
                        {item.itemType === 'recurring' && item.billingInterval
                          ? ` ${formatBillingIntervalLabel(item.billingInterval, true)}`
                          : ''}
                      </div>
                    </div>
                    {lineItems.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeLineItem(item.id)}
                        title="Remove line item"
                        className="p-1.5 rounded-lg text-zinc-400 hover:text-red-600 hover:bg-zinc-200/50 dark:hover:bg-zinc-800"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {item.itemType === 'recurring' && (
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-2 border-t border-[var(--border-subtle)]">
                    <div className="sm:col-span-3">
                      <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                        Billing Cycle
                      </label>
                      <select
                        value={item.billingInterval || 'annual'}
                        onChange={(e) =>
                          updateLineItem(item.id, {
                            billingInterval: e.target.value as BillingInterval,
                          })
                        }
                        className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
                      >
                        <option value="monthly">Monthly (/mo)</option>
                        <option value="annual">Annual (/yr)</option>
                        <option value="biennial">Biennial (/2 yr)</option>
                      </select>
                    </div>
                    <div className="sm:col-span-3">
                      <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                        Service Category
                      </label>
                      <select
                        value={item.serviceCategory || 'hosting'}
                        onChange={(e) =>
                          updateLineItem(item.id, {
                            serviceCategory: e.target.value as ServiceCategory,
                          })
                        }
                        className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
                      >
                        <option value="hosting">Managed Hosting</option>
                        <option value="support">Care &amp; Support Plan</option>
                        <option value="domain">Domain Registration</option>
                        <option value="license">Software License</option>
                        <option value="custom">Custom Recurring</option>
                      </select>
                    </div>
                    <div className="sm:col-span-6">
                      <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                        Start / Activation Condition
                      </label>
                      <input
                        type="text"
                        value={item.startConditionNote || ''}
                        onChange={(e) =>
                          updateLineItem(item.id, { startConditionNote: e.target.value })
                        }
                        placeholder="e.g. Starts upon website launch"
                        className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
                      />
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Separated Commercial Totals Summary Box */}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-solid)] p-4 grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400 block">
                One-time project total
              </span>
              <span className="text-lg font-semibold text-[#111114] dark:text-[#F5F5F7] font-display tabular-nums">
                {formatMoneyMinor(totals.oneTimeTotalMinor, currency)}
              </span>
              <span className="text-[11px] text-zinc-500 block mt-0.5">
                {normalizedItems.filter((i) => i.itemType === 'one_time').length} one-time item(s)
              </span>
            </div>

            <div className="sm:border-l border-[var(--border-subtle)] sm:pl-4">
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400 block">
                Recurring totals by cycle
              </span>
              <div className="text-sm font-semibold text-[#111114] dark:text-[#F5F5F7] font-display tabular-nums mt-0.5">
                {totals.recurringMonthlyMinor === 0 &&
                totals.recurringAnnualMinor === 0 &&
                totals.recurringBiennialMinor === 0 ? (
                  <span className="text-zinc-400 font-normal">None</span>
                ) : (
                  <div className="space-y-0.5">
                    {totals.recurringMonthlyMinor > 0 && (
                      <div>{formatMoneyMinor(totals.recurringMonthlyMinor, currency)} /mo</div>
                    )}
                    {totals.recurringAnnualMinor > 0 && (
                      <div>{formatMoneyMinor(totals.recurringAnnualMinor, currency)} /yr</div>
                    )}
                    {totals.recurringBiennialMinor > 0 && (
                      <div>{formatMoneyMinor(totals.recurringBiennialMinor, currency)} /2 yr</div>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="sm:border-l border-[var(--border-subtle)] sm:pl-4">
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400 block">
                Annualized recurring estimate
              </span>
              <span className="text-lg font-semibold text-[#111114] dark:text-[#F5F5F7] font-display tabular-nums">
                {formatMoneyMinor(totals.annualizedRecurringEstimateMinor, currency)}/yr
              </span>
              <span className="text-[11px] text-zinc-500 block mt-0.5">
                Kept separate from one-time work
              </span>
            </div>
          </div>
        </div>

        {/* Tax Handling Statement */}
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Tax Handling Statement
            </label>
            <div className="flex flex-wrap items-center gap-1.5">
              {TAX_STATEMENT_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setTaxHandlingStatement(preset)}
                  className="px-2 py-0.5 text-[11px] rounded border border-[var(--border-subtle)] text-zinc-600 dark:text-zinc-400 hover:text-[#111114] dark:hover:text-[#F5F5F7]"
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>
          <input
            type="text"
            value={taxHandlingStatement}
            onChange={(e) => setTaxHandlingStatement(e.target.value)}
            placeholder="e.g. Prices exclude applicable VAT (24%)."
            className="w-full px-3.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
          />
        </div>

        {/* Deliverables, Exclusions & Commercial Terms */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Scope &amp; Deliverables
            </label>
            <textarea
              rows={3}
              value={scopeAndDeliverables}
              onChange={(e) => setScopeAndDeliverables(e.target.value)}
              placeholder="List key deliverables, milestones, and included work..."
              className="w-full px-3.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Exclusions &amp; Assumptions
            </label>
            <textarea
              rows={3}
              value={exclusions}
              onChange={(e) => setExclusions(e.target.value)}
              placeholder="List out-of-scope items (e.g. copywriting, paid font licenses, custom photography)..."
              className="w-full px-3.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Payment Terms
            </label>
            <textarea
              rows={2}
              value={paymentTerms}
              onChange={(e) => setPaymentTerms(e.target.value)}
              placeholder="e.g. 50% deposit upon acceptance, 50% prior to production deployment."
              className="w-full px-3.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Recurring-Service Start Conditions
            </label>
            <textarea
              rows={2}
              value={recurringStartConditions}
              onChange={(e) => setRecurringStartConditions(e.target.value)}
              placeholder="e.g. Annual hosting and care begin upon live launch or explicit client activation."
              className="w-full px-3.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Client-Facing Notes
            </label>
            <textarea
              rows={2}
              value={clientFacingNotes}
              onChange={(e) => setClientFacingNotes(e.target.value)}
              placeholder="Visible on the client-facing quote document..."
              className="w-full px-3.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Internal Studio Notes{' '}
              <span className="text-[11px] font-normal text-zinc-500">
                (Excluded from client preview &amp; PDF)
              </span>
            </label>
            <textarea
              rows={2}
              value={internalNotes}
              onChange={(e) => setInternalNotes(e.target.value)}
              placeholder="Private studio margin notes, estimates, or negotiation context..."
              className="w-full px-3.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        <div className="flex justify-end gap-2.5 pt-2">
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
            {submitting ? 'Saving...' : initialQuote ? 'Save Draft Changes' : 'Save Quote Draft'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

// ============================================================================
// 2. Mark Quote as Sent Confirmation Modal
// ============================================================================
export function MarkQuoteSentModal({
  quote,
  client,
  workspace,
  onClose,
  onConfirm,
}: {
  quote: Quote;
  client: Client | undefined;
  workspace: Workspace;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!client) {
      setError('Client record not found.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onConfirm();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to mark quote as sent');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell
      title={`Mark ${quote.quoteNumber} as Sent`}
      subtitle="Manual status transition & historical snapshot freeze"
      onClose={onClose}
    >
      <form onSubmit={handleConfirm} className="space-y-4">
        {error && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 text-xs text-red-600 dark:text-red-300">
            {error}
          </div>
        )}

        <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] space-y-2 text-xs">
          <div className="flex justify-between">
            <span className="text-zinc-500">Quote</span>
            <span className="font-mono font-semibold text-[#111114] dark:text-[#F5F5F7]">
              {quote.quoteNumber}
              {quote.revisionNumber > 1 ? ` · Rev ${quote.revisionNumber}` : ''}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-500">Client</span>
            <span className="font-medium text-[#111114] dark:text-[#F5F5F7]">
              {client?.name || 'Client'}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-500">One-time project total</span>
            <span className="font-mono font-semibold text-[#111114] dark:text-[#F5F5F7]">
              {formatMoneyMinor(quote.oneTimeTotalMinor, quote.currency)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-500">Recurring summary</span>
            <span className="font-mono font-semibold text-[#111114] dark:text-[#F5F5F7]">
              {formatQuoteRecurringSummary(quote)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-500">Valid until</span>
            <span className="tabular-nums text-[#111114] dark:text-[#F5F5F7]">
              {formatWorkspaceDate(quote.validUntilDate, workspace.dateFormat)}
            </span>
          </div>
        </div>

        <div className="p-3.5 rounded-xl border border-amber-500/30 bg-amber-500/5 text-xs text-zinc-700 dark:text-zinc-300 space-y-1.5">
          <div className="font-semibold text-[#111114] dark:text-[#F5F5F7] flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span>Historical integrity &amp; manual delivery notice</span>
          </div>
          <p className="leading-relaxed">
            Marking this quote as sent freezes its commercial figures, client-facing terms,{' '}
            <strong>{workspace.name}</strong> issuer details, and{' '}
            <strong>{client?.name || 'client'}</strong> contact snapshot. Later edits to the client
            or package template will not alter this sent quote.
          </p>
          <p className="leading-relaxed text-zinc-600 dark:text-zinc-400">
            This action records the quote status in Yille only — it does <strong>not</strong>{' '}
            automatically send an email to the client. Use <em>Preview / Save as PDF</em> to share
            the document with your client.
          </p>
        </div>

        <div className="flex justify-end gap-2.5 pt-2">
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
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg yille-btn-primary disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{submitting ? 'Recording...' : 'Freeze Snapshot & Mark as Sent'}</span>
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

// ============================================================================
// 3. Record Acceptance or Rejection Modal
// ============================================================================
export function RecordQuoteDecisionModal({
  quote,
  defaultDecision,
  onClose,
  onConfirm,
}: {
  quote: Quote;
  defaultDecision: 'accepted' | 'declined';
  onClose: () => void;
  onConfirm: (data: {
    decision: 'accepted' | 'declined';
    decisionDateISO: string;
    decisionReference: string;
    declineReasonCategory?: QuoteDeclineReasonCategory | null;
    declineReasonNotes?: string | null;
  }) => Promise<void>;
}) {
  const [decision, setDecision] = useState<'accepted' | 'declined'>(defaultDecision);
  const [decisionDateISO, setDecisionDateISO] = useState(getTodayISO());
  const [decisionReference, setDecisionReference] = useState('');
  const [declineReasonCategory, setDeclineReasonCategory] = useState<
    QuoteDeclineReasonCategory | ''
  >(quote.declineReasonCategory || '');
  const [declineReasonNotes, setDeclineReasonNotes] = useState(quote.declineReasonNotes || '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await onConfirm({
        decision,
        decisionDateISO,
        decisionReference: decisionReference.trim(),
        declineReasonCategory:
          decision === 'declined' && declineReasonCategory ? declineReasonCategory : null,
        declineReasonNotes:
          decision === 'declined' && declineReasonNotes.trim()
            ? declineReasonNotes.trim()
            : null,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record quote decision');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell
      title={`Record Client Decision · ${quote.quoteNumber}`}
      subtitle="Manual operational record with actor, date, and reference note. Does not claim an electronic signature."
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 text-xs text-red-600 dark:text-red-300">
            {error}
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setDecision('accepted')}
            className={`p-3.5 rounded-xl border text-left transition-all ${
              decision === 'accepted'
                ? 'border-emerald-500/60 bg-emerald-500/10 text-[#111114] dark:text-[#F5F5F7]'
                : 'border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-zinc-600 dark:text-zinc-400'
            }`}
          >
            <div className="flex items-center gap-2 text-xs font-semibold">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>Accepted</span>
            </div>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
              Locks quote as accepted and unlocks conversion into project &amp; proposed services.
            </p>
          </button>

          <button
            type="button"
            onClick={() => setDecision('declined')}
            className={`p-3.5 rounded-xl border text-left transition-all ${
              decision === 'declined'
                ? 'border-red-500/60 bg-red-500/10 text-[#111114] dark:text-[#F5F5F7]'
                : 'border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-zinc-600 dark:text-zinc-400'
            }`}
          >
            <div className="flex items-center gap-2 text-xs font-semibold">
              <XCircle className="w-4 h-4 text-red-600 dark:text-red-400" />
              <span>Declined</span>
            </div>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
              Records client rejection. You can still create a new revision or duplicate later.
            </p>
          </button>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            Decision Date *
          </label>
          <input
            type="date"
            required
            value={decisionDateISO}
            onChange={(e) => setDecisionDateISO(e.target.value)}
            className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            Approval / Rejection Reference Note (Optional)
          </label>
          <textarea
            rows={2}
            value={decisionReference}
            onChange={(e) => setDecisionReference(e.target.value)}
            placeholder={
              decision === 'accepted'
                ? 'e.g. Approved via email from client on 14/05/2025'
                : 'e.g. Client email wording or reference'
            }
            className="w-full px-3.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
          />
        </div>

        {decision === 'declined' && (
          <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] space-y-3">
            <div className="text-xs font-semibold text-[#111114] dark:text-[#F5F5F7]">
              Internal Studio Decline Classification (Optional)
            </div>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Kept internal to the studio and stored separately from any client-supplied decline wording.
            </p>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Decline Reason Category (Optional)
              </label>
              <select
                value={declineReasonCategory}
                onChange={(e) =>
                  setDeclineReasonCategory(e.target.value as QuoteDeclineReasonCategory | '')
                }
                aria-label="Decline reason category"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              >
                <option value="">Not specified</option>
                {QUOTE_DECLINE_REASON_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Studio Decline Notes (Optional)
              </label>
              <textarea
                rows={2}
                value={declineReasonNotes}
                onChange={(e) => setDeclineReasonNotes(e.target.value)}
                placeholder="Internal context on why the offer was declined (not shown to client)"
                className="w-full px-3.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>
        )}

        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
          {decision === 'accepted'
            ? 'Recording acceptance does not automatically activate recurring services, create digital assets, or record payments.'
            : 'Declined quotes remain part of the workspace history and can be revised into a new revision.'}
        </p>

        <div className="flex justify-end gap-2.5 pt-2">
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
            {submitting
              ? 'Recording...'
              : decision === 'accepted'
              ? 'Record Acceptance'
              : 'Record Declined Status'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

// ============================================================================
// 4. Convert Accepted Quote Confirmation Wizard Modal
// ============================================================================
export function ConvertQuoteModal({
  quote,
  client,
  existingProjects,
  existingServices,
  onClose,
  onConfirmConversion,
}: {
  quote: Quote;
  client: Client | undefined;
  existingProjects: Project[];
  existingServices: Service[];
  onClose: () => void;
  onConfirmConversion: (params: {
    projectMode: 'create' | 'link' | 'none';
    linkedProject?: Project;
    newProjectInput?: {
      name: string;
      projectType: ProjectType;
      description: string;
      startDate: string;
      targetDate: string;
      agreedFeeMinor: number;
      notes?: string;
    };
    serviceInputs: QuoteConversionServiceInput[];
    initialChargeInput?: {
      create: boolean;
      description: string;
      amountMinor: number;
      issueDate: string;
      dueDate: string;
    };
  }) => Promise<void>;
}) {
  const todayISO = getTodayISO();

  const clientProjects = useMemo(
    () => existingProjects.filter((p) => p.clientId === quote.clientId),
    [existingProjects, quote.clientId]
  );

  const alreadyLinkedProject = useMemo(
    () =>
      quote.conversion?.projectId
        ? existingProjects.find((p) => p.id === quote.conversion?.projectId) || null
        : null,
    [existingProjects, quote.conversion]
  );

  const [projectMode, setProjectMode] = useState<'create' | 'link' | 'none'>(() => {
    if (alreadyLinkedProject) return 'link';
    if (quote.oneTimeTotalMinor > 0) return 'create';
    return clientProjects.length > 0 ? 'link' : 'none';
  });
  const [linkedProjectId, setLinkedProjectId] = useState<string>(
    alreadyLinkedProject?.id || clientProjects[0]?.id || ''
  );
  const [projectName, setProjectName] = useState(quote.title);
  const [projectType, setProjectType] = useState<ProjectType>(() => {
    const lower = quote.title.toLowerCase();
    if (lower.includes('shop') || lower.includes('commerce') || lower.includes('store')) {
      return 'ecommerce';
    }
    if (lower.includes('redesign')) return 'redesign';
    return 'website';
  });
  const [projectDescription, setProjectDescription] = useState(
    quote.scopeAndDeliverables || ''
  );
  const [projectStartDate, setProjectStartDate] = useState(todayISO);
  const [projectTargetDate, setProjectTargetDate] = useState(addCalendarDays(todayISO, 30));
  const [projectFeeInput, setProjectFeeInput] = useState(
    minorToMajorInput(quote.oneTimeTotalMinor)
  );

  const [serviceDrafts, setServiceDrafts] = useState<QuoteConversionServiceInput[]>(() =>
    quote.lineItems.map((item) => ({
      lineItemId: item.id,
      include:
        item.itemType === 'recurring' ||
        Boolean(item.createClientService) ||
        Boolean(item.sourceCatalogItemId),
      name: item.description,
      description: item.description,
      category: item.serviceCategory || (item.itemType === 'one_time' ? 'custom' : 'hosting'),
      billingType: item.itemType,
      sellingPriceMinor: item.lineTotalMinor,
      billingInterval: item.billingInterval || 'annual',
      sourceCatalogItemId: item.sourceCatalogItemId,
      startConditionNote:
        item.itemType === 'recurring'
          ? item.startConditionNote ||
            quote.recurringStartConditions ||
            'Proposed via accepted quote — confirm start & renewal dates upon activation.'
          : item.startConditionNote || 'Agreed via accepted quote.',
    }))
  );

  const [createInitialCharge, setCreateInitialCharge] = useState(false);
  const [chargeAmountInput, setChargeAmountInput] = useState(
    minorToMajorInput(quote.oneTimeTotalMinor)
  );
  const [chargeDescription, setChargeDescription] = useState(
    `${quote.title} — Initial project charge (${quote.quoteNumber})`
  );
  const [chargeIssueDate, setChargeIssueDate] = useState(todayISO);
  const [chargeDueDate, setChargeDueDate] = useState(addCalendarDays(todayISO, 14));

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const linkedPrj =
        projectMode === 'link'
          ? clientProjects.find((p) => p.id === linkedProjectId)
          : undefined;

      await onConfirmConversion({
        projectMode,
        linkedProject: linkedPrj,
        newProjectInput:
          projectMode === 'create'
            ? {
                name: projectName.trim() || quote.title,
                projectType,
                description: projectDescription.trim(),
                startDate: projectStartDate,
                targetDate: projectTargetDate,
                agreedFeeMinor: parseAmountToMinor(projectFeeInput),
              }
            : undefined,
        serviceInputs: serviceDrafts,
        initialChargeInput:
          createInitialCharge && parseAmountToMinor(chargeAmountInput) > 0
            ? {
                create: true,
                amountMinor: parseAmountToMinor(chargeAmountInput),
                description:
                  chargeDescription.trim() || `${quote.title} — Initial Charge`,
                issueDate: chargeIssueDate,
                dueDate: chargeDueDate,
              }
            : undefined,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to convert accepted quote');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell
      title={`Convert Accepted Quote · ${quote.quoteNumber}`}
      subtitle={`Review and confirm records to create for ${
        client?.name || quote.clientSnapshot?.name || 'Client'
      }. Converting is idempotent and will never duplicate already-created records.`}
      onClose={onClose}
      maxWidthClass="max-w-3xl"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {error && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 text-xs text-red-600 dark:text-red-300">
            {error}
          </div>
        )}

        {quote.conversion && (
          <div className="p-3.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-xs text-emerald-900 dark:text-emerald-200 flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold">
                Previously converted on {quote.conversion.convertedAt.slice(0, 10)} by{' '}
                {quote.conversion.convertedByName}
              </div>
              <div className="text-[11px] opacity-90 mt-0.5">
                Linked project: {quote.conversion.projectId || 'None'} · Proposed services:{' '}
                {quote.conversion.serviceIds.length} · Initial charge:{' '}
                {quote.conversion.initialChargeId ? 'Created' : 'Not created'}. Re-running this
                wizard safely skips records that already exist.
              </div>
            </div>
          </div>
        )}

        {/* Step 1: Project Setup */}
        <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-xs font-semibold text-[#111114] dark:text-[#F5F5F7] font-display flex items-center gap-1.5">
                <FolderKanban className="w-3.5 h-3.5 text-zinc-500" />
                <span>1. Project Delivery Record</span>
              </h4>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Create a new project from this quote or link an existing project for this client.
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 rounded-lg liquid-glass-control text-xs">
              {(
                [
                  { id: 'create', label: 'Create project' },
                  ...(clientProjects.length > 0
                    ? [{ id: 'link', label: 'Link existing' }]
                    : []),
                  { id: 'none', label: 'No project' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setProjectMode(opt.id as 'create' | 'link' | 'none')}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-all ${
                    projectMode === opt.id
                      ? 'bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] shadow-2xs'
                      : 'text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {projectMode === 'create' && (
            <div className="space-y-3 pt-2 border-t border-[var(--border-subtle)]">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-6">
                  <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                    Project Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={projectName}
                    onChange={(e) => setProjectName(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                    Project Type
                  </label>
                  <select
                    value={projectType}
                    onChange={(e) => setProjectType(e.target.value as ProjectType)}
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
                  >
                    <option value="website">Website Build</option>
                    <option value="ecommerce">E-Commerce Store</option>
                    <option value="redesign">Redesign / Migration</option>
                    <option value="custom">Custom Development</option>
                  </select>
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                    Agreed Fee ({quote.currency})
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={projectFeeInput}
                    onChange={(e) => setProjectFeeInput(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                    Start Date
                  </label>
                  <input
                    type="date"
                    value={projectStartDate}
                    onChange={(e) => setProjectStartDate(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                    Target Launch Date
                  </label>
                  <input
                    type="date"
                    value={projectTargetDate}
                    onChange={(e) => setProjectTargetDate(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                  Scope Summary
                </label>
                <textarea
                  rows={2}
                  value={projectDescription}
                  onChange={(e) => setProjectDescription(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
                />
              </div>
            </div>
          )}

          {projectMode === 'link' && (
            <div className="pt-2 border-t border-[var(--border-subtle)]">
              <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                Select Existing Client Project *
              </label>
              <select
                value={linkedProjectId}
                onChange={(e) => setLinkedProjectId(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
              >
                {clientProjects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({formatMoneyMinor(p.agreedFeeMinor, p.currency)} ·{' '}
                    {p.status.replace(/_/g, ' ')})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Step 2: Client Services (One-Time & Recurring) */}
        <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] space-y-3">
          <div>
            <h4 className="text-xs font-semibold text-[#111114] dark:text-[#F5F5F7] font-display flex items-center gap-1.5">
              <RefreshCw className="w-3.5 h-3.5 text-zinc-500" />
              <span>2. Client Services from Quote Line Items ({serviceDrafts.length})</span>
            </h4>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Select which quote line items should create tracked <strong>Client Service</strong>{' '}
              records in Services. Recurring items are prepared in <strong>Proposed</strong> status
              until explicitly activated. One-time service records are linked to the initial
              conversion charge if created below so the client is never billed twice.
            </p>
          </div>

          {serviceDrafts.length === 0 ? (
            <div className="text-xs text-zinc-500 py-2">
              This quote has no line items.
            </div>
          ) : (
            <div className="space-y-2.5">
              {serviceDrafts.map((srv, idx) => {
                const deterministicId = `srv_qconv_${quote.id}_${srv.lineItemId}`
                  .replace(/[^a-zA-Z0-9_\-]/g, '')
                  .slice(0, 120);
                const alreadyCreated = existingServices.some((es) => es.id === deterministicId);
                const isOneTimeItem = srv.billingType === 'one_time';
                return (
                  <div
                    key={srv.lineItemId}
                    className="p-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <label className="flex items-start gap-2.5 cursor-pointer flex-1">
                      <input
                        type="checkbox"
                        checked={srv.include}
                        disabled={alreadyCreated}
                        onChange={(e) =>
                          setServiceDrafts((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, include: e.target.checked } : item
                            )
                          )
                        }
                        className="mt-0.5"
                      />
                      <div className="space-y-0.5">
                        <div className="text-xs font-semibold text-[#111114] dark:text-[#F5F5F7] flex flex-wrap items-center gap-2">
                          <span>{srv.name}</span>
                          <span
                            className={`px-1.5 py-0.5 text-[10px] font-medium rounded border ${
                              isOneTimeItem
                                ? 'bg-indigo-50/80 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-900'
                                : 'bg-zinc-100 text-zinc-700 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700'
                            }`}
                          >
                            {isOneTimeItem ? 'One-time service' : `Recurring · ${srv.billingInterval}`}
                          </span>
                          <span className="text-[11px] font-normal text-zinc-500">
                            ({formatServiceCategoryLabel(srv.category)})
                          </span>
                          {alreadyCreated && (
                            <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                              · Already prepared
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          {isOneTimeItem
                            ? createInitialCharge
                              ? 'One-time service — will link to the initial quote conversion charge below'
                              : 'One-time service — can be billed explicitly later'
                            : srv.startConditionNote ||
                              'Proposed recurring service — activation date to be confirmed later'}
                        </div>
                      </div>
                    </label>
                    <div className="text-right font-mono text-xs font-semibold text-[#111114] dark:text-[#F5F5F7] shrink-0">
                      {formatMoneyMinor(srv.sellingPriceMinor, quote.currency)}{' '}
                      {isOneTimeItem ? '' : formatBillingIntervalLabel(srv.billingInterval, true)}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Step 3: Optional Initial One-Time Charge */}
        {quote.oneTimeTotalMinor > 0 && (
          <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] space-y-3">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={createInitialCharge}
                onChange={(e) => setCreateInitialCharge(e.target.checked)}
                className="mt-0.5"
              />
              <div>
                <div className="text-xs font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
                  3. Also create initial one-time charge in Billing (Optional)
                </div>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Leave unchecked if you prefer to issue the project deposit or milestone charge
                  later. No payment is ever recorded automatically.
                </p>
              </div>
            </label>

            {createInitialCharge && (
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-2 border-t border-[var(--border-subtle)]">
                <div className="sm:col-span-6">
                  <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                    Charge Description
                  </label>
                  <input
                    type="text"
                    value={chargeDescription}
                    onChange={(e) => setChargeDescription(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                    Amount ({quote.currency})
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={chargeAmountInput}
                    onChange={(e) => setChargeAmountInput(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                    Issue Date
                  </label>
                  <input
                    type="date"
                    value={chargeIssueDate}
                    onChange={(e) => setChargeIssueDate(e.target.value)}
                    className="w-full px-2 py-1.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                    Due Date
                  </label>
                  <input
                    type="date"
                    value={chargeDueDate}
                    onChange={(e) => setChargeDueDate(e.target.value)}
                    className="w-full px-2 py-1.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
                  />
                </div>
              </div>
            )}
          </div>
        )}

        <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
          Note: Managed digital assets (Assets) are never created automatically during quote
          conversion.
        </div>

        <div className="flex justify-end gap-2.5 pt-2">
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
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg yille-btn-primary disabled:opacity-50"
          >
            <Check className="w-3.5 h-3.5" />
            <span>{submitting ? 'Converting...' : 'Confirm & Convert Quote'}</span>
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

// ============================================================================
// 5. Internal Studio Notes Modal (for Sent / Accepted / Declined Quotes)
// ============================================================================
export function QuoteInternalNotesModal({
  quote,
  onClose,
  onSave,
}: {
  quote: Quote;
  onClose: () => void;
  onSave: (internalNotes: string) => Promise<void>;
}) {
  const [internalNotes, setInternalNotes] = useState(quote.internalNotes || '');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await onSave(internalNotes.trim());
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell
      title={`Internal Studio Notes · ${quote.quoteNumber}`}
      subtitle="Internal notes are strictly private to your workspace and never appear on the client-facing quote preview or PDF."
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <textarea
          rows={4}
          value={internalNotes}
          onChange={(e) => setInternalNotes(e.target.value)}
          placeholder="Private studio notes..."
          className="w-full px-3.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
        />
        <div className="flex justify-end gap-2.5">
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
            {submitting ? 'Saving...' : 'Save Internal Notes'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

// ============================================================================
// 6. Client-Facing Quote Preview & Print / Save as PDF Modal
// ============================================================================
export function QuotePreviewModal({
  quote,
  workspace,
  client,
  onClose,
}: {
  quote: Quote;
  workspace: Workspace;
  client: Client | undefined;
  onClose: () => void;
}) {
  const todayISO = getTodayISO();
  const docData = useMemo(
    () =>
      buildClientFacingQuoteDocument({
        quote,
        workspace,
        client,
        referenceDateISO: todayISO,
      }),
    [quote, workspace, client, todayISO]
  );

  useEffect(() => {
    document.body.classList.add('yille-printing-quote');
    return () => {
      document.body.classList.remove('yille-printing-quote');
    };
  }, []);

  const handlePrint = () => {
    window.print();
  };

  return (
    <div
      className="yille-quote-print-overlay fixed inset-0 z-50 flex items-start justify-center p-4 sm:p-6 bg-black/50 backdrop-blur-xs overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={`Client-facing quote preview ${docData.quoteNumberDisplay}`}
    >
      <div className="w-full max-w-4xl my-4 space-y-3">
        {/* Action Bar (Hidden in Print) */}
        <div className="no-print liquid-glass rounded-xl border border-[var(--border-subtle)] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs">
            <span className="font-mono font-semibold text-[#111114] dark:text-[#F5F5F7]">
              {docData.quoteNumberDisplay}
            </span>
            <QuoteStatusLabel status={docData.effectiveStatus} />
            <span className="text-zinc-500 dark:text-zinc-400 hidden sm:inline">
              · Client-facing document (internal notes &amp; studio costs excluded)
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg yille-btn-primary"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / Save as PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg yille-btn-secondary"
            >
              <X className="w-3.5 h-3.5" />
              <span>Close</span>
            </button>
          </div>
        </div>

        {/* Printable Document Sheet */}
        <div className="yille-quote-print-sheet rounded-2xl bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 shadow-xl p-6 sm:p-10 space-y-8">
          {/* Document Header */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-6 pb-6 border-b border-zinc-200 dark:border-zinc-800">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 font-display font-semibold text-xs flex items-center justify-center">
                  {docData.issuer.logoText || 'ST'}
                </div>
                <span className="text-lg font-bold font-display tracking-tight">
                  {docData.issuer.name}
                </span>
              </div>
              {docData.issuer.contactEmail && (
                <div className="text-xs text-zinc-600 dark:text-zinc-400">
                  {docData.issuer.contactEmail}
                </div>
              )}
              {docData.issuer.contactPhone && (
                <div className="text-xs text-zinc-600 dark:text-zinc-400">
                  {docData.issuer.contactPhone}
                </div>
              )}
              {docData.issuer.billingAddress && (
                <div className="text-xs text-zinc-600 dark:text-zinc-400">
                  {docData.issuer.billingAddress}
                </div>
              )}
              {docData.issuer.taxId && (
                <div className="text-xs font-mono text-zinc-600 dark:text-zinc-400">
                  VAT / Tax ID: {docData.issuer.taxId}
                </div>
              )}
            </div>

            <div className="sm:text-right space-y-1">
              <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Commercial Offer / Quote
              </div>
              <div className="text-2xl font-bold font-display tabular-nums">
                {docData.quoteNumberDisplay}
              </div>
              <div className="flex sm:justify-end items-center gap-2 pt-0.5">
                <QuoteStatusLabel status={docData.effectiveStatus} />
                {!docData.isCurrentRevision && (
                  <span className="text-[11px] font-medium text-amber-700 dark:text-amber-400">
                    Superseded revision
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Client & Dates Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div className="space-y-1">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Prepared For
              </div>
              <div className="text-sm font-semibold font-display">{docData.recipient.name}</div>
              {docData.recipient.contactName && (
                <div className="text-xs text-zinc-600 dark:text-zinc-400">
                  Attn: {docData.recipient.contactName}
                </div>
              )}
              {docData.recipient.email && (
                <div className="text-xs text-zinc-600 dark:text-zinc-400">
                  {docData.recipient.email}
                </div>
              )}
              {docData.recipient.phone && (
                <div className="text-xs text-zinc-600 dark:text-zinc-400">
                  {docData.recipient.phone}
                </div>
              )}
              {docData.recipient.billingAddress && (
                <div className="text-xs text-zinc-600 dark:text-zinc-400">
                  {docData.recipient.billingAddress}
                </div>
              )}
              {docData.recipient.taxId && (
                <div className="text-xs font-mono text-zinc-600 dark:text-zinc-400">
                  VAT / Tax ID: {docData.recipient.taxId}
                </div>
              )}
            </div>

            <div className="sm:text-right space-y-1.5 text-xs">
              <div>
                <span className="text-zinc-500 dark:text-zinc-400">Subject: </span>
                <span className="font-semibold">{docData.title}</span>
              </div>
              <div>
                <span className="text-zinc-500 dark:text-zinc-400">Issue Date: </span>
                <span className="font-mono tabular-nums">
                  {formatWorkspaceDate(docData.issueDate, workspace.dateFormat)}
                </span>
              </div>
              <div>
                <span className="text-zinc-500 dark:text-zinc-400">Valid Until: </span>
                <span className="font-mono tabular-nums">
                  {formatWorkspaceDate(docData.validUntilDate, workspace.dateFormat)}
                </span>
              </div>
              <div>
                <span className="text-zinc-500 dark:text-zinc-400">Currency: </span>
                <span className="font-mono font-semibold">{docData.currency}</span>
              </div>
            </div>
          </div>

          {/* 1. One-Time Project Work Table */}
          {docData.oneTimeItems.length > 0 && (
            <div className="space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                One-Time Project Work
              </h3>
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-x-auto">
                <table className="w-full min-w-[30rem] text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 text-zinc-600 dark:text-zinc-400">
                      <th className="py-2.5 px-4">Deliverable / Description</th>
                      <th className="py-2.5 px-4 text-right w-20">Qty</th>
                      <th className="py-2.5 px-4 text-right w-32">Unit Price</th>
                      <th className="py-2.5 px-4 text-right w-32">Line Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                    {docData.oneTimeItems.map((item) => (
                      <tr key={item.id}>
                        <td className="py-3 px-4 font-medium">{item.description}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">
                          {item.quantity}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">
                          {formatMoneyMinor(item.unitPriceMinor, docData.currency)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums">
                          {formatMoneyMinor(item.lineTotalMinor, docData.currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-900/40">
                      <td colSpan={3} className="py-3 px-4 text-right font-semibold">
                        One-Time Project Total
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-sm font-bold tabular-nums">
                        {formatMoneyMinor(docData.oneTimeTotalMinor, docData.currency)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          )}

          {/* 2. Recurring Services Table */}
          {docData.recurringItems.length > 0 && (
            <div className="space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Recurring Services (Proposed)
              </h3>
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-x-auto">
                <table className="w-full min-w-[30rem] text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 text-zinc-600 dark:text-zinc-400">
                      <th className="py-2.5 px-4">Service &amp; Start Condition</th>
                      <th className="py-2.5 px-4">Billing Cycle</th>
                      <th className="py-2.5 px-4 text-right w-20">Qty</th>
                      <th className="py-2.5 px-4 text-right w-32">Unit Price</th>
                      <th className="py-2.5 px-4 text-right w-36">Recurring Rate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                    {docData.recurringItems.map((item) => (
                      <tr key={item.id}>
                        <td className="py-3 px-4">
                          <div className="font-medium">{item.description}</div>
                          {item.startConditionNote && (
                            <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                              {item.startConditionNote}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          {item.billingInterval
                            ? formatBillingIntervalLabel(item.billingInterval, false)
                            : 'Annual'}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">
                          {item.quantity}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">
                          {formatMoneyMinor(item.unitPriceMinor, docData.currency)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums">
                          {formatMoneyMinor(item.lineTotalMinor, docData.currency)}{' '}
                          {item.billingInterval
                            ? formatBillingIntervalLabel(item.billingInterval, true)
                            : '/yr'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-900/40">
                      <td colSpan={4} className="py-3 px-4 text-right font-semibold">
                        Recurring Summary (Annualized Estimate:{' '}
                        {formatMoneyMinor(
                          docData.annualizedRecurringEstimateMinor,
                          docData.currency
                        )}
                        /yr)
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-sm font-bold tabular-nums">
                        {formatQuoteRecurringSummary(quote)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          )}

          {/* Tax Handling Statement */}
          {docData.taxHandlingStatement && (
            <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-700 dark:text-zinc-300">
              <span className="font-semibold">Tax Handling: </span>
              <span>{docData.taxHandlingStatement}</span>
            </div>
          )}

          {/* Scope, Exclusions, Payment Terms & Start Conditions */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs">
            {docData.scopeAndDeliverables && (
              <div className="space-y-1">
                <h4 className="font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Scope &amp; Deliverables
                </h4>
                <p className="whitespace-pre-line leading-relaxed text-zinc-700 dark:text-zinc-300">
                  {docData.scopeAndDeliverables}
                </p>
              </div>
            )}
            {docData.exclusions && (
              <div className="space-y-1">
                <h4 className="font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Exclusions &amp; Assumptions
                </h4>
                <p className="whitespace-pre-line leading-relaxed text-zinc-700 dark:text-zinc-300">
                  {docData.exclusions}
                </p>
              </div>
            )}
            {docData.paymentTerms && (
              <div className="space-y-1">
                <h4 className="font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Payment Terms
                </h4>
                <p className="whitespace-pre-line leading-relaxed text-zinc-700 dark:text-zinc-300">
                  {docData.paymentTerms}
                </p>
              </div>
            )}
            {docData.recurringStartConditions && (
              <div className="space-y-1">
                <h4 className="font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Recurring-Service Start Conditions
                </h4>
                <p className="whitespace-pre-line leading-relaxed text-zinc-700 dark:text-zinc-300">
                  {docData.recurringStartConditions}
                </p>
              </div>
            )}
          </div>

          {docData.clientFacingNotes && (
            <div className="space-y-1 text-xs pt-2 border-t border-zinc-200 dark:border-zinc-800">
              <h4 className="font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Additional Notes
              </h4>
              <p className="whitespace-pre-line leading-relaxed text-zinc-700 dark:text-zinc-300">
                {docData.clientFacingNotes}
              </p>
            </div>
          )}

          {/* Recorded Operational Acceptance / Rejection Status Footer */}
          {docData.decisionSummary && (
            <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/50 text-xs space-y-1">
              <div className="font-semibold">
                Recorded Status:{' '}
                {docData.decisionSummary.status === 'accepted' ? 'Accepted' : 'Declined'} on{' '}
                {formatWorkspaceDate(docData.decisionSummary.decisionDate, workspace.dateFormat)}
              </div>
              <div className="text-zinc-600 dark:text-zinc-400">
                Recorded in Yille by {docData.decisionSummary.decisionByName}
                {docData.decisionSummary.decisionReference
                  ? ` · Reference: ${docData.decisionSummary.decisionReference}`
                  : ''}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 7. Reusable Package Template Editor Modal
// ============================================================================
export function PackageTemplateModal({
  workspace,
  serviceCatalogItems = [],
  initialTemplate,
  onClose,
  onSaveTemplate,
}: {
  workspace: Workspace;
  serviceCatalogItems?: ServiceCatalogItem[];
  initialTemplate?: PackageTemplate;
  onClose: () => void;
  onSaveTemplate: (params: {
    existingTemplate?: PackageTemplate;
    data: {
      name: string;
      description: string;
      currency: CurrencyCode;
      defaultValidityDays: number;
      defaultLineItems: QuoteLineItem[];
      defaultTaxHandlingStatement: string;
      defaultScopeAndDeliverables: string;
      defaultExclusions: string;
      defaultPaymentTerms: string;
      defaultRecurringStartConditions: string;
      status: PackageTemplateStatus;
    };
  }) => Promise<PackageTemplate>;
}) {
  const activeCatalogItems = useMemo(
    () => serviceCatalogItems.filter((item) => item.status === 'active'),
    [serviceCatalogItems]
  );
  const [selectedCatalogItemToAdd, setSelectedCatalogItemToAdd] = useState<string>('');
  const [name, setName] = useState(initialTemplate?.name || '');
  const [description, setDescription] = useState(initialTemplate?.description || '');
  const [currency, setCurrency] = useState<CurrencyCode>(
    initialTemplate?.currency || workspace.defaultCurrency
  );
  const [defaultValidityDays, setDefaultValidityDays] = useState(
    initialTemplate?.defaultValidityDays || 30
  );
  const [lineItems, setLineItems] = useState<QuoteLineItem[]>(() =>
    initialTemplate && initialTemplate.defaultLineItems.length > 0
      ? initialTemplate.defaultLineItems.map((li) => normalizeQuoteLineItem(li))
      : [createBlankLineItem('one_time', 1)]
  );
  const [unitPriceInputs, setUnitPriceInputs] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    for (const item of initialTemplate?.defaultLineItems || []) {
      map[item.id] = minorToMajorInput(item.unitPriceMinor);
    }
    return map;
  });
  const [defaultTaxHandlingStatement, setDefaultTaxHandlingStatement] = useState(
    initialTemplate?.defaultTaxHandlingStatement ?? 'Prices exclude applicable VAT (24%).'
  );
  const [defaultScopeAndDeliverables, setDefaultScopeAndDeliverables] = useState(
    initialTemplate?.defaultScopeAndDeliverables ?? ''
  );
  const [defaultExclusions, setDefaultExclusions] = useState(
    initialTemplate?.defaultExclusions ?? ''
  );
  const [defaultPaymentTerms, setDefaultPaymentTerms] = useState(
    initialTemplate?.defaultPaymentTerms ??
      '50% deposit upon acceptance, 50% upon project completion.'
  );
  const [defaultRecurringStartConditions, setDefaultRecurringStartConditions] = useState(
    initialTemplate?.defaultRecurringStartConditions ??
      'Recurring services begin upon project launch or explicit activation.'
  );
  const [status, setStatus] = useState<PackageTemplateStatus>(
    initialTemplate?.status || 'active'
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const normalizedItems = useMemo(
    () =>
      lineItems.map((item) => {
        const rawInput = unitPriceInputs[item.id];
        const unitPriceMinor =
          rawInput !== undefined ? parseAmountToMinor(rawInput) : item.unitPriceMinor;
        return normalizeQuoteLineItem({ ...item, unitPriceMinor });
      }),
    [lineItems, unitPriceInputs]
  );

  const addLineItem = (itemType: QuoteLineItemType) => {
    const next = createBlankLineItem(itemType, lineItems.length + 1);
    setLineItems((prev) => [...prev, next]);
    setUnitPriceInputs((prev) => ({ ...prev, [next.id]: '0.00' }));
  };

  const addCatalogItemToTemplate = (catalogId: string) => {
    const found = activeCatalogItems.find((c) => c.id === catalogId);
    if (!found) return;
    const next = createQuoteLineItemFromCatalogItem(found, { index: lineItems.length + 1 });
    setLineItems((prev) => {
      if (prev.length === 1 && !prev[0].description.trim() && prev[0].unitPriceMinor === 0) {
        return [next];
      }
      return [...prev, next];
    });
    setUnitPriceInputs((prev) => ({
      ...prev,
      [next.id]: minorToMajorInput(next.unitPriceMinor),
    }));
    setSelectedCatalogItemToAdd('');
  };

  const updateLineItem = (id: string, patch: Partial<QuoteLineItem>) => {
    setLineItems((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const merged = { ...item, ...patch };
        if (merged.itemType === 'one_time') {
          delete merged.billingInterval;
        } else {
          merged.billingInterval = merged.billingInterval || 'annual';
          merged.serviceCategory = merged.serviceCategory || 'hosting';
        }
        return normalizeQuoteLineItem(merged);
      })
    );
  };

  const removeLineItem = (id: string) => {
    if (lineItems.length <= 1) return;
    setLineItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Template name is required.');
      return;
    }
    const validItems = normalizedItems.filter((i) => i.description.trim().length > 0);
    if (validItems.length === 0) {
      setError('Add at least one default line item with a description.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onSaveTemplate({
        existingTemplate: initialTemplate,
        data: {
          name: name.trim(),
          description: description.trim(),
          currency,
          defaultValidityDays: Math.max(1, Math.round(Number(defaultValidityDays) || 30)),
          defaultLineItems: validItems,
          defaultTaxHandlingStatement: defaultTaxHandlingStatement.trim(),
          defaultScopeAndDeliverables: defaultScopeAndDeliverables.trim(),
          defaultExclusions: defaultExclusions.trim(),
          defaultPaymentTerms: defaultPaymentTerms.trim(),
          defaultRecurringStartConditions: defaultRecurringStartConditions.trim(),
          status,
        },
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save package template');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell
      title={
        initialTemplate
          ? `Edit Package Template · ${initialTemplate.name}`
          : 'New Package Template'
      }
      subtitle="Create a reusable studio offer template with default one-time items, recurring services, scope, exclusions, and payment terms."
      onClose={onClose}
      maxWidthClass="max-w-4xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 text-xs text-red-600 dark:text-red-300">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
          <div className="sm:col-span-6">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Template Name *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Website Build + Annual Care"
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div className="sm:col-span-3">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Currency *
            </label>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            >
              <option value="EUR">EUR (€)</option>
              <option value="USD">USD ($)</option>
              <option value="GBP">GBP (£)</option>
            </select>
          </div>
          <div className="sm:col-span-3">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Validity (Days)
            </label>
            <input
              type="number"
              min="1"
              step="1"
              value={defaultValidityDays}
              onChange={(e) => setDefaultValidityDays(Number(e.target.value) || 30)}
              className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            Short Description
          </label>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="When to use this package template..."
            className="w-full px-3.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
          />
        </div>

        {/* Template Line Items */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#111114] dark:text-[#F5F5F7] uppercase tracking-wider">
              Default Line Items ({currency})
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {activeCatalogItems.length > 0 && (
                <select
                  aria-label="Add item from Service Catalog to template"
                  value={selectedCatalogItemToAdd}
                  onChange={(e) => {
                    if (e.target.value) addCatalogItemToTemplate(e.target.value);
                  }}
                  className="px-2.5 py-1.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
                >
                  <option value="">+ Add from Catalog...</option>
                  {activeCatalogItems.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name} ({cat.billingType === 'one_time' ? 'One-time' : cat.billingInterval}{' '}
                      · {formatMoneyMinor(cat.defaultPriceMinor, cat.currency)})
                    </option>
                  ))}
                </select>
              )}
              <button
                type="button"
                onClick={() => addLineItem('one_time')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg yille-btn-secondary"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add one-time item</span>
              </button>
              <button
                type="button"
                onClick={() => addLineItem('recurring')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg yille-btn-secondary"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Add recurring service</span>
              </button>
            </div>
          </div>

          {normalizedItems.map((item, idx) => (
            <div
              key={item.id}
              className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] space-y-2.5"
            >
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-start">
                <div className="sm:col-span-2">
                  <select
                    value={item.itemType}
                    onChange={(e) =>
                      updateLineItem(item.id, { itemType: e.target.value as QuoteLineItemType })
                    }
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
                  >
                    <option value="one_time">One-time</option>
                    <option value="recurring">Recurring</option>
                  </select>
                </div>
                <div className="sm:col-span-5">
                  <input
                    type="text"
                    required
                    value={item.description}
                    onChange={(e) => updateLineItem(item.id, { description: e.target.value })}
                    placeholder={`Item #${idx + 1} description`}
                    className="w-full px-3 py-1.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
                  />
                </div>
                <div className="sm:col-span-1">
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={item.quantity}
                    onChange={(e) =>
                      updateLineItem(item.id, {
                        quantity: Math.max(1, Math.round(Number(e.target.value) || 1)),
                      })
                    }
                    className="w-full px-2 py-1.5 text-xs font-mono rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={
                      unitPriceInputs[item.id] !== undefined
                        ? unitPriceInputs[item.id]
                        : minorToMajorInput(item.unitPriceMinor)
                    }
                    onChange={(e) => {
                      const val = e.target.value;
                      setUnitPriceInputs((prev) => ({ ...prev, [item.id]: val }));
                      updateLineItem(item.id, { unitPriceMinor: parseAmountToMinor(val) });
                    }}
                    className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
                  />
                </div>
                <div className="sm:col-span-2 flex items-center justify-between gap-2 pt-1">
                  <span className="text-xs font-mono font-semibold tabular-nums">
                    {formatMoneyMinor(item.lineTotalMinor, currency)}
                  </span>
                  {lineItems.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeLineItem(item.id)}
                      className="p-1 text-zinc-400 hover:text-red-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {item.itemType === 'recurring' && (
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-2 border-t border-[var(--border-subtle)]">
                  <div className="sm:col-span-3">
                    <select
                      value={item.billingInterval || 'annual'}
                      onChange={(e) =>
                        updateLineItem(item.id, {
                          billingInterval: e.target.value as BillingInterval,
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
                    >
                      <option value="monthly">Monthly (/mo)</option>
                      <option value="annual">Annual (/yr)</option>
                      <option value="biennial">Biennial (/2 yr)</option>
                    </select>
                  </div>
                  <div className="sm:col-span-3">
                    <select
                      value={item.serviceCategory || 'hosting'}
                      onChange={(e) =>
                        updateLineItem(item.id, {
                          serviceCategory: e.target.value as ServiceCategory,
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
                    >
                      <option value="hosting">Managed Hosting</option>
                      <option value="support">Care &amp; Support Plan</option>
                      <option value="domain">Domain Registration</option>
                      <option value="license">Software License</option>
                      <option value="custom">Custom Recurring</option>
                    </select>
                  </div>
                  <div className="sm:col-span-6">
                    <input
                      type="text"
                      value={item.startConditionNote || ''}
                      onChange={(e) =>
                        updateLineItem(item.id, { startConditionNote: e.target.value })
                      }
                      placeholder="Start condition (e.g. Starts upon project launch)"
                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
                    />
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Default Scope &amp; Deliverables
            </label>
            <textarea
              rows={2}
              value={defaultScopeAndDeliverables}
              onChange={(e) => setDefaultScopeAndDeliverables(e.target.value)}
              className="w-full px-3.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Default Exclusions
            </label>
            <textarea
              rows={2}
              value={defaultExclusions}
              onChange={(e) => setDefaultExclusions(e.target.value)}
              className="w-full px-3.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Default Payment Terms
            </label>
            <textarea
              rows={2}
              value={defaultPaymentTerms}
              onChange={(e) => setDefaultPaymentTerms(e.target.value)}
              className="w-full px-3.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Default Recurring-Service Start Conditions
            </label>
            <textarea
              rows={2}
              value={defaultRecurringStartConditions}
              onChange={(e) => setDefaultRecurringStartConditions(e.target.value)}
              className="w-full px-3.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
          <div className="sm:col-span-9">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Default Tax Handling Statement
            </label>
            <input
              type="text"
              value={defaultTaxHandlingStatement}
              onChange={(e) => setDefaultTaxHandlingStatement(e.target.value)}
              className="w-full px-3.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div className="sm:col-span-3">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Status
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as PackageTemplateStatus)}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            >
              <option value="active">Active</option>
              <option value="archived">Archived</option>
            </select>
          </div>
        </div>

        <div className="flex justify-end gap-2.5 pt-2">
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
            {submitting ? 'Saving...' : 'Save Package Template'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

// ============================================================================
// 7B. Quote Follow-Up, Manual Communication Log & Linked Task Modal
// ============================================================================
export function QuoteFollowUpModal({
  quote,
  client,
  workspace,
  workspaceMembers,
  communications,
  tasks,
  initialTab = 'followup',
  onClose,
  onSaveFollowUp,
  onRecordCommunication,
  onCreateOrUpdateTask,
  onUpdateDeclineReason,
  onNavigateToTasks,
}: {
  quote: Quote;
  client?: Client;
  workspace: Workspace;
  workspaceMembers: WorkspaceMember[];
  communications: QuoteCommunicationLog[];
  tasks: Task[];
  initialTab?: 'followup' | 'log_contact' | 'history' | 'decline_reason';
  onClose: () => void;
  onSaveFollowUp: (params: {
    action: 'schedule' | 'reschedule' | 'clear' | 'assign_member';
    responsibleMemberUid?: string;
    nextFollowUpDate?: string;
    nextActionNote?: string;
  }) => Promise<void>;
  onRecordCommunication: (params: {
    contactedAt: string;
    channel: QuoteContactChannel;
    summary: string;
    outcome: string;
    nextFollowUpDecision: QuoteFollowUpNextActionDecision;
    rescheduledFollowUpDate?: string;
    nextActionNote?: string;
  }) => Promise<void>;
  onCreateOrUpdateTask: () => Promise<{
    mode: 'create' | 'update_existing';
    task: Task;
    updatedQuote: Quote;
  }>;
  onUpdateDeclineReason: (params: {
    declineReasonCategory: QuoteDeclineReasonCategory | '';
    declineReasonNotes: string;
  }) => Promise<void>;
  onNavigateToTasks?: () => void;
}) {
  const workspaceTodayISO = getWorkspaceTodayISO(workspace.timezone);
  const effectiveStatus = deriveQuoteEffectiveStatus(quote, workspaceTodayISO);
  const isEligibleForFollowUp = isQuoteEligibleForSalesFollowUp(quote, workspaceTodayISO);

  const [activeTab, setActiveTab] = useState<
    'followup' | 'log_contact' | 'history' | 'decline_reason'
  >(initialTab);

  // Follow-up form state
  const [responsibleMemberUid, setResponsibleMemberUid] = useState<string>(
    quote.responsibleMemberUid || ''
  );
  const [nextFollowUpDate, setNextFollowUpDate] = useState<string>(
    quote.nextFollowUpDate || ''
  );
  const [nextActionNote, setNextActionNote] = useState<string>(quote.nextActionNote || '');

  // Manual communication form state
  const [contactDate, setContactDate] = useState<string>(workspaceTodayISO);
  const [contactTime, setContactTime] = useState<string>('10:00');
  const [channel, setChannel] = useState<QuoteContactChannel>('email');
  const [summary, setSummary] = useState<string>('');
  const [outcome, setOutcome] = useState<string>('');
  const [nextFollowUpDecision, setNextFollowUpDecision] =
    useState<QuoteFollowUpNextActionDecision>(
      quote.nextFollowUpDate ? 'keep' : 'reschedule'
    );
  const [commNextFollowUpDate, setCommNextFollowUpDate] = useState<string>(
    addCalendarDays(workspaceTodayISO, 3)
  );
  const [commNextActionNote, setCommNextActionNote] = useState<string>(
    quote.nextActionNote || ''
  );

  // Decline reason form state
  const [declineCategory, setDeclineCategory] = useState<QuoteDeclineReasonCategory | ''>(
    quote.declineReasonCategory || ''
  );
  const [declineNotes, setDeclineNotes] = useState<string>(quote.declineReasonNotes || '');

  const [submitting, setSubmitting] = useState(false);
  const [taskSubmitting, setTaskSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const quoteCommunications = useMemo(
    () =>
      communications
        .filter((c) => c.quoteId === quote.id)
        .sort((a, b) => b.contactedAt.localeCompare(a.contactedAt)),
    [communications, quote.id]
  );

  const linkedTask = useMemo(
    () =>
      tasks.find(
        (t) =>
          (quote.linkedFollowUpTaskId && t.id === quote.linkedFollowUpTaskId) ||
          t.sourceQuoteId === quote.id
      ),
    [tasks, quote.id, quote.linkedFollowUpTaskId]
  );

  const handleSaveFollowUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setFeedback(null);
    try {
      const trimmedDate = nextFollowUpDate.trim();
      const action: 'schedule' | 'reschedule' | 'clear' | 'assign_member' = trimmedDate
        ? quote.nextFollowUpDate
          ? 'reschedule'
          : 'schedule'
        : 'assign_member';
      await onSaveFollowUp({
        action,
        responsibleMemberUid: responsibleMemberUid || '',
        nextFollowUpDate: trimmedDate,
        nextActionNote: nextActionNote.trim(),
      });
      setFeedback('Follow-up schedule saved (commercial quote snapshot unchanged).');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update quote follow-up');
    } finally {
      setSubmitting(false);
    }
  };

  const handleClearFollowUp = async () => {
    setSubmitting(true);
    setError(null);
    setFeedback(null);
    try {
      await onSaveFollowUp({
        action: 'clear',
        responsibleMemberUid: responsibleMemberUid || '',
        nextFollowUpDate: '',
        nextActionNote: '',
      });
      setNextFollowUpDate('');
      setNextActionNote('');
      setFeedback('Cleared scheduled follow-up.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to clear quote follow-up');
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickScheduleDays = (daysFromToday: number) => {
    setNextFollowUpDate(addCalendarDays(workspaceTodayISO, daysFromToday));
  };

  const handleRecordCommSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setFeedback(null);
    try {
      const isoDateTime = `${contactDate}T${contactTime || '10:00'}:00.000Z`;
      await onRecordCommunication({
        contactedAt: isoDateTime,
        channel,
        summary,
        outcome,
        nextFollowUpDecision,
        rescheduledFollowUpDate:
          nextFollowUpDecision === 'reschedule' ? commNextFollowUpDate : undefined,
        nextActionNote:
          nextFollowUpDecision === 'reschedule' ? commNextActionNote : undefined,
      });
      if (nextFollowUpDecision === 'reschedule') {
        setNextFollowUpDate(commNextFollowUpDate);
        setNextActionNote(commNextActionNote);
      } else if (nextFollowUpDecision === 'clear') {
        setNextFollowUpDate('');
        setNextActionNote('');
      }
      setSummary('');
      setOutcome('');
      setFeedback('Recorded manual communication entry.');
      setActiveTab('history');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record communication');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSyncTask = async () => {
    setTaskSubmitting(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await onCreateOrUpdateTask();
      setFeedback(
        res.mode === 'update_existing'
          ? `Updated linked task "${res.task.title}".`
          : `Created linked task "${res.task.title}".`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to sync follow-up task');
    } finally {
      setTaskSubmitting(false);
    }
  };

  const handleSaveDeclineReasonSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setFeedback(null);
    try {
      await onUpdateDeclineReason({
        declineReasonCategory: declineCategory ? declineCategory : '',
        declineReasonNotes: declineNotes.trim(),
      });
      setFeedback('Updated internal decline reason.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update decline reason');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell
      title={`Quote Follow-Up & Communication · ${quote.quoteNumber}`}
      subtitle={`${client?.name || quote.clientSnapshot?.name || 'Client'} · ${quote.title} (Internal studio operational record — never alters client-facing quote snapshot or revision)`}
      onClose={onClose}
    >
      <div className="space-y-4">
        {/* Status & Eligibility Banner */}
        <div className="p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <QuoteStatusLabel status={effectiveStatus} />
            <span className="text-zinc-500">·</span>
            <span className="text-zinc-600 dark:text-zinc-300">
              Workspace today ({workspace.timezone || 'UTC'}):{' '}
              <strong className="font-mono">{workspaceTodayISO}</strong>
            </span>
            {quote.lastContactDate && (
              <>
                <span className="text-zinc-500">·</span>
                <span className="text-zinc-600 dark:text-zinc-300">
                  Last contact:{' '}
                  <strong className="font-mono">
                    {formatWorkspaceDate(quote.lastContactDate, workspace.dateFormat)}
                  </strong>
                  {quote.lastContactChannel
                    ? ` (${formatQuoteContactChannelLabel(quote.lastContactChannel)})`
                    : ''}
                </span>
              </>
            )}
          </div>
          {!isEligibleForFollowUp && (
            <span className="text-[11px] font-medium text-amber-700 dark:text-amber-400">
              {!quote.isCurrentRevision
                ? 'Superseded revision — excluded from active sales reminders'
                : effectiveStatus === 'draft'
                ? 'Draft quote — mark sent to enter active follow-up queue'
                : `Closed (${effectiveStatus}) — excluded from routine follow-up reminders`}
            </span>
          )}
        </div>

        {/* Modal Sub-navigation */}
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl liquid-glass-control">
          <button
            type="button"
            onClick={() => setActiveTab('followup')}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all ${
              activeTab === 'followup'
                ? 'bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] shadow-xs'
                : 'text-zinc-600 dark:text-zinc-400'
            }`}
          >
            Schedule &amp; Owner
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('log_contact')}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all ${
              activeTab === 'log_contact'
                ? 'bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] shadow-xs'
                : 'text-zinc-600 dark:text-zinc-400'
            }`}
          >
            Record Contact
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all ${
              activeTab === 'history'
                ? 'bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] shadow-xs'
                : 'text-zinc-600 dark:text-zinc-400'
            }`}
          >
            Contact History ({quoteCommunications.length})
          </button>
          {quote.status === 'declined' && (
            <button
              type="button"
              onClick={() => setActiveTab('decline_reason')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all ${
                activeTab === 'decline_reason'
                  ? 'bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              Decline Reason
            </button>
          )}
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 text-xs text-red-600 dark:text-red-300">
            {error}
          </div>
        )}
        {feedback && (
          <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900/60 text-xs text-emerald-700 dark:text-emerald-300">
            {feedback}
          </div>
        )}

        {/* TAB 1: SCHEDULE & OWNER */}
        {activeTab === 'followup' && (
          <form onSubmit={handleSaveFollowUpSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Responsible Studio Member
                </label>
                <select
                  value={responsibleMemberUid}
                  onChange={(e) => setResponsibleMemberUid(e.target.value)}
                  aria-label="Responsible studio member"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                >
                  <option value="">Unassigned (visible to all studio members)</option>
                  {workspaceMembers.map((m) => (
                    <option key={m.userId} value={m.userId}>
                      {m.displayName || m.email} ({m.role})
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-zinc-500 mt-1">
                  Unassigned quotes remain visible in studio follow-up filters and studio-wide notifications.
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Next Follow-Up Date
                </label>
                <input
                  type="date"
                  value={nextFollowUpDate}
                  onChange={(e) => setNextFollowUpDate(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                />
                <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                  <span className="text-[11px] text-zinc-500">Quick set:</span>
                  <button
                    type="button"
                    onClick={() => handleQuickScheduleDays(0)}
                    className="px-2 py-0.5 text-[11px] rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] hover:bg-zinc-200/50 dark:hover:bg-zinc-800"
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    onClick={() => handleQuickScheduleDays(2)}
                    className="px-2 py-0.5 text-[11px] rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] hover:bg-zinc-200/50 dark:hover:bg-zinc-800"
                  >
                    +2 days
                  </button>
                  <button
                    type="button"
                    onClick={() => handleQuickScheduleDays(7)}
                    className="px-2 py-0.5 text-[11px] rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] hover:bg-zinc-200/50 dark:hover:bg-zinc-800"
                  >
                    +7 days
                  </button>
                  {nextFollowUpDate && (
                    <button
                      type="button"
                      onClick={() => setNextFollowUpDate('')}
                      className="px-2 py-0.5 text-[11px] text-red-600 dark:text-red-400 hover:underline"
                    >
                      Clear date
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Next Action / Follow-Up Note (Internal)
              </label>
              <textarea
                rows={2}
                value={nextActionNote}
                onChange={(e) => setNextActionNote(e.target.value)}
                placeholder="e.g. Check in on stakeholder feedback regarding Phase 1 scope"
                className="w-full px-3.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              />
            </div>

            {/* Tasks Integration Panel */}
            <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-[#111114] dark:text-[#F5F5F7] flex items-center gap-1.5">
                    <CheckSquare className="w-3.5 h-3.5 text-zinc-500" />
                    <span>Tasks Integration (Optional)</span>
                  </div>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Quote follow-up fields remain the source of truth. Completing a linked task does not mark the quote accepted, clear future follow-ups, or record client contact.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={taskSubmitting || (!nextFollowUpDate && !quote.nextFollowUpDate)}
                    onClick={handleSyncTask}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg yille-btn-secondary disabled:opacity-50"
                  >
                    {taskSubmitting
                      ? 'Syncing...'
                      : linkedTask && linkedTask.status !== 'done'
                      ? 'Update Linked Task'
                      : 'Create Linked Task'}
                  </button>
                  {linkedTask && onNavigateToTasks && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onNavigateToTasks();
                      }}
                      className="text-xs font-medium text-[var(--yille-link)] hover:underline"
                    >
                      View in Tasks
                    </button>
                  )}
                </div>
              </div>
              {linkedTask && (
                <div className="text-[11px] text-zinc-600 dark:text-zinc-300 pt-1 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Linked task: <strong>{linkedTask.title}</strong> · Status:{' '}
                    <span className="font-mono uppercase">{linkedTask.status}</span> · Due:{' '}
                    <span className="font-mono">{linkedTask.dueDate}</span>
                  </span>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              {quote.nextFollowUpDate || quote.nextActionNote ? (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleClearFollowUp}
                  className="px-3 py-2 text-xs font-medium text-red-600 dark:text-red-400 hover:underline disabled:opacity-50"
                >
                  Clear follow-up schedule
                </button>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-medium rounded-lg yille-btn-secondary"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 text-xs font-medium rounded-lg yille-btn-primary disabled:opacity-50"
                >
                  {submitting
                    ? 'Saving...'
                    : quote.nextFollowUpDate
                    ? 'Update / Reschedule Follow-Up'
                    : 'Schedule Follow-Up'}
                </button>
              </div>
            </div>
          </form>
        )}

        {/* TAB 2: RECORD MANUAL CONTACT */}
        {activeTab === 'log_contact' && (
          <form onSubmit={handleRecordCommSubmit} className="space-y-4">
            <div className="p-3 rounded-lg border border-blue-200 dark:border-blue-900/60 bg-blue-50/70 dark:bg-blue-950/30 text-[11px] text-blue-900 dark:text-blue-200">
              <strong>Manual Interaction Log:</strong> Entries recorded here are internal studio logs of interactions you completed outside Yillee. Yillee does not send emails, track email opens, or place calls automatically.
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Contact Date *
                </label>
                <input
                  type="date"
                  required
                  value={contactDate}
                  onChange={(e) => setContactDate(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Time *
                </label>
                <input
                  type="time"
                  required
                  value={contactTime}
                  onChange={(e) => setContactTime(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Channel *
                </label>
                <select
                  value={channel}
                  onChange={(e) => setChannel(e.target.value as QuoteContactChannel)}
                  aria-label="Communication channel"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                >
                  <option value="email">Email</option>
                  <option value="phone">Phone</option>
                  <option value="meeting">Meeting</option>
                  <option value="other">Other</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Short Summary *
              </label>
              <input
                type="text"
                required
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="e.g. Followed up by phone on Q3 launch timeline and payment milestones"
                className="w-full px-3.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Outcome / Client Response *
              </label>
              <textarea
                rows={2}
                required
                value={outcome}
                onChange={(e) => setOutcome(e.target.value)}
                placeholder="e.g. Client reviewing with finance partner on Thursday; asked us to check back Friday."
                className="w-full px-3.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              />
            </div>

            {/* Explicit Next Follow-Up Disposition */}
            <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] space-y-3">
              <div className="text-xs font-semibold text-[#111114] dark:text-[#F5F5F7]">
                What should happen to the next follow-up schedule? *
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <label
                  className={`p-2.5 rounded-lg border text-xs cursor-pointer flex items-start gap-2 ${
                    nextFollowUpDecision === 'keep'
                      ? 'border-blue-500 bg-blue-500/10 font-medium'
                      : 'border-[var(--border-subtle)] bg-[var(--surface-solid)]'
                  }`}
                >
                  <input
                    type="radio"
                    name="nextFollowUpDecision"
                    checked={nextFollowUpDecision === 'keep'}
                    onChange={() => setNextFollowUpDecision('keep')}
                    className="mt-0.5"
                  />
                  <div>
                    <div>Keep current</div>
                    <div className="text-[11px] text-zinc-500">
                      {quote.nextFollowUpDate
                        ? `Keep ${quote.nextFollowUpDate}`
                        : 'Leave unscheduled'}
                    </div>
                  </div>
                </label>

                <label
                  className={`p-2.5 rounded-lg border text-xs cursor-pointer flex items-start gap-2 ${
                    nextFollowUpDecision === 'reschedule'
                      ? 'border-blue-500 bg-blue-500/10 font-medium'
                      : 'border-[var(--border-subtle)] bg-[var(--surface-solid)]'
                  }`}
                >
                  <input
                    type="radio"
                    name="nextFollowUpDecision"
                    checked={nextFollowUpDecision === 'reschedule'}
                    onChange={() => setNextFollowUpDecision('reschedule')}
                    className="mt-0.5"
                  />
                  <div>
                    <div>Set / Reschedule</div>
                    <div className="text-[11px] text-zinc-500">Pick a new follow-up date</div>
                  </div>
                </label>

                <label
                  className={`p-2.5 rounded-lg border text-xs cursor-pointer flex items-start gap-2 ${
                    nextFollowUpDecision === 'clear'
                      ? 'border-blue-500 bg-blue-500/10 font-medium'
                      : 'border-[var(--border-subtle)] bg-[var(--surface-solid)]'
                  }`}
                >
                  <input
                    type="radio"
                    name="nextFollowUpDecision"
                    checked={nextFollowUpDecision === 'clear'}
                    onChange={() => setNextFollowUpDecision('clear')}
                    className="mt-0.5"
                  />
                  <div>
                    <div>Clear follow-up</div>
                    <div className="text-[11px] text-zinc-500">No further follow-up date</div>
                  </div>
                </label>
              </div>

              {nextFollowUpDecision === 'reschedule' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      New Follow-Up Date *
                    </label>
                    <input
                      type="date"
                      required
                      value={commNextFollowUpDate}
                      onChange={(e) => setCommNextFollowUpDate(e.target.value)}
                      className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Updated Next Action Note
                    </label>
                    <input
                      type="text"
                      value={commNextActionNote}
                      onChange={(e) => setCommNextActionNote(e.target.value)}
                      placeholder="Optional note for next follow-up"
                      className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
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
                {submitting ? 'Recording...' : 'Record Manual Contact'}
              </button>
            </div>
          </form>
        )}

        {/* TAB 3: MANUAL COMMUNICATION HISTORY */}
        {activeTab === 'history' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs text-zinc-600 dark:text-zinc-400">
                Internal studio log of manually recorded client communications. Hidden from Client Portal users.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('log_contact')}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-lg yille-btn-primary"
              >
                <Plus className="w-3 h-3" />
                <span>Record contact</span>
              </button>
            </div>

            {quoteCommunications.length === 0 ? (
              <div className="p-6 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-center space-y-2">
                <p className="text-xs font-medium text-[#111114] dark:text-[#F5F5F7]">
                  No communication entries recorded for {quote.quoteNumber} yet.
                </p>
                <p className="text-[11px] text-zinc-500">
                  Yillee never invents previous contact history. Record an email, phone call, or meeting when it happens.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)]">
                {quoteCommunications.map((entry) => (
                  <div key={entry.id} className="p-3.5 space-y-1.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-[#111114] dark:text-[#F5F5F7]">
                          {formatQuoteContactChannelLabel(entry.channel)}
                        </span>
                        <span className="font-mono text-[11px] text-zinc-500">
                          {formatWorkspaceDate(entry.contactDate, workspace.dateFormat)}{' '}
                          {entry.contactedAt.slice(11, 16)}
                        </span>
                        <span className="px-1.5 py-0.5 text-[10px] font-mono rounded border border-[var(--border-subtle)] text-zinc-600 dark:text-zinc-400">
                          Manual log
                        </span>
                      </div>
                      <span className="text-[11px] text-zinc-500">
                        Logged by {entry.actorName}
                      </span>
                    </div>
                    <div className="font-medium text-[#111114] dark:text-[#F5F5F7]">
                      {entry.summary}
                    </div>
                    {entry.outcome && (
                      <div className="text-zinc-600 dark:text-zinc-300">
                        <span className="text-zinc-500">Outcome:</span> {entry.outcome}
                      </div>
                    )}
                    <div className="text-[11px] text-zinc-500">
                      Follow-up disposition: <span className="font-mono">{entry.nextFollowUpDecision}</span>
                      {entry.nextFollowUpDateAfter
                        ? ` → Next follow-up: ${entry.nextFollowUpDateAfter}`
                        : ' → No follow-up scheduled'}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 4: DECLINE REASON */}
        {activeTab === 'decline_reason' && quote.status === 'declined' && (
          <form onSubmit={handleSaveDeclineReasonSubmit} className="space-y-4">
            {quote.decisionReference && (
              <div className="p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] space-y-1">
                <div className="text-[11px] font-semibold text-zinc-500 uppercase">
                  Recorded Decision / Client Wording (Preserved Separately)
                </div>
                <p className="text-xs text-[#111114] dark:text-[#F5F5F7]">
                  {quote.decisionReference}
                </p>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Studio Decline Category (Optional)
              </label>
              <select
                value={declineCategory}
                onChange={(e) =>
                  setDeclineCategory(e.target.value as QuoteDeclineReasonCategory | '')
                }
                aria-label="Studio decline category"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              >
                <option value="">Not specified</option>
                {QUOTE_DECLINE_REASON_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Internal Studio Decline Notes (Optional)
              </label>
              <textarea
                rows={3}
                value={declineNotes}
                onChange={(e) => setDeclineNotes(e.target.value)}
                placeholder="Internal studio notes on why the quote was lost..."
                className="w-full px-3.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium rounded-lg yille-btn-secondary"
              >
                Close
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 text-xs font-medium rounded-lg yille-btn-primary disabled:opacity-50"
              >
                {submitting ? 'Saving...' : 'Save Decline Reason'}
              </button>
            </div>
          </form>
        )}
      </div>
    </ModalShell>
  );
}

// ============================================================================
// 8. Main Quotes & Reusable Package Templates View
// ============================================================================
export function QuotesAndTemplatesView({
  workspace,
  clients,
  quotes,
  packageTemplates,
  serviceCatalogItems = [],
  projects,
  services,
  charges,
  workspaceMembers = [],
  quoteCommunications = [],
  tasks = [],
  currentUserUid,
  onOpenNewClient,
  onSelectClient,
  onNavigateToSection,
  onOpenChangeRequest,
  onOpenNewQuote,
  onOpenEditQuote,
  onOpenPreviewQuote,
  onMarkQuoteSent,
  onRecordQuoteDecision,
  onCreateQuoteRevision,
  onDuplicateQuote,
  onDeleteDraftQuote,
  onConvertAcceptedQuote,
  onUpdateQuoteInternalNotes,
  onUpdateQuoteFollowUp,
  onRecordQuoteCommunication,
  onCreateOrUpdateFollowUpTask,
  onUpdateQuoteDeclineReason,
  onSavePackageTemplate,
  onUseTemplateInNewQuote,
}: {
  workspace: Workspace;
  clients: Client[];
  quotes: Quote[];
  packageTemplates: PackageTemplate[];
  serviceCatalogItems?: ServiceCatalogItem[];
  projects: Project[];
  services: Service[];
  charges: Charge[];
  workspaceMembers?: WorkspaceMember[];
  quoteCommunications?: QuoteCommunicationLog[];
  tasks?: Task[];
  currentUserUid?: string;
  onOpenNewClient: () => void;
  onSelectClient: (clientId: string) => void;
  onNavigateToSection: (section: 'projects' | 'services' | 'billing' | 'tasks') => void;
  onOpenChangeRequest?: (changeRequestId: string) => void;
  onOpenNewQuote: () => void;
  onOpenEditQuote: (quote: Quote) => void;
  onOpenPreviewQuote: (quote: Quote) => void;
  onMarkQuoteSent: (quote: Quote) => Promise<void>;
  onRecordQuoteDecision: (
    quote: Quote,
    data: {
      decision: 'accepted' | 'declined';
      decisionDateISO: string;
      decisionReference: string;
      declineReasonCategory?: QuoteDeclineReasonCategory | null;
      declineReasonNotes?: string | null;
    }
  ) => Promise<void>;
  onCreateQuoteRevision: (quote: Quote) => Promise<Quote>;
  onDuplicateQuote: (quote: Quote) => Promise<Quote>;
  onDeleteDraftQuote: (quote: Quote) => Promise<void>;
  onConvertAcceptedQuote: (
    quote: Quote,
    params: {
      projectMode: 'create' | 'link' | 'none';
      linkedProject?: Project;
      newProjectInput?: {
        name: string;
        projectType: ProjectType;
        description: string;
        startDate: string;
        targetDate: string;
        agreedFeeMinor: number;
        notes?: string;
      };
      serviceInputs: QuoteConversionServiceInput[];
      initialChargeInput?: {
        create: boolean;
        description: string;
        amountMinor: number;
        issueDate: string;
        dueDate: string;
      };
    }
  ) => Promise<void>;
  onUpdateQuoteInternalNotes: (quote: Quote, internalNotes: string) => Promise<void>;
  onUpdateQuoteFollowUp?: (
    quote: Quote,
    params: {
      action: 'schedule' | 'reschedule' | 'clear' | 'assign_member';
      responsibleMemberUid?: string;
      nextFollowUpDate?: string;
      nextActionNote?: string;
    }
  ) => Promise<void>;
  onRecordQuoteCommunication?: (
    quote: Quote,
    params: {
      contactedAt: string;
      channel: QuoteContactChannel;
      summary: string;
      outcome: string;
      nextFollowUpDecision: QuoteFollowUpNextActionDecision;
      rescheduledFollowUpDate?: string;
      nextActionNote?: string;
    }
  ) => Promise<void>;
  onCreateOrUpdateFollowUpTask?: (
    quote: Quote
  ) => Promise<{
    mode: 'create' | 'update_existing';
    task: Task;
    updatedQuote: Quote;
  }>;
  onUpdateQuoteDeclineReason?: (
    quote: Quote,
    params: {
      declineReasonCategory: QuoteDeclineReasonCategory | '';
      declineReasonNotes: string;
    }
  ) => Promise<void>;
  onSavePackageTemplate: (params: {
    existingTemplate?: PackageTemplate;
    data: {
      name: string;
      description: string;
      currency: CurrencyCode;
      defaultValidityDays: number;
      defaultLineItems: QuoteLineItem[];
      defaultTaxHandlingStatement: string;
      defaultScopeAndDeliverables: string;
      defaultExclusions: string;
      defaultPaymentTerms: string;
      defaultRecurringStartConditions: string;
      status: PackageTemplateStatus;
    };
  }) => Promise<PackageTemplate>;
  onUseTemplateInNewQuote: (template: PackageTemplate) => void;
}) {
  const [subTab, setSubTab] = useState<'quotes' | 'templates'>(() => {
    if (typeof window !== 'undefined' && window.location.hash.includes('templates')) {
      return 'templates';
    }
    return 'quotes';
  });

  const [viewMode, setViewMode] = useState<'list' | 'board'>('list');
  const [statusFilter, setStatusFilter] = useState<'all' | QuoteStatus>('all');
  const [clientFilter, setClientFilter] = useState<string>('all');
  const [responsibleFilter, setResponsibleFilter] = useState<string>('all');
  const [myQuotesOnly, setMyQuotesOnly] = useState<boolean>(false);
  const [followUpFilter, setFollowUpFilter] = useState<
    'all' | 'due_today' | 'overdue' | 'awaiting_no_followup'
  >('all');
  const [showSuperseded, setShowSuperseded] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState('');

  const [templateStatusFilter, setTemplateStatusFilter] = useState<
    'active' | 'archived' | 'all'
  >('active');

  const [markSentQuote, setMarkSentQuote] = useState<Quote | null>(null);
  const [decisionModalState, setDecisionModalState] = useState<{
    quote: Quote;
    defaultDecision: 'accepted' | 'declined';
  } | null>(null);
  const [convertModalQuote, setConvertModalQuote] = useState<Quote | null>(null);
  const [internalNotesQuote, setInternalNotesQuote] = useState<Quote | null>(null);
  const [followUpModalState, setFollowUpModalState] = useState<{
    quoteId: string;
    initialTab?: 'followup' | 'log_contact' | 'history' | 'decline_reason';
  } | null>(null);
  const [templateModalState, setTemplateModalState] = useState<{
    open: boolean;
    template?: PackageTemplate;
  }>({ open: false });

  const workspaceTodayISO = useMemo(
    () => getWorkspaceTodayISO(workspace.timezone),
    [workspace.timezone]
  );
  const clientMap = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);
  const memberMap = useMemo(
    () => new Map(workspaceMembers.map((m) => [m.userId, m])),
    [workspaceMembers]
  );

  const salesSummary = useMemo(
    () => computeQuotesSalesSummary(quotes, workspaceTodayISO),
    [quotes, workspaceTodayISO]
  );

  const filteredQuotes = useMemo(() => {
    const baseFiltered = filterQuotesForStudioView(quotes, {
      workspaceTodayISO,
      statusFilter,
      clientFilter,
      responsibleFilter: myQuotesOnly ? 'my_quotes' : responsibleFilter,
      currentUserUid,
      followUpFilter,
      showSuperseded,
      searchQuery: '',
    });

    if (!searchQuery.trim()) return baseFiltered;
    const token = searchQuery.trim().toLowerCase();
    return baseFiltered.filter((q) => {
      const clientName = (
        q.clientSnapshot?.name ||
        clientMap.get(q.clientId)?.name ||
        ''
      ).toLowerCase();
      return (
        q.quoteNumber.toLowerCase().includes(token) ||
        q.title.toLowerCase().includes(token) ||
        clientName.includes(token) ||
        (q.responsibleMemberName || '').toLowerCase().includes(token) ||
        (q.nextActionNote || '').toLowerCase().includes(token)
      );
    });
  }, [
    quotes,
    workspaceTodayISO,
    statusFilter,
    clientFilter,
    responsibleFilter,
    myQuotesOnly,
    currentUserUid,
    followUpFilter,
    showSuperseded,
    searchQuery,
    clientMap,
  ]);

  const filteredTemplates = useMemo(() => {
    return packageTemplates.filter((t) => {
      if (templateStatusFilter !== 'all' && t.status !== templateStatusFilter) return false;
      return true;
    });
  }, [packageTemplates, templateStatusFilter]);

  const activeFollowUpQuote = useMemo(
    () =>
      followUpModalState
        ? quotes.find((q) => q.id === followUpModalState.quoteId) || null
        : null,
    [quotes, followUpModalState]
  );

  const renderFollowUpBadge = (quote: Quote) => {
    const followUp = deriveQuoteFollowUpState(quote, workspaceTodayISO);
    if (followUp.state === 'overdue') {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-600 dark:text-red-400">
          <AlertCircle className="w-3 h-3" />
          <span>Overdue ({formatWorkspaceDate(quote.nextFollowUpDate!, workspace.dateFormat)})</span>
        </span>
      );
    }
    if (followUp.state === 'due_today') {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-400">
          <Clock className="w-3 h-3" />
          <span>Due today ({formatWorkspaceDate(quote.nextFollowUpDate!, workspace.dateFormat)})</span>
        </span>
      );
    }
    if (followUp.state === 'scheduled') {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
          <CalendarClock className="w-3 h-3" />
          <span>{formatWorkspaceDate(quote.nextFollowUpDate!, workspace.dateFormat)}</span>
        </span>
      );
    }
    if (followUp.state === 'awaiting_no_followup') {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 dark:text-amber-400">
          <span>No follow-up scheduled</span>
        </span>
      );
    }
    if (quote.nextFollowUpDate) {
      return (
        <span className="text-[11px] text-zinc-400 font-mono">
          {formatWorkspaceDate(quote.nextFollowUpDate, workspace.dateFormat)} (closed)
        </span>
      );
    }
    return <span className="text-[11px] text-zinc-400">—</span>;
  };

  return (
    <div className="space-y-5">
      {/* Page Header & Sub-Navigation Toggle */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="yille-page-title text-[#111114] dark:text-[#F5F5F7]">
            {subTab === 'quotes' ? 'Quotes' : 'Package Templates'}
          </h2>
          <p className="text-xs text-zinc-600 dark:text-zinc-400">
            {subTab === 'quotes'
              ? 'Prepare commercial offers, track studio follow-ups, and review prospective pipeline.'
              : 'Reusable studio offer templates for faster, consistent quote preparation.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div
            className="flex items-center gap-1 p-1 rounded-xl liquid-glass-control max-w-full overflow-x-auto scrollbar-none"
            role="tablist"
            aria-label="Quotes and Package Templates views"
          >
            <button
              type="button"
              role="tab"
              aria-selected={subTab === 'quotes'}
              onClick={() => setSubTab('quotes')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-all ${
                subTab === 'quotes'
                  ? 'bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-[#111114] dark:hover:text-[#F5F5F7]'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Quotes ({quotes.filter((q) => q.isCurrentRevision).length})</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={subTab === 'templates'}
              onClick={() => setSubTab('templates')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-all ${
                subTab === 'templates'
                  ? 'bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-[#111114] dark:hover:text-[#F5F5F7]'
              }`}
            >
              <Package className="w-3.5 h-3.5" />
              <span>
                Templates ({packageTemplates.filter((t) => t.status === 'active').length})
              </span>
            </button>
          </div>

          {subTab === 'quotes' ? (
            <button
              type="button"
              onClick={clients.length === 0 ? onOpenNewClient : onOpenNewQuote}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg yille-btn-primary whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{clients.length === 0 ? 'Add Client First' : 'New Quote'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setTemplateModalState({ open: true })}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg yille-btn-primary whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Package Template</span>
            </button>
          )}
        </div>
      </div>

      {/* ================================================================= */}
      {/* TAB 1: QUOTES LIST, KANBAN BOARD & FOLLOW-UP WORKFLOW             */}
      {/* ================================================================= */}
      {subTab === 'quotes' && (
        <>
          {/* Lightweight Sales & Follow-Up Summary Strip */}
          {quotes.length > 0 && (
            <div className="rounded-xl yille-solid-card p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-[#111114] dark:text-[#F5F5F7]">
                    Sales &amp; Follow-Up Visibility
                  </span>
                  <span className="text-[11px] text-zinc-500">
                    ({workspace.timezone || 'UTC'} · {workspaceTodayISO})
                  </span>
                </div>
                <span className="text-[11px] text-zinc-500">
                  Prospective open Sent quote pipeline only — not billed revenue or cash received
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter('sent');
                    setFollowUpFilter('all');
                  }}
                  className="p-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-left hover:border-zinc-400 transition-colors"
                >
                  <div className="text-[11px] text-zinc-500">Current Sent Quotes</div>
                  <div className="text-lg font-semibold font-mono tabular-nums text-[#111114] dark:text-[#F5F5F7] mt-0.5">
                    {salesSummary.currentSentQuotesCount}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter('all');
                    setFollowUpFilter(
                      followUpFilter === 'due_today' ? 'all' : 'due_today'
                    );
                  }}
                  className={`p-3 rounded-lg border text-left transition-colors ${
                    followUpFilter === 'due_today'
                      ? 'border-amber-500 bg-amber-500/10'
                      : 'border-[var(--border-subtle)] bg-[var(--surface-elevated)] hover:border-zinc-400'
                  }`}
                >
                  <div className="text-[11px] text-zinc-500">Follow-Ups Due Today</div>
                  <div className="text-lg font-semibold font-mono tabular-nums text-amber-700 dark:text-amber-400 mt-0.5">
                    {salesSummary.followUpsDueTodayCount}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter('all');
                    setFollowUpFilter(followUpFilter === 'overdue' ? 'all' : 'overdue');
                  }}
                  className={`p-3 rounded-lg border text-left transition-colors ${
                    followUpFilter === 'overdue'
                      ? 'border-red-500 bg-red-500/10'
                      : 'border-[var(--border-subtle)] bg-[var(--surface-elevated)] hover:border-zinc-400'
                  }`}
                >
                  <div className="text-[11px] text-zinc-500">Overdue Follow-Ups</div>
                  <div className="text-lg font-semibold font-mono tabular-nums text-red-600 dark:text-red-400 mt-0.5">
                    {salesSummary.overdueFollowUpsCount}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter('all');
                    setFollowUpFilter(
                      followUpFilter === 'awaiting_no_followup'
                        ? 'all'
                        : 'awaiting_no_followup'
                    );
                  }}
                  className={`p-3 rounded-lg border text-left transition-colors ${
                    followUpFilter === 'awaiting_no_followup'
                      ? 'border-amber-500 bg-amber-500/10'
                      : 'border-[var(--border-subtle)] bg-[var(--surface-elevated)] hover:border-zinc-400'
                  }`}
                >
                  <div className="text-[11px] text-zinc-500">
                    Awaiting Response · No Follow-Up
                  </div>
                  <div className="text-lg font-semibold font-mono tabular-nums text-[#111114] dark:text-[#F5F5F7] mt-0.5">
                    {salesSummary.awaitingResponseNoFollowUpCount}
                  </div>
                </button>
              </div>

              {/* Per-Currency Separated Prospective Pipeline */}
              {salesSummary.pipelineByCurrency.length > 0 && (
                <div className="pt-2 border-t border-[var(--border-subtle)] flex flex-wrap items-center gap-4 text-xs">
                  <span className="text-[11px] font-medium text-zinc-500">
                    Prospective Sent Pipeline (current revisions, separated by currency &amp; interval):
                  </span>
                  {salesSummary.pipelineByCurrency.map((bucket) => {
                    const recurringParts: string[] = [];
                    if (bucket.recurringMonthlyMinor > 0) {
                      recurringParts.push(
                        `${formatMoneyMinor(bucket.recurringMonthlyMinor, bucket.currency)}/mo`
                      );
                    }
                    if (bucket.recurringAnnualMinor > 0) {
                      recurringParts.push(
                        `${formatMoneyMinor(bucket.recurringAnnualMinor, bucket.currency)}/yr`
                      );
                    }
                    if (bucket.recurringBiennialMinor > 0) {
                      recurringParts.push(
                        `${formatMoneyMinor(bucket.recurringBiennialMinor, bucket.currency)}/2yr`
                      );
                    }
                    return (
                      <div
                        key={bucket.currency}
                        className="inline-flex flex-wrap items-center gap-2 px-2.5 py-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] font-mono text-[11px]"
                      >
                        <span className="font-semibold text-[#111114] dark:text-[#F5F5F7]">
                          {bucket.currency} ({bucket.sentQuotesCount}):
                        </span>
                        <span>
                          One-time {formatMoneyMinor(bucket.oneTimeTotalMinor, bucket.currency)}
                        </span>
                        {recurringParts.length > 0 && (
                          <>
                            <span className="text-zinc-400">·</span>
                            <span>Recurring {recurringParts.join(' + ')}</span>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Filter & View Switcher Bar */}
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {/* Status Filter */}
                <div className="flex items-center gap-1 p-1 rounded-xl liquid-glass-control overflow-x-auto">
                  {(
                    [
                      { id: 'all', label: 'All' },
                      { id: 'draft', label: 'Draft' },
                      { id: 'sent', label: 'Sent' },
                      { id: 'accepted', label: 'Accepted' },
                      { id: 'declined', label: 'Declined' },
                      { id: 'expired', label: 'Expired' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setStatusFilter(tab.id)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-lg transition-all whitespace-nowrap shrink-0 ${
                        statusFilter === tab.id
                          ? 'bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] shadow-xs'
                          : 'text-zinc-600 dark:text-zinc-400 hover:text-[#111114] dark:hover:text-[#F5F5F7]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {/* Follow-Up Queue Filter */}
                <select
                  value={followUpFilter}
                  onChange={(e) =>
                    setFollowUpFilter(
                      e.target.value as
                        | 'all'
                        | 'due_today'
                        | 'overdue'
                        | 'awaiting_no_followup'
                    )
                  }
                  aria-label="Filter quotes by follow-up status"
                  className="px-3 py-1.5 text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
                >
                  <option value="all">All follow-up states</option>
                  <option value="due_today">Follow-up due today</option>
                  <option value="overdue">Follow-up overdue</option>
                  <option value="awaiting_no_followup">
                    Awaiting response with no follow-up scheduled
                  </option>
                </select>

                {/* Responsible Member Filter */}
                <select
                  value={responsibleFilter}
                  onChange={(e) => setResponsibleFilter(e.target.value)}
                  aria-label="Filter quotes by responsible member"
                  className="px-3 py-1.5 text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
                >
                  <option value="all">All responsible members</option>
                  <option value="unassigned">Unassigned</option>
                  {workspaceMembers.map((m) => (
                    <option key={m.userId} value={m.userId}>
                      {m.displayName || m.email}
                    </option>
                  ))}
                </select>

                {/* My Quotes Toggle */}
                {currentUserUid && (
                  <button
                    type="button"
                    aria-pressed={myQuotesOnly}
                    onClick={() => setMyQuotesOnly((prev) => !prev)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-xl border transition-all ${
                      myQuotesOnly
                        ? 'border-blue-500 bg-blue-500/10 text-[#111114] dark:text-[#F5F5F7]'
                        : 'border-[var(--border-subtle)] bg-[var(--surface-solid)] text-zinc-600 dark:text-zinc-400'
                    }`}
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>My quotes</span>
                  </button>
                )}

                {/* Client Filter */}
                <select
                  value={clientFilter}
                  onChange={(e) => setClientFilter(e.target.value)}
                  aria-label="Filter quotes by client"
                  className="px-3 py-1.5 text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
                >
                  <option value="all">All clients</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>

                {/* Search Input */}
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search quote #, title, client..."
                  className="px-3.5 py-1.5 text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] placeholder-zinc-400 w-52"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showSuperseded}
                    onChange={(e) => setShowSuperseded(e.target.checked)}
                  />
                  <span>Show superseded revisions</span>
                </label>

                {/* List vs Board View Switcher */}
                <div
                  className="flex items-center gap-1 p-1 rounded-xl liquid-glass-control"
                  role="group"
                  aria-label="Quotes view layout"
                >
                  <button
                    type="button"
                    aria-pressed={viewMode === 'list'}
                    onClick={() => setViewMode('list')}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-lg transition-all ${
                      viewMode === 'list'
                        ? 'bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] shadow-xs'
                        : 'text-zinc-600 dark:text-zinc-400'
                    }`}
                  >
                    <List className="w-3.5 h-3.5" />
                    <span>List</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={viewMode === 'board'}
                    onClick={() => setViewMode('board')}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-lg transition-all ${
                      viewMode === 'board'
                        ? 'bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] shadow-xs'
                        : 'text-zinc-600 dark:text-zinc-400'
                    }`}
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                    <span>Board</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {clients.length === 0 ? (
            <div className="rounded-xl yille-solid-card p-10 text-center space-y-3">
              <p className="text-sm font-medium text-[#111114] dark:text-[#F5F5F7]">
                Add your first client before creating a quote.
              </p>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 max-w-md mx-auto">
                Every quote is linked to a client record so accepted offers can smoothly create
                projects and proposed recurring services.
              </p>
              <button
                type="button"
                onClick={onOpenNewClient}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg yille-btn-primary"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add your first client</span>
              </button>
            </div>
          ) : quotes.length === 0 ? (
            <div className="rounded-xl yille-solid-card p-10 text-center space-y-3">
              <p className="text-sm font-medium text-[#111114] dark:text-[#F5F5F7]">
                No quotes in {workspace.name} yet.
              </p>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 max-w-lg mx-auto">
                Prepare structured studio proposals combining one-time project fees, recurring
                hosting or care services, deliverables, exclusions, and payment terms.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onOpenNewQuote}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg yille-btn-primary"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create your first quote</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSubTab('templates')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg yille-btn-secondary"
                >
                  <Package className="w-3.5 h-3.5" />
                  <span>Manage package templates</span>
                </button>
              </div>
            </div>
          ) : filteredQuotes.length === 0 ? (
            <div className="rounded-xl yille-solid-card p-10 text-center space-y-2">
              <p className="text-sm font-medium text-[#111114] dark:text-[#F5F5F7]">
                No quotes match the current filters.
              </p>
              <p className="text-xs text-zinc-600 dark:text-zinc-400">
                Try clearing the status, follow-up, or responsible member filter, or enable &ldquo;Show superseded revisions&rdquo;.
              </p>
            </div>
          ) : viewMode === 'list' ? (
            /* =============================================================== */
            /* LIST VIEW                                                       */
            /* =============================================================== */
            <div className="rounded-xl yille-solid-card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] text-xs font-semibold text-zinc-600 dark:text-zinc-400 bg-[var(--surface-elevated)]">
                      <th className="py-3 px-4">Quote #</th>
                      <th className="py-3 px-4">Client</th>
                      <th className="py-3 px-4">Title</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">One-time amount</th>
                      <th className="py-3 px-4 text-right">Recurring summary</th>
                      <th className="py-3 px-4">Valid until</th>
                      <th className="py-3 px-4">Responsible</th>
                      <th className="py-3 px-4">Next follow-up</th>
                      <th className="py-3 px-4">Last contact</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
                    {filteredQuotes.map((quote) => {
                      const client = clientMap.get(quote.clientId);
                      const clientDisplayName =
                        quote.clientSnapshot?.name || client?.name || 'Client';
                      const effectiveStatus = deriveQuoteEffectiveStatus(
                        quote,
                        workspaceTodayISO
                      );
                      const isObsolete = !quote.isCurrentRevision;
                      const responsibleMember = quote.responsibleMemberUid
                        ? memberMap.get(quote.responsibleMemberUid)
                        : undefined;
                      const responsibleDisplayName =
                        responsibleMember?.displayName ||
                        responsibleMember?.email ||
                        quote.responsibleMemberName ||
                        null;

                      return (
                        <tr
                          key={quote.id}
                          className={`hover:bg-zinc-50/90 dark:hover:bg-zinc-800/40 transition-colors ${
                            isObsolete ? 'opacity-65' : ''
                          }`}
                        >
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => onOpenPreviewQuote(quote)}
                                className="font-mono font-semibold text-[#111114] dark:text-[#F5F5F7] hover:text-[var(--yille-link)]"
                              >
                                {quote.quoteNumber}
                              </button>
                              {quote.revisionNumber > 1 && (
                                <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
                                  Rev {quote.revisionNumber}
                                </span>
                              )}
                              {quote.isDemo && (
                                <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
                                  [DEMO]
                                </span>
                              )}
                            </div>
                            {isObsolete && (
                              <div className="text-[10px] text-amber-700 dark:text-amber-400 mt-0.5">
                                Superseded revision
                              </div>
                            )}
                          </td>

                          <td className="py-3.5 px-4">
                            <button
                              type="button"
                              onClick={() => onSelectClient(quote.clientId)}
                              className="font-medium text-zinc-800 dark:text-zinc-200 hover:text-[var(--yille-link)] text-left"
                            >
                              {clientDisplayName}
                            </button>
                          </td>

                          <td className="py-3.5 px-4">
                            <div className="font-medium text-[#111114] dark:text-[#F5F5F7]">
                              {quote.title}
                            </div>
                            {quote.status === 'declined' && quote.declineReasonCategory && (
                              <div className="text-[11px] text-red-600 dark:text-red-400 mt-0.5">
                                Decline reason: {formatQuoteDeclineReasonLabel(quote.declineReasonCategory)}
                              </div>
                            )}
                            {quote.linkedChangeRequestId && (
                              <div className="text-[11px] text-indigo-700 dark:text-indigo-400 mt-0.5 flex flex-wrap items-center gap-1.5">
                                <span>Linked to Change Request</span>
                                {onOpenChangeRequest && (
                                  <>
                                    <span>·</span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onOpenChangeRequest(quote.linkedChangeRequestId!)
                                      }
                                      className="underline hover:no-underline font-medium"
                                    >
                                      Open change request
                                    </button>
                                  </>
                                )}
                              </div>
                            )}
                            {quote.conversion && (
                              <div className="text-[11px] text-emerald-700 dark:text-emerald-400 mt-0.5 flex flex-wrap items-center gap-1.5">
                                <span>Converted</span>
                                {quote.conversion.projectId && (
                                  <>
                                    <span>·</span>
                                    <button
                                      type="button"
                                      onClick={() => onNavigateToSection('projects')}
                                      className="underline hover:no-underline"
                                    >
                                      Project
                                    </button>
                                  </>
                                )}
                                {quote.conversion.serviceIds.length > 0 && (
                                  <>
                                    <span>·</span>
                                    <button
                                      type="button"
                                      onClick={() => onNavigateToSection('services')}
                                      className="underline hover:no-underline"
                                    >
                                      {quote.conversion.serviceIds.length} proposed service(s)
                                    </button>
                                  </>
                                )}
                              </div>
                            )}
                          </td>

                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <QuoteStatusLabel status={effectiveStatus} />
                          </td>

                          <td className="py-3.5 px-4 text-right font-mono font-medium tabular-nums whitespace-nowrap">
                            {quote.oneTimeTotalMinor > 0 ? (
                              <span className="text-[#111114] dark:text-[#F5F5F7]">
                                {formatMoneyMinor(quote.oneTimeTotalMinor, quote.currency)}
                              </span>
                            ) : (
                              <span className="text-zinc-400">—</span>
                            )}
                          </td>

                          <td className="py-3.5 px-4 text-right font-mono tabular-nums whitespace-nowrap text-zinc-700 dark:text-zinc-300">
                            {formatQuoteRecurringSummary(quote)}
                          </td>

                          <td className="py-3.5 px-4 whitespace-nowrap tabular-nums text-zinc-600 dark:text-zinc-400">
                            {formatWorkspaceDate(quote.validUntilDate, workspace.dateFormat)}
                          </td>

                          <td className="py-3.5 px-4 whitespace-nowrap">
                            {responsibleDisplayName ? (
                              <span className="font-medium text-zinc-800 dark:text-zinc-200">
                                {responsibleDisplayName}
                              </span>
                            ) : (
                              <span className="text-zinc-400">Unassigned</span>
                            )}
                          </td>

                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <div className="flex flex-col gap-0.5">
                              {renderFollowUpBadge(quote)}
                              {quote.nextActionNote && (
                                <span
                                  className="text-[11px] text-zinc-500 truncate max-w-[180px]"
                                  title={quote.nextActionNote}
                                >
                                  {quote.nextActionNote}
                                </span>
                              )}
                            </div>
                          </td>

                          <td className="py-3.5 px-4 whitespace-nowrap">
                            {quote.lastContactDate ? (
                              <div className="flex flex-col gap-0.5">
                                <span className="font-mono text-zinc-700 dark:text-zinc-300">
                                  {formatWorkspaceDate(quote.lastContactDate, workspace.dateFormat)}
                                  {quote.lastContactChannel
                                    ? ` · ${formatQuoteContactChannelLabel(
                                        quote.lastContactChannel
                                      )}`
                                    : ''}
                                </span>
                                {quote.lastContactSummary && (
                                  <span
                                    className="text-[11px] text-zinc-500 truncate max-w-[160px]"
                                    title={quote.lastContactSummary}
                                  >
                                    {quote.lastContactSummary}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-zinc-400">No contact logged</span>
                            )}
                          </td>

                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => onOpenPreviewQuote(quote)}
                                title="Preview client-facing quote & Save as PDF"
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded yille-btn-secondary"
                              >
                                <Eye className="w-3 h-3" />
                                <span>Preview / PDF</span>
                              </button>

                              {onUpdateQuoteFollowUp && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setFollowUpModalState({
                                      quoteId: quote.id,
                                      initialTab: 'followup',
                                    })
                                  }
                                  title="Schedule follow-up, assign member, or log client communication"
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded yille-btn-secondary"
                                >
                                  <CalendarClock className="w-3 h-3" />
                                  <span>Follow-up</span>
                                </button>
                              )}

                              {quote.status === 'draft' && quote.isCurrentRevision && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => onOpenEditQuote(quote)}
                                    className="px-2.5 py-1 text-xs font-medium rounded yille-btn-secondary"
                                  >
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setMarkSentQuote(quote)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded yille-btn-primary"
                                  >
                                    <Send className="w-3 h-3" />
                                    <span>Mark sent</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onDeleteDraftQuote(quote)}
                                    title="Delete draft quote"
                                    className="p-1 text-zinc-400 hover:text-red-600"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}

                              {(effectiveStatus === 'sent' || effectiveStatus === 'expired') &&
                                quote.isCurrentRevision && (
                                  <>
                                    {quote.linkedChangeRequestId && onOpenChangeRequest ? (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          onOpenChangeRequest(quote.linkedChangeRequestId!)
                                        }
                                        title="This quote is bound to a Change Request. Record the decision on the Change Request so scope, schedule, and quote revision stay synchronized."
                                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded yille-btn-primary"
                                      >
                                        <Check className="w-3 h-3" />
                                        <span>Decide via Change Request</span>
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setDecisionModalState({
                                            quote,
                                            defaultDecision:
                                              effectiveStatus === 'expired'
                                                ? 'declined'
                                                : 'accepted',
                                          })
                                        }
                                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded yille-btn-primary"
                                      >
                                        <Check className="w-3 h-3" />
                                        <span>Record decision</span>
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        const rev = await onCreateQuoteRevision(quote);
                                        onOpenEditQuote(rev);
                                      }}
                                      title="Create a new editable revision while keeping this sent revision in history"
                                      className="px-2.5 py-1 text-xs font-medium rounded yille-btn-secondary"
                                    >
                                      New revision
                                    </button>
                                  </>
                                )}

                              {quote.status === 'declined' && quote.isCurrentRevision && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const rev = await onCreateQuoteRevision(quote);
                                    onOpenEditQuote(rev);
                                  }}
                                  className="px-2.5 py-1 text-xs font-medium rounded yille-btn-secondary"
                                >
                                  New revision
                                </button>
                              )}

                              {quote.status === 'accepted' && quote.isCurrentRevision && (
                                <button
                                  type="button"
                                  onClick={() => setConvertModalQuote(quote)}
                                  className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded ${
                                    quote.conversion ? 'yille-btn-secondary' : 'yille-btn-primary'
                                  }`}
                                >
                                  <ArrowRight className="w-3 h-3" />
                                  <span>{quote.conversion ? 'Conversion' : 'Convert'}</span>
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={async () => {
                                  const dup = await onDuplicateQuote(quote);
                                  onOpenEditQuote(dup);
                                }}
                                title="Duplicate as a new independent draft"
                                className="px-2 py-1 text-xs text-zinc-600 dark:text-zinc-400 hover:text-[#111114] dark:hover:text-[#F5F5F7]"
                              >
                                Duplicate
                              </button>

                              {quote.status !== 'draft' && (
                                <button
                                  type="button"
                                  onClick={() => setInternalNotesQuote(quote)}
                                  title="Edit private studio notes"
                                  className="px-2 py-1 text-xs text-zinc-500 hover:text-[#111114] dark:hover:text-[#F5F5F7]"
                                >
                                  Notes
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
            </div>
          ) : (
            /* =============================================================== */
            /* KANBAN BOARD VIEW                                               */
            /* =============================================================== */
            <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-5 gap-4 items-start">
              {(
                [
                  { id: 'draft', label: 'Draft' },
                  { id: 'sent', label: 'Sent' },
                  { id: 'accepted', label: 'Accepted' },
                  { id: 'declined', label: 'Declined' },
                  { id: 'expired', label: 'Expired' },
                ] as const
              ).map((column) => {
                const colQuotes = filteredQuotes.filter(
                  (q) => deriveQuoteEffectiveStatus(q, workspaceTodayISO) === column.id
                );

                return (
                  <div
                    key={column.id}
                    className="rounded-xl yille-solid-card p-3 space-y-3 min-h-[260px]"
                  >
                    <div className="flex items-center justify-between px-1 pb-2 border-b border-[var(--border-subtle)]">
                      <QuoteStatusLabel status={column.id} />
                      <span className="text-xs font-mono text-zinc-500">
                        {colQuotes.length}
                      </span>
                    </div>

                    {colQuotes.length === 0 ? (
                      <div className="py-8 text-center text-xs text-zinc-400">
                        No {column.label.toLowerCase()} quotes
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {colQuotes.map((quote) => {
                          const client = clientMap.get(quote.clientId);
                          const clientDisplayName =
                            quote.clientSnapshot?.name || client?.name || 'Client';
                          const effectiveStatus = deriveQuoteEffectiveStatus(
                            quote,
                            workspaceTodayISO
                          );
                          const responsibleMember = quote.responsibleMemberUid
                            ? memberMap.get(quote.responsibleMemberUid)
                            : undefined;
                          const responsibleDisplayName =
                            responsibleMember?.displayName ||
                            responsibleMember?.email ||
                            quote.responsibleMemberName ||
                            'Unassigned';

                          return (
                            <div
                              key={quote.id}
                              className={`p-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] space-y-2.5 text-xs ${
                                !quote.isCurrentRevision ? 'opacity-65' : ''
                              }`}
                            >
                              {/* Quote # & Title */}
                              <div className="space-y-0.5">
                                <div className="flex items-center justify-between gap-2">
                                  <button
                                    type="button"
                                    onClick={() => onOpenPreviewQuote(quote)}
                                    className="font-mono font-semibold text-[#111114] dark:text-[#F5F5F7] hover:text-[var(--yille-link)]"
                                  >
                                    {quote.quoteNumber}
                                    {quote.revisionNumber > 1
                                      ? ` · Rev ${quote.revisionNumber}`
                                      : ''}
                                  </button>
                                  <span className="text-[11px] font-mono text-zinc-500">
                                    Valid {formatWorkspaceDate(quote.validUntilDate, workspace.dateFormat)}
                                  </span>
                                </div>
                                <div className="font-semibold text-[#111114] dark:text-[#F5F5F7]">
                                  {quote.title}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => onSelectClient(quote.clientId)}
                                  className="text-[11px] text-zinc-600 dark:text-zinc-400 hover:underline text-left"
                                >
                                  {clientDisplayName}
                                </button>
                              </div>

                              {/* Separated One-Time & Recurring Amounts */}
                              <div className="p-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-solid)] space-y-1 font-mono text-[11px]">
                                <div className="flex items-center justify-between">
                                  <span className="text-zinc-500 font-sans">One-time:</span>
                                  <span className="font-semibold text-[#111114] dark:text-[#F5F5F7]">
                                    {quote.oneTimeTotalMinor > 0
                                      ? formatMoneyMinor(
                                          quote.oneTimeTotalMinor,
                                          quote.currency
                                        )
                                      : '—'}
                                  </span>
                                </div>
                                <div className="flex items-center justify-between">
                                  <span className="text-zinc-500 font-sans">Recurring:</span>
                                  <span className="text-zinc-700 dark:text-zinc-300">
                                    {formatQuoteRecurringSummary(quote)}
                                  </span>
                                </div>
                              </div>

                              {/* Responsible & Follow-Up */}
                              <div className="space-y-1 text-[11px]">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-zinc-500">Owner:</span>
                                  <span className="font-medium text-zinc-700 dark:text-zinc-300 truncate">
                                    {responsibleDisplayName}
                                  </span>
                                </div>
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-zinc-500">Follow-up:</span>
                                  {renderFollowUpBadge(quote)}
                                </div>
                                {quote.status === 'declined' && quote.declineReasonCategory && (
                                  <div className="text-red-600 dark:text-red-400">
                                    Reason: {formatQuoteDeclineReasonLabel(quote.declineReasonCategory)}
                                  </div>
                                )}
                              </div>

                              {/* Click-Based Validated Actions */}
                              <div className="pt-2 border-t border-[var(--border-subtle)] flex flex-wrap items-center gap-1.5">
                                {onUpdateQuoteFollowUp && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setFollowUpModalState({
                                          quoteId: quote.id,
                                          initialTab: 'followup',
                                        })
                                      }
                                      className="px-2 py-1 text-[11px] font-medium rounded yille-btn-secondary"
                                    >
                                      Follow-up
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setFollowUpModalState({
                                          quoteId: quote.id,
                                          initialTab: 'log_contact',
                                        })
                                      }
                                      className="px-2 py-1 text-[11px] font-medium rounded yille-btn-secondary"
                                    >
                                      Log contact
                                    </button>
                                  </>
                                )}

                                {quote.status === 'draft' && quote.isCurrentRevision && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => onOpenEditQuote(quote)}
                                      className="px-2 py-1 text-[11px] font-medium rounded yille-btn-secondary"
                                    >
                                      Edit
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setMarkSentQuote(quote)}
                                      className="px-2 py-1 text-[11px] font-medium rounded yille-btn-primary"
                                    >
                                      Mark sent
                                    </button>
                                  </>
                                )}

                                {effectiveStatus === 'sent' && quote.isCurrentRevision && (
                                  <>
                                    {quote.linkedChangeRequestId && onOpenChangeRequest ? (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          onOpenChangeRequest(quote.linkedChangeRequestId!)
                                        }
                                        className="px-2 py-1 text-[11px] font-medium rounded yille-btn-primary"
                                      >
                                        Decide via Change Request
                                      </button>
                                    ) : (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setDecisionModalState({
                                              quote,
                                              defaultDecision: 'accepted',
                                            })
                                          }
                                          className="px-2 py-1 text-[11px] font-medium rounded yille-btn-primary"
                                        >
                                          Accept / Decline
                                        </button>
                                      </>
                                    )}
                                  </>
                                )}

                                {effectiveStatus === 'expired' && quote.isCurrentRevision && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      const rev = await onCreateQuoteRevision(quote);
                                      onOpenEditQuote(rev);
                                    }}
                                    className="px-2 py-1 text-[11px] font-medium rounded yille-btn-secondary"
                                  >
                                    New revision
                                  </button>
                                )}

                                {quote.status === 'accepted' && quote.isCurrentRevision && (
                                  <button
                                    type="button"
                                    onClick={() => setConvertModalQuote(quote)}
                                    className="px-2 py-1 text-[11px] font-medium rounded yille-btn-primary"
                                  >
                                    {quote.conversion ? 'View conversion' : 'Convert'}
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* ================================================================= */}
      {/* TAB 2: REUSABLE PACKAGE TEMPLATES                                 */}
      {/* ================================================================= */}
      {subTab === 'templates' && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 rounded-xl liquid-glass-control">
              {(['active', 'archived', 'all'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setTemplateStatusFilter(tab)}
                  className={`px-3 py-1 text-xs font-medium rounded-lg capitalize transition-all ${
                    templateStatusFilter === tab
                      ? 'bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] shadow-xs'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-[#111114] dark:hover:text-[#F5F5F7]'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          {packageTemplates.length === 0 ? (
            <div className="rounded-xl yille-solid-card p-10 text-center space-y-3">
              <p className="text-sm font-medium text-[#111114] dark:text-[#F5F5F7]">
                No package templates saved yet.
              </p>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 max-w-lg mx-auto">
                Create reusable package templates for common studio offerings — such as Website
                Build + Annual Care, E-Commerce Build + Managed Hosting, or Redesign + Care Plan —
                with your own studio pricing and terms.
              </p>
              <button
                type="button"
                onClick={() => setTemplateModalState({ open: true })}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg yille-btn-primary"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create package template</span>
              </button>
            </div>
          ) : filteredTemplates.length === 0 ? (
            <div className="rounded-xl yille-solid-card p-10 text-center space-y-2">
              <p className="text-sm font-medium text-[#111114] dark:text-[#F5F5F7]">
                No templates in this status view.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {filteredTemplates.map((tpl) => {
                const totals = computeQuoteTotals(tpl.defaultLineItems);
                return (
                  <div
                    key={tpl.id}
                    className="rounded-xl yille-solid-card p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="text-sm font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
                              {tpl.name}
                            </h3>
                            {tpl.isDemo && (
                              <span className="text-[11px] font-mono text-zinc-500">[DEMO]</span>
                            )}
                          </div>
                          {tpl.description && (
                            <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
                              {tpl.description}
                            </p>
                          )}
                        </div>
                        <span className="text-[11px] font-mono text-zinc-500">
                          {tpl.currency} · {tpl.defaultValidityDays}d validity
                        </span>
                      </div>

                      <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] divide-y divide-[var(--border-subtle)] text-xs">
                        {tpl.defaultLineItems.map((item) => (
                          <div
                            key={item.id}
                            className="px-3 py-2 flex items-center justify-between gap-3"
                          >
                            <div className="truncate">
                              <span className="font-medium text-[#111114] dark:text-[#F5F5F7]">
                                {item.description}
                              </span>
                              <span className="text-[11px] text-zinc-500 ml-1.5">
                                ({item.itemType === 'one_time' ? 'One-time' : 'Recurring'})
                              </span>
                            </div>
                            <span className="font-mono font-medium tabular-nums shrink-0">
                              {formatMoneyMinor(item.lineTotalMinor, tpl.currency)}
                              {item.itemType === 'recurring' && item.billingInterval
                                ? ` ${formatBillingIntervalLabel(item.billingInterval, true)}`
                                : ''}
                            </span>
                          </div>
                        ))}
                      </div>

                      <div className="flex flex-wrap items-center gap-4 text-xs text-zinc-600 dark:text-zinc-400 tabular-nums">
                        <span>
                          One-time:{' '}
                          <strong className="font-mono text-[#111114] dark:text-[#F5F5F7]">
                            {formatMoneyMinor(totals.oneTimeTotalMinor, tpl.currency)}
                          </strong>
                        </span>
                        <span>·</span>
                        <span>
                          Annualized recurring:{' '}
                          <strong className="font-mono text-[#111114] dark:text-[#F5F5F7]">
                            {formatMoneyMinor(
                              totals.annualizedRecurringEstimateMinor,
                              tpl.currency
                            )}
                            /yr
                          </strong>
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--border-subtle)]">
                      <button
                        type="button"
                        onClick={() => onUseTemplateInNewQuote(tpl)}
                        disabled={clients.length === 0}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg yille-btn-primary disabled:opacity-50"
                      >
                        <FilePlus2 className="w-3.5 h-3.5" />
                        <span>Use in new quote</span>
                      </button>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setTemplateModalState({ open: true, template: tpl })}
                          className="px-2.5 py-1.5 text-xs font-medium rounded-lg yille-btn-secondary"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onSavePackageTemplate({
                              existingTemplate: tpl,
                              data: {
                                name: tpl.name,
                                description: tpl.description,
                                currency: tpl.currency,
                                defaultValidityDays: tpl.defaultValidityDays,
                                defaultLineItems: tpl.defaultLineItems,
                                defaultTaxHandlingStatement: tpl.defaultTaxHandlingStatement,
                                defaultScopeAndDeliverables: tpl.defaultScopeAndDeliverables,
                                defaultExclusions: tpl.defaultExclusions,
                                defaultPaymentTerms: tpl.defaultPaymentTerms,
                                defaultRecurringStartConditions:
                                  tpl.defaultRecurringStartConditions,
                                status: tpl.status === 'active' ? 'archived' : 'active',
                              },
                            })
                          }
                          className="px-2.5 py-1.5 text-xs text-zinc-600 dark:text-zinc-400 hover:text-[#111114] dark:hover:text-[#F5F5F7]"
                        >
                          {tpl.status === 'active' ? 'Archive' : 'Restore'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Workflow Modals */}
      {markSentQuote && (
        <MarkQuoteSentModal
          quote={markSentQuote}
          client={clientMap.get(markSentQuote.clientId)}
          workspace={workspace}
          onClose={() => setMarkSentQuote(null)}
          onConfirm={() => onMarkQuoteSent(markSentQuote)}
        />
      )}

      {decisionModalState && (
        <RecordQuoteDecisionModal
          quote={decisionModalState.quote}
          defaultDecision={decisionModalState.defaultDecision}
          onClose={() => setDecisionModalState(null)}
          onConfirm={(data) => onRecordQuoteDecision(decisionModalState.quote, data)}
        />
      )}

      {convertModalQuote && (
        <ConvertQuoteModal
          quote={convertModalQuote}
          client={clientMap.get(convertModalQuote.clientId)}
          existingProjects={projects}
          existingServices={services}
          onClose={() => setConvertModalQuote(null)}
          onConfirmConversion={(params) => onConvertAcceptedQuote(convertModalQuote, params)}
        />
      )}

      {internalNotesQuote && (
        <QuoteInternalNotesModal
          quote={internalNotesQuote}
          onClose={() => setInternalNotesQuote(null)}
          onSave={(notes) => onUpdateQuoteInternalNotes(internalNotesQuote, notes)}
        />
      )}

      {activeFollowUpQuote && onUpdateQuoteFollowUp && (
        <QuoteFollowUpModal
          quote={activeFollowUpQuote}
          client={clientMap.get(activeFollowUpQuote.clientId)}
          workspace={workspace}
          workspaceMembers={workspaceMembers}
          communications={quoteCommunications}
          tasks={tasks}
          initialTab={followUpModalState?.initialTab || 'followup'}
          onClose={() => setFollowUpModalState(null)}
          onSaveFollowUp={(params) => onUpdateQuoteFollowUp(activeFollowUpQuote, params)}
          onRecordCommunication={async (params) => {
            if (onRecordQuoteCommunication) {
              await onRecordQuoteCommunication(activeFollowUpQuote, params);
            }
          }}
          onCreateOrUpdateTask={async () => {
            if (!onCreateOrUpdateFollowUpTask) {
              throw new Error('Task integration handler not configured');
            }
            return onCreateOrUpdateFollowUpTask(activeFollowUpQuote);
          }}
          onUpdateDeclineReason={async (params) => {
            if (onUpdateQuoteDeclineReason) {
              await onUpdateQuoteDeclineReason(activeFollowUpQuote, params);
            }
          }}
          onNavigateToTasks={() => onNavigateToSection('tasks')}
        />
      )}

      {templateModalState.open && (
        <PackageTemplateModal
          workspace={workspace}
          serviceCatalogItems={serviceCatalogItems}
          initialTemplate={templateModalState.template}
          onClose={() => setTemplateModalState({ open: false })}
          onSaveTemplate={onSavePackageTemplate}
        />
      )}
    </div>
  );
}
