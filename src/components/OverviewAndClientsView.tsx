import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Archive,
  ArrowLeft,
  Building2,
  Check,
  CheckCircle2,
  Edit3,
  HelpCircle,
  Mail,
  MapPin,
  Phone,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  calculateAnnualizedValueMinor,
  computeDashboardMetrics,
  computeExpenseMetricsByCurrency,
  computeOwnerSetupChecklistState,
  deriveChargeStatus,
  deriveQuoteEffectiveStatus,
  deriveServiceBillingSummary,
  deriveServiceRenewalWindow,
  formatAssetTypeLabel,
  formatMoneyMinor,
  formatQuoteRecurringSummary,
  formatWorkspaceDate,
  resolveAssetType,
  resolveServiceBillingType,
} from '../domain/businessLogic';
import {
  getFailedOverviewDependencies,
  type OverviewDependencyStateMap,
} from '../domain/overviewLoading';
import {
  createClientInvitationRecord,
  getTodayISO,
  revokeClientInvitationRecord,
  revokeClientMembershipRecord,
  rotateClientInvitationTokenRecord,
  setClientPortalAccessEnabledRecord,
} from '../services/workspaceRepository';
import { useWorkspace } from '../context/WorkspaceContext';
import {
  ActivityEvent,
  Charge,
  Client,
  ClientInvitation,
  ClientMembership,
  ClientPortalRole,
  CurrencyCode,
  Expense,
  ExpensePayment,
  NavSection,
  Payment,
  Project,
  Quote,
  RecurringExpenseSchedule,
  RenewalRecord,
  Service,
  Supplier,
  Task,
  Website,
  Workspace,
  WorkspacePortalConfig,
} from '../types/domain';
import {
  ChargeStatusLabel,
  ClientStatusLabel,
  ProjectStatusLabel,
  QuoteStatusLabel,
  RenewalWindowLabel,
  ServiceBillingStatusLabel,
  ServiceStatusLabel,
  TaskPriorityLabel,
  TaskStatusLabel,
  WebsiteStatusLabel,
} from './StatusIndicators';

