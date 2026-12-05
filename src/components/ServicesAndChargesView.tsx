import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  ArrowUpRight,
  Ban,
  BookOpen,
  Clock,
  CreditCard,
  Edit3,
  History,
  Plus,
  Receipt,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import {
  computeServiceEffortSummary,
  deriveChargeStatus,
  deriveServiceBillingSummary,
  deriveServiceRenewalWindow,
  detectServiceCostOverlap,
  formatDurationMinutes,
  formatMoneyMinor,
  formatWorkspaceDate,
  isSharedCostRecord,
  resolveServiceBillingType,
} from '../domain/businessLogic';
import { useWorkspace } from '../context/WorkspaceContext';
import { getTodayISO } from '../services/workspaceRepository';
import { ServiceTimeAndCoverageModal } from './TimeTrackingComponents';
import {
  BillingInterval,
  Charge,
  Client,
  CurrencyCode,
  DerivedChargeStatus,
  Expense,
  ExpensePayment,
  ExpenseStatus,
  Payment,
  PaymentMethod,
  Project,
  Quote,
  RecurringExpenseSchedule,
  RecurringExpenseScheduleStatus,
  RenewalRecord,
  Service,
  ServiceBillingType,
  ServiceCatalogItem,
  ServiceCatalogStatus,
  ServiceCategory,
  Supplier,
  SupplierCategory,
  SupplierStatus,
  TimeEntry,
  Website,
  Workspace,
} from '../types/domain';
import { ExpensesAndSuppliersSection } from './ExpensesAndSuppliersView';
import {
  ChargeStatusLabel,
  RenewalWindowLabel,
  ServiceBillingStatusLabel,
  ServiceStatusLabel,
} from './StatusIndicators';

type RenewalFilterMode =
  | 'all'
  | 'due_7'
  | 'due_15'
  | 'due_30'
  | 'past_unresolved'
  | 'unpaid_charges';