function formatHumanMonthYear(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length < 2) return isoDate;
  const year = Number(parts[0]);
  const monthIndex = Number(parts[1]) - 1;
  if (Number.isNaN(year) || Number.isNaN(monthIndex)) return isoDate;
  const date = new Date(Date.UTC(year, monthIndex, 1));
  return new Intl.DateTimeFormat('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

export function LoadingSkeletonGrid() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading workspace data">
      <div className="space-y-2">
        <div className="h-6 w-32 bg-zinc-200 dark:bg-zinc-800 rounded animate-pulse" />
        <div className="h-4 w-48 bg-zinc-200/70 dark:bg-zinc-800/70 rounded animate-pulse" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {[1, 2, 3, 4, 5].map((i) => (
          <div
            key={i}
            className="h-32 rounded-xl yille-solid-card p-5 animate-pulse flex flex-col justify-between"
          >
            <div className="h-3 w-28 bg-zinc-200 dark:bg-zinc-800 rounded" />
            <div className="h-7 w-32 bg-zinc-200 dark:bg-zinc-800 rounded" />
            <div className="h-2.5 w-36 bg-zinc-100 dark:bg-zinc-800/70 rounded" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {[1, 2].map((i) => (
          <div
            key={i}
            className="h-64 rounded-xl yille-solid-card p-5 animate-pulse space-y-4"
          >
            <div className="h-4 w-40 bg-zinc-200 dark:bg-zinc-800 rounded" />
            <div className="space-y-3">
              <div className="h-10 bg-zinc-100 dark:bg-zinc-800/60 rounded" />
              <div className="h-10 bg-zinc-100 dark:bg-zinc-800/60 rounded" />
              <div className="h-10 bg-zinc-100 dark:bg-zinc-800/60 rounded" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function OverviewView({
  workspace,
  isOwner,
  dataLoading,
  overviewDependencies,
  error,
  clients,
  quotes = [],
  projects,
  services,
  charges,
  payments,
  suppliers = [],
  expenses = [],
  expensePayments = [],
  recurringExpenseSchedules = [],
  tasks,
  portalConfig = null,
  checklistDismissed = false,
  onDismissChecklist,
  onOpenBusinessDetails,
  onOpenNewQuote,
  onOpenPortalSettings,
  onNavigate,
  onNavigateToExpenses,
  onSelectClient,
  onOpenNewClient,
  onOpenNewProject,
  onOpenNewService,
  onOpenNewCharge,
  onOpenNewTask,
  onOpenRenewService,
  onOpenRecordPayment,
  onSeedDemoData,
  onClearDemoData,
}: {
  workspace: Workspace;
  isOwner: boolean;
  dataLoading: boolean;
  overviewDependencies?: OverviewDependencyStateMap;
  error?: string | null;
  clients: Client[];
  quotes?: Quote[];
  projects: Project[];
  services: Service[];
  charges: Charge[];
  payments: Payment[];
  suppliers?: Supplier[];
  expenses?: Expense[];
  expensePayments?: ExpensePayment[];
  recurringExpenseSchedules?: RecurringExpenseSchedule[];
  tasks: Task[];
  portalConfig?: WorkspacePortalConfig | null;
  checklistDismissed?: boolean;
  onDismissChecklist?: () => void;
  onOpenBusinessDetails?: () => void;
  onOpenNewQuote?: () => void;
  onOpenPortalSettings?: () => void;
  onNavigate: (section: NavSection) => void;
  onNavigateToExpenses?: () => void;
  onSelectClient: (clientId: string) => void;
  onOpenNewClient: () => void;
  onOpenNewProject: () => void;
  onOpenNewService: () => void;
  onOpenNewCharge: () => void;
  onOpenNewTask: () => void;
  onOpenRenewService: (service: Service) => void;
  onOpenRecordPayment: (charge: Charge) => void;
  onSeedDemoData: () => Promise<void>;
  onClearDemoData: () => Promise<void>;
}) {
  const [seeding, setSeeding] = useState(false);
  const todayISO = getTodayISO();
  const currentMonthLabel = useMemo(() => formatHumanMonthYear(todayISO), [todayISO]);

  const metrics = useMemo(
    () =>
      computeDashboardMetrics({
        charges,
        payments,
        services,
        projects,
        tasks,
        referenceDateISO: todayISO,
        primaryCurrency: workspace.defaultCurrency,
      }),
    [charges, payments, services, projects, tasks, todayISO, workspace.defaultCurrency]
  );

  const expenseMetrics = useMemo(
    () =>
      computeExpenseMetricsByCurrency({
        expenses,
        expensePayments,
        schedules: recurringExpenseSchedules,
        referenceDateISO: todayISO,
        primaryCurrency: workspace.defaultCurrency,
      }),
    [
      expenses,
      expensePayments,
      recurringExpenseSchedules,
      todayISO,
      workspace.defaultCurrency,
    ]
  );

  const clientMap = useMemo(() => {
    const map = new Map<string, Client>();
    clients.forEach((c) => map.set(c.id, c));
    return map;
  }, [clients]);

  const supplierMap = useMemo(() => {
    const map = new Map<string, Supplier>();
    suppliers.forEach((s) => map.set(s.id, s));
    return map;
  }, [suppliers]);

  const primaryExpenseTotals = expenseMetrics.byCurrency[workspace.defaultCurrency];
  const hasClients = clients.length > 0;

  // Derive 4-step Owner Setup Checklist directly from saved workspace records
  const checklistState = useMemo(
    () =>
      computeOwnerSetupChecklistState({
        workspace,
        isOwner,
        clientsCount: clients.length,
        quotesCount: quotes.length,
        servicesCount: services.length,
        portalConfig,
        dismissed: checklistDismissed,
      }),
    [workspace, isOwner, clients.length, quotes.length, services.length, portalConfig, checklistDismissed]
  );

  if (dataLoading) {
    return <LoadingSkeletonGrid />;
  }

  const isEmptyWorkspace =
    clients.length === 0 &&
    projects.length === 0 &&
    services.length === 0 &&
    charges.length === 0 &&
    tasks.length === 0;

  if (error && isEmptyWorkspace) {
    return (
      <div className="rounded-xl yille-solid-card p-8 text-center space-y-2">
        <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400 mx-auto" />
        <h2 className="text-base font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
          Unable to load workspace overview
        </h2>
        <p className="text-xs text-zinc-600 dark:text-zinc-400 max-w-md mx-auto">
          {error}
        </p>
      </div>
    );
  }

  const primary = metrics.primaryTotals;
  const secondaryCurrencies = (Object.keys(metrics.totalsByCurrency) as CurrencyCode[]).filter(
    (c) =>
      c !== workspace.defaultCurrency &&
      (metrics.totalsByCurrency[c].outstandingBalanceMinor > 0 ||
        metrics.totalsByCurrency[c].paymentsThisMonthMinor > 0 ||
        metrics.totalsByCurrency[c].annualizedRecurringMinor > 0)
  );

  const nonVoidCharges = charges.filter((c) => !c.isVoid);
  const unsettledCharges = nonVoidCharges
    .filter((c) => c.remainingMinor > 0)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  const failedDependencies = overviewDependencies
    ? getFailedOverviewDependencies(overviewDependencies)
    : [];

  return (
    <div className="space-y-6">
      {failedDependencies.length > 0 && (
        <div
          role="status"
          className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2.5"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
          <div>
            <span className="font-semibold">Some workspace modules could not be synced: </span>
            <span>
              {failedDependencies.map((dep) => dep.label).join(', ')}. Available Overview metrics
              are displayed below.
            </span>
          </div>
        </div>
      )}

      {/* Page Heading inside Content Area */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="yille-page-title text-[#111114] dark:text-[#F5F5F7]">Overview</h2>
          <p className="text-xs text-zinc-600 dark:text-zinc-400">Your studio at a glance.</p>
        </div>
        {isOwner && isEmptyWorkspace && !workspace.hasDemoData && (
          <button
            type="button"
            disabled={seeding}
            onClick={async () => {
              setSeeding(true);
              try {
                await onSeedDemoData();
              } finally {
                setSeeding(false);
              }
            }}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg yille-btn-secondary whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <Sparkles className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
            <span>{seeding ? 'Loading demo data...' : 'Explore with demo data'}</span>
          </button>
        )}
      </div>

      {/* Demo Data Notice */}
      {workspace.hasDemoData && (
        <div className="rounded-xl yille-solid-card px-4 py-3 flex flex-wrap items-center justify-between gap-4">
          <div className="text-xs text-zinc-700 dark:text-zinc-300">
            <span className="font-semibold text-[#111114] dark:text-[#F5F5F7]">
              Demo data active
            </span>
            <span className="mx-2 text-zinc-400">·</span>
            <span>
              This workspace currently includes labeled sample records (Kallisto Ceramics Athens,
              €2,000 e-commerce project, €300 hosting &amp; €25 domain renewals).
            </span>
          </div>
          {isOwner && (
            <button
              type="button"
              disabled={seeding}
              onClick={async () => {
                setSeeding(true);
                try {
                  await onClearDemoData();
                } finally {
                  setSeeding(false);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg yille-btn-secondary whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5 text-zinc-500" />
              <span>{seeding ? 'Clearing...' : 'Remove demo data'}</span>
            </button>
          )}
        </div>
      )}

      {/* Owner Setup Checklist (Dismissible, 4 steps based on persisted records, never hides dashboard metrics) */}
      {checklistState.visible && (
        <div className="rounded-xl yille-solid-card p-5 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
                  Studio setup checklist
                </h3>
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300">
                  {checklistState.requiredStepsCompletedCount} of {checklistState.totalRequiredStepsCount} core steps completed
                </span>
              </div>
              <p className="text-xs text-zinc-600 dark:text-zinc-400">
                Complete your studio profile, add your first client, and configure your services or client portal.
              </p>
            </div>
            {onDismissChecklist && (
              <button
                type="button"
                onClick={onDismissChecklist}
                aria-label="Dismiss setup checklist"
                title="Dismiss setup checklist"
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-zinc-500 hover:text-[#111114] dark:hover:text-[#F5F5F7] rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              >
                <X className="w-3.5 h-3.5" />
                <span>Dismiss</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {checklistState.steps.map((step, idx) => {
              const stepNum = idx + 1;
              return (
                <div
                  key={step.id}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3.5 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start gap-2.5">
                    <span
                      aria-hidden="true"
                      className={`w-6 h-6 rounded-full text-[11px] flex items-center justify-center shrink-0 mt-0.5 tabular-nums ${
                        step.completed
                          ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/35 font-semibold'
                          : 'bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] border border-[var(--border-subtle)] font-semibold'
                      }`}
                    >
                      {step.completed ? <Check className="w-3 h-3" /> : stepNum}
                    </span>
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
                          {step.title}
                        </span>
                        {step.optional && (
                          <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-zinc-200/70 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400">
                            Optional
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-zinc-600 dark:text-zinc-400 leading-relaxed">
                        {step.completed ? 'Completed' : step.description}
                      </p>
                    </div>
                  </div>

                  {!step.completed && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      {step.id === 'business_details' && (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenBusinessDetails ? onOpenBusinessDetails() : onNavigate('settings')
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg yille-btn-primary"
                        >
                          <span>Complete details</span>
                        </button>
                      )}
                      {step.id === 'first_client' && (
                        <button
                          type="button"
                          onClick={onOpenNewClient}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg yille-btn-primary"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add client</span>
                        </button>
                      )}
                      {step.id === 'first_quote_or_service' && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              onOpenNewQuote ? onOpenNewQuote() : onNavigate('quotes')
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg yille-btn-secondary"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Quote</span>
                          </button>
                          <button
                            type="button"
                            onClick={onOpenNewService}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg yille-btn-secondary"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Service</span>
                          </button>
                        </>
                      )}
                      {step.id === 'client_portal' && (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenPortalSettings ? onOpenPortalSettings() : onNavigate('settings')
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg yille-btn-secondary"
                        >
                          <span>Configure portal</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 5 Separate Summary Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {/* 1. Received this month */}
        <div className="rounded-xl yille-solid-card p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 text-xs text-zinc-600 dark:text-zinc-400">
            <span className="font-medium">Received this month</span>
            <span
              title={`Settled client payments recorded in ${currentMonthLabel} (${workspace.defaultCurrency})`}
              aria-label={`Settled client payments recorded in ${currentMonthLabel}`}
              className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 cursor-help"
            >
              <HelpCircle className="w-3.5 h-3.5" />
            </span>
          </div>
          <div className="my-3">
            <div className="yille-kpi-figure text-[#111114] dark:text-[#F5F5F7]">
              {formatMoneyMinor(primary.paymentsThisMonthMinor, workspace.defaultCurrency)}
            </div>
          </div>
          <div className="text-xs text-zinc-600 dark:text-zinc-400">
            {currentMonthLabel}
          </div>
        </div>

        {/* 2. Outstanding */}
        <div className="rounded-xl yille-solid-card p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 text-xs text-zinc-600 dark:text-zinc-400">
            <span className="font-medium">Outstanding</span>
            <button
              type="button"
              onClick={() => onNavigate('billing')}
              className="yille-link"
            >
              Billing
            </button>
          </div>
          <div className="my-3">
            <div className="yille-kpi-figure text-[#111114] dark:text-[#F5F5F7]">
              {formatMoneyMinor(primary.outstandingBalanceMinor, workspace.defaultCurrency)}
            </div>
          </div>
          <div className="text-xs flex items-center gap-1.5">
            {primary.overdueBalanceMinor > 0 ? (
              <span className="font-medium text-red-700 dark:text-red-400 tabular-nums">
                {formatMoneyMinor(primary.overdueBalanceMinor, workspace.defaultCurrency)} overdue
              </span>
            ) : (
              <span className="text-zinc-600 dark:text-zinc-400">
                No overdue balances
              </span>
            )}
          </div>
        </div>

        {/* 3. Annual recurring value */}
        <div className="rounded-xl yille-solid-card p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 text-xs text-zinc-600 dark:text-zinc-400">
            <span className="font-medium">Annual recurring value</span>
            <span
              title={`Expected annualized recurring revenue from active services in ${workspace.defaultCurrency}. Direct cost est.: ${formatMoneyMinor(
                primary.annualizedDirectCostMinor,
                workspace.defaultCurrency
              )}/yr · Margin before labor: ${formatMoneyMinor(
                primary.estimatedRecurringMarginMinor,
                workspace.defaultCurrency
              )}/yr.`}
              aria-label="Expected annualized recurring revenue from active services"
              className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 cursor-help"
            >
              <HelpCircle className="w-3.5 h-3.5" />
            </span>
          </div>
          <div className="my-3">
            <div className="yille-kpi-figure text-[#111114] dark:text-[#F5F5F7]">
              {formatMoneyMinor(primary.annualizedRecurringMinor, workspace.defaultCurrency)}
              <span className="text-xs font-normal text-zinc-500 dark:text-zinc-400 ml-0.5">
                /yr
              </span>
            </div>
          </div>
          <div className="text-xs text-zinc-600 dark:text-zinc-400 tabular-nums">
            Margin before labor{' '}
            {formatMoneyMinor(primary.estimatedRecurringMarginMinor, workspace.defaultCurrency)}
          </div>
        </div>

        {/* 4. Active projects */}
        <div className="rounded-xl yille-solid-card p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 text-xs text-zinc-600 dark:text-zinc-400">
            <span className="font-medium">Active projects</span>
            <button
              type="button"
              onClick={() => onNavigate('projects')}
              className="yille-link"
            >
              Projects
            </button>
          </div>
          <div className="my-3">
            <div className="yille-kpi-figure text-[#111114] dark:text-[#F5F5F7]">
              {metrics.activeProjects.length}
            </div>
          </div>
          <div className="text-xs text-zinc-600 dark:text-zinc-400 tabular-nums">
            {metrics.projectsAwaitingClient.length > 0
              ? `${metrics.projectsAwaitingClient.length} awaiting client`
              : projects.length === 0
              ? 'No projects yet'
              : 'None awaiting client'}
          </div>
        </div>

        {/* 5. Upcoming renewals */}
        <div className="rounded-xl yille-solid-card p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 text-xs text-zinc-600 dark:text-zinc-400">
            <span className="font-medium">Upcoming renewals</span>
            <button
              type="button"
              onClick={() => onNavigate('services')}
              className="yille-link"
            >
              Services
            </button>
          </div>
          <div className="my-3">
            <div className="yille-kpi-figure text-[#111114] dark:text-[#F5F5F7]">
              {metrics.upcomingRenewals.length}
            </div>
          </div>
          <div className="text-xs text-zinc-600 dark:text-zinc-400 tabular-nums">
            {services.length === 0 ? 'No recurring services yet' : 'Next 30 days & past due'}
          </div>
        </div>
      </div>

      {/* Multi-currency separation notice if additional currencies exist */}
      {secondaryCurrencies.length > 0 && (
        <div className="rounded-xl yille-solid-card px-5 py-3.5 flex flex-wrap items-center justify-between gap-4 text-xs">
          <span className="font-medium text-zinc-700 dark:text-zinc-300">
            Additional currency totals (kept separate from {workspace.defaultCurrency}):
          </span>
          <div className="flex flex-wrap items-center gap-6 tabular-nums">
            {secondaryCurrencies.map((curr) => {
              const t = metrics.totalsByCurrency[curr];
              return (
                <div key={curr} className="flex items-center gap-2 text-zinc-600 dark:text-zinc-400">
                  <span className="font-semibold text-[#111114] dark:text-[#F5F5F7]">{curr}:</span>
                  <span>Received {formatMoneyMinor(t.paymentsThisMonthMinor, curr)}</span>
                  <span>·</span>
                  <span>Outstanding {formatMoneyMinor(t.outstandingBalanceMinor, curr)}</span>
                  <span>·</span>
                  <span>Recurring {formatMoneyMinor(t.annualizedRecurringMinor, curr)}/yr</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 2x2 Operational Queues on Neutral Theme-Aware Surfaces */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Queue 1: Upcoming renewals */}
        <section className="rounded-xl yille-solid-card flex flex-col">
          <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
                Upcoming renewals
              </h3>
              <p className="text-xs text-zinc-600 dark:text-zinc-400">
                Services renewing within 30 days or past due
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('services')}
              className="text-xs font-medium yille-link whitespace-nowrap shrink-0"
            >
              All services
            </button>
          </div>
          <div className="divide-y divide-[var(--border-subtle)] flex-1">
            {services.length === 0 ? (
              <div className="p-6 text-center space-y-2.5">
                <p className="text-xs text-zinc-600 dark:text-zinc-400">
                  No recurring services yet.
                </p>
                {hasClients && (
                  <button
                    type="button"
                    onClick={onOpenNewService}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg yille-btn-secondary"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add recurring service</span>
                  </button>
                )}
              </div>
            ) : metrics.upcomingRenewals.length === 0 ? (
              <div className="p-6 text-center text-xs text-zinc-600 dark:text-zinc-400">
                No renewals in the next 30 days.
              </div>
            ) : (
              metrics.upcomingRenewals.slice(0, 6).map(({ service, window, daysUntilRenewal }) => {
                const client = clientMap.get(service.clientId);
                return (
                  <div
                    key={service.id}
                    className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-[#111114] dark:text-[#F5F5F7] truncate">
                          {service.name}
                        </span>
                        {service.isDemo && (
                          <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
                            [DEMO]
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-zinc-600 dark:text-zinc-400 flex flex-wrap items-center gap-1.5 mt-0.5">
                        <button
                          type="button"
                          onClick={() => client && onSelectClient(client.id)}
                          className="hover:underline text-zinc-800 dark:text-zinc-300"
                        >
                          {client?.name || 'Unknown client'}
                        </button>
                        <span>·</span>
                        <span className="tabular-nums">
                          Renews{' '}
                          {formatWorkspaceDate(service.nextRenewalDate, workspace.dateFormat)}
                        </span>
                        <span>·</span>
                        <span className="font-mono tabular-nums text-zinc-800 dark:text-zinc-300">
                          {formatMoneyMinor(service.sellingPriceMinor, service.currency)}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <RenewalWindowLabel window={window} daysUntilRenewal={daysUntilRenewal} />
                      <button
                        type="button"
                        onClick={() => onOpenRenewService(service)}
                        className="px-2.5 py-1.5 text-xs font-medium rounded-lg yille-btn-secondary whitespace-nowrap shrink-0"
                      >
                        Renew
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Queue 2: Overdue charges */}
        <section className="rounded-xl yille-solid-card flex flex-col">
          <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
                Overdue charges
              </h3>
              <p className="text-xs text-zinc-600 dark:text-zinc-400">
                Unsettled client charges requiring payment collection
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('billing')}
              className="text-xs font-medium yille-link whitespace-nowrap shrink-0"
            >
              All charges
            </button>
          </div>
          <div className="divide-y divide-[var(--border-subtle)] flex-1">
            {nonVoidCharges.length === 0 ? (
              <div className="p-6 text-center space-y-2.5">
                <p className="text-xs text-zinc-600 dark:text-zinc-400">No charges yet.</p>
                {hasClients && (
                  <button
                    type="button"
                    onClick={onOpenNewCharge}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg yille-btn-secondary"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Create charge</span>
                  </button>
                )}
              </div>
            ) : unsettledCharges.length === 0 ? (
              <div className="p-6 text-center text-xs text-zinc-600 dark:text-zinc-400">
                All charges are paid.
              </div>
            ) : (
              unsettledCharges.slice(0, 6).map((charge) => {
                const status = deriveChargeStatus(charge, todayISO);
                const client = clientMap.get(charge.clientId);
                return (
                  <div
                    key={charge.id}
                    className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-[#111114] dark:text-[#F5F5F7] truncate">
                          {charge.description}
                        </span>
                        {charge.isDemo && (
                          <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
                            [DEMO]
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-zinc-600 dark:text-zinc-400 flex flex-wrap items-center gap-1.5 mt-0.5">
                        <span>{client?.name || 'Client'}</span>
                        <span>·</span>
                        <span className="tabular-nums">
                          Due {formatWorkspaceDate(charge.dueDate, workspace.dateFormat)}
                        </span>
                        <span>·</span>
                        <span className="font-mono font-medium text-zinc-800 dark:text-zinc-200 tabular-nums">
                          {formatMoneyMinor(charge.remainingMinor, charge.currency)} remaining
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <ChargeStatusLabel status={status} />
                      <button
                        type="button"
                        onClick={() => onOpenRecordPayment(charge)}
                        className="px-2.5 py-1.5 text-xs font-medium rounded-lg yille-btn-secondary whitespace-nowrap shrink-0"
                      >
                        Record payment
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Queue 3: Awaiting client */}
        <section className="rounded-xl yille-solid-card flex flex-col">
          <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
                Awaiting client
              </h3>
              <p className="text-xs text-zinc-600 dark:text-zinc-400">
                Projects waiting on client feedback, assets, or approval
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('projects')}
              className="text-xs font-medium yille-link whitespace-nowrap shrink-0"
            >
              All projects
            </button>
          </div>
          <div className="divide-y divide-[var(--border-subtle)] flex-1">
            {projects.length === 0 ? (
              <div className="p-6 text-center space-y-2.5">
                <p className="text-xs text-zinc-600 dark:text-zinc-400">No projects yet.</p>
                {hasClients && (
                  <button
                    type="button"
                    onClick={onOpenNewProject}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg yille-btn-secondary"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Create project</span>
                  </button>
                )}
              </div>
            ) : metrics.projectsAwaitingClient.length === 0 ? (
              <div className="p-6 text-center text-xs text-zinc-600 dark:text-zinc-400">
                No projects awaiting client input.
              </div>
            ) : (
              metrics.projectsAwaitingClient.map((project) => {
                const client = clientMap.get(project.clientId);
                const doneCount = project.checklist.filter((c) => c.completed).length;
                return (
                  <div
                    key={project.id}
                    className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#111114] dark:text-[#F5F5F7] truncate">
                        {project.name}
                      </div>
                      <div className="text-xs text-zinc-600 dark:text-zinc-400 flex flex-wrap items-center gap-1.5 mt-0.5">
                        <span>{client?.name || 'Client'}</span>
                        <span>·</span>
                        <span className="tabular-nums">
                          Target {formatWorkspaceDate(project.targetDate, workspace.dateFormat)}
                        </span>
                        <span>·</span>
                        <span className="tabular-nums">
                          Checklist {doneCount}/{project.checklist.length}
                        </span>
                      </div>
                    </div>
                    <ProjectStatusLabel status={project.status} />
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Queue 4: Tasks due soon */}
        <section className="rounded-xl yille-solid-card flex flex-col">
          <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
                Tasks due soon
              </h3>
              <p className="text-xs text-zinc-600 dark:text-zinc-400">
                Open studio deliverables and client support tasks
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('tasks')}
              className="text-xs font-medium yille-link whitespace-nowrap shrink-0"
            >
              All tasks
            </button>
          </div>
          <div className="divide-y divide-[var(--border-subtle)] flex-1">
            {tasks.length === 0 ? (
              <div className="p-6 text-center space-y-2.5">
                <p className="text-xs text-zinc-600 dark:text-zinc-400">No tasks yet.</p>
                <button
                  type="button"
                  onClick={onOpenNewTask}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg yille-btn-secondary"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create task</span>
                </button>
              </div>
            ) : metrics.tasksRequiringAttention.length === 0 ? (
              <div className="p-6 text-center text-xs text-zinc-600 dark:text-zinc-400">
                All tasks are complete.
              </div>
            ) : (
              metrics.tasksRequiringAttention.slice(0, 6).map((task) => {
                const client = clientMap.get(task.clientId);
                return (
                  <div
                    key={task.id}
                    className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#111114] dark:text-[#F5F5F7] truncate">
                        {task.title}
                      </div>
                      <div className="text-xs text-zinc-600 dark:text-zinc-400 flex flex-wrap items-center gap-1.5 mt-0.5">
                        {client && (
                          <>
                            <span>{client.name}</span>
                            <span>·</span>
                          </>
                        )}
                        <span className="tabular-nums">
                          Due {formatWorkspaceDate(task.dueDate, workspace.dateFormat)}
                        </span>
                        {task.billingClassification === 'billable_extra' && (
                          <>
                            <span>·</span>
                            <span className="text-amber-700 dark:text-amber-400 font-medium">
                              Billable extra ({task.timeSpentMinutes}m)
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <TaskPriorityLabel priority={task.priority} />
                      <TaskStatusLabel status={task.status} />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>

      {/* Compact Supplier Renewals & Upcoming Expenses Panel */}
      <section className="rounded-xl yille-solid-card flex flex-col">
        <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
              Supplier renewals &amp; upcoming expenses
            </h3>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              Studio cost obligations kept separate from client charges — paid this month:{' '}
              <span className="font-mono font-medium text-[#111114] dark:text-[#F5F5F7]">
                {formatMoneyMinor(
                  primaryExpenseTotals.supplierPaymentsThisMonthMinor,
                  workspace.defaultCurrency
                )}
              </span>{' '}
              · unpaid:{' '}
              <span className="font-mono font-medium text-[#111114] dark:text-[#F5F5F7]">
                {formatMoneyMinor(
                  primaryExpenseTotals.outstandingExpenseMinor,
                  workspace.defaultCurrency
                )}
              </span>{' '}
              · recurring schedule commitment:{' '}
              <span className="font-mono font-medium text-[#111114] dark:text-[#F5F5F7]">
                {formatMoneyMinor(
                  primaryExpenseTotals.expectedAnnualizedRecurringCostMinor,
                  workspace.defaultCurrency
                )}
                /yr
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (onNavigateToExpenses) {
                onNavigateToExpenses();
              } else {
                onNavigate('billing');
              }
            }}
            className="text-xs font-medium yille-link whitespace-nowrap shrink-0"
          >
            Billing → Expenses
          </button>
        </div>

        <div className="divide-y divide-[var(--border-subtle)] text-xs">
          {expenseMetrics.overdueExpenses.length === 0 &&
          expenseMetrics.dueSoonExpenses.length === 0 &&
          expenseMetrics.expectedRenewalPassedSchedules.length === 0 &&
          expenseMetrics.upcomingScheduleRenewals.length === 0 ? (
            <div className="p-5 text-center text-zinc-600 dark:text-zinc-400">
              No overdue supplier expenses or upcoming renewals in the next 30 days.
            </div>
          ) : (
            <>
              {expenseMetrics.overdueExpenses.slice(0, 3).map((exp) => (
                <div
                  key={exp.id}
                  className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 bg-red-50/35 dark:bg-red-950/20"
                >
                  <div>
                    <span className="font-semibold text-[#111114] dark:text-[#F5F5F7]">
                      {exp.description}
                    </span>
                    <span className="text-zinc-500 dark:text-zinc-400 ml-2">
                      {supplierMap.get(exp.supplierId)?.name || 'Supplier'} · Due{' '}
                      {formatWorkspaceDate(exp.dueDate, workspace.dateFormat)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5 font-mono tabular-nums">
                    <span className="font-semibold text-red-700 dark:text-red-400">
                      {formatMoneyMinor(exp.remainingMinor, exp.currency)} overdue
                    </span>
                    <span className="text-[11px] font-sans font-medium text-red-700 dark:text-red-400">
                      Unpaid expense overdue
                    </span>
                  </div>
                </div>
              ))}
              {expenseMetrics.expectedRenewalPassedSchedules
                .slice(0, 3)
                .map(({ schedule: sch, daysUntilRenewal }) => (
                  <div
                    key={sch.id}
                    className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 bg-amber-50/35 dark:bg-amber-950/20"
                  >
                    <div>
                      <span className="font-semibold text-[#111114] dark:text-[#F5F5F7]">
                        {sch.description}
                      </span>
                      <span className="text-zinc-500 dark:text-zinc-400 ml-2">
                        {supplierMap.get(sch.supplierId)?.name || 'Supplier'} · Expected{' '}
                        {formatWorkspaceDate(sch.nextRenewalDate, workspace.dateFormat)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono font-semibold text-[#111114] dark:text-[#F5F5F7] tabular-nums">
                        {formatMoneyMinor(sch.expectedAmountMinor, sch.currency)}
                      </span>
                      <span className="text-[11px] font-medium text-amber-700 dark:text-amber-400">
                        Expected renewal date passed ({Math.abs(daysUntilRenewal)}d ago)
                      </span>
                    </div>
                  </div>
                ))}
              {expenseMetrics.dueSoonExpenses.slice(0, 3).map((exp) => (
                <div
                  key={exp.id}
                  className="px-5 py-3 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <span className="font-semibold text-[#111114] dark:text-[#F5F5F7]">
                      {exp.description}
                    </span>
                    <span className="text-zinc-500 dark:text-zinc-400 ml-2">
                      {supplierMap.get(exp.supplierId)?.name || 'Supplier'} · Due{' '}
                      {formatWorkspaceDate(exp.dueDate, workspace.dateFormat)}
                    </span>
                  </div>
                  <span className="font-mono font-semibold text-[#111114] dark:text-[#F5F5F7] tabular-nums">
                    {formatMoneyMinor(exp.remainingMinor, exp.currency)} unpaid
                  </span>
                </div>
              ))}
              {expenseMetrics.upcomingScheduleRenewals
                .filter((item) => item.window !== 'expected_renewal_passed')
                .slice(0, 3)
                .map(({ schedule: sch, daysUntilRenewal }) => (
                  <div
                    key={sch.id}
                    className="px-5 py-3 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <span className="font-semibold text-[#111114] dark:text-[#F5F5F7]">
                        {sch.description}
                      </span>
                      <span className="text-zinc-500 dark:text-zinc-400 ml-2">
                        {supplierMap.get(sch.supplierId)?.name || 'Supplier'} · Schedule renews{' '}
                        {formatWorkspaceDate(sch.nextRenewalDate, workspace.dateFormat)} (
                        {daysUntilRenewal}d)
                      </span>
                    </div>
                    <span className="font-mono font-semibold text-[#111114] dark:text-[#F5F5F7] tabular-nums">
                      {formatMoneyMinor(sch.expectedAmountMinor, sch.currency)} expected
                    </span>
                  </div>
                ))}
            </>
          )}
        </div>
      </section>
    </div>
  );
}

// Clients List + Client 360 Detail View
export function ClientsView({
  workspace,
  clients,
  quotes = [],
  projects,
  websites,
  services,
  renewals,
  charges,
  payments,
  tasks,
  activities,
  selectedClientId,
  onSelectClient,
  onOpenNewClient,
  onOpenEditClient,
  onToggleArchiveClient,
  onOpenNewQuote,
  onOpenPreviewQuote,
  onOpenNewProject,
  onOpenNewWebsite,
  onOpenNewService,
  onOpenEditService,
  onOpenCreateServiceCharge,
  onOpenNewCharge,
  onOpenNewTask,
  onOpenRenewService,
  onOpenRecordPayment,
  onInspectCharge,
  onInspectService,
}: {
  workspace: Workspace;
  clients: Client[];
  quotes?: Quote[];
  projects: Project[];
  websites: Website[];
  services: Service[];
  renewals: RenewalRecord[];
  charges: Charge[];
  payments: Payment[];
  tasks: Task[];
  activities: ActivityEvent[];
  selectedClientId: string | null;
  onSelectClient: (clientId: string | null) => void;
  onOpenNewClient: () => void;
  onOpenEditClient: (client: Client) => void;
  onToggleArchiveClient: (client: Client) => Promise<void>;
  onOpenNewQuote?: (clientId: string) => void;
  onOpenPreviewQuote?: (quote: Quote) => void;
  onOpenNewProject: (clientId: string) => void;
  onOpenNewWebsite: (clientId: string) => void;
  onOpenNewService: (clientId: string, websiteId?: string) => void;
  onOpenEditService?: (service: Service) => void;
  onOpenCreateServiceCharge?: (service: Service, activateOnConfirm?: boolean) => void;
  onOpenNewCharge: (clientId: string) => void;
  onOpenNewTask: (clientId: string) => void;
  onOpenRenewService: (service: Service) => void;
  onOpenRecordPayment: (charge: Charge) => void;
  onInspectCharge?: (chargeId: string) => void;
  onInspectService?: (serviceId: string) => void;
}) {
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'archived'>('active');
  const [searchQuery, setSearchQuery] = useState('');
  const todayISO = getTodayISO(workspace.timezone);

  const selectedClient = useMemo(
    () => clients.find((c) => c.id === selectedClientId) || null,
    [clients, selectedClientId]
  );

  const filteredClients = useMemo(() => {
    return clients.filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          c.name.toLowerCase().includes(q) ||
          c.contactName.toLowerCase().includes(q) ||
          c.email.toLowerCase().includes(q) ||
          c.taxId.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [clients, statusFilter, searchQuery]);

  // Helper component for Client Portal Access & Invitations in Client 360° view
  function ClientPortalAccessPanel({ client }: { client: Client }) {
    const {
      activeWorkspaceId,
      activeWorkspace,
      user,
      profile,
      portalClients,
      clientInvitations,
      clientMembershipsInWorkspace,
    } = useWorkspace();

    const portalProfile = portalClients.find((p) => p.id === client.id) || null;
    const isPortalEnabled = portalProfile?.portalEnabled ?? false;

    const [isToggling, setIsToggling] = useState(false);
    const [showInviteModal, setShowInviteModal] = useState(false);
    const [inviteEmail, setInviteEmail] = useState('');
    const [inviteRole, setInviteRole] = useState<ClientPortalRole>('client_admin');
    const [inviteExpirationDays, setInviteExpirationDays] = useState(7);
    const [isInviting, setIsInviting] = useState(false);
    const [copiedNotice, setCopiedNotice] = useState<string | null>(null);
    const [recentInviteLink, setRecentInviteLink] = useState<{
      url: string;
      expiresAt: string;
      email: string;
    } | null>(null);

    const clientMembers = clientMembershipsInWorkspace.filter((m) => m.clientId === client.id && m.status === 'active');
    const pendingInvitations = clientInvitations.filter(
      (inv) => inv.clientId === client.id && inv.status === 'pending'
    );

    const handleTogglePortal = async () => {
      if (!user || !activeWorkspaceId) return;
      setIsToggling(true);
      try {
        await setClientPortalAccessEnabledRecord({
          workspaceId: activeWorkspaceId,
          client,
          portalEnabled: !isPortalEnabled,
          actorUid: user.uid,
          actorName: profile?.displayName || user.displayName || 'Studio Member',
        });
      } catch (err) {
        console.error('Failed to toggle client portal access:', err);
      } finally {
        setIsToggling(false);
      }
    };

    const handleCreateInvite = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!user || !activeWorkspaceId || !inviteEmail.trim()) return;
      setIsInviting(true);
      try {
        const res = await createClientInvitationRecord({
          workspaceId: activeWorkspaceId,
          client,
          workspaceName: activeWorkspace?.name || 'Studio',
          email: inviteEmail.trim(),
          role: inviteRole,
          invitedByUid: user.uid,
          invitedByName: profile?.displayName || user.displayName || 'Studio Member',
          expirationDays: inviteExpirationDays,
        });
        setRecentInviteLink({
          url: res.invitationUrl,
          expiresAt: res.invitation.expiresAt,
          email: res.invitation.email,
        });
        setShowInviteModal(false);
        setInviteEmail('');
      } catch (err) {
        console.error('Failed to create client invitation:', err);
      } finally {
        setIsInviting(false);
      }
    };

    const handleRevokeInvite = async (invitationId: string) => {
      if (!user || !activeWorkspaceId) return;
      try {
        await revokeClientInvitationRecord({
          workspaceId: activeWorkspaceId,
          invitationId,
          actorUid: user.uid,
          actorName: profile?.displayName || user.displayName || 'Studio Member',
        });
      } catch (err) {
        console.error('Failed to revoke invitation:', err);
      }
    };

    const handleRotateInvite = async (inv: ClientInvitation) => {
      if (!user || !activeWorkspaceId) return;
      try {
        const res = await rotateClientInvitationTokenRecord({
          workspaceId: activeWorkspaceId,
          invitation: inv,
          actorUid: user.uid,
          actorName: profile?.displayName || user.displayName || 'Studio Member',
        });
        setRecentInviteLink({
          url: res.invitationUrl,
          expiresAt: res.invitation.expiresAt,
          email: res.invitation.email,
        });
      } catch (err) {
        console.error('Failed to rotate invitation token:', err);
      }
    };

    const handleRevokeMembership = async (m: ClientMembership) => {
      if (!user || !activeWorkspaceId) return;
      try {
        await revokeClientMembershipRecord({
          workspaceId: activeWorkspaceId,
          membershipId: m.id,
          clientId: m.clientId,
          userId: m.userId,
          actorUid: user.uid,
          actorName: profile?.displayName || user.displayName || 'Studio Member',
        });
      } catch (err) {
        console.error('Failed to revoke client membership:', err);
      }
    };

    return (
      <div className="rounded-xl yille-solid-card overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
              Client Portal Access & Team
            </h3>
            <span
              className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${
                isPortalEnabled
                  ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                  : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500'
              }`}
            >
              {isPortalEnabled ? 'Portal Enabled' : 'Portal Disabled'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isToggling}
              onClick={handleTogglePortal}
              className="px-2.5 py-1 text-xs font-medium rounded-md yille-btn-secondary"
            >
              {isToggling ? 'Updating...' : isPortalEnabled ? 'Disable Portal' : 'Enable Portal'}
            </button>
            {isPortalEnabled && (
              <button
                type="button"
                onClick={() => setShowInviteModal(true)}
                className="px-2.5 py-1 text-xs font-medium rounded-md bg-blue-600 hover:bg-blue-700 text-white transition-colors"
              >
                + Invite User
              </button>
            )}
          </div>
        </div>

        <div className="p-5 space-y-5">
          {!isPortalEnabled ? (
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Client portal access is currently disabled for {client.name}. When enabled, you can invite Client Admins or Client Members to view their published projects, services, billing, and support requests.
            </p>
          ) : (
            <>
              {recentInviteLink && (
                <div className="p-3.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-300/80 dark:border-emerald-800 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-emerald-800 dark:text-emerald-300">
                      Single-use invitation link for {recentInviteLink.email}
                    </span>
                    <button
                      type="button"
                      onClick={() => setRecentInviteLink(null)}
                      className="text-emerald-600 hover:underline text-[11px]"
                    >
                      Dismiss
                    </button>
                  </div>
                  <p className="text-xs text-emerald-700 dark:text-emerald-400">
                    Expires on {new Date(recentInviteLink.expiresAt).toLocaleDateString()}. Share this link securely with the client contact.
                  </p>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={recentInviteLink.url}
                      className="flex-1 p-2 text-xs rounded border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-zinc-900 font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(recentInviteLink.url);
                        setCopiedNotice(recentInviteLink.email);
                        setTimeout(() => setCopiedNotice(null), 2000);
                      }}
                      className="px-3 py-2 text-xs font-medium rounded bg-emerald-600 hover:bg-emerald-700 text-white shrink-0"
                    >
                      {copiedNotice === recentInviteLink.email ? 'Copied!' : 'Copy Link'}
                    </button>
                  </div>
                </div>
              )}

              {/* Active Members */}
              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Active Client Members ({clientMembers.length})
                </h4>
                {clientMembers.length === 0 ? (
                  <p className="text-xs text-zinc-500 italic">No members have activated portal accounts yet.</p>
                ) : (
                  <div className="divide-y divide-[var(--border-subtle)] border border-[var(--border-subtle)] rounded-lg overflow-hidden">
                    {clientMembers.map((m) => (
                      <div key={m.id} className="p-3 flex items-center justify-between text-xs bg-white/40 dark:bg-zinc-900/40">
                        <div>
                          <div className="font-medium text-[#111114] dark:text-[#F5F5F7]">{m.displayName}</div>
                          <div className="text-zinc-400">{m.email}</div>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-[11px] font-medium text-zinc-600 dark:text-zinc-300 capitalize">
                            {m.role.replace('_', ' ')}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRevokeMembership(m)}
                            className="text-red-600 hover:underline text-[11px]"
                          >
                            Revoke Access
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Pending Invitations */}
              <div className="space-y-2 pt-2">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Pending Invitations ({pendingInvitations.length})
                </h4>
                {pendingInvitations.length === 0 ? (
                  <p className="text-xs text-zinc-500 italic">No pending invitations.</p>
                ) : (
                  <div className="divide-y divide-[var(--border-subtle)] border border-[var(--border-subtle)] rounded-lg overflow-hidden">
                    {pendingInvitations.map((inv) => (
                      <div key={inv.id} className="p-3 flex items-center justify-between text-xs bg-white/40 dark:bg-zinc-900/40">
                        <div>
                          <div className="font-medium text-[#111114] dark:text-[#F5F5F7]">{inv.email}</div>
                          <div className="text-zinc-400">
                            Expires: {new Date(inv.expiresAt).toLocaleDateString()} • {inv.role.replace('_', ' ')}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleRotateInvite(inv)}
                            className="px-2 py-1 text-[11px] rounded border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                          >
                            Reissue Token
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRevokeInvite(inv.id)}
                            className="text-red-600 hover:underline text-[11px]"
                          >
                            Revoke
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Invite User Modal */}
        {showInviteModal && (
          <div className="fixed inset-0 z-50 overflow-y-auto bg-neutral-900/50 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white dark:bg-neutral-900 rounded-xl max-w-md w-full my-auto p-6 shadow-2xl border border-neutral-200 dark:border-neutral-800 space-y-4">
              <h3 className="text-base font-bold font-display text-neutral-900 dark:text-neutral-100">
                Invite Client User to Portal
              </h3>
              <p className="text-xs text-neutral-500">
                Generate a secure, single-use activation link for {client.name}.
              </p>

              <form onSubmit={handleCreateInvite} className="space-y-4 text-xs">
                <div>
                  <label className="block text-neutral-700 dark:text-neutral-300 font-medium mb-1">
                    Email Address <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="client@company.com"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-neutral-700 dark:text-neutral-300 font-medium mb-1">
                      Client Role
                    </label>
                    <select
                      value={inviteRole}
                      onChange={(e) => setInviteRole(e.target.value as ClientPortalRole)}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900"
                    >
                      <option value="client_admin">Client Admin (Billing & Quotes)</option>
                      <option value="client_member">Client Member (Tickets & Projects)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-neutral-700 dark:text-neutral-300 font-medium mb-1">
                      Expiration
                    </label>
                    <select
                      value={inviteExpirationDays}
                      onChange={(e) => setInviteExpirationDays(Number(e.target.value))}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900"
                    >
                      <option value={7}>7 Days</option>
                      <option value={14}>14 Days</option>
                      <option value={30}>30 Days</option>
                    </select>
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowInviteModal(false)}
                    className="px-3 py-1.5 text-xs text-neutral-600 hover:bg-neutral-100 rounded-lg"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isInviting}
                    className="px-4 py-1.5 text-xs font-medium rounded-lg text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50"
                  >
                    {isInviting ? 'Generating...' : 'Generate Invitation Link'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  // If a specific client is selected, render the comprehensive Client 360° Detail View
  if (selectedClient) {
    const clientQuotes = quotes.filter((q) => q.clientId === selectedClient.id);
    const clientProjects = projects.filter((p) => p.clientId === selectedClient.id);
    const clientWebsites = websites.filter((w) => w.clientId === selectedClient.id);
    const clientServices = services.filter((s) => s.clientId === selectedClient.id);
    const clientRenewals = renewals.filter((r) => r.clientId === selectedClient.id);
    const clientCharges = charges.filter((c) => c.clientId === selectedClient.id);
    const clientPayments = payments.filter((p) => p.clientId === selectedClient.id);
    const clientTasks = tasks.filter((t) => t.clientId === selectedClient.id);
    const clientActivities = activities.filter(
      (a) => a.clientId === selectedClient.id || a.entityId === selectedClient.id
    );

    const outstandingMinor = clientCharges
      .filter((c) => !c.isVoid && c.currency === workspace.defaultCurrency)
      .reduce((sum, c) => sum + c.remainingMinor, 0);

    const totalPaidMinor = clientPayments
      .filter((p) => p.currency === workspace.defaultCurrency)
      .reduce((sum, p) => sum + p.amountMinor, 0);

    const annualizedServicesMinor = clientServices
      .filter((s) => s.currency === workspace.defaultCurrency)
      .reduce((sum, s) => sum + calculateAnnualizedValueMinor(s), 0);

    return (
      <div className="space-y-6">
        {/* Back breadcrumb & Client Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => onSelectClient(null)}
            className="inline-flex items-center gap-2 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-[#111114] dark:hover:text-[#F5F5F7] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Clients</span>
          </button>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onOpenEditClient(selectedClient)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg yille-btn-secondary"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Edit Client</span>
            </button>
            <button
              type="button"
              onClick={() => onToggleArchiveClient(selectedClient)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg yille-btn-secondary"
            >
              {selectedClient.status === 'active' ? (
                <>
                  <Archive className="w-3.5 h-3.5" />
                  <span>Archive Client</span>
                </>
              ) : (
                <>
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Restore Client</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Client Overview Card */}
        <div className="rounded-xl yille-solid-card p-6">
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
            <div className="space-y-2">
              <div className="flex items-center gap-3">
                <h2 className="text-xl font-bold text-[#111114] dark:text-[#F5F5F7] font-display">
                  {selectedClient.name}
                </h2>
                <ClientStatusLabel status={selectedClient.status} />
                {selectedClient.isDemo && (
                  <span className="text-xs font-mono text-zinc-500 dark:text-zinc-400">
                    [DEMO]
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-zinc-600 dark:text-zinc-400">
                {selectedClient.contactName && (
                  <span className="inline-flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-zinc-400" />
                    <span>{selectedClient.contactName}</span>
                  </span>
                )}
                {selectedClient.email && (
                  <span className="inline-flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 text-zinc-400" />
                    <span>{selectedClient.email}</span>
                  </span>
                )}
                {selectedClient.phone && (
                  <span className="inline-flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-zinc-400" />
                    <span>{selectedClient.phone}</span>
                  </span>
                )}
                {selectedClient.taxId && (
                  <span className="font-mono text-xs">VAT/Tax ID: {selectedClient.taxId}</span>
                )}
              </div>
              {selectedClient.billingAddress && (
                <div className="text-xs text-zinc-600 dark:text-zinc-400 inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                  <span>{selectedClient.billingAddress}</span>
                </div>
              )}
              {selectedClient.notes && (
                <p className="text-xs text-zinc-600 dark:text-zinc-300 pt-1 max-w-2xl">
                  {selectedClient.notes}
                </p>
              )}
            </div>

            {/* Client Financial Summary */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 pt-4 lg:pt-0 border-t lg:border-t-0 border-[var(--border-subtle)] shrink-0">
              <div className="px-3">
                <span className="text-xs text-zinc-600 dark:text-zinc-400 block">
                  Outstanding
                </span>
                <span className="text-lg font-semibold text-[#111114] dark:text-[#F5F5F7] font-display tabular-nums">
                  {formatMoneyMinor(outstandingMinor, workspace.defaultCurrency)}
                </span>
              </div>
              <div className="px-3 sm:border-l border-[var(--border-subtle)]">
                <span className="text-xs text-zinc-600 dark:text-zinc-400 block">
                  Total paid
                </span>
                <span className="text-lg font-semibold text-emerald-700 dark:text-emerald-400 font-display tabular-nums">
                  {formatMoneyMinor(totalPaidMinor, workspace.defaultCurrency)}
                </span>
              </div>
              <div className="px-3 sm:border-l border-[var(--border-subtle)]">
                <span className="text-xs text-zinc-600 dark:text-zinc-400 block">
                  Recurring value
                </span>
                <span className="text-lg font-semibold text-[#111114] dark:text-[#F5F5F7] font-display tabular-nums">
                  {formatMoneyMinor(annualizedServicesMinor, workspace.defaultCurrency)}/yr
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Client Portal Access & Invitations */}
        <ClientPortalAccessPanel client={selectedClient} />

        {/* Client Quotes Section */}
        <div className="rounded-xl yille-solid-card overflow-hidden">
          <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
              Quotes ({clientQuotes.length})
            </h3>
            {onOpenNewQuote && (
              <button
                type="button"
                onClick={() => onOpenNewQuote(selectedClient.id)}
                className="px-2.5 py-1 text-xs font-medium rounded-md yille-btn-secondary"
              >
                + Quote
              </button>
            )}
          </div>
          <div className="divide-y divide-[var(--border-subtle)]">
            {clientQuotes.length === 0 ? (
              <div className="p-6 text-center text-xs text-zinc-600 dark:text-zinc-400">
                No quotes prepared for this client yet.
              </div>
            ) : (
              clientQuotes.map((quo) => {
                const effectiveStatus = deriveQuoteEffectiveStatus(quo, todayISO);
                return (
                  <div
                    key={quo.id}
                    className="px-5 py-3 flex flex-wrap items-center justify-between gap-4"
                  >
                    <div>
                      <div className="text-xs font-semibold text-[#111114] dark:text-[#F5F5F7] flex items-center gap-2">
                        <span className="font-mono">{quo.quoteNumber}</span>
                        {quo.revisionNumber > 1 && (
                          <span className="text-[11px] font-mono text-zinc-500">
                            Rev {quo.revisionNumber}
                          </span>
                        )}
                        <span>·</span>
                        <span>{quo.title}</span>
                        {!quo.isCurrentRevision && (
                          <span className="text-[11px] text-amber-700 dark:text-amber-400 font-normal">
                            (Superseded)
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-zinc-600 dark:text-zinc-400 tabular-nums mt-0.5">
                        One-time {formatMoneyMinor(quo.oneTimeTotalMinor, quo.currency)} ·
                        Recurring {formatQuoteRecurringSummary(quo)} · Valid until{' '}
                        {formatWorkspaceDate(quo.validUntilDate, workspace.dateFormat)}
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <QuoteStatusLabel status={effectiveStatus} />
                      {onOpenPreviewQuote && (
                        <button
                          type="button"
                          onClick={() => onOpenPreviewQuote(quo)}
                          className="px-2.5 py-1 text-xs font-medium rounded yille-btn-secondary"
                        >
                          Preview / PDF
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Client Sections Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Projects & Digital Assets */}
          <div className="rounded-xl yille-solid-card overflow-hidden">
            <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
                Projects ({clientProjects.length}) &amp; Digital assets ({clientWebsites.length})
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onOpenNewProject(selectedClient.id)}
                  className="px-2.5 py-1 text-xs font-medium rounded-md yille-btn-secondary"
                >
                  + Project
                </button>
                <button
                  type="button"
                  onClick={() => onOpenNewWebsite(selectedClient.id)}
                  className="px-2.5 py-1 text-xs font-medium rounded-md yille-btn-secondary"
                >
                  + Asset
                </button>
              </div>
            </div>
            <div className="divide-y divide-[var(--border-subtle)]">
              {clientProjects.map((prj) => (
                <div key={prj.id} className="px-5 py-3 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-xs font-semibold text-[#111114] dark:text-[#F5F5F7]">
                      {prj.name}
                    </div>
                    <div className="text-xs text-zinc-600 dark:text-zinc-400 tabular-nums">
                      {prj.projectType} · Agreed fee{' '}
                      {formatMoneyMinor(prj.agreedFeeMinor, prj.currency)} · Target{' '}
                      {formatWorkspaceDate(prj.targetDate, workspace.dateFormat)}
                    </div>
                  </div>
                  <ProjectStatusLabel status={prj.status} />
                </div>
              ))}
              {clientWebsites.map((web) => {
                const assetType = resolveAssetType(web, clientProjects);
                return (
                  <div key={web.id} className="px-5 py-3 flex items-center justify-between gap-4">
                    <div>
                      <div className="text-xs font-semibold text-[#111114] dark:text-[#F5F5F7] flex flex-wrap items-center gap-2">
                        <span>{web.name}</span>
                        <span className="text-zinc-400">·</span>
                        <span className="text-zinc-500 dark:text-zinc-400 font-normal">
                          {formatAssetTypeLabel(assetType)}
                        </span>
                        {web.url && (
                          <>
                            <span className="text-zinc-400">·</span>
                            <span className="font-mono text-zinc-500 dark:text-zinc-400">
                              {web.url}
                            </span>
                          </>
                        )}
                      </div>
                      <div className="text-xs text-zinc-600 dark:text-zinc-400">
                        {web.platform} · Hosting: {web.hostingProvider || '—'} · Registrar:{' '}
                        {web.registrar || '—'}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <WebsiteStatusLabel status={web.status} />
                      <button
                        type="button"
                        onClick={() => onOpenNewService(selectedClient.id, web.id)}
                        className="px-2 py-1 text-[11px] font-medium rounded yille-btn-secondary whitespace-nowrap"
                        title={`Add recurring service for ${web.name}`}
                      >
                        + Service
                      </button>
                    </div>
                  </div>
                );
              })}
              {clientProjects.length === 0 && clientWebsites.length === 0 && (
                <div className="p-6 text-center text-xs text-zinc-600 dark:text-zinc-400">
                  No projects or digital assets for this client yet.
                </div>
              )}
            </div>
          </div>

          {/* Client Services (One-time & Recurring) & Upcoming Renewals */}
          <div className="rounded-xl yille-solid-card overflow-hidden">
            <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
                Client services ({clientServices.length}) &amp; Renewals ({clientRenewals.length})
              </h3>
              <button
                type="button"
                onClick={() => onOpenNewService(selectedClient.id)}
                className="px-2.5 py-1 text-xs font-medium rounded-md yille-btn-secondary"
              >
                + Service
              </button>
            </div>
            <div className="divide-y divide-[var(--border-subtle)]">
              {clientServices.length === 0 ? (
                <div className="p-6 text-center text-xs text-zinc-600 dark:text-zinc-400">
                  No services for this client yet.
                </div>
              ) : (
                clientServices.map((srv) => {
                  const isOneTime = resolveServiceBillingType(srv) === 'one_time';
                  const { window, daysUntilRenewal } = deriveServiceRenewalWindow(srv, todayISO);
                  const billingSummary = deriveServiceBillingSummary({
                    service: srv,
                    charges: clientCharges,
                    renewals: clientRenewals,
                    referenceDateISO: todayISO,
                  });

                  return (
                    <div
                      key={srv.id}
                      className="px-5 py-3 flex flex-wrap items-center justify-between gap-4"
                    >
                      <div className="space-y-0.5">
                        <div className="text-xs font-semibold text-[#111114] dark:text-[#F5F5F7] flex flex-wrap items-center gap-1.5">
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
                        </div>
                        <div className="text-xs text-zinc-600 dark:text-zinc-400 tabular-nums">
                          {isOneTime ? (
                            <>
                              {formatMoneyMinor(srv.sellingPriceMinor, srv.currency)} agreed
                              {(srv.performedDate || srv.startDate) &&
                                ` · Date ${formatWorkspaceDate(
                                  srv.performedDate || srv.startDate,
                                  workspace.dateFormat
                                )}`}
                            </>
                          ) : (
                            <>
                              {formatMoneyMinor(srv.sellingPriceMinor, srv.currency)} /{' '}
                              {srv.billingInterval} · Next renewal{' '}
                              {formatWorkspaceDate(srv.nextRenewalDate, workspace.dateFormat)}
                            </>
                          )}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <ServiceStatusLabel status={srv.status} />
                        <ServiceBillingStatusLabel status={billingSummary.status} />
                        {!isOneTime && (
                          <RenewalWindowLabel
                            window={window}
                            daysUntilRenewal={daysUntilRenewal}
                          />
                        )}
                        {billingSummary.primaryCharge && onInspectCharge && (
                          <button
                            type="button"
                            onClick={() => onInspectCharge(billingSummary.primaryCharge!.id)}
                            className="px-2 py-1 text-[11px] font-medium rounded yille-btn-secondary"
                          >
                            Open charge
                          </button>
                        )}
                        {isOneTime ? (
                          billingSummary.canCreateCharge &&
                          onOpenCreateServiceCharge && (
                            <button
                              type="button"
                              onClick={() => onOpenCreateServiceCharge(srv, false)}
                              className="px-2.5 py-1 text-xs font-medium rounded yille-btn-secondary"
                            >
                              Create charge
                            </button>
                          )
                        ) : srv.status === 'proposed' || srv.status === 'pending_activation' ? (
                          <>
                            {onOpenCreateServiceCharge && (
                              <button
                                type="button"
                                onClick={() => onOpenCreateServiceCharge(srv, true)}
                                className="px-2.5 py-1 text-xs font-medium rounded yille-btn-primary"
                              >
                                Activate &amp; bill
                              </button>
                            )}
                            {onOpenEditService && (
                              <button
                                type="button"
                                onClick={() => onOpenEditService({ ...srv, status: 'active' })}
                                className="px-2.5 py-1 text-xs font-medium rounded yille-btn-secondary"
                              >
                                Activate
                              </button>
                            )}
                          </>
                        ) : (
                          <>
                            {billingSummary.canCreateCharge && onOpenCreateServiceCharge && (
                              <button
                                type="button"
                                onClick={() => onOpenCreateServiceCharge(srv, false)}
                                className="px-2.5 py-1 text-xs font-medium rounded yille-btn-secondary"
                              >
                                Bill period
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onOpenRenewService(srv)}
                              className="px-2.5 py-1 text-xs font-medium rounded yille-btn-secondary"
                            >
                              Renew
                            </button>
                          </>
                        )}
                        {onOpenEditService && (
                          <button
                            type="button"
                            onClick={() => onOpenEditService(srv)}
                            className="p-1 text-zinc-500 hover:text-[#111114] dark:hover:text-[#F5F5F7]"
                            aria-label={`Edit ${srv.name}`}
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Client Charges & Payments */}
          <div className="rounded-xl yille-solid-card overflow-hidden">
            <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
                Charges ({clientCharges.length}) &amp; Payments ({clientPayments.length})
              </h3>
              <button
                type="button"
                onClick={() => onOpenNewCharge(selectedClient.id)}
                className="px-2.5 py-1 text-xs font-medium rounded-md yille-btn-secondary"
              >
                + Charge
              </button>
            </div>
            <div className="divide-y divide-[var(--border-subtle)]">
              {clientCharges.length === 0 ? (
                <div className="p-6 text-center text-xs text-zinc-600 dark:text-zinc-400">
                  No charges for this client yet.
                </div>
              ) : (
                clientCharges.map((chg) => {
                  const status = deriveChargeStatus(chg, todayISO);
                  const linkedSrvId =
                    chg.serviceId ||
                    ((chg.sourceType === 'service_one_time' ||
                      chg.sourceType === 'service_renewal') &&
                    chg.sourceId
                      ? chg.sourceId
                      : '');
                  return (
                    <div
                      key={chg.id}
                      className="px-5 py-3 flex items-center justify-between gap-4"
                    >
                      <div>
                        <div className="text-xs font-semibold text-[#111114] dark:text-[#F5F5F7]">
                          {chg.description}
                        </div>
                        <div className="text-xs text-zinc-600 dark:text-zinc-400 tabular-nums flex flex-wrap items-center gap-1.5">
                          <span>
                            Total {formatMoneyMinor(chg.amountMinor, chg.currency)} · Remaining{' '}
                            {formatMoneyMinor(chg.remainingMinor, chg.currency)} · Due{' '}
                            {formatWorkspaceDate(chg.dueDate, workspace.dateFormat)}
                          </span>
                          {linkedSrvId && onInspectService && (
                            <>
                              <span>·</span>
                              <button
                                type="button"
                                onClick={() => onInspectService(linkedSrvId)}
                                className="text-[#0066CC] dark:text-[#0A84FF] hover:underline"
                              >
                                View service
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <ChargeStatusLabel status={status} />
                        {!chg.isVoid && chg.remainingMinor > 0 && (
                          <button
                            type="button"
                            onClick={() => onOpenRecordPayment(chg)}
                            className="px-2.5 py-1 text-xs font-medium rounded yille-btn-secondary"
                          >
                            Pay
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Client Tasks & Activity */}
          <div className="rounded-xl yille-solid-card overflow-hidden">
            <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
                Tasks ({clientTasks.length}) &amp; Activity ({clientActivities.length})
              </h3>
              <button
                type="button"
                onClick={() => onOpenNewTask(selectedClient.id)}
                className="px-2.5 py-1 text-xs font-medium rounded-md yille-btn-secondary"
              >
                + Task
              </button>
            </div>
            <div className="divide-y divide-[var(--border-subtle)] max-h-80 overflow-y-auto">
              {clientTasks.map((tsk) => (
                <div key={tsk.id} className="px-5 py-3 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-xs font-semibold text-[#111114] dark:text-[#F5F5F7]">
                      {tsk.title}
                    </div>
                    <div className="text-xs text-zinc-600 dark:text-zinc-400 tabular-nums">
                      Due {formatWorkspaceDate(tsk.dueDate, workspace.dateFormat)} ·{' '}
                      {tsk.timeSpentMinutes}m logged
                    </div>
                  </div>
                  <TaskStatusLabel status={tsk.status} />
                </div>
              ))}
              {clientActivities.slice(0, 6).map((act) => (
                <div key={act.id} className="px-5 py-2.5 text-xs text-zinc-600 dark:text-zinc-400">
                  <span className="text-zinc-800 dark:text-zinc-200">{act.summary}</span>
                  <span className="mx-1.5">·</span>
                  <span className="font-mono text-[11px]">{act.createdAt.slice(0, 10)}</span>
                </div>
              ))}
              {clientTasks.length === 0 && clientActivities.length === 0 && (
                <div className="p-6 text-center text-xs text-zinc-600 dark:text-zinc-400">
                  No tasks or recent activity for this client yet.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Standard Clients Directory Table
  return (
    <div className="space-y-5">
      {/* Page Heading */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="yille-page-title text-[#111114] dark:text-[#F5F5F7]">Clients</h2>
          <p className="text-xs text-zinc-600 dark:text-zinc-400">
            Manage client accounts, contacts, and 360° relationship history.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenNewClient}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg yille-btn-primary whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New Client</span>
        </button>
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 rounded-xl liquid-glass-control">
            {(['active', 'archived', 'all'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all capitalize whitespace-nowrap shrink-0 ${
                  statusFilter === tab
                    ? 'bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] shadow-xs'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-[#111114] dark:hover:text-[#F5F5F7]'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter by client, contact, email, or VAT..."
            className="px-3.5 py-1.5 text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] placeholder-zinc-400 w-64"
          />
        </div>
      </div>

      {/* Clients Table */}
      <div className="rounded-xl yille-solid-card overflow-hidden">
        {clients.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm font-medium text-[#111114] dark:text-[#F5F5F7]">
              No clients yet.
            </p>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              Add your first client to organize projects, digital assets, recurring services, and
              charges.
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
        ) : filteredClients.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm font-medium text-[#111114] dark:text-[#F5F5F7]">
              No clients match the current filter.
            </p>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              Try switching status tabs or clearing the search query.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-xs font-semibold text-zinc-600 dark:text-zinc-400 bg-[var(--surface-elevated)]">
                  <th className="py-3 px-4">Client / Business</th>
                  <th className="py-3 px-4">Primary Contact</th>
                  <th className="py-3 px-4">Assets &amp; Services</th>
                  <th className="py-3 px-4 text-right">Recurring / Yr</th>
                  <th className="py-3 px-4 text-right">Outstanding</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
                {filteredClients.map((client) => {
                  const cProjects = projects.filter((p) => p.clientId === client.id);
                  const cWebsites = websites.filter((w) => w.clientId === client.id);
                  const cServices = services.filter(
                    (s) => s.clientId === client.id && s.status === 'active'
                  );
                  const cAnnualMinor = cServices
                    .filter((s) => s.currency === workspace.defaultCurrency)
                    .reduce((sum, s) => sum + calculateAnnualizedValueMinor(s), 0);
                  const cOutstandingMinor = charges
                    .filter(
                      (c) =>
                        c.clientId === client.id &&
                        !c.isVoid &&
                        c.currency === workspace.defaultCurrency
                    )
                    .reduce((sum, c) => sum + c.remainingMinor, 0);

                  return (
                    <tr
                      key={client.id}
                      className="hover:bg-zinc-50/90 dark:hover:bg-zinc-800/40 transition-colors"
                    >
                      <td className="py-3.5 px-4">
                        <button
                          type="button"
                          onClick={() => onSelectClient(client.id)}
                          className="font-semibold text-[#111114] dark:text-[#F5F5F7] hover:text-[var(--yille-link)] text-left flex items-center gap-2"
                        >
                          <span>{client.name}</span>
                          {client.isDemo && (
                            <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
                              [DEMO]
                            </span>
                          )}
                        </button>
                        {client.taxId && (
                          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 font-mono mt-0.5">
                            VAT: {client.taxId}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-zinc-600 dark:text-zinc-300">
                        <div>{client.contactName || '—'}</div>
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          {client.email}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-zinc-600 dark:text-zinc-300 tabular-nums">
                        {cProjects.length} projects · {cWebsites.length} assets ·{' '}
                        {cServices.length} active services
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-zinc-800 dark:text-zinc-200">
                        {formatMoneyMinor(cAnnualMinor, workspace.defaultCurrency)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-medium tabular-nums">
                        <span
                          className={
                            cOutstandingMinor > 0
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-zinc-500 dark:text-zinc-500'
                          }
                        >
                          {formatMoneyMinor(cOutstandingMinor, workspace.defaultCurrency)}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <ClientStatusLabel status={client.status} />
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => onSelectClient(client.id)}
                            className="px-2.5 py-1 text-xs font-medium rounded yille-btn-secondary"
                          >
                            Open 360°
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenEditClient(client)}
                            className="px-2.5 py-1 text-xs text-zinc-600 dark:text-zinc-400 hover:text-[#111114] dark:hover:text-[#F5F5F7]"
                          >
                            Edit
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
    </div>
  );
}