export function ServicesAndRenewalsView({
  workspace,
  clients,
  websites,
  projects = [],
  services,
  serviceCatalogItems = [],
  renewals,
  charges,
  expenses = [],
  recurringExpenseSchedules = [],
  initialTab = 'client_services',
  focusedServiceId = null,
  onClearFocusedService,
  onOpenNewService,
  onOpenNewCatalogItem,
  onOpenEditCatalogItem,
  onArchiveCatalogItem,
  onUseCatalogItemForService,
  onOpenNewClient,
  onOpenEditService,
  onOpenRenewService,
  onOpenCreateServiceCharge,
  onOpenRecordPayment,
  onSelectClient,
  onInspectCharge,
  onInspectProject,
  onOpenLogTime,
  onEditTimeEntry,
}: {
  workspace: Workspace;
  clients: Client[];
  websites: Website[];
  projects?: Project[];
  services: Service[];
  serviceCatalogItems?: ServiceCatalogItem[];
  renewals: RenewalRecord[];
  charges: Charge[];
  expenses?: Expense[];
  recurringExpenseSchedules?: RecurringExpenseSchedule[];
  initialTab?: 'client_services' | 'catalog' | 'renewals';
  focusedServiceId?: string | null;
  onClearFocusedService?: () => void;
  onOpenNewService: (options?: {
    defaultBillingType?: ServiceBillingType;
    catalogItem?: ServiceCatalogItem;
  }) => void;
  onOpenNewCatalogItem?: (defaultBillingType?: ServiceBillingType) => void;
  onOpenEditCatalogItem?: (item: ServiceCatalogItem) => void;
  onArchiveCatalogItem?: (item: ServiceCatalogItem, nextStatus: ServiceCatalogStatus) => Promise<void>;
  onUseCatalogItemForService?: (item: ServiceCatalogItem) => void;
  onOpenNewClient?: () => void;
  onOpenEditService: (service: Service) => void;
  onOpenRenewService: (service: Service) => void;
  onOpenCreateServiceCharge?: (service: Service, activateOnConfirm?: boolean) => void;
  onOpenRecordPayment: (charge: Charge) => void;
  onSelectClient: (clientId: string) => void;
  onInspectCharge?: (chargeId: string) => void;
  onInspectProject?: (projectId: string) => void;
  onOpenLogTime?: (prefill: {
    clientId?: string;
    projectId?: string;
    taskId?: string;
    requestId?: string;
    changeRequestId?: string;
    serviceId?: string;
    servicePeriodKey?: string;
  }) => void;
  onEditTimeEntry?: (entry: TimeEntry) => void;
}) {
  const {
    timeEntries,
    supportRequests,
    supportRequestInternalMap,
    tasks,
  } = useWorkspace();
  const [activeTab, setActiveTab] = useState<'client_services' | 'catalog' | 'renewals'>(
    initialTab
  );
  const [timeCoverageServiceId, setTimeCoverageServiceId] = useState<string | null>(null);
  const [billingTypeFilter, setBillingTypeFilter] = useState<'all' | ServiceBillingType>('all');
  const [windowFilter, setWindowFilter] = useState<RenewalFilterMode>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | ServiceCategory>('all');
  const [clientFilter, setClientFilter] = useState<string>('all');

  // Catalog tab filters
  const [catalogBillingFilter, setCatalogBillingFilter] = useState<'all' | ServiceBillingType>(
    'all'
  );
  const [catalogStatusFilter, setCatalogStatusFilter] = useState<'active' | 'archived' | 'all'>(
    'active'
  );
  const [catalogSearch, setCatalogSearch] = useState('');

  const todayISO = getTodayISO(workspace.timezone);

  useEffect(() => {
    if (focusedServiceId) {
      setActiveTab('client_services');
      setBillingTypeFilter('all');
      setWindowFilter('all');
      setCategoryFilter('all');
      setClientFilter('all');
    }
  }, [focusedServiceId]);

  const clientMap = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);
  const websiteMap = useMemo(() => new Map(websites.map((w) => [w.id, w])), [websites]);
  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const chargeMap = useMemo(() => new Map(charges.map((c) => [c.id, c])), [charges]);
  const catalogMap = useMemo(
    () => new Map(serviceCatalogItems.map((item) => [item.id, item])),
    [serviceCatalogItems]
  );

  // Compute billing summary for every client service
  const billingSummaryByServiceId = useMemo(() => {
    const map = new Map<string, ReturnType<typeof deriveServiceBillingSummary>>();
    for (const srv of services) {
      map.set(
        srv.id,
        deriveServiceBillingSummary({
          service: srv,
          charges,
          renewals,
          referenceDateISO: todayISO,
        })
      );
    }
    return map;
  }, [services, charges, renewals, todayISO]);

  const filteredServices = useMemo(() => {
    return services.filter((srv) => {
      const bType = resolveServiceBillingType(srv);
      if (billingTypeFilter !== 'all' && bType !== billingTypeFilter) return false;
      if (categoryFilter !== 'all' && srv.category !== categoryFilter) return false;
      if (clientFilter !== 'all' && srv.clientId !== clientFilter) return false;

      const { window, daysUntilRenewal } = deriveServiceRenewalWindow(srv, todayISO);
      const summary = billingSummaryByServiceId.get(srv.id);
      const hasUnpaidCharge = Boolean(summary && summary.totalRemainingMinor > 0);

      switch (windowFilter) {
        case 'due_7':
          return (
            bType === 'recurring' &&
            srv.status === 'active' &&
            daysUntilRenewal >= 0 &&
            daysUntilRenewal <= 7
          );
        case 'due_15':
          return (
            bType === 'recurring' &&
            srv.status === 'active' &&
            daysUntilRenewal >= 0 &&
            daysUntilRenewal <= 15
          );
        case 'due_30':
          return (
            bType === 'recurring' &&
            srv.status === 'active' &&
            daysUntilRenewal >= 0 &&
            daysUntilRenewal <= 30
          );
        case 'past_unresolved':
          return bType === 'recurring' && window === 'overdue_unresolved';
        case 'unpaid_charges':
          return hasUnpaidCharge;
        case 'all':
        default:
          return true;
      }
    });
  }, [
    services,
    billingTypeFilter,
    categoryFilter,
    clientFilter,
    windowFilter,
    todayISO,
    billingSummaryByServiceId,
  ]);

  const filteredCatalogItems = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    return serviceCatalogItems.filter((item) => {
      if (catalogStatusFilter !== 'all' && item.status !== catalogStatusFilter) return false;
      if (catalogBillingFilter !== 'all' && item.billingType !== catalogBillingFilter) return false;
      if (q) {
        const hay = `${item.name} ${item.description} ${item.defaultScope} ${item.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [serviceCatalogItems, catalogStatusFilter, catalogBillingFilter, catalogSearch]);

  // Strictly recurring services enter the renewal queue
  const activeRenewalQueue = useMemo(() => {
    return services
      .filter((s) => resolveServiceBillingType(s) === 'recurring' && s.status === 'active')
      .map((srv) => ({
        service: srv,
        ...deriveServiceRenewalWindow(srv, todayISO),
      }))
      .sort((a, b) => a.daysUntilRenewal - b.daysUntilRenewal);
  }, [services, todayISO]);

  const activeCatalogCount = useMemo(
    () => serviceCatalogItems.filter((i) => i.status === 'active').length,
    [serviceCatalogItems]
  );

  return (
    <div className="space-y-5">
      {/* Page Heading & Separate Clearly Labeled Actions */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="yille-page-title text-[#111114] dark:text-[#F5F5F7]">Services</h2>
          <p className="text-xs text-zinc-600 dark:text-zinc-400">
            Manage one-time and recurring client services, reusable studio catalog items, and
            renewal windows.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {onOpenNewCatalogItem && (
            <button
              type="button"
              onClick={() => onOpenNewCatalogItem()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg yille-btn-secondary whitespace-nowrap shrink-0"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>New catalog item</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onOpenNewService()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg yille-btn-primary whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New client service</span>
          </button>
        </div>
      </div>

      {/* Sub-navigation: "Client services", "Catalog", and "Renewals" */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div
          className="flex items-center gap-1 p-1 rounded-xl liquid-glass-control max-w-full overflow-x-auto scrollbar-none"
          role="tablist"
          aria-label="Services views"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'client_services'}
            onClick={() => setActiveTab('client_services')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap shrink-0 ${
              activeTab === 'client_services'
                ? 'bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] shadow-xs'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-[#111114] dark:hover:text-[#F5F5F7]'
            }`}
          >
            Client services ({services.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'catalog'}
            onClick={() => setActiveTab('catalog')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap shrink-0 ${
              activeTab === 'catalog'
                ? 'bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] shadow-xs'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-[#111114] dark:hover:text-[#F5F5F7]'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Catalog ({activeCatalogCount})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'renewals'}
            onClick={() => setActiveTab('renewals')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap shrink-0 ${
              activeTab === 'renewals'
                ? 'bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] shadow-xs'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-[#111114] dark:hover:text-[#F5F5F7]'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>Renewals ({renewals.length})</span>
          </button>
        </div>

        {focusedServiceId && onClearFocusedService && (
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-900 text-xs text-blue-800 dark:text-blue-200">
            <span>Highlighting linked service</span>
            <button
              type="button"
              onClick={onClearFocusedService}
              className="underline font-medium ml-1"
            >
              Clear highlight
            </button>
          </div>
        )}
      </div>

      {activeTab === 'client_services' ? (
        <>
          {/* Filters Bar */}
          <div className="rounded-xl yille-solid-card p-4 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              {/* Billing Type Segmented Filter */}
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: 'all', label: 'All Types' },
                  { id: 'recurring', label: 'Recurring' },
                  { id: 'one_time', label: 'One-time' },
                ].map((btn) => (
                  <button
                    key={btn.id}
                    type="button"
                    onClick={() =>
                      setBillingTypeFilter(btn.id as 'all' | ServiceBillingType)
                    }
                    className={`px-2.5 py-1.5 text-xs rounded-lg transition-all whitespace-nowrap shrink-0 ${
                      billingTypeFilter === btn.id
                        ? 'bg-[#0066CC] text-white dark:bg-[#0A84FF] font-semibold'
                        : 'bg-zinc-100 dark:bg-zinc-800/80 font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/80 dark:hover:bg-zinc-700'
                    }`}
                  >
                    {btn.label}
                  </button>
                ))}

                <span className="mx-1 text-zinc-300 dark:text-zinc-700">|</span>

                {[
                  { id: 'all', label: 'All Windows' },
                  { id: 'due_7', label: 'Renewing ≤ 7d' },
                  { id: 'due_15', label: 'Renewing ≤ 15d' },
                  { id: 'due_30', label: 'Renewing ≤ 30d' },
                  { id: 'past_unresolved', label: 'Past Due & Unresolved' },
                  { id: 'unpaid_charges', label: 'Unpaid Charges' },
                ].map((btn) => (
                  <button
                    key={btn.id}
                    type="button"
                    onClick={() => setWindowFilter(btn.id as RenewalFilterMode)}
                    className={`px-2.5 py-1.5 text-xs rounded-lg transition-all whitespace-nowrap shrink-0 ${
                      windowFilter === btn.id
                        ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 font-semibold'
                        : 'bg-zinc-100 dark:bg-zinc-800/80 font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/80 dark:hover:bg-zinc-700'
                    }`}
                  >
                    {btn.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <select
                  aria-label="Filter by service category"
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value as 'all' | ServiceCategory)}
                  className="px-3 py-1.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
                >
                  <option value="all">All Categories</option>
                  <option value="hosting">Hosting</option>
                  <option value="support">Support / Maintenance</option>
                  <option value="care">Care Plan</option>
                  <option value="domain">Domain</option>
                  <option value="license">Plugin / License</option>
                  <option value="custom">Custom / Studio Work</option>
                </select>

                <select
                  aria-label="Filter by client"
                  value={clientFilter}
                  onChange={(e) => setClientFilter(e.target.value)}
                  className="px-3 py-1.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
                >
                  <option value="all">All Clients</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Client Services Table */}
          <div className="rounded-xl yille-solid-card overflow-hidden">
            {services.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <p className="text-sm font-medium text-[#111114] dark:text-[#F5F5F7]">
                  No client services yet.
                </p>
                <p className="text-xs text-zinc-600 dark:text-zinc-400">
                  {clients.length === 0
                    ? 'A client record is required before adding a client service. Create a client first or define reusable items in your Catalog.'
                    : 'Add a one-time or recurring service for a client, or select from your reusable service catalog.'}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  {clients.length === 0 && onOpenNewClient && (
                    <button
                      type="button"
                      onClick={onOpenNewClient}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg yille-btn-secondary"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Create client first</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onOpenNewService()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg yille-btn-primary"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>New client service</span>
                  </button>
                </div>
              </div>
            ) : filteredServices.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <p className="text-sm font-medium text-[#111114] dark:text-[#F5F5F7]">
                  {windowFilter === 'due_30' && categoryFilter === 'all' && clientFilter === 'all'
                    ? 'No renewals in the next 30 days.'
                    : 'No services match the current filter.'}
                </p>
                <p className="text-xs text-zinc-600 dark:text-zinc-400">
                  Adjust the billing type, renewal window, category, or client filter above.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] text-xs font-semibold text-zinc-600 dark:text-zinc-400 bg-[var(--surface-elevated)]">
                      <th className="py-3 px-4">Service &amp; Type</th>
                      <th className="py-3 px-4">Client, Asset &amp; Project</th>
                      <th className="py-3 px-4 text-right">Agreed Price &amp; Cost</th>
                      <th className="py-3 px-4">Operational Status</th>
                      <th className="py-3 px-4">Schedule / Renewal</th>
                      <th className="py-3 px-4">Billing &amp; Charge Status</th>
                      <th className="py-3 px-4">Provider</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
                    {filteredServices.map((srv) => {
                      const isOneTime = resolveServiceBillingType(srv) === 'one_time';
                      const client = clientMap.get(srv.clientId);
                      const website = srv.websiteId ? websiteMap.get(srv.websiteId) : undefined;
                      const project = srv.projectId ? projectMap.get(srv.projectId) : undefined;
                      const catalogItem = srv.sourceCatalogItemId
                        ? catalogMap.get(srv.sourceCatalogItemId)
                        : undefined;
                      const { window, daysUntilRenewal } = deriveServiceRenewalWindow(
                        srv,
                        todayISO
                      );
                      const billingSummary = billingSummaryByServiceId.get(srv.id);
                      const primaryCharge = billingSummary?.primaryCharge || null;
                      const linkedServiceExpenses = expenses.filter(
                        (e) => e.status !== 'voided' && (e.linkedServiceIds || []).includes(srv.id)
                      );
                      const linkedServiceSchedules = recurringExpenseSchedules.filter(
                        (s) => s.status !== 'ended' && (s.linkedServiceIds || []).includes(srv.id)
                      );
                      const hasSharedServiceCost =
                        linkedServiceExpenses.some(
                          (e) => isSharedCostRecord(e, websites, services).isShared
                        ) ||
                        linkedServiceSchedules.some(
                          (s) => isSharedCostRecord(s, websites, services).isShared
                        );
                      const costOverlap = detectServiceCostOverlap(
                        srv,
                        expenses,
                        recurringExpenseSchedules
                      );
                       const isFocused = focusedServiceId === srv.id;
                      const effortSummary = computeServiceEffortSummary({
                        service: srv,
                        renewals,
                        charges,
                        timeEntries,
                        requests: supportRequests,
                        internalMap: supportRequestInternalMap,
                        tasks,
                      });

                      return (
                        <tr
                          key={srv.id}
                          className={`transition-colors ${
                            isFocused
                              ? 'bg-blue-50/70 dark:bg-blue-950/30'
                              : 'hover:bg-zinc-50/90 dark:hover:bg-zinc-800/40'
                          }`}
                        >
                          <td className="py-3.5 px-4">
                            <div className="font-semibold text-[#111114] dark:text-[#F5F5F7] flex flex-wrap items-center gap-1.5">
                              <span>{srv.name}</span>
                              <span
                                className={`px-1.5 py-0.5 text-[10px] font-medium rounded border ${
                                  isOneTime
                                    ? 'bg-indigo-50/80 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-900'
                                    : 'bg-zinc-100 text-zinc-700 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700'
                                }`}
                              >
                                {isOneTime ? 'One-time' : `Recurring · ${srv.billingInterval}`}
                              </span>
                              {srv.isDemo && (
                                <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
                                  [DEMO]
                                </span>
                              )}
                            </div>
                            {srv.description && (
                              <div className="text-[11px] text-zinc-600 dark:text-zinc-300 mt-0.5 line-clamp-1">
                                {srv.description}
                              </div>
                            )}
                            <div className="text-[11px] text-zinc-500 dark:text-zinc-400 capitalize mt-0.5 flex flex-wrap items-center gap-1.5">
                              <span>{srv.category}</span>
                              {!isOneTime && srv.coverageStartDate && (
                                <>
                                  <span>·</span>
                                  <span>
                                    Coverage{' '}
                                    {formatWorkspaceDate(
                                      srv.coverageStartDate,
                                      workspace.dateFormat
                                    )}{' '}
                                    →{' '}
                                    {formatWorkspaceDate(
                                      srv.coverageEndDate || srv.nextRenewalDate,
                                      workspace.dateFormat
                                    )}
                                  </span>
                                </>
                              )}
                              {catalogItem && (
                                <>
                                  <span>·</span>
                                  <span className="text-[#0066CC] dark:text-[#0A84FF]">
                                    Catalog: {catalogItem.name}
                                  </span>
                                </>
                              )}
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setTimeCoverageServiceId(srv.id)}
                                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono border transition-colors ${
                                  effortSummary.allowanceOverrunMinutes &&
                                  effortSummary.allowanceOverrunMinutes > 0
                                    ? 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-900'
                                    : 'bg-zinc-100 text-zinc-700 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700'
                                }`}
                                title="Open Service Time & Coverage"
                              >
                                <Clock className="w-2.5 h-2.5" />
                                <span>
                                  {effortSummary.isRecurring
                                    ? effortSummary.allowanceState === 'configured'
                                      ? `${formatDurationMinutes(
                                          effortSummary.includedMinutesLogged
                                        )} / ${formatDurationMinutes(
                                          effortSummary.includedMinutesAllowance || 0
                                        )} incl.${
                                          effortSummary.allowanceOverrunMinutes
                                            ? ` (+${formatDurationMinutes(
                                                effortSummary.allowanceOverrunMinutes
                                              )} over)`
                                            : ''
                                        }`
                                      : effortSummary.allowanceState === 'zero_included'
                                      ? `0h incl. · ${formatDurationMinutes(
                                          effortSummary.totalLoggedMinutes
                                        )} logged`
                                      : `${formatDurationMinutes(
                                          effortSummary.totalLoggedMinutes
                                        )} logged in period`
                                    : `${formatDurationMinutes(
                                        effortSummary.totalLoggedMinutes
                                      )} logged`}
                                </span>
                              </button>
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            <button
                              type="button"
                              onClick={() => client && onSelectClient(client.id)}
                              className="font-medium text-zinc-800 dark:text-zinc-200 hover:underline block text-left"
                            >
                              {client?.name || '—'}
                            </button>
                            {website && (
                              <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                                Asset: {website.name}
                              </div>
                            )}
                            {project && (
                              <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                                {onInspectProject ? (
                                  <button
                                    type="button"
                                    onClick={() => onInspectProject(project.id)}
                                    className="hover:underline text-[#0066CC] dark:text-[#0A84FF]"
                                  >
                                    Project: {project.name}
                                  </button>
                                ) : (
                                  <span>Project: {project.name}</span>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                            <div className="font-semibold text-[#111114] dark:text-[#F5F5F7]">
                              {formatMoneyMinor(srv.sellingPriceMinor, srv.currency)}
                            </div>
                            <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                              Cost est.{' '}
                              {srv.directCostMinor !== null && srv.directCostMinor !== undefined
                                ? formatMoneyMinor(srv.directCostMinor, srv.currency)
                                : '—'}
                            </div>
                            {(linkedServiceExpenses.length > 0 ||
                              linkedServiceSchedules.length > 0) && (
                              <div className="text-[10px] font-sans text-zinc-600 dark:text-zinc-400 mt-0.5">
                                Linked: {linkedServiceExpenses.length} exp ·{' '}
                                {linkedServiceSchedules.length} sched
                                {hasSharedServiceCost ? ' (Shared)' : ''}
                              </div>
                            )}
                            {costOverlap.hasOverlap && (
                              <div
                                className="text-[10px] font-sans font-medium text-amber-700 dark:text-amber-400 mt-0.5"
                                title="This service has both an estimated directCostMinor and linked supplier expenses/schedules. They are kept separate so costs are never double-counted."
                              >
                                Est. cost + linked expense (
                                {costOverlap.linkedActiveExpensesCount +
                                  costOverlap.linkedActiveSchedulesCount}
                                )
                              </div>
                            )}
                          </td>
                          <td className="py-3.5 px-4">
                            <ServiceStatusLabel status={srv.status} />
                          </td>
                          <td className="py-3.5 px-4">
                            {isOneTime ? (
                              <div className="space-y-0.5">
                                <span className="text-[11px] font-medium text-zinc-700 dark:text-zinc-300">
                                  One-time delivery
                                </span>
                                <div className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                                  {srv.performedDate || srv.startDate
                                    ? formatWorkspaceDate(
                                        srv.performedDate || srv.startDate,
                                        workspace.dateFormat
                                      )
                                    : 'No date set'}
                                </div>
                              </div>
                            ) : (
                              <>
                                <div className="font-mono tabular-nums text-zinc-800 dark:text-zinc-200">
                                  {formatWorkspaceDate(srv.nextRenewalDate, workspace.dateFormat)}
                                </div>
                                <div className="mt-0.5">
                                  <RenewalWindowLabel
                                    window={window}
                                    daysUntilRenewal={daysUntilRenewal}
                                  />
                                </div>
                              </>
                            )}
                          </td>
                          <td className="py-3.5 px-4">
                            {billingSummary ? (
                              <div className="space-y-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <ServiceBillingStatusLabel status={billingSummary.status} />
                                  {billingSummary.isSharedCharge && (
                                    <span
                                      className="px-1.5 py-0.5 text-[10px] font-medium rounded bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-900"
                                      title="Covered by a shared quote or project conversion charge."
                                    >
                                      Shared charge
                                    </span>
                                  )}
                                </div>

                                {primaryCharge ? (
                                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400 space-y-0.5">
                                    <div className="tabular-nums">
                                      {primaryCharge.remainingMinor > 0 ? (
                                        <span>
                                          Rem:{' '}
                                          <strong className="text-zinc-800 dark:text-zinc-200">
                                            {formatMoneyMinor(
                                              primaryCharge.remainingMinor,
                                              primaryCharge.currency
                                            )}
                                          </strong>{' '}
                                          · Due{' '}
                                          {formatWorkspaceDate(
                                            primaryCharge.dueDate,
                                            workspace.dateFormat
                                          )}
                                        </span>
                                      ) : (
                                        <span>
                                          Paid{' '}
                                          {formatMoneyMinor(
                                            primaryCharge.paidMinor,
                                            primaryCharge.currency
                                          )}
                                        </span>
                                      )}
                                    </div>
                                    {!isOneTime &&
                                      billingSummary.historicalUnpaidCharges.length > 0 && (
                                        <div className="text-[10px] text-amber-700 dark:text-amber-300 font-medium">
                                          +{billingSummary.historicalUnpaidCharges.length} prior
                                          unpaid period(s)
                                        </div>
                                      )}
                                    {onInspectCharge && (
                                      <button
                                        type="button"
                                        onClick={() => onInspectCharge(primaryCharge.id)}
                                        className="inline-flex items-center gap-0.5 text-[11px] text-[#0066CC] dark:text-[#0A84FF] hover:underline font-medium"
                                      >
                                        <span>Open charge</span>
                                        <ArrowUpRight className="w-3 h-3" />
                                      </button>
                                    )}
                                  </div>
                                ) : (
                                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                                    {isOneTime
                                      ? 'No charge created yet'
                                      : srv.paymentDueDate
                                      ? `Due ${formatWorkspaceDate(
                                          srv.paymentDueDate,
                                          workspace.dateFormat
                                        )}`
                                      : 'Not billed yet'}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <span className="text-zinc-400">—</span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-zinc-600 dark:text-zinc-300">
                            {isOneTime ? (
                              <span className="text-zinc-400">—</span>
                            ) : (
                              <>
                                <div>{srv.provider || '—'}</div>
                                <div className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                                  {formatWorkspaceDate(
                                    srv.providerRenewalDate,
                                    workspace.dateFormat
                                  )}{' '}
                                  · {srv.providerAutoRenew ? 'Auto-renew ON' : 'Manual'}
                                </div>
                              </>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                              {isOneTime ? (
                                <>
                                  {billingSummary?.canCreateCharge && onOpenCreateServiceCharge && (
                                    <button
                                      type="button"
                                      onClick={() => onOpenCreateServiceCharge(srv, false)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md yille-btn-secondary whitespace-nowrap shrink-0"
                                    >
                                      <Receipt className="w-3 h-3" />
                                      <span>Create charge</span>
                                    </button>
                                  )}
                                  {primaryCharge &&
                                    !primaryCharge.isVoid &&
                                    primaryCharge.remainingMinor > 0 && (
                                      <button
                                        type="button"
                                        onClick={() => onOpenRecordPayment(primaryCharge)}
                                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md yille-btn-secondary whitespace-nowrap shrink-0"
                                      >
                                        <CreditCard className="w-3 h-3" />
                                        <span>Pay</span>
                                      </button>
                                    )}
                                </>
                              ) : (
                                <>
                                  {srv.status === 'proposed' ||
                                  srv.status === 'pending_activation' ? (
                                    <>
                                      {onOpenCreateServiceCharge && (
                                        <button
                                          type="button"
                                          onClick={() => onOpenCreateServiceCharge(srv, true)}
                                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md yille-btn-primary whitespace-nowrap shrink-0"
                                          title="Activate this recurring service and create the client charge for its initial coverage period"
                                        >
                                          <Receipt className="w-3 h-3" />
                                          <span>Activate &amp; bill</span>
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() =>
                                          onOpenEditService({ ...srv, status: 'active' })
                                        }
                                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md yille-btn-secondary whitespace-nowrap shrink-0"
                                      >
                                        <span>Activate</span>
                                      </button>
                                    </>
                                  ) : (
                                    <>
                                      {billingSummary?.canCreateCharge &&
                                        onOpenCreateServiceCharge && (
                                          <button
                                            type="button"
                                            onClick={() => onOpenCreateServiceCharge(srv, false)}
                                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md yille-btn-secondary whitespace-nowrap shrink-0"
                                            title="Bill the current active coverage period without waiting for next renewal"
                                          >
                                            <Receipt className="w-3 h-3" />
                                            <span>Bill period</span>
                                          </button>
                                        )}
                                      <button
                                        type="button"
                                        onClick={() => onOpenRenewService(srv)}
                                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md yille-btn-secondary whitespace-nowrap shrink-0"
                                      >
                                        <RefreshCw className="w-3 h-3" />
                                        <span>Renew</span>
                                      </button>
                                    </>
                                  )}
                                </>
                              )}
                              <button
                                type="button"
                                onClick={() => setTimeCoverageServiceId(srv.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md yille-btn-secondary whitespace-nowrap shrink-0"
                                title="Open Time & Coverage for this service"
                              >
                                <Clock className="w-3 h-3" />
                                <span>Time &amp; Coverage</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => onOpenEditService(srv)}
                                className="p-1 text-zinc-500 hover:text-[#111114] dark:hover:text-[#F5F5F7]"
                                aria-label={`Edit ${srv.name}`}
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
        </>
      ) : activeTab === 'catalog' ? (
        <div className="space-y-4">
          {/* Catalog Filter Bar */}
          <div className="rounded-xl yille-solid-card p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: 'all', label: 'All Types' },
                { id: 'recurring', label: 'Recurring Items' },
                { id: 'one_time', label: 'One-Time Items' },
              ].map((btn) => (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => setCatalogBillingFilter(btn.id as 'all' | ServiceBillingType)}
                  className={`px-2.5 py-1.5 text-xs rounded-lg transition-all whitespace-nowrap shrink-0 ${
                    catalogBillingFilter === btn.id
                      ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 font-semibold'
                      : 'bg-zinc-100 dark:bg-zinc-800/80 font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/80 dark:hover:bg-zinc-700'
                  }`}
                >
                  {btn.label}
                </button>
              ))}

              <span className="mx-1 text-zinc-300 dark:text-zinc-700">|</span>

              {[
                { id: 'active', label: 'Active' },
                { id: 'archived', label: 'Archived' },
                { id: 'all', label: 'All Statuses' },
              ].map((btn) => (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() =>
                    setCatalogStatusFilter(btn.id as 'active' | 'archived' | 'all')
                  }
                  className={`px-2.5 py-1.5 text-xs rounded-lg transition-all whitespace-nowrap shrink-0 ${
                    catalogStatusFilter === btn.id
                      ? 'bg-[#0066CC] text-white dark:bg-[#0A84FF] font-semibold'
                      : 'bg-zinc-100 dark:bg-zinc-800/80 font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/80 dark:hover:bg-zinc-700'
                  }`}
                >
                  {btn.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <input
                type="search"
                value={catalogSearch}
                onChange={(e) => setCatalogSearch(e.target.value)}
                placeholder="Search catalog items..."
                className="px-3 py-1.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] min-w-[200px]"
              />
              {onOpenNewCatalogItem && (
                <button
                  type="button"
                  onClick={() => onOpenNewCatalogItem()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg yille-btn-primary"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New catalog item</span>
                </button>
              )}
            </div>
          </div>

          {/* Catalog Table */}
          <div className="rounded-xl yille-solid-card overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[var(--border-subtle)] bg-[var(--surface-elevated)] flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
                  Reusable Service Catalog ({filteredCatalogItems.length})
                </h3>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
                  Studio-only definitions of recurring and one-time offerings. Catalog items never
                  affect client balances or revenue forecasts until assigned to a client service or
                  quote.
                </p>
              </div>
            </div>

            {serviceCatalogItems.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <p className="text-sm font-medium text-[#111114] dark:text-[#F5F5F7]">
                  Your service catalog is empty.
                </p>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 max-w-md mx-auto">
                  Define reusable offerings like Annual Hosting, Care Plans, Technical Audits, or
                  Speed Optimization so you can quickly add them to client services and quotes.
                </p>
                {onOpenNewCatalogItem && (
                  <div className="flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => onOpenNewCatalogItem('recurring')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg yille-btn-primary"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add recurring catalog item</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenNewCatalogItem('one_time')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg yille-btn-secondary"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add one-time catalog item</span>
                    </button>
                  </div>
                )}
              </div>
            ) : filteredCatalogItems.length === 0 ? (
              <div className="p-10 text-center text-xs text-zinc-600 dark:text-zinc-400">
                No catalog items match the current filter.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] text-xs font-semibold text-zinc-600 dark:text-zinc-400 bg-[var(--surface-elevated)]">
                      <th className="py-3 px-4">Catalog Item &amp; Scope</th>
                      <th className="py-3 px-4">Category &amp; Type</th>
                      <th className="py-3 px-4 text-right">Default Price</th>
                      <th className="py-3 px-4 text-right">Est. Direct Cost</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
                    {filteredCatalogItems.map((item) => {
                      const isOneTime = item.billingType === 'one_time';
                      return (
                        <tr
                          key={item.id}
                          className="hover:bg-zinc-50/90 dark:hover:bg-zinc-800/40 transition-colors"
                        >
                          <td className="py-3.5 px-4">
                            <div className="font-semibold text-[#111114] dark:text-[#F5F5F7]">
                              {item.name}
                            </div>
                            {item.description && (
                              <div className="text-[11px] text-zinc-600 dark:text-zinc-300 mt-0.5">
                                {item.description}
                              </div>
                            )}
                            {item.defaultScope && (
                              <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 line-clamp-1">
                                Scope: {item.defaultScope}
                              </div>
                            )}
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`px-1.5 py-0.5 text-[10px] font-medium rounded border ${
                                  isOneTime
                                    ? 'bg-indigo-50/80 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-900'
                                    : 'bg-zinc-100 text-zinc-700 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700'
                                }`}
                              >
                                {isOneTime
                                  ? 'One-time'
                                  : `Recurring · ${item.billingInterval || 'annual'}`}
                              </span>
                              <span className="text-[11px] text-zinc-500 capitalize">
                                {item.category}
                              </span>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono font-semibold tabular-nums text-[#111114] dark:text-[#F5F5F7]">
                            {formatMoneyMinor(item.defaultPriceMinor, item.currency)}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums text-zinc-600 dark:text-zinc-400">
                            {item.directCostMinor !== null && item.directCostMinor !== undefined
                              ? formatMoneyMinor(item.directCostMinor, item.currency)
                              : '—'}
                          </td>
                          <td className="py-3.5 px-4">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 text-[11px] font-medium rounded-md ${
                                item.status === 'active'
                                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                  : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400'
                              }`}
                            >
                              {item.status === 'active' ? 'Active' : 'Archived'}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <div className="inline-flex items-center justify-end gap-2">
                              {item.status === 'active' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUseCatalogItemForService
                                      ? onUseCatalogItemForService(item)
                                      : onOpenNewService({
                                          defaultBillingType: item.billingType,
                                          catalogItem: item,
                                        })
                                  }
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md yille-btn-secondary whitespace-nowrap shrink-0"
                                >
                                  <Plus className="w-3 h-3" />
                                  <span>Use for client</span>
                                </button>
                              )}
                              {onOpenEditCatalogItem && (
                                <button
                                  type="button"
                                  onClick={() => onOpenEditCatalogItem(item)}
                                  className="p-1 text-zinc-500 hover:text-[#111114] dark:hover:text-[#F5F5F7]"
                                  aria-label={`Edit ${item.name}`}
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {onArchiveCatalogItem && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onArchiveCatalogItem(
                                      item,
                                      item.status === 'active' ? 'archived' : 'active'
                                    )
                                  }
                                  className="p-1 text-zinc-500 hover:text-[#111114] dark:hover:text-[#F5F5F7]"
                                  title={
                                    item.status === 'active'
                                      ? 'Archive catalog item'
                                      : 'Restore catalog item'
                                  }
                                >
                                  {item.status === 'active' ? (
                                    <Archive className="w-3.5 h-3.5" />
                                  ) : (
                                    <RotateCcw className="w-3.5 h-3.5" />
                                  )}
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
        </div>
      ) : (
        <div className="space-y-5">
          {/* Active Renewal Schedule Queue */}
          <div className="rounded-xl yille-solid-card overflow-hidden">
            <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
                  Upcoming &amp; Overdue Service Renewals ({activeRenewalQueue.length})
                </h3>
                <p className="text-xs text-zinc-600 dark:text-zinc-400">
                  Active recurring services ordered by next renewal date. One-time services are
                  excluded from renewal queues.
                </p>
              </div>
            </div>
            {activeRenewalQueue.length === 0 ? (
              <div className="p-8 text-center text-xs text-zinc-600 dark:text-zinc-400">
                No active recurring services scheduled for renewal.
              </div>
            ) : (
              <div className="divide-y divide-[var(--border-subtle)] text-xs">
                {activeRenewalQueue.map(({ service: srv, window, daysUntilRenewal }) => {
                  const client = clientMap.get(srv.clientId);
                  const website = srv.websiteId ? websiteMap.get(srv.websiteId) : undefined;
                  return (
                    <div
                      key={srv.id}
                      className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-4 hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-[#111114] dark:text-[#F5F5F7] flex items-center gap-2">
                          <span>{srv.name}</span>
                          <span className="text-[11px] font-normal text-zinc-500 capitalize">
                            ({srv.category} · {srv.billingInterval})
                          </span>
                        </div>
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => client && onSelectClient(client.id)}
                            className="font-medium text-zinc-700 dark:text-zinc-300 hover:underline"
                          >
                            {client?.name || '—'}
                          </button>
                          {website && (
                            <>
                              <span>·</span>
                              <span>Asset: {website.name}</span>
                            </>
                          )}
                          <span>·</span>
                          <span className="font-mono tabular-nums">
                            Next renewal:{' '}
                            {formatWorkspaceDate(srv.nextRenewalDate, workspace.dateFormat)}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="font-mono font-semibold text-[#111114] dark:text-[#F5F5F7] tabular-nums">
                          {formatMoneyMinor(srv.sellingPriceMinor, srv.currency)}
                        </span>
                        <RenewalWindowLabel window={window} daysUntilRenewal={daysUntilRenewal} />
                        <button
                          type="button"
                          onClick={() => onOpenRenewService(srv)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md yille-btn-secondary"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>Renew</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Historical Renewal Snapshots Table */}
          <div className="rounded-xl yille-solid-card overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[var(--border-subtle)] bg-[var(--surface-elevated)]">
              <h3 className="text-sm font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
                Renewal History Snapshots ({renewals.length})
              </h3>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
                Each renewal record is an immutable historical snapshot of coverage dates, agreed
                selling price, and direct cost at the moment of renewal. Editing current service or
                catalog prices never alters these records.
              </p>
            </div>
            {renewals.length === 0 ? (
              <div className="p-10 text-center text-xs text-zinc-600 dark:text-zinc-400">
                No historical renewal snapshots recorded yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] text-xs font-semibold text-zinc-600 dark:text-zinc-400 bg-[var(--surface-elevated)]">
                      <th className="py-3 px-4">Service &amp; Client</th>
                      <th className="py-3 px-4">Coverage Period Snapshot</th>
                      <th className="py-3 px-4 text-right">Agreed Price Snapshot</th>
                      <th className="py-3 px-4 text-right">Direct Cost Snapshot</th>
                      <th className="py-3 px-4">Linked Charge</th>
                      <th className="py-3 px-4">Outcome &amp; Recorded At</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
                    {renewals.map((ren) => {
                      const srv = services.find((s) => s.id === ren.serviceId);
                      const client = clientMap.get(ren.clientId);
                      const charge = ren.chargeId ? chargeMap.get(ren.chargeId) : undefined;
                      const chargeStatus = charge ? deriveChargeStatus(charge, todayISO) : null;

                      return (
                        <tr key={ren.id} className="hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40">
                          <td className="py-3.5 px-4">
                            <div className="font-semibold text-[#111114] dark:text-[#F5F5F7]">
                              {srv?.name || ren.serviceId}
                            </div>
                            <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                              {client?.name || '—'}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 font-mono tabular-nums text-zinc-800 dark:text-zinc-200">
                            {formatWorkspaceDate(ren.coverageStart, workspace.dateFormat)} →{' '}
                            {formatWorkspaceDate(ren.coverageEnd, workspace.dateFormat)}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono font-semibold tabular-nums text-[#111114] dark:text-[#F5F5F7]">
                            {formatMoneyMinor(ren.sellingPriceMinor, ren.currency)}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums text-zinc-600 dark:text-zinc-400">
                            {ren.directCostMinor !== null && ren.directCostMinor !== undefined
                              ? formatMoneyMinor(ren.directCostMinor, ren.currency)
                              : '—'}
                          </td>
                          <td className="py-3.5 px-4">
                            {charge && chargeStatus ? (
                              <div className="flex items-center gap-2">
                                <ChargeStatusLabel status={chargeStatus} />
                                {onInspectCharge && (
                                  <button
                                    type="button"
                                    onClick={() => onInspectCharge(charge.id)}
                                    className="text-[11px] text-[#0066CC] dark:text-[#0A84FF] hover:underline"
                                  >
                                    Open
                                  </button>
                                )}
                                {!charge.isVoid && charge.remainingMinor > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => onOpenRecordPayment(charge)}
                                    className="text-[11px] yille-link"
                                  >
                                    Pay
                                  </button>
                                )}
                              </div>
                            ) : (
                              <span className="text-zinc-400">—</span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-zinc-600 dark:text-zinc-400">
                            <span className="capitalize font-medium text-zinc-800 dark:text-zinc-200">
                              {ren.outcome}
                            </span>
                            <span className="mx-1.5">·</span>
                            <span className="font-mono text-[11px]">
                              {ren.createdAt.slice(0, 10)}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {timeCoverageServiceId && (
        (() => {
          const targetSrv = services.find((s) => s.id === timeCoverageServiceId);
          if (!targetSrv) return null;
          return (
            <ServiceTimeAndCoverageModal
              service={targetSrv}
              onClose={() => setTimeCoverageServiceId(null)}
              onOpenLogTime={(prefill) => onOpenLogTime && onOpenLogTime(prefill)}
              onEditTimeEntry={(entry) => onEditTimeEntry && onEditTimeEntry(entry)}
            />
          );
        })()
      )}
    </div>
  );
}

// Billing View (Charges, Payments & Expenses)
export function ChargesAndPaymentsView({
  workspace,
  clients,
  websites = [],
  projects = [],
  quotes = [],
  services = [],
  charges,
  payments,
  suppliers = [],
  expenses = [],
  expensePayments = [],
  recurringExpenseSchedules = [],
  initialBillingTab = 'charges',
  focusedChargeId = null,
  onClearFocusedCharge,
  onOpenNewCharge,
  onOpenRecordPayment,
  onVoidCharge,
  onSelectClient,
  onInspectService,
  onInspectProject,
  onInspectQuote,
  onSaveSupplier,
  onArchiveSupplier,
  onSaveExpense,
  onVoidExpense,
  onRecordSupplierPayment,
  onSaveRecurringExpenseSchedule,
  onCreateExpenseFromSchedule,
}: {
  workspace: Workspace;
  clients: Client[];
  websites?: Website[];
  projects?: Project[];
  quotes?: Quote[];
  services?: Service[];
  charges: Charge[];
  payments: Payment[];
  suppliers?: Supplier[];
  expenses?: Expense[];
  expensePayments?: ExpensePayment[];
  recurringExpenseSchedules?: RecurringExpenseSchedule[];
  initialBillingTab?: 'charges' | 'payments' | 'expenses';
  focusedChargeId?: string | null;
  onClearFocusedCharge?: () => void;
  onOpenNewCharge: () => void;
  onOpenRecordPayment: (charge: Charge) => void;
  onVoidCharge: (charge: Charge, reason: string) => Promise<void>;
  onSelectClient: (clientId: string) => void;
  onInspectService?: (serviceId: string) => void;
  onInspectProject?: (projectId: string) => void;
  onInspectQuote?: (quoteId: string) => void;
  onSaveSupplier?: (
    data: {
      name: string;
      category: SupplierCategory;
      contactEmail: string;
      website: string;
      billingDetails: string;
      notes: string;
      status: SupplierStatus;
    },
    existingSupplier?: Supplier
  ) => Promise<void>;
  onArchiveSupplier?: (supplier: Supplier, nextStatus: SupplierStatus) => Promise<void>;
  onSaveExpense?: (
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
    existingExpense?: Expense
  ) => Promise<void>;
  onVoidExpense?: (expense: Expense, reason: string) => Promise<void>;
  onRecordSupplierPayment?: (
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
  onSaveRecurringExpenseSchedule?: (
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
    existingSchedule?: RecurringExpenseSchedule
  ) => Promise<void>;
  onCreateExpenseFromSchedule?: (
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
  const [activeView, setActiveView] = useState<'charges' | 'payments' | 'expenses'>(
    initialBillingTab
  );
  const [statusFilter, setStatusFilter] = useState<'all' | DerivedChargeStatus>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | Charge['sourceType']>('all');
  const [voidingChargeId, setVoidingChargeId] = useState<string | null>(null);
  const [voidReason, setVoidReason] = useState('');
  const todayISO = getTodayISO();

  useEffect(() => {
    setActiveView(initialBillingTab);
  }, [initialBillingTab]);

  useEffect(() => {
    if (focusedChargeId) {
      setActiveView('charges');
      setStatusFilter('all');
      setSourceFilter('all');
    }
  }, [focusedChargeId]);

  const clientMap = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);
  const serviceMap = useMemo(() => new Map(services.map((s) => [s.id, s])), [services]);
  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const quoteMap = useMemo(() => new Map(quotes.map((q) => [q.id, q])), [quotes]);

  const filteredCharges = useMemo(() => {
    return charges.filter((c) => {
      const derived = deriveChargeStatus(c, todayISO);
      if (statusFilter !== 'all' && derived !== statusFilter) return false;
      if (sourceFilter !== 'all' && c.sourceType !== sourceFilter) return false;
      return true;
    });
  }, [charges, statusFilter, sourceFilter, todayISO]);

  const nonVoidCharges = charges.filter((c) => !c.isVoid);
  const allNonVoidPaid =
    nonVoidCharges.length > 0 && nonVoidCharges.every((c) => c.remainingMinor === 0);

  return (
    <div className="space-y-5">
      {/* Page Heading */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="yille-page-title text-[#111114] dark:text-[#F5F5F7]">Billing</h2>
          <p className="text-xs text-zinc-600 dark:text-zinc-400">
            Manage client charges and payments alongside studio expenses and supplier renewals.
          </p>
        </div>

        {activeView !== 'expenses' && (
          <button
            type="button"
            onClick={onOpenNewCharge}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg yille-btn-primary whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Charge</span>
          </button>
        )}
      </div>

      {/* View Switcher: "Charges", "Payments", and "Expenses" */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div
          className="flex items-center gap-1 p-1 rounded-xl liquid-glass-control max-w-full overflow-x-auto scrollbar-none"
          role="tablist"
          aria-label="Billing views"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeView === 'charges'}
            onClick={() => setActiveView('charges')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap shrink-0 ${
              activeView === 'charges'
                ? 'bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] shadow-xs'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-[#111114] dark:hover:text-[#F5F5F7]'
            }`}
          >
            Charges ({charges.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeView === 'payments'}
            onClick={() => setActiveView('payments')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap shrink-0 ${
              activeView === 'payments'
                ? 'bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] shadow-xs'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-[#111114] dark:hover:text-[#F5F5F7]'
            }`}
          >
            Payments ({payments.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeView === 'expenses'}
            onClick={() => setActiveView('expenses')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap shrink-0 ${
              activeView === 'expenses'
                ? 'bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] shadow-xs'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-[#111114] dark:hover:text-[#F5F5F7]'
            }`}
          >
            Expenses ({expenses.filter((e) => e.status === 'active').length})
          </button>
        </div>

        {focusedChargeId && onClearFocusedCharge && (
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-900 text-xs text-blue-800 dark:text-blue-200">
            <span>Highlighting linked charge</span>
            <button
              type="button"
              onClick={onClearFocusedCharge}
              className="underline font-medium ml-1"
            >
              Clear highlight
            </button>
          </div>
        )}
      </div>

      {activeView === 'expenses' ? (
        <ExpensesAndSuppliersSection
          suppliers={suppliers}
          expenses={expenses}
          expensePayments={expensePayments}
          schedules={recurringExpenseSchedules}
          websites={websites}
          services={services}
          clients={clients}
          defaultCurrency={workspace.defaultCurrency}
          dateFormat={workspace.dateFormat}
          onSaveSupplier={onSaveSupplier || (async () => {})}
          onArchiveSupplier={onArchiveSupplier || (async () => {})}
          onSaveExpense={onSaveExpense || (async () => {})}
          onVoidExpense={onVoidExpense || (async () => {})}
          onRecordSupplierPayment={onRecordSupplierPayment || (async () => {})}
          onSaveSchedule={onSaveRecurringExpenseSchedule || (async () => {})}
          onCreateExpenseFromSchedule={onCreateExpenseFromSchedule || (async () => {})}
        />
      ) : activeView === 'charges' ? (
        <>
          {/* Filter Bar */}
          <div className="rounded-xl yille-solid-card p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: 'all', label: 'All Charges' },
                { id: 'unpaid', label: 'Unpaid' },
                { id: 'partially_paid', label: 'Partially Paid' },
                { id: 'overdue', label: 'Overdue' },
                { id: 'paid', label: 'Paid' },
                { id: 'void', label: 'Void' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id as 'all' | DerivedChargeStatus)}
                  className={`px-2.5 py-1.5 text-xs rounded-lg transition-all whitespace-nowrap shrink-0 ${
                    statusFilter === tab.id
                      ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 font-semibold'
                      : 'bg-zinc-100 dark:bg-zinc-800/80 font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/80 dark:hover:bg-zinc-700'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <select
              aria-label="Filter charges by source"
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value as 'all' | Charge['sourceType'])}
              className="px-3 py-1.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
            >
              <option value="all">All Sources</option>
              <option value="project">Project fees &amp; quote conversions</option>
              <option value="service_one_time">One-time client services</option>
              <option value="service_renewal">Recurring service periods &amp; renewals</option>
              <option value="additional_work">Additional billable work</option>
            </select>
          </div>

          {/* Charges Ledger */}
          <div className="rounded-xl yille-solid-card overflow-hidden">
            {charges.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <p className="text-sm font-medium text-[#111114] dark:text-[#F5F5F7]">
                  No charges yet.
                </p>
                <p className="text-xs text-zinc-600 dark:text-zinc-400">
                  Create a charge from a project, one-time service, recurring service period, or
                  additional billable work.
                </p>
                <button
                  type="button"
                  onClick={onOpenNewCharge}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg yille-btn-primary"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create charge</span>
                </button>
              </div>
            ) : filteredCharges.length === 0 ? (
              <div className="p-10 text-center text-xs text-zinc-600 dark:text-zinc-400">
                {allNonVoidPaid &&
                sourceFilter === 'all' &&
                (statusFilter === 'unpaid' ||
                  statusFilter === 'overdue' ||
                  statusFilter === 'partially_paid')
                  ? 'All charges are paid.'
                  : 'No charges match the current filter.'}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] text-xs font-semibold text-zinc-600 dark:text-zinc-400 bg-[var(--surface-elevated)]">
                      <th className="py-3 px-4">Description &amp; Traceable Source</th>
                      <th className="py-3 px-4">Client</th>
                      <th className="py-3 px-4">Issue &amp; Due Date</th>
                      <th className="py-3 px-4 text-right">Amount</th>
                      <th className="py-3 px-4 text-right">Paid</th>
                      <th className="py-3 px-4 text-right">Remaining</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
                    {filteredCharges.map((chg) => {
                      const client = clientMap.get(chg.clientId);
                      const status = deriveChargeStatus(chg, todayISO);
                      const chargePayments = payments.filter((p) => p.chargeId === chg.id);
                      const linkedServiceId =
                        chg.serviceId ||
                        ((chg.sourceType === 'service_one_time' ||
                          chg.sourceType === 'service_renewal') &&
                        chg.sourceId
                          ? chg.sourceId
                          : '');
                      const linkedService = linkedServiceId
                        ? serviceMap.get(linkedServiceId)
                        : undefined;
                      const linkedProjectId =
                        chg.projectId ||
                        (chg.sourceType === 'project' && chg.sourceId ? chg.sourceId : '');
                      const linkedProject = linkedProjectId
                        ? projectMap.get(linkedProjectId)
                        : undefined;
                      const linkedQuote = chg.quoteId ? quoteMap.get(chg.quoteId) : undefined;
                      const coveredServicesCount = (chg.coveredServiceIds || []).length;
                      const isFocused = focusedChargeId === chg.id;

                      return (
                        <React.Fragment key={chg.id}>
                          <tr
                            className={`transition-colors ${
                              isFocused
                                ? 'bg-blue-50/70 dark:bg-blue-950/30'
                                : 'hover:bg-zinc-50/90 dark:hover:bg-zinc-800/40'
                            }`}
                          >
                            <td className="py-3.5 px-4">
                              <div className="font-semibold text-[#111114] dark:text-[#F5F5F7] flex flex-wrap items-center gap-1.5">
                                <span>{chg.description}</span>
                                {coveredServicesCount > 1 && (
                                  <span
                                    className="px-1.5 py-0.5 text-[10px] font-medium rounded bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-900"
                                    title="This shared charge covers multiple converted services or items without double-counting client balance."
                                  >
                                    Shared ({coveredServicesCount} services)
                                  </span>
                                )}
                                {chg.isDemo && (
                                  <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
                                    [DEMO]
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 flex flex-wrap items-center gap-1.5">
                                <span>
                                  {chg.sourceType === 'project'
                                    ? 'Project / Quote fee'
                                    : chg.sourceType === 'service_one_time'
                                    ? 'One-time service'
                                    : chg.sourceType === 'service_renewal'
                                    ? 'Recurring service period'
                                    : 'Additional work'}
                                </span>
                                {linkedService && onInspectService && (
                                  <>
                                    <span>·</span>
                                    <button
                                      type="button"
                                      onClick={() => onInspectService(linkedService.id)}
                                      className="inline-flex items-center gap-0.5 text-[#0066CC] dark:text-[#0A84FF] hover:underline font-medium"
                                    >
                                      <span>Service: {linkedService.name}</span>
                                      <ArrowUpRight className="w-3 h-3" />
                                    </button>
                                  </>
                                )}
                                {linkedProject && onInspectProject && (
                                  <>
                                    <span>·</span>
                                    <button
                                      type="button"
                                      onClick={() => onInspectProject(linkedProject.id)}
                                      className="inline-flex items-center gap-0.5 text-[#0066CC] dark:text-[#0A84FF] hover:underline font-medium"
                                    >
                                      <span>Project: {linkedProject.name}</span>
                                      <ArrowUpRight className="w-3 h-3" />
                                    </button>
                                  </>
                                )}
                                {linkedQuote && onInspectQuote && (
                                  <>
                                    <span>·</span>
                                    <button
                                      type="button"
                                      onClick={() => onInspectQuote(linkedQuote.id)}
                                      className="inline-flex items-center gap-0.5 text-[#0066CC] dark:text-[#0A84FF] hover:underline font-medium"
                                    >
                                      <span>Quote: {linkedQuote.quoteNumber}</span>
                                      <ArrowUpRight className="w-3 h-3" />
                                    </button>
                                  </>
                                )}
                                {chg.externalInvoiceRef && (
                                  <>
                                    <span>·</span>
                                    <span>Ref: {chg.externalInvoiceRef}</span>
                                  </>
                                )}
                                {chargePayments.length > 0 && (
                                  <>
                                    <span>·</span>
                                    <span>{chargePayments.length} payment entry(s)</span>
                                  </>
                                )}
                              </div>
                            </td>
                            <td className="py-3.5 px-4">
                              <button
                                type="button"
                                onClick={() => client && onSelectClient(client.id)}
                                className="font-medium text-zinc-800 dark:text-zinc-200 hover:underline"
                              >
                                {client?.name || '—'}
                              </button>
                            </td>
                            <td className="py-3.5 px-4 font-mono tabular-nums text-zinc-600 dark:text-zinc-300">
                              <div>{formatWorkspaceDate(chg.issueDate, workspace.dateFormat)}</div>
                              <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                                Due {formatWorkspaceDate(chg.dueDate, workspace.dateFormat)}
                              </div>
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono font-semibold tabular-nums text-[#111114] dark:text-[#F5F5F7]">
                              {formatMoneyMinor(chg.amountMinor, chg.currency)}
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                              {formatMoneyMinor(chg.paidMinor, chg.currency)}
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono font-semibold tabular-nums text-[#111114] dark:text-[#F5F5F7]">
                              {formatMoneyMinor(chg.remainingMinor, chg.currency)}
                            </td>
                            <td className="py-3.5 px-4">
                              <ChargeStatusLabel status={status} />
                            </td>
                            <td className="py-3.5 px-4 text-right">
                              <div className="inline-flex items-center justify-end gap-2">
                                {!chg.isVoid && (
                                  <button
                                    type="button"
                                    onClick={() => onOpenRecordPayment(chg)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md yille-btn-secondary whitespace-nowrap shrink-0"
                                  >
                                    <CreditCard className="w-3 h-3" />
                                    <span>{chg.remainingMinor > 0 ? 'Pay' : 'Adjust'}</span>
                                  </button>
                                )}
                                {!chg.isVoid && chg.paidMinor === 0 && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setVoidingChargeId(
                                        voidingChargeId === chg.id ? null : chg.id
                                      );
                                      setVoidReason('');
                                    }}
                                    className="p-1 text-zinc-400 hover:text-red-600"
                                    title="Void unpaid charge"
                                  >
                                    <Ban className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>

                          {/* Inline Void Confirmation Row */}
                          {voidingChargeId === chg.id && (
                            <tr className="bg-red-50/50 dark:bg-red-950/30">
                              <td colSpan={8} className="px-4 py-3">
                                <div className="flex flex-wrap items-center justify-between gap-3">
                                  <input
                                    type="text"
                                    value={voidReason}
                                    onChange={(e) => setVoidReason(e.target.value)}
                                    placeholder="Reason for voiding this charge (preserved in audit history)..."
                                    className="px-3 py-1.5 text-xs rounded border border-red-300 dark:border-red-800 bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] flex-1 max-w-md"
                                  />
                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => setVoidingChargeId(null)}
                                      className="px-2.5 py-1 text-xs text-zinc-600 dark:text-zinc-400"
                                    >
                                      Cancel
                                    </button>
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        await onVoidCharge(chg, voidReason || 'Voided by user');
                                        setVoidingChargeId(null);
                                      }}
                                      className="px-3 py-1 text-xs font-medium rounded bg-red-600 text-white hover:bg-red-700"
                                    >
                                      Confirm Void
                                    </button>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      ) : (
        /* Payments Received View */
        <div className="rounded-xl yille-solid-card overflow-hidden">
          <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
                Payment Allocations &amp; Adjustments ({payments.length})
              </h3>
              <p className="text-xs text-zinc-600 dark:text-zinc-400">
                Traceable record of all payments received and explicit balance adjustments.
              </p>
            </div>
          </div>
          {payments.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <p className="text-sm font-medium text-[#111114] dark:text-[#F5F5F7]">
                No payments recorded yet.
              </p>
              <p className="text-xs text-zinc-600 dark:text-zinc-400">
                Record a payment from any client charge in the Charges view.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-xs font-semibold text-zinc-600 dark:text-zinc-400 bg-[var(--surface-elevated)]">
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Client &amp; Allocated Charge</th>
                    <th className="py-3 px-4">Method &amp; Reference</th>
                    <th className="py-3 px-4 text-right">Amount</th>
                    <th className="py-3 px-4">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
                  {payments.map((pay) => {
                    const client = clientMap.get(pay.clientId);
                    const charge = charges.find((c) => c.id === pay.chargeId);
                    return (
                      <tr key={pay.id} className="hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40">
                        <td className="py-3 px-4 font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                          {formatWorkspaceDate(pay.paymentDate, workspace.dateFormat)}
                        </td>
                        <td className="py-3 px-4">
                          <button
                            type="button"
                            onClick={() => client && onSelectClient(client.id)}
                            className="font-semibold text-[#111114] dark:text-[#F5F5F7] hover:underline block text-left"
                          >
                            {client?.name || '—'}
                          </button>
                          <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                            {charge?.description || pay.chargeId}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-zinc-600 dark:text-zinc-300">
                          <span className="capitalize">{pay.method.replace('_', ' ')}</span>
                          {pay.reference && (
                            <span className="font-mono text-[11px] text-zinc-400 ml-1.5">
                              ({pay.reference})
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono font-semibold tabular-nums">
                          <span
                            className={
                              pay.amountMinor < 0
                                ? 'text-red-600 dark:text-red-400'
                                : 'text-emerald-700 dark:text-emerald-400'
                            }
                          >
                            {formatMoneyMinor(pay.amountMinor, pay.currency)}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-zinc-600 dark:text-zinc-400">
                          {pay.isCorrection && (
                            <span className="font-semibold text-amber-700 dark:text-amber-400 mr-1.5">
                              [Correction]
                            </span>
                          )}
                          {pay.notes || '—'}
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
    </div>
  );
}
