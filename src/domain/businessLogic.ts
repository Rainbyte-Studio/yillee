import type {
  AssetType,
  BillingInterval,
  Charge,
  ChecklistItem,
  Client,
  ClientInvitation,
  ClientMembership,
  ClientPortalRole,
   CurrencyCode,
  DateFormatPreference,
  DerivedChargeStatus,
  DerivedExpensePaymentStatus,
  DerivedRenewalWindow,
  DerivedScheduleRenewalWindow,
  DerivedServiceBillingStatus,
  Expense,
  ExpensePayment,
  NavSection,
  Lead,
  LeadStatus,
  LeadSource,
  ManualLeadChannel,
  ManualLeadCreateInput,
  ManualLeadUpdateInput,
  NotificationActionStatus,
  NotificationCategory,
  NotificationCategoryPreferences,
  NotificationEntityType,
  NotificationPriority,
  PackageTemplate,
  Payment,
  PortalAssetProjection,
  PortalChargeProjection,
  PortalClientProfile,
  PortalNotification,
  PortalNotificationEventType,
  PortalPaymentProjection,
  PortalProjectMilestone,
  PortalProjectProjection,
  PortalQuoteProjection,
  PortalSectionId,
  PortalServicePricingProjection,
  PortalServiceProjection,
  Project,
  ProjectType,
  Quote,
  QuoteClientSnapshot,
  QuoteCommunicationLog,
  QuoteContactChannel,
  QuoteConversionRecord,
  QuoteDeclineReasonCategory,
  QuoteFollowUpDerivedState,
  QuoteFollowUpNextActionDecision,
  QuoteIssuerSnapshot,
  QuoteLineItem,
  QuoteStatus,
  RecurringExpenseSchedule,
  RenewalRecord,
  Service,
  ServiceBillingType,
  ServiceCatalogItem,
  ServiceCatalogStatus,
  ServiceCategory,
  ServiceStatus,
  Supplier,
  SupplierCategory,
  SupportRequest,
  SupportRequestInternal,
  SupportRequestCategory,
  SupportRequestUrgency,
  RequestType,
  ChangeRequestWorkflowState,
  ChangeRequestScopeAssessment,
  ChangeRequestScheduleImpactType,
  ChangeRequestDecisionSource,
  ChangeRequestProposalSnapshot,
  ChangeRequestDecisionRecord,
  ChangeRequestExecutionRecord,
  ProjectBudgetRevisionRecord,
  TimeEntryClassification,
  TimeEntryRevisionRecord,
  TimeEntry,
  ActiveWorkspaceTimer,
  MemberCostRate,
  TimeEntryCostSnapshot,
  Task,
  UserNotificationPreferences,
  UserProfile,
  Website,
  Workspace,
  WorkspaceMember,
  WorkspaceMemberInvitation,
  WorkspacePortalConfig,
  WorkspaceRole,
} from '../types/domain.ts';

const CURRENCY_SYMBOLS: Record<CurrencyCode, string> = {
  EUR: '€',
  USD: '$',
  GBP: '£',
};

/**
 * Converts a user-entered monetary string (e.g. "2000", "25.50", "1,250.75")
 * into integer minor units (cents) without floating-point precision loss.
 */
export function parseAmountToMinor(input: string | number): number {
  if (typeof input === 'number') {
    if (!Number.isFinite(input)) return 0;
    return Math.round(input * 100);
  }
  const cleaned = input.trim().replace(/[^0-9.\-]/g, '');
  if (!cleaned || cleaned === '-' || cleaned === '.') return 0;

  const isNegative = cleaned.startsWith('-');
  const unsigned = cleaned.replace(/^-/, '');
  const parts = unsigned.split('.');
  const wholeStr = parts[0] || '0';
  const fracRaw = parts[1] || '';
  const fracPadded = (fracRaw + '00').slice(0, 2);
  const thirdDigit = fracRaw.length >= 3 ? parseInt(fracRaw[2], 10) : 0;

  const whole = parseInt(wholeStr, 10) || 0;
  const frac = parseInt(fracPadded, 10) || 0;
  let totalMinor = whole * 100 + frac;
  if (thirdDigit >= 5) {
    totalMinor += 1;
  }
  return isNegative ? -totalMinor : totalMinor;
}

/**
 * Formats integer minor units into a human-readable currency string.
 * Uses integer division and modulo to avoid floating-point arithmetic.
 */
export function formatMoneyMinor(amountMinor: number, currency: CurrencyCode = 'EUR'): string {
  const safeMinor = Math.trunc(amountMinor || 0);
  const isNegative = safeMinor < 0;
  const absMinor = Math.abs(safeMinor);
  const major = Math.floor(absMinor / 100);
  const minor = absMinor % 100;

  const majorFormatted = major.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const minorFormatted = minor.toString().padStart(2, '0');
  const symbol = CURRENCY_SYMBOLS[currency] || currency + ' ';

  return `${isNegative ? '-' : ''}${symbol}${majorFormatted}.${minorFormatted}`;
}

/**
 * Formats an ISO date string (YYYY-MM-DD) according to workspace date format preference.
 */
export function formatWorkspaceDate(
  dateStr: string | undefined | null,
  format: DateFormatPreference = 'DD/MM/YYYY'
): string {
  if (!dateStr) return '—';
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr.trim());
  if (!isoMatch) return dateStr;
  const [, yyyy, mm, dd] = isoMatch;
  switch (format) {
    case 'YYYY-MM-DD':
      return `${yyyy}-${mm}-${dd}`;
    case 'MM/DD/YYYY':
      return `${mm}/${dd}/${yyyy}`;
    case 'DD/MM/YYYY':
    default:
      return `${dd}/${mm}/${yyyy}`;
  }
}

export const formatDateByPreference = formatWorkspaceDate;

/**
 * Computes today's YYYY-MM-DD date string in the workspace's configured IANA timezone.
 * Falls back safely to UTC/local date parts if an unrecognized timezone identifier is provided.
 */
export function getWorkspaceTodayISO(
  timezone = 'Europe/Athens',
  referenceDate: Date = new Date()
): string {
  const cleanTz = (timezone || 'Europe/Athens').trim() || 'Europe/Athens';
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: cleanTz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(referenceDate);
    const year = parts.find((p) => p.type === 'year')?.value;
    const month = parts.find((p) => p.type === 'month')?.value;
    const day = parts.find((p) => p.type === 'day')?.value;
    if (year && month && day && /^\d{4}-\d{2}-\d{2}$/.test(`${year}-${month}-${day}`)) {
      return `${year}-${month}-${day}`;
    }
  } catch {
    // Fallback if timezone is invalid in runtime Intl
  }
  const y = referenceDate.getFullYear();
  const m = String(referenceDate.getMonth() + 1).padStart(2, '0');
  const d = String(referenceDate.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Checks if a year is a leap year in the Gregorian calendar.
 */
export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/**
 * Returns the number of days in a 1-indexed month (1 = January ... 12 = December).
 */
export function getDaysInMonth(year: number, month1Indexed: number): number {
  const daysPerMonth = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return daysPerMonth[month1Indexed - 1] ?? 30;
}

/**
 * Parses a YYYY-MM-DD string into year, month (1-12), day (1-31).
 */
export function parseISODateParts(dateISO: string): { year: number; month: number; day: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateISO.trim());
  if (!match) {
    throw new Error(`Invalid ISO date string: ${dateISO}`);
  }
  return {
    year: parseInt(match[1], 10),
    month: parseInt(match[2], 10),
    day: parseInt(match[3], 10),
  };
}

export function formatISODateParts(year: number, month: number, day: number): string {
  return `${year.toString().padStart(4, '0')}-${month.toString().padStart(2, '0')}-${day
    .toString()
    .padStart(2, '0')}`;
}

/**
 * Calendar-based interval addition with explicit month-end and leap-day clamping.
 * - Jan 31 + 1 month -> Feb 28 (or Feb 29 in leap year)
 * - Feb 29, 2024 + 1 year (annual) -> Feb 28, 2025
 * - Feb 29, 2024 + 2 years (biennial) -> Feb 28, 2026
 */
export function addCalendarInterval(dateISO: string, interval: BillingInterval): string {
  const { year, month, day } = parseISODateParts(dateISO);
  const monthsToAdd = interval === 'monthly' ? 1 : interval === 'annual' ? 12 : 24;

  const totalMonthsZeroIndexed = (month - 1) + monthsToAdd;
  const targetYear = year + Math.floor(totalMonthsZeroIndexed / 12);
  const targetMonth = (totalMonthsZeroIndexed % 12) + 1;
  const maxDayInTargetMonth = getDaysInMonth(targetYear, targetMonth);
  const clampedDay = Math.min(day, maxDayInTargetMonth);

  return formatISODateParts(targetYear, targetMonth, clampedDay);
}

/**
 * Adds a positive or negative number of calendar days to an ISO YYYY-MM-DD date.
 */
export function addCalendarDays(dateISO: string, daysToAdd: number): string {
  const { year, month, day } = parseISODateParts(dateISO);
  const utc = new Date(Date.UTC(year, month - 1, day + daysToAdd));
  return formatISODateParts(utc.getUTCFullYear(), utc.getUTCMonth() + 1, utc.getUTCDate());
}

/**
 * Calculates calendar day difference: (targetDateISO - referenceDateISO) in whole days.
 */
export function diffCalendarDays(targetDateISO: string, referenceDateISO: string): number {
  const t = parseISODateParts(targetDateISO);
  const r = parseISODateParts(referenceDateISO);
  const utcT = Date.UTC(t.year, t.month - 1, t.day);
  const utcR = Date.UTC(r.year, r.month - 1, r.day);
  return Math.round((utcT - utcR) / (1000 * 60 * 60 * 24));
}

/**
 * Derives a charge's lifecycle status from its payment allocations, void flag, and due date.
 * - Void when isVoid == true
 * - Paid when remainingMinor === 0
 * - Overdue when remainingMinor > 0 and dueDate < referenceDateISO
 * - Partially paid when paidMinor > 0 and remainingMinor > 0 (and not overdue)
 * - Unpaid when paidMinor === 0 and remainingMinor > 0 (and not overdue)
 */
export function deriveChargeStatus(
  charge: Pick<Charge, 'amountMinor' | 'paidMinor' | 'remainingMinor' | 'dueDate' | 'isVoid'>,
  referenceDateISO: string
): DerivedChargeStatus {
  if (charge.isVoid) {
    return 'void';
  }
  if (charge.remainingMinor <= 0 && charge.amountMinor >= 0) {
    return 'paid';
  }
  if (charge.dueDate && charge.dueDate < referenceDateISO && charge.remainingMinor > 0) {
    return 'overdue';
  }
  if (charge.paidMinor > 0 && charge.remainingMinor > 0) {
    return 'partially_paid';
  }
  return 'unpaid';
}

/**
 * Validates a payment or explicit negative correction against a charge.
 * Prevents accidental over-allocation and currency mismatches.
 */
export function validatePaymentAllocation(
  charge: Pick<Charge, 'amountMinor' | 'paidMinor' | 'remainingMinor' | 'isVoid' | 'currency'>,
  paymentAmountMinor: number,
  paymentCurrency: CurrencyCode,
  isCorrection = false
): {
  valid: boolean;
  error?: string;
  nextPaidMinor: number;
  nextRemainingMinor: number;
} {
  if (charge.isVoid) {
    return {
      valid: false,
      error: 'Cannot record a payment against a voided charge.',
      nextPaidMinor: charge.paidMinor,
      nextRemainingMinor: charge.remainingMinor,
    };
  }
  if (charge.currency !== paymentCurrency) {
    return {
      valid: false,
      error: `Currency mismatch: charge is in ${charge.currency} but payment is in ${paymentCurrency}.`,
      nextPaidMinor: charge.paidMinor,
      nextRemainingMinor: charge.remainingMinor,
    };
  }
  if (!Number.isInteger(paymentAmountMinor) || paymentAmountMinor === 0) {
    return {
      valid: false,
      error: 'Payment amount must be a non-zero integer minor unit.',
      nextPaidMinor: charge.paidMinor,
      nextRemainingMinor: charge.remainingMinor,
    };
  }
  if (!isCorrection && paymentAmountMinor < 0) {
    return {
      valid: false,
      error: 'Negative payment amounts require an explicit correction flag.',
      nextPaidMinor: charge.paidMinor,
      nextRemainingMinor: charge.remainingMinor,
    };
  }

  const nextPaidMinor = charge.paidMinor + paymentAmountMinor;
  if (nextPaidMinor > charge.amountMinor) {
    return {
      valid: false,
      error: `Payment exceeds the remaining balance of ${formatMoneyMinor(
        charge.remainingMinor,
        charge.currency
      )}. Over-allocation is not allowed.`,
      nextPaidMinor: charge.paidMinor,
      nextRemainingMinor: charge.remainingMinor,
    };
  }
  if (nextPaidMinor < 0) {
    return {
      valid: false,
      error: 'Correction cannot reduce total paid amount below zero.',
      nextPaidMinor: charge.paidMinor,
      nextRemainingMinor: charge.remainingMinor,
    };
  }

  const nextRemainingMinor = charge.amountMinor - nextPaidMinor;
  return {
    valid: true,
    nextPaidMinor,
    nextRemainingMinor,
  };
}

/**
 * Resolves the billing type for a client service.
 * Existing services without a `billingType` field are always interpreted as `'recurring'`.
 */
export function resolveServiceBillingType(
  service: Pick<Service, 'billingType'> | null | undefined
): ServiceBillingType {
  if (service && service.billingType === 'one_time') {
    return 'one_time';
  }
  return 'recurring';
}

/**
 * Generates a deterministic idempotent period key & document ID for a service renewal or period charge.
 * Retrying the same coverage period produces the exact same ID, preventing duplicate renewals or charges.
 */
export function computeRenewalPeriodKey(
  serviceId: string,
  coverageStart: string,
  coverageEnd: string
): string {
  const raw = `${serviceId}_${coverageStart}_${coverageEnd}`;
  return raw.replace(/[^a-zA-Z0-9_\-]/g, '-').slice(0, 64);
}

/**
 * Builds an idempotent renewal snapshot, its corresponding client charge, and updated service dates.
 * - Preserves historical sellingPriceMinor and directCostMinor on the RenewalRecord.
 * - Checks existingRenewals so retrying the same coverage period is rejected/idempotent.
 * - Rejects one-time services so they can never be renewed.
 */
export function prepareServiceRenewalExecution(params: {
  service: Service;
  existingRenewals: RenewalRecord[];
  actorUid: string;
  nowISO: string;
  issueDateISO: string;
  paymentTermsDays?: number;
  notes?: string;
}): {
  alreadyExists: boolean;
  periodKey: string;
  renewalRecord: RenewalRecord;
  chargeRecord: Charge;
  updatedServiceFields: Pick<
    Service,
    | 'coverageStartDate'
    | 'coverageEndDate'
    | 'nextRenewalDate'
    | 'paymentDueDate'
    | 'providerRenewalDate'
    | 'status'
    | 'updatedAt'
  >;
} {
  const {
    service,
    existingRenewals,
    actorUid,
    nowISO,
    issueDateISO,
    paymentTermsDays = 14,
    notes = '',
  } = params;

  if (resolveServiceBillingType(service) === 'one_time') {
    throw new Error('One-time services do not have renewal periods and cannot be renewed.');
  }

  const newCoverageStart = service.nextRenewalDate || service.coverageEndDate || service.startDate;
  const newCoverageEnd = addCalendarInterval(newCoverageStart, service.billingInterval);
  const periodKey = computeRenewalPeriodKey(service.id, newCoverageStart, newCoverageEnd);
  const renewalId = `ren_${periodKey}`.slice(0, 120);
  const chargeId = `chg_${periodKey}`.slice(0, 120);

  const duplicate = existingRenewals.find(
    (r) =>
      r.id === renewalId ||
      (r.serviceId === service.id && r.periodKey === periodKey && r.outcome === 'renewed')
  );

  const dueDate = addCalendarDays(newCoverageStart, paymentTermsDays);
  const nextProviderRenewalDate = service.providerRenewalDate
    ? addCalendarInterval(service.providerRenewalDate, service.billingInterval)
    : '';

  const renewalRecord: RenewalRecord = {
    id: renewalId,
    workspaceId: service.workspaceId,
    serviceId: service.id,
    clientId: service.clientId,
    periodKey,
    coverageStart: newCoverageStart,
    coverageEnd: newCoverageEnd,
    sellingPriceMinor: service.sellingPriceMinor,
    directCostMinor: service.directCostMinor,
    currency: service.currency,
    ...(service.includedMinutesPerPeriod !== undefined
      ? { includedMinutesSnapshot: service.includedMinutesPerPeriod }
      : {}),
    chargeId,
    outcome: 'renewed',
    notes: notes.slice(0, 1000),
    isDemo: service.isDemo,
    createdBy: actorUid,
    createdAt: nowISO,
  };

  const chargeRecord: Charge = {
    id: chargeId,
    workspaceId: service.workspaceId,
    clientId: service.clientId,
    sourceType: 'service_renewal',
    sourceId: service.id,
    serviceId: service.id,
    renewalId,
    periodKey,
    description: `${service.name} (${newCoverageStart} to ${newCoverageEnd})`,
    issueDate: issueDateISO,
    dueDate,
    currency: service.currency,
    amountMinor: service.sellingPriceMinor,
    paidMinor: 0,
    remainingMinor: service.sellingPriceMinor,
    isVoid: false,
    voidReason: '',
    externalInvoiceRef: '',
    isDemo: service.isDemo,
    createdBy: actorUid,
    createdAt: nowISO,
    updatedAt: nowISO,
  };

  return {
    alreadyExists: Boolean(duplicate),
    periodKey,
    renewalRecord,
    chargeRecord,
    updatedServiceFields: {
      coverageStartDate: newCoverageStart,
      coverageEndDate: newCoverageEnd,
      nextRenewalDate: newCoverageEnd,
      paymentDueDate: dueDate,
      providerRenewalDate: nextProviderRenewalDate,
      ...(service.includedMinutesPerPeriod !== undefined
        ? { currentPeriodIncludedMinutesSnapshot: service.includedMinutesPerPeriod }
        : {}),
      status: 'active',
      updatedAt: nowISO,
    },
  };
}

/**
 * Classifies a service's renewal window relative to referenceDateISO.
 * Keeps Service Status separate from Renewal Window and Charge Payment Status.
 * One-time services are strictly excluded from renewal queues and always return 'inactive'.
 */
export function deriveServiceRenewalWindow(
  service: Pick<Service, 'status' | 'nextRenewalDate' | 'billingType'>,
  referenceDateISO: string
): { window: DerivedRenewalWindow; daysUntilRenewal: number } {
  if (resolveServiceBillingType(service) === 'one_time') {
    return {
      window: 'inactive',
      daysUntilRenewal: 999,
    };
  }
  if (
    service.status === 'proposed' ||
    service.status === 'pending_activation' ||
    service.status === 'in_progress' ||
    service.status === 'completed' ||
    service.status === 'paused' ||
    service.status === 'cancelled' ||
    !service.nextRenewalDate
  ) {
    return {
      window: 'inactive',
      daysUntilRenewal: service.nextRenewalDate
        ? diffCalendarDays(service.nextRenewalDate, referenceDateISO)
        : 999,
    };
  }
  const days = diffCalendarDays(service.nextRenewalDate, referenceDateISO);
  if (days < 0) {
    return { window: 'overdue_unresolved', daysUntilRenewal: days };
  }
  if (days <= 7) {
    return { window: 'due_7', daysUntilRenewal: days };
  }
  if (days <= 15) {
    return { window: 'due_15', daysUntilRenewal: days };
  }
  if (days <= 30) {
    return { window: 'due_30', daysUntilRenewal: days };
  }
  return { window: 'upcoming', daysUntilRenewal: days };
}

/**
 * Calculates annualized recurring selling value in minor units for an active recurring service.
 * One-time services never enter annualized recurring value calculations.
 */
export function calculateAnnualizedValueMinor(
  service: Pick<Service, 'sellingPriceMinor' | 'billingInterval' | 'status' | 'billingType'>
): number {
  if (resolveServiceBillingType(service) === 'one_time') return 0;
  if (service.status !== 'active') return 0;
  switch (service.billingInterval) {
    case 'monthly':
      return service.sellingPriceMinor * 12;
    case 'annual':
      return service.sellingPriceMinor;
    case 'biennial':
      return Math.round(service.sellingPriceMinor / 2);
  }
}

/**
 * Calculates annualized direct provider cost in minor units for an active recurring service.
 * One-time services never enter annualized recurring direct cost calculations.
 */
export function calculateAnnualizedDirectCostMinor(
  service: Pick<Service, 'directCostMinor' | 'billingInterval' | 'status' | 'billingType'>
): number {
  if (resolveServiceBillingType(service) === 'one_time') return 0;
  if (
    service.status !== 'active' ||
    service.directCostMinor === null ||
    service.directCostMinor === undefined
  ) {
    return 0;
  }
  switch (service.billingInterval) {
    case 'monthly':
      return service.directCostMinor * 12;
    case 'annual':
      return service.directCostMinor;
    case 'biennial':
      return Math.round(service.directCostMinor / 2);
  }
}

export interface CurrencySummaryTotals {
  currency: CurrencyCode;
  paymentsThisMonthMinor: number;
  outstandingBalanceMinor: number;
  overdueBalanceMinor: number;
  annualizedRecurringMinor: number;
  annualizedDirectCostMinor: number;
  estimatedRecurringMarginMinor: number;
}

/**
 * Computes Overview dashboard metrics strictly from persisted workspace records.
 * Never combines different currencies into a single total.
 */
export function computeDashboardMetrics(params: {
  charges: Charge[];
  payments: Payment[];
  services: Service[];
  projects: Project[];
  tasks: Task[];
  referenceDateISO: string;
  primaryCurrency: CurrencyCode;
}) {
  const { charges, payments, services, projects, tasks, referenceDateISO, primaryCurrency } = params;
  const currentMonthPrefix = referenceDateISO.slice(0, 7); // YYYY-MM

  const currencies = new Set<CurrencyCode>([primaryCurrency]);
  charges.forEach((c) => currencies.add(c.currency));
  payments.forEach((p) => currencies.add(p.currency));
  services.forEach((s) => currencies.add(s.currency));

  const totalsByCurrency: Record<CurrencyCode, CurrencySummaryTotals> = {} as Record<
    CurrencyCode,
    CurrencySummaryTotals
  >;

  for (const curr of currencies) {
    const paymentsThisMonthMinor = payments
      .filter((p) => p.currency === curr && p.paymentDate.startsWith(currentMonthPrefix))
      .reduce((sum, p) => sum + p.amountMinor, 0);

    let outstandingBalanceMinor = 0;
    let overdueBalanceMinor = 0;

    for (const c of charges) {
      if (c.currency !== curr || c.isVoid) continue;
      const status = deriveChargeStatus(c, referenceDateISO);
      if (c.remainingMinor > 0) {
        outstandingBalanceMinor += c.remainingMinor;
        if (status === 'overdue') {
          overdueBalanceMinor += c.remainingMinor;
        }
      }
    }

    const activeCurrencyServices = services.filter(
      (s) => s.currency === curr && s.status === 'active'
    );
    const annualizedRecurringMinor = activeCurrencyServices.reduce(
      (sum, s) => sum + calculateAnnualizedValueMinor(s),
      0
    );
    const annualizedDirectCostMinor = activeCurrencyServices.reduce(
      (sum, s) => sum + calculateAnnualizedDirectCostMinor(s),
      0
    );

    totalsByCurrency[curr] = {
      currency: curr,
      paymentsThisMonthMinor,
      outstandingBalanceMinor,
      overdueBalanceMinor,
      annualizedRecurringMinor,
      annualizedDirectCostMinor,
      estimatedRecurringMarginMinor: annualizedRecurringMinor - annualizedDirectCostMinor,
    };
  }

  const activeProjects = projects.filter(
    (p) =>
      p.status === 'planned' ||
      p.status === 'in_progress' ||
      p.status === 'awaiting_client' ||
      p.status === 'ready_for_review'
  );

  const projectsAwaitingClient = projects.filter((p) => p.status === 'awaiting_client');

  const upcomingRenewals = services
    .filter((s) => resolveServiceBillingType(s) === 'recurring' && s.status === 'active')
    .map((service) => {
      const { window, daysUntilRenewal } = deriveServiceRenewalWindow(service, referenceDateISO);
      return { service, window, daysUntilRenewal };
    })
    .filter((item) => item.daysUntilRenewal <= 30)
    .sort((a, b) => a.daysUntilRenewal - b.daysUntilRenewal);

  const overdueCharges = charges
    .filter((c) => deriveChargeStatus(c, referenceDateISO) === 'overdue')
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  const tasksRequiringAttention = tasks
    .filter((t) => t.status !== 'done')
    .sort((a, b) => {
      if (!a.dueDate && !b.dueDate) return 0;
      if (!a.dueDate) return 1;
      if (!b.dueDate) return -1;
      return a.dueDate.localeCompare(b.dueDate);
    });

  return {
    primaryTotals: totalsByCurrency[primaryCurrency],
    totalsByCurrency,
    activeProjects,
    projectsAwaitingClient,
    upcomingRenewals,
    overdueCharges,
    tasksRequiringAttention,
  };
}

/**
 * Role-based authorization helpers used in both application layer and tests.
 */
export function canAccessWorkspace(
  membership: WorkspaceMember | null | undefined,
  targetWorkspaceId: string
): boolean {
  if (!membership || !targetWorkspaceId) return false;
  return (
    membership.workspaceId === targetWorkspaceId &&
    (membership.role === 'owner' || membership.role === 'member')
  );
}

export function canManageWorkspace(
  membership: WorkspaceMember | null | undefined,
  targetWorkspaceId: string
): boolean {
  if (!membership || !targetWorkspaceId) return false;
  return membership.workspaceId === targetWorkspaceId && membership.role === 'owner';
}

export function assertCrossWorkspaceIntegrity(
  activeWorkspaceId: string,
  records: Array<{ workspaceId: string }>
): void {
  for (const record of records) {
    if (record.workspaceId !== activeWorkspaceId) {
      throw new Error(
        `Cross-workspace reference rejected: expected ${activeWorkspaceId}, received ${record.workspaceId}`
      );
    }
  }
}

/**
 * Reusable project delivery checklist generator based on project type.
 */
export function createDefaultDeliveryChecklist(projectType: ProjectType): ChecklistItem[] {
  const base: Array<{ id: string; label: string }> = [
    { id: 'chk_scope', label: 'Confirm scope, sitemap, and brand assets with client' },
    { id: 'chk_responsive', label: 'Verify desktop, tablet, and mobile layouts in Light & Dark modes' },
    { id: 'chk_seo', label: 'Configure metadata, OpenGraph tags, canonical URLs, and sitemap.xml' },
    { id: 'chk_legal', label: 'Verify privacy policy, cookie consent, and contact forms' },
    { id: 'chk_dns', label: 'Cut over DNS records, provision SSL, and test HTTPS redirects' },
    { id: 'chk_handover', label: 'Complete client walkthrough and confirm recurring hosting/support start dates' },
  ];

  if (projectType === 'ecommerce') {
    base.splice(3, 0, {
      id: 'chk_checkout',
      label: 'Test product catalog, tax rules, shipping zones, and live checkout flow',
    });
  } else if (projectType === 'redesign') {
    base.splice(3, 0, {
      id: 'chk_redirects',
      label: 'Map 301 redirects from legacy URLs to preserve search rankings',
    });
  }

  return base.map((item) => ({ ...item, completed: false }));
}

/**
 * Generates an RFC-4180 compliant CSV string with UTF-8 BOM so Greek text renders cleanly in spreadsheet apps.
 */
export function generateWorkspaceCsv(
  headers: string[],
  rows: Array<Array<string | number | boolean | null | undefined>>
): string {
  const escapeCell = (val: string | number | boolean | null | undefined): string => {
    if (val === null || val === undefined) return '""';
    const str = String(val).replace(/"/g, '""');
    return `"${str}"`;
  };

  const lines = [
    headers.map(escapeCell).join(','),
    ...rows.map((row) => row.map(escapeCell).join(',')),
  ];
  return '\uFEFF' + lines.join('\r\n');
}

/**
 * Resolves the asset type for a digital asset (website/store/application).
 * Preserves backward compatibility for existing records without an explicit `assetType` field:
 * - Uses `asset.assetType` if explicitly stored.
 * - Otherwise infers `'ecommerce_store'` if a linked project has `projectType === 'ecommerce'`
 *   or if reliable platform/name metadata identifies an e-commerce store (e.g., Shopify, WooCommerce, Online Shop).
 * - Otherwise defaults to `'website'`.
 */
export function resolveAssetType(
  asset: Pick<Website, 'id' | 'assetType' | 'name' | 'platform'>,
  linkedProjects?: Array<Pick<Project, 'websiteId' | 'projectType'>>
): AssetType {
  if (
    asset.assetType === 'website' ||
    asset.assetType === 'ecommerce_store' ||
    asset.assetType === 'web_application' ||
    asset.assetType === 'custom'
  ) {
    return asset.assetType;
  }

  if (
    linkedProjects &&
    linkedProjects.some((p) => p.websiteId === asset.id && p.projectType === 'ecommerce')
  ) {
    return 'ecommerce_store';
  }

  const combined = `${asset.platform || ''} ${asset.name || ''}`.toLowerCase();
  if (
    combined.includes('shopify') ||
    combined.includes('woocommerce') ||
    combined.includes('magento') ||
    combined.includes('e-commerce') ||
    combined.includes('e-shop') ||
    combined.includes('online shop')
  ) {
    return 'ecommerce_store';
  }

  return 'website';
}

export function formatAssetTypeLabel(assetType: AssetType): string {
  switch (assetType) {
    case 'ecommerce_store':
      return 'E-commerce store';
    case 'web_application':
      return 'Web application';
    case 'custom':
      return 'Custom';
    case 'website':
    default:
      return 'Website';
  }
}

/**
 * Calculates exact integer minor-unit total for a quote line item.
 */
export function calculateLineItemTotalMinor(quantity: number, unitPriceMinor: number): number {
  const cleanQty = Math.max(1, Math.trunc(Number.isFinite(quantity) ? quantity : 1));
  const cleanUnit = Math.max(0, Math.trunc(Number.isFinite(unitPriceMinor) ? unitPriceMinor : 0));
  return cleanQty * cleanUnit;
}

/**
 * Normalizes a quote line item and guarantees its lineTotalMinor matches quantity * unitPriceMinor.
 */
export function normalizeQuoteLineItem(item: QuoteLineItem): QuoteLineItem {
  const cleanQty = Math.max(1, Math.trunc(Number.isFinite(item.quantity) ? item.quantity : 1));
  const cleanUnit = Math.max(
    0,
    Math.trunc(Number.isFinite(item.unitPriceMinor) ? item.unitPriceMinor : 0)
  );
  const lineTotalMinor = calculateLineItemTotalMinor(cleanQty, cleanUnit);

  const normalized: QuoteLineItem = {
    id: item.id.trim().slice(0, 120),
    itemType: item.itemType === 'recurring' ? 'recurring' : 'one_time',
    description: item.description.trim().slice(0, 300),
    quantity: cleanQty,
    unitPriceMinor: cleanUnit,
    lineTotalMinor,
  };

  if (normalized.itemType === 'recurring') {
    normalized.billingInterval = item.billingInterval || 'annual';
    normalized.serviceCategory = item.serviceCategory || 'support';
  } else if (item.serviceCategory) {
    normalized.serviceCategory = item.serviceCategory;
  }
  if (item.sourceCatalogItemId && item.sourceCatalogItemId.trim().length > 0) {
    normalized.sourceCatalogItemId = item.sourceCatalogItemId.trim().slice(0, 128);
  }
  if (typeof item.createClientService === 'boolean') {
    normalized.createClientService = item.createClientService;
  }
  if (item.startConditionNote !== undefined && item.startConditionNote.trim().length > 0) {
    normalized.startConditionNote = item.startConditionNote.trim().slice(0, 300);
  }
  return normalized;
}

/**
 * Computes separated one-time and recurring totals for a quote.
 * Never combines one-time amounts and recurring subscriptions into a single unexplained figure.
 */
export function computeQuoteTotals(lineItems: QuoteLineItem[]): {
  oneTimeTotalMinor: number;
  recurringMonthlyMinor: number;
  recurringAnnualMinor: number;
  recurringBiennialMinor: number;
  annualizedRecurringEstimateMinor: number;
} {
  let oneTimeTotalMinor = 0;
  let recurringMonthlyMinor = 0;
  let recurringAnnualMinor = 0;
  let recurringBiennialMinor = 0;

  for (const rawItem of lineItems) {
    const item = normalizeQuoteLineItem(rawItem);
    if (item.itemType === 'one_time') {
      oneTimeTotalMinor += item.lineTotalMinor;
    } else {
      const interval = item.billingInterval || 'annual';
      if (interval === 'monthly') {
        recurringMonthlyMinor += item.lineTotalMinor;
      } else if (interval === 'biennial') {
        recurringBiennialMinor += item.lineTotalMinor;
      } else {
        recurringAnnualMinor += item.lineTotalMinor;
      }
    }
  }

  const annualizedRecurringEstimateMinor =
    recurringMonthlyMinor * 12 +
    recurringAnnualMinor +
    Math.round(recurringBiennialMinor / 2);

  return {
    oneTimeTotalMinor,
    recurringMonthlyMinor,
    recurringAnnualMinor,
    recurringBiennialMinor,
    annualizedRecurringEstimateMinor,
  };
}

/**
 * Formats a concise, unambiguous recurring summary by billing interval.
 */
export function formatQuoteRecurringSummary(
  quote: Pick<
    Quote,
    'recurringMonthlyMinor' | 'recurringAnnualMinor' | 'recurringBiennialMinor' | 'currency'
  >
): string {
  const parts: string[] = [];
  if (quote.recurringMonthlyMinor > 0) {
    parts.push(`${formatMoneyMinor(quote.recurringMonthlyMinor, quote.currency)}/mo`);
  }
  if (quote.recurringAnnualMinor > 0) {
    parts.push(`${formatMoneyMinor(quote.recurringAnnualMinor, quote.currency)}/yr`);
  }
  if (quote.recurringBiennialMinor > 0) {
    parts.push(`${formatMoneyMinor(quote.recurringBiennialMinor, quote.currency)}/2yr`);
  }
  return parts.length > 0 ? parts.join(' + ') : '—';
}

/**
 * Derives the effective lifecycle status of a quote.
 * Expiration ('expired') applies to 'sent' quotes whose validUntilDate has passed,
 * and NEVER overwrites 'accepted' or 'declined' quotes.
 */
export function deriveQuoteEffectiveStatus(
  quote: Pick<Quote, 'status' | 'validUntilDate'>,
  referenceDateISO: string
): QuoteStatus {
  if (quote.status === 'accepted' || quote.status === 'declined' || quote.status === 'draft') {
    return quote.status;
  }
  if (
    quote.status === 'sent' &&
    quote.validUntilDate &&
    quote.validUntilDate < referenceDateISO
  ) {
    return 'expired';
  }
  return quote.status;
}

/**
 * Generates the next sequential human-readable quote number within a workspace for a given year.
 * Example: Q-2026-001, Q-2026-002
 */
export function generateNextQuoteNumber(
  existingQuotes: Array<Pick<Quote, 'quoteNumber'>>,
  year: number
): string {
  const prefix = `Q-${year}-`;
  let maxSeq = 0;
  for (const q of existingQuotes) {
    if (q.quoteNumber && q.quoteNumber.startsWith(prefix)) {
      const rest = q.quoteNumber.slice(prefix.length);
      const match = /^(\d+)/.exec(rest);
      if (match) {
        const num = parseInt(match[1], 10);
        if (Number.isFinite(num) && num > maxSeq) {
          maxSeq = num;
        }
      }
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(3, '0')}`;
}

/**
 * Captures frozen issuer and client snapshots and transitions a draft quote to 'sent'.
 * Does not send any external emails.
 */
export function createSentQuoteSnapshot(params: {
  quote: Quote;
  workspace: Workspace;
  client: Client;
  actorUid: string;
  nowISO: string;
}): Quote {
  const { quote, workspace, client, actorUid, nowISO } = params;
  assertCrossWorkspaceIntegrity(workspace.id, [quote, client]);
  if (quote.clientId !== client.id) {
    throw new Error('Quote clientId does not match the provided client record.');
  }
  if (!quote.isCurrentRevision) {
    throw new Error('Cannot mark an obsolete quote revision as sent.');
  }
  if (quote.status !== 'draft') {
    throw new Error(`Only draft quotes can be marked as sent (current status: ${quote.status}).`);
  }
  if (quote.lineItems.length === 0) {
    throw new Error('Add at least one line item before marking a quote as sent.');
  }

  const normalizedItems = quote.lineItems.map(normalizeQuoteLineItem);
  const totals = computeQuoteTotals(normalizedItems);

  const issuerSnapshot: QuoteIssuerSnapshot = {
    name: workspace.name,
    logoText: workspace.logoText,
    contactEmail: workspace.contactEmail,
    contactPhone: workspace.contactPhone,
    billingAddress: workspace.billingAddress,
    taxId: workspace.taxId,
  };

  const clientSnapshot: QuoteClientSnapshot = {
    id: client.id,
    name: client.name,
    contactName: client.contactName,
    email: client.email,
    phone: client.phone,
    billingAddress: client.billingAddress,
    taxId: client.taxId,
  };

  return {
    ...quote,
    lineItems: normalizedItems,
    ...totals,
    status: 'sent',
    issuerSnapshot,
    clientSnapshot,
    sentAt: nowISO,
    sentBy: actorUid,
    updatedBy: actorUid,
    updatedAt: nowISO,
  };
}

export const VALID_QUOTE_DECLINE_REASON_CATEGORIES: readonly QuoteDeclineReasonCategory[] = [
  'budget',
  'timing',
  'chose_another_provider',
  'scope_mismatch',
  'project_postponed',
  'no_reason_provided',
  'other',
];

export const QUOTE_DECLINE_REASON_OPTIONS: ReadonlyArray<{
  value: QuoteDeclineReasonCategory;
  label: string;
}> = [
  { value: 'budget', label: 'Budget' },
  { value: 'timing', label: 'Timing' },
  { value: 'chose_another_provider', label: 'Chose another provider' },
  { value: 'scope_mismatch', label: 'Scope mismatch' },
  { value: 'project_postponed', label: 'Project postponed' },
  { value: 'no_reason_provided', label: 'No reason provided' },
  { value: 'other', label: 'Other' },
];

export function formatQuoteDeclineReasonLabel(
  category?: QuoteDeclineReasonCategory | '' | null
): string {
  if (!category) return '';
  const match = QUOTE_DECLINE_REASON_OPTIONS.find((opt) => opt.value === category);
  return match ? match.label : String(category);
}

export function formatQuoteContactChannelLabel(
  channel?: QuoteContactChannel | '' | null
): string {
  switch (channel) {
    case 'email':
      return 'Email';
    case 'phone':
      return 'Phone';
    case 'meeting':
      return 'Meeting';
    case 'other':
      return 'Other';
    default:
      return '';
  }
}

/**
 * Records a manual operational decision (accepted or declined) on a current sent quote.
 * - Rejects superseded, draft, or already-accepted quotes.
 * - Rejects direct acceptance of expired quotes (must create a new revision with an updated validity date).
 * - Rejects standalone decision recording when the quote is linked to a Change Request (`linkedChangeRequestId`)
 *   unless explicitly authorized by the Change Request workflow (`allowLinkedChangeRequestQuoteDecision: true`).
 * - Preserves client-supplied `decisionReference` separately from studio-recorded `declineReasonCategory` and `declineReasonNotes`.
 * - Preserves existing follow-up and communication history on the quote without inventing decline reasons for historical records.
 * - Never claims a verified electronic signature.
 */
export function recordQuoteDecisionState(params: {
  quote: Quote;
  decision: 'accepted' | 'declined';
  actorUid: string;
  actorName: string;
  decisionDateISO: string;
  decisionReference?: string;
  declineReasonCategory?: QuoteDeclineReasonCategory | '';
  declineReasonNotes?: string;
  referenceDateISO?: string;
  allowLinkedChangeRequestQuoteDecision?: boolean;
  nowISO: string;
}): Quote {
  const {
    quote,
    decision,
    actorUid,
    actorName,
    decisionDateISO,
    decisionReference,
    declineReasonCategory,
    declineReasonNotes,
    referenceDateISO,
    allowLinkedChangeRequestQuoteDecision = false,
    nowISO,
  } = params;

  if (!quote.isCurrentRevision) {
    throw new Error('Cannot record acceptance or rejection on a superseded quote revision.');
  }
  if (quote.linkedChangeRequestId && !allowLinkedChangeRequestQuoteDecision) {
    throw new Error(
      'This quote is linked to a Project Change Request. Record the decision on the Change Request so scope, schedule, and quote revision stay synchronized.'
    );
  }
  if (quote.status === 'draft') {
    throw new Error('Mark the quote as sent before recording client acceptance or rejection.');
  }
  if (quote.status === 'accepted') {
    throw new Error('Accepted quotes are immutable and cannot be altered.');
  }
  if (quote.status === 'declined' && decision !== 'declined') {
    throw new Error('Declined quotes are locked. Create a new quote revision to propose updated terms.');
  }

  const effectiveCheckDate = referenceDateISO || decisionDateISO;
  if (
    decision === 'accepted' &&
    effectiveCheckDate &&
    deriveQuoteEffectiveStatus(quote, effectiveCheckDate) === 'expired'
  ) {
    throw new Error(
      'Expired quotes cannot be accepted directly. Create a new quote revision with an updated validity date.'
    );
  }

  if (
    declineReasonCategory &&
    !VALID_QUOTE_DECLINE_REASON_CATEGORIES.includes(declineReasonCategory)
  ) {
    throw new Error(`Invalid decline reason category: ${declineReasonCategory}`);
  }

  // Preserve existing client-supplied decisionReference when studio only updates decline reason on an already-declined quote
  const resolvedDecisionReference =
    decisionReference !== undefined
      ? decisionReference.trim().slice(0, 500)
      : quote.decisionReference || '';

  const nextQuote: Quote = {
    ...quote,
    status: decision,
    decisionAt: quote.status === 'declined' && quote.decisionAt ? quote.decisionAt : nowISO,
    decisionDate:
      quote.status === 'declined' && quote.decisionDate ? quote.decisionDate : decisionDateISO,
    decisionBy: quote.status === 'declined' && quote.decisionBy ? quote.decisionBy : actorUid,
    decisionByName:
      quote.status === 'declined' && quote.decisionByName
        ? quote.decisionByName
        : actorName.trim().slice(0, 120),
    decisionReference: resolvedDecisionReference,
    updatedBy: actorUid,
    updatedAt: nowISO,
  };

  if (decision === 'declined') {
    if (declineReasonCategory !== undefined) {
      nextQuote.declineReasonCategory = declineReasonCategory;
    }
    if (declineReasonNotes !== undefined) {
      nextQuote.declineReasonNotes = declineReasonNotes.trim().slice(0, 1000);
    }
  }

  return nextQuote;
}

/**
 * Creates a new editable draft revision linked to an already-sent quote,
 * and marks the previous revision as superseded (`isCurrentRevision: false`).
 * Accepted quotes that have already been converted cannot be superseded by a revision.
 * Preserves historical follow-up & communication fields on the superseded revision.
 */
export function createQuoteRevisionDraft(params: {
  sourceQuote: Quote;
  newQuoteId: string;
  actorUid: string;
  nowISO: string;
  issueDateISO: string;
  validUntilDateISO: string;
}): {
  revisionDraft: Quote;
  supersededSourceFields: Pick<
    Quote,
    'isCurrentRevision' | 'supersededByQuoteId' | 'updatedBy' | 'updatedAt'
  >;
} {
  const { sourceQuote, newQuoteId, actorUid, nowISO, issueDateISO, validUntilDateISO } = params;
  if (!sourceQuote.isCurrentRevision) {
    throw new Error('New revisions can only be created from the current revision in the chain.');
  }
  if (sourceQuote.status === 'draft') {
    throw new Error('Draft quotes can be edited directly without creating a new revision.');
  }
  if (sourceQuote.status === 'accepted') {
    throw new Error(
      'Accepted quotes remain immutable. Duplicate as a new quote if additional work is needed.'
    );
  }

  const clonedItems = sourceQuote.lineItems.map((item) =>
    normalizeQuoteLineItem({ ...item })
  );
  const totals = computeQuoteTotals(clonedItems);

  const revisionDraft: Quote = {
    ...sourceQuote,
    id: newQuoteId,
    rootQuoteId: sourceQuote.rootQuoteId || sourceQuote.id,
    revisionNumber: sourceQuote.revisionNumber + 1,
    isCurrentRevision: true,
    previousRevisionQuoteId: sourceQuote.id,
    supersededByQuoteId: '',
    issueDate: issueDateISO,
    validUntilDate: validUntilDateISO,
    status: 'draft',
    lineItems: clonedItems,
    ...totals,
    issuerSnapshot: null,
    clientSnapshot: null,
    sentAt: '',
    sentBy: '',
    decisionAt: '',
    decisionDate: '',
    decisionBy: '',
    decisionByName: '',
    decisionReference: '',
    ...(sourceQuote.declineReasonCategory !== undefined ? { declineReasonCategory: '' } : {}),
    ...(sourceQuote.declineReasonNotes !== undefined ? { declineReasonNotes: '' } : {}),
    conversion: null,
    createdBy: actorUid,
    updatedBy: actorUid,
    createdAt: nowISO,
    updatedAt: nowISO,
  };

  return {
    revisionDraft,
    supersededSourceFields: {
      isCurrentRevision: false,
      supersededByQuoteId: newQuoteId,
      updatedBy: actorUid,
      updatedAt: nowISO,
    },
  };
}

/**
 * Copies a reusable PackageTemplate's items and terms into a draft quote.
 * Deep-clones all line items so later template edits never alter existing quotes.
 */
export function applyPackageTemplateToDraft(params: {
  draft: Quote;
  template: PackageTemplate;
  issueDateISO?: string;
}): Quote {
  const { draft, template, issueDateISO } = params;
  assertCrossWorkspaceIntegrity(draft.workspaceId, [template]);
  if (draft.status !== 'draft') {
    throw new Error('Templates can only be applied to draft quotes.');
  }

  const clonedItems = template.defaultLineItems.map((item, idx) =>
    normalizeQuoteLineItem({
      ...item,
      id: item.id ? `${item.id}_${idx + 1}` : `li_tpl_${idx + 1}`,
    })
  );
  const totals = computeQuoteTotals(clonedItems);
  const baseIssueDate = issueDateISO || draft.issueDate;
  const validityDays = Math.max(1, Math.trunc(template.defaultValidityDays || 30));
  const validUntilDate = baseIssueDate
    ? addCalendarDays(baseIssueDate, validityDays)
    : draft.validUntilDate;

  return {
    ...draft,
    title: draft.title.trim() ? draft.title : template.name,
    currency: template.currency,
    issueDate: baseIssueDate,
    validUntilDate,
    lineItems: clonedItems,
    ...totals,
    scopeAndDeliverables: template.defaultScopeAndDeliverables,
    exclusions: template.defaultExclusions,
    paymentTerms: template.defaultPaymentTerms,
    recurringStartConditions: template.defaultRecurringStartConditions,
    taxHandlingStatement: template.defaultTaxHandlingStatement,
  };
}

/**
 * Builds a clean client-facing document view model for Quote Preview and Print / Save as PDF.
 * Uses frozen issuerSnapshot and clientSnapshot once sent, and strictly strips internalNotes,
 * user UIDs, provider costs, and internal metadata.
 */
export function buildClientFacingQuoteDocument(params: {
  quote: Quote;
  workspace: Workspace;
  client?: Client;
  referenceDateISO: string;
}): {
  quoteNumberDisplay: string;
  quoteNumber: string;
  revisionNumber: number;
  isCurrentRevision: boolean;
  title: string;
  effectiveStatus: QuoteStatus;
  currency: CurrencyCode;
  issueDate: string;
  validUntilDate: string;
  issuer: QuoteIssuerSnapshot;
  recipient: QuoteClientSnapshot;
  oneTimeItems: QuoteLineItem[];
  recurringItems: QuoteLineItem[];
  oneTimeTotalMinor: number;
  recurringMonthlyMinor: number;
  recurringAnnualMinor: number;
  recurringBiennialMinor: number;
  annualizedRecurringEstimateMinor: number;
  scopeAndDeliverables: string;
  exclusions: string;
  paymentTerms: string;
  recurringStartConditions: string;
  taxHandlingStatement: string;
  clientFacingNotes: string;
  decisionSummary: {
    status: 'accepted' | 'declined';
    decisionDate: string;
    decisionByName: string;
    decisionReference: string;
  } | null;
} {
  const { quote, workspace, client, referenceDateISO } = params;
  const effectiveStatus = deriveQuoteEffectiveStatus(quote, referenceDateISO);

  const issuer: QuoteIssuerSnapshot = quote.issuerSnapshot
    ? { ...quote.issuerSnapshot }
    : {
        name: workspace.name,
        logoText: workspace.logoText,
        contactEmail: workspace.contactEmail,
        contactPhone: workspace.contactPhone,
        billingAddress: workspace.billingAddress,
        taxId: workspace.taxId,
      };

  const recipient: QuoteClientSnapshot = quote.clientSnapshot
    ? { ...quote.clientSnapshot }
    : {
        id: client?.id || quote.clientId,
        name: client?.name || 'Client',
        contactName: client?.contactName || '',
        email: client?.email || '',
        phone: client?.phone || '',
        billingAddress: client?.billingAddress || '',
        taxId: client?.taxId || '',
      };

  const normalizedItems = quote.lineItems.map(normalizeQuoteLineItem);
  const oneTimeItems = normalizedItems.filter((i) => i.itemType === 'one_time');
  const recurringItems = normalizedItems.filter((i) => i.itemType === 'recurring');
  const totals = computeQuoteTotals(normalizedItems);

  const quoteNumberDisplay =
    quote.revisionNumber > 1
      ? `${quote.quoteNumber} · Rev ${quote.revisionNumber}`
      : quote.quoteNumber;

  const decisionSummary =
    (quote.status === 'accepted' || quote.status === 'declined') && quote.decisionDate
      ? {
          status: quote.status,
          decisionDate: quote.decisionDate,
          decisionByName: quote.decisionByName,
          decisionReference: quote.decisionReference,
        }
      : null;

  return {
    quoteNumberDisplay,
    quoteNumber: quote.quoteNumber,
    revisionNumber: quote.revisionNumber,
    isCurrentRevision: quote.isCurrentRevision,
    title: quote.title,
    effectiveStatus,
    currency: quote.currency,
    issueDate: quote.issueDate,
    validUntilDate: quote.validUntilDate,
    issuer,
    recipient,
    oneTimeItems,
    recurringItems,
    ...totals,
    scopeAndDeliverables: quote.scopeAndDeliverables,
    exclusions: quote.exclusions,
    paymentTerms: quote.paymentTerms,
    recurringStartConditions: quote.recurringStartConditions,
    taxHandlingStatement: quote.taxHandlingStatement,
    clientFacingNotes: quote.clientFacingNotes,
    decisionSummary,
  };
}

export interface QuoteConversionServiceInput {
  lineItemId: string;
  include: boolean;
  name: string;
  description?: string;
  category: ServiceCategory;
  billingType?: ServiceBillingType;
  sellingPriceMinor: number;
  billingInterval: BillingInterval;
  startConditionNote: string;
  sourceCatalogItemId?: string;
  linkToInitialCharge?: boolean;
}

export interface PrepareQuoteConversionParams {
  quote: Quote;
  client: Client;
  actorUid: string;
  actorName: string;
  nowISO: string;
  projectMode: 'create' | 'link' | 'none';
  newProjectInput?: {
    name: string;
    projectType: ProjectType;
    description: string;
    startDate: string;
    targetDate: string;
    agreedFeeMinor: number;
    notes?: string;
  };
  linkedProject?: Project;
  serviceInputs: QuoteConversionServiceInput[];
  initialChargeInput?: {
    create: boolean;
    description: string;
    amountMinor: number;
    issueDate: string;
    dueDate: string;
  };
  existingProjects: Project[];
  existingServices: Service[];
  existingCharges: Charge[];
}

/**
 * Prepares an idempotent conversion plan for an accepted current quote.
 * - Rejects non-accepted or superseded quote revisions.
 * - Rejects cross-workspace or cross-client project linking.
 * - Uses deterministic IDs (`prj_qconv_${quote.id}`, `srv_qconv_${quote.id}_${lineItemId}`, `chg_qconv_${quote.id}`)
 *   so repeated conversion attempts or retries after partial failure never create duplicates.
 * - Supports converting both one-time service items and recurring service items.
 * - When an initial charge covers one-time services, links the shared charge (`linkedChargeId` / `coveredServiceIds`)
 *   so creating or linking client services never bills the client twice.
 * - Recurring services are created in `'proposed'` status with unconfirmed dates and NO renewal charges.
 * - Never creates digital assets (`Website`).
 */
export function prepareQuoteConversionPlan(params: PrepareQuoteConversionParams): {
  alreadyConverted: boolean;
  projectToCreate: Project | null;
  projectToUpdateInitialChargeId: { projectId: string; initialChargeId: string } | null;
  resolvedProjectId: string;
  servicesToCreate: Service[];
  resolvedServiceIds: string[];
  chargeToCreate: Charge | null;
  chargeToUpdateCoveredServiceIds: { chargeId: string; coveredServiceIds: string[] } | null;
  resolvedInitialChargeId: string;
  conversionRecord: QuoteConversionRecord;
} {
  const {
    quote,
    client,
    actorUid,
    actorName,
    nowISO,
    projectMode,
    newProjectInput,
    linkedProject,
    serviceInputs,
    initialChargeInput,
    existingProjects,
    existingServices,
    existingCharges,
  } = params;

  assertCrossWorkspaceIntegrity(quote.workspaceId, [client]);
  if (quote.clientId !== client.id) {
    throw new Error('Client does not match the quote client.');
  }
  if (!quote.isCurrentRevision) {
    throw new Error('Obsolete quote revisions cannot be converted.');
  }
  if (quote.status !== 'accepted') {
    throw new Error('Only accepted quotes can be converted into projects and services.');
  }

  let projectToCreate: Project | null = null;
  let resolvedProjectId = '';
  let recordedProjectMode: 'created' | 'linked' = 'created';

  if (projectMode === 'link') {
    if (!linkedProject) {
      throw new Error('Select an existing client project to link.');
    }
    assertCrossWorkspaceIntegrity(quote.workspaceId, [linkedProject]);
    if (linkedProject.clientId !== quote.clientId) {
      throw new Error('Cannot link a project that belongs to a different client.');
    }
    resolvedProjectId = linkedProject.id;
    recordedProjectMode = 'linked';
  } else if (projectMode === 'create') {
    const deterministicProjectId = `prj_qconv_${quote.id}`.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 120);
    const existingPrj = existingProjects.find(
      (p) => p.id === deterministicProjectId || (quote.conversion?.projectId && p.id === quote.conversion.projectId)
    );
    if (existingPrj) {
      resolvedProjectId = existingPrj.id;
      recordedProjectMode = 'created';
    } else {
      const pType: ProjectType = newProjectInput?.projectType || 'website';
      const pName = (newProjectInput?.name || quote.title).trim().slice(0, 160);
      if (!pName) {
        throw new Error('Project title is required when creating a project from a quote.');
      }
      const pDesc = (
        newProjectInput?.description ??
        quote.scopeAndDeliverables ??
        ''
      )
        .trim()
        .slice(0, 2000);
      const pFee = Math.max(
        0,
        Math.trunc(
          newProjectInput?.agreedFeeMinor !== undefined
            ? newProjectInput.agreedFeeMinor
            : quote.oneTimeTotalMinor
        )
      );
      resolvedProjectId = deterministicProjectId;
      recordedProjectMode = 'created';
      projectToCreate = {
        id: deterministicProjectId,
        workspaceId: quote.workspaceId,
        clientId: quote.clientId,
        name: pName,
        description: pDesc,
        projectType: pType,
        status: 'planned',
        agreedFeeMinor: pFee,
        currency: quote.currency,
        startDate: (newProjectInput?.startDate || quote.issueDate || '').slice(0, 20),
        targetDate: (newProjectInput?.targetDate || quote.validUntilDate || '').slice(0, 20),
        websiteId: '',
        initialChargeId: '',
        notes: (
          newProjectInput?.notes ||
          `Created from accepted quote ${quote.quoteNumber}${
            quote.revisionNumber > 1 ? ` (Rev ${quote.revisionNumber})` : ''
          }.`
        )
          .trim()
          .slice(0, 2000),
        checklist: createDefaultDeliveryChecklist(pType),
        isDemo: quote.isDemo,
        createdBy: actorUid,
        createdAt: nowISO,
        updatedAt: nowISO,
      };
    }
  }

  let chargeToCreate: Charge | null = null;
  let chargeToUpdateCoveredServiceIds: { chargeId: string; coveredServiceIds: string[] } | null = null;
  let resolvedInitialChargeId = '';
  let projectToUpdateInitialChargeId: { projectId: string; initialChargeId: string } | null = null;

  const deterministicChargeId = `chg_qconv_${quote.id}`
    .replace(/[^a-zA-Z0-9_\-]/g, '')
    .slice(0, 120);
  const existingConversionCharge = existingCharges.find(
    (c) =>
      !c.isVoid &&
      (c.id === deterministicChargeId ||
        (quote.conversion?.initialChargeId && c.id === quote.conversion.initialChargeId))
  );

  if (initialChargeInput?.create) {
    const amountMinor = Math.max(0, Math.trunc(initialChargeInput.amountMinor));
    if (amountMinor <= 0) {
      throw new Error('Initial charge amount must be greater than zero.');
    }
    if (existingConversionCharge) {
      resolvedInitialChargeId = existingConversionCharge.id;
    } else {
      resolvedInitialChargeId = deterministicChargeId;
      chargeToCreate = {
        id: deterministicChargeId,
        workspaceId: quote.workspaceId,
        clientId: quote.clientId,
        sourceType: resolvedProjectId ? 'project' : 'additional_work',
        sourceId: resolvedProjectId || quote.id,
        projectId: resolvedProjectId || undefined,
        quoteId: quote.id,
        description: (
          initialChargeInput.description ||
          `${quote.title} — Initial project charge (${quote.quoteNumber})`
        )
          .trim()
          .slice(0, 240),
        issueDate: initialChargeInput.issueDate.slice(0, 20),
        dueDate: initialChargeInput.dueDate.slice(0, 20),
        currency: quote.currency,
        amountMinor,
        paidMinor: 0,
        remainingMinor: amountMinor,
        isVoid: false,
        voidReason: '',
        externalInvoiceRef: '',
        isDemo: quote.isDemo,
        createdBy: actorUid,
        createdAt: nowISO,
        updatedAt: nowISO,
      };
    }

    if (projectToCreate) {
      projectToCreate.initialChargeId = resolvedInitialChargeId;
    } else if (resolvedProjectId) {
      const targetPrj = existingProjects.find((p) => p.id === resolvedProjectId);
      if (targetPrj && !targetPrj.initialChargeId) {
        projectToUpdateInitialChargeId = {
          projectId: resolvedProjectId,
          initialChargeId: resolvedInitialChargeId,
        };
      }
    }
  } else if (existingConversionCharge) {
    resolvedInitialChargeId = existingConversionCharge.id;
  }

  const servicesToCreate: Service[] = [];
  const resolvedServiceIds: string[] = [];
  const coveredOneTimeServiceIds: string[] = [];

  for (const srvInput of serviceInputs) {
    if (!srvInput.include) continue;
    const deterministicServiceId = `srv_qconv_${quote.id}_${srvInput.lineItemId}`
      .replace(/[^a-zA-Z0-9_\-]/g, '')
      .slice(0, 120);
    const existingSrv = existingServices.find((s) => s.id === deterministicServiceId);
    const itemBillingType: ServiceBillingType =
      srvInput.billingType === 'one_time' ? 'one_time' : 'recurring';
    const shouldLinkInitialCharge =
      itemBillingType === 'one_time' &&
      Boolean(resolvedInitialChargeId) &&
      srvInput.linkToInitialCharge !== false;

    if (existingSrv) {
      resolvedServiceIds.push(existingSrv.id);
      if (shouldLinkInitialCharge) {
        coveredOneTimeServiceIds.push(existingSrv.id);
      }
    } else {
      const cleanName = srvInput.name.trim().slice(0, 160);
      if (!cleanName) continue;
      const matchingLineItem = quote.lineItems.find((li) => li.id === srvInput.lineItemId);
      const sourceCatalogItemId =
        srvInput.sourceCatalogItemId || matchingLineItem?.sourceCatalogItemId || '';
      const cleanDescription = (
        srvInput.description ||
        matchingLineItem?.description ||
        cleanName
      )
        .trim()
        .slice(0, 2000);

      const startConditionText =
        itemBillingType === 'one_time'
          ? (
              srvInput.startConditionNote ||
              `Converted from accepted quote ${quote.quoteNumber}.`
            )
              .trim()
              .slice(0, 2000)
          : (
              srvInput.startConditionNote ||
              quote.recurringStartConditions ||
              'Proposed via accepted quote — confirm start & renewal dates upon activation.'
            )
              .trim()
              .slice(0, 2000);

      const newService: Service = {
        id: deterministicServiceId,
        workspaceId: quote.workspaceId,
        clientId: quote.clientId,
        websiteId: '',
        projectId: resolvedProjectId || '',
        name: cleanName,
        description: cleanDescription,
        category: srvInput.category || (itemBillingType === 'one_time' ? 'custom' : 'support'),
        billingType: itemBillingType,
        sellingPriceMinor: Math.max(0, Math.trunc(srvInput.sellingPriceMinor)),
        directCostMinor: null,
        currency: quote.currency,
        billingInterval: srvInput.billingInterval || 'annual',
        startDate: itemBillingType === 'one_time' ? quote.issueDate || '' : '',
        performedDate: '',
        coverageStartDate: '',
        coverageEndDate: '',
        nextRenewalDate: '',
        paymentDueDate: '',
        provider: '',
        providerRenewalDate: '',
        providerAutoRenew: false,
        status: 'proposed',
        sourceCatalogItemId,
        sourceQuoteId: quote.id,
        sourceQuoteLineItemId: srvInput.lineItemId,
        linkedChargeId: shouldLinkInitialCharge ? resolvedInitialChargeId : '',
        notes: startConditionText,
        isDemo: quote.isDemo,
        createdBy: actorUid,
        createdAt: nowISO,
        updatedAt: nowISO,
      };
      servicesToCreate.push(newService);
      resolvedServiceIds.push(newService.id);
      if (shouldLinkInitialCharge) {
        coveredOneTimeServiceIds.push(newService.id);
      }
    }
  }

  if (coveredOneTimeServiceIds.length > 0) {
    if (chargeToCreate) {
      chargeToCreate.coveredServiceIds = Array.from(new Set(coveredOneTimeServiceIds));
      if (coveredOneTimeServiceIds.length === 1 && !resolvedProjectId) {
        chargeToCreate.serviceId = coveredOneTimeServiceIds[0];
      }
    } else if (existingConversionCharge) {
      const merged = Array.from(
        new Set([...(existingConversionCharge.coveredServiceIds || []), ...coveredOneTimeServiceIds])
      );
      if (merged.length !== (existingConversionCharge.coveredServiceIds || []).length) {
        chargeToUpdateCoveredServiceIds = {
          chargeId: existingConversionCharge.id,
          coveredServiceIds: merged,
        };
      }
    }
  }

  const alreadyConverted =
    Boolean(quote.conversion) &&
    !projectToCreate &&
    servicesToCreate.length === 0 &&
    !chargeToCreate &&
    !chargeToUpdateCoveredServiceIds;

  const conversionRecord: QuoteConversionRecord = {
    convertedAt: quote.conversion?.convertedAt || nowISO,
    convertedBy: quote.conversion?.convertedBy || actorUid,
    convertedByName: (quote.conversion?.convertedByName || actorName).trim().slice(0, 120),
    projectId: resolvedProjectId || quote.conversion?.projectId || '',
    projectMode: recordedProjectMode,
    serviceIds:
      resolvedServiceIds.length > 0
        ? Array.from(new Set([...(quote.conversion?.serviceIds || []), ...resolvedServiceIds]))
        : quote.conversion?.serviceIds || [],
    initialChargeId: resolvedInitialChargeId || quote.conversion?.initialChargeId || '',
  };

  return {
    alreadyConverted,
    projectToCreate,
    projectToUpdateInitialChargeId,
    resolvedProjectId,
    servicesToCreate,
    resolvedServiceIds,
    chargeToCreate,
    chargeToUpdateCoveredServiceIds,
    resolvedInitialChargeId,
    conversionRecord,
  };
}

// ============================================================================
// Expenses & Suppliers Domain Logic
// ============================================================================

export function formatSupplierCategoryLabel(category: SupplierCategory): string {
  switch (category) {
    case 'hosting':
      return 'Hosting';
    case 'registrar':
      return 'Registrar';
    case 'software':
      return 'Software';
    case 'contractor':
      return 'Contractor';
    case 'other':
    default:
      return 'Other';
  }
}

/**
 * Checks whether a supplier can be deleted.
 * Returns false if any expense or recurring expense schedule references the supplier.
 */
export function canDeleteSupplier(
  supplierId: string,
  expenses: Pick<Expense, 'supplierId'>[],
  schedules: Pick<RecurringExpenseSchedule, 'supplierId'>[]
): boolean {
  const hasExpense = expenses.some((e) => e.supplierId === supplierId);
  const hasSchedule = schedules.some((s) => s.supplierId === supplierId);
  return !hasExpense && !hasSchedule;
}

/**
 * Derives an expense's payment lifecycle status from its minor-unit amounts, due date, and status.
 * - 'voided' when status === 'voided'
 * - 'paid' when remainingMinor === 0 and amountMinor >= 0
 * - 'overdue' when remainingMinor > 0 and dueDate < referenceDateISO
 * - 'partially_paid' when paidMinor > 0 and remainingMinor > 0 (and not overdue)
 * - 'unpaid' when paidMinor === 0 and remainingMinor > 0 (and not overdue)
 */
export function deriveExpensePaymentStatus(
  expense: Pick<Expense, 'amountMinor' | 'paidMinor' | 'remainingMinor' | 'dueDate' | 'status'>,
  referenceDateISO: string
): DerivedExpensePaymentStatus {
  if (expense.status === 'voided') {
    return 'voided';
  }
  if (expense.remainingMinor <= 0 && expense.amountMinor >= 0) {
    return 'paid';
  }
  if (expense.dueDate && expense.dueDate < referenceDateISO && expense.remainingMinor > 0) {
    return 'overdue';
  }
  if (expense.paidMinor > 0 && expense.remainingMinor > 0) {
    return 'partially_paid';
  }
  return 'unpaid';
}

/**
 * Validates a supplier payment or explicit negative payment correction against an Expense.
 * Prevents accidental overpayment, negative balances, or currency mismatches.
 */
export function validateExpensePaymentAllocation(
  expense: Pick<Expense, 'amountMinor' | 'paidMinor' | 'remainingMinor' | 'status' | 'currency'>,
  paymentAmountMinor: number,
  paymentCurrency: CurrencyCode,
  isCorrection = false
): {
  valid: boolean;
  error?: string;
  nextPaidMinor: number;
  nextRemainingMinor: number;
} {
  if (expense.status === 'voided') {
    return {
      valid: false,
      error: 'Cannot record a supplier payment against a voided expense.',
      nextPaidMinor: expense.paidMinor,
      nextRemainingMinor: expense.remainingMinor,
    };
  }
  if (expense.currency !== paymentCurrency) {
    return {
      valid: false,
      error: `Currency mismatch: expense is in ${expense.currency} but supplier payment is in ${paymentCurrency}.`,
      nextPaidMinor: expense.paidMinor,
      nextRemainingMinor: expense.remainingMinor,
    };
  }
  if (!Number.isInteger(paymentAmountMinor) || paymentAmountMinor === 0) {
    return {
      valid: false,
      error: 'Supplier payment amount must be a non-zero integer minor unit.',
      nextPaidMinor: expense.paidMinor,
      nextRemainingMinor: expense.remainingMinor,
    };
  }
  if (!isCorrection && paymentAmountMinor < 0) {
    return {
      valid: false,
      error: 'Negative supplier payment amounts require an explicit correction flag.',
      nextPaidMinor: expense.paidMinor,
      nextRemainingMinor: expense.remainingMinor,
    };
  }

  const nextPaidMinor = expense.paidMinor + paymentAmountMinor;
  if (nextPaidMinor > expense.amountMinor) {
    return {
      valid: false,
      error: `Supplier payment exceeds the remaining balance of ${formatMoneyMinor(
        expense.remainingMinor,
        expense.currency
      )}. Overpayment is not allowed.`,
      nextPaidMinor: expense.paidMinor,
      nextRemainingMinor: expense.remainingMinor,
    };
  }
  if (nextPaidMinor < 0) {
    return {
      valid: false,
      error: 'Payment correction cannot reduce total paid amount below zero.',
      nextPaidMinor: expense.paidMinor,
      nextRemainingMinor: expense.remainingMinor,
    };
  }

  const nextRemainingMinor = expense.amountMinor - nextPaidMinor;
  return {
    valid: true,
    nextPaidMinor,
    nextRemainingMinor,
  };
}

/**
 * Generates a deterministic idempotent period key for a recurring expense schedule occurrence.
 */
export function computeExpenseSchedulePeriodKey(
  scheduleId: string,
  coverageStart: string,
  coverageEnd: string
): string {
  const raw = `${scheduleId}_${coverageStart}_${coverageEnd}`;
  return raw.replace(/[^a-zA-Z0-9_\-]/g, '-').slice(0, 64);
}

/**
 * Prepares an idempotent Expense occurrence from a RecurringExpenseSchedule.
 * - Uses deterministic periodKey and deterministic expense ID (`exp_sch_${periodKey}`) so repeated clicks
 *   never create duplicate expenses for the same schedule and period.
 * - Snapshots the schedule's current expectedAmountMinor, currency, category, and linked assets/services.
 * - Later edits to the schedule do not rewrite previously generated Expense records.
 * - Advances schedule.nextRenewalDate using calendar-based interval math with month-end and leap-day clamping.
 */
export function prepareRecurringExpenseOccurrence(params: {
  schedule: RecurringExpenseSchedule;
  existingExpenses: Expense[];
  actorUid: string;
  nowISO: string;
  issueDateISO: string;
  dueDateISO?: string;
  notes?: string;
  supplierInvoiceRef?: string;
  overrideAmountMinor?: number;
}): {
  alreadyExists: boolean;
  periodKey: string;
  expenseRecord: Expense;
  updatedScheduleFields: Pick<
    RecurringExpenseSchedule,
    'nextRenewalDate' | 'updatedBy' | 'updatedAt'
  >;
} {
  const {
    schedule,
    existingExpenses,
    actorUid,
    nowISO,
    issueDateISO,
    dueDateISO,
    notes = '',
    supplierInvoiceRef = '',
    overrideAmountMinor,
  } = params;

  if (schedule.status === 'ended') {
    throw new Error('Cannot create an expense occurrence for an ended recurring schedule.');
  }

  const coverageStart = schedule.nextRenewalDate;
  if (!coverageStart) {
    throw new Error('Recurring expense schedule is missing a nextRenewalDate.');
  }
  const coverageEnd = addCalendarInterval(coverageStart, schedule.billingInterval);
  const periodKey = computeExpenseSchedulePeriodKey(schedule.id, coverageStart, coverageEnd);
  const deterministicExpenseId = `exp_sch_${periodKey}`;

  const existing = existingExpenses.find(
    (e) =>
      e.status !== 'voided' &&
      ((e.scheduleId === schedule.id && e.schedulePeriodKey === periodKey) ||
        e.id === deterministicExpenseId)
  );

  if (existing) {
    return {
      alreadyExists: true,
      periodKey,
      expenseRecord: existing,
      updatedScheduleFields: {
        nextRenewalDate: coverageEnd,
        updatedBy: actorUid,
        updatedAt: nowISO,
      },
    };
  }

  const amountMinor = Math.max(
    0,
    Math.trunc(
      overrideAmountMinor !== undefined ? overrideAmountMinor : schedule.expectedAmountMinor
    )
  );
  const resolvedDueDate = (dueDateISO || coverageStart).slice(0, 20);
  const resolvedIssueDate = (issueDateISO || coverageStart).slice(0, 20);

  const uniqueAssetIds = Array.from(new Set(schedule.linkedAssetIds.filter(Boolean))).slice(0, 50);
  const uniqueServiceIds = Array.from(new Set(schedule.linkedServiceIds.filter(Boolean))).slice(
    0,
    50
  );

  const expenseRecord: Expense = {
    id: deterministicExpenseId,
    workspaceId: schedule.workspaceId,
    supplierId: schedule.supplierId,
    description: `${schedule.description} (${coverageStart} → ${coverageEnd})`.slice(0, 240),
    category: schedule.category,
    currency: schedule.currency,
    amountMinor,
    paidMinor: 0,
    remainingMinor: amountMinor,
    issueDate: resolvedIssueDate,
    dueDate: resolvedDueDate,
    coverageStartDate: coverageStart,
    coverageEndDate: coverageEnd,
    supplierInvoiceRef: supplierInvoiceRef.trim().slice(0, 120),
    notes: (notes || schedule.notes || '').trim().slice(0, 2000),
    scheduleId: schedule.id,
    schedulePeriodKey: periodKey,
    linkedAssetIds: uniqueAssetIds,
    linkedServiceIds: uniqueServiceIds,
    status: 'active',
    voidReason: '',
    isDemo: schedule.isDemo,
    createdBy: actorUid,
    updatedBy: actorUid,
    createdAt: nowISO,
    updatedAt: nowISO,
  };

  return {
    alreadyExists: false,
    periodKey,
    expenseRecord,
    updatedScheduleFields: {
      nextRenewalDate: coverageEnd,
      updatedBy: actorUid,
      updatedAt: nowISO,
    },
  };
}

/**
 * Evaluates a recurring expense schedule's renewal window relative to referenceDateISO.
 * Clearly distinguishes "expected_renewal_passed" (forecast renewal date passed without an expense occurrence)
 * from an unpaid actual expense being overdue.
 */
export function deriveExpenseScheduleRenewalWindow(
  schedule: RecurringExpenseSchedule,
  existingExpenses: Expense[],
  referenceDateISO: string
): {
  window: DerivedScheduleRenewalWindow;
  daysUntilRenewal: number | null;
  hasCurrentPeriodExpense: boolean;
} {
  if (schedule.status !== 'active' || !schedule.nextRenewalDate) {
    return {
      window: 'inactive',
      daysUntilRenewal: null,
      hasCurrentPeriodExpense: false,
    };
  }

  const coverageStart = schedule.nextRenewalDate;
  const coverageEnd = addCalendarInterval(coverageStart, schedule.billingInterval);
  const periodKey = computeExpenseSchedulePeriodKey(schedule.id, coverageStart, coverageEnd);

  const hasCurrentPeriodExpense = existingExpenses.some(
    (e) =>
      e.status !== 'voided' &&
      e.scheduleId === schedule.id &&
      (e.schedulePeriodKey === periodKey || e.coverageStartDate === coverageStart)
  );

  const daysUntilRenewal = diffCalendarDays(schedule.nextRenewalDate, referenceDateISO);
  const leadDays = Math.max(0, Math.min(365, Math.trunc(schedule.reminderLeadDays ?? 30)));

  if (daysUntilRenewal < 0 && !hasCurrentPeriodExpense) {
    return {
      window: 'expected_renewal_passed',
      daysUntilRenewal,
      hasCurrentPeriodExpense,
    };
  }

  if (daysUntilRenewal >= 0 && daysUntilRenewal <= leadDays) {
    return {
      window: 'due_soon',
      daysUntilRenewal,
      hasCurrentPeriodExpense,
    };
  }

  return {
    window: 'upcoming',
    daysUntilRenewal,
    hasCurrentPeriodExpense,
  };
}

/**
 * Calculates annualized forecast cost for a recurring expense schedule in minor units.
 */
export function calculateAnnualizedExpenseScheduleMinor(
  schedule: Pick<RecurringExpenseSchedule, 'expectedAmountMinor' | 'billingInterval' | 'status'>
): number {
  if (schedule.status !== 'active') return 0;
  if (schedule.billingInterval === 'monthly') {
    return schedule.expectedAmountMinor * 12;
  }
  if (schedule.billingInterval === 'annual') {
    return schedule.expectedAmountMinor;
  }
  return Math.round(schedule.expectedAmountMinor / 2);
}

/**
 * Determines whether an Expense or RecurringExpenseSchedule is a Shared cost
 * (linked to more than 1 total asset/service or spanning multiple clients).
 */
export function isSharedCostRecord(
  record: Pick<Expense | RecurringExpenseSchedule, 'linkedAssetIds' | 'linkedServiceIds'>,
  websites: Pick<Website, 'id' | 'clientId'>[] = [],
  services: Pick<Service, 'id' | 'clientId'>[] = []
): {
  isShared: boolean;
  totalLinks: number;
  distinctClientCount: number;
} {
  const assetIds = Array.from(new Set((record.linkedAssetIds || []).filter(Boolean)));
  const serviceIds = Array.from(new Set((record.linkedServiceIds || []).filter(Boolean)));
  const totalLinks = assetIds.length + serviceIds.length;

  const clientIds = new Set<string>();
  for (const aid of assetIds) {
    const w = websites.find((item) => item.id === aid);
    if (w?.clientId) clientIds.add(w.clientId);
  }
  for (const sid of serviceIds) {
    const s = services.find((item) => item.id === sid);
    if (s?.clientId) clientIds.add(s.clientId);
  }

  return {
    isShared: totalLinks > 1 || clientIds.size > 1,
    totalLinks,
    distinctClientCount: clientIds.size,
  };
}

/**
 * Detects potential cost overlap when a Service has both an estimated directCostMinor > 0
 * AND linked actual expenses or active recurring expense schedules.
 * Yillee never combines them into a misleading margin figure; instead it flags the overlap clearly.
 */
export function detectServiceCostOverlap(
  service: Pick<Service, 'id' | 'directCostMinor'>,
  expenses: Pick<Expense, 'id' | 'linkedServiceIds' | 'status'>[],
  schedules: Pick<RecurringExpenseSchedule, 'id' | 'linkedServiceIds' | 'status'>[]
): {
  hasOverlap: boolean;
  linkedActiveExpensesCount: number;
  linkedActiveSchedulesCount: number;
} {
  const linkedActiveExpensesCount = expenses.filter(
    (e) => e.status !== 'voided' && (e.linkedServiceIds || []).includes(service.id)
  ).length;
  const linkedActiveSchedulesCount = schedules.filter(
    (s) => s.status === 'active' && (s.linkedServiceIds || []).includes(service.id)
  ).length;

  const hasOverlap =
    (service.directCostMinor ?? 0) > 0 &&
    (linkedActiveExpensesCount > 0 || linkedActiveSchedulesCount > 0);

  return {
    hasOverlap,
    linkedActiveExpensesCount,
    linkedActiveSchedulesCount,
  };
}

export interface CurrencyExpenseMetricSummary {
  currency: CurrencyCode;
  /** Actual supplier payments recorded in the current calendar month (YYYY-MM) */
  supplierPaymentsThisMonthMinor: number;
  /** Total unpaid remaining balance across active/archived non-voided expenses */
  outstandingExpenseMinor: number;
  /** Unpaid remaining balance on expenses whose dueDate < referenceDateISO */
  overdueExpenseMinor: number;
  /** Forecast annualized recurring cost across active recurring schedules */
  expectedAnnualizedRecurringCostMinor: number;
  /** Forecast monthly equivalent across active recurring schedules */
  expectedMonthlyRecurringCostMinor: number;
}

export interface ExpenseDashboardMetrics {
  primaryCurrency: CurrencyCode;
  byCurrency: Record<CurrencyCode, CurrencyExpenseMetricSummary>;
  activeCurrencies: CurrencyCode[];
  overdueExpenses: Expense[];
  dueSoonExpenses: Expense[];
  expectedRenewalPassedSchedules: Array<{
    schedule: RecurringExpenseSchedule;
    daysUntilRenewal: number;
  }>;
  upcomingScheduleRenewals: Array<{
    schedule: RecurringExpenseSchedule;
    daysUntilRenewal: number;
    window: DerivedScheduleRenewalWindow;
  }>;
}

/**
 * Computes studio expense and supplier metrics per currency.
 * - Counts each expense and schedule strictly ONCE regardless of how many assets or services it is linked to.
 * - Never mixes currencies into a single combined number.
 * - Never mixes supplier payments/expenses with client revenue/charges.
 */
export function computeExpenseMetricsByCurrency(params: {
  expenses: Expense[];
  expensePayments: ExpensePayment[];
  schedules: RecurringExpenseSchedule[];
  referenceDateISO: string;
  primaryCurrency: CurrencyCode;
}): ExpenseDashboardMetrics {
  const { expenses, expensePayments, schedules, referenceDateISO, primaryCurrency } = params;
  const currentMonthPrefix = referenceDateISO.slice(0, 7);

  const currencies: CurrencyCode[] = ['EUR', 'USD', 'GBP'];
  const byCurrency: Record<CurrencyCode, CurrencyExpenseMetricSummary> = {
    EUR: {
      currency: 'EUR',
      supplierPaymentsThisMonthMinor: 0,
      outstandingExpenseMinor: 0,
      overdueExpenseMinor: 0,
      expectedAnnualizedRecurringCostMinor: 0,
      expectedMonthlyRecurringCostMinor: 0,
    },
    USD: {
      currency: 'USD',
      supplierPaymentsThisMonthMinor: 0,
      outstandingExpenseMinor: 0,
      overdueExpenseMinor: 0,
      expectedAnnualizedRecurringCostMinor: 0,
      expectedMonthlyRecurringCostMinor: 0,
    },
    GBP: {
      currency: 'GBP',
      supplierPaymentsThisMonthMinor: 0,
      outstandingExpenseMinor: 0,
      overdueExpenseMinor: 0,
      expectedAnnualizedRecurringCostMinor: 0,
      expectedMonthlyRecurringCostMinor: 0,
    },
  };

  const currencySet = new Set<CurrencyCode>([primaryCurrency]);
  const voidedExpenseIds = new Set<string>();

  const overdueExpenses: Expense[] = [];
  const dueSoonExpenses: Expense[] = [];

  // Deduplicate by expense.id so each expense is counted strictly once
  const seenExpenseIds = new Set<string>();
  for (const exp of expenses) {
    if (seenExpenseIds.has(exp.id)) continue;
    seenExpenseIds.add(exp.id);

    if (exp.status === 'voided') {
      voidedExpenseIds.add(exp.id);
      continue;
    }

    currencySet.add(exp.currency);
    const bucket = byCurrency[exp.currency];
    if (!bucket) continue;

    if (exp.remainingMinor > 0) {
      bucket.outstandingExpenseMinor += exp.remainingMinor;
      const status = deriveExpensePaymentStatus(exp, referenceDateISO);
      if (status === 'overdue') {
        bucket.overdueExpenseMinor += exp.remainingMinor;
        overdueExpenses.push(exp);
      } else if (exp.dueDate) {
        const days = diffCalendarDays(exp.dueDate, referenceDateISO);
        if (days >= 0 && days <= 30) {
          dueSoonExpenses.push(exp);
        }
      }
    }
  }

  const seenPaymentIds = new Set<string>();
  for (const pay of expensePayments) {
    if (seenPaymentIds.has(pay.id)) continue;
    seenPaymentIds.add(pay.id);
    if (voidedExpenseIds.has(pay.expenseId)) continue;

    currencySet.add(pay.currency);
    const bucket = byCurrency[pay.currency];
    if (!bucket) continue;

    if (pay.paymentDate && pay.paymentDate.startsWith(currentMonthPrefix)) {
      bucket.supplierPaymentsThisMonthMinor += pay.amountMinor;
    }
  }

  const expectedRenewalPassedSchedules: Array<{
    schedule: RecurringExpenseSchedule;
    daysUntilRenewal: number;
  }> = [];
  const upcomingScheduleRenewals: Array<{
    schedule: RecurringExpenseSchedule;
    daysUntilRenewal: number;
    window: DerivedScheduleRenewalWindow;
  }> = [];

  const seenScheduleIds = new Set<string>();
  for (const sch of schedules) {
    if (seenScheduleIds.has(sch.id)) continue;
    seenScheduleIds.add(sch.id);

    if (sch.status !== 'active') continue;
    currencySet.add(sch.currency);
    const bucket = byCurrency[sch.currency];
    if (bucket) {
      const annualized = calculateAnnualizedExpenseScheduleMinor(sch);
      bucket.expectedAnnualizedRecurringCostMinor += annualized;
      bucket.expectedMonthlyRecurringCostMinor += Math.round(annualized / 12);
    }

    const evalRes = deriveExpenseScheduleRenewalWindow(sch, expenses, referenceDateISO);
    if (evalRes.daysUntilRenewal !== null) {
      if (evalRes.window === 'expected_renewal_passed') {
        expectedRenewalPassedSchedules.push({
          schedule: sch,
          daysUntilRenewal: evalRes.daysUntilRenewal,
        });
        upcomingScheduleRenewals.push({
          schedule: sch,
          daysUntilRenewal: evalRes.daysUntilRenewal,
          window: evalRes.window,
        });
      } else if (evalRes.window === 'due_soon' || evalRes.daysUntilRenewal <= 60) {
        upcomingScheduleRenewals.push({
          schedule: sch,
          daysUntilRenewal: evalRes.daysUntilRenewal,
          window: evalRes.window,
        });
      }
    }
  }

  overdueExpenses.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  dueSoonExpenses.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  expectedRenewalPassedSchedules.sort((a, b) => a.daysUntilRenewal - b.daysUntilRenewal);
  upcomingScheduleRenewals.sort((a, b) => a.daysUntilRenewal - b.daysUntilRenewal);

  const activeCurrencies = currencies.filter((c) => currencySet.has(c));

  return {
    primaryCurrency,
    byCurrency,
    activeCurrencies,
    overdueExpenses,
    dueSoonExpenses,
    expectedRenewalPassedSchedules,
    upcomingScheduleRenewals,
  };
}

// ============================================================================
// Client Portal, Memberships, Invitations, Support Requests & Projections
// ============================================================================

const SHA256_K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

function rotr32(n: number, x: number): number {
  return (x >>> n) | (x << (32 - n));
}

/**
 * Pure synchronous FIPS 180-4 SHA-256 hex digest for hashing single-use invitation tokens.
 * Never logs raw tokens.
 */
export function hashInvitationTokenSync(rawToken: string): string {
  const utf8 = new TextEncoder().encode(rawToken.trim());
  const bitLen = utf8.length * 8;
  const totalBytes = Math.ceil((utf8.length + 9) / 64) * 64;
  const padded = new Uint8Array(totalBytes);
  padded.set(utf8);
  padded[utf8.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(totalBytes - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(totalBytes - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);

  for (let offset = 0; offset < totalBytes; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr32(7, w[i - 15]) ^ rotr32(18, w[i - 15]) ^ (w[i - 15] >>> 3);
      const s1 = rotr32(17, w[i - 2]) ^ rotr32(19, w[i - 2]) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i++) {
      const S1 = rotr32(6, e) ^ rotr32(11, e) ^ rotr32(25, e);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = rotr32(2, a) ^ rotr32(13, a) ^ rotr32(22, a);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((v) => v.toString(16).padStart(8, '0'))
    .join('');
}

/**
 * Generates a high-entropy 64-character hex token for single-use client invitations.
 * Never logged to console or stored in raw form in Firestore.
 */
export function generateSecureInvitationToken(): string {
  const bytes = new Uint8Array(32);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function isAiStudioPreviewOrigin(origin: string): boolean {
  return /^https?:\/\/ais-(dev|pre)-/i.test(origin.trim());
}

/**
 * Validates that an application origin is a safe HTTP/HTTPS origin and not an AI Studio preview origin
 * or an unvalidated Host header injection.
 */
export function sanitizeSharedApplicationOrigin(origin: string): string {
  const trimmed = (origin || '').trim().replace(/\/+$/, '');
  if (!trimmed || isAiStudioPreviewOrigin(trimmed)) {
    return '';
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return '';
    }
    if (isAiStudioPreviewOrigin(parsed.origin)) {
      return '';
    }
    return parsed.origin;
  } catch {
    return '';
  }
}

export function buildPortalInvitationUrl(
  origin: string,
  workspaceId: string,
  invitationId: string,
  rawToken: string
): string {
  const cleanOrigin = sanitizeSharedApplicationOrigin(origin);
  const composite = `${workspaceId}.${invitationId}.${rawToken.trim()}`;
  return `${cleanOrigin}/?portal_invite=${encodeURIComponent(composite)}`;
}

export function buildStudioInvitationUrl(
  origin: string,
  invitationId: string,
  rawToken: string
): string {
  const cleanOrigin = sanitizeSharedApplicationOrigin(origin);
  const composite = `${invitationId.trim()}.${rawToken.trim()}`;
  return `${cleanOrigin}/?studio_invite=${encodeURIComponent(composite)}`;
}

export function buildWorkspaceMemberInvitationUrl(
  origin: string,
  workspaceId: string,
  invitationId: string,
  rawToken: string
): string {
  const cleanOrigin = sanitizeSharedApplicationOrigin(origin);
  const composite = `${workspaceId.trim()}.${invitationId.trim()}.${rawToken.trim()}`;
  return `${cleanOrigin}/?member_invite=${encodeURIComponent(composite)}`;
}

export function parsePortalInvitationTokenFromLocation(
  search: string,
  hash = ''
): {
  workspaceId: string;
  invitationId: string;
  rawToken: string;
} | null {
  const parseQuery = (qStr: string) => {
    const params = new URLSearchParams(qStr.startsWith('?') ? qStr.slice(1) : qStr);
    return params.get('portal_invite');
  };

  let rawParam = parseQuery(search);
  if (!rawParam && hash.includes('portal_invite=')) {
    const qIdx = hash.indexOf('?');
    const sub = qIdx >= 0 ? hash.slice(qIdx + 1) : hash.replace(/^#\/?/, '');
    rawParam = parseQuery(sub);
  }
  if (!rawParam) return null;

  const parts = rawParam.trim().split('.');
  if (parts.length !== 3) return null;
  const [workspaceId, invitationId, rawToken] = parts;
  if (!workspaceId || !invitationId || !rawToken || rawToken.length < 32) {
    return null;
  }
  return { workspaceId, invitationId, rawToken };
}

export function parseWorkspaceMemberInvitationTokenFromLocation(
  search: string,
  hash = ''
): {
  workspaceId: string;
  invitationId: string;
  rawToken: string;
} | null {
  const parseQuery = (qStr: string) => {
    const params = new URLSearchParams(qStr.startsWith('?') ? qStr.slice(1) : qStr);
    return params.get('member_invite');
  };

  let rawParam = parseQuery(search);
  if (!rawParam && hash.includes('member_invite=')) {
    const qIdx = hash.indexOf('?');
    const sub = qIdx >= 0 ? hash.slice(qIdx + 1) : hash.replace(/^#\/?/, '');
    rawParam = parseQuery(sub);
  }
  if (!rawParam) return null;

  const parts = rawParam.trim().split('.');
  if (parts.length !== 3) return null;
  const [workspaceId, invitationId, rawToken] = parts;
  if (!workspaceId || !invitationId || !rawToken || rawToken.length < 32) {
    return null;
  }
  return { workspaceId, invitationId, rawToken };
}

export function parseStudioInvitationTokenFromLocation(
  search: string,
  hash = ''
): {
  invitationId: string;
  rawToken: string;
} | null {
  const parseQuery = (qStr: string) => {
    const params = new URLSearchParams(qStr.startsWith('?') ? qStr.slice(1) : qStr);
    return params.get('studio_invite');
  };

  let rawParam = parseQuery(search);
  if (!rawParam && hash.includes('studio_invite=')) {
    const qIdx = hash.indexOf('?');
    const sub = qIdx >= 0 ? hash.slice(qIdx + 1) : hash.replace(/^#\/?/, '');
    rawParam = parseQuery(sub);
  }
  if (!rawParam) return null;

  const parts = rawParam.trim().split('.');
  if (parts.length !== 2) return null;
  const [invitationId, rawToken] = parts;
  if (!invitationId || !rawToken || rawToken.length < 32) {
    return null;
  }
  return { invitationId, rawToken };
}

export function validateWorkspaceName(name: unknown): { valid: boolean; error?: string } {
  if (typeof name !== 'string') {
    return { valid: false, error: 'Workspace name is required.' };
  }
  const trimmed = name.trim();
  if (trimmed.length < 2) {
    return { valid: false, error: 'Workspace name must be at least 2 characters.' };
  }
  if (trimmed.length > 120) {
    return { valid: false, error: 'Workspace name cannot exceed 120 characters.' };
  }
  return { valid: true };
}

export type ParsedInvitationInput =
  | { type: 'portal'; workspaceId: string; invitationId: string; rawToken: string }
  | { type: 'member'; workspaceId: string; invitationId: string; rawToken: string }
  | { type: 'studio'; invitationId: string; rawToken: string }
  | { type: 'invalid'; error: string };

export function parseInvitationInput(input: string): ParsedInvitationInput {
  const clean = (input || '').trim();
  if (!clean) {
    return { type: 'invalid', error: 'Please enter an invitation link or code.' };
  }

  // 1. Check if it's a URL
  try {
    if (clean.startsWith('http://') || clean.startsWith('https://') || clean.includes('/?')) {
      const url = new URL(clean, 'https://app.yillee.com');
      const memberParsed = parseWorkspaceMemberInvitationTokenFromLocation(url.search, url.hash);
      if (memberParsed) {
        return { type: 'member', ...memberParsed };
      }
      const portalParsed = parsePortalInvitationTokenFromLocation(url.search, url.hash);
      if (portalParsed) {
        return { type: 'portal', ...portalParsed };
      }
      const studioParsed = parseStudioInvitationTokenFromLocation(url.search, url.hash);
      if (studioParsed) {
        return { type: 'studio', ...studioParsed };
      }
    }
  } catch {
    // Continue to token parsing
  }

  // 2. Check dot notation: portal/member has 3 parts (ws.invitationId.rawToken), studio has 2 parts (invitationId.rawToken)
  const parts = clean.split('.');
  if (parts.length === 3) {
    const [workspaceId, invitationId, rawToken] = parts;
    if (workspaceId && invitationId && rawToken && rawToken.length >= 32) {
      if (invitationId.startsWith('minv_')) {
        return { type: 'member', workspaceId, invitationId, rawToken };
      }
      return { type: 'portal', workspaceId, invitationId, rawToken };
    }
  }
  if (parts.length === 2) {
    const [invitationId, rawToken] = parts;
    if (invitationId && rawToken && rawToken.length >= 32) {
      return { type: 'studio', invitationId, rawToken };
    }
  }

  return {
    type: 'invalid',
    error: 'Unrecognized invitation format. Please paste a valid Yillee invitation link or code.',
  };
}

export type PostSignInRouteOutcome =
  | 'loading_memberships'
  | 'email_verification_required'
  | 'membership_fetch_error'
  | 'pending_studio_invitation'
  | 'pending_member_invitation'
  | 'pending_portal_invitation'
  | 'context_selector_required'
  | 'studio_workspace'
  | 'client_portal'
  | 'revoked_access'
  | 'onboarding_required'
  | 'early_access_pending';

/**
 * Resolves authoritative post-sign-in routing from studio and client memberships.
 * Never grants studio membership or creates a workspace for uninvited users.
 * Enforces email verification before proceeding to memberships or workspaces.
 */
export function resolvePostSignInAccessState(params: {
  workspaceLoading: boolean;
  clientMembershipLoading: boolean;
  membershipFetchError?: string | null;
  hasPendingStudioInvite?: boolean;
  hasPendingMemberInvite?: boolean;
  hasPendingPortalInvite?: boolean;
  studioMembershipsCount: number;
  activeClientMembershipsCount: number;
  revokedClientMembershipsCount?: number;
  preferredSurface?: 'studio' | 'portal' | null;
  contextConfirmed?: boolean;
  emailVerified?: boolean;
  requireOnboarding?: boolean;
}): PostSignInRouteOutcome {
  if (params.emailVerified === false) {
    return 'email_verification_required';
  }
  if (params.workspaceLoading || params.clientMembershipLoading) {
    return 'loading_memberships';
  }
  if (params.membershipFetchError) {
    return 'membership_fetch_error';
  }
  if (params.hasPendingStudioInvite) {
    return 'pending_studio_invitation';
  }
  if (params.hasPendingMemberInvite) {
    return 'pending_member_invitation';
  }
  if (params.hasPendingPortalInvite) {
    return 'pending_portal_invitation';
  }

  const hasStudio = params.studioMembershipsCount > 0;
  const hasClient = params.activeClientMembershipsCount > 0;

  if (hasStudio && hasClient) {
    if (!params.contextConfirmed) {
      return 'context_selector_required';
    }
    return params.preferredSurface === 'portal' ? 'client_portal' : 'studio_workspace';
  }

  if (hasStudio) {
    return 'studio_workspace';
  }

  if (hasClient) {
    return 'client_portal';
  }

  if ((params.revokedClientMembershipsCount || 0) > 0) {
    return 'revoked_access';
  }

  return params.requireOnboarding ? 'onboarding_required' : 'early_access_pending';
}

export interface OwnerSetupChecklistStep {
  id: 'business_details' | 'first_client' | 'first_quote_or_service' | 'client_portal';
  stepNumber: 1 | 2 | 3 | 4;
  title: string;
  description: string;
  actionLabel: string;
  completed: boolean;
  optional: boolean;
}

/**
 * Computes the 4-step Owner Setup Checklist from persisted workspace records.
 * Initial default workspace fields are not treated as confirmed until the owner reviews and saves them
 * (`workspace.businessDetailsConfirmed === true` or non-empty contact/address/tax details saved after creation).
 */
export function computeOwnerSetupChecklistState(params: {
  workspace: Workspace;
  isOwner: boolean;
  clientsCount: number;
  quotesCount: number;
  servicesCount: number;
  portalConfig?: WorkspacePortalConfig | null;
  dismissed?: boolean;
}): {
  visible: boolean;
  businessDetailsComplete: boolean;
  firstClientComplete: boolean;
  firstQuoteOrServiceComplete: boolean;
  clientPortalComplete: boolean;
  requiredStepsCompletedCount: number;
  totalRequiredStepsCount: number;
  allRequiredStepsComplete: boolean;
  steps: OwnerSetupChecklistStep[];
} {
  const {
    workspace,
    isOwner,
    clientsCount,
    quotesCount,
    servicesCount,
    portalConfig,
    dismissed = false,
  } = params;

  const hasSavedContactDetails = Boolean(
    workspace.contactPhone?.trim() ||
      workspace.billingAddress?.trim() ||
      workspace.taxId?.trim() ||
      (workspace.updatedAt && workspace.createdAt && workspace.updatedAt > workspace.createdAt)
  );
  const businessDetailsComplete =
    workspace.businessDetailsConfirmed === true ||
    (workspace.businessDetailsConfirmed !== false && hasSavedContactDetails);

  const firstClientComplete = clientsCount > 0;
  const firstQuoteOrServiceComplete = quotesCount > 0 || servicesCount > 0;
  const clientPortalComplete = Boolean(portalConfig && portalConfig.portalEnabled);

  const steps: OwnerSetupChecklistStep[] = [
    {
      id: 'business_details',
      stepNumber: 1,
      title: 'Complete business details',
      description:
        'Confirm your studio name, monogram, contact details, currency, and timezone in Settings.',
      actionLabel: 'Review business details',
      completed: businessDetailsComplete,
      optional: false,
    },
    {
      id: 'first_client',
      stepNumber: 2,
      title: 'Add your first client',
      description: 'Create a client record to link digital assets, projects, quotes, and billing.',
      actionLabel: 'Add client',
      completed: firstClientComplete,
      optional: false,
    },
    {
      id: 'first_quote_or_service',
      stepNumber: 3,
      title: 'Create your first quote or recurring service',
      description: 'Prepare a commercial quote or track a recurring hosting, domain, or care plan.',
      actionLabel: 'Create quote or service',
      completed: firstQuoteOrServiceComplete,
      optional: false,
    },
    {
      id: 'client_portal',
      stepNumber: 4,
      title: 'Enable the Client Portal (Optional)',
      description:
        'Configure which portal sections clients can view when you invite them to their organization.',
      actionLabel: 'Configure Client Portal',
      completed: clientPortalComplete,
      optional: true,
    },
  ];

  const requiredSteps = steps.filter((s) => !s.optional);
  const requiredStepsCompletedCount = requiredSteps.filter((s) => s.completed).length;
  const totalRequiredStepsCount = requiredSteps.length;
  const allRequiredStepsComplete = requiredStepsCompletedCount === totalRequiredStepsCount;

  const visible =
    isOwner &&
    !workspace.hasDemoData &&
    !dismissed &&
    (!allRequiredStepsComplete || !clientPortalComplete);

  return {
    visible,
    businessDetailsComplete,
    firstClientComplete,
    firstQuoteOrServiceComplete,
    clientPortalComplete,
    requiredStepsCompletedCount,
    totalRequiredStepsCount,
    allRequiredStepsComplete,
    steps,
  };
}

export function computeDeterministicClientMembershipId(
  workspaceId: string,
  clientId: string,
  userId: string
): string {
  return `${workspaceId.trim()}_${clientId.trim()}_${userId.trim()}`
    .replace(/[^a-zA-Z0-9_\-]/g, '')
    .slice(0, 128);
}

export function createDefaultWorkspacePortalConfig(
  workspace: Pick<
    Workspace,
    'id' | 'name' | 'logoText' | 'contactEmail' | 'contactPhone' | 'defaultCurrency' | 'dateFormat'
  >,
  actorUid: string,
  nowISO: string
): WorkspacePortalConfig {
  return {
    id: 'settings',
    workspaceId: workspace.id,
    portalEnabled: true,
    workspaceName: workspace.name,
    logoText: workspace.logoText,
    contactEmail: workspace.contactEmail,
    contactPhone: workspace.contactPhone,
    defaultCurrency: workspace.defaultCurrency,
    dateFormat: workspace.dateFormat,
    sections: {
      overview: true,
      services: true,
      requests: true,
      billing: true,
      projects: true,
      quotes: true,
    },
    allowClientAdminInvites: false,
    updatedBy: actorUid,
    updatedAt: nowISO,
  };
}

/**
 * Validates and prepares redemption of a single-use Client Portal invitation.
 * - Requires verified email matching the invited email address (case-insensitive).
 * - Requires rawToken whose SHA-256 hash matches `invitation.tokenHash`.
 * - Enforces expiration and revocation.
 * - Idempotent when the same authenticated user retries an already-accepted invitation.
 * - Prevents role escalation or client ID self-assignment.
 */
export function validateClientInvitationRedemption(params: {
  invitation: ClientInvitation;
  rawToken: string;
  authenticatedUid: string;
  authenticatedEmail: string;
  authenticatedDisplayName: string;
  emailVerified: boolean;
  referenceDateISO: string;
  nowISO: string;
  existingMembership?: ClientMembership | null;
}): {
  valid: boolean;
  alreadyAccepted?: boolean;
  error?: string;
  tokenHash: string;
  membership?: ClientMembership;
  updatedInvitationFields?: Pick<
    ClientInvitation,
    'status' | 'redeemedTokenHash' | 'acceptedByUid' | 'acceptedAt' | 'updatedAt'
  >;
} {
  const {
    invitation,
    rawToken,
    authenticatedUid,
    authenticatedEmail,
    authenticatedDisplayName,
    emailVerified,
    referenceDateISO,
    nowISO,
    existingMembership,
  } = params;

  const tokenHash = hashInvitationTokenSync(rawToken || '');

  if (!authenticatedUid || !authenticatedEmail.trim()) {
    return {
      valid: false,
      error: 'Sign in to your Yillee account before accepting this invitation.',
      tokenHash,
    };
  }

  if (!emailVerified) {
    return {
      valid: false,
      error: 'Your authentication provider must verify your email address before accepting this invitation.',
      tokenHash,
    };
  }

  if (authenticatedEmail.trim().toLowerCase() !== invitation.email.trim().toLowerCase()) {
    return {
      valid: false,
      error: `Invitation email mismatch: this invitation was issued for ${invitation.email}, but you are signed in as ${authenticatedEmail}.`,
      tokenHash,
    };
  }

  if (!rawToken || tokenHash !== invitation.tokenHash) {
    return {
      valid: false,
      error: 'Invalid or unrecognized invitation token.',
      tokenHash,
    };
  }

  if (invitation.status === 'revoked') {
    return {
      valid: false,
      error: 'This invitation has been revoked by the studio.',
      tokenHash,
    };
  }

  const membershipId = computeDeterministicClientMembershipId(
    invitation.workspaceId,
    invitation.clientId,
    authenticatedUid
  );

  // Idempotent retry: if already accepted by the exact same user and membership is active
  if (invitation.status === 'accepted') {
    if (invitation.acceptedByUid === authenticatedUid) {
      if (existingMembership && existingMembership.status === 'revoked') {
        return {
          valid: false,
          error: 'Your client portal membership has been revoked.',
          tokenHash,
        };
      }
      const idempotentMembership: ClientMembership = existingMembership || {
        id: membershipId,
        workspaceId: invitation.workspaceId,
        workspaceName: invitation.workspaceName,
        clientId: invitation.clientId,
        clientName: invitation.clientName,
        userId: authenticatedUid,
        email: authenticatedEmail.trim().toLowerCase(),
        displayName: (authenticatedDisplayName || authenticatedEmail.split('@')[0] || 'Client User')
          .trim()
          .slice(0, 120),
        role: invitation.role,
        status: 'active',
        invitationId: invitation.id,
        invitedBy: invitation.invitedBy || '',
        revokedAt: '',
        revokedBy: '',
        createdAt: invitation.acceptedAt || nowISO,
        updatedAt: nowISO,
      };
      return {
        valid: true,
        alreadyAccepted: true,
        tokenHash,
        membership: idempotentMembership,
      };
    }
    return {
      valid: false,
      error: 'This single-use invitation has already been redeemed.',
      tokenHash,
    };
  }

  if (invitation.status === 'expired' || (invitation.expiresAt && invitation.expiresAt < referenceDateISO)) {
    return {
      valid: false,
      error: `This invitation expired on ${invitation.expiresAt}. Request a new invitation link from ${invitation.workspaceName}.`,
      tokenHash,
    };
  }

  const membership: ClientMembership = {
    id: membershipId,
    workspaceId: invitation.workspaceId,
    workspaceName: invitation.workspaceName,
    clientId: invitation.clientId,
    clientName: invitation.clientName,
    userId: authenticatedUid,
    email: authenticatedEmail.trim().toLowerCase(),
    displayName: (authenticatedDisplayName || authenticatedEmail.split('@')[0] || 'Client User')
      .trim()
      .slice(0, 120),
    role: invitation.role,
    status: 'active',
    invitationId: invitation.id,
    invitedBy: invitation.invitedBy || '',
    revokedAt: '',
    revokedBy: '',
    createdAt: nowISO,
    updatedAt: nowISO,
  };

  return {
    valid: true,
    alreadyAccepted: false,
    tokenHash,
    membership,
    updatedInvitationFields: {
      status: 'accepted',
      redeemedTokenHash: tokenHash,
      acceptedByUid: authenticatedUid,
      acceptedAt: nowISO,
      updatedAt: nowISO,
    },
  };
}

/**
 * Validates single-use token matching and revocation status for quick verification.
 */
export function validateInvitationRedemption(
  invitation: ClientInvitation,
  rawToken: string,
  referenceDateISO: string
): { valid: boolean; error?: string } {
  if (invitation.status === 'revoked') {
    return { valid: false, error: 'This invitation has already been revoked by the studio.' };
  }
  if (!rawToken || hashInvitationTokenSync(rawToken) !== invitation.tokenHash) {
    return { valid: false, error: 'Invalid or expired invitation token.' };
  }
  if (
    invitation.status === 'expired' ||
    (invitation.expiresAt && invitation.expiresAt < referenceDateISO)
  ) {
    return { valid: false, error: 'This invitation has expired.' };
  }
  return { valid: true };
}

/**
 * Evaluates whether a client portal user can access a specific portal section.
 * Enforces active membership, workspace/client portal enablement, section toggle, and role restrictions.
 * Supports both object options `{ membership, portalConfig, clientProfile, section }` and positional `(section, config, role)` or `(config, section, role)`.
 */
export function canAccessClientPortalSection(
  arg1:
    | {
        membership: ClientMembership | null | undefined;
        portalConfig: WorkspacePortalConfig | null | undefined;
        clientProfile?: PortalClientProfile | null | undefined;
        section: PortalSectionId;
      }
    | PortalSectionId
    | WorkspacePortalConfig
    | null
    | undefined,
  arg2?: any,
  arg3?: any
): any {
  if (typeof arg1 === 'object' && arg1 !== null && ('section' in arg1 || 'membership' in arg1)) {
    const { membership, portalConfig, clientProfile, section } = arg1 as any;
    if (!membership) {
      return { allowed: false, reason: 'No client portal membership found.' };
    }
    if (membership.status !== 'active') {
      return { allowed: false, reason: 'Your client portal membership has been revoked.' };
    }
    if (!portalConfig || !portalConfig.portalEnabled) {
      return { allowed: false, reason: 'The Client Portal is currently disabled for this studio.' };
    }
    if (
      portalConfig.workspaceId &&
      membership.workspaceId &&
      portalConfig.workspaceId !== membership.workspaceId
    ) {
      return { allowed: false, reason: 'Workspace mismatch on portal configuration.' };
    }
    if (clientProfile && !clientProfile.portalEnabled) {
      return {
        allowed: false,
        reason: 'Portal access is not enabled for this client organization.',
      };
    }
    if (
      clientProfile &&
      ((clientProfile.id || clientProfile.clientId) !== membership.clientId ||
        clientProfile.workspaceId !== membership.workspaceId)
    ) {
      return { allowed: false, reason: 'Cross-client access is prohibited.' };
    }
    if (portalConfig.sections && portalConfig.sections[section] === false) {
      return {
        allowed: false,
        reason: `The ${section} section is disabled by ${portalConfig.workspaceName || 'the studio'}.`,
      };
    }
    if (membership.role === 'client_member' && (section === 'billing' || section === 'quotes')) {
      return {
        allowed: false,
        reason: 'Client Members do not have permission to view billing or commercial quotes.',
      };
    }
    return { allowed: true };
  }

  // Positional calling: (section, config, role) OR (config, section, role)
  let section: PortalSectionId;
  let config: WorkspacePortalConfig | null | undefined;
  let role: ClientPortalRole = 'client_member';

  if (typeof arg1 === 'string') {
    section = arg1 as PortalSectionId;
    config = arg2;
    role = arg3 || 'client_member';
  } else {
    config = arg1 as WorkspacePortalConfig | null | undefined;
    section = arg2 as PortalSectionId;
    role = arg3 || 'client_member';
  }

  if (!config || !config.portalEnabled) {
    return false;
  }
  if (
    section !== 'notifications' &&
    config.sections &&
    config.sections[section] === false
  ) {
    return false;
  }
  if (role === 'client_member' && (section === 'billing' || section === 'quotes')) {
    return false;
  }
  return true;
}

export function canClientAdminInviteMembers(
  arg1:
    | {
        membership: ClientMembership | null | undefined;
        portalConfig: WorkspacePortalConfig | null | undefined;
        clientProfile?: PortalClientProfile | null | undefined;
        targetRole?: ClientPortalRole;
      }
    | WorkspacePortalConfig
    | null
    | undefined,
  arg2?: any
): any {
  if (typeof arg1 === 'object' && arg1 !== null && ('membership' in arg1 || 'targetRole' in arg1)) {
    const { membership, portalConfig, clientProfile, targetRole } = arg1 as any;
    if (!membership || membership.status !== 'active') {
      return { allowed: false, reason: 'Active client membership required.' };
    }
    if (membership.role !== 'client_admin') {
      return { allowed: false, reason: 'Only Client Admins can invite team members.' };
    }
    const allowInvites =
      portalConfig?.allowClientAdminInviteMembers ??
      portalConfig?.allowClientAdminInvites ??
      false;
    if (!portalConfig || !portalConfig.portalEnabled || !allowInvites) {
      return {
        allowed: false,
        reason: 'Inviting additional client members is disabled by the studio.',
      };
    }
    if (
      clientProfile &&
      (!clientProfile.portalEnabled ||
        (clientProfile.id || clientProfile.clientId) !== membership.clientId)
    ) {
      return {
        allowed: false,
        reason: 'Client portal access is not active for this organization.',
      };
    }
    if (targetRole && targetRole !== 'client_member') {
      return {
        allowed: false,
        reason: 'Client Admins may only invite users with the Client Member role.',
      };
    }
    return { allowed: true };
  }

  // Positional calling: canClientAdminInviteMembers(config, role)
  const config = arg1 as WorkspacePortalConfig | null | undefined;
  const role: ClientPortalRole = arg2 || 'client_member';
  if (role !== 'client_admin') return false;
  if (!config || !config.portalEnabled) return false;
  const allowInvites =
    config.allowClientAdminInviteMembers ?? config.allowClientAdminInvites ?? true;
  return Boolean(allowInvites);
}

// ============================================================================
// Client-Safe Projections (Never Expose Private Studio Fields)
// ============================================================================

export function buildPortalClientProfile(params: {
  client: Client;
  portalEnabled: boolean;
  actorUid: string;
  nowISO: string;
}): PortalClientProfile {
  const { client, portalEnabled, actorUid, nowISO } = params;
  return {
    id: client.id,
    workspaceId: client.workspaceId,
    name: client.name,
    contactName: client.contactName,
    email: client.email,
    phone: client.phone,
    billingAddress: client.billingAddress,
    taxId: client.taxId,
    status: client.status,
    portalEnabled: Boolean(portalEnabled),
    isDemo: client.isDemo,
    updatedBy: actorUid,
    updatedAt: nowISO,
  };
}

export function buildPortalAssetProjection(params: {
  website: Website;
  linkedProjects?: Array<Pick<Project, 'websiteId' | 'projectType'>>;
  nowISO: string;
}): PortalAssetProjection {
  const { website, linkedProjects, nowISO } = params;
  return {
    id: website.id,
    workspaceId: website.workspaceId,
    clientId: website.clientId,
    assetType: resolveAssetType(website, linkedProjects),
    name: website.name,
    url: website.url,
    platform: website.platform,
    status: website.status,
    isDemo: website.isDemo,
    updatedAt: nowISO,
  };
}

export function defaultServiceIncludedSupportLabel(category: ServiceCategory): string {
  switch (category) {
    case 'hosting':
      return 'Managed infrastructure monitoring, SSL renewal, and uptime care';
    case 'support':
      return 'Ongoing maintenance updates, security patches, and priority studio support';
    case 'domain':
      return 'Domain registration renewal and DNS configuration management';
    case 'license':
      return 'Software license continuity and version compatibility updates';
    case 'custom':
    default:
      return 'Managed recurring studio service';
  }
}

export function buildPortalServiceProjection(params: {
  service: Service;
  assetName?: string;
  clientDescription?: string;
  includedSupportSummary?: string;
  nowISO: string;
}): PortalServiceProjection {
  const { service, assetName = '', clientDescription, includedSupportSummary, nowISO } = params;
  const billingType = resolveServiceBillingType(service);
  return {
    id: service.id,
    workspaceId: service.workspaceId,
    clientId: service.clientId,
    websiteId: service.websiteId,
    assetName: assetName.trim().slice(0, 160),
    name: service.name,
    category: service.category,
    billingType,
    clientDescription: (
      clientDescription ??
      service.description ??
      `${service.name} (${service.category} service)`
    )
      .trim()
      .slice(0, 500),
    includedSupportSummary: (
      includedSupportSummary ??
      (billingType === 'one_time'
        ? service.description || 'Agreed one-time client service'
        : defaultServiceIncludedSupportLabel(service.category))
    )
      .trim()
      .slice(0, 500),
    status: service.status,
    startDate: service.startDate,
    performedDate: service.performedDate || '',
    coverageStartDate: billingType === 'one_time' ? '' : service.coverageStartDate,
    coverageEndDate: billingType === 'one_time' ? '' : service.coverageEndDate,
    nextRenewalDate: billingType === 'one_time' ? '' : service.nextRenewalDate,
    billingInterval: service.billingInterval,
    isDemo: service.isDemo,
    updatedAt: nowISO,
  };
}

export function buildClientPortalServiceProjection(
  service: Service,
  clientName: string = '',
  assetName: string = ''
): PortalServiceProjection {
  const billingType = resolveServiceBillingType(service);
  return {
    id: service.id,
    workspaceId: service.workspaceId,
    clientId: service.clientId,
    clientName,
    websiteId: service.websiteId,
    assetId: service.websiteId,
    assetName,
    name: service.name,
    category: service.category,
    billingType,
    clientDescription: (service.description || `${service.name} (${service.category} service)`)
      .trim()
      .slice(0, 500),
    status: service.status,
    startDate: service.startDate,
    performedDate: service.performedDate || '',
    coverageStartDate: billingType === 'one_time' ? '' : service.coverageStartDate,
    coverageEndDate: billingType === 'one_time' ? '' : service.coverageEndDate,
    nextRenewalDate: billingType === 'one_time' ? '' : service.nextRenewalDate,
    billingInterval: service.billingInterval,
    isDemo: service.isDemo,
    updatedAt: service.updatedAt || new Date().toISOString(),
  };
}

export function buildPortalServicePricingProjection(params: {
  service: Service;
  charges: Charge[];
  referenceDateISO: string;
  nowISO: string;
}): PortalServicePricingProjection {
  const { service, charges, referenceDateISO, nowISO } = params;
  const billingType = resolveServiceBillingType(service);
  const serviceCharges = charges
    .filter(
      (c) =>
        !c.isVoid &&
        c.clientId === service.clientId &&
        (c.serviceId === service.id ||
          (service.linkedChargeId && c.id === service.linkedChargeId) ||
          (c.coveredServiceIds && c.coveredServiceIds.includes(service.id)) ||
          ((c.sourceType === 'service_renewal' || c.sourceType === 'service_one_time') &&
            c.sourceId === service.id))
    )
    .sort((a, b) => {
      const aOpen = a.remainingMinor > 0 ? 1 : 0;
      const bOpen = b.remainingMinor > 0 ? 1 : 0;
      if (aOpen !== bOpen) return bOpen - aOpen;
      const dueCmp = (b.dueDate || '').localeCompare(a.dueDate || '');
      if (dueCmp !== 0) return dueCmp;
      return (b.issueDate || '').localeCompare(a.issueDate || '');
    });

  const latestCharge = serviceCharges[0];
  const relatedPaymentStatus: DerivedChargeStatus | 'none' = latestCharge
    ? deriveChargeStatus(latestCharge, referenceDateISO)
    : 'none';

  return {
    id: service.id,
    workspaceId: service.workspaceId,
    clientId: service.clientId,
    serviceId: service.id,
    billingType,
    sellingPriceMinor: service.sellingPriceMinor,
    currency: service.currency,
    billingInterval: service.billingInterval,
    paymentDueDate: latestCharge?.dueDate || (billingType === 'one_time' ? '' : service.paymentDueDate || ''),
    relatedChargeId: latestCharge?.id || '',
    relatedPaymentStatus,
    isDemo: service.isDemo,
    updatedAt: nowISO,
  };
}

export function buildPortalChargeProjection(
  charge: Charge,
  nowISO: string,
  referenceDateISO?: string
): PortalChargeProjection {
  const refDate =
    referenceDateISO || (nowISO ? nowISO.slice(0, 10) : new Date().toISOString().slice(0, 10));
  const derivedStatus = deriveChargeStatus(charge, refDate);
  return {
    id: charge.id,
    workspaceId: charge.workspaceId,
    clientId: charge.clientId,
    sourceType: charge.sourceType,
    sourceId: charge.sourceId,
    description: charge.description,
    issueDate: charge.issueDate,
    dueDate: charge.dueDate,
    currency: charge.currency,
    amountMinor: charge.amountMinor,
    paidMinor: charge.paidMinor,
    remainingMinor: charge.isVoid ? 0 : charge.remainingMinor,
    status: derivedStatus,
    isVoid: charge.isVoid,
    voidReason: charge.voidReason,
    externalInvoiceRef: charge.externalInvoiceRef,
    isDemo: charge.isDemo,
    updatedAt: nowISO,
  };
}

export function buildPortalPaymentProjection(payment: Payment): PortalPaymentProjection {
  return {
    id: payment.id,
    workspaceId: payment.workspaceId,
    clientId: payment.clientId,
    chargeId: payment.chargeId,
    amountMinor: payment.amountMinor,
    currency: payment.currency,
    paymentDate: payment.paymentDate,
    method: payment.method,
    reference: payment.reference,
    isCorrection: payment.isCorrection,
    isDemo: payment.isDemo,
    createdAt: payment.createdAt,
  };
}

export function buildPortalProjectProjection(paramsOrProject: any, maybeNowISO?: string): PortalProjectProjection {
  let project: Project;
  let nowISO: string;

  if (paramsOrProject && typeof paramsOrProject === 'object' && 'project' in paramsOrProject) {
    project = paramsOrProject.project;
    nowISO = paramsOrProject.nowISO || new Date().toISOString();
  } else {
    project = paramsOrProject as Project;
    nowISO = maybeNowISO || new Date().toISOString();
  }

  const milestones: PortalProjectMilestone[] = (project.checklist || []).map((c, i) => ({
    id: c.id || `ms_${i}`,
    title: c.label,
    targetDate: project.targetDate || '',
    completed: Boolean(c.completed),
    status: c.completed ? 'completed' : 'pending',
  }));

  return {
    id: project.id,
    workspaceId: project.workspaceId,
    clientId: project.clientId,
    websiteId: project.websiteId,
    assetName: '',
    name: project.name,
    title: project.name,
    clientSummary: (project.description || '').slice(0, 500),
    projectType: project.projectType,
    status: project.status,
    startDate: project.startDate,
    targetDate: project.targetDate,
    publishedAt: nowISO,
    isPublished: true,
    milestones,
    publishedUpdates: [],
    updates: [],
    requestedActions: [],
    clientActions: [],
    isDemo: project.isDemo,
    updatedBy: (project as any).updatedBy || project.createdBy || '',
    updatedAt: nowISO,
  };
}

export function buildClientPortalProjectProjection(project: Project, nowISO?: string): PortalProjectProjection {
  return buildPortalProjectProjection(project, nowISO);
}

export function buildClientPortalChargeProjection(
  charge: Charge,
  nowISO?: string,
  referenceDateISO?: string
): PortalChargeProjection {
  return buildPortalChargeProjection(charge, nowISO || new Date().toISOString(), referenceDateISO);
}

export function buildClientPortalQuoteProjection(
  quote: Quote,
  referenceDateISO?: string,
  nowISO?: string
): PortalQuoteProjection | null {
  const ref = referenceDateISO || new Date().toISOString().slice(0, 10);
  const now = nowISO || new Date().toISOString();
  return buildPortalQuoteProjection(quote, ref, now);
}

/**
 * Builds a client-safe Quote projection.
 * Returns `null` if the quote is a draft (drafts are NEVER exposed to the Client Portal).
 * Strictly excludes `internalNotes` and internal studio conversion metadata.
 */
export function buildPortalQuoteProjection(
  quote: Quote,
  referenceDateISO: string,
  nowISO: string
): PortalQuoteProjection | null {
  if (quote.status === 'draft') {
    return null;
  }
  const effectiveStatus = deriveQuoteEffectiveStatus(quote, referenceDateISO);
  if (effectiveStatus === 'draft') {
    return null;
  }
  return {
    id: quote.id,
    workspaceId: quote.workspaceId,
    clientId: quote.clientId,
    ...(quote.linkedProjectId ? { linkedProjectId: quote.linkedProjectId } : {}),
    ...(quote.linkedChangeRequestId ? { linkedChangeRequestId: quote.linkedChangeRequestId } : {}),
    quoteNumber: quote.quoteNumber,
    rootQuoteId: quote.rootQuoteId,
    revisionNumber: quote.revisionNumber,
    isCurrentRevision: quote.isCurrentRevision,
    previousRevisionQuoteId: quote.previousRevisionQuoteId,
    supersededByQuoteId: quote.supersededByQuoteId,
    title: quote.title,
    currency: quote.currency,
    issueDate: quote.issueDate,
    validUntilDate: quote.validUntilDate,
    status: effectiveStatus,
    lineItems: quote.lineItems.map(normalizeQuoteLineItem),
    oneTimeTotalMinor: quote.oneTimeTotalMinor,
    recurringMonthlyMinor: quote.recurringMonthlyMinor,
    recurringAnnualMinor: quote.recurringAnnualMinor,
    recurringBiennialMinor: quote.recurringBiennialMinor,
    annualizedRecurringEstimateMinor: quote.annualizedRecurringEstimateMinor,
    scopeAndDeliverables: quote.scopeAndDeliverables,
    exclusions: quote.exclusions,
    paymentTerms: quote.paymentTerms,
    recurringStartConditions: quote.recurringStartConditions,
    taxHandlingStatement: quote.taxHandlingStatement,
    clientFacingNotes: quote.clientFacingNotes,
    issuerSnapshot: quote.issuerSnapshot ? { ...quote.issuerSnapshot } : null,
    clientSnapshot: quote.clientSnapshot ? { ...quote.clientSnapshot } : null,
    sentAt: quote.sentAt,
    decisionAt: quote.decisionAt,
    decisionDate: quote.decisionDate,
    decisionBy: quote.decisionBy,
    decisionByName: quote.decisionByName,
    decisionReference: quote.decisionReference,
    isDemo: quote.isDemo,
    updatedBy: quote.updatedBy,
    updatedAt: nowISO,
  };
}

/**
 * Validates and computes the result of a Client Admin accepting or declining an eligible Quote in the Client Portal.
 * - Requires active `client_admin` membership for the quote's workspace & client.
 * - Requires the `quotes` portal section to be enabled.
 * - Rejects draft, superseded, expired, or already-decided quotes (unless idempotent repeat of the same decision).
 * - Rejects standalone acceptance/decline when the quote is bound to a Change Request (`linkedChangeRequestId`)
 *   unless called as part of a coordinated Change Request proposal decision (`allowLinkedChangeRequestQuoteDecision: true`).
 * - Never claims a certified electronic signature.
 * - Never automatically activates services, records payments, or converts projects.
 */
export function validateClientPortalQuoteDecision(params: {
  quote: PortalQuoteProjection;
  membership: ClientMembership | null | undefined;
  portalConfig: WorkspacePortalConfig | null | undefined;
  clientProfile: PortalClientProfile | null | undefined;
  decision: 'accepted' | 'declined';
  actorName: string;
  decisionNote?: string;
  referenceDateISO: string;
  nowISO: string;
  allowLinkedChangeRequestQuoteDecision?: boolean;
}): {
  valid: boolean;
  idempotentNoOp?: boolean;
  error?: string;
  updatedPortalQuote?: PortalQuoteProjection;
  studioQuoteDecisionFields?: Pick<
    Quote,
    | 'status'
    | 'decisionAt'
    | 'decisionDate'
    | 'decisionBy'
    | 'decisionByName'
    | 'decisionReference'
    | 'updatedBy'
    | 'updatedAt'
  >;
} {
  const {
    quote,
    membership,
    portalConfig,
    clientProfile,
    decision,
    actorName,
    decisionNote = '',
    referenceDateISO,
    nowISO,
    allowLinkedChangeRequestQuoteDecision = false,
  } = params;

  const access = canAccessClientPortalSection({
    membership,
    portalConfig,
    clientProfile,
    section: 'quotes',
  });
  if (!access.allowed || !membership) {
    return {
      valid: false,
      error: access.reason || 'You do not have permission to access quotes.',
    };
  }

  if (membership.role !== 'client_admin') {
    return {
      valid: false,
      error: 'Only Client Admins are authorized to accept or decline commercial quotes.',
    };
  }

  if (quote.workspaceId !== membership.workspaceId || quote.clientId !== membership.clientId) {
    return {
      valid: false,
      error: 'Quote does not belong to your client organization.',
    };
  }

  if (quote.linkedChangeRequestId && !allowLinkedChangeRequestQuoteDecision) {
    return {
      valid: false,
      error:
        'This quote is linked to a Project Change Request. Please review and approve or decline the full Change Request proposal (including scope and delivery schedule impact) in the Requests section.',
    };
  }

  if (!quote.isCurrentRevision) {
    return {
      valid: false,
      error: 'This quote revision has been superseded by a newer revision and cannot be decided.',
    };
  }

  // Idempotent repeat of the exact same decision on the same quote
  if (quote.status === decision) {
    return {
      valid: true,
      idempotentNoOp: true,
      updatedPortalQuote: quote,
    };
  }

  if (quote.status === 'accepted' || quote.status === 'declined') {
    return {
      valid: false,
      error: `This quote has already been marked as ${quote.status} and is locked.`,
    };
  }

  const effectiveStatus = deriveQuoteEffectiveStatus(quote, referenceDateISO);
  if (effectiveStatus === 'expired' || quote.status === 'expired') {
    return {
      valid: false,
      error: `This quote expired on ${quote.validUntilDate}. Contact ${
        portalConfig?.workspaceName || 'the studio'
      } for an updated revision.`,
    };
  }

  if (quote.status !== 'sent') {
    return {
      valid: false,
      error: 'Only sent, current quotes can be accepted or declined.',
    };
  }

  const cleanActorName = (actorName || membership.displayName || membership.email || 'Client Admin')
    .trim()
    .slice(0, 120);
  const referenceText = decisionNote.trim()
    ? `Client Portal (${cleanActorName}): ${decisionNote.trim()}`.slice(0, 500)
    : `Confirmed in Client Portal by ${cleanActorName} (${membership.email})`.slice(0, 500);

  const studioQuoteDecisionFields: Pick<
    Quote,
    | 'status'
    | 'decisionAt'
    | 'decisionDate'
    | 'decisionBy'
    | 'decisionByName'
    | 'decisionReference'
    | 'updatedBy'
    | 'updatedAt'
  > = {
    status: decision,
    decisionAt: nowISO,
    decisionDate: referenceDateISO,
    decisionBy: membership.userId,
    decisionByName: cleanActorName,
    decisionReference: referenceText,
    updatedBy: membership.userId,
    updatedAt: nowISO,
  };

  const updatedPortalQuote: PortalQuoteProjection = {
    ...quote,
    ...studioQuoteDecisionFields,
  };

  return {
    valid: true,
    idempotentNoOp: false,
    updatedPortalQuote,
    studioQuoteDecisionFields,
  };
}

/**
 * Generates the next sequential human-readable support request number within a workspace for a given year.
 * Supports both (existingRequests, year) and (year, count) signatures.
 * Example: SR-2026-001, REQ-2026-0001
 */
export function generateNextSupportRequestNumber(
  existingRequestsOrYear: Array<Pick<SupportRequest, 'requestNumber'>> | string | number,
  yearOrCount: number = new Date().getFullYear()
): string {
  if (typeof existingRequestsOrYear === 'string' || typeof existingRequestsOrYear === 'number') {
    const year = String(existingRequestsOrYear);
    const count = typeof yearOrCount === 'number' ? yearOrCount : 0;
    return `REQ-${year}-${String(count + 1).padStart(4, '0')}`;
  }
  const existingRequests = Array.isArray(existingRequestsOrYear) ? existingRequestsOrYear : [];
  const year = typeof yearOrCount === 'number' ? yearOrCount : new Date().getFullYear();
  let maxSeq = 0;
  for (const r of existingRequests) {
    if (!r.requestNumber) continue;
    const match = /^(?:SR|REQ)-\d+-(\d+)/.exec(r.requestNumber);
    if (match) {
      const num = parseInt(match[1], 10);
      if (Number.isFinite(num) && num > maxSeq) {
        maxSeq = num;
      }
    }
  }
  return `SR-${year}-${String(maxSeq + 1).padStart(3, '0')}`;
}

export function formatSupportRequestCategoryLabel(category: SupportRequestCategory): string {
  switch (category) {
    case 'support':
      return 'Technical Support';
    case 'change_request':
      return 'Change / Feature Request';
    case 'plan_change':
      return 'Service Plan Change';
    case 'non_renewal':
      return 'Non-Renewal Request';
    case 'billing':
      return 'Billing Inquiry';
    case 'other':
    default:
      return 'General Inquiry';
  }
}

/**
 * Builds a tracked SupportRequest or request data for a client requesting a service plan change or non-renewal.
 * Strictly preserves the existing service status and renewal dates — never automatically cancels or alters the service.
 * Supports both full object builder and positional arguments.
 */
export function prepareServiceChangeOrNonRenewalRequest(
  arg1: any,
  arg2?: any,
  arg3?: any,
  arg4?: any
): any {
  if (typeof arg1 === 'object' && arg1 !== null) {
    if ('requestId' in arg1) {
      const {
        requestId,
        workspaceId,
        clientId,
        clientName,
        service,
        assetName = '',
        requestType,
        details = '',
        urgency = 'normal',
        existingRequests = [],
        requesterUid,
        requesterName,
        requesterEmail,
        requesterRole,
        year = new Date().getFullYear(),
        nowISO = new Date().toISOString(),
      } = arg1;

      const requestNumber = generateNextSupportRequestNumber(existingRequests, year);
      const isCancel = requestType === 'non_renewal';
      const subject = isCancel
        ? `Cancellation / Non-Renewal Request: ${service.name}`
        : `Plan change request: ${service.name}`;

      const defaultBody = isCancel
        ? `Requested non-renewal for recurring service "${service.name}" (current renewal date: ${
            service.nextRenewalDate || 'unscheduled'
          }).`
        : `Requested a plan or scope adjustment for recurring service "${service.name}".`;

      const description = details.trim()
        ? `${defaultBody}\n\nClient notes:\n${details.trim()}`
        : defaultBody;

      return {
        id: requestId,
        workspaceId,
        clientId,
        clientName: (clientName || '').trim().slice(0, 160),
        requestNumber,
        assetId: service.websiteId || '',
        assetName: (assetName || '').trim().slice(0, 160),
        serviceId: service.id,
        serviceName: (service.name || '').trim().slice(0, 160),
        subject: subject.slice(0, 200),
        description: description.slice(0, 4000),
        category: 'service_change',
        clientUrgency: urgency,
        status: 'new',
        requesterUid,
        requesterName: (requesterName || '').trim().slice(0, 120),
        requesterEmail: (requesterEmail || '').trim().toLowerCase().slice(0, 254),
        requesterRole,
        lastReplyAt: nowISO,
        lastReplyByRole: 'client',
        isDemo: Boolean(service.isDemo),
        createdBy: requesterUid,
        createdAt: nowISO,
        updatedAt: nowISO,
      };
    }

    const serviceName = arg1.service?.name || '';
    const serviceId = arg1.service?.id || '';
    const requestType = arg1.requestType;
    const clientNotes = arg1.clientNotes || '';
    const isCancel = requestType === 'non_renewal';
    const subject = isCancel
      ? `Cancellation / Non-Renewal Request: ${serviceName}`
      : `Plan Change Request: ${serviceName}`;

    const description = [
      `Requested Action: ${isCancel ? 'Cancel / Non-renewal' : 'Plan / Scope adjustment'}`,
      `Service: ${serviceName} (${serviceId})`,
      clientNotes ? `Client Notes: ${clientNotes}` : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    return {
      category: 'service_change',
      subject,
      description,
    };
  }

  // Positional calling: (serviceId, serviceName, requestType, details)
  const serviceId = String(arg1 || '');
  const serviceName = String(arg2 || '');
  const requestType = arg3 as 'plan_change' | 'non_renewal';
  const clientNotes = String(arg4 || '');
  const isCancel = requestType === 'non_renewal';
  const subject = isCancel
    ? `Cancellation / Non-Renewal Request: ${serviceName}`
    : `Plan Change Request: ${serviceName}`;

  const description = [
    `Requested Action: ${isCancel ? 'Cancel / Non-renewal' : 'Plan / Scope adjustment'}`,
    `Service: ${serviceName} (${serviceId})`,
    clientNotes ? `Client Notes: ${clientNotes}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');

  return {
    category: 'service_change',
    subject,
    description,
  };
}

export interface PortalAttentionItem {
  id: string;
  type:
    | 'quote_decision'
    | 'project_action'
    | 'upcoming_renewal'
    | 'unpaid_charge'
    | 'overdue_charge'
    | 'request_awaiting_client';
  title: string;
  subtitle: string;
  description?: string;
  actionLabel?: string;
  actionSection?: PortalSectionId;
  targetSection: PortalSectionId;
  entityId: string;
  severity: 'normal' | 'warning' | 'urgent';
}

/**
 * Computes Client Portal Overview metrics and "Needs your attention" items.
 * Strictly respects role permissions (`client_member` never receives financial balance figures,
 * unpaid charge alerts, or quote decision prompts) and section enablement.
 */
export function computeClientPortalOverviewMetrics(params: {
  role?: ClientPortalRole;
  portalConfig?: WorkspacePortalConfig | null;
  services?: PortalServiceProjection[];
  servicePricing?: PortalServicePricingProjection[];
  requests?: SupportRequest[];
  charges?: PortalChargeProjection[];
  projects?: PortalProjectProjection[];
  quotes?: PortalQuoteProjection[];
  referenceDateISO?: string;
  defaultCurrency?: CurrencyCode;
}): {
  activeServicesCount: number;
  activeServiceCount: number;
  renewalsWithin30Days: number;
  nextRenewal: {
    service: PortalServiceProjection;
    daysUntilRenewal: number;
    window: DerivedRenewalWindow;
  } | null;
  nextRenewalDate: string | null;
  openRequestsCount: number;
  openSupportRequestsCount: number;
  pendingRequestsCount: number;
  awaitingClientRequestsCount: number;
  awaitingClientActionCount: number;
  canViewBilling: boolean;
  openBalanceMinor: number | null;
  outstandingBalanceMinor: number | null;
  outstandingByCurrency: Record<CurrencyCode, { outstandingMinor: number; overdueMinor: number }> | null;
  currency: CurrencyCode;
  attentionItems: PortalAttentionItem[];
} {
  const {
    role = 'client_member',
    portalConfig = null,
    services = [],
    requests = [],
    charges = [],
    projects = [],
    quotes = [],
    referenceDateISO = new Date().toISOString().slice(0, 10),
    defaultCurrency = 'EUR',
  } = params;

  const canViewBilling =
    role === 'client_admin' && (portalConfig ? Boolean(portalConfig.sections?.billing) : true);
  const canViewQuotes =
    role === 'client_admin' && (portalConfig ? Boolean(portalConfig.sections?.quotes) : true);
  const canViewServices = portalConfig ? Boolean(portalConfig.sections?.services) : true;
  const canViewRequests = portalConfig ? Boolean(portalConfig.sections?.requests) : true;
  const canViewProjects = portalConfig ? Boolean(portalConfig.sections?.projects) : true;

  const activeServices = canViewServices
    ? services.filter((s) => s.status === 'active')
    : [];

  const renewalsWithWindow = activeServices
    .filter((s) => Boolean(s.nextRenewalDate))
    .map((service) => {
      const { window, daysUntilRenewal } = deriveServiceRenewalWindow(
        service,
        referenceDateISO
      );
      return { service, window, daysUntilRenewal };
    })
    .sort((a, b) => a.daysUntilRenewal - b.daysUntilRenewal);

  const nextRenewal = renewalsWithWindow[0] || null;
  const renewalsWithin30Days = renewalsWithWindow.filter(
    (item) => item.daysUntilRenewal <= 30 && item.daysUntilRenewal >= -30
  ).length;

  const visibleRequests = canViewRequests ? requests : [];
  const openRequests = visibleRequests.filter(
    (r) => r.status !== 'resolved' && r.status !== 'closed'
  );
  const awaitingClientRequests = visibleRequests.filter(
    (r) => r.status === 'awaiting_client' || (r as any).status === 'waiting_on_client'
  );

  let openBalanceMinor: number | null = null;
  let totalOutstandingMinor = 0;
  let outstandingByCurrency: Record<
    CurrencyCode,
    { outstandingMinor: number; overdueMinor: number }
  > | null = null;

  if (canViewBilling) {
    outstandingByCurrency = {
      EUR: { outstandingMinor: 0, overdueMinor: 0 },
      USD: { outstandingMinor: 0, overdueMinor: 0 },
      GBP: { outstandingMinor: 0, overdueMinor: 0 },
    };
    if (!outstandingByCurrency[defaultCurrency]) {
      outstandingByCurrency[defaultCurrency] = { outstandingMinor: 0, overdueMinor: 0 };
    }
    for (const chg of charges) {
      if (chg.isVoid || chg.remainingMinor <= 0) continue;
      totalOutstandingMinor += chg.remainingMinor;
      const bucket = outstandingByCurrency[chg.currency];
      if (bucket) {
        bucket.outstandingMinor += chg.remainingMinor;
        if (deriveChargeStatus({ ...chg, isVoid: Boolean(chg.isVoid) }, referenceDateISO) === 'overdue' || chg.status === 'overdue') {
          bucket.overdueMinor += chg.remainingMinor;
        }
      }
    }
    openBalanceMinor = totalOutstandingMinor;
  }

  let pendingProjectActionsCount = 0;
  if (canViewProjects) {
    for (const prj of projects) {
      const actions = (prj.clientActions || prj.requestedActions || []).filter(
        (a: any) => !a.completed && a.status !== 'completed'
      );
      pendingProjectActionsCount += actions.length;
    }
  }
  const awaitingClientActionCount = awaitingClientRequests.length + pendingProjectActionsCount;

  const attentionItems: PortalAttentionItem[] = [];

  // 1. Quotes awaiting client decision (Client Admin only when quotes enabled)
  if (canViewQuotes) {
    for (const q of quotes) {
      const eff = deriveQuoteEffectiveStatus(q, referenceDateISO);
      if (q.isCurrentRevision && eff === 'sent') {
        attentionItems.push({
          id: `att_quote_${q.id}`,
          type: 'quote_decision',
          title: `Quote ${q.quoteNumber}: ${q.title}`,
          subtitle: `Awaiting your review and decision · Valid until ${q.validUntilDate}`,
          description: `Awaiting your review and decision · Valid until ${q.validUntilDate}`,
          actionLabel: 'Review Quote',
          actionSection: 'quotes',
          targetSection: 'quotes',
          entityId: q.id,
          severity: 'warning',
        });
      }
    }
  }

  // 2. Support requests & Change Requests awaiting client reply or decision
  if (canViewRequests) {
    for (const req of awaitingClientRequests) {
      const isChangeReq = req.requestType === 'change_request';
      const isAwaitingDecision =
        isChangeReq && req.changeWorkflowState === 'awaiting_client_decision';
      if (isAwaitingDecision && role !== 'client_admin') {
        // Client Members cannot approve or decline change proposals
        continue;
      }
      attentionItems.push({
        id: `att_req_${req.id}`,
        type: 'request_awaiting_client',
        title: `${req.requestNumber}: ${req.subject}`,
        subtitle: isAwaitingDecision
          ? 'Action required: Review change proposal and confirm approval or decline'
          : 'The studio requested additional information on this request',
        description: isAwaitingDecision
          ? 'Action required: Review change proposal and confirm approval or decline'
          : 'The studio requested additional information on this request',
        actionLabel: isAwaitingDecision ? 'Review Proposal' : 'Reply',
        actionSection: 'requests',
        targetSection: 'requests',
        entityId: req.id,
        severity: 'warning',
      });
    }
  }

  // 3. Requested project content or action (when projects enabled)
  if (canViewProjects) {
    for (const prj of projects) {
      const pendingActions = (prj.clientActions || prj.requestedActions || []).filter(
        (a: any) => !a.completed && a.status !== 'completed'
      );
      for (const act of pendingActions) {
        attentionItems.push({
          id: `att_prj_${prj.id}_${act.id}`,
          type: 'project_action',
          title: `${prj.name || prj.title}: ${act.title}`,
          subtitle: act.dueDate
            ? `Action requested by studio · Due ${act.dueDate}`
            : 'Action requested by studio',
          description: act.dueDate
            ? `Action requested by studio · Due ${act.dueDate}`
            : 'Action requested by studio',
          actionLabel: 'View Project',
          actionSection: 'projects',
          targetSection: 'projects',
          entityId: prj.id,
          severity: 'warning',
        });
      }
    }
  }

  // 4. Unpaid / overdue charges (Client Admin only when billing enabled)
  if (canViewBilling) {
    for (const chg of charges) {
      if (chg.isVoid || chg.remainingMinor <= 0) continue;
      const isOverdue =
        deriveChargeStatus({ ...chg, isVoid: Boolean(chg.isVoid) }, referenceDateISO) === 'overdue' || chg.status === 'overdue';
      attentionItems.push({
        id: `att_chg_${chg.id}`,
        type: isOverdue ? 'overdue_charge' : 'unpaid_charge',
        title: chg.description,
        subtitle: `${formatMoneyMinor(chg.remainingMinor, chg.currency)} remaining · Due ${
          chg.dueDate
        }${isOverdue ? ' (Overdue)' : ''}`,
        description: `${formatMoneyMinor(chg.remainingMinor, chg.currency)} remaining · Due ${
          chg.dueDate
        }${isOverdue ? ' (Overdue)' : ''}`,
        actionLabel: 'View Billing',
        actionSection: 'billing',
        targetSection: 'billing',
        entityId: chg.id,
        severity: isOverdue ? 'urgent' : 'normal',
      });
    }
  }

  // 5. Upcoming renewals within 30 days (when services enabled)
  if (canViewServices) {
    for (const item of renewalsWithWindow) {
      if (item.daysUntilRenewal <= 30) {
        attentionItems.push({
          id: `att_srv_${item.service.id}`,
          type: 'upcoming_renewal',
          title: `${item.service.name} renewal`,
          subtitle:
            item.daysUntilRenewal < 0
              ? `Renewal date passed (${item.service.nextRenewalDate})`
              : `Renews on ${item.service.nextRenewalDate} (in ${item.daysUntilRenewal} days)`,
          description:
            item.daysUntilRenewal < 0
              ? `Renewal date passed (${item.service.nextRenewalDate})`
              : `Renews on ${item.service.nextRenewalDate} (in ${item.daysUntilRenewal} days)`,
          actionLabel: 'View Services',
          actionSection: 'services',
          targetSection: 'services',
          entityId: item.service.id,
          severity: item.daysUntilRenewal <= 7 ? 'warning' : 'normal',
        });
      }
    }
  }

  return {
    activeServicesCount: activeServices.length,
    activeServiceCount: activeServices.length,
    renewalsWithin30Days,
    nextRenewal,
    nextRenewalDate: nextRenewal ? nextRenewal.service.nextRenewalDate : null,
    openRequestsCount: openRequests.length,
    openSupportRequestsCount: openRequests.length,
    pendingRequestsCount: openRequests.length,
    awaitingClientRequestsCount: awaitingClientRequests.length,
    awaitingClientActionCount,
    canViewBilling,
    openBalanceMinor,
    outstandingBalanceMinor: canViewBilling ? totalOutstandingMinor : null,
    outstandingByCurrency,
    currency: defaultCurrency,
    attentionItems,
  };
}

/**
 * Generates a deterministic idempotent notification ID from a workspaceId and dedupeKey
 * so retries never create duplicate notifications.
 */
export function computeDeterministicNotificationId(
  workspaceId: string,
  dedupeKey: string
): string {
  const digest = hashInvitationTokenSync(`${workspaceId}:${dedupeKey}`).slice(0, 28);
  return `ntf_${digest}`;
}

export function resolveNotificationEntityType(params: {
  entityType?: NotificationEntityType;
  eventType: PortalNotificationEventType;
}): NotificationEntityType {
  if (params.entityType) return params.entityType;
  const { eventType } = params;
  if (eventType.startsWith('change_request')) return 'change_request';
  if (eventType.startsWith('quote')) return 'quote';
  if (eventType.startsWith('project')) return 'project';
  if (eventType.startsWith('task')) return 'task';
  if (eventType.startsWith('service')) return 'service';
  if (eventType === 'billing.payment_recorded') return 'payment';
  if (eventType.startsWith('billing')) return 'charge';
  if (eventType.startsWith('workspace') || eventType === 'client_invitation_accepted') {
    return 'member';
  }
  return 'support_request';
}

export function resolveNotificationCategory(
  notification: Pick<PortalNotification, 'category' | 'eventType' | 'entityType'>
): NotificationCategory {
  if (notification.category) return notification.category;
  const { eventType, entityType } = notification;
  if (eventType.startsWith('change_request') || entityType === 'change_request') {
    return 'change_requests';
  }
  if (eventType.startsWith('quote') || entityType === 'quote') {
    return 'quotes';
  }
  if (eventType.startsWith('project') || entityType === 'project') {
    return 'projects';
  }
  if (eventType.startsWith('task') || entityType === 'task') {
    return 'tasks';
  }
  if (eventType.startsWith('service') || entityType === 'service') {
    return 'services';
  }
  if (
    eventType.startsWith('billing') ||
    entityType === 'charge' ||
    entityType === 'payment'
  ) {
    return 'billing';
  }
  if (
    eventType.startsWith('workspace') ||
    eventType === 'client_invitation_accepted' ||
    entityType === 'workspace' ||
    entityType === 'member'
  ) {
    return 'workspace';
  }
  return 'requests';
}

export function resolveNotificationActionUrl(params: {
  recipientScope: 'studio' | 'client' | 'user';
  entityType: NotificationEntityType;
  entityId: string;
  eventType: PortalNotificationEventType;
}): string {
  const { recipientScope, entityType, eventType } = params;
  if (eventType.startsWith('change_request') || entityType === 'change_request') {
    return '#requests';
  }
  switch (entityType) {
    case 'support_request':
      return '#requests';
    case 'quote':
      return '#quotes';
    case 'project':
      return '#projects';
    case 'task':
      return recipientScope === 'client' ? '#projects' : '#tasks';
    case 'service':
      return '#services';
    case 'charge':
    case 'payment':
      return '#billing';
    case 'workspace':
    case 'member':
      return recipientScope === 'client' ? '#team' : '#settings';
    default:
      return '#overview';
  }
}

export function shouldSuppressSelfNotification(params: {
  recipientScope: 'studio' | 'client' | 'user';
  targetUserUid?: string;
  actorUid?: string;
}): boolean {
  const targetUid = (params.targetUserUid || '').trim();
  const actorUid = (params.actorUid || '').trim();
  if (!targetUid || !actorUid || actorUid === 'system') return false;
  if (params.recipientScope === 'user' && targetUid === actorUid) {
    return true;
  }
  return false;
}

export const ALL_NOTIFICATION_CATEGORIES: NotificationCategory[] = [
  'requests',
  'change_requests',
  'quotes',
  'projects',
  'tasks',
  'billing',
  'services',
  'workspace',
];

export const DEFAULT_NOTIFICATION_CATEGORY_PREFERENCES: NotificationCategoryPreferences = {
  requests: true,
  change_requests: true,
  quotes: true,
  projects: true,
  tasks: true,
  billing: true,
  services: true,
  workspace: true,
};

export function createDefaultUserNotificationPreferences(
  nowISO: string = new Date().toISOString()
): UserNotificationPreferences {
  return {
    categories: { ...DEFAULT_NOTIFICATION_CATEGORY_PREFERENCES },
    byWorkspace: {},
    updatedAt: nowISO,
  };
}

/**
 * Resolves effective category preferences for a user, safely falling back to defaults
 * and applying optional workspace-scoped overrides without leaking across workspaces.
 */
export function resolveEffectiveNotificationPreferences(params?: {
  profile?: Pick<UserProfile, 'notificationPreferences'> | null;
  preferences?: UserNotificationPreferences | null;
  workspaceId?: string;
}): NotificationCategoryPreferences {
  const prefs = params?.preferences ?? params?.profile?.notificationPreferences ?? null;
  const baseCategories: Partial<NotificationCategoryPreferences> = prefs?.categories || {};
  const cleanWorkspaceId = (params?.workspaceId || '').trim();
  const workspaceOverrides: Partial<NotificationCategoryPreferences> =
    cleanWorkspaceId && prefs?.byWorkspace && typeof prefs.byWorkspace[cleanWorkspaceId] === 'object'
      ? prefs.byWorkspace[cleanWorkspaceId] || {}
      : {};

  const resolved: NotificationCategoryPreferences = {
    ...DEFAULT_NOTIFICATION_CATEGORY_PREFERENCES,
  };

  for (const cat of ALL_NOTIFICATION_CATEGORIES) {
    if (typeof baseCategories[cat] === 'boolean') {
      resolved[cat] = baseCategories[cat];
    }
    if (typeof workspaceOverrides[cat] === 'boolean') {
      resolved[cat] = workspaceOverrides[cat]!;
    }
  }

  return resolved;
}

/**
 * Pure helper to update a single category or full category map in UserNotificationPreferences.
 */
export function updateNotificationPreferenceState(params: {
  current?: UserNotificationPreferences | null;
  category?: NotificationCategory;
  enabled?: boolean;
  categoriesPatch?: Partial<NotificationCategoryPreferences>;
  workspaceId?: string;
  scope?: 'global' | 'workspace';
  nowISO: string;
}): UserNotificationPreferences {
  const {
    current,
    category,
    enabled,
    categoriesPatch,
    workspaceId,
    scope = 'global',
    nowISO,
  } = params;

  const baseCategories: NotificationCategoryPreferences = {
    ...DEFAULT_NOTIFICATION_CATEGORY_PREFERENCES,
  };
  if (current?.categories) {
    for (const cat of ALL_NOTIFICATION_CATEGORIES) {
      if (typeof current.categories[cat] === 'boolean') {
        baseCategories[cat] = current.categories[cat];
      }
    }
  }

  const nextByWorkspace: Record<string, Partial<NotificationCategoryPreferences>> = {};
  if (current?.byWorkspace && typeof current.byWorkspace === 'object') {
    for (const [wsId, wsMap] of Object.entries(current.byWorkspace)) {
      if (wsMap && typeof wsMap === 'object') {
        nextByWorkspace[wsId] = { ...wsMap };
      }
    }
  }

  const patch: Partial<NotificationCategoryPreferences> = {
    ...(categoriesPatch || {}),
    ...(category && typeof enabled === 'boolean' ? { [category]: enabled } : {}),
  };

  const cleanWorkspaceId = (workspaceId || '').trim();
  if (scope === 'workspace' && cleanWorkspaceId) {
    const existingWs = nextByWorkspace[cleanWorkspaceId] || {};
    const updatedWs: Partial<NotificationCategoryPreferences> = { ...existingWs };
    for (const cat of ALL_NOTIFICATION_CATEGORIES) {
      if (typeof patch[cat] === 'boolean') {
        updatedWs[cat] = patch[cat];
      }
    }
    nextByWorkspace[cleanWorkspaceId] = updatedWs;
  } else {
    for (const cat of ALL_NOTIFICATION_CATEGORIES) {
      if (typeof patch[cat] === 'boolean') {
        baseCategories[cat] = patch[cat]!;
      }
    }
  }

  return {
    categories: baseCategories,
    byWorkspace: nextByWorkspace,
    updatedAt: nowISO,
  };
}

/**
 * Returns the explicit workspace-specific category override map for a given workspaceId,
 * or an empty object when no overrides are configured for that workspace.
 */
export function getWorkspaceNotificationOverrides(
  preferences: UserNotificationPreferences | null | undefined,
  workspaceId?: string
): Partial<NotificationCategoryPreferences> {
  const cleanWorkspaceId = (workspaceId || '').trim();
  if (
    !cleanWorkspaceId ||
    !preferences?.byWorkspace ||
    typeof preferences.byWorkspace[cleanWorkspaceId] !== 'object' ||
    !preferences.byWorkspace[cleanWorkspaceId]
  ) {
    return {};
  }
  const raw = preferences.byWorkspace[cleanWorkspaceId]!;
  const result: Partial<NotificationCategoryPreferences> = {};
  for (const cat of ALL_NOTIFICATION_CATEGORIES) {
    if (typeof raw[cat] === 'boolean') {
      result[cat] = raw[cat];
    }
  }
  return result;
}

/**
 * Returns true if the given category has an explicit workspace-specific override
 * stored in notificationPreferences.byWorkspace[workspaceId].
 */
export function hasWorkspaceNotificationOverride(
  preferences: UserNotificationPreferences | null | undefined,
  workspaceId: string | undefined,
  category: NotificationCategory
): boolean {
  const overrides = getWorkspaceNotificationOverrides(preferences, workspaceId);
  return typeof overrides[category] === 'boolean';
}

/**
 * Counts how many notification categories have explicit overrides for the specified workspace.
 */
export function countWorkspaceNotificationOverrides(
  preferences: UserNotificationPreferences | null | undefined,
  workspaceId?: string
): number {
  const overrides = getWorkspaceNotificationOverrides(preferences, workspaceId);
  return Object.keys(overrides).length;
}

/**
 * Pure helper to remove all explicit category overrides for a single workspace so it
 * inherits the user's global All Workspaces defaults, without affecting global preferences
 * or any other workspace's overrides.
 */
export function resetWorkspaceNotificationPreferencesState(params: {
  current?: UserNotificationPreferences | null;
  workspaceId: string;
  nowISO: string;
}): UserNotificationPreferences {
  const { current, workspaceId, nowISO } = params;

  const baseCategories: NotificationCategoryPreferences = {
    ...DEFAULT_NOTIFICATION_CATEGORY_PREFERENCES,
  };
  if (current?.categories) {
    for (const cat of ALL_NOTIFICATION_CATEGORIES) {
      if (typeof current.categories[cat] === 'boolean') {
        baseCategories[cat] = current.categories[cat];
      }
    }
  }

  const cleanWorkspaceId = (workspaceId || '').trim();
  const nextByWorkspace: Record<string, Partial<NotificationCategoryPreferences>> = {};
  if (current?.byWorkspace && typeof current.byWorkspace === 'object') {
    for (const [wsId, wsMap] of Object.entries(current.byWorkspace)) {
      if (wsId !== cleanWorkspaceId && wsMap && typeof wsMap === 'object') {
        nextByWorkspace[wsId] = { ...wsMap };
      }
    }
  }

  return {
    categories: baseCategories,
    byWorkspace: nextByWorkspace,
    updatedAt: nowISO,
  };
}

/**
 * Determines whether an event is an essential security, access, role, or membership alert
 * that must NEVER be suppressed by user category preferences.
 */
export function isEssentialNotificationEvent(
  eventType: PortalNotificationEventType | string,
  notification?: Partial<Pick<PortalNotification, 'isEssentialAlert' | 'eventType'>>
): boolean {
  if (notification?.isEssentialAlert === true) return true;
  const ev = String(eventType || notification?.eventType || '').trim();
  return (
    ev === 'workspace.member_added' ||
    ev === 'workspace.member_removed' ||
    ev === 'workspace.role_changed' ||
    ev === 'client_invitation_accepted' ||
    ev === 'client_membership.revoked'
  );
}

/**
 * Evaluates whether a notification should be delivered/shown under a user's category preferences.
 * Essential security/access alerts and already-read history are never suppressed.
 */
export function shouldDeliverNotificationForPreferences(params: {
  notification: Pick<
    PortalNotification,
    'category' | 'eventType' | 'entityType' | 'isEssentialAlert' | 'createdAt'
  > &
    Partial<Pick<PortalNotification, 'read' | 'readByUids'>>;
  effectivePreferences?: Partial<NotificationCategoryPreferences> | null;
  preferenceUpdatedAt?: string;
  userUid?: string;
}): boolean {
  const { notification, effectivePreferences, preferenceUpdatedAt, userUid } = params;
  if (isEssentialNotificationEvent(notification.eventType, notification)) {
    return true;
  }
  if (!effectivePreferences) {
    return true;
  }
  // Preserve historical notifications created prior to an explicit preference cutoff timestamp
  if (
    preferenceUpdatedAt &&
    notification.createdAt &&
    notification.createdAt < preferenceUpdatedAt
  ) {
    return true;
  }
  // Preserve already-read notification history for the user when no explicit timestamp cutoff is passed
  if (
    !preferenceUpdatedAt &&
    userUid &&
    (notification.read === true ||
      (Array.isArray(notification.readByUids) && notification.readByUids.includes(userUid)))
  ) {
    return true;
  }
  const category = resolveNotificationCategory(notification);
  const allowed = effectivePreferences[category];
  return allowed !== false;
}

/**
 * Centralized deterministic priority classification for notifications.
 * Maps trusted business event types to 'important' | 'normal' | 'informational'.
 * Unknown or legacy event types safely default to 'normal'.
 */
export function resolveNotificationPriority(
  notification: Pick<PortalNotification, 'eventType'> &
    Partial<Pick<PortalNotification, 'priority' | 'entityType' | 'category' | 'isEssentialAlert'>>
): NotificationPriority {
  if (
    notification.priority === 'important' ||
    notification.priority === 'normal' ||
    notification.priority === 'informational'
  ) {
    return notification.priority;
  }

  const ev = String(notification.eventType || '').trim();

  // Important priority events
  if (
    ev === 'request.awaiting_client' ||
    ev === 'request.reopened' ||
    ev === 'support_request_reopened' ||
    ev === 'request.assigned' ||
    ev === 'change_request.created' ||
    ev === 'change_request.proposal_published' ||
    ev === 'change_request_proposal_published' ||
    ev === 'change_request.client_decision' ||
    ev === 'change_request_approved' ||
    ev === 'change_request_declined' ||
    ev === 'quote.awaiting_decision' ||
    ev === 'quote.client_decision' ||
    ev === 'quote_accepted' ||
    ev === 'quote_declined' ||
    ev === 'quote.followup_due' ||
    ev === 'project.action_requested' ||
    ev === 'billing.charge_issued' ||
    ev === 'workspace.role_changed' ||
    ev === 'workspace.member_removed' ||
    ev === 'client_membership.revoked'
  ) {
    return 'important';
  }

  // Informational priority events
  if (
    ev === 'request.resolved' ||
    ev === 'request.closed' ||
    ev === 'support_request_status_changed' ||
    ev === 'change_request.completed' ||
    ev === 'project.status_changed' ||
    ev === 'workspace.member_added' ||
    ev === 'client_invitation_accepted'
  ) {
    return 'informational';
  }

  // Normal priority events (and safe fallback for unknown legacy events)
  return 'normal';
}

export interface NotificationActionMetadata {
  actionRequired: boolean;
  actionType?: string;
  actionLabel?: string;
  actionStatus?: NotificationActionStatus;
}

/**
 * Resolves initial Action Required metadata from a trusted business event type and recipient scope.
 */
export function resolveNotificationActionMetadata(params: {
  eventType: PortalNotificationEventType | string;
  recipientScope: 'studio' | 'client' | 'user';
  entityType: NotificationEntityType;
}): NotificationActionMetadata {
  const { eventType, recipientScope, entityType } = params;
  const ev = String(eventType || '').trim();

  // 1. Support Requests
  if (
    (ev === 'request.created' || ev === 'support_request_created') &&
    (recipientScope === 'studio' || recipientScope === 'user')
  ) {
    return {
      actionRequired: true,
      actionType: 'triage_request',
      actionLabel: 'Review Request',
      actionStatus: 'open',
    };
  }
  if (
    (ev === 'request.reopened' || ev === 'support_request_reopened') &&
    (recipientScope === 'studio' || recipientScope === 'user')
  ) {
    return {
      actionRequired: true,
      actionType: 'review_reopened_request',
      actionLabel: 'Review Request',
      actionStatus: 'open',
    };
  }
  if (ev === 'request.assigned' && (recipientScope === 'user' || recipientScope === 'studio')) {
    return {
      actionRequired: true,
      actionType: 'handle_assigned_request',
      actionLabel: 'Review Request',
      actionStatus: 'open',
    };
  }
  if (ev === 'request.awaiting_client' && recipientScope === 'client') {
    return {
      actionRequired: true,
      actionType: 'respond_to_request',
      actionLabel: 'Review Request',
      actionStatus: 'open',
    };
  }
  if (
    (ev === 'request.public_reply' || ev === 'support_request_reply') &&
    (recipientScope === 'studio' || recipientScope === 'user')
  ) {
    return {
      actionRequired: true,
      actionType: 'respond_to_client_reply',
      actionLabel: 'Review Request',
      actionStatus: 'open',
    };
  }

  // 2. Change Requests
  if (
    ev === 'change_request.created' &&
    (recipientScope === 'studio' || recipientScope === 'user')
  ) {
    return {
      actionRequired: true,
      actionType: 'assess_change_request',
      actionLabel: 'Review Proposal',
      actionStatus: 'open',
    };
  }
  if (
    (ev === 'change_request.proposal_published' ||
      ev === 'change_request_proposal_published') &&
    recipientScope === 'client'
  ) {
    return {
      actionRequired: true,
      actionType: 'decide_change_proposal',
      actionLabel: 'Review Proposal',
      actionStatus: 'open',
    };
  }
  if (
    (ev === 'change_request.client_decision' || ev === 'change_request_approved') &&
    (recipientScope === 'studio' || recipientScope === 'user')
  ) {
    return {
      actionRequired: true,
      actionType: 'execute_approved_change_request',
      actionLabel: 'Review Proposal',
      actionStatus: 'open',
    };
  }

  // 3. Quotes
  if (ev === 'quote.awaiting_decision' && recipientScope === 'client') {
    return {
      actionRequired: true,
      actionType: 'decide_quote',
      actionLabel: 'Review Quote',
      actionStatus: 'open',
    };
  }
  if (
    ev === 'quote.followup_due' &&
    (recipientScope === 'studio' || recipientScope === 'user')
  ) {
    return {
      actionRequired: true,
      actionType: 'followup_quote',
      actionLabel: 'Review Quote',
      actionStatus: 'open',
    };
  }

  // 4. Tasks
  if (ev === 'task.assigned' && (recipientScope === 'user' || recipientScope === 'studio')) {
    return {
      actionRequired: true,
      actionType: 'complete_task',
      actionLabel: 'Open Task',
      actionStatus: 'open',
    };
  }

  // 5. Projects
  if (ev === 'project.action_requested' && recipientScope === 'client') {
    return {
      actionRequired: true,
      actionType: 'complete_project_action',
      actionLabel: 'View Project',
      actionStatus: 'open',
    };
  }

  // 6. Billing
  if (ev === 'billing.charge_issued' && recipientScope === 'client') {
    return {
      actionRequired: true,
      actionType: 'settle_charge',
      actionLabel: 'View Billing',
      actionStatus: 'open',
    };
  }

  // 7. Services
  if (
    ev === 'service.renewal_upcoming' &&
    (recipientScope === 'studio' || recipientScope === 'user')
  ) {
    return {
      actionRequired: true,
      actionType: 'process_service_renewal',
      actionLabel: 'View Service',
      actionStatus: 'open',
    };
  }

  // Default non-actionable label by entity type
  let defaultLabel = 'Open Record';
  switch (entityType) {
    case 'support_request':
      defaultLabel = 'Review Request';
      break;
    case 'change_request':
      defaultLabel = 'Review Proposal';
      break;
    case 'quote':
      defaultLabel = 'Review Quote';
      break;
    case 'task':
      defaultLabel = 'Open Task';
      break;
    case 'project':
      defaultLabel = 'View Project';
      break;
    case 'charge':
    case 'payment':
      defaultLabel = 'View Billing';
      break;
    case 'service':
      defaultLabel = 'View Service';
      break;
    default:
      defaultLabel = 'View Details';
      break;
  }

  return {
    actionRequired: false,
    actionLabel: defaultLabel,
    actionStatus: 'no_longer_applicable',
  };
}

export function resolveNotificationEventFamily(
  eventType: PortalNotificationEventType | string
): string {
  const ev = String(eventType || '').trim();
  if (ev === 'request.public_reply' || ev === 'support_request_reply') return 'request_reply';
  if (
    ev === 'request.resolved' ||
    ev === 'request.closed' ||
    ev === 'support_request_status_changed'
  ) {
    return 'request_status';
  }
  if (ev === 'request.created' || ev === 'support_request_created') return 'request_created';
  if (ev === 'request.reopened' || ev === 'support_request_reopened') return 'request_reopened';
  if (ev.startsWith('change_request')) return 'change_request_update';
  if (ev.startsWith('quote')) return 'quote_update';
  if (ev.startsWith('project')) return 'project_update';
  if (ev.startsWith('task')) return 'task_update';
  if (ev.startsWith('service')) return 'service_update';
  if (ev.startsWith('billing')) return 'billing_update';
  if (ev.startsWith('workspace') || ev === 'client_invitation_accepted') return 'workspace_access';
  return ev || 'general';
}

export function computeNotificationGroupKey(params: {
  workspaceId: string;
  recipientScope: 'studio' | 'client' | 'user';
  clientId?: string;
  targetUserUid?: string;
  category: NotificationCategory;
  entityType: NotificationEntityType;
  entityId: string;
  eventType: PortalNotificationEventType | string;
}): string {
  const {
    workspaceId,
    recipientScope,
    clientId = '',
    targetUserUid = '',
    category,
    entityType,
    entityId,
    eventType,
  } = params;
  const family = resolveNotificationEventFamily(eventType);
  return `${workspaceId}:${recipientScope}:${clientId}:${targetUserUid}:${category}:${entityType}:${entityId}:${family}`;
}

export function buildPortalNotificationRecord(params: {
  workspaceId: string;
  recipientScope: 'studio' | 'client' | 'user';
  clientId: string;
  targetClientRole?: 'all' | 'client_admin';
  targetUserUid?: string;
  recipientUserId?: string;
  targetRole?: string;
  category?: NotificationCategory;
  priority?: NotificationPriority;
  actionRequired?: boolean;
  actionType?: string;
  actionLabel?: string;
  actionStatus?: NotificationActionStatus;
  dedupeKey?: string;
  sourceEventId?: string;
  eventType: PortalNotificationEventType;
  title: string;
  summary?: string;
  message?: string;
  entityType?: NotificationEntityType;
  entityId?: string;
  relatedEntityId?: string;
  actionUrl?: string;
  actorUid?: string;
  actorName?: string;
  nowISO: string;
}): PortalNotification {
  const {
    workspaceId,
    recipientScope,
    clientId,
    targetClientRole = 'all',
    eventType,
    title,
    nowISO,
  } = params;

  const resolvedEntityId = (params.entityId || params.relatedEntityId || 'global').trim().slice(0, 128);
  const resolvedSummary = (params.summary || params.message || '').trim().slice(0, 400);
  const resolvedEntityType = resolveNotificationEntityType({
    entityType: params.entityType,
    eventType,
  });
  const resolvedCategory = resolveNotificationCategory({
    category: params.category,
    eventType,
    entityType: resolvedEntityType,
  });

  const resolvedPriority = resolveNotificationPriority({
    priority: params.priority,
    eventType,
    entityType: resolvedEntityType,
    category: resolvedCategory,
  });

  const actionMeta = resolveNotificationActionMetadata({
    eventType,
    recipientScope,
    entityType: resolvedEntityType,
  });

  const resolvedActionRequired =
    typeof params.actionRequired === 'boolean'
      ? params.actionRequired
      : actionMeta.actionRequired;
  const resolvedActionType = (params.actionType || actionMeta.actionType || '').trim().slice(0, 80);
  const resolvedActionLabel = (params.actionLabel || actionMeta.actionLabel || 'Open Record')
    .trim()
    .slice(0, 60);
  const resolvedActionStatus: NotificationActionStatus =
    params.actionStatus ||
    (resolvedActionRequired ? 'open' : 'no_longer_applicable');

  const resolvedDedupeKey = (
    params.dedupeKey ||
    params.sourceEventId ||
    `${resolvedEntityType}_${resolvedEntityId}_${eventType}_${nowISO}`
  )
    .trim()
    .slice(0, 160);

  const resolvedTargetUid = (params.targetUserUid || params.recipientUserId || '').trim().slice(0, 128);
  const resolvedActorUid = (params.actorUid || 'system').trim().slice(0, 128);
  const resolvedActionUrl = (
    params.actionUrl ||
    resolveNotificationActionUrl({
      recipientScope,
      entityType: resolvedEntityType,
      entityId: resolvedEntityId,
      eventType,
    })
  )
    .trim()
    .slice(0, 240);

  const resolvedGroupKey = computeNotificationGroupKey({
    workspaceId,
    recipientScope,
    clientId: (clientId || '').trim(),
    targetUserUid: resolvedTargetUid,
    category: resolvedCategory,
    entityType: resolvedEntityType,
    entityId: resolvedEntityId,
    eventType,
  }).slice(0, 200);

  const essential = isEssentialNotificationEvent(eventType);

  const record: PortalNotification = {
    id: computeDeterministicNotificationId(workspaceId, resolvedDedupeKey),
    workspaceId,
    recipientScope,
    clientId: (clientId || '').trim().slice(0, 128),
    targetClientRole,
    category: resolvedCategory,
    priority: resolvedPriority,
    actionRequired: resolvedActionRequired,
    actionLabel: resolvedActionLabel,
    actionStatus: resolvedActionStatus,
    groupKey: resolvedGroupKey,
    isEssentialAlert: essential,
    dedupeKey: resolvedDedupeKey,
    sourceEventId: resolvedDedupeKey,
    eventType,
    title: title.trim().slice(0, 160),
    summary: resolvedSummary,
    message: resolvedSummary || title.trim().slice(0, 160),
    read: false,
    entityType: resolvedEntityType,
    entityId: resolvedEntityId,
    actionUrl: resolvedActionUrl,
    actorUid: resolvedActorUid,
    readByUids: [],
    createdBy: resolvedActorUid,
    createdAt: nowISO,
    updatedAt: nowISO,
  };

  if (resolvedActionType) {
    record.actionType = resolvedActionType;
  }
  if (resolvedTargetUid) {
    record.targetUserUid = resolvedTargetUid;
    record.recipientUserId = resolvedTargetUid;
  }
  if (params.targetRole) {
    record.targetRole = params.targetRole.trim().slice(0, 40);
  }
  if (params.relatedEntityId) {
    record.relatedEntityId = params.relatedEntityId.trim().slice(0, 128);
  }
  if (params.actorName) {
    record.actorName = params.actorName.trim().slice(0, 120);
  }

  return record;
}

export function isNotificationUnreadForUser(
  notification: PortalNotification,
  userUid: string
): boolean {
  const cleanUid = (userUid || '').trim();
  if (Array.isArray(notification.readByUids) && cleanUid && notification.readByUids.includes(cleanUid)) {
    return false;
  }
  if (notification.read === true && (notification.recipientScope === 'user' || !cleanUid || (notification.readByUids || []).length === 0)) {
    return false;
  }
  return true;
}

export function filterNotificationsForRecipient(params: {
  notifications: PortalNotification[];
  surface: 'studio' | 'client_portal';
  userUid: string;
  workspaceId: string;
  isStudioMember?: boolean;
  clientMembership?: Pick<ClientMembership, 'clientId' | 'role' | 'status'> | null;
  effectivePreferences?: Partial<NotificationCategoryPreferences> | null;
  preferenceUpdatedAt?: string;
}): PortalNotification[] {
  const {
    notifications,
    surface,
    userUid,
    workspaceId,
    isStudioMember = true,
    clientMembership = null,
    effectivePreferences = null,
    preferenceUpdatedAt,
  } = params;

  const cleanUid = (userUid || '').trim();
  const cleanWorkspaceId = (workspaceId || '').trim();
  if (!cleanUid || !cleanWorkspaceId) return [];

  const byId = new Map<string, PortalNotification>();

  for (const n of notifications) {
    if (!n || n.workspaceId !== cleanWorkspaceId) continue;

    if (surface === 'studio') {
      if (!isStudioMember) continue;
      if (n.recipientScope !== 'studio' && n.recipientScope !== 'user') continue;
      const targetUid = (n.targetUserUid || n.recipientUserId || '').trim();
      if (n.recipientScope === 'user' && targetUid !== cleanUid) continue;
      if (targetUid && targetUid !== cleanUid) continue;
    } else {
      if (!clientMembership || clientMembership.status !== 'active') continue;
      if (n.recipientScope !== 'client') continue;
      if (!n.clientId || n.clientId !== clientMembership.clientId) continue;
      if (n.targetClientRole === 'client_admin' && clientMembership.role !== 'client_admin') {
        continue;
      }
      const targetUid = (n.targetUserUid || n.recipientUserId || '').trim();
      if (targetUid && targetUid !== cleanUid) continue;
    }

    if (
      effectivePreferences &&
      !shouldDeliverNotificationForPreferences({
        notification: n,
        effectivePreferences,
        preferenceUpdatedAt,
        userUid: cleanUid,
      })
    ) {
      continue;
    }

    byId.set(n.id, n);
  }

  return Array.from(byId.values()).sort((a, b) =>
    (b.createdAt || '').localeCompare(a.createdAt || '')
  );
}

export function computeUnreadNotificationCount(
  notifications: PortalNotification[],
  userUid: string
): number {
  if (!userUid) return 0;
  return notifications.reduce(
    (acc, n) => (isNotificationUnreadForUser(n, userUid) ? acc + 1 : acc),
    0
  );
}

export interface NotificationActionEvaluationContext {
  surface?: 'studio' | 'client_portal';
  userUid?: string;
  workspaceId?: string;
  isStudioMember?: boolean;
  clientMembership?: Pick<ClientMembership, 'clientId' | 'role' | 'status'> | null;
  supportRequests?: SupportRequest[];
  quotes?: Quote[];
  portalQuotes?: PortalQuoteProjection[];
  tasks?: Task[];
  projects?: Project[];
  portalProjects?: PortalProjectProjection[];
  charges?: Charge[];
  portalCharges?: PortalChargeProjection[];
  services?: Service[];
  portalServices?: PortalServiceProjection[];
  nowISO?: string;
}

export interface NotificationActionEvaluationResult {
  isActionRequired: boolean;
  status: NotificationActionStatus;
  actionType: string;
  actionLabel: string;
  reason?: string;
}

/**
 * Evaluates whether a notification represents an active, unresolved Action Required item
 * by checking the authoritative underlying business record in real time.
 *
 * CRITICAL INVARIANT: Reading a notification (`read: true` or `readByUids`) NEVER resolves
 * the associated business action. Resolution depends strictly on the underlying record's
 * lifecycle state (or entity deletion / access revocation).
 */
export function evaluateNotificationActionState(
  notification: PortalNotification,
  context?: NotificationActionEvaluationContext
): NotificationActionEvaluationResult {
  const derivedMeta = resolveNotificationActionMetadata({
    eventType: notification.eventType,
    recipientScope: notification.recipientScope,
    entityType: notification.entityType,
  });

  const actionType = notification.actionType || derivedMeta.actionType || 'review_record';
  const actionLabel = notification.actionLabel || derivedMeta.actionLabel || 'Open Record';

  // 1. Authorization & workspace checks
  if (context?.workspaceId && notification.workspaceId !== context.workspaceId) {
    return {
      isActionRequired: false,
      status: 'no_longer_applicable',
      actionType,
      actionLabel,
      reason: 'wrong_workspace',
    };
  }

  if (context?.surface === 'client_portal') {
    if (
      !context.clientMembership ||
      context.clientMembership.status !== 'active' ||
      context.clientMembership.clientId !== notification.clientId
    ) {
      return {
        isActionRequired: false,
        status: 'no_longer_applicable',
        actionType,
        actionLabel,
        reason: 'access_revoked',
      };
    }
    if (
      notification.targetClientRole === 'client_admin' &&
      context.clientMembership.role !== 'client_admin'
    ) {
      return {
        isActionRequired: false,
        status: 'no_longer_applicable',
        actionType,
        actionLabel,
        reason: 'unauthorized_role',
      };
    }
  } else if (context?.surface === 'studio') {
    if (context.isStudioMember === false) {
      return {
        isActionRequired: false,
        status: 'no_longer_applicable',
        actionType,
        actionLabel,
        reason: 'access_revoked',
      };
    }
  }

  if (context?.userUid) {
    const targetUid = (notification.targetUserUid || notification.recipientUserId || '').trim();
    if (targetUid && targetUid !== context.userUid) {
      return {
        isActionRequired: false,
        status: 'no_longer_applicable',
        actionType,
        actionLabel,
        reason: 'different_recipient',
      };
    }
  }

  // 2. Check if this notification type is an Action Required candidate
  const isCandidate =
    typeof notification.actionRequired === 'boolean'
      ? notification.actionRequired
      : derivedMeta.actionRequired;

  if (!isCandidate) {
    return {
      isActionRequired: false,
      status: 'no_longer_applicable',
      actionType,
      actionLabel,
      reason: 'not_actionable_event',
    };
  }

  // 3. Explicit terminal actionStatus stored on the record
  if (
    notification.actionStatus === 'resolved' ||
    notification.actionStatus === 'no_longer_applicable'
  ) {
    return {
      isActionRequired: false,
      status: notification.actionStatus,
      actionType,
      actionLabel,
      reason: 'explicit_action_status',
    };
  }

  const entityId = (notification.entityId || '').trim();
  const ev = String(notification.eventType || '').trim();

  // 4. Authoritative Live Business Record Evaluation
  // 4a. Support Requests & Change Requests
  if (
    notification.entityType === 'support_request' ||
    notification.entityType === 'change_request' ||
    ev.startsWith('request.') ||
    ev.startsWith('support_request') ||
    ev.startsWith('change_request')
  ) {
    if (context?.supportRequests) {
      const req = context.supportRequests.find((r) => r.id === entityId);
      if (!req) {
        return {
          isActionRequired: false,
          status: 'no_longer_applicable',
          actionType,
          actionLabel,
          reason: 'entity_deleted',
        };
      }

      const isChangeReq =
        req.requestType === 'change_request' ||
        notification.entityType === 'change_request' ||
        ev.startsWith('change_request');

      if (isChangeReq) {
        const wf = req.changeWorkflowState || 'submitted';
        if (
          wf === 'completed' ||
          wf === 'declined' ||
          wf === 'cancelled' ||
          req.status === 'resolved' ||
          req.status === 'closed'
        ) {
          return {
            isActionRequired: false,
            status: 'resolved',
            actionType,
            actionLabel,
            reason: 'change_request_terminal',
          };
        }

        if (notification.recipientScope === 'client') {
          // Client decision on published Change Proposal
          if (wf !== 'awaiting_client_decision') {
            return {
              isActionRequired: false,
              status: 'resolved',
              actionType,
              actionLabel,
              reason: 'change_proposal_decided',
            };
          }
          return {
            isActionRequired: true,
            status: 'open',
            actionType,
            actionLabel: 'Review Proposal',
          };
        } else {
          // Studio recipient
          if (ev === 'change_request.created') {
            if (wf !== 'submitted' && wf !== 'under_review') {
              return {
                isActionRequired: false,
                status: 'resolved',
                actionType,
                actionLabel,
                reason: 'change_request_assessed',
              };
            }
          } else if (
            ev === 'change_request.client_decision' ||
            ev === 'change_request_approved'
          ) {
            if (wf !== 'approved' || Boolean(req.execution)) {
              return {
                isActionRequired: false,
                status: 'resolved',
                actionType,
                actionLabel,
                reason: 'change_request_executed_or_closed',
              };
            }
          }
          return {
            isActionRequired: true,
            status: wf === 'under_review' ? 'in_progress' : 'open',
            actionType,
            actionLabel: 'Review Proposal',
          };
        }
      }

      // Ordinary Support Request
      if (req.status === 'resolved' || req.status === 'closed') {
        return {
          isActionRequired: false,
          status: 'resolved',
          actionType,
          actionLabel,
          reason: 'request_resolved_or_closed',
        };
      }

      if (notification.recipientScope === 'client') {
        // Client needs to respond only while request is awaiting_client and client hasn't already replied after notification
        const awaitingClient =
          req.status === 'awaiting_client' || req.status === 'waiting_on_client';
        const clientAlreadyReplied =
          req.lastReplyByRole === 'client' &&
          Boolean(req.lastReplyAt && req.lastReplyAt >= notification.createdAt);
        if (!awaitingClient || clientAlreadyReplied) {
          return {
            isActionRequired: false,
            status: 'resolved',
            actionType,
            actionLabel,
            reason: 'client_responded',
          };
        }
        return {
          isActionRequired: true,
          status: 'open',
          actionType,
          actionLabel: 'Review Request',
        };
      } else {
        // Studio or user recipient
        const awaitingClient =
          req.status === 'awaiting_client' || req.status === 'waiting_on_client';
        if (awaitingClient) {
          return {
            isActionRequired: false,
            status: 'resolved',
            actionType,
            actionLabel,
            reason: 'studio_awaiting_client',
          };
        }
        if (
          (ev === 'request.public_reply' ||
            ev === 'support_request_reply' ||
            ev === 'request.created' ||
            ev === 'support_request_created' ||
            ev === 'request.reopened' ||
            ev === 'support_request_reopened') &&
          req.lastReplyByRole === 'studio' &&
          Boolean(req.lastReplyAt && req.lastReplyAt >= notification.createdAt)
        ) {
          return {
            isActionRequired: false,
            status: 'resolved',
            actionType,
            actionLabel,
            reason: 'studio_replied',
          };
        }
        if (
          (ev === 'request.created' || ev === 'support_request_created') &&
          req.status === 'in_progress'
        ) {
          return {
            isActionRequired: true,
            status: 'in_progress',
            actionType,
            actionLabel: 'Review Request',
          };
        }
        return {
          isActionRequired: true,
          status: req.status === 'in_progress' ? 'in_progress' : 'open',
          actionType,
          actionLabel: 'Review Request',
        };
      }
    }
  }

  // 4b. Quotes
  if (notification.entityType === 'quote' || ev.startsWith('quote')) {
    if (notification.recipientScope === 'client' && context?.portalQuotes) {
      const pQuote = context.portalQuotes.find((q) => q.id === entityId);
      if (!pQuote) {
        return {
          isActionRequired: false,
          status: 'no_longer_applicable',
          actionType,
          actionLabel,
          reason: 'entity_deleted',
        };
      }
      if (pQuote.status !== 'sent' || pQuote.isCurrentRevision === false) {
        return {
          isActionRequired: false,
          status: 'resolved',
          actionType,
          actionLabel,
          reason: 'quote_decided_or_superseded',
        };
      }
    } else if (context?.quotes) {
      const sQuote = context.quotes.find((q) => q.id === entityId);
      if (!sQuote) {
        return {
          isActionRequired: false,
          status: 'no_longer_applicable',
          actionType,
          actionLabel,
          reason: 'entity_deleted',
        };
      }
      if (sQuote.status !== 'sent' || sQuote.isCurrentRevision === false) {
        return {
          isActionRequired: false,
          status: 'resolved',
          actionType,
          actionLabel,
          reason: 'quote_decided_or_superseded',
        };
      }
      if (ev === 'quote.followup_due') {
        if (
          !sQuote.nextFollowUpDate ||
          Boolean(sQuote.lastContactAt && sQuote.lastContactAt >= notification.createdAt)
        ) {
          return {
            isActionRequired: false,
            status: 'resolved',
            actionType,
            actionLabel,
            reason: 'quote_followup_completed',
          };
        }
      }
    }
  }

  // 4c. Tasks
  if (notification.entityType === 'task' || ev.startsWith('task')) {
    if (context?.tasks) {
      const task = context.tasks.find((t) => t.id === entityId);
      if (!task) {
        return {
          isActionRequired: false,
          status: 'no_longer_applicable',
          actionType,
          actionLabel,
          reason: 'entity_deleted',
        };
      }
      if (task.status === 'done') {
        return {
          isActionRequired: false,
          status: 'resolved',
          actionType,
          actionLabel,
          reason: 'task_done',
        };
      }
      if (
        context.userUid &&
        task.assigneeUid &&
        task.assigneeUid !== context.userUid
      ) {
        return {
          isActionRequired: false,
          status: 'no_longer_applicable',
          actionType,
          actionLabel,
          reason: 'task_reassigned',
        };
      }
      return {
        isActionRequired: true,
        status: task.status === 'in_progress' ? 'in_progress' : 'open',
        actionType,
        actionLabel: 'Open Task',
      };
    }
  }

  // 4d. Projects
  if (notification.entityType === 'project' || ev.startsWith('project')) {
    if (notification.recipientScope === 'client' && context?.portalProjects) {
      const pProj = context.portalProjects.find((p) => p.id === entityId);
      if (!pProj || pProj.isPublished === false) {
        return {
          isActionRequired: false,
          status: 'no_longer_applicable',
          actionType,
          actionLabel,
          reason: 'entity_deleted',
        };
      }
      const actions = pProj.clientActions || pProj.requestedActions || [];
      if (notification.relatedEntityId) {
        const specific = actions.find((a) => a.id === notification.relatedEntityId);
        if (!specific || specific.status === 'completed') {
          return {
            isActionRequired: false,
            status: 'resolved',
            actionType,
            actionLabel,
            reason: 'project_action_completed',
          };
        }
      } else {
        const hasPending = actions.some((a) => a.status !== 'completed');
        if (!hasPending) {
          return {
            isActionRequired: false,
            status: 'resolved',
            actionType,
            actionLabel,
            reason: 'all_project_actions_completed',
          };
        }
      }
    } else if (context?.projects) {
      const sProj = context.projects.find((p) => p.id === entityId);
      if (!sProj) {
        return {
          isActionRequired: false,
          status: 'no_longer_applicable',
          actionType,
          actionLabel,
          reason: 'entity_deleted',
        };
      }
      if (sProj.status === 'completed' || sProj.status === 'cancelled') {
        return {
          isActionRequired: false,
          status: 'resolved',
          actionType,
          actionLabel,
          reason: 'project_completed_or_cancelled',
        };
      }
    }
  }

  // 4e. Charges / Billing
  if (notification.entityType === 'charge' || ev === 'billing.charge_issued') {
    if (notification.recipientScope === 'client' && context?.portalCharges) {
      const pChg = context.portalCharges.find((c) => c.id === entityId);
      if (!pChg) {
        return {
          isActionRequired: false,
          status: 'no_longer_applicable',
          actionType,
          actionLabel,
          reason: 'entity_deleted',
        };
      }
      if (
        pChg.status === 'paid' ||
        pChg.status === 'void' ||
        (typeof pChg.remainingMinor === 'number' && pChg.remainingMinor <= 0)
      ) {
        return {
          isActionRequired: false,
          status: 'resolved',
          actionType,
          actionLabel,
          reason: 'charge_settled_or_void',
        };
      }
    } else if (context?.charges) {
      const sChg = context.charges.find((c) => c.id === entityId);
      if (!sChg) {
        return {
          isActionRequired: false,
          status: 'no_longer_applicable',
          actionType,
          actionLabel,
          reason: 'entity_deleted',
        };
      }
      if (sChg.isVoid || sChg.remainingMinor <= 0) {
        return {
          isActionRequired: false,
          status: 'resolved',
          actionType,
          actionLabel,
          reason: 'charge_settled_or_void',
        };
      }
    }
  }

  // 4f. Services
  if (notification.entityType === 'service' || ev.startsWith('service')) {
    if (context?.services) {
      const srv = context.services.find((s) => s.id === entityId);
      if (!srv) {
        return {
          isActionRequired: false,
          status: 'no_longer_applicable',
          actionType,
          actionLabel,
          reason: 'entity_deleted',
        };
      }
      if (srv.status === 'cancelled' || srv.status === 'completed' || srv.status === 'paused') {
        return {
          isActionRequired: false,
          status: 'resolved',
          actionType,
          actionLabel,
          reason: 'service_inactive',
        };
      }
    }
  }

  return {
    isActionRequired: true,
    status: notification.actionStatus === 'in_progress' ? 'in_progress' : 'open',
    actionType,
    actionLabel,
  };
}

const PRIORITY_RANK: Record<NotificationPriority, number> = {
  important: 3,
  normal: 2,
  informational: 1,
};

/**
 * Returns all active, unresolved Action Required notifications for the current recipient,
 * deduplicated by underlying actionable entity so duplicate notifications for the same open
 * business action never clutter the Action Required queue.
 * Sorted by priority ('important' first) and newest timestamp.
 */
export function getActiveActionRequiredNotifications(
  notifications: PortalNotification[],
  context?: NotificationActionEvaluationContext
): Array<{
  notification: PortalNotification;
  evaluation: NotificationActionEvaluationResult;
  priority: NotificationPriority;
}> {
  const deduplicated = new Map<
    string,
    {
      notification: PortalNotification;
      evaluation: NotificationActionEvaluationResult;
      priority: NotificationPriority;
    }
  >();

  for (const n of notifications) {
    const evaluation = evaluateNotificationActionState(n, context);
    if (!evaluation.isActionRequired) continue;

    const priority = resolveNotificationPriority(n);
    const entityKey =
      n.entityId && n.entityId !== 'global'
        ? `${n.workspaceId}:${n.recipientScope}:${n.entityType}:${n.entityId}`
        : `${n.workspaceId}:${n.id}`;

    const existing = deduplicated.get(entityKey);
    if (!existing) {
      deduplicated.set(entityKey, { notification: n, evaluation, priority });
    } else {
      const rankDiff = PRIORITY_RANK[priority] - PRIORITY_RANK[existing.priority];
      if (
        rankDiff > 0 ||
        (rankDiff === 0 && (n.createdAt || '').localeCompare(existing.notification.createdAt || '') > 0)
      ) {
        deduplicated.set(entityKey, { notification: n, evaluation, priority });
      }
    }
  }

  return Array.from(deduplicated.values()).sort((a, b) => {
    const pDiff = PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority];
    if (pDiff !== 0) return pDiff;
    return (b.notification.createdAt || '').localeCompare(a.notification.createdAt || '');
  });
}

/**
 * Computes the count of unresolved Action Required items.
 * Strictly separate from computeUnreadNotificationCount.
 */
export function computeActionRequiredCount(
  notifications: PortalNotification[],
  context?: NotificationActionEvaluationContext
): number {
  return getActiveActionRequiredNotifications(notifications, context).length;
}

export interface NotificationDisplayGroup {
  id: string;
  groupKey: string;
  isGrouped: boolean;
  notifications: PortalNotification[];
  primaryNotification: PortalNotification;
  count: number;
  unreadCount: number;
  priority: NotificationPriority;
  category: NotificationCategory;
  entityType: NotificationEntityType;
  entityId: string;
  title: string;
  summary: string;
  latestCreatedAt: string;
  hasActiveActionRequired: boolean;
  actionEvaluation: NotificationActionEvaluationResult;
}

const DEFAULT_SMART_GROUPING_WINDOW_MS = 6 * 60 * 60 * 1000; // 6 hours

function extractEntityLabelFromTitle(title: string): string {
  const parts = (title || '').split('·').map((s) => s.trim()).filter(Boolean);
  if (parts.length >= 2) {
    return parts.slice(1).join(' · ');
  }
  return title.trim();
}

function formatSmartGroupTitle(params: {
  count: number;
  primary: PortalNotification;
  category: NotificationCategory;
  family: string;
}): string {
  const { count, primary, category, family } = params;
  const entityLabel = extractEntityLabelFromTitle(primary.title);

  if (family === 'request_reply') {
    return `${count} new replies on ${entityLabel}`;
  }
  if (category === 'requests') {
    return `${count} updates on request ${entityLabel}`;
  }
  if (category === 'change_requests') {
    return `${count} updates to change request ${entityLabel}`;
  }
  if (category === 'projects') {
    return `${count} updates to ${entityLabel}`;
  }
  if (category === 'tasks') {
    return `${count} updates to task ${entityLabel}`;
  }
  if (category === 'quotes') {
    return `${count} updates to quote ${entityLabel}`;
  }
  if (category === 'billing') {
    return `${count} billing updates · ${entityLabel}`;
  }
  if (category === 'services') {
    return `${count} service updates · ${entityLabel}`;
  }
  return `${count} updates · ${entityLabel}`;
}

/**
 * Deterministic presentation-level smart grouping for related notifications.
 *
 * Grouping invariants:
 * 1. Only groups notifications sharing the same workspaceId, recipientScope, clientId, targetUserUid,
 *    category, entityType, non-empty/non-global entityId, and compatible event family within a bounded time window.
 * 2. Never groups across different entities, clients, or workspaces.
 * 3. Never groups security-critical / essential account or role alerts.
 * 4. Never hides unresolved Action Required items inside collapsed informational groups.
 */
export function groupNotificationsSmart(params: {
  notifications: PortalNotification[];
  userUid: string;
  actionContext?: NotificationActionEvaluationContext;
  groupingWindowMs?: number;
}): NotificationDisplayGroup[] {
  const {
    notifications,
    userUid,
    actionContext,
    groupingWindowMs = DEFAULT_SMART_GROUPING_WINDOW_MS,
  } = params;

  const sorted = [...notifications].sort((a, b) =>
    (b.createdAt || '').localeCompare(a.createdAt || '')
  );

  const openGroupsByKey = new Map<
    string,
    {
      items: PortalNotification[];
      latestMs: number;
      category: NotificationCategory;
      family: string;
    }
  >();

  const orderedBuckets: Array<{
    key: string;
    items: PortalNotification[];
    category: NotificationCategory;
    family: string;
    evalResult: NotificationActionEvaluationResult;
  }> = [];

  for (const n of sorted) {
    const category = resolveNotificationCategory(n);
    const family = resolveNotificationEventFamily(n.eventType);
    const evalResult = evaluateNotificationActionState(n, actionContext);
    const isEssential = isEssentialNotificationEvent(n.eventType, n);
    const entityId = (n.entityId || '').trim();
    const canGroupEntity = Boolean(entityId && entityId !== 'global');
    const createdMs = Date.parse(n.createdAt || '');
    const validTimestamp = !Number.isNaN(createdMs);

    // Never group essential security/role alerts, global notifications, or active Action Required items
    // so unresolved actions are never hidden inside collapsed informational groups.
    if (isEssential || !canGroupEntity || evalResult.isActionRequired || !validTimestamp) {
      orderedBuckets.push({
        key: `single_${n.id}`,
        items: [n],
        category,
        family,
        evalResult,
      });
      continue;
    }

    const targetUid = (n.targetUserUid || n.recipientUserId || '').trim();
    const candidateKey = computeNotificationGroupKey({
      workspaceId: n.workspaceId,
      recipientScope: n.recipientScope,
      clientId: n.clientId || '',
      targetUserUid: targetUid,
      category,
      entityType: n.entityType,
      entityId,
      eventType: n.eventType,
    });

    const existingGroup = openGroupsByKey.get(candidateKey);
    if (existingGroup && Math.abs(existingGroup.latestMs - createdMs) <= groupingWindowMs) {
      existingGroup.items.push(n);
      existingGroup.latestMs = Math.min(existingGroup.latestMs, createdMs);
    } else {
      const bucket = {
        key: `${candidateKey}:${n.id}`,
        items: [n],
        category,
        family,
        evalResult,
      };
      orderedBuckets.push(bucket);
      openGroupsByKey.set(candidateKey, {
        items: bucket.items,
        latestMs: createdMs,
        category,
        family,
      });
    }
  }

  return orderedBuckets.map((bucket) => {
    const items = bucket.items;
    const primary = items[0];
    const count = items.length;
    const isGrouped = count > 1;
    const unreadCount = items.reduce(
      (acc, item) => (isNotificationUnreadForUser(item, userUid) ? acc + 1 : acc),
      0
    );

    let highestPriority: NotificationPriority = resolveNotificationPriority(primary);
    for (const item of items) {
      const p = resolveNotificationPriority(item);
      if (PRIORITY_RANK[p] > PRIORITY_RANK[highestPriority]) {
        highestPriority = p;
      }
    }

    const title = isGrouped
      ? formatSmartGroupTitle({
          count,
          primary,
          category: bucket.category,
          family: bucket.family,
        })
      : primary.title;

    const summary = isGrouped
      ? primary.summary || primary.message || `${count} related updates`
      : primary.summary || primary.message || '';

    return {
      id: isGrouped ? `grp_${primary.id}` : primary.id,
      groupKey: bucket.key,
      isGrouped,
      notifications: items,
      primaryNotification: primary,
      count,
      unreadCount,
      priority: highestPriority,
      category: bucket.category,
      entityType: primary.entityType,
      entityId: primary.entityId,
      title,
      summary,
      latestCreatedAt: primary.createdAt,
      hasActiveActionRequired: bucket.evalResult.isActionRequired,
      actionEvaluation: bucket.evalResult,
    };
  });
}

export function formatNotificationRelativeTime(
  createdAtISO: string,
  nowMs: number = Date.now()
): string {
  if (!createdAtISO) return '';
  const parsed = Date.parse(createdAtISO);
  if (Number.isNaN(parsed)) return createdAtISO.slice(0, 10);
  const diffSec = Math.max(0, Math.floor((nowMs - parsed) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays}d ago`;
  return createdAtISO.slice(0, 10);
}

export interface NotificationNavigationResolution {
  allowed: boolean;
  requiresWorkspaceSwitch?: string;
  requiresSurfaceSwitch?: 'studio' | 'client_portal';
  targetSection?: NavSection | PortalSectionId;
  targetEntityId?: string;
  targetEntityType?: NotificationEntityType;
  targetClientId?: string;
  errorReason?:
    | 'unauthenticated'
    | 'unauthorized_workspace'
    | 'unauthorized_recipient'
    | 'unauthorized_role'
    | 'entity_not_found'
    | 'section_disabled';
  message?: string;
}

export function validateAndResolveNotificationNavigation(params: {
  notification: PortalNotification;
  userUid: string | null;
  emailVerified: boolean;
  activeSurface: 'studio' | 'client_portal';
  activeWorkspaceId: string;
  studioMemberships: WorkspaceMember[];
  clientMemberships: ClientMembership[];
  activeClientMembership?: ClientMembership | null;
  portalConfig?: WorkspacePortalConfig | null;
  entityExists?: (entityType: NotificationEntityType, entityId: string) => boolean;
}): NotificationNavigationResolution {
  const {
    notification,
    userUid,
    emailVerified,
    activeSurface,
    activeWorkspaceId,
    studioMemberships,
    clientMemberships,
    activeClientMembership,
    portalConfig,
    entityExists,
  } = params;

  if (!userUid || !emailVerified) {
    return {
      allowed: false,
      errorReason: 'unauthenticated',
      message: 'Please sign in and verify your email to view this notification.',
    };
  }

  const targetWorkspaceId = notification.workspaceId;
  const isRecipientPortal = notification.recipientScope === 'client';

  if (isRecipientPortal) {
    const matchingClientMembership =
      (activeClientMembership &&
      activeClientMembership.workspaceId === targetWorkspaceId &&
      activeClientMembership.clientId === notification.clientId &&
      activeClientMembership.status === 'active'
        ? activeClientMembership
        : null) ||
      clientMemberships.find(
        (m) =>
          m.workspaceId === targetWorkspaceId &&
          m.clientId === notification.clientId &&
          m.status === 'active' &&
          m.userId === userUid
      ) ||
      null;

    if (!matchingClientMembership) {
      return {
        allowed: false,
        errorReason: 'unauthorized_workspace',
        message: 'You do not have active Client Portal access for this workspace.',
      };
    }

    if (
      notification.targetClientRole === 'client_admin' &&
      matchingClientMembership.role !== 'client_admin'
    ) {
      return {
        allowed: false,
        errorReason: 'unauthorized_role',
        message: 'This commercial or billing record requires Client Admin permissions.',
      };
    }

    const targetUid = (notification.targetUserUid || notification.recipientUserId || '').trim();
    if (targetUid && targetUid !== userUid) {
      return {
        allowed: false,
        errorReason: 'unauthorized_recipient',
        message: 'This notification is addressed to another user.',
      };
    }

    let portalSection: PortalSectionId = 'overview';
    if (
      notification.entityType === 'support_request' ||
      notification.entityType === 'change_request' ||
      notification.eventType.startsWith('change_request') ||
      notification.eventType.startsWith('request')
    ) {
      portalSection = 'requests';
    } else if (notification.entityType === 'quote' || notification.eventType.startsWith('quote')) {
      portalSection = 'quotes';
    } else if (notification.entityType === 'project' || notification.eventType.startsWith('project')) {
      portalSection = 'projects';
    } else if (notification.entityType === 'service' || notification.eventType.startsWith('service')) {
      portalSection = 'services';
    } else if (
      notification.entityType === 'charge' ||
      notification.entityType === 'payment' ||
      notification.eventType.startsWith('billing')
    ) {
      portalSection = 'billing';
    } else if (notification.entityType === 'member') {
      portalSection = 'team';
    }

    if (
      (portalSection === 'billing' || portalSection === 'quotes') &&
      matchingClientMembership.role !== 'client_admin'
    ) {
      return {
        allowed: false,
        errorReason: 'unauthorized_role',
        message: 'Commercial quotes and billing records are restricted to Client Admins.',
      };
    }

    if (
      portalConfig &&
      portalSection !== 'overview' &&
      portalSection !== 'team' &&
      portalConfig.sections &&
      portalConfig.sections[portalSection as keyof typeof portalConfig.sections] === false
    ) {
      return {
        allowed: false,
        errorReason: 'section_disabled',
        message: `The ${portalSection} section is currently disabled in this Client Portal.`,
      };
    }

    if (
      entityExists &&
      notification.entityId &&
      notification.entityId !== 'global' &&
      !entityExists(notification.entityType, notification.entityId)
    ) {
      return {
        allowed: false,
        errorReason: 'entity_not_found',
        message: 'The linked record could not be found or is no longer available.',
      };
    }

    return {
      allowed: true,
      requiresWorkspaceSwitch:
        activeWorkspaceId !== targetWorkspaceId ? targetWorkspaceId : undefined,
      requiresSurfaceSwitch: activeSurface !== 'client_portal' ? 'client_portal' : undefined,
      targetSection: portalSection,
      targetEntityId: notification.entityId,
      targetEntityType: notification.entityType,
      targetClientId: notification.clientId,
    };
  }

  // Studio or User-scoped notification
  const studioMembership = studioMemberships.find(
    (m) =>
      m.workspaceId === targetWorkspaceId &&
      m.userId === userUid
  );

  if (!studioMembership) {
    return {
      allowed: false,
      errorReason: 'unauthorized_workspace',
      message: 'You do not have studio membership in the workspace for this notification.',
    };
  }

  const targetUid = (notification.targetUserUid || notification.recipientUserId || '').trim();
  if ((notification.recipientScope === 'user' || targetUid) && targetUid !== userUid) {
    return {
      allowed: false,
      errorReason: 'unauthorized_recipient',
      message: 'This notification is addressed to a different studio member.',
    };
  }

  let studioSection: NavSection = 'overview';
  if (
    notification.entityType === 'support_request' ||
    notification.entityType === 'change_request' ||
    notification.eventType.startsWith('change_request') ||
    notification.eventType.startsWith('request')
  ) {
    studioSection = 'requests';
  } else if (notification.entityType === 'quote' || notification.eventType.startsWith('quote')) {
    studioSection = 'quotes';
  } else if (notification.entityType === 'project' || notification.eventType.startsWith('project')) {
    studioSection = 'projects';
  } else if (notification.entityType === 'task' || notification.eventType.startsWith('task')) {
    studioSection = 'tasks';
  } else if (notification.entityType === 'service' || notification.eventType.startsWith('service')) {
    studioSection = 'services';
  } else if (
    notification.entityType === 'charge' ||
    notification.entityType === 'payment' ||
    notification.eventType.startsWith('billing')
  ) {
    studioSection = 'billing';
  } else if (
    notification.entityType === 'workspace' ||
    notification.entityType === 'member' ||
    notification.eventType.startsWith('workspace') ||
    notification.eventType === 'client_invitation_accepted'
  ) {
    studioSection = 'settings';
  }

  if (
    entityExists &&
    notification.entityId &&
    notification.entityId !== 'global' &&
    notification.entityType !== 'workspace' &&
    notification.entityType !== 'member' &&
    !entityExists(notification.entityType, notification.entityId)
  ) {
    return {
      allowed: false,
      errorReason: 'entity_not_found',
      message: 'The linked record has been deleted or is no longer available.',
    };
  }

  return {
    allowed: true,
    requiresWorkspaceSwitch:
      activeWorkspaceId !== targetWorkspaceId ? targetWorkspaceId : undefined,
    requiresSurfaceSwitch: activeSurface !== 'studio' ? 'studio' : undefined,
    targetSection: studioSection,
    targetEntityId: notification.entityId,
    targetEntityType: notification.entityType,
    targetClientId: notification.clientId,
  };
}

/**
 * Architectural hook for Phase 2.6 Services & Renewals:
 * Generates an idempotent upcoming renewal notification for studio or client recipients
 * without requiring scheduled jobs in Phase 1.
 */
export function buildServiceRenewalUpcomingNotificationHook(params: {
  service: Service;
  clientName: string;
  daysUntilRenewal: number;
  recipientScope?: 'studio' | 'client';
  actorUid?: string;
  nowISO: string;
}): PortalNotification {
  const {
    service,
    clientName,
    daysUntilRenewal,
    recipientScope = 'studio',
    actorUid = 'system',
    nowISO,
  } = params;

  const renewalDateToken = (service.nextRenewalDate || 'upcoming').replace(/[^0-9a-zA-Z_-]/g, '');
  const dedupeKey = `service_renewal_upcoming:${service.id}:${renewalDateToken}:${recipientScope}`;

  return buildPortalNotificationRecord({
    workspaceId: service.workspaceId,
    recipientScope,
    clientId: service.clientId,
    targetClientRole: 'client_admin',
    category: 'services',
    dedupeKey,
    eventType: 'service.renewal_upcoming',
    title: `Service renewal upcoming · ${service.name}`,
    summary: `${service.name} for ${clientName} renews in ${daysUntilRenewal} day${daysUntilRenewal === 1 ? '' : 's'} (${service.nextRenewalDate || 'scheduled'}).`,
    entityType: 'service',
    entityId: service.id,
    actorUid,
    nowISO,
  });
}

// ============================================================================
// SERVICE FORM STATE, CONTEXTUAL PREFILL, DATE RULES & VALIDATION
// ============================================================================

export const NEW_SERVICE_MODAL_SUBTITLE =
  'Create a recurring service for a client and set its coverage and renewal details.';

export const EDIT_SERVICE_MODAL_SUBTITLE =
  'Editing current service prices updates future renewals only and never rewrites historical renewal snapshots.';

export interface ExplicitServicePrefillSource {
  sourceType: 'quote' | 'package_template';
  sourceId: string;
  sourceLabel: string;
  currency: CurrencyCode;
  clientId?: string;
  lineItem: QuoteLineItem;
  recurringStartConditions?: string;
}

export interface ServiceFormPrefillAttribution {
  sourceType: 'quote' | 'package_template' | 'catalog_item';
  sourceId: string;
  sourceLabel: string;
  lineItemId: string;
  lineItemDescription: string;
}

export interface ServiceFormState {
  mode: 'create' | 'edit';
  editingServiceId: string | null;
  clientId: string;
  websiteId: string;
  projectId: string;
  name: string;
  description: string;
  category: ServiceCategory;
  billingType: ServiceBillingType;
  sellingPriceInput: string;
  directCostInput: string;
  currency: CurrencyCode;
  billingInterval: BillingInterval;
  startDate: string;
  performedDate: string;
  coverageStartDate: string;
  coverageEndDate: string;
  nextRenewalDate: string;
  paymentDueDate: string;
  provider: string;
  providerRenewalDate: string;
  providerAutoRenew: boolean;
  status: ServiceStatus;
  sourceCatalogItemId: string;
  sourceQuoteId: string;
  sourceQuoteLineItemId: string;
  linkedChargeId: string;
  notes: string;
  userEditedCoverageStart: boolean;
  userEditedNextRenewal: boolean;
  userEditedPaymentDue: boolean;
  prefillAttribution: ServiceFormPrefillAttribution | null;
}

export interface ServiceCatalogFormState {
  mode: 'create' | 'edit';
  editingCatalogItemId: string | null;
  name: string;
  description: string;
  category: ServiceCategory;
  billingType: ServiceBillingType;
  defaultPriceInput: string;
  directCostInput: string;
  currency: CurrencyCode;
  billingInterval: BillingInterval;
  defaultScope: string;
  status: ServiceCatalogStatus;
}

/**
 * Builds the clean initial state for `ServiceCatalogItemModal`.
 * Never inserts fictional prices or provider defaults into workspaces.
 */
export function buildInitialCatalogItemFormState(params: {
  defaultCurrency: CurrencyCode;
  initialItem?: ServiceCatalogItem;
  defaultBillingType?: ServiceBillingType;
}): ServiceCatalogFormState {
  const { defaultCurrency, initialItem, defaultBillingType = 'recurring' } = params;
  if (initialItem) {
    return {
      mode: 'edit',
      editingCatalogItemId: initialItem.id,
      name: initialItem.name || '',
      description: initialItem.description || '',
      category: initialItem.category || 'hosting',
      billingType: initialItem.billingType === 'one_time' ? 'one_time' : 'recurring',
      defaultPriceInput: (initialItem.defaultPriceMinor / 100).toFixed(2),
      directCostInput:
        initialItem.directCostMinor !== null && initialItem.directCostMinor !== undefined
          ? (initialItem.directCostMinor / 100).toFixed(2)
          : '',
      currency: initialItem.currency || defaultCurrency,
      billingInterval: initialItem.billingInterval || 'annual',
      defaultScope: initialItem.defaultScope || '',
      status: initialItem.status || 'active',
    };
  }

  return {
    mode: 'create',
    editingCatalogItemId: null,
    name: '',
    description: '',
    category: defaultBillingType === 'one_time' ? 'custom' : 'hosting',
    billingType: defaultBillingType,
    defaultPriceInput: '',
    directCostInput: '',
    currency: defaultCurrency,
    billingInterval: 'annual',
    defaultScope: '',
    status: 'active',
  };
}

/**
 * Validates `ServiceCatalogFormState` and builds the normalized `ServiceCatalogItem` payload.
 * Requires a non-empty name and explicit positive default selling price.
 * Preserves blank optional direct cost as `null` (never silently `0`).
 */
export function validateAndBuildCatalogItemPayload(state: ServiceCatalogFormState):
  | {
      valid: true;
      payload: Pick<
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
      >;
    }
  | {
      valid: false;
      error: string;
    } {
  const trimmedName = state.name.trim();
  if (!trimmedName) {
    return {
      valid: false,
      error: 'Catalog item name is required.',
    };
  }

  const rawPrice = state.defaultPriceInput.trim();
  if (!rawPrice) {
    return {
      valid: false,
      error: 'Default selling price is required.',
    };
  }

  const normalizedPrice = rawPrice.replace(/,/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(normalizedPrice)) {
    return {
      valid: false,
      error: 'Default selling price must be a valid positive number (for example, 150.00).',
    };
  }

  const defaultPriceMinor = parseAmountToMinor(normalizedPrice);
  if (defaultPriceMinor <= 0) {
    return {
      valid: false,
      error: 'Default selling price must be greater than zero.',
    };
  }

  let directCostMinor: number | null = null;
  const rawCost = state.directCostInput.trim();
  if (rawCost !== '') {
    const normalizedCost = rawCost.replace(/,/g, '');
    if (!/^\d+(\.\d{1,2})?$/.test(normalizedCost)) {
      return {
        valid: false,
        error: 'Optional direct cost must be a valid non-negative amount or left blank if unknown.',
      };
    }
    directCostMinor = Math.max(0, parseAmountToMinor(normalizedCost));
  }

  const billingType: ServiceBillingType =
    state.billingType === 'one_time' ? 'one_time' : 'recurring';

  return {
    valid: true,
    payload: {
      name: trimmedName.slice(0, 160),
      description: state.description.trim().slice(0, 2000),
      category: state.category,
      billingType,
      defaultPriceMinor,
      currency: state.currency,
      ...(billingType === 'recurring'
        ? { billingInterval: state.billingInterval || 'annual' }
        : {}),
      directCostMinor,
      defaultScope: state.defaultScope.trim().slice(0, 2000),
      status: state.status === 'archived' ? 'archived' : 'active',
    },
  };
}

/**
 * Explicitly copies a `ServiceCatalogItem` into a `ServiceFormState` snapshot.
 * Subsequent edits to the catalog item will never mutate the created client service.
 */
export function applyCatalogItemToServiceFormState(
  state: ServiceFormState,
  item: ServiceCatalogItem
): ServiceFormState {
  const nextBillingType: ServiceBillingType =
    item.billingType === 'one_time' ? 'one_time' : 'recurring';
  const nextInterval: BillingInterval = item.billingInterval || state.billingInterval || 'annual';

  let nextCoverageEnd = state.coverageEndDate;
  let nextRenewal = state.nextRenewalDate;
  let nextPaymentDue = state.paymentDueDate;

  const baseCoverageStart = state.coverageStartDate || state.startDate;
  if (
    nextBillingType === 'recurring' &&
    baseCoverageStart &&
    /^\d{4}-\d{2}-\d{2}$/.test(baseCoverageStart)
  ) {
    try {
      const calculatedEnd = addCalendarInterval(baseCoverageStart, nextInterval);
      if (!state.userEditedNextRenewal) {
        nextCoverageEnd = calculatedEnd;
        nextRenewal = calculatedEnd;
      }
      if (!state.userEditedPaymentDue) {
        nextPaymentDue = calculatedEnd;
      }
    } catch {
      // Ignore partial date input
    }
  }

  const nextStatus: ServiceStatus =
    nextBillingType === 'one_time'
      ? state.status === 'in_progress' || state.status === 'completed' || state.status === 'cancelled'
        ? state.status
        : 'proposed'
      : state.status === 'in_progress' || state.status === 'completed'
      ? 'proposed'
      : state.status;

  const combinedDescription = [item.description.trim(), item.defaultScope.trim()]
    .filter(Boolean)
    .join(' — ')
    .slice(0, 2000);

  return {
    ...state,
    name: item.name.trim(),
    description: combinedDescription || item.name.trim(),
    category: item.category,
    billingType: nextBillingType,
    sellingPriceInput: (item.defaultPriceMinor / 100).toFixed(2),
    directCostInput:
      item.directCostMinor !== null && item.directCostMinor !== undefined
        ? (item.directCostMinor / 100).toFixed(2)
        : '',
    currency: item.currency || state.currency,
    billingInterval: nextInterval,
    coverageEndDate: nextCoverageEnd,
    nextRenewalDate: nextRenewal,
    paymentDueDate: nextPaymentDue,
    status: nextStatus,
    sourceCatalogItemId: item.id,
    prefillAttribution: {
      sourceType: 'catalog_item',
      sourceId: item.id,
      sourceLabel: `Catalog: ${item.name}`,
      lineItemId: item.id,
      lineItemDescription: item.name,
    },
  };
}

/**
 * Creates a quote or package template line item snapshot from an active `ServiceCatalogItem`.
 * Subsequent catalog edits will never alter existing quotes or sent revisions.
 */
export function createQuoteLineItemFromCatalogItem(
  item: ServiceCatalogItem,
  lineItemIdOrOptions?: string | { index?: number }
): QuoteLineItem {
  const cleanDescription = item.defaultScope.trim()
    ? `${item.name.trim()} — ${item.defaultScope.trim()}`
    : item.description.trim()
    ? `${item.name.trim()} — ${item.description.trim()}`
    : item.name.trim();

  const resolvedId =
    typeof lineItemIdOrOptions === 'string'
      ? lineItemIdOrOptions
      : `li_cat_${item.id}_${Date.now()}_${lineItemIdOrOptions?.index ?? 1}`;

  const itemType = item.billingType === 'one_time' ? 'one_time' : 'recurring';
  const lineItem: QuoteLineItem = {
    id: resolvedId.slice(0, 120),
    itemType,
    description: cleanDescription.slice(0, 300),
    quantity: 1,
    unitPriceMinor: item.defaultPriceMinor,
    lineTotalMinor: item.defaultPriceMinor,
    serviceCategory: item.category,
    sourceCatalogItemId: item.id,
    createClientService: true,
  };

  if (itemType === 'recurring') {
    lineItem.billingInterval = item.billingInterval || 'annual';
  }
  return lineItem;
}

/**
 * Applies an explicit quote or package template line item (recurring or one-time) to a service creation form.
 * Preserves client/asset context and never invents upstream provider details or direct costs.
 */
export function applyExplicitServicePrefill(
  state: ServiceFormState,
  source: ExplicitServicePrefillSource,
  authorizedClients: Pick<Client, 'id' | 'workspaceId'>[] = []
): ServiceFormState {
  const nextBillingType: ServiceBillingType =
    source.lineItem.itemType === 'one_time' ? 'one_time' : 'recurring';
  const nextInterval: BillingInterval = source.lineItem.billingInterval || 'annual';
  const baseCoverageStart = state.coverageStartDate || state.startDate;
  let nextCoverageEnd = state.coverageEndDate;
  let nextRenewal = state.nextRenewalDate;
  let nextPaymentDue = state.paymentDueDate;

  if (
    nextBillingType === 'recurring' &&
    baseCoverageStart &&
    /^\d{4}-\d{2}-\d{2}$/.test(baseCoverageStart)
  ) {
    const calculatedEnd = addCalendarInterval(baseCoverageStart, nextInterval);
    if (!state.userEditedNextRenewal) {
      nextCoverageEnd = calculatedEnd;
      nextRenewal = calculatedEnd;
    }
    if (!state.userEditedPaymentDue) {
      nextPaymentDue = calculatedEnd;
    }
  }

  const canUseSourceClient =
    Boolean(source.clientId) &&
    (authorizedClients.length === 0 ||
      authorizedClients.some((c) => c.id === source.clientId));

  const nextClientId = state.clientId || (canUseSourceClient ? source.clientId! : '');
  const unitOrLineMinor =
    source.lineItem.lineTotalMinor > 0
      ? source.lineItem.lineTotalMinor
      : source.lineItem.unitPriceMinor;

  const conditionNotes = (
    source.lineItem.startConditionNote ||
    source.recurringStartConditions ||
    ''
  ).trim();

  return {
    ...state,
    clientId: nextClientId,
    name: source.lineItem.description.trim(),
    description: source.lineItem.description.trim(),
    category: source.lineItem.serviceCategory || (nextBillingType === 'one_time' ? 'custom' : 'hosting'),
    billingType: nextBillingType,
    sellingPriceInput: unitOrLineMinor > 0 ? (unitOrLineMinor / 100).toFixed(2) : '',
    directCostInput: '',
    currency: source.currency || state.currency,
    billingInterval: nextInterval,
    coverageEndDate: nextCoverageEnd,
    nextRenewalDate: nextRenewal,
    paymentDueDate: nextPaymentDue,
    provider: '',
    providerRenewalDate: '',
    providerAutoRenew: false,
    sourceCatalogItemId: source.lineItem.sourceCatalogItemId || '',
    sourceQuoteId: source.sourceType === 'quote' ? source.sourceId : '',
    sourceQuoteLineItemId: source.lineItem.id,
    notes: conditionNotes,
    prefillAttribution: {
      sourceType: source.sourceType,
      sourceId: source.sourceId,
      sourceLabel: source.sourceLabel,
      lineItemId: source.lineItem.id,
      lineItemDescription: source.lineItem.description.trim(),
    },
  };
}

/**
 * Builds the initial state for `ServiceModal`:
 * - In creation mode (`!initialService`), starts with clean, empty commercial/provider fields:
 *   sellingPriceInput = '', directCostInput = '', provider = '', providerRenewalDate = '',
 *   providerAutoRenew = false, status = 'proposed', name = '', notes = '',
 *   currency = workspace.defaultCurrency, billingInterval = 'annual'.
 * - Requires explicit client selection when opened without a valid client/asset context.
 * - Prefills authorized client & asset/project context when opened from a client, asset, or project detail view.
 * - In edit mode (`initialService` provided), loads the persisted service values without injecting
 *   fictional defaults when optional fields (`directCostMinor`, `provider`, `providerRenewalDate`) are empty.
 */
export function buildInitialServiceFormState(params: {
  workspaceId?: string;
  defaultCurrency: CurrencyCode;
  workspaceTimezone?: string;
  todayISO?: string;
  clients: Pick<Client, 'id' | 'workspaceId' | 'name'>[];
  websites: Pick<Website, 'id' | 'workspaceId' | 'clientId' | 'name' | 'url'>[];
  projects?: Pick<Project, 'id' | 'workspaceId' | 'clientId' | 'name'>[];
  initialService?: Service;
  defaultClientId?: string;
  defaultWebsiteId?: string;
  defaultProjectId?: string;
  defaultBillingType?: ServiceBillingType;
  explicitPrefill?: ExplicitServicePrefillSource;
  catalogItemPrefill?: ServiceCatalogItem;
}): ServiceFormState {
  const {
    workspaceId,
    defaultCurrency,
    workspaceTimezone = 'Europe/Athens',
    todayISO = getWorkspaceTodayISO(workspaceTimezone),
    clients,
    websites,
    projects = [],
    initialService,
    defaultClientId,
    defaultWebsiteId,
    defaultProjectId,
    defaultBillingType = 'recurring',
    explicitPrefill,
    catalogItemPrefill,
  } = params;

  const authorizedClients = workspaceId
    ? clients.filter((c) => c.workspaceId === workspaceId)
    : clients;
  const authorizedWebsites = workspaceId
    ? websites.filter((w) => w.workspaceId === workspaceId)
    : websites;
  const authorizedProjects = workspaceId
    ? projects.filter((p) => p.workspaceId === workspaceId)
    : projects;

  if (initialService) {
    const billingType = resolveServiceBillingType(initialService);
    const interval: BillingInterval = initialService.billingInterval || 'annual';
    const start = initialService.startDate || todayISO;
    const covStart = initialService.coverageStartDate || start;
    const calculatedEnd =
      billingType === 'recurring' && covStart && /^\d{4}-\d{2}-\d{2}$/.test(covStart)
        ? addCalendarInterval(covStart, interval)
        : '';
    const covEnd =
      billingType === 'recurring'
        ? initialService.coverageEndDate || initialService.nextRenewalDate || calculatedEnd
        : '';
    const nextRen = billingType === 'recurring' ? initialService.nextRenewalDate || covEnd : '';
    const payDue = billingType === 'recurring' ? initialService.paymentDueDate || nextRen : '';

    const validLinkedWebsite = authorizedWebsites.find(
      (w) => w.id === initialService.websiteId && w.clientId === initialService.clientId
    );
    const validLinkedProject = authorizedProjects.find(
      (p) => p.id === initialService.projectId && p.clientId === initialService.clientId
    );

    const hasKnownDirectCost =
      initialService.directCostMinor !== null &&
      initialService.directCostMinor !== undefined &&
      !(
        initialService.directCostMinor === 0 &&
        !initialService.provider &&
        initialService.id.startsWith('srv_qconv_')
      );

    return {
      mode: 'edit',
      editingServiceId: initialService.id,
      clientId: initialService.clientId,
      websiteId: validLinkedWebsite ? validLinkedWebsite.id : '',
      projectId: validLinkedProject ? validLinkedProject.id : initialService.projectId || '',
      name: initialService.name || '',
      description: initialService.description || '',
      category: initialService.category || 'hosting',
      billingType,
      sellingPriceInput: (initialService.sellingPriceMinor / 100).toFixed(2),
      directCostInput: hasKnownDirectCost
        ? (initialService.directCostMinor! / 100).toFixed(2)
        : '',
      currency: initialService.currency || defaultCurrency,
      billingInterval: interval,
      startDate: start,
      performedDate: initialService.performedDate || (billingType === 'one_time' ? initialService.startDate || '' : ''),
      coverageStartDate: covStart,
      coverageEndDate: covEnd,
      nextRenewalDate: nextRen,
      paymentDueDate: payDue,
      provider: initialService.provider ?? '',
      providerRenewalDate: initialService.providerRenewalDate ?? '',
      providerAutoRenew: Boolean(initialService.providerAutoRenew),
      status: initialService.status || 'proposed',
      sourceCatalogItemId: initialService.sourceCatalogItemId || '',
      sourceQuoteId: initialService.sourceQuoteId || '',
      sourceQuoteLineItemId: initialService.sourceQuoteLineItemId || '',
      linkedChargeId: initialService.linkedChargeId || '',
      notes: initialService.notes ?? '',
      userEditedCoverageStart: Boolean(initialService.coverageStartDate),
      userEditedNextRenewal: Boolean(initialService.nextRenewalDate),
      userEditedPaymentDue: Boolean(initialService.paymentDueDate),
      prefillAttribution: null,
    };
  }

  // Creation mode: resolve contextual client, asset & project strictly from authorized records
  let resolvedClientId = '';
  let resolvedWebsiteId = '';
  let resolvedProjectId = '';

  if (defaultWebsiteId) {
    const matchedWebsite = authorizedWebsites.find((w) => w.id === defaultWebsiteId);
    if (
      matchedWebsite &&
      (!defaultClientId || matchedWebsite.clientId === defaultClientId) &&
      authorizedClients.some((c) => c.id === matchedWebsite.clientId)
    ) {
      resolvedClientId = matchedWebsite.clientId;
      resolvedWebsiteId = matchedWebsite.id;
    }
  }

  if (defaultProjectId) {
    const matchedProject = authorizedProjects.find((p) => p.id === defaultProjectId);
    if (
      matchedProject &&
      (!resolvedClientId || matchedProject.clientId === resolvedClientId) &&
      (!defaultClientId || matchedProject.clientId === defaultClientId) &&
      authorizedClients.some((c) => c.id === matchedProject.clientId)
    ) {
      resolvedClientId = matchedProject.clientId;
      resolvedProjectId = matchedProject.id;
    }
  }

  if (!resolvedClientId && defaultClientId) {
    const matchedClient = authorizedClients.find((c) => c.id === defaultClientId);
    if (matchedClient) {
      resolvedClientId = matchedClient.id;
    }
  }

  const defaultInterval: BillingInterval = 'annual';
  const defaultNextRenewal = addCalendarInterval(todayISO, defaultInterval);

  let cleanState: ServiceFormState = {
    mode: 'create',
    editingServiceId: null,
    clientId: resolvedClientId,
    websiteId: resolvedWebsiteId,
    projectId: resolvedProjectId,
    name: '',
    description: '',
    category: defaultBillingType === 'one_time' ? 'custom' : 'hosting',
    billingType: defaultBillingType,
    sellingPriceInput: '',
    directCostInput: '',
    currency: defaultCurrency,
    billingInterval: defaultInterval,
    startDate: todayISO,
    performedDate: '',
    coverageStartDate: todayISO,
    coverageEndDate: defaultNextRenewal,
    nextRenewalDate: defaultNextRenewal,
    paymentDueDate: defaultNextRenewal,
    provider: '',
    providerRenewalDate: '',
    providerAutoRenew: false,
    status: 'proposed',
    sourceCatalogItemId: '',
    sourceQuoteId: '',
    sourceQuoteLineItemId: '',
    linkedChargeId: '',
    notes: '',
    userEditedCoverageStart: false,
    userEditedNextRenewal: false,
    userEditedPaymentDue: false,
    prefillAttribution: null,
  };

  if (catalogItemPrefill) {
    cleanState = applyCatalogItemToServiceFormState(cleanState, catalogItemPrefill);
  }

  if (explicitPrefill) {
    return applyExplicitServicePrefill(cleanState, explicitPrefill, authorizedClients);
  }

  return cleanState;
}

/**
 * Updates `clientId` on the service form and clears `websiteId` / `projectId` if they do not belong
 * to the newly selected client.
 */
export function handleServiceFormClientChange(
  state: ServiceFormState,
  nextClientId: string,
  authorizedWebsites: Pick<Website, 'id' | 'clientId'>[],
  authorizedProjects: Pick<Project, 'id' | 'clientId'>[] = []
): ServiceFormState {
  const keepWebsite =
    Boolean(nextClientId) &&
    Boolean(state.websiteId) &&
    authorizedWebsites.some((w) => w.id === state.websiteId && w.clientId === nextClientId);

  const keepProject =
    Boolean(nextClientId) &&
    Boolean(state.projectId) &&
    authorizedProjects.some((p) => p.id === state.projectId && p.clientId === nextClientId);

  return {
    ...state,
    clientId: nextClientId,
    websiteId: keepWebsite ? state.websiteId : '',
    projectId: keepProject ? state.projectId : '',
  };
}

/**
 * Recalculates service coverage and renewal dates according to calendar interval rules without:
 * - touching `providerRenewalDate` (kept strictly independent),
 * - overwriting `nextRenewalDate` if the user has explicitly edited it,
 * - overwriting `paymentDueDate` if the user has explicitly edited it.
 */
export function recalculateServiceFormDates(
  state: ServiceFormState,
  change:
    | { field: 'startDate'; value: string }
    | { field: 'coverageStartDate'; value: string }
    | { field: 'billingInterval'; value: BillingInterval }
    | { field: 'nextRenewalDate'; value: string }
    | { field: 'paymentDueDate'; value: string }
    | { field: 'providerRenewalDate'; value: string }
): ServiceFormState {
  if (change.field === 'providerRenewalDate') {
    return {
      ...state,
      providerRenewalDate: change.value,
    };
  }

  if (change.field === 'paymentDueDate') {
    return {
      ...state,
      paymentDueDate: change.value,
      userEditedPaymentDue: true,
    };
  }

  if (change.field === 'nextRenewalDate') {
    return {
      ...state,
      nextRenewalDate: change.value,
      coverageEndDate: change.value,
      userEditedNextRenewal: true,
    };
  }

  let nextStartDate = state.startDate;
  let nextCoverageStart = state.coverageStartDate;
  let nextInterval = state.billingInterval;
  let nextUserEditedCoverageStart = state.userEditedCoverageStart;

  if (change.field === 'startDate') {
    nextStartDate = change.value;
    if (!state.userEditedCoverageStart) {
      nextCoverageStart = change.value;
    }
  } else if (change.field === 'coverageStartDate') {
    nextCoverageStart = change.value;
    nextUserEditedCoverageStart = true;
  } else if (change.field === 'billingInterval') {
    nextInterval = change.value;
  }

  let nextCoverageEnd = state.coverageEndDate;
  let nextRenewal = state.nextRenewalDate;
  let nextPaymentDue = state.paymentDueDate;

  const baseDate = nextCoverageStart || nextStartDate;
  if (baseDate && /^\d{4}-\d{2}-\d{2}$/.test(baseDate)) {
    try {
      const calculatedEnd = addCalendarInterval(baseDate, nextInterval);
      if (!state.userEditedNextRenewal) {
        nextCoverageEnd = calculatedEnd;
        nextRenewal = calculatedEnd;
      }
      if (!state.userEditedPaymentDue) {
        nextPaymentDue = calculatedEnd;
      }
    } catch {
      // Ignore partial date input while typing
    }
  }

  return {
    ...state,
    startDate: nextStartDate,
    coverageStartDate: nextCoverageStart,
    billingInterval: nextInterval,
    coverageEndDate: nextCoverageEnd,
    nextRenewalDate: nextRenewal,
    paymentDueDate: nextPaymentDue,
    userEditedCoverageStart: nextUserEditedCoverageStart,
  };
}

/**
 * Checks whether an existing service already has billing history (charges or renewals).
 */
export function hasServiceBillingHistory(
  service: Pick<Service, 'id' | 'linkedChargeId'>,
  charges: Array<Pick<Charge, 'id' | 'sourceId' | 'serviceId' | 'coveredServiceIds' | 'isVoid'>> = [],
  renewals: Array<Pick<RenewalRecord, 'id' | 'serviceId'>> = []
): boolean {
  if (renewals.some((r) => r.serviceId === service.id)) {
    return true;
  }
  if (service.linkedChargeId && charges.some((c) => !c.isVoid && c.id === service.linkedChargeId)) {
    return true;
  }
  return charges.some(
    (c) =>
      !c.isVoid &&
      (c.sourceId === service.id ||
        c.serviceId === service.id ||
        Boolean(c.coveredServiceIds && c.coveredServiceIds.includes(service.id)))
  );
}

/**
 * Validates `ServiceFormState` and builds the normalized `Service` data payload.
 * - Requires an authorized client and non-empty service name.
 * - Requires an explicit valid positive selling price (`sellingPriceMinor > 0`).
 * - Preserves empty optional `directCostInput` as `directCostMinor: null` (never silently `0`).
 * - Restricts `websiteId` and `projectId` to records belonging to the selected client and workspace.
 * - Blocks converting an existing service between `'one_time'` and `'recurring'` once billing history exists.
 */
export function validateAndBuildServicePayload(params: {
  state: ServiceFormState;
  authorizedClients: Pick<Client, 'id' | 'workspaceId'>[];
  authorizedWebsites: Pick<Website, 'id' | 'workspaceId' | 'clientId'>[];
  authorizedProjects?: Pick<Project, 'id' | 'workspaceId' | 'clientId'>[];
  existingService?: Service | null;
  existingCharges?: Array<Pick<Charge, 'id' | 'sourceId' | 'serviceId' | 'coveredServiceIds' | 'isVoid'>>;
  existingRenewals?: Array<Pick<RenewalRecord, 'id' | 'serviceId'>>;
}):
  | {
      valid: true;
      payload: Pick<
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
      >;
    }
  | {
      valid: false;
      error: string;
    } {
  const {
    state,
    authorizedClients,
    authorizedWebsites,
    authorizedProjects = [],
    existingService,
    existingCharges = [],
    existingRenewals = [],
  } = params;

  if (authorizedClients.length === 0) {
    return {
      valid: false,
      error: 'Create a client record first before creating a client service.',
    };
  }

  if (!state.clientId || !authorizedClients.some((c) => c.id === state.clientId)) {
    return {
      valid: false,
      error: 'Please select a client.',
    };
  }

  if (state.websiteId) {
    const assetMatchesClient = authorizedWebsites.some(
      (w) => w.id === state.websiteId && w.clientId === state.clientId
    );
    if (!assetMatchesClient) {
      return {
        valid: false,
        error: 'The selected digital asset does not belong to the chosen client.',
      };
    }
  }

  if (state.projectId && authorizedProjects.length > 0) {
    const projectMatchesClient = authorizedProjects.some(
      (p) => p.id === state.projectId && p.clientId === state.clientId
    );
    if (!projectMatchesClient) {
      return {
        valid: false,
        error: 'The selected project does not belong to the chosen client.',
      };
    }
  }

  const billingType: ServiceBillingType =
    state.billingType === 'one_time' ? 'one_time' : 'recurring';

  if (existingService) {
    const previousBillingType = resolveServiceBillingType(existingService);
    if (
      previousBillingType !== billingType &&
      hasServiceBillingHistory(existingService, existingCharges, existingRenewals)
    ) {
      return {
        valid: false,
        error:
          'Cannot convert a service between One-time and Recurring once billing history or renewals exist. Create a new service instead.',
      };
    }
  }

  const trimmedName = state.name.trim();
  if (!trimmedName) {
    return {
      valid: false,
      error: 'Service name is required.',
    };
  }

  const rawSelling = state.sellingPriceInput.trim();
  if (!rawSelling) {
    return {
      valid: false,
      error: 'Selling price is required. Please enter a valid amount.',
    };
  }

  const normalizedSelling = rawSelling.replace(/,/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(normalizedSelling)) {
    return {
      valid: false,
      error: 'Selling price must be a valid positive number (for example, 250.00).',
    };
  }

  const sellingPriceMinor = parseAmountToMinor(normalizedSelling);
  if (sellingPriceMinor <= 0) {
    return {
      valid: false,
      error: 'Selling price must be greater than zero.',
    };
  }

  let directCostMinor: number | null = null;
  const rawCost = state.directCostInput.trim();
  if (rawCost !== '') {
    const normalizedCost = rawCost.replace(/,/g, '');
    if (!/^\d+(\.\d{1,2})?$/.test(normalizedCost)) {
      return {
        valid: false,
        error: 'Direct cost must be a valid non-negative amount or left blank if unknown.',
      };
    }
    directCostMinor = Math.max(0, parseAmountToMinor(normalizedCost));
  }

  if (billingType === 'one_time') {
    const validOneTimeStatuses: ServiceStatus[] = ['proposed', 'in_progress', 'completed', 'cancelled'];
    const normalizedStatus: ServiceStatus = validOneTimeStatuses.includes(state.status)
      ? state.status
      : 'proposed';
    const performedDate = (state.performedDate || '').trim().slice(0, 20);
    const startDate = (performedDate || state.startDate || '').trim().slice(0, 20);

    return {
      valid: true,
      payload: {
        clientId: state.clientId,
        websiteId: state.websiteId || '',
        projectId: state.projectId || '',
        name: trimmedName.slice(0, 160),
        description: (state.description || '').trim().slice(0, 2000),
        category: state.category,
        billingType: 'one_time',
        sellingPriceMinor,
        directCostMinor,
        currency: state.currency,
        billingInterval: 'annual',
        startDate,
        performedDate,
        coverageStartDate: '',
        coverageEndDate: '',
        nextRenewalDate: '',
        paymentDueDate: '',
        provider: '',
        providerRenewalDate: '',
        providerAutoRenew: false,
        status: normalizedStatus,
        sourceCatalogItemId: (state.sourceCatalogItemId || '').trim().slice(0, 128),
        sourceQuoteId: (state.sourceQuoteId || '').trim().slice(0, 128),
        sourceQuoteLineItemId: (state.sourceQuoteLineItemId || '').trim().slice(0, 128),
        linkedChargeId: (state.linkedChargeId || '').trim().slice(0, 128),
        notes: state.notes.trim().slice(0, 2000),
      },
    };
  }

  const validRecurringStatuses: ServiceStatus[] = [
    'proposed',
    'pending_activation',
    'active',
    'paused',
    'cancelled',
  ];
  const normalizedRecurringStatus: ServiceStatus = validRecurringStatuses.includes(state.status)
    ? state.status
    : 'proposed';

  return {
    valid: true,
    payload: {
      clientId: state.clientId,
      websiteId: state.websiteId || '',
      projectId: state.projectId || '',
      name: trimmedName.slice(0, 160),
      description: (state.description || '').trim().slice(0, 2000),
      category: state.category,
      billingType: 'recurring',
      sellingPriceMinor,
      directCostMinor,
      currency: state.currency,
      billingInterval: state.billingInterval,
      startDate: state.startDate.trim(),
      performedDate: '',
      coverageStartDate: state.coverageStartDate.trim(),
      coverageEndDate: (state.coverageEndDate || state.nextRenewalDate).trim(),
      nextRenewalDate: state.nextRenewalDate.trim(),
      paymentDueDate: state.paymentDueDate.trim(),
      provider: state.provider.trim(),
      providerRenewalDate: state.providerRenewalDate.trim(),
      providerAutoRenew: Boolean(state.providerAutoRenew),
      status: normalizedRecurringStatus,
      sourceCatalogItemId: (state.sourceCatalogItemId || '').trim().slice(0, 128),
      sourceQuoteId: (state.sourceQuoteId || '').trim().slice(0, 128),
      sourceQuoteLineItemId: (state.sourceQuoteLineItemId || '').trim().slice(0, 128),
      linkedChargeId: (state.linkedChargeId || '').trim().slice(0, 128),
      notes: state.notes.trim().slice(0, 2000),
    },
  };
}

// ============================================================================
// Service Billing Integration & Derived Billing Summary
// ============================================================================

export interface ServiceBillingSummary {
  billingType: ServiceBillingType;
  status: DerivedServiceBillingStatus;
  primaryCharge: Charge | null;
  relatedCharges: Charge[];
  isSharedCharge: boolean;
  currentPeriodKey: string;
  currentPeriodBilled: boolean;
  currentPeriodCharge: Charge | null;
  historicalUnpaidCharges: Charge[];
  totalBilledMinor: number;
  totalPaidMinor: number;
  totalRemainingMinor: number;
  canCreateCharge: boolean;
  createChargeActionLabel: string;
}

/**
 * Computes a derived billing summary for a client service (one-time or recurring)
 * from existing Billing records (`charges` and `renewals`) while keeping operational
 * `service.status` strictly separate from financial state.
 */
export function deriveServiceBillingSummary(params: {
  service: Service;
  charges: Charge[];
  renewals?: RenewalRecord[];
  referenceDateISO: string;
}): ServiceBillingSummary {
  const { service, charges, renewals = [], referenceDateISO } = params;
  const billingType = resolveServiceBillingType(service);

  const matchingCharges = charges
    .filter(
      (c) =>
        c.workspaceId === service.workspaceId &&
        c.clientId === service.clientId &&
        (c.serviceId === service.id ||
          c.sourceId === service.id ||
          (service.linkedChargeId && c.id === service.linkedChargeId) ||
          Boolean(c.coveredServiceIds && c.coveredServiceIds.includes(service.id)))
    )
    .sort((a, b) => {
      if (a.isVoid !== b.isVoid) return a.isVoid ? 1 : -1;
      const issueCmp = (b.issueDate || '').localeCompare(a.issueDate || '');
      if (issueCmp !== 0) return issueCmp;
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    });

  const nonVoidCharges = matchingCharges.filter((c) => !c.isVoid);
  const totalBilledMinor = nonVoidCharges.reduce((sum, c) => sum + c.amountMinor, 0);
  const totalPaidMinor = nonVoidCharges.reduce((sum, c) => sum + c.paidMinor, 0);
  const totalRemainingMinor = nonVoidCharges.reduce((sum, c) => sum + c.remainingMinor, 0);

  if (billingType === 'one_time') {
    const primaryCharge = nonVoidCharges[0] || matchingCharges[0] || null;
    const isSharedCharge = Boolean(
      primaryCharge &&
        ((primaryCharge.coveredServiceIds && primaryCharge.coveredServiceIds.length > 1) ||
          primaryCharge.sourceType === 'project' ||
          (primaryCharge.sourceType === 'additional_work' && primaryCharge.id.startsWith('chg_qconv_')))
    );

    let status: DerivedServiceBillingStatus = 'not_billed';
    if (primaryCharge) {
      status = deriveChargeStatus(primaryCharge, referenceDateISO);
    }

    const canCreateCharge =
      service.status !== 'cancelled' && nonVoidCharges.length === 0;

    return {
      billingType: 'one_time',
      status,
      primaryCharge,
      relatedCharges: matchingCharges,
      isSharedCharge,
      currentPeriodKey: '',
      currentPeriodBilled: nonVoidCharges.length > 0,
      currentPeriodCharge: nonVoidCharges[0] || null,
      historicalUnpaidCharges: [],
      totalBilledMinor,
      totalPaidMinor,
      totalRemainingMinor,
      canCreateCharge,
      createChargeActionLabel: 'Create charge',
    };
  }

  // Recurring service
  const covStart = service.coverageStartDate || service.startDate || '';
  const covEnd =
    service.coverageEndDate ||
    service.nextRenewalDate ||
    (covStart && /^\d{4}-\d{2}-\d{2}$/.test(covStart)
      ? addCalendarInterval(covStart, service.billingInterval)
      : '');
  const currentPeriodKey =
    covStart && covEnd ? computeRenewalPeriodKey(service.id, covStart, covEnd) : '';

  const currentPeriodRenewal = currentPeriodKey
    ? renewals.find((r) => r.serviceId === service.id && r.periodKey === currentPeriodKey)
    : undefined;

  const currentPeriodCharge =
    nonVoidCharges.find(
      (c) =>
        (currentPeriodKey &&
          (c.periodKey === currentPeriodKey || c.id === `chg_${currentPeriodKey}`.slice(0, 120))) ||
        (currentPeriodRenewal && c.id === currentPeriodRenewal.chargeId)
    ) || null;

  const currentPeriodBilled = Boolean(currentPeriodCharge);
  const historicalUnpaidCharges = nonVoidCharges.filter(
    (c) => c.remainingMinor > 0 && (!currentPeriodCharge || c.id !== currentPeriodCharge.id)
  );

  const primaryCharge =
    currentPeriodCharge ||
    historicalUnpaidCharges[0] ||
    nonVoidCharges[0] ||
    matchingCharges[0] ||
    null;

  let status: DerivedServiceBillingStatus = 'not_billed';
  if (currentPeriodCharge) {
    status = deriveChargeStatus(currentPeriodCharge, referenceDateISO);
  } else if (historicalUnpaidCharges.length > 0) {
    status = deriveChargeStatus(historicalUnpaidCharges[0], referenceDateISO);
  } else if (nonVoidCharges.length > 0) {
    status = deriveChargeStatus(nonVoidCharges[0], referenceDateISO);
  } else if (matchingCharges.length > 0 && matchingCharges.every((c) => c.isVoid)) {
    status = 'void';
  }

  const canCreateCharge =
    service.status !== 'cancelled' &&
    service.status !== 'paused' &&
    !currentPeriodBilled;

  const createChargeActionLabel =
    service.status === 'proposed' || service.status === 'pending_activation'
      ? 'Activate & bill first period'
      : 'Bill current period';

  return {
    billingType: 'recurring',
    status,
    primaryCharge,
    relatedCharges: matchingCharges,
    isSharedCharge: false,
    currentPeriodKey,
    currentPeriodBilled,
    currentPeriodCharge,
    historicalUnpaidCharges,
    totalBilledMinor,
    totalPaidMinor,
    totalRemainingMinor,
    canCreateCharge,
    createChargeActionLabel,
  };
}

/**
 * Prepares an explicit, idempotent charge for a one-time client service.
 * - Uses deterministic ID `chg_srv_${service.id}` so retries or repeated clicks never create duplicate charges.
 * - Rejects creating a second active charge if the one-time service already has a non-void linked charge.
 * - Validates workspace and client isolation.
 */
export function prepareOneTimeServiceCharge(params: {
  service: Service;
  existingCharges: Charge[];
  actorUid: string;
  nowISO: string;
  issueDateISO: string;
  dueDateISO: string;
  description?: string;
  externalInvoiceRef?: string;
  amountMinor?: number;
}): {
  alreadyExists: boolean;
  existingCharge: Charge | null;
  chargeRecord: Charge;
  updatedServiceFields: Pick<Service, 'linkedChargeId' | 'updatedAt'>;
} {
  const {
    service,
    existingCharges,
    actorUid,
    nowISO,
    issueDateISO,
    dueDateISO,
    description,
    externalInvoiceRef,
    amountMinor,
  } = params;

  if (resolveServiceBillingType(service) !== 'one_time') {
    throw new Error('Use recurring period or renewal billing for recurring services.');
  }
  if (service.status === 'cancelled') {
    throw new Error('Cannot create a charge for a cancelled service.');
  }

  const resolvedAmountMinor =
    amountMinor !== undefined ? Math.trunc(amountMinor) : service.sellingPriceMinor;
  if (!Number.isInteger(resolvedAmountMinor) || resolvedAmountMinor <= 0) {
    throw new Error('Charge amount must be a positive integer minor unit.');
  }

  const deterministicChargeId = `chg_srv_${service.id}`
    .replace(/[^a-zA-Z0-9_\-]/g, '')
    .slice(0, 120);

  const existingActive = existingCharges.find(
    (c) =>
      !c.isVoid &&
      c.workspaceId === service.workspaceId &&
      c.clientId === service.clientId &&
      (c.id === deterministicChargeId ||
        (service.linkedChargeId && c.id === service.linkedChargeId) ||
        (c.sourceType === 'service_one_time' && c.sourceId === service.id) ||
        c.serviceId === service.id ||
        Boolean(c.coveredServiceIds && c.coveredServiceIds.includes(service.id)))
  );

  const cleanDescription = (
    description?.trim() ||
    (service.description
      ? `${service.name} — ${service.description}`
      : `${service.name} (One-time service)`)
  )
    .trim()
    .slice(0, 240);

  const chargeRecord: Charge = existingActive || {
    id: deterministicChargeId,
    workspaceId: service.workspaceId,
    clientId: service.clientId,
    sourceType: 'service_one_time',
    sourceId: service.id,
    serviceId: service.id,
    ...(service.projectId ? { projectId: service.projectId } : {}),
    ...(service.sourceQuoteId ? { quoteId: service.sourceQuoteId } : {}),
    coveredServiceIds: [service.id],
    description: cleanDescription,
    issueDate: issueDateISO.slice(0, 20),
    dueDate: dueDateISO.slice(0, 20),
    currency: service.currency,
    amountMinor: resolvedAmountMinor,
    paidMinor: 0,
    remainingMinor: resolvedAmountMinor,
    isVoid: false,
    voidReason: '',
    externalInvoiceRef: (externalInvoiceRef || '').trim().slice(0, 120),
    isDemo: service.isDemo,
    createdBy: actorUid,
    createdAt: nowISO,
    updatedAt: nowISO,
  };

  return {
    alreadyExists: Boolean(existingActive),
    existingCharge: existingActive || null,
    chargeRecord,
    updatedServiceFields: {
      linkedChargeId: chargeRecord.id,
      updatedAt: nowISO,
    },
  };
}

/**
 * Prepares explicit first-period / current-period billing for a recurring service.
 * - Allows activating a `'proposed'` or `'pending_activation'` recurring service and creating its
 *   initial coverage period charge in one explicit step, or billing the unbilled current period of an
 *   active recurring service without waiting for the next renewal date.
 * - Uses deterministic `periodKey` (`computeRenewalPeriodKey`), `ren_${periodKey}`, and `chg_${periodKey}`
 *   so repeated clicks or subsequent renewals for the same period never create duplicate charges.
 */
export function prepareRecurringServicePeriodCharge(params: {
  service: Service;
  existingRenewals: RenewalRecord[];
  existingCharges: Charge[];
  actorUid: string;
  nowISO: string;
  coverageStartDateISO?: string;
  issueDateISO: string;
  dueDateISO: string;
  description?: string;
  externalInvoiceRef?: string;
  notes?: string;
}): {
  alreadyExists: boolean;
  existingCharge: Charge | null;
  periodKey: string;
  renewalRecord: RenewalRecord;
  chargeRecord: Charge;
  updatedServiceFields: Pick<
    Service,
    | 'startDate'
    | 'coverageStartDate'
    | 'coverageEndDate'
    | 'nextRenewalDate'
    | 'paymentDueDate'
    | 'status'
    | 'linkedChargeId'
    | 'updatedAt'
  >;
} {
  const {
    service,
    existingRenewals,
    existingCharges,
    actorUid,
    nowISO,
    coverageStartDateISO,
    issueDateISO,
    dueDateISO,
    description,
    externalInvoiceRef,
    notes = '',
  } = params;

  if (resolveServiceBillingType(service) === 'one_time') {
    throw new Error('One-time services do not have recurring coverage periods.');
  }
  if (service.status === 'cancelled') {
    throw new Error('Cannot bill a cancelled recurring service.');
  }

  const coverageStart = (
    coverageStartDateISO ||
    service.coverageStartDate ||
    service.startDate ||
    issueDateISO
  ).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(coverageStart)) {
    throw new Error('A valid coverage start date (YYYY-MM-DD) is required.');
  }

  const coverageEnd = addCalendarInterval(coverageStart, service.billingInterval);
  const periodKey = computeRenewalPeriodKey(service.id, coverageStart, coverageEnd);
  const renewalId = `ren_${periodKey}`.slice(0, 120);
  const chargeId = `chg_${periodKey}`.slice(0, 120);

  const duplicateRenewal = existingRenewals.find(
    (r) =>
      r.id === renewalId ||
      (r.serviceId === service.id && r.periodKey === periodKey && r.outcome === 'renewed')
  );
  const duplicateCharge = existingCharges.find(
    (c) =>
      !c.isVoid &&
      c.workspaceId === service.workspaceId &&
      (c.id === chargeId || (c.serviceId === service.id && c.periodKey === periodKey))
  );

  const renewalRecord: RenewalRecord = duplicateRenewal || {
    id: renewalId,
    workspaceId: service.workspaceId,
    serviceId: service.id,
    clientId: service.clientId,
    periodKey,
    coverageStart,
    coverageEnd,
    sellingPriceMinor: service.sellingPriceMinor,
    directCostMinor: service.directCostMinor,
    currency: service.currency,
    ...(service.includedMinutesPerPeriod !== undefined
      ? { includedMinutesSnapshot: service.includedMinutesPerPeriod }
      : {}),
    chargeId,
    outcome: 'renewed',
    notes: (notes || `Initial / current coverage period (${coverageStart} to ${coverageEnd})`).slice(
      0,
      1000
    ),
    isDemo: service.isDemo,
    createdBy: actorUid,
    createdAt: nowISO,
  };

  const cleanChargeDescription = (
    description?.trim() || `${service.name} (${coverageStart} to ${coverageEnd})`
  )
    .trim()
    .slice(0, 240);

  const chargeRecord: Charge = duplicateCharge || {
    id: chargeId,
    workspaceId: service.workspaceId,
    clientId: service.clientId,
    sourceType: 'service_renewal',
    sourceId: service.id,
    serviceId: service.id,
    renewalId: renewalRecord.id,
    periodKey,
    description: cleanChargeDescription,
    issueDate: issueDateISO.slice(0, 20),
    dueDate: dueDateISO.slice(0, 20),
    currency: service.currency,
    amountMinor: service.sellingPriceMinor,
    paidMinor: 0,
    remainingMinor: service.sellingPriceMinor,
    isVoid: false,
    voidReason: '',
    externalInvoiceRef: (externalInvoiceRef || '').trim().slice(0, 120),
    isDemo: service.isDemo,
    createdBy: actorUid,
    createdAt: nowISO,
    updatedAt: nowISO,
  };

  return {
    alreadyExists: Boolean(duplicateRenewal || duplicateCharge),
    existingCharge: duplicateCharge || null,
    periodKey,
    renewalRecord,
    chargeRecord,
    updatedServiceFields: {
      startDate: service.startDate || coverageStart,
      coverageStartDate: coverageStart,
      coverageEndDate: coverageEnd,
      nextRenewalDate: coverageEnd,
      paymentDueDate: dueDateISO.slice(0, 20),
      ...(service.includedMinutesPerPeriod !== undefined
        ? { currentPeriodIncludedMinutesSnapshot: service.includedMinutesPerPeriod }
        : {}),
      status: 'active',
      linkedChargeId: chargeRecord.id,
      updatedAt: nowISO,
    },
  };
}

// ============================================================================
// Project Change Requests & Additional-Work Approval Domain Logic
// ============================================================================

/**
 * Resolves the request type of a SupportRequest record.
 * Legacy records without `requestType` remain ordinary `'support'` requests.
 */
export function resolveRequestType(
  request: Pick<SupportRequest, 'requestType' | 'category' | 'projectId'>
): RequestType {
  if (request.requestType === 'change_request') {
    return 'change_request';
  }
  return 'support';
}

/**
 * Resolves the change-request workflow state for a Change Request.
 */
export function resolveChangeWorkflowState(
  request: Pick<SupportRequest, 'requestType' | 'status' | 'changeWorkflowState'>
): ChangeRequestWorkflowState {
  const validStates: ChangeRequestWorkflowState[] = [
    'submitted',
    'under_review',
    'awaiting_client_decision',
    'approved',
    'in_progress',
    'completed',
    'declined',
    'cancelled',
  ];
  if (request.changeWorkflowState && validStates.includes(request.changeWorkflowState)) {
    return request.changeWorkflowState;
  }
  switch (request.status) {
    case 'new':
      return 'submitted';
    case 'in_progress':
      return 'under_review';
    case 'awaiting_client':
    case 'waiting_on_client':
      return 'awaiting_client_decision';
    case 'resolved':
      return 'completed';
    case 'closed':
    default:
      return 'cancelled';
  }
}

/**
 * Maps a ChangeRequestWorkflowState onto the underlying SupportRequest.status
 * so unified Request lists, filters, and notifications stay consistent.
 */
export function mapChangeWorkflowToSupportStatus(
  workflowState: ChangeRequestWorkflowState
): SupportRequest['status'] {
  switch (workflowState) {
    case 'submitted':
      return 'new';
    case 'under_review':
    case 'approved':
    case 'in_progress':
      return 'in_progress';
    case 'awaiting_client_decision':
      return 'awaiting_client';
    case 'completed':
      return 'resolved';
    case 'declined':
    case 'cancelled':
    default:
      return 'closed';
  }
}

export function formatChangeWorkflowLabel(state: ChangeRequestWorkflowState): string {
  switch (state) {
    case 'submitted':
      return 'Submitted';
    case 'under_review':
      return 'Under review';
    case 'awaiting_client_decision':
      return 'Awaiting client decision';
    case 'approved':
      return 'Approved';
    case 'in_progress':
      return 'In progress';
    case 'completed':
      return 'Completed';
    case 'declined':
      return 'Declined';
    case 'cancelled':
    default:
      return 'Cancelled';
  }
}

export function formatScopeAssessmentLabel(assessment?: ChangeRequestScopeAssessment): string {
  switch (assessment) {
    case 'included_in_agreement':
      return 'Included in existing agreement';
    case 'additional_billable_work':
      return 'Additional billable work';
    case 'not_assessed':
    default:
      return 'Not assessed';
  }
}

export function formatScheduleImpactLabel(
  scheduleImpactType?: ChangeRequestScheduleImpactType,
  proposedTargetDate?: string,
  baselineTargetDate?: string
): string {
  switch (scheduleImpactType) {
    case 'revised_target_date':
      if (proposedTargetDate) {
        return baselineTargetDate
          ? `Revised target date: ${proposedTargetDate} (was ${baselineTargetDate})`
          : `Revised target date: ${proposedTargetDate}`;
      }
      return 'Revised target date';
    case 'to_be_confirmed':
      return 'Delivery date impact to be confirmed';
    case 'no_change':
    default:
      return 'No schedule change';
  }
}

/**
 * Returns clear Client Portal status copy distinguishing "Waiting for studio review"
 * from "Action required: Review change proposal".
 */
export function formatClientPortalChangeStatusLabel(
  requestOrState:
    | Pick<
        SupportRequest,
        'requestType' | 'status' | 'changeWorkflowState' | 'currentProposal' | 'scopeAssessment'
      >
    | ChangeRequestWorkflowState
    | null
    | undefined
): string {
  const state: ChangeRequestWorkflowState =
    typeof requestOrState === 'string'
      ? requestOrState
      : requestOrState
        ? resolveChangeWorkflowState(requestOrState)
        : 'submitted';
  switch (state) {
    case 'submitted':
    case 'under_review':
      return 'Waiting for studio review';
    case 'awaiting_client_decision':
      return 'Action required: Review change proposal';
    case 'approved':
      return 'Approved — Pending execution';
    case 'in_progress':
      return 'Approved — In progress';
    case 'completed':
      return 'Completed';
    case 'declined':
      return 'Declined';
    case 'cancelled':
    default:
      return 'Cancelled';
  }
}

/**
 * Validates that a Change Request is linked to an eligible project belonging to the same workspace & client.
 * - Studio users can link any project in the workspace belonging to the client.
 * - Client Portal users can ONLY link a project that is published (`isPublished === true`) for their client.
 */
export function validateChangeRequestProjectLink(params: {
  workspaceId: string;
  clientId: string;
  projectId: string;
  projects?: Project[];
  portalProjects?: PortalProjectProjection[];
  actorType: 'studio' | 'client';
}): {
  valid: boolean;
  error?: string;
  projectName: string;
  baselineTargetDate: string;
} {
  const {
    workspaceId,
    clientId,
    projectId,
    projects = [],
    portalProjects = [],
    actorType,
  } = params;

  const cleanProjectId = (projectId || '').trim();
  if (!cleanProjectId) {
    return {
      valid: false,
      error: 'A linked project is required for a Change Request.',
      projectName: '',
      baselineTargetDate: '',
    };
  }

  if (actorType === 'client') {
    const portalPrj = portalProjects.find((p) => p.id === cleanProjectId);
    if (!portalPrj) {
      const studioPrj = projects.find((p) => p.id === cleanProjectId);
      if (studioPrj && studioPrj.clientId === clientId && studioPrj.workspaceId === workspaceId) {
        return {
          valid: false,
          error:
            'Clients can only submit change requests for published portal projects. Please submit a general support request instead.',
          projectName: '',
          baselineTargetDate: '',
        };
      }
      return {
        valid: false,
        error: 'Selected project was not found or is not accessible to your client organization.',
        projectName: '',
        baselineTargetDate: '',
      };
    }
    if (portalPrj.workspaceId !== workspaceId || portalPrj.clientId !== clientId) {
      return {
        valid: false,
        error: 'Cannot link a project belonging to a different workspace or client.',
        projectName: '',
        baselineTargetDate: '',
      };
    }
    if (!portalPrj.isPublished) {
      return {
        valid: false,
        error: 'Clients can only submit change requests for published projects.',
        projectName: '',
        baselineTargetDate: '',
      };
    }
    return {
      valid: true,
      projectName: (portalPrj.name || portalPrj.title || 'Project').trim().slice(0, 160),
      baselineTargetDate: (portalPrj.targetDate || '').trim().slice(0, 20),
    };
  }

  const studioPrj = projects.find((p) => p.id === cleanProjectId);
  if (!studioPrj) {
    return {
      valid: false,
      error: 'Selected project was not found in this workspace.',
      projectName: '',
      baselineTargetDate: '',
    };
  }
  if (studioPrj.workspaceId !== workspaceId || studioPrj.clientId !== clientId) {
    return {
      valid: false,
      error: 'Selected project does not belong to the same client and workspace.',
      projectName: '',
      baselineTargetDate: '',
    };
  }

  return {
    valid: true,
    projectName: studioPrj.name.trim().slice(0, 160),
    baselineTargetDate: (studioPrj.targetDate || '').trim().slice(0, 20),
  };
}

/**
 * Reclassifies an existing ordinary support request as a Project Change Request,
 * preserving its ID, requestNumber, description, public replies, and internal notes.
 */
export function prepareReclassifySupportRequestAsChangeRequest(params: {
  request: SupportRequest;
  project: Project;
  actorUid: string;
  actorName: string;
  nowISO: string;
}): SupportRequest {
  const { request, project, actorUid, actorName, nowISO } = params;
  assertCrossWorkspaceIntegrity(request.workspaceId, [project]);
  if (request.clientId !== project.clientId) {
    throw new Error('Cannot link a project belonging to a different client.');
  }
  if (resolveRequestType(request) === 'change_request') {
    throw new Error('This request is already a Change Request.');
  }

  return {
    ...request,
    requestType: 'change_request',
    category: 'change_request',
    projectId: project.id,
    projectName: project.name.trim().slice(0, 160),
    requestSource: 'reclassified_from_support',
    reclassifiedAt: nowISO,
    reclassifiedByUid: actorUid,
    reclassifiedByName: actorName.trim().slice(0, 120),
    changeWorkflowState: 'under_review',
    status: 'in_progress',
    scopeAssessment: request.scopeAssessment || 'not_assessed',
    assessmentSummary: request.assessmentSummary || '',
    proposedScopeAndDeliverables: request.proposedScopeAndDeliverables || '',
    proposedExclusions: request.proposedExclusions || '',
    scheduleImpactType: request.scheduleImpactType || 'no_change',
    baselineProjectTargetDate: (project.targetDate || '').trim().slice(0, 20),
    proposedProjectTargetDate: '',
    scheduleImpactNotes: request.scheduleImpactNotes || '',
    proposalHistory: request.proposalHistory || [],
    decisionHistory: request.decisionHistory || [],
    updatedAt: nowISO,
  };
}

/**
 * Validates that a Change Request has a complete scope & schedule assessment (and eligible quote when billable)
 * before publishing a proposal for client approval (`awaiting_client_decision`).
 */
export function validateChangeRequestAssessmentForProposal(params: {
  request: SupportRequest;
  linkedQuote?: Quote | null;
  referenceDateISO: string;
}): {
  valid: boolean;
  errors: string[];
} {
  const { request, linkedQuote, referenceDateISO } = params;
  const errors: string[] = [];

  if (resolveRequestType(request) !== 'change_request') {
    errors.push('Only Change Requests can publish a change proposal.');
  }
  if (!request.projectId || !request.projectId.trim()) {
    errors.push('A linked project is required before requesting client approval.');
  }

  const currentWorkflow = resolveChangeWorkflowState(request);
  if (
    currentWorkflow === 'approved' ||
    currentWorkflow === 'in_progress' ||
    currentWorkflow === 'completed' ||
    currentWorkflow === 'cancelled'
  ) {
    errors.push(`Cannot publish a proposal when the change request is ${currentWorkflow}.`);
  }

  if (
    !request.scopeAssessment ||
    request.scopeAssessment === 'not_assessed'
  ) {
    errors.push(
      'Complete the scope assessment (Included in existing agreement or Additional billable work) before requesting client approval.'
    );
  }

  const scopeText = (
    request.proposedScopeAndDeliverables ||
    request.assessmentSummary ||
    ''
  ).trim();
  if (!scopeText) {
    errors.push('Provide a client-visible summary of the proposed scope and deliverables.');
  }

  const scheduleImpactType = request.scheduleImpactType || 'no_change';
  if (scheduleImpactType === 'revised_target_date') {
    const proposedDate = (request.proposedProjectTargetDate || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(proposedDate)) {
      errors.push(
        'Enter a valid proposed project target date (YYYY-MM-DD) when schedule impact is "Revised target date".'
      );
    }
  }

  if (request.scopeAssessment === 'additional_billable_work') {
    if (!linkedQuote) {
      errors.push('Additional billable work requires a linked quote before requesting client approval.');
    } else {
      if (
        linkedQuote.workspaceId !== request.workspaceId ||
        linkedQuote.clientId !== request.clientId
      ) {
        errors.push('Linked quote must belong to the same workspace and client.');
      }
      if (!linkedQuote.isCurrentRevision) {
        errors.push(
          'Linked quote revision has been superseded. Link the current quote revision before publishing.'
        );
      }
      const effectiveQuoteStatus = deriveQuoteEffectiveStatus(linkedQuote, referenceDateISO);
      if (effectiveQuoteStatus === 'declined' || effectiveQuoteStatus === 'expired') {
        errors.push(
          `Linked quote is ${effectiveQuoteStatus}. Create or link a current valid quote revision before publishing.`
        );
      }
      const totalCommercialMinor =
        (linkedQuote.oneTimeTotalMinor || 0) +
        (linkedQuote.annualizedRecurringEstimateMinor || 0);
      if (totalCommercialMinor <= 0) {
        errors.push('Additional billable work requires a linked quote with a positive commercial amount.');
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Prepares an immutable ChangeRequestProposalSnapshot and updates the Change Request to `'awaiting_client_decision'`.
 * - Never invents a revised target date when `scheduleImpactType` is `'no_change'` or `'to_be_confirmed'`.
 * - Never creates a zero-value quote when `scopeAssessment === 'included_in_agreement'`.
 * - Derives commercial amounts and terms strictly from the linked Quote when `scopeAssessment === 'additional_billable_work'`.
 */
export function prepareChangeProposalPublication(params: {
  request: SupportRequest;
  project: Project;
  linkedQuote?: Quote | null;
  actorUid: string;
  actorName: string;
  referenceDateISO: string;
  nowISO: string;
}): {
  updatedRequest: SupportRequest;
  proposalSnapshot: ChangeRequestProposalSnapshot;
  quoteNeedsSend: boolean;
} {
  const { request, project, linkedQuote, actorUid, actorName, referenceDateISO, nowISO } = params;
  assertCrossWorkspaceIntegrity(request.workspaceId, [project]);
  if (request.clientId !== project.clientId || request.projectId !== project.id) {
    throw new Error('Project does not match the Change Request project and client.');
  }

  const validation = validateChangeRequestAssessmentForProposal({
    request,
    linkedQuote,
    referenceDateISO,
  });
  if (!validation.valid) {
    throw new Error(validation.errors[0]);
  }

  const isBillable = request.scopeAssessment === 'additional_billable_work';
  const scheduleImpactType: ChangeRequestScheduleImpactType =
    request.scheduleImpactType || 'no_change';
  const baselineTargetDate = (
    project.targetDate ||
    request.baselineProjectTargetDate ||
    ''
  )
    .trim()
    .slice(0, 20);
  const proposedTargetDate =
    scheduleImpactType === 'revised_target_date'
      ? (request.proposedProjectTargetDate || '').trim().slice(0, 20)
      : '';

  const previousHistory = (request.proposalHistory || []).map((p) =>
    p.status === 'published' ? { ...p, status: 'superseded' as const } : p
  );
  const maxExistingRev = previousHistory.reduce(
    (max, item) => Math.max(max, item.revisionNumber || 0),
    request.currentProposal?.revisionNumber || 0
  );
  const nextRevisionNumber = maxExistingRev + 1;

  const proposalSnapshot: ChangeRequestProposalSnapshot = {
    revisionNumber: nextRevisionNumber,
    publishedAt: nowISO,
    publishedByUid: actorUid,
    publishedByName: actorName.trim().slice(0, 120),
    scopeAssessment: isBillable ? 'additional_billable_work' : 'included_in_agreement',
    assessmentSummary: (
      request.assessmentSummary ||
      request.proposedScopeAndDeliverables ||
      ''
    )
      .trim()
      .slice(0, 4000),
    proposedScopeAndDeliverables: (
      request.proposedScopeAndDeliverables ||
      request.assessmentSummary ||
      (isBillable && linkedQuote ? linkedQuote.scopeAndDeliverables : '') ||
      ''
    )
      .trim()
      .slice(0, 4000),
    proposedExclusions: (
      request.proposedExclusions ||
      (isBillable && linkedQuote ? linkedQuote.exclusions : '') ||
      ''
    )
      .trim()
      .slice(0, 3000),
    scheduleImpactType,
    baselineProjectTargetDate: baselineTargetDate,
    proposedProjectTargetDate: proposedTargetDate,
    scheduleImpactNotes: (request.scheduleImpactNotes || '').trim().slice(0, 2000),
    ...(request.proposedAdditionalMinutes !== undefined
      ? { proposedAdditionalMinutes: request.proposedAdditionalMinutes }
      : {}),
    linkedQuoteId: isBillable && linkedQuote ? linkedQuote.id : '',
    linkedQuoteNumber: isBillable && linkedQuote ? linkedQuote.quoteNumber : '',
    linkedQuoteRevisionNumber: isBillable && linkedQuote ? linkedQuote.revisionNumber : 0,
    currency: isBillable && linkedQuote ? linkedQuote.currency : project.currency,
    oneTimeTotalMinor: isBillable && linkedQuote ? linkedQuote.oneTimeTotalMinor : 0,
    recurringMonthlyMinor: isBillable && linkedQuote ? linkedQuote.recurringMonthlyMinor : 0,
    recurringAnnualMinor: isBillable && linkedQuote ? linkedQuote.recurringAnnualMinor : 0,
    recurringBiennialMinor: isBillable && linkedQuote ? linkedQuote.recurringBiennialMinor : 0,
    annualizedRecurringEstimateMinor:
      isBillable && linkedQuote ? linkedQuote.annualizedRecurringEstimateMinor : 0,
    paymentTerms: isBillable && linkedQuote ? linkedQuote.paymentTerms : '',
    validUntilDate: isBillable && linkedQuote ? linkedQuote.validUntilDate : '',
    status: 'published',
  };

  const updatedHistory = [
    ...previousHistory.filter((p) => p.revisionNumber !== proposalSnapshot.revisionNumber),
    proposalSnapshot,
  ];

  const updatedRequest: SupportRequest = {
    ...request,
    requestType: 'change_request',
    category: 'change_request',
    projectId: project.id,
    projectName: project.name.trim().slice(0, 160),
    changeWorkflowState: 'awaiting_client_decision',
    status: 'awaiting_client',
    scopeAssessment: proposalSnapshot.scopeAssessment,
    assessmentSummary: proposalSnapshot.assessmentSummary,
    proposedScopeAndDeliverables: proposalSnapshot.proposedScopeAndDeliverables,
    proposedExclusions: proposalSnapshot.proposedExclusions,
    scheduleImpactType: proposalSnapshot.scheduleImpactType,
    baselineProjectTargetDate: baselineTargetDate,
    proposedProjectTargetDate: proposedTargetDate,
    scheduleImpactNotes: proposalSnapshot.scheduleImpactNotes,
    ...(request.proposedAdditionalMinutes !== undefined
      ? {
          proposedAdditionalMinutes: request.proposedAdditionalMinutes,
          baselineProjectBudgetMinutes:
            request.baselineProjectBudgetMinutes !== undefined
              ? request.baselineProjectBudgetMinutes
              : project.estimatedMinutes ?? null,
          baselineProjectBudgetRevisionNumber:
            request.baselineProjectBudgetRevisionNumber !== undefined
              ? request.baselineProjectBudgetRevisionNumber
              : project.budgetRevisionNumber ?? 0,
        }
      : {}),
    linkedQuoteId: proposalSnapshot.linkedQuoteId,
    linkedQuoteNumber: proposalSnapshot.linkedQuoteNumber,
    linkedQuoteRevisionNumber: proposalSnapshot.linkedQuoteRevisionNumber,
    currentProposal: proposalSnapshot,
    proposalHistory: updatedHistory,
    updatedAt: nowISO,
  };

  const quoteNeedsSend = Boolean(
    isBillable && linkedQuote && linkedQuote.status === 'draft'
  );

  return {
    updatedRequest,
    proposalSnapshot,
    quoteNeedsSend,
  };
}

/**
 * Evaluates whether a Change Request's current published proposal is eligible for client/manual decision.
 * If the linked quote was edited, superseded by a newer revision, declined, or expired since the proposal was published,
 * the proposal is marked ineligible (`quoteInvalidated: true`) until the studio publishes an updated proposal revision.
 */
export function evaluateChangeProposalEligibility(params: {
  request: SupportRequest;
  linkedQuote?: Quote | PortalQuoteProjection | null;
  referenceDateISO?: string;
}): {
  eligible: boolean;
  reason?: string;
  quoteInvalidated?: boolean;
} {
  const {
    request,
    linkedQuote,
    referenceDateISO = new Date().toISOString().slice(0, 10),
  } = params;

  if (resolveRequestType(request) !== 'change_request') {
    return {
      eligible: false,
      reason: 'Request is not a Change Request.',
    };
  }

  if (request.changeWorkflowState !== 'awaiting_client_decision') {
    return {
      eligible: false,
      reason: `Change Request is currently ${formatChangeWorkflowLabel(
        resolveChangeWorkflowState(request)
      )} and is not awaiting a decision.`,
    };
  }

  const proposal = request.currentProposal;
  if (!proposal || proposal.status !== 'published') {
    return {
      eligible: false,
      reason: 'No active published change proposal is available for decision.',
    };
  }

  if (proposal.scopeAssessment === 'additional_billable_work') {
    if (!proposal.linkedQuoteId || !linkedQuote) {
      return {
        eligible: false,
        quoteInvalidated: true,
        reason: 'The linked commercial quote could not be found for this billable change proposal.',
      };
    }

    if (
      linkedQuote.id !== proposal.linkedQuoteId ||
      linkedQuote.revisionNumber !== proposal.linkedQuoteRevisionNumber ||
      !linkedQuote.isCurrentRevision
    ) {
      return {
        eligible: false,
        quoteInvalidated: true,
        reason:
          'The linked quote has been superseded by a newer revision. The studio must publish an updated change proposal.',
      };
    }

    if (
      linkedQuote.oneTimeTotalMinor !== proposal.oneTimeTotalMinor ||
      linkedQuote.annualizedRecurringEstimateMinor !==
        proposal.annualizedRecurringEstimateMinor ||
      linkedQuote.currency !== proposal.currency
    ) {
      return {
        eligible: false,
        quoteInvalidated: true,
        reason:
          'The linked quote commercial amounts were modified after this proposal was published. The studio must republish the change proposal.',
      };
    }

    const effectiveQuoteStatus = deriveQuoteEffectiveStatus(linkedQuote, referenceDateISO);
    if (effectiveQuoteStatus === 'expired') {
      return {
        eligible: false,
        quoteInvalidated: true,
        reason: `Linked quote ${linkedQuote.quoteNumber} expired on ${linkedQuote.validUntilDate}. Request an updated proposal from the studio.`,
      };
    }

    if (effectiveQuoteStatus !== 'sent') {
      return {
        eligible: false,
        quoteInvalidated: true,
        reason: `Linked quote ${linkedQuote.quoteNumber} is currently ${effectiveQuoteStatus} and cannot be decided.`,
      };
    }
  }

  return {
    eligible: true,
  };
}

/**
 * Validates and prepares an atomic decision (Approve or Decline) for a published Change Request proposal.
 * - Supports Client Admin portal decisions (`actorType: 'client'`, `source: 'client_portal'`).
 * - Strictly denies `client_member` users.
 * - Supports Studio manual decisions (`actorType: 'studio_manual'`) with explicit external source (`manual_email`, etc.)
 *   and required reference note, never falsely attributing a manual studio action to a client portal login.
 * - For billable changes (`additional_billable_work`), requires and produces atomic acceptance/decline updates
 *   for BOTH the Change Request proposal revision AND the exact linked Quote revision.
 */
export function prepareChangeProposalDecision(params: {
  request: SupportRequest;
  linkedQuote?: Quote | null;
  portalQuote?: PortalQuoteProjection | null;
  decision: 'approved' | 'declined';
  expectedProposalRevisionNumber: number;
  expectedQuoteId?: string;
  expectedQuoteRevisionNumber?: number;
  actorType: 'client' | 'studio_manual';
  clientMembership?: ClientMembership | null;
  portalConfig?: WorkspacePortalConfig | null;
  clientProfile?: PortalClientProfile | null;
  actorUid: string;
  actorName: string;
  actorEmail?: string;
  decisionSource?: ChangeRequestDecisionSource;
  reasonOrReference?: string;
  referenceDateISO: string;
  nowISO: string;
}): {
  valid: boolean;
  idempotentNoOp?: boolean;
  error?: string;
  updatedRequest?: SupportRequest;
  decisionRecord?: ChangeRequestDecisionRecord;
  updatedQuoteFields?: Pick<
    Quote,
    | 'status'
    | 'decisionAt'
    | 'decisionDate'
    | 'decisionBy'
    | 'decisionByName'
    | 'decisionReference'
    | 'updatedBy'
    | 'updatedAt'
  >;
  updatedPortalQuote?: PortalQuoteProjection;
} {
  const {
    request,
    linkedQuote,
    portalQuote,
    decision,
    expectedProposalRevisionNumber,
    expectedQuoteId,
    expectedQuoteRevisionNumber,
    actorType,
    clientMembership,
    portalConfig,
    clientProfile,
    actorUid,
    actorName,
    actorEmail = '',
    decisionSource,
    reasonOrReference = '',
    referenceDateISO,
    nowISO,
  } = params;

  if (resolveRequestType(request) !== 'change_request') {
    return {
      valid: false,
      error: 'Only Project Change Requests support change proposal approval or decline.',
    };
  }

  // Check idempotent repeat of the exact same decision on the same proposal revision
  const latestDecision =
    request.decisionHistory && request.decisionHistory.length > 0
      ? request.decisionHistory[request.decisionHistory.length - 1]
      : null;
  if (
    latestDecision &&
    latestDecision.proposalRevisionNumber === expectedProposalRevisionNumber &&
    latestDecision.decision === decision &&
    (request.changeWorkflowState === decision ||
      (decision === 'approved' &&
        (request.changeWorkflowState === 'in_progress' ||
          request.changeWorkflowState === 'completed')))
  ) {
    return {
      valid: true,
      idempotentNoOp: true,
      updatedRequest: request,
      decisionRecord: latestDecision,
    };
  }

  let resolvedActorRole: 'client_admin' | 'studio_manual' = 'studio_manual';
  let resolvedSource: ChangeRequestDecisionSource = decisionSource || 'manual_email';
  let cleanActorName = (actorName || '').trim().slice(0, 120);
  let cleanActorEmail = (actorEmail || '').trim().toLowerCase().slice(0, 254);

  if (actorType === 'client') {
    const reqAccess = canAccessClientPortalSection({
      membership: clientMembership,
      portalConfig,
      clientProfile,
      section: 'requests',
    });
    if (!reqAccess.allowed || !clientMembership) {
      return {
        valid: false,
        error: reqAccess.reason || 'You do not have permission to access client requests.',
      };
    }
    if (
      clientMembership.workspaceId !== request.workspaceId ||
      clientMembership.clientId !== request.clientId
    ) {
      return {
        valid: false,
        error: 'This Change Request does not belong to your client organization.',
      };
    }
    if (clientMembership.role !== 'client_admin') {
      return {
        valid: false,
        error:
          'Only Client Admins are authorized to approve or decline project change proposals. Client Members may submit requests and add replies.',
      };
    }
    if (request.currentProposal?.scopeAssessment === 'additional_billable_work') {
      const quoteAccess = canAccessClientPortalSection({
        membership: clientMembership,
        portalConfig,
        clientProfile,
        section: 'quotes',
      });
      if (!quoteAccess.allowed) {
        return {
          valid: false,
          error:
            quoteAccess.reason ||
            'Quotes access is required to approve or decline billable change proposals.',
        };
      }
    }
    resolvedActorRole = 'client_admin';
    resolvedSource = 'client_portal';
    cleanActorName = (
      actorName ||
      clientMembership.displayName ||
      clientMembership.email ||
      'Client Admin'
    )
      .trim()
      .slice(0, 120);
    cleanActorEmail = (actorEmail || clientMembership.email || '')
      .trim()
      .toLowerCase()
      .slice(0, 254);
  } else {
    const allowedManualSources: ChangeRequestDecisionSource[] = [
      'manual_email',
      'manual_meeting',
      'manual_signed_doc',
      'manual_other',
    ];
    if (!decisionSource || !allowedManualSources.includes(decisionSource)) {
      return {
        valid: false,
        error:
          'Select a valid external confirmation source (email, meeting, signed document, or other) when recording a manual decision.',
      };
    }
    if (!reasonOrReference.trim()) {
      return {
        valid: false,
        error:
          'Provide a reference or reason documenting the client confirmation when recording a manual studio decision.',
      };
    }
    resolvedActorRole = 'studio_manual';
    resolvedSource = decisionSource;
    cleanActorName = (actorName || 'Studio Member').trim().slice(0, 120);
  }

  const proposal = request.currentProposal;
  if (!proposal) {
    return {
      valid: false,
      error: 'No published proposal exists on this Change Request.',
    };
  }

  if (proposal.revisionNumber !== expectedProposalRevisionNumber) {
    return {
      valid: false,
      error: `Proposal revision mismatch: expected Rev ${expectedProposalRevisionNumber}, but current published proposal is Rev ${proposal.revisionNumber}. Refresh and review the latest proposal.`,
    };
  }

  const quoteForCheck = linkedQuote || portalQuote || null;
  const eligibility = evaluateChangeProposalEligibility({
    request,
    linkedQuote: quoteForCheck,
    referenceDateISO,
  });
  if (!eligibility.eligible) {
    return {
      valid: false,
      error: eligibility.reason || 'This change proposal is no longer eligible for decision.',
    };
  }

  if (proposal.scopeAssessment === 'additional_billable_work') {
    if (expectedQuoteId && expectedQuoteId !== proposal.linkedQuoteId) {
      return {
        valid: false,
        error: 'The linked quote ID does not match the published change proposal.',
      };
    }
    if (
      expectedQuoteRevisionNumber !== undefined &&
      expectedQuoteRevisionNumber !== proposal.linkedQuoteRevisionNumber
    ) {
      return {
        valid: false,
        error: `Quote revision mismatch: expected Quote Rev ${expectedQuoteRevisionNumber}, but proposal is bound to Quote Rev ${proposal.linkedQuoteRevisionNumber}.`,
      };
    }
  }

  const cleanReference = reasonOrReference.trim().slice(0, 500);
  const decisionRecord: ChangeRequestDecisionRecord = {
    id: `crd_${request.id}_rev${proposal.revisionNumber}_${decision}`,
    proposalRevisionNumber: proposal.revisionNumber,
    decision,
    decidedAt: nowISO,
    decidedDate: referenceDateISO,
    actorUid,
    actorName: cleanActorName,
    actorEmail: cleanActorEmail,
    actorRole: resolvedActorRole,
    source: resolvedSource,
    reasonOrReference:
      cleanReference ||
      (resolvedSource === 'client_portal'
        ? `Confirmed in Client Portal by ${cleanActorName}`
        : `Recorded manually by ${cleanActorName}`),
    linkedQuoteId: proposal.linkedQuoteId || '',
    linkedQuoteNumber: proposal.linkedQuoteNumber || '',
    linkedQuoteRevisionNumber: proposal.linkedQuoteRevisionNumber || 0,
  };

  const updatedProposal: ChangeRequestProposalSnapshot = {
    ...proposal,
    status: decision,
  };

  const updatedProposalHistory = (request.proposalHistory || []).map((p) =>
    p.revisionNumber === proposal.revisionNumber ? updatedProposal : p
  );
  if (!updatedProposalHistory.some((p) => p.revisionNumber === proposal.revisionNumber)) {
    updatedProposalHistory.push(updatedProposal);
  }

  const updatedRequest: SupportRequest = {
    ...request,
    changeWorkflowState: decision,
    status: mapChangeWorkflowToSupportStatus(decision),
    currentProposal: updatedProposal,
    ...(decision === 'approved' ? { approvedProposalSnapshot: updatedProposal } : {}),
    proposalHistory: updatedProposalHistory,
    decisionHistory: [...(request.decisionHistory || []), decisionRecord],
    updatedAt: nowISO,
  };

  let updatedQuoteFields:
    | Pick<
        Quote,
        | 'status'
        | 'decisionAt'
        | 'decisionDate'
        | 'decisionBy'
        | 'decisionByName'
        | 'decisionReference'
        | 'updatedBy'
        | 'updatedAt'
      >
    | undefined;
  let updatedPortalQuote: PortalQuoteProjection | undefined;

  if (proposal.scopeAssessment === 'additional_billable_work' && quoteForCheck) {
    const quoteStatus: 'accepted' | 'declined' =
      decision === 'approved' ? 'accepted' : 'declined';
    const quoteDecisionRef =
      resolvedSource === 'client_portal'
        ? `Change Request ${request.requestNumber} (Proposal Rev ${proposal.revisionNumber}) ${decision} in Client Portal by ${cleanActorName}${
            cleanReference ? `: ${cleanReference}` : ''
          }`.slice(0, 500)
        : `Change Request ${request.requestNumber} (Proposal Rev ${proposal.revisionNumber}) ${decision} — recorded by studio (${resolvedSource}): ${cleanReference}`.slice(
            0,
            500
          );

    updatedQuoteFields = {
      status: quoteStatus,
      decisionAt: nowISO,
      decisionDate: referenceDateISO,
      decisionBy: actorUid,
      decisionByName: cleanActorName,
      decisionReference: quoteDecisionRef,
      updatedBy: actorUid,
      updatedAt: nowISO,
    };

    const baseProjection =
      portalQuote ||
      (linkedQuote
        ? buildPortalQuoteProjection(
            { ...linkedQuote, ...updatedQuoteFields },
            referenceDateISO,
            nowISO
          )
        : null);

    if (baseProjection) {
      updatedPortalQuote = {
        ...baseProjection,
        ...updatedQuoteFields,
      };
    }
  }

  return {
    valid: true,
    idempotentNoOp: false,
    updatedRequest,
    decisionRecord,
    updatedQuoteFields,
    updatedPortalQuote,
  };
}

/**
 * Detects whether a project's current `targetDate` has changed since a Change Request proposal
 * was prepared (`baselineProjectTargetDate`), preventing silent overwrites when applying an approved change.
 */
export function detectProjectTargetDateConflict(params: {
  project: Pick<Project, 'targetDate'>;
  proposal: Pick<
    ChangeRequestProposalSnapshot,
    'scheduleImpactType' | 'baselineProjectTargetDate' | 'proposedProjectTargetDate'
  >;
  execution?: ChangeRequestExecutionRecord | null;
}): {
  hasProposedTargetDateChange: boolean;
  baselineTargetDate: string;
  currentProjectTargetDate: string;
  proposedTargetDate: string;
  hasConflict: boolean;
  alreadyApplied: boolean;
} {
  const { project, proposal, execution } = params;
  const currentProjectTargetDate = (project.targetDate || '').trim();
  const baselineTargetDate = (proposal.baselineProjectTargetDate || '').trim();
  const proposedTargetDate = (proposal.proposedProjectTargetDate || '').trim();
  const hasProposedTargetDateChange =
    proposal.scheduleImpactType === 'revised_target_date' &&
    Boolean(proposedTargetDate) &&
    proposedTargetDate !== baselineTargetDate;

  const alreadyApplied = Boolean(
    hasProposedTargetDateChange &&
      (execution?.targetDateApplied || currentProjectTargetDate === proposedTargetDate)
  );

  const hasConflict = Boolean(
    hasProposedTargetDateChange &&
      !alreadyApplied &&
      currentProjectTargetDate !== baselineTargetDate &&
      currentProjectTargetDate !== proposedTargetDate
  );

  return {
    hasProposedTargetDateChange,
    baselineTargetDate,
    currentProjectTargetDate,
    proposedTargetDate,
    hasConflict,
    alreadyApplied,
  };
}

export interface ChangeRequestTaskExecutionInput {
  key: string;
  include: boolean;
  title: string;
  description?: string;
  dueDate?: string;
  priority?: Task['priority'];
  assigneeName?: string;
}

export interface ChangeRequestServiceExecutionInput {
  key: string;
  include: boolean;
  name: string;
  description?: string;
  category: ServiceCategory;
  billingType: ServiceBillingType;
  sellingPriceMinor: number;
  billingInterval?: BillingInterval;
  sourceCatalogItemId?: string;
  sourceQuoteLineItemId?: string;
  notes?: string;
}

/**
 * Prepares an explicit, idempotent execution plan ("Apply approved change") for an approved Change Request.
 * - Requires the Change Request to be in `'approved'`, `'in_progress'`, or `'completed'` state.
 * - Uses deterministic task IDs (`tsk_cr_${request.id}_${key}`) and reconciles service creation with
 *   any services already created via Quote conversion (`srv_qconv_${quote.id}_${lineItemId}`) or previous
 *   change-request execution (`srv_cr_${request.id}_${key}`).
 * - Checks for project `targetDate` conflicts and requires `confirmTargetDateOverwrite: true` if the
 *   project's target date was modified after the proposal's baseline snapshot.
 * - Never automatically activates recurring services or fabricates renewal charges.
 */
export function prepareChangeRequestExecutionPlan(params: {
  request: SupportRequest;
  project: Project;
  linkedQuote?: Quote | null;
  existingTasks: Task[];
  existingServices: Service[];
  taskInputs: ChangeRequestTaskExecutionInput[];
  serviceInputs: ChangeRequestServiceExecutionInput[];
  applyTargetDateChange: boolean;
  confirmTargetDateOverwrite?: boolean;
  executionNotes?: string;
  actorUid: string;
  actorName: string;
  nowISO: string;
}): {
  alreadyApplied: boolean;
  tasksToCreate: Task[];
  resolvedTaskIds: string[];
  servicesToCreate: Service[];
  resolvedServiceIds: string[];
  updatedProjectFields: Pick<Project, 'targetDate' | 'updatedAt'> | null;
  updatedQuoteConversion: QuoteConversionRecord | null;
  updatedRequest: SupportRequest;
} {
  const {
    request,
    project,
    linkedQuote,
    existingTasks,
    existingServices,
    taskInputs,
    serviceInputs,
    applyTargetDateChange,
    confirmTargetDateOverwrite = false,
    executionNotes = '',
    actorUid,
    actorName,
    nowISO,
  } = params;

  if (resolveRequestType(request) !== 'change_request') {
    throw new Error('Only Project Change Requests can be applied.');
  }
  assertCrossWorkspaceIntegrity(request.workspaceId, [project]);
  if (request.clientId !== project.clientId || request.projectId !== project.id) {
    throw new Error('Project does not match the Change Request project.');
  }

  const workflow = resolveChangeWorkflowState(request);
  if (workflow !== 'approved' && workflow !== 'in_progress' && workflow !== 'completed') {
    throw new Error('Change Request must be approved before applying changes.');
  }

  const proposal = request.approvedProposalSnapshot || request.currentProposal;
  if (!proposal) {
    throw new Error('Approved proposal snapshot is missing on this Change Request.');
  }

  const targetDateCheck = detectProjectTargetDateConflict({
    project,
    proposal,
    execution: request.execution,
  });

  let updatedProjectFields: Pick<Project, 'targetDate' | 'updatedAt'> | null = null;
  let targetDateApplied = Boolean(request.execution?.targetDateApplied);
  let appliedProjectTargetDate = request.execution?.appliedProjectTargetDate || '';

  if (applyTargetDateChange && targetDateCheck.hasProposedTargetDateChange) {
    if (targetDateCheck.hasConflict && !confirmTargetDateOverwrite) {
      throw new Error(
        `Project target date changed from ${
          targetDateCheck.baselineTargetDate || 'none'
        } to ${
          targetDateCheck.currentProjectTargetDate || 'none'
        } since this proposal was prepared. Confirm the target-date overwrite before applying.`
      );
    }
    if (project.targetDate !== targetDateCheck.proposedTargetDate) {
      updatedProjectFields = {
        targetDate: targetDateCheck.proposedTargetDate,
        updatedAt: nowISO,
      };
    }
    targetDateApplied = true;
    appliedProjectTargetDate = targetDateCheck.proposedTargetDate;
  }

  const isIncluded = proposal.scopeAssessment === 'included_in_agreement';
  const taskBillingClass: Task['billingClassification'] = isIncluded
    ? 'included_in_package'
    : 'billable_extra';

  const tasksToCreate: Task[] = [];
  const resolvedTaskIds: string[] = [...(request.execution?.linkedTaskIds || [])];

  for (const tInput of taskInputs) {
    if (!tInput.include) continue;
    const cleanTitle = (tInput.title || '').trim().slice(0, 200);
    if (!cleanTitle) continue;
    const deterministicTaskId = `tsk_cr_${request.id}_${tInput.key}`
      .replace(/[^a-zA-Z0-9_\-]/g, '')
      .slice(0, 120);
    const existingTask = existingTasks.find((t) => t.id === deterministicTaskId);
    if (existingTask) {
      if (!resolvedTaskIds.includes(existingTask.id)) {
        resolvedTaskIds.push(existingTask.id);
      }
    } else {
      const newTask: Task = {
        id: deterministicTaskId,
        workspaceId: request.workspaceId,
        clientId: request.clientId,
        projectId: project.id,
        websiteId: request.assetId || project.websiteId || '',
        serviceId: request.serviceId || '',
        title: cleanTitle,
        description: (
          tInput.description ||
          `Created from approved Change Request ${request.requestNumber}: ${request.subject}`
        )
          .trim()
          .slice(0, 2000),
        dueDate: (
          tInput.dueDate ||
          appliedProjectTargetDate ||
          project.targetDate ||
          ''
        )
          .trim()
          .slice(0, 20),
        priority: tInput.priority || 'medium',
        assigneeName: (tInput.assigneeName || '').trim().slice(0, 120),
        status: 'todo',
        billingClassification: taskBillingClass,
        timeSpentMinutes: 0,
        isDemo: Boolean(request.isDemo),
        createdBy: actorUid,
        createdAt: nowISO,
        updatedAt: nowISO,
      };
      tasksToCreate.push(newTask);
      if (!resolvedTaskIds.includes(newTask.id)) {
        resolvedTaskIds.push(newTask.id);
      }
    }
  }

  const servicesToCreate: Service[] = [];
  const resolvedServiceIds: string[] = [...(request.execution?.linkedServiceIds || [])];
  const existingInitialChargeId =
    request.execution?.linkedChargeId || linkedQuote?.conversion?.initialChargeId || '';

  for (const sInput of serviceInputs) {
    if (!sInput.include) continue;
    const cleanName = (sInput.name || '').trim().slice(0, 160);
    if (!cleanName) continue;

    const lineItemKey = sInput.sourceQuoteLineItemId || sInput.key;
    const qconvServiceId = linkedQuote
      ? `srv_qconv_${linkedQuote.id}_${lineItemKey}`
          .replace(/[^a-zA-Z0-9_\-]/g, '')
          .slice(0, 120)
      : '';
    const crServiceId = `srv_cr_${request.id}_${lineItemKey}`
      .replace(/[^a-zA-Z0-9_\-]/g, '')
      .slice(0, 120);

    const existingSrv = existingServices.find(
      (s) =>
        s.id === crServiceId ||
        (qconvServiceId && s.id === qconvServiceId) ||
        Boolean(
          linkedQuote &&
            sInput.sourceQuoteLineItemId &&
            s.sourceQuoteId === linkedQuote.id &&
            s.sourceQuoteLineItemId === sInput.sourceQuoteLineItemId
        )
    );

    if (existingSrv) {
      if (!resolvedServiceIds.includes(existingSrv.id)) {
        resolvedServiceIds.push(existingSrv.id);
      }
    } else {
      const billingType: ServiceBillingType =
        sInput.billingType === 'recurring' ? 'recurring' : 'one_time';
      const deterministicServiceId = qconvServiceId || crServiceId;
      const newService: Service = {
        id: deterministicServiceId,
        workspaceId: request.workspaceId,
        clientId: request.clientId,
        websiteId: request.assetId || project.websiteId || '',
        projectId: project.id,
        name: cleanName,
        description: (sInput.description || cleanName).trim().slice(0, 2000),
        category: sInput.category || (billingType === 'one_time' ? 'custom' : 'support'),
        billingType,
        sellingPriceMinor: Math.max(0, Math.trunc(sInput.sellingPriceMinor)),
        directCostMinor: null,
        currency: proposal.currency || project.currency,
        billingInterval: sInput.billingInterval || 'annual',
        startDate: billingType === 'one_time' ? nowISO.slice(0, 10) : '',
        performedDate: '',
        coverageStartDate: '',
        coverageEndDate: '',
        nextRenewalDate: '',
        paymentDueDate: '',
        provider: '',
        providerRenewalDate: '',
        providerAutoRenew: false,
        status: 'proposed',
        sourceCatalogItemId: (sInput.sourceCatalogItemId || '').trim().slice(0, 128),
        sourceQuoteId: linkedQuote?.id || proposal.linkedQuoteId || '',
        sourceQuoteLineItemId: (sInput.sourceQuoteLineItemId || '').trim().slice(0, 128),
        linkedChargeId:
          billingType === 'one_time' && existingInitialChargeId ? existingInitialChargeId : '',
        notes: (
          sInput.notes ||
          (billingType === 'recurring'
            ? `Proposed via approved Change Request ${request.requestNumber} — confirm start & renewal dates upon activation.`
            : `Created from approved Change Request ${request.requestNumber}.`)
        )
          .trim()
          .slice(0, 2000),
        isDemo: Boolean(request.isDemo),
        createdBy: actorUid,
        createdAt: nowISO,
        updatedAt: nowISO,
      };
      servicesToCreate.push(newService);
      if (!resolvedServiceIds.includes(newService.id)) {
        resolvedServiceIds.push(newService.id);
      }
    }
  }

  const alreadyApplied =
    Boolean(request.execution?.appliedAt) &&
    tasksToCreate.length === 0 &&
    servicesToCreate.length === 0 &&
    !updatedProjectFields;

  const executionRecord: ChangeRequestExecutionRecord = {
    appliedAt: request.execution?.appliedAt || nowISO,
    appliedByUid: request.execution?.appliedByUid || actorUid,
    appliedByName: (request.execution?.appliedByName || actorName).trim().slice(0, 120),
    linkedTaskIds: Array.from(new Set(resolvedTaskIds)),
    linkedServiceIds: Array.from(new Set(resolvedServiceIds)),
    linkedChargeId: existingInitialChargeId,
    targetDateApplied,
    appliedProjectTargetDate,
    ...(request.execution?.budgetMinutesApplied !== undefined
      ? { budgetMinutesApplied: request.execution.budgetMinutesApplied }
      : {}),
    ...(request.execution?.appliedAdditionalBudgetMinutes !== undefined
      ? { appliedAdditionalBudgetMinutes: request.execution.appliedAdditionalBudgetMinutes }
      : {}),
    ...(request.execution?.appliedProjectBudgetRevisionNumber !== undefined
      ? {
          appliedProjectBudgetRevisionNumber:
            request.execution.appliedProjectBudgetRevisionNumber,
        }
      : {}),
    notes: (executionNotes || request.execution?.notes || '').trim().slice(0, 1000),
  };

  let updatedQuoteConversion: QuoteConversionRecord | null = null;
  if (linkedQuote && linkedQuote.status === 'accepted') {
    updatedQuoteConversion = {
      convertedAt: linkedQuote.conversion?.convertedAt || nowISO,
      convertedBy: linkedQuote.conversion?.convertedBy || actorUid,
      convertedByName: (linkedQuote.conversion?.convertedByName || actorName)
        .trim()
        .slice(0, 120),
      projectId: project.id,
      projectMode: 'linked',
      serviceIds: Array.from(
        new Set([...(linkedQuote.conversion?.serviceIds || []), ...resolvedServiceIds])
      ),
      initialChargeId: existingInitialChargeId,
    };
  }

  const nextWorkflowState: ChangeRequestWorkflowState =
    workflow === 'completed' ? 'completed' : 'in_progress';

  const updatedRequest: SupportRequest = {
    ...request,
    changeWorkflowState: nextWorkflowState,
    status: mapChangeWorkflowToSupportStatus(nextWorkflowState),
    execution: executionRecord,
    updatedAt: nowISO,
  };

  return {
    alreadyApplied,
    tasksToCreate,
    resolvedTaskIds: executionRecord.linkedTaskIds,
    servicesToCreate,
    resolvedServiceIds: executionRecord.linkedServiceIds,
    updatedProjectFields,
    updatedQuoteConversion,
    updatedRequest,
  };
}

/**
 * Computes a derived billing summary for a Project Change Request.
 * - For `'included_in_agreement'`, shows `"Included in existing agreement"` and never allows charge creation.
 * - For `'additional_billable_work'`, checks existing Charges across quote conversions (`chg_qconv_*`),
 *   one-time services (`chg_srv_*`), and change-request charges (`chg_cr_*`) to prevent duplicate billing.
 */
export function deriveChangeRequestBillingSummary(params: {
  request: SupportRequest;
  linkedQuote?: Quote | null;
  existingCharges: Charge[];
  existingServices?: Service[];
  referenceDateISO: string;
}): {
  scopeAssessment: ChangeRequestScopeAssessment;
  isIncludedInAgreement: boolean;
  statusLabel: string;
  chargeStatus: DerivedChargeStatus | 'not_billed' | 'included';
  linkedCharge: Charge | null;
  canCreateOrLinkCharge: boolean;
  expectedAmountMinor: number;
  currency: CurrencyCode;
  duplicatePreventionSource?:
    | 'quote_conversion'
    | 'service_charge'
    | 'change_request_charge';
} {
  const {
    request,
    linkedQuote,
    existingCharges,
    existingServices = [],
    referenceDateISO,
  } = params;

  const proposal = request.approvedProposalSnapshot || request.currentProposal;
  const scopeAssessment: ChangeRequestScopeAssessment =
    proposal?.scopeAssessment || request.scopeAssessment || 'not_assessed';

  if (scopeAssessment === 'included_in_agreement') {
    return {
      scopeAssessment: 'included_in_agreement',
      isIncludedInAgreement: true,
      statusLabel: 'Included in existing agreement',
      chargeStatus: 'included',
      linkedCharge: null,
      canCreateOrLinkCharge: false,
      expectedAmountMinor: 0,
      currency: proposal?.currency || linkedQuote?.currency || 'EUR',
    };
  }

  const quoteId = proposal?.linkedQuoteId || request.linkedQuoteId || linkedQuote?.id || '';
  const deterministicCrChargeId = `chg_cr_${request.id}`
    .replace(/[^a-zA-Z0-9_\-]/g, '')
    .slice(0, 120);
  const deterministicQconvChargeId = quoteId
    ? `chg_qconv_${quoteId}`.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 120)
    : '';
  const linkedServiceIds = request.execution?.linkedServiceIds || [];

  const nonVoidWorkspaceCharges = existingCharges.filter(
    (c) =>
      !c.isVoid &&
      c.workspaceId === request.workspaceId &&
      c.clientId === request.clientId
  );

  let matchedCharge: Charge | null = null;
  let duplicatePreventionSource:
    | 'quote_conversion'
    | 'service_charge'
    | 'change_request_charge'
    | undefined;

  // 1. Direct change-request charge
  matchedCharge =
    nonVoidWorkspaceCharges.find(
      (c) =>
        (request.execution?.linkedChargeId && c.id === request.execution.linkedChargeId) ||
        c.id === deterministicCrChargeId ||
        (c.sourceType === 'additional_work' && c.sourceId === request.id)
    ) || null;
  if (matchedCharge) {
    duplicatePreventionSource = matchedCharge.id.startsWith('chg_qconv_')
      ? 'quote_conversion'
      : matchedCharge.id.startsWith('chg_srv_')
        ? 'service_charge'
        : 'change_request_charge';
  }

  // 2. Quote conversion initial charge
  if (!matchedCharge && quoteId) {
    matchedCharge =
      nonVoidWorkspaceCharges.find(
        (c) =>
          c.id === deterministicQconvChargeId ||
          (linkedQuote?.conversion?.initialChargeId &&
            c.id === linkedQuote.conversion.initialChargeId) ||
          c.quoteId === quoteId
      ) || null;
    if (matchedCharge) {
      duplicatePreventionSource = 'quote_conversion';
    }
  }

  // 3. Linked one-time service charge
  if (!matchedCharge && linkedServiceIds.length > 0) {
    const oneTimeServiceIds = existingServices
      .filter(
        (s) =>
          linkedServiceIds.includes(s.id) && resolveServiceBillingType(s) === 'one_time'
      )
      .map((s) => s.id);
    const candidateIds = oneTimeServiceIds.length > 0 ? oneTimeServiceIds : linkedServiceIds;
    matchedCharge =
      nonVoidWorkspaceCharges.find(
        (c) =>
          (c.serviceId && candidateIds.includes(c.serviceId)) ||
          Boolean(
            c.coveredServiceIds &&
              c.coveredServiceIds.some((sid) => candidateIds.includes(sid))
          )
      ) || null;
    if (matchedCharge) {
      duplicatePreventionSource = 'service_charge';
    }
  }

  const expectedAmountMinor =
    proposal?.oneTimeTotalMinor ??
    linkedQuote?.oneTimeTotalMinor ??
    0;
  const currency: CurrencyCode =
    matchedCharge?.currency ||
    proposal?.currency ||
    linkedQuote?.currency ||
    'EUR';

  if (matchedCharge) {
    const chargeStatus = deriveChargeStatus(matchedCharge, referenceDateISO);
    const statusLabelMap: Record<DerivedChargeStatus, string> = {
      unpaid: 'Billed — Unpaid',
      partially_paid: 'Partially paid',
      paid: 'Paid',
      overdue: 'Overdue',
      void: 'Void',
    };
    return {
      scopeAssessment,
      isIncludedInAgreement: false,
      statusLabel: statusLabelMap[chargeStatus] || 'Billed',
      chargeStatus,
      linkedCharge: matchedCharge,
      canCreateOrLinkCharge: false,
      expectedAmountMinor: matchedCharge.amountMinor,
      currency,
      duplicatePreventionSource,
    };
  }

  const workflow = resolveChangeWorkflowState(request);
  const isApprovedOrLater =
    workflow === 'approved' || workflow === 'in_progress' || workflow === 'completed';

  return {
    scopeAssessment,
    isIncludedInAgreement: false,
    statusLabel: scopeAssessment === 'additional_billable_work' ? 'Not billed yet' : 'Not assessed',
    chargeStatus: 'not_billed',
    linkedCharge: null,
    canCreateOrLinkCharge:
      scopeAssessment === 'additional_billable_work' &&
      isApprovedOrLater &&
      expectedAmountMinor > 0,
    expectedAmountMinor,
    currency,
  };
}

/**
 * Creates or links an explicit Charge for an approved billable Change Request.
 * - Rejects included work (`included_in_agreement`) or unapproved change requests.
 * - If a non-void charge already exists for this change request, its linked quote conversion, or its
 *   linked one-time service, links to that existing charge idempotently without creating a duplicate charge.
 */
export function prepareChangeRequestCharge(params: {
  request: SupportRequest;
  project: Project;
  linkedQuote?: Quote | null;
  existingCharges: Charge[];
  existingServices?: Service[];
  actorUid: string;
  actorName?: string;
  nowISO: string;
  issueDateISO: string;
  dueDateISO: string;
  description?: string;
  externalInvoiceRef?: string;
  amountMinor?: number;
}): {
  alreadyExists: boolean;
  existingCharge: Charge | null;
  chargeRecord: Charge;
  updatedRequest: SupportRequest;
  servicesToLinkChargeId: string[];
  updatedQuoteConversion?: QuoteConversionRecord;
} {
  const {
    request,
    project,
    linkedQuote,
    existingCharges,
    existingServices = [],
    actorUid,
    actorName = 'Studio Member',
    nowISO,
    issueDateISO,
    dueDateISO,
    description,
    externalInvoiceRef = '',
    amountMinor,
  } = params;

  if (resolveRequestType(request) !== 'change_request') {
    throw new Error('Only Project Change Requests support change-request billing.');
  }
  assertCrossWorkspaceIntegrity(request.workspaceId, [project]);
  if (request.clientId !== project.clientId || request.projectId !== project.id) {
    throw new Error('Project does not match the Change Request project.');
  }

  const proposal = request.approvedProposalSnapshot || request.currentProposal;
  const scopeAssessment =
    proposal?.scopeAssessment || request.scopeAssessment || 'not_assessed';

  if (scopeAssessment === 'included_in_agreement') {
    throw new Error(
      'This Change Request is classified as "Included in existing agreement" and does not create a charge.'
    );
  }
  if (scopeAssessment !== 'additional_billable_work') {
    throw new Error('Complete the scope assessment as Additional billable work before billing.');
  }

  const workflow = resolveChangeWorkflowState(request);
  if (workflow !== 'approved' && workflow !== 'in_progress' && workflow !== 'completed') {
    throw new Error('Change Request must be approved before creating or linking a charge.');
  }

  const billingSummary = deriveChangeRequestBillingSummary({
    request,
    linkedQuote,
    existingCharges,
    existingServices,
    referenceDateISO: issueDateISO,
  });

  const linkedOneTimeServiceIds = existingServices
    .filter(
      (s) =>
        (request.execution?.linkedServiceIds || []).includes(s.id) &&
        resolveServiceBillingType(s) === 'one_time'
    )
    .map((s) => s.id);

  if (billingSummary.linkedCharge) {
    const existingCharge = billingSummary.linkedCharge;
    const updatedExecution: ChangeRequestExecutionRecord = {
      appliedAt: request.execution?.appliedAt || nowISO,
      appliedByUid: request.execution?.appliedByUid || actorUid,
      appliedByName: (request.execution?.appliedByName || actorName).trim().slice(0, 120),
      linkedTaskIds: request.execution?.linkedTaskIds || [],
      linkedServiceIds: request.execution?.linkedServiceIds || [],
      linkedChargeId: existingCharge.id,
      targetDateApplied: Boolean(request.execution?.targetDateApplied),
      appliedProjectTargetDate: request.execution?.appliedProjectTargetDate || '',
      ...(request.execution?.budgetMinutesApplied !== undefined
        ? { budgetMinutesApplied: request.execution.budgetMinutesApplied }
        : {}),
      ...(request.execution?.appliedAdditionalBudgetMinutes !== undefined
        ? { appliedAdditionalBudgetMinutes: request.execution.appliedAdditionalBudgetMinutes }
        : {}),
      ...(request.execution?.appliedProjectBudgetRevisionNumber !== undefined
        ? {
            appliedProjectBudgetRevisionNumber:
              request.execution.appliedProjectBudgetRevisionNumber,
          }
        : {}),
      notes: request.execution?.notes || '',
    };

    return {
      alreadyExists: true,
      existingCharge,
      chargeRecord: existingCharge,
      updatedRequest: {
        ...request,
        execution: updatedExecution,
        updatedAt: nowISO,
      },
      servicesToLinkChargeId: linkedOneTimeServiceIds,
    };
  }

  const resolvedAmountMinor =
    amountMinor !== undefined
      ? Math.trunc(amountMinor)
      : billingSummary.expectedAmountMinor;

  if (!Number.isInteger(resolvedAmountMinor) || resolvedAmountMinor <= 0) {
    throw new Error('Charge amount must be a positive integer minor unit.');
  }

  const deterministicChargeId = `chg_cr_${request.id}`
    .replace(/[^a-zA-Z0-9_\-]/g, '')
    .slice(0, 120);

  const quoteId = proposal?.linkedQuoteId || request.linkedQuoteId || linkedQuote?.id || '';
  const cleanDescription = (
    description?.trim() ||
    `${project.name} — Additional work (${request.requestNumber}: ${request.subject})`
  )
    .trim()
    .slice(0, 240);

  const chargeRecord: Charge = {
    id: deterministicChargeId,
    workspaceId: request.workspaceId,
    clientId: request.clientId,
    sourceType: 'additional_work',
    sourceId: request.id,
    projectId: project.id,
    ...(quoteId ? { quoteId } : {}),
    ...(linkedOneTimeServiceIds.length === 1 ? { serviceId: linkedOneTimeServiceIds[0] } : {}),
    ...(linkedOneTimeServiceIds.length > 0 ? { coveredServiceIds: linkedOneTimeServiceIds } : {}),
    description: cleanDescription,
    issueDate: issueDateISO.slice(0, 20),
    dueDate: dueDateISO.slice(0, 20),
    currency: billingSummary.currency,
    amountMinor: resolvedAmountMinor,
    paidMinor: 0,
    remainingMinor: resolvedAmountMinor,
    isVoid: false,
    voidReason: '',
    externalInvoiceRef: externalInvoiceRef.trim().slice(0, 120),
    isDemo: Boolean(request.isDemo),
    createdBy: actorUid,
    createdAt: nowISO,
    updatedAt: nowISO,
  };

  const updatedExecution: ChangeRequestExecutionRecord = {
    appliedAt: request.execution?.appliedAt || nowISO,
    appliedByUid: request.execution?.appliedByUid || actorUid,
    appliedByName: (request.execution?.appliedByName || actorName).trim().slice(0, 120),
    linkedTaskIds: request.execution?.linkedTaskIds || [],
    linkedServiceIds: request.execution?.linkedServiceIds || [],
    linkedChargeId: chargeRecord.id,
    targetDateApplied: Boolean(request.execution?.targetDateApplied),
    appliedProjectTargetDate: request.execution?.appliedProjectTargetDate || '',
    ...(request.execution?.budgetMinutesApplied !== undefined
      ? { budgetMinutesApplied: request.execution.budgetMinutesApplied }
      : {}),
    ...(request.execution?.appliedAdditionalBudgetMinutes !== undefined
      ? { appliedAdditionalBudgetMinutes: request.execution.appliedAdditionalBudgetMinutes }
      : {}),
    ...(request.execution?.appliedProjectBudgetRevisionNumber !== undefined
      ? {
          appliedProjectBudgetRevisionNumber:
            request.execution.appliedProjectBudgetRevisionNumber,
        }
      : {}),
    notes: request.execution?.notes || '',
  };

  const updatedQuoteConversion: QuoteConversionRecord | undefined =
    linkedQuote && linkedQuote.status === 'accepted'
      ? {
          convertedAt: linkedQuote.conversion?.convertedAt || nowISO,
          convertedBy: linkedQuote.conversion?.convertedBy || actorUid,
          convertedByName: (linkedQuote.conversion?.convertedByName || actorName)
            .trim()
            .slice(0, 120),
          projectId: linkedQuote.conversion?.projectId || project.id,
          projectMode: linkedQuote.conversion?.projectMode || 'linked',
          serviceIds: linkedQuote.conversion?.serviceIds || updatedExecution.linkedServiceIds,
          initialChargeId: chargeRecord.id,
        }
      : undefined;

  return {
    alreadyExists: false,
    existingCharge: null,
    chargeRecord,
    updatedRequest: {
      ...request,
      execution: updatedExecution,
      updatedAt: nowISO,
    },
    servicesToLinkChargeId: linkedOneTimeServiceIds,
    updatedQuoteConversion,
  };
}

// ============================================================================
// Time Tracking, Project Budgets, Service Effort & Internal Labor Costs
// ============================================================================

export const DEFAULT_PROJECT_BUDGET_WARNING_THRESHOLD_PERCENT = 80;
export const LONG_RUNNING_TIMER_THRESHOLD_MINUTES = 480; // 8 hours
export const MAX_MANUAL_TIME_ENTRY_MINUTES = 1440; // 24 hours per single entry

/**
 * Formats integer minutes into a concise, human-readable duration string (e.g. "2h 15m", "3h", "45m").
 * Never suffers from floating-point rounding drift.
 */
export function formatDurationMinutes(
  minutes: number | null | undefined,
  options?: {
    emptyLabel?: string;
    showZeroAsHours?: boolean;
  }
): string {
  if (minutes === null || minutes === undefined || !Number.isFinite(minutes)) {
    return options?.emptyLabel ?? 'Not set';
  }
  const clean = Math.trunc(minutes);
  const isNegative = clean < 0;
  const abs = Math.abs(clean);
  if (abs === 0) {
    return options?.showZeroAsHours ? '0h' : '0m';
  }
  const hrs = Math.floor(abs / 60);
  const mins = abs % 60;
  const prefix = isNegative ? '-' : '';
  if (hrs > 0 && mins > 0) {
    return `${prefix}${hrs}h ${mins}m`;
  }
  if (hrs > 0) {
    return `${prefix}${hrs}h`;
  }
  return `${prefix}${mins}m`;
}

/**
 * Formats integer minutes into a decimal hour string (e.g. 90 -> "1.5h", 120 -> "2h").
 */
export function formatHoursDecimal(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined || !Number.isFinite(minutes)) {
    return 'Not set';
  }
  const hours = minutes / 60;
  const rounded = Math.round(hours * 100) / 100;
  return `${rounded}h`;
}

/**
 * Parses a duration input (hours/minutes object, "1h 30m", "1:30", "1.5", or integer minutes)
 * into integer minutes without floating-point precision drift.
 */
export function parseDurationInputToMinutes(
  input:
    | string
    | number
    | {
        hours?: string | number;
        minutes?: string | number;
      },
  options?: {
    allowZero?: boolean;
    maxMinutes?: number;
  }
): {
  valid: boolean;
  minutes: number;
  error?: string;
} {
  const allowZero = Boolean(options?.allowZero);
  const maxMinutes = options?.maxMinutes ?? MAX_MANUAL_TIME_ENTRY_MINUTES;

  let computedMinutes = NaN;

  if (typeof input === 'number') {
    if (Number.isFinite(input)) {
      computedMinutes = Math.round(input);
    }
  } else if (typeof input === 'object' && input !== null) {
    const rawHours = String(input.hours ?? '').trim();
    const rawMinutes = String(input.minutes ?? '').trim();
    if (!rawHours && !rawMinutes) {
      return {
        valid: false,
        minutes: 0,
        error: 'Enter a duration in hours and/or minutes.',
      };
    }
    const parsedH = rawHours ? Number(rawHours) : 0;
    const parsedM = rawMinutes ? Number(rawMinutes) : 0;
    if (!Number.isFinite(parsedH) || !Number.isFinite(parsedM) || parsedH < 0 || parsedM < 0) {
      return {
        valid: false,
        minutes: 0,
        error: 'Duration hours and minutes must be non-negative numbers.',
      };
    }
    computedMinutes = Math.round(parsedH * 60 + parsedM);
  } else if (typeof input === 'string') {
    const raw = input.trim().toLowerCase();
    if (!raw) {
      return {
        valid: false,
        minutes: 0,
        error: 'Enter a valid duration.',
      };
    }

    // Match "1h 30m", "2h", "45m"
    const hmRegex = /^(?:(\d+(?:\.\d+)?)\s*h(?:ours?|rs?)?)?\s*(?:(\d+)\s*m(?:in(?:ute)?s?)?)?$/;
    const colonRegex = /^(\d+):(\d{1,2})$/;

    if (colonRegex.test(raw)) {
      const m = raw.match(colonRegex)!;
      const hrs = parseInt(m[1], 10);
      const mins = parseInt(m[2], 10);
      if (mins >= 60) {
        return {
          valid: false,
          minutes: 0,
          error: 'Minutes after colon must be between 00 and 59.',
        };
      }
      computedMinutes = hrs * 60 + mins;
    } else if ((raw.includes('h') || raw.includes('m')) && hmRegex.test(raw)) {
      const m = raw.match(hmRegex)!;
      const hrs = m[1] ? parseFloat(m[1]) : 0;
      const mins = m[2] ? parseInt(m[2], 10) : 0;
      computedMinutes = Math.round(hrs * 60 + mins);
    } else if (/^\d+(\.\d+)?$/.test(raw)) {
      // Plain integer or decimal: if decimal (e.g. "1.5"), interpret as hours; if integer, interpret as minutes
      if (raw.includes('.')) {
        computedMinutes = Math.round(parseFloat(raw) * 60);
      } else {
        computedMinutes = parseInt(raw, 10);
      }
    }
  }

  if (!Number.isInteger(computedMinutes) || Number.isNaN(computedMinutes)) {
    return {
      valid: false,
      minutes: 0,
      error: 'Enter a valid duration (for example "1h 30m", "1:30", or minutes).',
    };
  }

  if (allowZero ? computedMinutes < 0 : computedMinutes <= 0) {
    return {
      valid: false,
      minutes: 0,
      error: allowZero
        ? 'Duration cannot be negative.'
        : 'Duration must be greater than 0 minutes.',
    };
  }

  if (computedMinutes > maxMinutes) {
    return {
      valid: false,
      minutes: computedMinutes,
      error: `Duration cannot exceed ${formatDurationMinutes(maxMinutes)}.`,
    };
  }

  return {
    valid: true,
    minutes: computedMinutes,
  };
}

export function formatTimeEntryClassificationLabel(
  classification: TimeEntryClassification
): string {
  switch (classification) {
    case 'included':
      return 'Included';
    case 'additional_billable':
      return 'Additional billable';
    case 'internal':
      return 'Internal';
    default:
      return 'Included';
  }
}

export interface ServiceCoveragePeriodDescriptor {
  periodKey: string;
  coverageStart: string;
  coverageEnd: string;
  label: string;
  isCurrentPeriod: boolean;
  allowanceMinutes: number | null;
  allowanceState: 'not_configured' | 'zero_included' | 'configured' | 'not_applicable';
  sellingPriceMinor: number;
  directCostMinor: number | null;
  currency: CurrencyCode;
  renewalId?: string;
  chargeId?: string;
}

/**
 * Builds the ordered list of coverage periods for a recurring service using its current coverage window
 * and historical RenewalRecord snapshots.
 * - Preserves historical `includedMinutesSnapshot` per period so future allowance edits do not rewrite past periods.
 * - Clearly distinguishes `null` ("No allowance configured"), `0` ("0h included"), and `> 0` ("Xh included").
 */
export function buildServiceCoveragePeriods(
  service: Service,
  renewals: RenewalRecord[] = []
): ServiceCoveragePeriodDescriptor[] {
  if (resolveServiceBillingType(service) === 'one_time') {
    return [];
  }

  const resolveAllowanceState = (
    mins: number | null | undefined
  ): 'not_configured' | 'zero_included' | 'configured' => {
    if (mins === null || mins === undefined) return 'not_configured';
    if (mins === 0) return 'zero_included';
    return 'configured';
  };

  const serviceRenewals = renewals
    .filter((r) => r.serviceId === service.id && r.outcome === 'renewed')
    .sort((a, b) => b.coverageStart.localeCompare(a.coverageStart));

  const periodsByKey = new Map<string, ServiceCoveragePeriodDescriptor>();

  const currentStart = (service.coverageStartDate || service.startDate || '').trim();
  const currentEnd = (
    service.coverageEndDate ||
    service.nextRenewalDate ||
    (currentStart ? addCalendarInterval(currentStart, service.billingInterval) : '')
  ).trim();

  const currentPeriodKey =
    currentStart && currentEnd
      ? computeRenewalPeriodKey(service.id, currentStart, currentEnd)
      : '';

  if (currentStart && currentEnd && currentPeriodKey) {
    const currentAllowance =
      service.currentPeriodIncludedMinutesSnapshot !== undefined
        ? service.currentPeriodIncludedMinutesSnapshot
        : service.includedMinutesPerPeriod !== undefined
          ? service.includedMinutesPerPeriod
          : null;

    periodsByKey.set(currentPeriodKey, {
      periodKey: currentPeriodKey,
      coverageStart: currentStart,
      coverageEnd: currentEnd,
      label: `Current period (${currentStart} → ${currentEnd})`,
      isCurrentPeriod: true,
      allowanceMinutes: currentAllowance,
      allowanceState: resolveAllowanceState(currentAllowance),
      sellingPriceMinor: service.sellingPriceMinor,
      directCostMinor: service.directCostMinor,
      currency: service.currency,
      chargeId: service.linkedChargeId || undefined,
    });
  }

  for (const ren of serviceRenewals) {
    const pKey =
      ren.periodKey || computeRenewalPeriodKey(service.id, ren.coverageStart, ren.coverageEnd);
    const isCurrent = pKey === currentPeriodKey;
    const existing = periodsByKey.get(pKey);

    const historicalAllowance =
      ren.includedMinutesSnapshot !== undefined
        ? ren.includedMinutesSnapshot
        : isCurrent
          ? existing?.allowanceMinutes ?? (service.includedMinutesPerPeriod ?? null)
          : null;

    periodsByKey.set(pKey, {
      periodKey: pKey,
      coverageStart: ren.coverageStart,
      coverageEnd: ren.coverageEnd,
      label: isCurrent
        ? `Current period (${ren.coverageStart} → ${ren.coverageEnd})`
        : `${ren.coverageStart} → ${ren.coverageEnd}`,
      isCurrentPeriod: isCurrent,
      allowanceMinutes: historicalAllowance,
      allowanceState: resolveAllowanceState(historicalAllowance),
      sellingPriceMinor: ren.sellingPriceMinor,
      directCostMinor: ren.directCostMinor,
      currency: ren.currency,
      renewalId: ren.id,
      chargeId: ren.chargeId || existing?.chargeId,
    });
  }

  return Array.from(periodsByKey.values()).sort((a, b) =>
    b.coverageStart.localeCompare(a.coverageStart)
  );
}

/**
 * Resolves the matching `servicePeriodKey` for a recurring service on a given `workDate` (`YYYY-MM-DD`).
 */
export function resolveServicePeriodKeyForWorkDate(
  service: Service,
  renewals: RenewalRecord[],
  workDateISO: string
): string {
  if (resolveServiceBillingType(service) === 'one_time') {
    return '';
  }
  const cleanDate = (workDateISO || '').trim().slice(0, 10);
  const periods = buildServiceCoveragePeriods(service, renewals);
  if (periods.length === 0) return '';

  // Find period where coverageStart <= workDate <= coverageEnd
  const matched = periods.find(
    (p) => cleanDate >= p.coverageStart && cleanDate <= p.coverageEnd
  );
  if (matched) {
    return matched.periodKey;
  }

  // Fallback to current period if workDate is near current period
  const current = periods.find((p) => p.isCurrentPeriod);
  return current ? current.periodKey : periods[0].periodKey;
}

export interface TimeEntryContextValidationInput {
  workspaceId: string;
  clientId?: string;
  projectId?: string;
  taskId?: string;
  requestId?: string;
  changeRequestId?: string;
  serviceId?: string;
  servicePeriodKey?: string;
  workDate: string;
  projects?: Project[];
  tasks?: Task[];
  requests?: SupportRequest[];
  services?: Service[];
  renewals?: RenewalRecord[];
}

export interface ResolvedTimeEntryContext {
  valid: boolean;
  error?: string;
  clientId: string;
  projectId: string;
  taskId: string;
  requestId: string;
  changeRequestId: string;
  serviceId: string;
  servicePeriodKey: string;
}

/**
 * Validates and resolves the work context for a TimeEntry or ActiveWorkspaceTimer.
 * - Requires at least one valid work context (`projectId`, `taskId`, `requestId`, `changeRequestId`, or `serviceId`).
 * - Verifies that all referenced records belong to `workspaceId` and resolve to the exact same `clientId`.
 * - Automatically links `changeRequestId` and `projectId` when `requestId` is a Change Request.
 * - Never infers that project hours belong to a recurring service unless `serviceId` is explicitly linked
 *   (or inherited from the explicitly linked task/request).
 */
export function resolveAndValidateTimeEntryContext(
  input: TimeEntryContextValidationInput
): ResolvedTimeEntryContext {
  const {
    workspaceId,
    workDate,
    projects = [],
    tasks = [],
    requests = [],
    services = [],
    renewals = [],
  } = input;

  let clientId = (input.clientId || '').trim();
  let projectId = (input.projectId || '').trim();
  const taskId = (input.taskId || '').trim();
  let requestId = (input.requestId || '').trim();
  let changeRequestId = (input.changeRequestId || '').trim();
  let serviceId = (input.serviceId || '').trim();
  let servicePeriodKey = (input.servicePeriodKey || '').trim();

  if (!projectId && !taskId && !requestId && !changeRequestId && !serviceId) {
    return {
      valid: false,
      error:
        'A time entry requires at least one work context (Project, Task, Request, Change Request, or Service).',
      clientId: '',
      projectId: '',
      taskId: '',
      requestId: '',
      changeRequestId: '',
      serviceId: '',
      servicePeriodKey: '',
    };
  }

  const clientIds = new Set<string>();
  if (clientId) clientIds.add(clientId);

  // 1. Validate Task if provided
  let matchedTask: Task | undefined;
  if (taskId) {
    matchedTask = tasks.find((t) => t.id === taskId);
    if (!matchedTask) {
      return {
        valid: false,
        error: 'The selected task could not be found.',
        clientId: '',
        projectId: '',
        taskId: '',
        requestId: '',
        changeRequestId: '',
        serviceId: '',
        servicePeriodKey: '',
      };
    }
    if (matchedTask.workspaceId !== workspaceId) {
      return {
        valid: false,
        error: 'Cross-workspace task link is not allowed.',
        clientId: '',
        projectId: '',
        taskId: '',
        requestId: '',
        changeRequestId: '',
        serviceId: '',
        servicePeriodKey: '',
      };
    }
    clientIds.add(matchedTask.clientId);
    if (matchedTask.projectId) {
      if (projectId && projectId !== matchedTask.projectId) {
        return {
          valid: false,
          error: 'Selected task belongs to a different project.',
          clientId: '',
          projectId: '',
          taskId: '',
          requestId: '',
          changeRequestId: '',
          serviceId: '',
          servicePeriodKey: '',
        };
      }
      projectId = matchedTask.projectId;
    }
    if (matchedTask.serviceId && !serviceId) {
      serviceId = matchedTask.serviceId;
    }
  }

  // 2. Validate Request / Change Request if provided
  const effectiveRequestId = requestId || changeRequestId;
  if (effectiveRequestId) {
    const matchedReq = requests.find((r) => r.id === effectiveRequestId);
    if (!matchedReq) {
      return {
        valid: false,
        error: 'The selected request could not be found.',
        clientId: '',
        projectId: '',
        taskId: '',
        requestId: '',
        changeRequestId: '',
        serviceId: '',
        servicePeriodKey: '',
      };
    }
    if (matchedReq.workspaceId !== workspaceId) {
      return {
        valid: false,
        error: 'Cross-workspace request link is not allowed.',
        clientId: '',
        projectId: '',
        taskId: '',
        requestId: '',
        changeRequestId: '',
        serviceId: '',
        servicePeriodKey: '',
      };
    }
    clientIds.add(matchedReq.clientId);
    requestId = matchedReq.id;

    if (resolveRequestType(matchedReq) === 'change_request') {
      changeRequestId = matchedReq.id;
      if (matchedReq.projectId) {
        if (projectId && projectId !== matchedReq.projectId) {
          return {
            valid: false,
            error: 'Change Request belongs to a different project than the selected project.',
            clientId: '',
            projectId: '',
            taskId: '',
            requestId: '',
            changeRequestId: '',
            serviceId: '',
            servicePeriodKey: '',
          };
        }
        projectId = matchedReq.projectId;
      }
    } else if (changeRequestId && changeRequestId === matchedReq.id) {
      return {
        valid: false,
        error: 'The referenced Change Request is an ordinary support request, not a Change Request.',
        clientId: '',
        projectId: '',
        taskId: '',
        requestId: '',
        changeRequestId: '',
        serviceId: '',
        servicePeriodKey: '',
      };
    }

    if (matchedReq.projectId && !projectId) {
      projectId = matchedReq.projectId;
    }
    if (matchedReq.serviceId && !serviceId) {
      serviceId = matchedReq.serviceId;
    }
  }

  // If both requestId and a separate changeRequestId were passed, validate changeRequestId too
  if (changeRequestId && changeRequestId !== requestId) {
    const matchedCr = requests.find((r) => r.id === changeRequestId);
    if (!matchedCr || resolveRequestType(matchedCr) !== 'change_request') {
      return {
        valid: false,
        error: 'The selected Change Request could not be found.',
        clientId: '',
        projectId: '',
        taskId: '',
        requestId: '',
        changeRequestId: '',
        serviceId: '',
        servicePeriodKey: '',
      };
    }
    if (matchedCr.workspaceId !== workspaceId) {
      return {
        valid: false,
        error: 'Cross-workspace Change Request link is not allowed.',
        clientId: '',
        projectId: '',
        taskId: '',
        requestId: '',
        changeRequestId: '',
        serviceId: '',
        servicePeriodKey: '',
      };
    }
    clientIds.add(matchedCr.clientId);
    if (matchedCr.projectId) {
      if (projectId && projectId !== matchedCr.projectId) {
        return {
          valid: false,
          error: 'Change Request belongs to a different project.',
          clientId: '',
          projectId: '',
          taskId: '',
          requestId: '',
          changeRequestId: '',
          serviceId: '',
          servicePeriodKey: '',
        };
      }
      projectId = matchedCr.projectId;
    }
  }

  // 3. Validate Project if provided or inherited
  if (projectId) {
    const matchedProject = projects.find((p) => p.id === projectId);
    if (!matchedProject) {
      return {
        valid: false,
        error: 'The selected project could not be found.',
        clientId: '',
        projectId: '',
        taskId: '',
        requestId: '',
        changeRequestId: '',
        serviceId: '',
        servicePeriodKey: '',
      };
    }
    if (matchedProject.workspaceId !== workspaceId) {
      return {
        valid: false,
        error: 'Cross-workspace project link is not allowed.',
        clientId: '',
        projectId: '',
        taskId: '',
        requestId: '',
        changeRequestId: '',
        serviceId: '',
        servicePeriodKey: '',
      };
    }
    clientIds.add(matchedProject.clientId);
  }

  // 4. Validate Service if explicitly provided or inherited from task/request
  if (serviceId) {
    const matchedService = services.find((s) => s.id === serviceId);
    if (!matchedService) {
      return {
        valid: false,
        error: 'The selected service could not be found.',
        clientId: '',
        projectId: '',
        taskId: '',
        requestId: '',
        changeRequestId: '',
        serviceId: '',
        servicePeriodKey: '',
      };
    }
    if (matchedService.workspaceId !== workspaceId) {
      return {
        valid: false,
        error: 'Cross-workspace service link is not allowed.',
        clientId: '',
        projectId: '',
        taskId: '',
        requestId: '',
        changeRequestId: '',
        serviceId: '',
        servicePeriodKey: '',
      };
    }
    clientIds.add(matchedService.clientId);

    if (resolveServiceBillingType(matchedService) === 'recurring') {
      if (!servicePeriodKey) {
        servicePeriodKey = resolveServicePeriodKeyForWorkDate(
          matchedService,
          renewals,
          workDate
        );
      }
    } else {
      servicePeriodKey = '';
    }
  } else {
    servicePeriodKey = '';
  }

  if (clientIds.size === 0) {
    return {
      valid: false,
      error: 'Could not resolve a client for this time entry context.',
      clientId: '',
      projectId: '',
      taskId: '',
      requestId: '',
      changeRequestId: '',
      serviceId: '',
      servicePeriodKey: '',
    };
  }

  if (clientIds.size > 1) {
    return {
      valid: false,
      error:
        'Cross-client link mismatch: all linked Project, Task, Request, and Service records on a time entry must belong to the same client.',
      clientId: '',
      projectId: '',
      taskId: '',
      requestId: '',
      changeRequestId: '',
      serviceId: '',
      servicePeriodKey: '',
    };
  }

  clientId = Array.from(clientIds)[0];

  return {
    valid: true,
    clientId,
    projectId,
    taskId,
    requestId,
    changeRequestId,
    serviceId,
    servicePeriodKey,
  };
}

/**
 * Validates and prepares a new `TimeEntry` record.
 * - Enforces integer minutes (`durationMinutes > 0`).
 * - Validates workspace and client consistency across all linked contexts.
 * - Never automatically creates a Charge, Payment, Quote, or Service.
 */
export function validateAndPrepareTimeEntry(params: {
  id?: string;
  workspaceId: string;
  userId: string;
  userDisplayName: string;
  workDate: string;
  durationMinutes: number;
  description: string;
  classification?: TimeEntryClassification;
  clientId?: string;
  projectId?: string;
  taskId?: string;
  requestId?: string;
  changeRequestId?: string;
  serviceId?: string;
  servicePeriodKey?: string;
  timerSessionId?: string;
  startedAt?: string;
  stoppedAt?: string;
  isDemo?: boolean;
  actorUid: string;
  nowISO: string;
  maxMinutes?: number;
  projects?: Project[];
  tasks?: Task[];
  requests?: SupportRequest[];
  services?: Service[];
  renewals?: RenewalRecord[];
}): {
  valid: boolean;
  error?: string;
  timeEntry?: TimeEntry;
} {
  const {
    id,
    workspaceId,
    userId,
    userDisplayName,
    workDate,
    durationMinutes,
    description,
    classification = 'included',
    timerSessionId = '',
    startedAt = '',
    stoppedAt = '',
    isDemo = false,
    actorUid,
    nowISO,
    maxMinutes = MAX_MANUAL_TIME_ENTRY_MINUTES,
    projects = [],
    tasks = [],
    requests = [],
    services = [],
    renewals = [],
  } = params;

  if (!workspaceId || !userId || !actorUid) {
    return { valid: false, error: 'Workspace and contributor user ID are required.' };
  }

  const cleanDate = (workDate || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
    return { valid: false, error: 'Enter a valid work date (YYYY-MM-DD).' };
  }

  if (!Number.isInteger(durationMinutes) || durationMinutes <= 0) {
    return {
      valid: false,
      error: 'Duration must be a positive integer number of minutes.',
    };
  }
  if (durationMinutes > maxMinutes) {
    return {
      valid: false,
      error: `Single time entry duration cannot exceed ${formatDurationMinutes(maxMinutes)}.`,
    };
  }

  const cleanDescription = (description || '').trim().slice(0, 2000);
  if (!cleanDescription) {
    return {
      valid: false,
      error: 'Enter a brief description of the work performed.',
    };
  }

  const allowedClassifications: TimeEntryClassification[] = [
    'included',
    'additional_billable',
    'internal',
  ];
  if (!allowedClassifications.includes(classification)) {
    return {
      valid: false,
      error: 'Select a valid time classification (Included, Additional billable, or Internal).',
    };
  }

  const contextResult = resolveAndValidateTimeEntryContext({
    workspaceId,
    clientId: params.clientId,
    projectId: params.projectId,
    taskId: params.taskId,
    requestId: params.requestId,
    changeRequestId: params.changeRequestId,
    serviceId: params.serviceId,
    servicePeriodKey: params.servicePeriodKey,
    workDate: cleanDate,
    projects,
    tasks,
    requests,
    services,
    renewals,
  });

  if (!contextResult.valid) {
    return {
      valid: false,
      error: contextResult.error,
    };
  }

  const entryId = (
    id ||
    (timerSessionId
      ? `te_timer_${timerSessionId}`.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 120)
      : `te_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`)
  ).slice(0, 120);

  const timeEntry: TimeEntry = {
    id: entryId,
    workspaceId,
    clientId: contextResult.clientId,
    userId,
    userDisplayName: (userDisplayName || 'Studio Member').trim().slice(0, 120),
    workDate: cleanDate,
    durationMinutes,
    description: cleanDescription,
    classification,
    projectId: contextResult.projectId,
    taskId: contextResult.taskId,
    requestId: contextResult.requestId,
    changeRequestId: contextResult.changeRequestId,
    serviceId: contextResult.serviceId,
    servicePeriodKey: contextResult.servicePeriodKey,
    ...(timerSessionId ? { timerSessionId: timerSessionId.slice(0, 128) } : {}),
    ...(startedAt ? { startedAt: startedAt.slice(0, 64) } : {}),
    ...(stoppedAt ? { stoppedAt: stoppedAt.slice(0, 64) } : {}),
    revisionNumber: 1,
    revisionHistory: [],
    isDemo: Boolean(isDemo),
    createdBy: actorUid,
    updatedBy: actorUid,
    createdAt: nowISO,
    updatedAt: nowISO,
  };

  return {
    valid: true,
    timeEntry,
  };
}

/**
 * Prepares a revision/correction to an existing `TimeEntry`, recording an immutable
 * `TimeEntryRevisionRecord` in `revisionHistory` and incrementing `revisionNumber`.
 */
export function prepareTimeEntryUpdate(params: {
  existingEntry: TimeEntry;
  userId?: string;
  userDisplayName?: string;
  workDate?: string;
  durationMinutes?: number;
  description?: string;
  classification?: TimeEntryClassification;
  projectId?: string;
  taskId?: string;
  requestId?: string;
  changeRequestId?: string;
  serviceId?: string;
  servicePeriodKey?: string;
  reason?: string;
  actorUid: string;
  actorName: string;
  nowISO: string;
  maxMinutes?: number;
  projects?: Project[];
  tasks?: Task[];
  requests?: SupportRequest[];
  services?: Service[];
  renewals?: RenewalRecord[];
}): {
  valid: boolean;
  error?: string;
  updatedEntry?: TimeEntry;
} {
  const {
    existingEntry,
    actorUid,
    actorName,
    nowISO,
    reason = 'Time entry updated',
    maxMinutes = 10080,
    projects = [],
    tasks = [],
    requests = [],
    services = [],
    renewals = [],
  } = params;

  const nextUserId = (params.userId ?? existingEntry.userId).trim();
  const nextUserDisplayName = (params.userDisplayName ?? existingEntry.userDisplayName)
    .trim()
    .slice(0, 120);
  const nextWorkDate = (params.workDate ?? existingEntry.workDate).trim();
  const nextDurationMinutes =
    params.durationMinutes !== undefined
      ? params.durationMinutes
      : existingEntry.durationMinutes;
  const nextDescription = (params.description ?? existingEntry.description)
    .trim()
    .slice(0, 2000);
  const nextClassification = params.classification ?? existingEntry.classification;

  const nextProjectId =
    params.projectId !== undefined ? params.projectId : existingEntry.projectId;
  const nextTaskId = params.taskId !== undefined ? params.taskId : existingEntry.taskId;
  const nextRequestId =
    params.requestId !== undefined ? params.requestId : existingEntry.requestId;
  const nextChangeRequestId =
    params.changeRequestId !== undefined
      ? params.changeRequestId
      : existingEntry.changeRequestId;
  const nextServiceId =
    params.serviceId !== undefined ? params.serviceId : existingEntry.serviceId;
  const nextServicePeriodKey =
    params.servicePeriodKey !== undefined
      ? params.servicePeriodKey
      : existingEntry.servicePeriodKey;

  const validated = validateAndPrepareTimeEntry({
    id: existingEntry.id,
    workspaceId: existingEntry.workspaceId,
    userId: nextUserId,
    userDisplayName: nextUserDisplayName,
    workDate: nextWorkDate,
    durationMinutes: nextDurationMinutes,
    description: nextDescription,
    classification: nextClassification,
    projectId: nextProjectId,
    taskId: nextTaskId,
    requestId: nextRequestId,
    changeRequestId: nextChangeRequestId,
    serviceId: nextServiceId,
    servicePeriodKey: nextServicePeriodKey,
    actorUid,
    nowISO,
    maxMinutes,
    projects,
    tasks,
    requests,
    services,
    renewals,
  });

  if (!validated.valid || !validated.timeEntry) {
    return {
      valid: false,
      error: validated.error,
    };
  }

  const nextRevisionNumber = (existingEntry.revisionNumber || 1) + 1;
  const revisionRecord: TimeEntryRevisionRecord = {
    revisionNumber: nextRevisionNumber,
    editedAt: nowISO,
    editedByUid: actorUid,
    editedByName: (actorName || 'Studio Member').trim().slice(0, 120),
    previousDurationMinutes: existingEntry.durationMinutes,
    newDurationMinutes: validated.timeEntry.durationMinutes,
    previousWorkDate: existingEntry.workDate,
    newWorkDate: validated.timeEntry.workDate,
    previousClassification: existingEntry.classification,
    newClassification: validated.timeEntry.classification,
    previousDescription: existingEntry.description,
    newDescription: validated.timeEntry.description,
    reason: (reason || 'Updated time entry').trim().slice(0, 500),
  };

  const updatedHistory = [...(existingEntry.revisionHistory || []), revisionRecord].slice(-50);

  const updatedEntry: TimeEntry = {
    ...validated.timeEntry,
    ...(existingEntry.timerSessionId ? { timerSessionId: existingEntry.timerSessionId } : {}),
    ...(existingEntry.startedAt ? { startedAt: existingEntry.startedAt } : {}),
    ...(existingEntry.stoppedAt ? { stoppedAt: existingEntry.stoppedAt } : {}),
    isDemo: existingEntry.isDemo,
    createdBy: existingEntry.createdBy,
    createdAt: existingEntry.createdAt,
    updatedBy: actorUid,
    updatedAt: nowISO,
    revisionNumber: nextRevisionNumber,
    revisionHistory: updatedHistory,
  };

  return {
    valid: true,
    updatedEntry,
  };
}

/**
 * Validates and prepares an `ActiveWorkspaceTimer` record.
 * - Enforces at most ONE active running timer per user per workspace (`id === userId`).
 * - Rejects starting a second timer if `existingTimer` is already present.
 */
export function prepareStartWorkspaceTimer(params: {
  workspaceId: string;
  userId: string;
  userDisplayName: string;
  existingTimer?: ActiveWorkspaceTimer | null;
  description?: string;
  classification?: TimeEntryClassification;
  clientId?: string;
  projectId?: string;
  taskId?: string;
  requestId?: string;
  changeRequestId?: string;
  serviceId?: string;
  servicePeriodKey?: string;
  startedAtISO: string;
  workDateISO?: string;
  timerSessionId?: string;
  projects?: Project[];
  tasks?: Task[];
  requests?: SupportRequest[];
  services?: Service[];
  renewals?: RenewalRecord[];
}): {
  valid: boolean;
  error?: string;
  activeTimer?: ActiveWorkspaceTimer;
} {
  const {
    workspaceId,
    userId,
    userDisplayName,
    existingTimer,
    description = '',
    classification = 'included',
    startedAtISO,
    workDateISO,
    timerSessionId,
    projects = [],
    tasks = [],
    requests = [],
    services = [],
    renewals = [],
  } = params;

  if (existingTimer && existingTimer.userId === userId && existingTimer.workspaceId === workspaceId) {
    return {
      valid: false,
      error:
        'You already have a running timer in this workspace. Stop or discard your current timer before starting a new one.',
    };
  }

  const resolvedWorkDate = (workDateISO || startedAtISO.slice(0, 10)).trim();
  const contextResult = resolveAndValidateTimeEntryContext({
    workspaceId,
    clientId: params.clientId,
    projectId: params.projectId,
    taskId: params.taskId,
    requestId: params.requestId,
    changeRequestId: params.changeRequestId,
    serviceId: params.serviceId,
    servicePeriodKey: params.servicePeriodKey,
    workDate: resolvedWorkDate,
    projects,
    tasks,
    requests,
    services,
    renewals,
  });

  if (!contextResult.valid) {
    return {
      valid: false,
      error: contextResult.error,
    };
  }

  const sessionId = (
    timerSessionId ||
    `ts_${userId.slice(0, 12)}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`
  )
    .replace(/[^a-zA-Z0-9_\-]/g, '')
    .slice(0, 120);

  const activeTimer: ActiveWorkspaceTimer = {
    id: userId,
    workspaceId,
    userId,
    userDisplayName: (userDisplayName || 'Studio Member').trim().slice(0, 120),
    timerSessionId: sessionId,
    startedAt: startedAtISO,
    description: (description || '').trim().slice(0, 2000),
    classification,
    clientId: contextResult.clientId,
    projectId: contextResult.projectId,
    taskId: contextResult.taskId,
    requestId: contextResult.requestId,
    changeRequestId: contextResult.changeRequestId,
    serviceId: contextResult.serviceId,
    servicePeriodKey: contextResult.servicePeriodKey,
    updatedAt: startedAtISO,
  };

  return {
    valid: true,
    activeTimer,
  };
}

/**
 * Computes elapsed seconds and rounded integer minutes between `startedAtISO` and `stoppedAtISO`.
 * Flags timers running longer than `LONG_RUNNING_TIMER_THRESHOLD_MINUTES` (8 hours / 480m) for review.
 */
export function computeElapsedTimerMinutes(
  startedAtISO: string,
  stoppedAtISO: string
): {
  elapsedSeconds: number;
  measuredMinutes: number;
  isLongRunning: boolean;
} {
  const startMs = Date.parse(startedAtISO);
  const stopMs = Date.parse(stoppedAtISO);
  if (!Number.isFinite(startMs) || !Number.isFinite(stopMs) || stopMs <= startMs) {
    return {
      elapsedSeconds: 0,
      measuredMinutes: 1,
      isLongRunning: false,
    };
  }
  const elapsedSeconds = Math.floor((stopMs - startMs) / 1000);
  const measuredMinutes = Math.max(1, Math.round(elapsedSeconds / 60));
  return {
    elapsedSeconds,
    measuredMinutes,
    isLongRunning: measuredMinutes > LONG_RUNNING_TIMER_THRESHOLD_MINUTES,
  };
}

/**
 * Validates and prepares stopping an `ActiveWorkspaceTimer` into a finalized `TimeEntry`.
 * - Uses deterministic ID `te_timer_${timerSessionId}` so stopping a timer is idempotent.
 * - Requires explicit confirmation or duration adjustment when `measuredMinutes > 480` (8 hours)
 *   so forgotten overnight timers cannot silently pollute project or service effort.
 */
export function prepareStopWorkspaceTimer(params: {
  activeTimer: ActiveWorkspaceTimer;
  stoppedAtISO: string;
  workDateISO?: string;
  confirmedDurationMinutes?: number;
  confirmLongRunningDuration?: boolean;
  description?: string;
  classification?: TimeEntryClassification;
  projectId?: string;
  taskId?: string;
  requestId?: string;
  changeRequestId?: string;
  serviceId?: string;
  servicePeriodKey?: string;
  projects?: Project[];
  tasks?: Task[];
  requests?: SupportRequest[];
  services?: Service[];
  renewals?: RenewalRecord[];
}): {
  valid: boolean;
  requiresLongRunningConfirmation?: boolean;
  measuredMinutes: number;
  isLongRunning: boolean;
  error?: string;
  timeEntry?: TimeEntry;
} {
  const {
    activeTimer,
    stoppedAtISO,
    workDateISO,
    confirmedDurationMinutes,
    confirmLongRunningDuration = false,
    projects = [],
    tasks = [],
    requests = [],
    services = [],
    renewals = [],
  } = params;

  const { measuredMinutes, isLongRunning } = computeElapsedTimerMinutes(
    activeTimer.startedAt,
    stoppedAtISO
  );

  if (
    isLongRunning &&
    !confirmLongRunningDuration &&
    confirmedDurationMinutes === undefined
  ) {
    return {
      valid: false,
      requiresLongRunningConfirmation: true,
      measuredMinutes,
      isLongRunning: true,
      error: `This timer has been running for ${formatDurationMinutes(
        measuredMinutes
      )} (over 8 hours). Please review and confirm or adjust the duration before saving.`,
    };
  }

  const finalMinutes =
    confirmedDurationMinutes !== undefined ? Math.trunc(confirmedDurationMinutes) : measuredMinutes;

  const resolvedWorkDate = (
    workDateISO ||
    activeTimer.startedAt.slice(0, 10) ||
    stoppedAtISO.slice(0, 10)
  ).trim();

  const resolvedDescription = (
    params.description !== undefined ? params.description : activeTimer.description
  ).trim();

  const entryResult = validateAndPrepareTimeEntry({
    id: `te_timer_${activeTimer.timerSessionId}`.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 120),
    workspaceId: activeTimer.workspaceId,
    userId: activeTimer.userId,
    userDisplayName: activeTimer.userDisplayName,
    workDate: resolvedWorkDate,
    durationMinutes: finalMinutes,
    description: resolvedDescription,
    classification: params.classification ?? activeTimer.classification,
    clientId: activeTimer.clientId,
    projectId: params.projectId !== undefined ? params.projectId : activeTimer.projectId,
    taskId: params.taskId !== undefined ? params.taskId : activeTimer.taskId,
    requestId: params.requestId !== undefined ? params.requestId : activeTimer.requestId,
    changeRequestId:
      params.changeRequestId !== undefined
        ? params.changeRequestId
        : activeTimer.changeRequestId,
    serviceId: params.serviceId !== undefined ? params.serviceId : activeTimer.serviceId,
    servicePeriodKey:
      params.servicePeriodKey !== undefined
        ? params.servicePeriodKey
        : activeTimer.servicePeriodKey,
    timerSessionId: activeTimer.timerSessionId,
    startedAt: activeTimer.startedAt,
    stoppedAt: stoppedAtISO,
    actorUid: activeTimer.userId,
    nowISO: stoppedAtISO,
    maxMinutes: 10080, // Allow confirmed multi-hour timers up to 7 days
    projects,
    tasks,
    requests,
    services,
    renewals,
  });

  if (!entryResult.valid || !entryResult.timeEntry) {
    return {
      valid: false,
      measuredMinutes,
      isLongRunning,
      error: entryResult.error,
    };
  }

  return {
    valid: true,
    measuredMinutes,
    isLongRunning,
    timeEntry: entryResult.timeEntry,
  };
}

/**
 * Resolves a Task's structured `TimeEntry` minutes and preserved `legacyUnattributedMinutes`
 * without double-counting or fabricating historical contributors/dates/costs.
 */
export function resolveTaskTimeBreakdown<
  T extends Pick<TimeEntry, 'id' | 'taskId' | 'durationMinutes'>
>(
  task: Pick<Task, 'id' | 'timeSpentMinutes' | 'legacyUnattributedMinutes'>,
  timeEntries: T[]
): {
  loggedEntryMinutes: number;
  entryMinutes: number;
  legacyUnattributedMinutes: number;
  totalMinutes: number;
  entries: T[];
} {
  const seenIds = new Set<string>();
  const matchingEntries: T[] = [];
  let loggedEntryMinutes = 0;
  for (const entry of timeEntries) {
    if (seenIds.has(entry.id)) continue;
    if (entry.taskId === task.id) {
      seenIds.add(entry.id);
      matchingEntries.push(entry);
      loggedEntryMinutes += entry.durationMinutes;
    }
  }

  let legacyUnattributedMinutes = 0;
  if (task.legacyUnattributedMinutes !== undefined && task.legacyUnattributedMinutes !== null) {
    legacyUnattributedMinutes = Math.max(0, Math.trunc(task.legacyUnattributedMinutes));
  } else {
    // Legacy task before first structured TimeEntry sync:
    // If no structured entries exist yet, all existing timeSpentMinutes is legacy unattributed time.
    // If structured entries exist, any surplus in timeSpentMinutes above loggedEntryMinutes is legacy unattributed time.
    legacyUnattributedMinutes = Math.max(
      0,
      Math.trunc((task.timeSpentMinutes || 0) - loggedEntryMinutes)
    );
  }

  return {
    loggedEntryMinutes,
    entryMinutes: loggedEntryMinutes,
    legacyUnattributedMinutes,
    totalMinutes: loggedEntryMinutes + legacyUnattributedMinutes,
    entries: matchingEntries,
  };
}

/**
 * Resolves a SupportRequest / ChangeRequest's structured `TimeEntry` minutes and preserved
 * `legacyUnattributedMinutes` without double-counting entries linked to both the request and its `linkedTaskId`.
 */
export function resolveSupportRequestTimeBreakdown<
  T extends Pick<
    TimeEntry,
    'id' | 'requestId' | 'changeRequestId' | 'taskId' | 'durationMinutes'
  >
>(
  requestOrId: string | Pick<SupportRequest, 'id'>,
  internal:
    | Pick<
        SupportRequestInternal,
        'requestId' | 'timeSpentMinutes' | 'legacyUnattributedMinutes' | 'linkedTaskId'
      >
    | null
    | undefined,
  timeEntries: T[],
  _tasks?: Task[]
): {
  loggedEntryMinutes: number;
  entryMinutes: number;
  legacyUnattributedMinutes: number;
  totalMinutes: number;
  entries: T[];
} {
  const requestId = typeof requestOrId === 'string' ? requestOrId : requestOrId.id;
  const linkedTaskId = (internal?.linkedTaskId || '').trim();
  const seenIds = new Set<string>();
  const matchingEntries: T[] = [];
  let loggedEntryMinutes = 0;

  for (const entry of timeEntries) {
    if (seenIds.has(entry.id)) continue;
    if (
      entry.requestId === requestId ||
      entry.changeRequestId === requestId ||
      (linkedTaskId && entry.taskId === linkedTaskId)
    ) {
      seenIds.add(entry.id);
      matchingEntries.push(entry);
      loggedEntryMinutes += entry.durationMinutes;
    }
  }

  let legacyUnattributedMinutes = 0;
  if (internal) {
    if (
      internal.legacyUnattributedMinutes !== undefined &&
      internal.legacyUnattributedMinutes !== null
    ) {
      legacyUnattributedMinutes = Math.max(0, Math.trunc(internal.legacyUnattributedMinutes));
    } else {
      legacyUnattributedMinutes = Math.max(
        0,
        Math.trunc((internal.timeSpentMinutes || 0) - loggedEntryMinutes)
      );
    }
  }

  return {
    loggedEntryMinutes,
    entryMinutes: loggedEntryMinutes,
    legacyUnattributedMinutes,
    totalMinutes: loggedEntryMinutes + legacyUnattributedMinutes,
    entries: matchingEntries,
  };
}

export interface ScopedTimeAggregationResult {
  loggedEntryMinutes: number;
  legacyUnattributedMinutes: number;
  totalMinutes: number;
  includedMinutes: number;
  additionalBillableMinutes: number;
  internalMinutes: number;
  originalScopeMinutes: number;
  changeRequestMinutes: number;
  entryCount: number;
  distinctEntryIds: string[];
  byContributor: Array<{
    userId: string;
    userDisplayName: string;
    minutes: number;
    entryCount: number;
  }>;
}

/**
 * Computes deduplicated time aggregation for a workspace, project, service, request, or task scope.
 * - Counts each `TimeEntry` strictly ONCE by `entry.id` even when linked simultaneously to a
 *   project, task, request, change request, and service.
 * - Deduplicates legacy unattributed minutes across linked Request/Task pairs (`internal.linkedTaskId`)
 *   so legacy `timeSpentMinutes` copied when creating a task from a support request is never counted twice.
 * - Does NOT infer that project hours belong to a recurring service unless `entry.serviceId` (or linked task/request `serviceId`) matches.
 */
export function computeScopedTimeAggregation(params: {
  scopeType: 'workspace' | 'project' | 'service' | 'request' | 'task';
  scopeId?: string;
  servicePeriodKey?: string;
  periodStartDate?: string;
  periodEndDate?: string;
  timeEntries: TimeEntry[];
  tasks?: Task[];
  requests?: SupportRequest[];
  requestInternals?: Record<string, SupportRequestInternal>;
}): ScopedTimeAggregationResult {
  const {
    scopeType,
    scopeId = '',
    servicePeriodKey = '',
    periodStartDate = '',
    periodEndDate = '',
    timeEntries,
    tasks = [],
    requests = [],
    requestInternals = {},
  } = params;

  const taskById = new Map<string, Task>();
  for (const t of tasks) taskById.set(t.id, t);

  const requestById = new Map<string, SupportRequest>();
  for (const r of requests) requestById.set(r.id, r);

  // Determine which tasks and requests belong to this scope
  const scopedTaskIds = new Set<string>();
  const scopedRequestIds = new Set<string>();
  const changeRequestIds = new Set<string>();

  for (const r of requests) {
    if (resolveRequestType(r) === 'change_request') {
      changeRequestIds.add(r.id);
    }
  }

  if (scopeType === 'workspace') {
    for (const t of tasks) scopedTaskIds.add(t.id);
    for (const r of requests) scopedRequestIds.add(r.id);
  } else if (scopeType === 'project' && scopeId) {
    for (const t of tasks) {
      if (t.projectId === scopeId) scopedTaskIds.add(t.id);
    }
    for (const r of requests) {
      if (r.projectId === scopeId) scopedRequestIds.add(r.id);
    }
  } else if (scopeType === 'service' && scopeId) {
    for (const t of tasks) {
      if (t.serviceId === scopeId) scopedTaskIds.add(t.id);
    }
    for (const r of requests) {
      if (r.serviceId === scopeId) scopedRequestIds.add(r.id);
    }
  } else if (scopeType === 'request' && scopeId) {
    scopedRequestIds.add(scopeId);
    const reqInternal = requestInternals[scopeId];
    if (reqInternal?.linkedTaskId) {
      scopedTaskIds.add(reqInternal.linkedTaskId);
    }
    const reqObj = requestById.get(scopeId);
    for (const wid of reqObj?.execution?.linkedTaskIds || []) {
      scopedTaskIds.add(wid);
    }
  } else if (scopeType === 'task' && scopeId) {
    scopedTaskIds.add(scopeId);
  }

  const matchesPeriodFilter = (workDate: string, entryPeriodKey: string): boolean => {
    if (servicePeriodKey && entryPeriodKey) {
      return entryPeriodKey === servicePeriodKey;
    }
    if (periodStartDate && periodEndDate) {
      return workDate >= periodStartDate && workDate <= periodEndDate;
    }
    if (servicePeriodKey && !entryPeriodKey) {
      return false;
    }
    return true;
  };

  const seenEntryIds = new Set<string>();
  let loggedEntryMinutes = 0;
  let includedMinutes = 0;
  let additionalBillableMinutes = 0;
  let internalMinutes = 0;
  let originalScopeMinutes = 0;
  let changeRequestMinutes = 0;
  const contributorMap = new Map<
    string,
    { userId: string; userDisplayName: string; minutes: number; entryCount: number }
  >();

  for (const entry of timeEntries) {
    if (seenEntryIds.has(entry.id)) continue;

    let inScope = false;
    if (scopeType === 'workspace') {
      inScope = true;
    } else if (scopeType === 'project') {
      inScope =
        entry.projectId === scopeId ||
        (Boolean(entry.taskId) && scopedTaskIds.has(entry.taskId)) ||
        (Boolean(entry.requestId) && scopedRequestIds.has(entry.requestId)) ||
        (Boolean(entry.changeRequestId) && scopedRequestIds.has(entry.changeRequestId));
    } else if (scopeType === 'service') {
      // Strictly require explicit service link (or task/request explicitly linked to this service).
      // Never infer that all project hours belong to a recurring service.
      inScope =
        entry.serviceId === scopeId ||
        (!entry.serviceId &&
          ((Boolean(entry.taskId) && scopedTaskIds.has(entry.taskId)) ||
            (Boolean(entry.requestId) && scopedRequestIds.has(entry.requestId))));
    } else if (scopeType === 'request') {
      inScope =
        entry.requestId === scopeId ||
        entry.changeRequestId === scopeId ||
        (Boolean(entry.taskId) && scopedTaskIds.has(entry.taskId));
    } else if (scopeType === 'task') {
      inScope = entry.taskId === scopeId;
    }

    if (!inScope) continue;
    if (!matchesPeriodFilter(entry.workDate, entry.servicePeriodKey)) continue;

    seenEntryIds.add(entry.id);
    loggedEntryMinutes += entry.durationMinutes;

    if (entry.classification === 'included') {
      includedMinutes += entry.durationMinutes;
    } else if (entry.classification === 'additional_billable') {
      additionalBillableMinutes += entry.durationMinutes;
    } else if (entry.classification === 'internal') {
      internalMinutes += entry.durationMinutes;
    }

    const isChangeRequestEntry = Boolean(
      entry.changeRequestId ||
        (entry.requestId && changeRequestIds.has(entry.requestId)) ||
        (entry.taskId && entry.taskId.startsWith('tsk_cr_'))
    );
    if (isChangeRequestEntry) {
      changeRequestMinutes += entry.durationMinutes;
    } else {
      originalScopeMinutes += entry.durationMinutes;
    }

    const existingContributor = contributorMap.get(entry.userId) || {
      userId: entry.userId,
      userDisplayName: entry.userDisplayName || 'Studio Member',
      minutes: 0,
      entryCount: 0,
    };
    existingContributor.minutes += entry.durationMinutes;
    existingContributor.entryCount += 1;
    contributorMap.set(entry.userId, existingContributor);
  }

  // Compute deduplicated legacyUnattributedMinutes when no narrow date/period filter is active
  // (or for current/unfiltered scope, since legacy aggregates have no workDate).
  let legacyUnattributedMinutes = 0;
  const includeLegacy = !periodStartDate && !periodEndDate && !servicePeriodKey;

  if (includeLegacy) {
    const tasksClaimedByRequests = new Set<string>();

    for (const reqId of scopedRequestIds) {
      const internal = requestInternals[reqId];
      if (!internal) continue;
      const reqBreakdown = resolveSupportRequestTimeBreakdown(reqId, internal, timeEntries);
      legacyUnattributedMinutes += reqBreakdown.legacyUnattributedMinutes;
      if (internal.linkedTaskId) {
        tasksClaimedByRequests.add(internal.linkedTaskId);
      }
    }

    // Also check if any task in scopedTaskIds is linked by a SupportRequestInternal outside scopedRequestIds
    const requestInternalByLinkedTaskId = new Map<string, SupportRequestInternal>();
    for (const internal of Object.values(requestInternals)) {
      if (internal?.linkedTaskId) {
        requestInternalByLinkedTaskId.set(internal.linkedTaskId, internal);
      }
    }

    for (const tId of scopedTaskIds) {
      if (tasksClaimedByRequests.has(tId)) {
        // Already accounted for via its linked SupportRequestInternal; check if task had extra legacy minutes beyond request's legacy minutes
        const task = taskById.get(tId);
        const linkedInt = requestInternalByLinkedTaskId.get(tId);
        if (task && linkedInt) {
          const taskBreakdown = resolveTaskTimeBreakdown(task, timeEntries);
          const reqBreakdown = resolveSupportRequestTimeBreakdown(
            linkedInt.requestId,
            linkedInt,
            timeEntries
          );
          const extraTaskLegacy = Math.max(
            0,
            taskBreakdown.legacyUnattributedMinutes - reqBreakdown.legacyUnattributedMinutes
          );
          legacyUnattributedMinutes += extraTaskLegacy;
        }
        continue;
      }
      const task = taskById.get(tId);
      if (!task) continue;
      const taskBreakdown = resolveTaskTimeBreakdown(task, timeEntries);
      legacyUnattributedMinutes += taskBreakdown.legacyUnattributedMinutes;
    }
  }

  return {
    loggedEntryMinutes,
    legacyUnattributedMinutes,
    totalMinutes: loggedEntryMinutes + legacyUnattributedMinutes,
    includedMinutes,
    additionalBillableMinutes,
    internalMinutes,
    originalScopeMinutes,
    changeRequestMinutes,
    entryCount: seenEntryIds.size,
    distinctEntryIds: Array.from(seenEntryIds),
    byContributor: Array.from(contributorMap.values()).sort((a, b) => b.minutes - a.minutes),
  };
}

export type ProjectBudgetHealthStatus =
  | 'not_set'
  | 'within_budget'
  | 'warning'
  | 'over_budget';

export interface ProjectEffortBudgetSummary {
  budgetStatus: ProjectBudgetHealthStatus;
  status: ProjectBudgetHealthStatus;
  hasBudget: boolean;
  statusLabel: string;
  estimatedMinutes: number | null;
  baselineMinutes: number | null;
  baselineDate: string;
  warningThresholdPercent: number;
  budgetRevisionNumber: number;
  budgetRevisionNotes: string;
  budgetHistory: ProjectBudgetRevisionRecord[];
  actualTotalMinutes: number;
  loggedEntryMinutes: number;
  originalScopeMinutes: number;
  changeRequestMinutes: number;
  legacyUnattributedMinutes: number;
  includedMinutes: number;
  additionalBillableMinutes: number;
  internalMinutes: number;
  remainingMinutes: number | null;
  overrunMinutes: number | null;
  usagePercent: number | null;
  percentUsed: number | null;
  isWarning: boolean;
  isOverBudget: boolean;
  byContributor: ScopedTimeAggregationResult['byContributor'];
}

/**
 * Computes the effort budget summary for a Project.
 * - Never treats an unset budget (`estimatedMinutes === null` or `undefined`) as `0`.
 * - Defaults `warningThresholdPercent` visibly to `80%`.
 * - Separates original-scope hours, approved Change Request hours, and legacy unattributed hours.
 */
export function computeProjectBudgetSummary(params: {
  project: Project;
  timeEntries: TimeEntry[];
  tasks?: Task[];
  requests?: SupportRequest[];
  requestInternals?: Record<string, SupportRequestInternal>;
  internalMap?: Record<string, SupportRequestInternal>;
}): ProjectEffortBudgetSummary {
  const {
    project,
    timeEntries,
    tasks = [],
    requests = [],
    requestInternals,
    internalMap,
  } = params;
  const resolvedInternals = requestInternals || internalMap || {};

  const agg = computeScopedTimeAggregation({
    scopeType: 'project',
    scopeId: project.id,
    timeEntries,
    tasks,
    requests,
    requestInternals: resolvedInternals,
  });

  const warningThresholdPercent =
    project.budgetWarningThresholdPercent !== undefined &&
    project.budgetWarningThresholdPercent !== null &&
    project.budgetWarningThresholdPercent >= 1 &&
    project.budgetWarningThresholdPercent <= 100
      ? Math.trunc(project.budgetWarningThresholdPercent)
      : DEFAULT_PROJECT_BUDGET_WARNING_THRESHOLD_PERCENT;

  const estimatedMinutes =
    project.estimatedMinutes !== undefined && project.estimatedMinutes !== null
      ? Math.max(0, Math.trunc(project.estimatedMinutes))
      : null;

  const baselineMinutes =
    project.budgetBaselineMinutes !== undefined && project.budgetBaselineMinutes !== null
      ? Math.max(0, Math.trunc(project.budgetBaselineMinutes))
      : estimatedMinutes;

  const actualTotalMinutes = agg.totalMinutes;

  if (estimatedMinutes === null) {
    return {
      budgetStatus: 'not_set',
      status: 'not_set',
      hasBudget: false,
      statusLabel: 'Not set',
      estimatedMinutes: null,
      baselineMinutes: null,
      baselineDate: project.budgetBaselineDate || '',
      warningThresholdPercent,
      budgetRevisionNumber: project.budgetRevisionNumber || 0,
      budgetRevisionNotes: project.budgetRevisionNotes || '',
      budgetHistory: project.budgetHistory || [],
      actualTotalMinutes,
      loggedEntryMinutes: agg.loggedEntryMinutes,
      originalScopeMinutes: agg.originalScopeMinutes,
      changeRequestMinutes: agg.changeRequestMinutes,
      legacyUnattributedMinutes: agg.legacyUnattributedMinutes,
      includedMinutes: agg.includedMinutes,
      additionalBillableMinutes: agg.additionalBillableMinutes,
      internalMinutes: agg.internalMinutes,
      remainingMinutes: null,
      overrunMinutes: null,
      usagePercent: null,
      percentUsed: null,
      isWarning: false,
      isOverBudget: false,
      byContributor: agg.byContributor,
    };
  }

  const remainingMinutes = Math.max(0, estimatedMinutes - actualTotalMinutes);
  const overrunMinutes = Math.max(0, actualTotalMinutes - estimatedMinutes);
  const usagePercent =
    estimatedMinutes > 0
      ? Math.round((actualTotalMinutes / estimatedMinutes) * 1000) / 10
      : actualTotalMinutes > 0
        ? 100
        : 0;

  let budgetStatus: ProjectBudgetHealthStatus = 'within_budget';
  let statusLabel = 'Within budget';
  if (
    (estimatedMinutes > 0 && actualTotalMinutes > estimatedMinutes) ||
    (estimatedMinutes === 0 && actualTotalMinutes > 0)
  ) {
    budgetStatus = 'over_budget';
    statusLabel = `Over budget (+${formatDurationMinutes(overrunMinutes)})`;
  } else if (estimatedMinutes > 0 && usagePercent >= warningThresholdPercent) {
    budgetStatus = 'warning';
    statusLabel = `Approaching budget (${Math.round(usagePercent)}%)`;
  }

  return {
    budgetStatus,
    status: budgetStatus,
    hasBudget: true,
    statusLabel,
    estimatedMinutes,
    baselineMinutes,
    baselineDate: project.budgetBaselineDate || '',
    warningThresholdPercent,
    budgetRevisionNumber: project.budgetRevisionNumber || 1,
    budgetRevisionNotes: project.budgetRevisionNotes || '',
    budgetHistory: project.budgetHistory || [],
    actualTotalMinutes,
    loggedEntryMinutes: agg.loggedEntryMinutes,
    originalScopeMinutes: agg.originalScopeMinutes,
    changeRequestMinutes: agg.changeRequestMinutes,
    legacyUnattributedMinutes: agg.legacyUnattributedMinutes,
    includedMinutes: agg.includedMinutes,
    additionalBillableMinutes: agg.additionalBillableMinutes,
    internalMinutes: agg.internalMinutes,
    remainingMinutes,
    overrunMinutes,
    usagePercent,
    percentUsed: Math.round(usagePercent),
    isWarning: budgetStatus === 'warning',
    isOverBudget: budgetStatus === 'over_budget',
    byContributor: agg.byContributor,
  };
}

/**
 * Prepares an explicit update to a Project's effort budget, preserving baseline history and revision log.
 */
export function prepareProjectEffortBudgetUpdate(params: {
  project: Project;
  estimatedMinutes: number | null;
  warningThresholdPercent?: number;
  budgetBaselineDate?: string;
  reason?: string;
  resetBaseline?: boolean;
  actorUid: string;
  actorName: string;
  nowISO: string;
}): {
  valid: boolean;
  error?: string;
  updatedProjectFields?: Pick<
    Project,
    | 'estimatedMinutes'
    | 'budgetBaselineDate'
    | 'budgetWarningThresholdPercent'
    | 'budgetBaselineMinutes'
    | 'budgetRevisionNumber'
    | 'budgetRevisionNotes'
    | 'budgetHistory'
    | 'updatedAt'
  >;
} {
  const {
    project,
    estimatedMinutes,
    warningThresholdPercent,
    budgetBaselineDate,
    reason = '',
    resetBaseline = false,
    actorUid,
    actorName,
    nowISO,
  } = params;

  if (
    estimatedMinutes !== null &&
    (!Number.isInteger(estimatedMinutes) || estimatedMinutes < 0 || estimatedMinutes > 10000000)
  ) {
    return {
      valid: false,
      error: 'Estimated budget must be a non-negative integer number of minutes (or cleared).',
    };
  }

  const nextWarningThreshold =
    warningThresholdPercent !== undefined
      ? Math.trunc(warningThresholdPercent)
      : project.budgetWarningThresholdPercent ?? DEFAULT_PROJECT_BUDGET_WARNING_THRESHOLD_PERCENT;

  if (nextWarningThreshold < 1 || nextWarningThreshold > 100) {
    return {
      valid: false,
      error: 'Warning threshold percentage must be between 1% and 100%.',
    };
  }

  const previousEstimated =
    project.estimatedMinutes !== undefined ? project.estimatedMinutes : null;
  const nextRevisionNumber = (project.budgetRevisionNumber || 0) + 1;

  const baselineMinutes =
    estimatedMinutes === null
      ? null
      : resetBaseline ||
          project.budgetBaselineMinutes === undefined ||
          project.budgetBaselineMinutes === null
        ? estimatedMinutes
        : project.budgetBaselineMinutes;

  const resolvedBaselineDate = (
    budgetBaselineDate ||
    project.budgetBaselineDate ||
    (estimatedMinutes !== null ? nowISO.slice(0, 10) : '')
  )
    .trim()
    .slice(0, 20);

  const cleanReason = (
    reason.trim() ||
    (previousEstimated === null && estimatedMinutes !== null
      ? `Initial project effort budget set to ${formatDurationMinutes(estimatedMinutes)}`
      : estimatedMinutes === null
        ? 'Project effort budget cleared'
        : `Project effort budget updated from ${formatDurationMinutes(
            previousEstimated
          )} to ${formatDurationMinutes(estimatedMinutes)}`)
  ).slice(0, 500);

  const revisionRecord: ProjectBudgetRevisionRecord = {
    revisionNumber: nextRevisionNumber,
    previousEstimatedMinutes: previousEstimated,
    newEstimatedMinutes: estimatedMinutes,
    deltaMinutes:
      estimatedMinutes !== null && previousEstimated !== null
        ? estimatedMinutes - previousEstimated
        : estimatedMinutes,
    reason: cleanReason,
    actorUid,
    actorName: (actorName || 'Studio Member').trim().slice(0, 120),
    createdAt: nowISO,
  };

  const budgetHistory = [...(project.budgetHistory || []), revisionRecord].slice(-50);

  return {
    valid: true,
    updatedProjectFields: {
      estimatedMinutes,
      budgetBaselineDate: resolvedBaselineDate,
      budgetWarningThresholdPercent: nextWarningThreshold,
      budgetBaselineMinutes: baselineMinutes,
      budgetRevisionNumber: nextRevisionNumber,
      budgetRevisionNotes: cleanReason,
      budgetHistory,
      updatedAt: nowISO,
    },
  };
}

/**
 * Applies an approved Change Request's `proposedAdditionalMinutes` to its linked Project's effort budget.
 * - Explicit studio action: never runs automatically on quote/proposal creation.
 * - Idempotent: prevents applying the same Change Request's hours twice (`execution.budgetMinutesApplied` or `budgetHistory` check).
 * - Conflict-safe: detects if the project's budget revision or estimated minutes changed since the Change Request's
 *   baseline budget snapshot and requires `confirmOverwrite: true` before applying.
 */
export function prepareApplyChangeRequestHoursToProjectBudget(params: {
  request: SupportRequest;
  project: Project;
  overrideAdditionalMinutes?: number;
  confirmOverwrite?: boolean;
  notes?: string;
  actorUid: string;
  actorName: string;
  nowISO: string;
}): {
  valid: boolean;
  alreadyApplied?: boolean;
  hasConflict?: boolean;
  error?: string;
  additionalMinutesApplied: number;
  updatedProjectFields?: Pick<
    Project,
    | 'estimatedMinutes'
    | 'budgetBaselineDate'
    | 'budgetWarningThresholdPercent'
    | 'budgetBaselineMinutes'
    | 'budgetRevisionNumber'
    | 'budgetRevisionNotes'
    | 'budgetHistory'
    | 'updatedAt'
  >;
  updatedRequest?: SupportRequest;
} {
  const {
    request,
    project,
    overrideAdditionalMinutes,
    confirmOverwrite = false,
    notes = '',
    actorUid,
    actorName,
    nowISO,
  } = params;

  if (resolveRequestType(request) !== 'change_request') {
    return {
      valid: false,
      additionalMinutesApplied: 0,
      error: 'Only Project Change Requests can apply approved hours to a project budget.',
    };
  }

  if (request.workspaceId !== project.workspaceId || request.projectId !== project.id) {
    return {
      valid: false,
      additionalMinutesApplied: 0,
      error: 'Project does not match the Change Request project.',
    };
  }

  const workflow = resolveChangeWorkflowState(request);
  if (workflow !== 'approved' && workflow !== 'in_progress' && workflow !== 'completed') {
    return {
      valid: false,
      additionalMinutesApplied: 0,
      error: 'Change Request must be approved before applying additional hours to the project budget.',
    };
  }

  const proposal = request.approvedProposalSnapshot || request.currentProposal;
  const proposedMinutes =
    overrideAdditionalMinutes !== undefined
      ? Math.trunc(overrideAdditionalMinutes)
      : proposal?.proposedAdditionalMinutes ?? request.proposedAdditionalMinutes ?? null;

  if (proposedMinutes === null || !Number.isInteger(proposedMinutes) || proposedMinutes <= 0) {
    return {
      valid: false,
      additionalMinutesApplied: 0,
      error:
        'Specify a positive additional effort duration on this Change Request before applying it to the project budget.',
    };
  }

  // Idempotency check: has this Change Request already been applied to the project budget?
  const alreadyInHistory = (project.budgetHistory || []).some(
    (h) => h.sourceChangeRequestId === request.id
  );
  if (request.execution?.budgetMinutesApplied || alreadyInHistory) {
    return {
      valid: true,
      alreadyApplied: true,
      additionalMinutesApplied:
        request.execution?.appliedAdditionalBudgetMinutes ?? proposedMinutes,
      updatedRequest: request,
    };
  }

  // Conflict check against baseline project budget snapshot recorded on the Change Request
  const currentProjectRev = project.budgetRevisionNumber ?? 0;
  const currentEstimated = project.estimatedMinutes ?? null;
  const hasBaselineRev =
    request.baselineProjectBudgetRevisionNumber !== undefined &&
    request.baselineProjectBudgetRevisionNumber !== null;
  const hasBaselineMinutes =
    request.baselineProjectBudgetMinutes !== undefined &&
    request.baselineProjectBudgetMinutes !== null;

  const revMismatch =
    hasBaselineRev && request.baselineProjectBudgetRevisionNumber !== currentProjectRev;
  const minutesMismatch =
    hasBaselineMinutes && request.baselineProjectBudgetMinutes !== currentEstimated;

  if ((revMismatch || minutesMismatch) && !confirmOverwrite) {
    return {
      valid: false,
      hasConflict: true,
      additionalMinutesApplied: 0,
      error: `The project budget was modified (currently ${formatDurationMinutes(
        currentEstimated
      )}, Rev ${currentProjectRev}) after this Change Request assessment was prepared. Confirm to add +${formatDurationMinutes(
        proposedMinutes
      )} on top of the current project budget.`,
    };
  }

  const baseEstimated = currentEstimated ?? 0;
  const newEstimatedMinutes = baseEstimated + proposedMinutes;
  const nextRevisionNumber = currentProjectRev + 1;
  const baselineMinutes =
    project.budgetBaselineMinutes !== undefined && project.budgetBaselineMinutes !== null
      ? project.budgetBaselineMinutes
      : currentEstimated ?? newEstimatedMinutes;

  const cleanReason = (
    notes.trim() ||
    `Added +${formatDurationMinutes(proposedMinutes)} from approved Change Request ${
      request.requestNumber
    } (${request.subject})`
  ).slice(0, 500);

  const revisionRecord: ProjectBudgetRevisionRecord = {
    revisionNumber: nextRevisionNumber,
    previousEstimatedMinutes: currentEstimated,
    newEstimatedMinutes,
    deltaMinutes: proposedMinutes,
    reason: cleanReason,
    sourceChangeRequestId: request.id,
    sourceChangeRequestNumber: request.requestNumber,
    actorUid,
    actorName: (actorName || 'Studio Member').trim().slice(0, 120),
    createdAt: nowISO,
  };

  const budgetHistory = [...(project.budgetHistory || []), revisionRecord].slice(-50);

  const updatedProjectFields: Pick<
    Project,
    | 'estimatedMinutes'
    | 'budgetBaselineDate'
    | 'budgetWarningThresholdPercent'
    | 'budgetBaselineMinutes'
    | 'budgetRevisionNumber'
    | 'budgetRevisionNotes'
    | 'budgetHistory'
    | 'updatedAt'
  > = {
    estimatedMinutes: newEstimatedMinutes,
    budgetBaselineDate: project.budgetBaselineDate || nowISO.slice(0, 10),
    budgetWarningThresholdPercent:
      project.budgetWarningThresholdPercent ?? DEFAULT_PROJECT_BUDGET_WARNING_THRESHOLD_PERCENT,
    budgetBaselineMinutes: baselineMinutes,
    budgetRevisionNumber: nextRevisionNumber,
    budgetRevisionNotes: cleanReason,
    budgetHistory,
    updatedAt: nowISO,
  };

  const updatedExecution: ChangeRequestExecutionRecord = {
    appliedAt: request.execution?.appliedAt || nowISO,
    appliedByUid: request.execution?.appliedByUid || actorUid,
    appliedByName: (request.execution?.appliedByName || actorName).trim().slice(0, 120),
    linkedTaskIds: request.execution?.linkedTaskIds || [],
    linkedServiceIds: request.execution?.linkedServiceIds || [],
    linkedChargeId: request.execution?.linkedChargeId || '',
    targetDateApplied: Boolean(request.execution?.targetDateApplied),
    appliedProjectTargetDate: request.execution?.appliedProjectTargetDate || '',
    budgetMinutesApplied: true,
    appliedAdditionalBudgetMinutes: proposedMinutes,
    appliedProjectBudgetRevisionNumber: nextRevisionNumber,
    notes: request.execution?.notes || '',
  };

  const updatedRequest: SupportRequest = {
    ...request,
    proposedAdditionalMinutes: proposedMinutes,
    execution: updatedExecution,
    updatedAt: nowISO,
  };

  return {
    valid: true,
    alreadyApplied: false,
    additionalMinutesApplied: proposedMinutes,
    updatedProjectFields,
    updatedRequest,
  };
}

/**
 * Prepares an update to a recurring service's included support allowance (`includedMinutesPerPeriod`).
 * - Rejects recurring-period allowance settings on one-time services.
 * - Preserves historical `RenewalRecord.includedMinutesSnapshot` values on past periods.
 */
export function prepareServiceAllowanceUpdate(params: {
  service: Service;
  includedMinutesPerPeriod: number | null;
  updateCurrentPeriodSnapshot?: boolean;
  nowISO: string;
}): {
  valid: boolean;
  error?: string;
  updatedServiceFields?: Pick<
    Service,
    'includedMinutesPerPeriod' | 'currentPeriodIncludedMinutesSnapshot' | 'updatedAt'
  >;
} {
  const {
    service,
    includedMinutesPerPeriod,
    updateCurrentPeriodSnapshot = true,
    nowISO,
  } = params;

  if (resolveServiceBillingType(service) === 'one_time') {
    return {
      valid: false,
      error: 'One-time services do not have recurring coverage period allowances.',
    };
  }

  if (
    includedMinutesPerPeriod !== null &&
    (!Number.isInteger(includedMinutesPerPeriod) ||
      includedMinutesPerPeriod < 0 ||
      includedMinutesPerPeriod > 1000000)
  ) {
    return {
      valid: false,
      error: 'Included support allowance must be null (no allowance), 0, or a positive integer number of minutes.',
    };
  }

  const nextCurrentSnapshot = updateCurrentPeriodSnapshot
    ? includedMinutesPerPeriod
    : service.currentPeriodIncludedMinutesSnapshot !== undefined
      ? service.currentPeriodIncludedMinutesSnapshot
      : includedMinutesPerPeriod;

  return {
    valid: true,
    updatedServiceFields: {
      includedMinutesPerPeriod,
      currentPeriodIncludedMinutesSnapshot: nextCurrentSnapshot,
      updatedAt: nowISO,
    },
  };
}

export interface ServiceEffortSummary {
  isRecurring: boolean;
  periods: ServiceCoveragePeriodDescriptor[];
  selectedPeriod: ServiceCoveragePeriodDescriptor | null;
  allowanceState: 'not_configured' | 'zero_included' | 'configured' | 'not_applicable';
  allowanceLabel: string;
  allowanceMinutes: number | null;
  includedMinutesAllowance: number | null;
  totalLoggedMinutes: number;
  includedLoggedMinutes: number;
  includedMinutesLogged: number;
  additionalBillableMinutes: number;
  internalMinutes: number;
  legacyUnattributedMinutes: number;
  remainingIncludedMinutes: number | null;
  overrunMinutes: number | null;
  allowanceOverrunMinutes: number | null;
  usagePercent: number | null;
  relatedRequests: SupportRequest[];
  byContributor: ScopedTimeAggregationResult['byContributor'];
}

/**
 * Computes the effort & coverage-period allowance summary for a Service.
 * - For recurring services: scopes time entries to the selected coverage period `[coverageStart, coverageEnd]`
 *   (or `servicePeriodKey`), uses that period's snapshotted allowance, and distinguishes
 *   `not_configured` ("No allowance configured"), `zero_included` ("0h included"), and `configured` (> 0).
 * - For one-time services: aggregates all time entries linked to the service with `isRecurring: false`
 *   and `allowanceState: 'not_applicable'`.
 */
export function computeServiceEffortSummary(params: {
  service: Service;
  renewals: RenewalRecord[];
  charges?: Charge[];
  timeEntries: TimeEntry[];
  requests?: SupportRequest[];
  requestInternals?: Record<string, SupportRequestInternal>;
  internalMap?: Record<string, SupportRequestInternal>;
  tasks?: Task[];
  selectedPeriodKey?: string;
}): ServiceEffortSummary {
  const {
    service,
    renewals,
    timeEntries,
    requests = [],
    requestInternals,
    internalMap,
    tasks = [],
    selectedPeriodKey,
  } = params;
  const resolvedInternals = requestInternals || internalMap || {};

  const isRecurring = resolveServiceBillingType(service) === 'recurring';
  const serviceRequests = requests.filter((r) => r.serviceId === service.id);

  if (!isRecurring) {
    const agg = computeScopedTimeAggregation({
      scopeType: 'service',
      scopeId: service.id,
      timeEntries,
      tasks,
      requests,
      requestInternals: resolvedInternals,
    });

    return {
      isRecurring: false,
      periods: [],
      selectedPeriod: null,
      allowanceState: 'not_applicable',
      allowanceLabel: 'One-time service (no recurring period allowance)',
      allowanceMinutes: null,
      includedMinutesAllowance: null,
      totalLoggedMinutes: agg.totalMinutes,
      includedLoggedMinutes: agg.includedMinutes,
      includedMinutesLogged: agg.includedMinutes,
      additionalBillableMinutes: agg.additionalBillableMinutes,
      internalMinutes: agg.internalMinutes,
      legacyUnattributedMinutes: agg.legacyUnattributedMinutes,
      remainingIncludedMinutes: null,
      overrunMinutes: null,
      allowanceOverrunMinutes: null,
      usagePercent: null,
      relatedRequests: serviceRequests,
      byContributor: agg.byContributor,
    };
  }

  const periods = buildServiceCoveragePeriods(service, renewals);
  const selectedPeriod =
    (selectedPeriodKey
      ? periods.find((p) => p.periodKey === selectedPeriodKey)
      : periods.find((p) => p.isCurrentPeriod) || periods[0]) || null;

  // Match entries belonging to this service and selected coverage period
  const scopedTaskIds = new Set(
    tasks.filter((t) => t.serviceId === service.id).map((t) => t.id)
  );
  const scopedRequestIds = new Set(serviceRequests.map((r) => r.id));

  const matchingEntries = timeEntries.filter((e) => {
    const belongsToService =
      e.serviceId === service.id ||
      (!e.serviceId &&
        ((Boolean(e.taskId) && scopedTaskIds.has(e.taskId)) ||
          (Boolean(e.requestId) && scopedRequestIds.has(e.requestId))));
    if (!belongsToService) return false;
    if (!selectedPeriod) return true;
    if (e.servicePeriodKey) {
      if (e.servicePeriodKey === selectedPeriod.periodKey) return true;
      // Also check if workDate falls inside selectedPeriod when periodKey was from before a renewal
      return (
        e.workDate >= selectedPeriod.coverageStart &&
        e.workDate <= selectedPeriod.coverageEnd
      );
    }
    return (
      e.workDate >= selectedPeriod.coverageStart &&
      e.workDate <= selectedPeriod.coverageEnd
    );
  });

  const agg = computeScopedTimeAggregation({
    scopeType: 'service',
    scopeId: service.id,
    timeEntries: matchingEntries,
    tasks: selectedPeriod?.isCurrentPeriod ? tasks : [],
    requests: selectedPeriod?.isCurrentPeriod ? requests : [],
    requestInternals: selectedPeriod?.isCurrentPeriod ? resolvedInternals : {},
  });

  const rawAllowance = selectedPeriod
    ? selectedPeriod.allowanceMinutes
    : service.currentPeriodIncludedMinutesSnapshot !== undefined
      ? service.currentPeriodIncludedMinutesSnapshot
      : service.includedMinutesPerPeriod ?? null;

  const allowanceState: 'not_configured' | 'zero_included' | 'configured' =
    rawAllowance === null || rawAllowance === undefined
      ? 'not_configured'
      : rawAllowance === 0
        ? 'zero_included'
        : 'configured';

  const allowanceLabel =
    allowanceState === 'not_configured'
      ? 'No allowance configured'
      : allowanceState === 'zero_included'
        ? '0h included (all support billable)'
        : `${formatDurationMinutes(rawAllowance)} included per period`;

  const consumedIncludedMinutes = agg.includedMinutes + agg.legacyUnattributedMinutes;
  const remainingIncludedMinutes =
    rawAllowance !== null && rawAllowance !== undefined
      ? Math.max(0, rawAllowance - consumedIncludedMinutes)
      : null;
  const overrunMinutes =
    rawAllowance !== null && rawAllowance !== undefined
      ? Math.max(0, consumedIncludedMinutes - rawAllowance)
      : null;
  const usagePercent =
    rawAllowance !== null && rawAllowance !== undefined
      ? rawAllowance > 0
        ? Math.round((consumedIncludedMinutes / rawAllowance) * 1000) / 10
        : consumedIncludedMinutes > 0
          ? 100
          : 0
      : null;

  const periodRequests = selectedPeriod
    ? serviceRequests.filter((r) => {
        const createdDate = (r.createdAt || '').slice(0, 10);
        return (
          !createdDate ||
          (createdDate >= selectedPeriod.coverageStart &&
            createdDate <= selectedPeriod.coverageEnd)
        );
      })
    : serviceRequests;

  return {
    isRecurring: true,
    periods,
    selectedPeriod,
    allowanceState,
    allowanceLabel,
    allowanceMinutes: rawAllowance ?? null,
    includedMinutesAllowance: rawAllowance ?? null,
    totalLoggedMinutes: agg.totalMinutes,
    includedLoggedMinutes: consumedIncludedMinutes,
    includedMinutesLogged: consumedIncludedMinutes,
    additionalBillableMinutes: agg.additionalBillableMinutes,
    internalMinutes: agg.internalMinutes,
    legacyUnattributedMinutes: agg.legacyUnattributedMinutes,
    remainingIncludedMinutes,
    overrunMinutes,
    allowanceOverrunMinutes: overrunMinutes,
    usagePercent,
    relatedRequests: periodRequests,
    byContributor: agg.byContributor,
  };
}

/**
 * Validates and prepares an Owner-only `MemberCostRate` record.
 */
export function validateAndPrepareMemberCostRate(params: {
  id?: string;
  workspaceId: string;
  userId: string;
  userDisplayName: string;
  userEmail?: string;
  hourlyCostMinor: number;
  currency: CurrencyCode;
  effectiveFrom: string;
  effectiveTo?: string;
  notes?: string;
  isDemo?: boolean;
  actorUid: string;
  nowISO: string;
}): {
  valid: boolean;
  error?: string;
  costRate?: MemberCostRate;
} {
  const {
    id,
    workspaceId,
    userId,
    userDisplayName,
    userEmail = '',
    hourlyCostMinor,
    currency,
    effectiveFrom,
    effectiveTo = '',
    notes = '',
    isDemo = false,
    actorUid,
    nowISO,
  } = params;

  if (!workspaceId || !userId || !actorUid) {
    return { valid: false, error: 'Workspace and team member are required.' };
  }
  if (!Number.isInteger(hourlyCostMinor) || hourlyCostMinor < 0 || hourlyCostMinor > 100000000) {
    return {
      valid: false,
      error: 'Hourly cost rate must be a non-negative integer minor-unit amount.',
    };
  }
  if (!['EUR', 'USD', 'GBP'].includes(currency)) {
    return { valid: false, error: 'Select a valid currency (EUR, USD, or GBP).' };
  }
  const cleanFrom = (effectiveFrom || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanFrom)) {
    return { valid: false, error: 'Enter a valid effective-from date (YYYY-MM-DD).' };
  }
  const cleanTo = (effectiveTo || '').trim();
  if (cleanTo && (!/^\d{4}-\d{2}-\d{2}$/.test(cleanTo) || cleanTo < cleanFrom)) {
    return {
      valid: false,
      error: 'Effective-to date must be empty or a valid YYYY-MM-DD date on or after effective-from.',
    };
  }

  const rateId = (
    id || `mcr_${userId.slice(0, 12)}_${cleanFrom.replace(/-/g, '')}_${Math.random().toString(36).slice(2, 6)}`
  )
    .replace(/[^a-zA-Z0-9_\-]/g, '')
    .slice(0, 120);

  const costRate: MemberCostRate = {
    id: rateId,
    workspaceId,
    userId,
    userDisplayName: (userDisplayName || 'Studio Member').trim().slice(0, 120),
    userEmail: userEmail.trim().toLowerCase().slice(0, 254),
    hourlyCostMinor,
    currency,
    effectiveFrom: cleanFrom,
    effectiveTo: cleanTo,
    notes: notes.trim().slice(0, 1000),
    isDemo: Boolean(isDemo),
    createdBy: actorUid,
    updatedBy: actorUid,
    createdAt: nowISO,
    updatedAt: nowISO,
  };

  return {
    valid: true,
    costRate,
  };
}

/**
 * Resolves the applicable `MemberCostRate` for a user on a given `workDate` (`YYYY-MM-DD`) and `currency`.
 * - Picks the rate with the latest `effectiveFrom <= workDate` (and `!effectiveTo || effectiveTo >= workDate`).
 * - Never fabricates a `0` rate when no matching rate exists: returns `rate: null`.
 */
export function resolveApplicableMemberCostRate(params: {
  userId: string;
  workDate: string;
  currency: CurrencyCode;
  costRates: MemberCostRate[];
}): {
  rate: MemberCostRate | null;
  hasCurrencyMismatch: boolean;
} {
  const { userId, workDate, currency, costRates } = params;
  const cleanDate = (workDate || '').trim().slice(0, 10);

  const userRatesOnDate = costRates.filter(
    (r) =>
      r.userId === userId &&
      r.effectiveFrom <= cleanDate &&
      (!r.effectiveTo || r.effectiveTo >= cleanDate)
  );

  const matchingCurrencyRates = userRatesOnDate
    .filter((r) => r.currency === currency)
    .sort((a, b) => {
      const cmp = b.effectiveFrom.localeCompare(a.effectiveFrom);
      if (cmp !== 0) return cmp;
      return (b.updatedAt || '').localeCompare(a.updatedAt || '');
    });

  if (matchingCurrencyRates.length > 0) {
    return {
      rate: matchingCurrencyRates[0],
      hasCurrencyMismatch: false,
    };
  }

  return {
    rate: null,
    hasCurrencyMismatch: userRatesOnDate.length > 0,
  };
}

/**
 * Builds an immutable `TimeEntryCostSnapshot` for a `TimeEntry`.
 * - If a valid rate applies on `entry.workDate` in `currency`, computes `laborCostMinor = Math.round((durationMinutes * hourlyCostMinor) / 60)`.
 * - If no rate applies, sets `hourlyCostMinorSnapshot: null`, `laborCostMinor: null`, and `costStatus: 'missing_rate'` (never 0).
 */
export function buildTimeEntryCostSnapshot(params: {
  entry: Pick<TimeEntry, 'id' | 'workspaceId' | 'userId' | 'workDate' | 'durationMinutes'>;
  currency: CurrencyCode;
  costRates: MemberCostRate[];
  actorUid: string;
  nowISO: string;
}): TimeEntryCostSnapshot {
  const { entry, currency, costRates, actorUid, nowISO } = params;
  const { rate } = resolveApplicableMemberCostRate({
    userId: entry.userId,
    workDate: entry.workDate,
    currency,
    costRates,
  });

  if (!rate) {
    return {
      id: entry.id,
      workspaceId: entry.workspaceId,
      timeEntryId: entry.id,
      userId: entry.userId,
      workDate: entry.workDate,
      durationMinutes: entry.durationMinutes,
      currency,
      hourlyCostMinorSnapshot: null,
      laborCostMinor: null,
      costStatus: 'missing_rate',
      memberCostRateId: '',
      snapshottedAt: nowISO,
      snapshottedBy: actorUid,
    };
  }

  const laborCostMinor = Math.round((entry.durationMinutes * rate.hourlyCostMinor) / 60);

  return {
    id: entry.id,
    workspaceId: entry.workspaceId,
    timeEntryId: entry.id,
    userId: entry.userId,
    workDate: entry.workDate,
    durationMinutes: entry.durationMinutes,
    currency: rate.currency,
    hourlyCostMinorSnapshot: rate.hourlyCostMinor,
    laborCostMinor,
    costStatus: 'known',
    memberCostRateId: rate.id,
    snapshottedAt: nowISO,
    snapshottedBy: actorUid,
  };
}

export interface OwnerContributionBreakdown {
  knownLaborCostMinor: number;
  pricedEntryMinutes: number;
  unpricedEntryMinutes: number;
  legacyUnattributedMinutes: number;
  totalMissingCostMinutes: number;
  attributableDirectExpenseMinor: number;
  excludedSharedExpensesCount: number;
  hasServiceDirectCostOverlap: boolean;
  estimatedContributionMinor: number | null;
  isIncompleteCost: boolean;
  disclosures: string[];
}

export interface ProjectFinancialEffortSummary {
  currency: CurrencyCode;
  hasCurrencyMismatch: boolean;
  agreedOneTimeFeeMinor: number;
  isFeeAmbiguous: boolean;
  chargesIssuedMinor: number;
  paymentsReceivedMinor: number;
  outstandingBalanceMinor: number;
  totalLoggedMinutes: number;
  effectiveFeePerHourMinor: number | null;
  effectiveFeeUnavailableReason: string;
  effectiveFeeBasisNote: string;
  ownerContribution: OwnerContributionBreakdown | null;
}

/**
 * Computes the commercial, cash-flow, effort, effective hourly rate, and (when `includeOwnerCosts: true`)
 * Owner-only estimated contribution summary for a Project.
 * - Never combines commercial value, charges issued, payments received, or costs into a single misleading figure.
 * - Calculates `effectiveFeePerHourMinor` ONLY when an unambiguous one-time fee > 0 exists, `totalLoggedMinutes > 0`,
 *   and currencies match.
 * - Never exposes `ownerContribution` when `includeOwnerCosts` is false.
 */
export function computeProjectFinancialEffortSummary(params: {
  project: Project;
  quotes?: Quote[];
  charges?: Charge[];
  timeEntries: TimeEntry[];
  tasks?: Task[];
  requests?: SupportRequest[];
  requestInternals?: Record<string, SupportRequestInternal>;
  includeOwnerCosts?: boolean;
  costSnapshots?: Record<string, TimeEntryCostSnapshot>;
  costRates?: MemberCostRate[];
  expenses?: Expense[];
  websites?: Website[];
  services?: Service[];
}): ProjectFinancialEffortSummary {
  const {
    project,
    quotes = [],
    charges = [],
    timeEntries,
    tasks = [],
    requests = [],
    requestInternals = {},
    includeOwnerCosts = false,
    costSnapshots = {},
    costRates = [],
    expenses = [],
    websites = [],
    services = [],
  } = params;

  const currency = project.currency;
  const agg = computeScopedTimeAggregation({
    scopeType: 'project',
    scopeId: project.id,
    timeEntries,
    tasks,
    requests,
    requestInternals,
  });

  // Resolve non-void project charges
  const projectCharges = charges.filter(
    (c) =>
      !c.isVoid &&
      c.workspaceId === project.workspaceId &&
      c.clientId === project.clientId &&
      (c.projectId === project.id ||
        ((c.sourceType === 'project' || (c.sourceType as string) === 'project_milestone') &&
          c.sourceId === project.id) ||
        (Boolean(c.quoteId) &&
          quotes.some(
            (q) => q.id === c.quoteId && q.conversion?.projectId === project.id
          )) ||
        (c.sourceType === 'additional_work' &&
          requests.some((r) => r.id === c.sourceId && r.projectId === project.id)))
  );

  let hasCurrencyMismatch = false;
  let chargesIssuedMinor = 0;
  let paymentsReceivedMinor = 0;
  let outstandingBalanceMinor = 0;

  const seenChargeIds = new Set<string>();
  for (const chg of projectCharges) {
    if (seenChargeIds.has(chg.id)) continue;
    seenChargeIds.add(chg.id);
    if (chg.currency !== currency) {
      hasCurrencyMismatch = true;
      continue;
    }
    chargesIssuedMinor += chg.amountMinor;
    paymentsReceivedMinor += chg.paidMinor;
    outstandingBalanceMinor += chg.remainingMinor;
  }

  // Resolve agreed one-time project fee without double-counting project.agreedFeeMinor and converted quote
  const baseProjectValueMinor = Math.max(
    0,
    Math.trunc(project.agreedFeeMinor ?? (project as any).valueMinor ?? 0)
  );

  // Add approved billable Change Request one-time totals that are not already folded into project.valueMinor
  let approvedChangeRequestsOneTimeMinor = 0;
  const projectChangeRequests = requests.filter(
    (r) =>
      r.projectId === project.id &&
      resolveRequestType(r) === 'change_request' &&
      ['approved', 'in_progress', 'completed'].includes(resolveChangeWorkflowState(r))
  );

  for (const cr of projectChangeRequests) {
    const prop = cr.approvedProposalSnapshot || cr.currentProposal;
    if (prop && prop.scopeAssessment === 'additional_billable_work') {
      if (prop.currency && prop.currency !== currency) {
        hasCurrencyMismatch = true;
      } else {
        approvedChangeRequestsOneTimeMinor += Math.max(0, prop.oneTimeTotalMinor || 0);
      }
    }
  }

  const agreedOneTimeFeeMinor = baseProjectValueMinor + approvedChangeRequestsOneTimeMinor;
  const isFeeAmbiguous = hasCurrencyMismatch || agreedOneTimeFeeMinor <= 0;

  let effectiveFeePerHourMinor: number | null = null;
  let effectiveFeeUnavailableReason = '';

  if (hasCurrencyMismatch) {
    effectiveFeeUnavailableReason =
      'Not available — linked commercial records use mixed currencies.';
  } else if (agreedOneTimeFeeMinor <= 0) {
    effectiveFeeUnavailableReason = 'Not available — no agreed one-time project fee is set.';
  } else if (agg.totalMinutes <= 0) {
    effectiveFeeUnavailableReason = 'Not available — no time logged on this project yet.';
  } else {
    effectiveFeePerHourMinor = Math.round((agreedOneTimeFeeMinor * 60) / agg.totalMinutes);
  }

  const effectiveFeeBasisNote =
    'Based on agreed one-time project fee (not cash collected); excludes recurring service subscriptions.';

  if (!includeOwnerCosts) {
    return {
      currency,
      hasCurrencyMismatch,
      agreedOneTimeFeeMinor,
      isFeeAmbiguous,
      chargesIssuedMinor,
      paymentsReceivedMinor,
      outstandingBalanceMinor,
      totalLoggedMinutes: agg.totalMinutes,
      effectiveFeePerHourMinor,
      effectiveFeeUnavailableReason,
      effectiveFeeBasisNote,
      ownerContribution: null,
    };
  }

  // Compute Owner-only labor cost and attributable direct expenses
  let knownLaborCostMinor = 0;
  let pricedEntryMinutes = 0;
  let unpricedEntryMinutes = 0;

  for (const entryId of agg.distinctEntryIds) {
    const entry = timeEntries.find((e) => e.id === entryId);
    if (!entry) continue;

    // Preserve immutable historical snapshot when available and duration/date/user match
    const snapshot = costSnapshots[entry.id];
    if (
      snapshot &&
      snapshot.durationMinutes === entry.durationMinutes &&
      snapshot.workDate === entry.workDate &&
      snapshot.userId === entry.userId
    ) {
      if (
        snapshot.costStatus === 'known' &&
        snapshot.laborCostMinor !== null &&
        snapshot.currency === currency
      ) {
        knownLaborCostMinor += snapshot.laborCostMinor;
        pricedEntryMinutes += entry.durationMinutes;
      } else {
        unpricedEntryMinutes += entry.durationMinutes;
      }
      continue;
    }

    // Fallback to live effective-date rate lookup when snapshot document isn't materialized yet
    const computedSnap = buildTimeEntryCostSnapshot({
      entry,
      currency,
      costRates,
      actorUid: entry.createdBy,
      nowISO: entry.updatedAt,
    });
    if (
      computedSnap.costStatus === 'known' &&
      computedSnap.laborCostMinor !== null &&
      computedSnap.currency === currency
    ) {
      knownLaborCostMinor += computedSnap.laborCostMinor;
      pricedEntryMinutes += entry.durationMinutes;
    } else {
      unpricedEntryMinutes += entry.durationMinutes;
    }
  }

  // Attributable direct expenses (non-void expenses linked specifically to this project's one-time services or single asset, excluding shared costs)
  const projectOneTimeServiceIds = new Set(
    services
      .filter((s) => s.projectId === project.id && resolveServiceBillingType(s) === 'one_time')
      .map((s) => s.id)
  );

  let attributableDirectExpenseMinor = 0;
  let excludedSharedExpensesCount = 0;
  const seenExpenseIds = new Set<string>();

  for (const exp of expenses) {
    if (exp.status === 'voided' || seenExpenseIds.has(exp.id)) continue;
    const linksProjectService = (exp.linkedServiceIds || []).some((sid) =>
      projectOneTimeServiceIds.has(sid)
    );
    const linksProjectAsset = Boolean(
      project.websiteId && (exp.linkedAssetIds || []).includes(project.websiteId)
    );
    if (!linksProjectService && !linksProjectAsset) continue;

    seenExpenseIds.add(exp.id);
    const sharedCheck = isSharedCostRecord(exp, websites, services);
    if (sharedCheck.isShared) {
      excludedSharedExpensesCount += 1;
      continue;
    }
    if (exp.currency === currency) {
      attributableDirectExpenseMinor += exp.amountMinor;
    }
  }

  const totalMissingCostMinutes = unpricedEntryMinutes + agg.legacyUnattributedMinutes;
  const isIncompleteCost =
    totalMissingCostMinutes > 0 || excludedSharedExpensesCount > 0 || hasCurrencyMismatch;

  const disclosures: string[] = [];
  if (unpricedEntryMinutes > 0) {
    disclosures.push(
      `${formatDurationMinutes(
        unpricedEntryMinutes
      )} of logged time has no matching member cost rate and is excluded from labor cost.`
    );
  }
  if (agg.legacyUnattributedMinutes > 0) {
    disclosures.push(
      `${formatDurationMinutes(
        agg.legacyUnattributedMinutes
      )} of legacy unattributed time has unknown contributor cost.`
    );
  }
  if (excludedSharedExpensesCount > 0) {
    disclosures.push(
      `${excludedSharedExpensesCount} shared multi-asset/multi-service expense(s) are excluded to avoid arbitrary cost allocation.`
    );
  }
  disclosures.push(
    'Estimated contribution reflects agreed one-time project fee minus known labor and attributable direct expenses (not net accounting profit).'
  );

  const estimatedContributionMinor =
    agreedOneTimeFeeMinor > 0 && !hasCurrencyMismatch
      ? agreedOneTimeFeeMinor - knownLaborCostMinor - attributableDirectExpenseMinor
      : null;

  return {
    currency,
    hasCurrencyMismatch,
    agreedOneTimeFeeMinor,
    isFeeAmbiguous,
    chargesIssuedMinor,
    paymentsReceivedMinor,
    outstandingBalanceMinor,
    totalLoggedMinutes: agg.totalMinutes,
    effectiveFeePerHourMinor,
    effectiveFeeUnavailableReason,
    effectiveFeeBasisNote,
    ownerContribution: {
      knownLaborCostMinor,
      pricedEntryMinutes,
      unpricedEntryMinutes,
      legacyUnattributedMinutes: agg.legacyUnattributedMinutes,
      totalMissingCostMinutes,
      attributableDirectExpenseMinor,
      excludedSharedExpensesCount,
      hasServiceDirectCostOverlap: false,
      estimatedContributionMinor,
      isIncompleteCost,
      disclosures,
    },
  };
}

export interface ServiceFinancialEffortSummary {
  currency: CurrencyCode;
  isRecurring: boolean;
  periodFeeMinor: number;
  chargesIssuedMinor: number;
  paymentsReceivedMinor: number;
  outstandingBalanceMinor: number;
  totalLoggedMinutes: number;
  effectiveFeePerHourMinor: number | null;
  effectiveFeeUnavailableReason: string;
  effectiveFeeBasisNote: string;
  ownerContribution: OwnerContributionBreakdown | null;
}

/**
 * Computes the commercial, effort, effective hourly rate, and (when `includeOwnerCosts: true`)
 * Owner-only estimated contribution summary for a Service (for its selected coverage period if recurring,
 * or overall if one-time).
 * - Prevents double-counting `service.directCostMinor` and linked `Expense` records via `detectServiceCostOverlap`.
 */
export function computeServiceFinancialEffortSummary(params: {
  service: Service;
  effortSummary: ServiceEffortSummary;
  charges?: Charge[];
  timeEntries: TimeEntry[];
  includeOwnerCosts?: boolean;
  costSnapshots?: Record<string, TimeEntryCostSnapshot>;
  costRates?: MemberCostRate[];
  expenses?: Expense[];
  schedules?: RecurringExpenseSchedule[];
  websites?: Website[];
  services?: Service[];
}): ServiceFinancialEffortSummary {
  const {
    service,
    effortSummary,
    charges = [],
    timeEntries,
    includeOwnerCosts = false,
    costSnapshots = {},
    costRates = [],
    expenses = [],
    schedules = [],
    websites = [],
    services = [],
  } = params;

  const currency = effortSummary.selectedPeriod?.currency || service.currency;
  const periodFeeMinor =
    effortSummary.selectedPeriod?.sellingPriceMinor ?? service.sellingPriceMinor;

  // Match non-void charges for this service (and selected period if recurring)
  const serviceCharges = charges.filter((c) => {
    if (c.isVoid || c.workspaceId !== service.workspaceId) return false;
    const matchesService =
      c.serviceId === service.id || (c.coveredServiceIds || []).includes(service.id);
    if (!matchesService) return false;
    if (effortSummary.isRecurring && effortSummary.selectedPeriod) {
      if (c.periodKey && c.periodKey === effortSummary.selectedPeriod.periodKey) return true;
      if (
        effortSummary.selectedPeriod.chargeId &&
        c.id === effortSummary.selectedPeriod.chargeId
      ) {
        return true;
      }
      return false;
    }
    return true;
  });

  let chargesIssuedMinor = 0;
  let paymentsReceivedMinor = 0;
  let outstandingBalanceMinor = 0;
  for (const chg of serviceCharges) {
    if (chg.currency !== currency) continue;
    chargesIssuedMinor += chg.amountMinor;
    paymentsReceivedMinor += chg.paidMinor;
    outstandingBalanceMinor += chg.remainingMinor;
  }

  let effectiveFeePerHourMinor: number | null = null;
  let effectiveFeeUnavailableReason = '';
  if (periodFeeMinor <= 0) {
    effectiveFeeUnavailableReason = 'Not available — service selling price is zero.';
  } else if (effortSummary.totalLoggedMinutes <= 0) {
    effectiveFeeUnavailableReason =
      'Not available — no time logged for this service period yet.';
  } else {
    effectiveFeePerHourMinor = Math.round(
      (periodFeeMinor * 60) / effortSummary.totalLoggedMinutes
    );
  }

  const effectiveFeeBasisNote = effortSummary.isRecurring
    ? 'Based on agreed coverage-period service fee and hours logged in this period.'
    : 'Based on agreed one-time service fee and total hours logged on this service.';

  if (!includeOwnerCosts) {
    return {
      currency,
      isRecurring: effortSummary.isRecurring,
      periodFeeMinor,
      chargesIssuedMinor,
      paymentsReceivedMinor,
      outstandingBalanceMinor,
      totalLoggedMinutes: effortSummary.totalLoggedMinutes,
      effectiveFeePerHourMinor,
      effectiveFeeUnavailableReason,
      effectiveFeeBasisNote,
      ownerContribution: null,
    };
  }

  // Filter time entries in this service/period scope
  const selectedPeriod = effortSummary.selectedPeriod;
  const scopedEntries = timeEntries.filter((e) => {
    if (e.serviceId !== service.id) return false;
    if (!selectedPeriod) return true;
    if (e.servicePeriodKey && e.servicePeriodKey === selectedPeriod.periodKey) return true;
    return (
      e.workDate >= selectedPeriod.coverageStart && e.workDate <= selectedPeriod.coverageEnd
    );
  });

  let knownLaborCostMinor = 0;
  let pricedEntryMinutes = 0;
  let unpricedEntryMinutes = 0;
  const seenIds = new Set<string>();

  for (const entry of scopedEntries) {
    if (seenIds.has(entry.id)) continue;
    seenIds.add(entry.id);
    const snapshot = costSnapshots[entry.id];
    if (
      snapshot &&
      snapshot.durationMinutes === entry.durationMinutes &&
      snapshot.workDate === entry.workDate &&
      snapshot.userId === entry.userId
    ) {
      if (
        snapshot.costStatus === 'known' &&
        snapshot.laborCostMinor !== null &&
        snapshot.currency === currency
      ) {
        knownLaborCostMinor += snapshot.laborCostMinor;
        pricedEntryMinutes += entry.durationMinutes;
      } else {
        unpricedEntryMinutes += entry.durationMinutes;
      }
      continue;
    }

    const computedSnap = buildTimeEntryCostSnapshot({
      entry,
      currency,
      costRates,
      actorUid: entry.createdBy,
      nowISO: entry.updatedAt,
    });
    if (
      computedSnap.costStatus === 'known' &&
      computedSnap.laborCostMinor !== null &&
      computedSnap.currency === currency
    ) {
      knownLaborCostMinor += computedSnap.laborCostMinor;
      pricedEntryMinutes += entry.durationMinutes;
    } else {
      unpricedEntryMinutes += entry.durationMinutes;
    }
  }

  const overlapCheck = detectServiceCostOverlap(service, expenses, schedules);
  let attributableDirectExpenseMinor = 0;
  let excludedSharedExpensesCount = 0;

  const serviceExpenses = expenses.filter((e) => {
    if (e.status === 'voided') return false;
    if (!(e.linkedServiceIds || []).includes(service.id)) return false;
    if (selectedPeriod && e.coverageStartDate && e.coverageEndDate) {
      return (
        e.coverageStartDate >= selectedPeriod.coverageStart &&
        e.coverageStartDate <= selectedPeriod.coverageEnd
      );
    }
    return true;
  });

  for (const exp of serviceExpenses) {
    const shared = isSharedCostRecord(exp, websites, services);
    if (shared.isShared) {
      excludedSharedExpensesCount += 1;
      continue;
    }
    if (exp.currency === currency) {
      attributableDirectExpenseMinor += exp.amountMinor;
    }
  }

  // If no actual expenses are linked and no overlap exists, use directCostMinor estimate if present
  const periodDirectCostEstimate =
    selectedPeriod?.directCostMinor !== undefined
      ? selectedPeriod.directCostMinor
      : service.directCostMinor;

  if (
    attributableDirectExpenseMinor === 0 &&
    !overlapCheck.hasOverlap &&
    periodDirectCostEstimate !== null &&
    periodDirectCostEstimate !== undefined &&
    periodDirectCostEstimate > 0
  ) {
    attributableDirectExpenseMinor = periodDirectCostEstimate;
  }

  const totalMissingCostMinutes =
    unpricedEntryMinutes + effortSummary.legacyUnattributedMinutes;
  const isIncompleteCost =
    totalMissingCostMinutes > 0 ||
    excludedSharedExpensesCount > 0 ||
    overlapCheck.hasOverlap;

  const disclosures: string[] = [];
  if (unpricedEntryMinutes > 0) {
    disclosures.push(
      `${formatDurationMinutes(
        unpricedEntryMinutes
      )} of logged time has no matching member cost rate.`
    );
  }
  if (effortSummary.legacyUnattributedMinutes > 0) {
    disclosures.push(
      `${formatDurationMinutes(
        effortSummary.legacyUnattributedMinutes
      )} of legacy unattributed time has unknown contributor cost.`
    );
  }
  if (overlapCheck.hasOverlap) {
    disclosures.push(
      'Service has both a direct cost estimate and linked actual expenses; only non-shared actual expenses are deducted to avoid double-counting.'
    );
  }
  if (excludedSharedExpensesCount > 0) {
    disclosures.push(
      `${excludedSharedExpensesCount} shared expense(s) are excluded from single-service contribution.`
    );
  }

  const estimatedContributionMinor =
    periodFeeMinor - knownLaborCostMinor - attributableDirectExpenseMinor;

  return {
    currency,
    isRecurring: effortSummary.isRecurring,
    periodFeeMinor,
    chargesIssuedMinor,
    paymentsReceivedMinor,
    outstandingBalanceMinor,
    totalLoggedMinutes: effortSummary.totalLoggedMinutes,
    effectiveFeePerHourMinor,
    effectiveFeeUnavailableReason,
    effectiveFeeBasisNote,
    ownerContribution: {
      knownLaborCostMinor,
      pricedEntryMinutes,
      unpricedEntryMinutes,
      legacyUnattributedMinutes: effortSummary.legacyUnattributedMinutes,
      totalMissingCostMinutes,
      attributableDirectExpenseMinor,
      excludedSharedExpensesCount,
      hasServiceDirectCostOverlap: overlapCheck.hasOverlap,
      estimatedContributionMinor,
      isIncompleteCost,
      disclosures,
    },
  };
}

/**
 * Exports a filtered list of `TimeEntry` records to RFC 4180 CSV.
 * - Strictly omits internal cost rate and labor cost columns when `includeOwnerCosts` is false
 *   so non-owner studio members never export private labor cost data.
 */
export function exportTimeEntriesToCsv(params: {
  entries: TimeEntry[];
  clients?: Client[];
  projects?: Project[];
  tasks?: Task[];
  requests?: SupportRequest[];
  services?: Service[];
  includeOwnerCosts?: boolean;
  costSnapshots?: Record<string, TimeEntryCostSnapshot>;
  costRates?: MemberCostRate[];
  workspaceCurrency?: CurrencyCode;
}): string {
  const {
    entries,
    clients = [],
    projects = [],
    tasks = [],
    requests = [],
    services = [],
    includeOwnerCosts = false,
    costSnapshots = {},
    costRates = [],
    workspaceCurrency = 'EUR',
  } = params;

  const clientMap = new Map(clients.map((c) => [c.id, c.name]));
  const projectMap = new Map(projects.map((p) => [p.id, p.name]));
  const taskMap = new Map(tasks.map((t) => [t.id, t.title]));
  const requestMap = new Map(
    requests.map((r) => [r.id, `${r.requestNumber}: ${r.subject}`])
  );
  const serviceMap = new Map(services.map((s) => [s.id, s.name]));

  const escapeCsvCell = (val: string | number | null | undefined): string => {
    const str = val === null || val === undefined ? '' : String(val);
    if (/[",\r\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const baseHeaders = [
    'Entry ID',
    'Work Date',
    'Person',
    'Duration (Minutes)',
    'Duration (Hours)',
    'Classification',
    'Client',
    'Project',
    'Task',
    'Request',
    'Change Request',
    'Service',
    'Service Coverage Period',
    'Description',
    'Revision',
  ];

  const ownerHeaders = includeOwnerCosts
    ? ['Cost Currency', 'Hourly Cost Rate', 'Labor Cost', 'Cost Status']
    : [];

  const headerRow = [...baseHeaders, ...ownerHeaders].map(escapeCsvCell).join(',');

  const sortedEntries = [...entries].sort((a, b) => {
    const dCmp = b.workDate.localeCompare(a.workDate);
    if (dCmp !== 0) return dCmp;
    return (b.createdAt || '').localeCompare(a.createdAt || '');
  });

  const rows = sortedEntries.map((e) => {
    const hoursDecimal = (Math.round((e.durationMinutes / 60) * 100) / 100).toFixed(2);
    const baseCols = [
      e.id,
      e.workDate,
      e.userDisplayName,
      e.durationMinutes,
      hoursDecimal,
      formatTimeEntryClassificationLabel(e.classification),
      clientMap.get(e.clientId) || e.clientId,
      e.projectId ? projectMap.get(e.projectId) || e.projectId : '',
      e.taskId ? taskMap.get(e.taskId) || e.taskId : '',
      e.requestId ? requestMap.get(e.requestId) || e.requestId : '',
      e.changeRequestId ? requestMap.get(e.changeRequestId) || e.changeRequestId : '',
      e.serviceId ? serviceMap.get(e.serviceId) || e.serviceId : '',
      e.servicePeriodKey || '',
      e.description,
      e.revisionNumber || 1,
    ];

    if (!includeOwnerCosts) {
      return baseCols.map(escapeCsvCell).join(',');
    }

    const snap =
      costSnapshots[e.id] ||
      buildTimeEntryCostSnapshot({
        entry: e,
        currency: workspaceCurrency,
        costRates,
        actorUid: e.createdBy,
        nowISO: e.updatedAt,
      });

    const hourlyFormatted =
      snap.hourlyCostMinorSnapshot !== null
        ? (snap.hourlyCostMinorSnapshot / 100).toFixed(2)
        : '';
    const laborFormatted =
      snap.laborCostMinor !== null ? (snap.laborCostMinor / 100).toFixed(2) : '';

    const ownerCols = [
      snap.hourlyCostMinorSnapshot !== null ? snap.currency : '',
      hourlyFormatted,
      laborFormatted,
      snap.costStatus === 'known' ? 'Known' : 'Missing rate',
    ];

    return [...baseCols, ...ownerCols].map(escapeCsvCell).join(',');
  });

  return [headerRow, ...rows].join('\n');
}

// ============================================================================
// 21. Quote Follow-Ups, Manual Communication History, Decline Reasons & Sales Visibility
// ============================================================================

export const VALID_QUOTE_CONTACT_CHANNELS: readonly QuoteContactChannel[] = [
  'email',
  'phone',
  'meeting',
  'other',
];

/**
 * Determines whether a quote revision is currently eligible for active sales follow-up reminders and queues.
 * - Only current (`isCurrentRevision === true`), sent (`status === 'sent'`), non-expired
 *   (`deriveQuoteEffectiveStatus(quote, referenceDateISO) === 'sent'`) quotes are eligible.
 * - Draft, accepted, declined, expired, and superseded quotes NEVER generate routine sales follow-up reminders.
 */
export function isQuoteEligibleForSalesFollowUp(
  quote: Quote,
  referenceDateISO: string
): boolean {
  if (!quote.isCurrentRevision) return false;
  if (quote.status !== 'sent') return false;
  const effectiveStatus = deriveQuoteEffectiveStatus(quote, referenceDateISO);
  return effectiveStatus === 'sent';
}

/**
 * Evaluates the sales follow-up state for a quote in the workspace's date (`referenceDateISO`).
 * - A follow-up date passing (`nextFollowUpDate < referenceDateISO`) NEVER changes the quote's
 *   commercial status (`quote.status` or `deriveQuoteEffectiveStatus`).
 * - Closed (`accepted`, `declined`, `expired`), draft, and superseded (`!isCurrentRevision`) quotes
 *   always return `'closed_or_inactive'` with `isActionable: false` while preserving any historical
 *   `nextFollowUpDate` / `lastContactDate` fields on the record.
 */
export function deriveQuoteFollowUpState(
  quote: Quote,
  referenceDateISO: string
): {
  state: QuoteFollowUpDerivedState;
  isActionable: boolean;
  isOverdue: boolean;
  isDueToday: boolean;
  isAwaitingWithoutFollowUp: boolean;
  daysDelta: number | null;
  statusLabel: string;
} {
  if (!isQuoteEligibleForSalesFollowUp(quote, referenceDateISO)) {
    return {
      state: 'closed_or_inactive',
      isActionable: false,
      isOverdue: false,
      isDueToday: false,
      isAwaitingWithoutFollowUp: false,
      daysDelta: null,
      statusLabel: quote.nextFollowUpDate ? 'Closed (follow-up inactive)' : 'Inactive',
    };
  }

  const nextDate = (quote.nextFollowUpDate || '').trim();
  if (!nextDate) {
    return {
      state: 'awaiting_no_followup',
      isActionable: true,
      isOverdue: false,
      isDueToday: false,
      isAwaitingWithoutFollowUp: true,
      daysDelta: null,
      statusLabel: 'No follow-up set',
    };
  }

  const daysDelta = diffCalendarDays(nextDate, referenceDateISO);
  if (daysDelta < 0) {
    const overdueDays = Math.abs(daysDelta);
    return {
      state: 'overdue',
      isActionable: true,
      isOverdue: true,
      isDueToday: false,
      isAwaitingWithoutFollowUp: false,
      daysDelta,
      statusLabel:
        overdueDays === 1 ? 'Follow-up 1d overdue' : `Follow-up ${overdueDays}d overdue`,
    };
  }

  if (daysDelta === 0) {
    return {
      state: 'due_today',
      isActionable: true,
      isOverdue: false,
      isDueToday: true,
      isAwaitingWithoutFollowUp: false,
      daysDelta: 0,
      statusLabel: 'Follow-up due today',
    };
  }

  return {
    state: 'scheduled',
    isActionable: false,
    isOverdue: false,
    isDueToday: false,
    isAwaitingWithoutFollowUp: false,
    daysDelta,
    statusLabel: daysDelta === 1 ? 'Follow-up tomorrow' : `Follow-up in ${daysDelta}d`,
  };
}

/**
 * Validates and prepares an update to a quote's internal follow-up operational fields:
 * - `responsibleMemberUid` / `responsibleMemberName` (validated against `workspaceMembers`; never auto-assigned)
 * - `nextFollowUpDate` (`YYYY-MM-DD`)
 * - `nextActionNote`
 *
 * Strictly preserves the immutable client-facing quote snapshot (`issuerSnapshot`, `clientSnapshot`,
 * `lineItems`, totals, `revisionNumber`, `status`, `validUntilDate`, etc.).
 * Updating a follow-up NEVER creates a commercial revision or alters agreed terms.
 */
export function prepareQuoteFollowUpUpdate(params: {
  quote: Quote;
  action: 'schedule' | 'reschedule' | 'clear' | 'assign_member';
  responsibleMemberUid?: string;
  nextFollowUpDate?: string;
  nextActionNote?: string;
  workspaceMembers: WorkspaceMember[];
  actorUid: string;
  nowISO: string;
}): {
  updatedQuote: Quote;
  updatedFields: {
    responsibleMemberUid: string;
    responsibleMemberName: string;
    nextFollowUpDate: string;
    nextActionNote: string;
    updatedBy: string;
    updatedAt: string;
  };
} {
  const {
    quote,
    action,
    responsibleMemberUid,
    nextFollowUpDate,
    nextActionNote,
    workspaceMembers,
    actorUid,
    nowISO,
  } = params;

  if (!quote.isCurrentRevision && (action === 'schedule' || action === 'reschedule')) {
    throw new Error('Cannot schedule or reschedule a follow-up on a superseded quote revision.');
  }
  if (
    (quote.status === 'accepted' || quote.status === 'declined') &&
    (action === 'schedule' || action === 'reschedule')
  ) {
    throw new Error('Cannot schedule a sales follow-up on an already accepted or declined quote.');
  }

  let resolvedMemberUid = quote.responsibleMemberUid || '';
  let resolvedMemberName = quote.responsibleMemberName || '';

  if (responsibleMemberUid !== undefined) {
    const trimmedUid = responsibleMemberUid.trim();
    if (!trimmedUid) {
      resolvedMemberUid = '';
      resolvedMemberName = '';
    } else {
      const matchedMember = workspaceMembers.find(
        (m) => m.workspaceId === quote.workspaceId && m.userId === trimmedUid
      );
      if (!matchedMember) {
        throw new Error(
          'Responsible studio member must belong to the same workspace as the quote.'
        );
      }
      resolvedMemberUid = matchedMember.userId;
      resolvedMemberName = (matchedMember.displayName || matchedMember.email || trimmedUid)
        .trim()
        .slice(0, 120);
    }
  }

  let resolvedNextDate = quote.nextFollowUpDate || '';
  let resolvedNextNote =
    nextActionNote !== undefined
      ? nextActionNote.trim().slice(0, 500)
      : quote.nextActionNote || '';

  if (action === 'schedule' || action === 'reschedule') {
    const candidateDate = (nextFollowUpDate || '').trim();
    if (!candidateDate) {
      throw new Error('Select a follow-up date (YYYY-MM-DD).');
    }
    parseISODateParts(candidateDate); // Validates YYYY-MM-DD format
    resolvedNextDate = candidateDate;
  } else if (action === 'clear') {
    resolvedNextDate = '';
    resolvedNextNote = nextActionNote !== undefined ? nextActionNote.trim().slice(0, 500) : '';
  } else if (action === 'assign_member' && nextFollowUpDate !== undefined) {
    const candidateDate = nextFollowUpDate.trim();
    if (candidateDate) {
      parseISODateParts(candidateDate);
    }
    resolvedNextDate = candidateDate;
  }

  const updatedFields = {
    responsibleMemberUid: resolvedMemberUid,
    responsibleMemberName: resolvedMemberName,
    nextFollowUpDate: resolvedNextDate,
    nextActionNote: resolvedNextNote,
    updatedBy: actorUid,
    updatedAt: nowISO,
  };

  return {
    updatedQuote: {
      ...quote,
      ...updatedFields,
    },
    updatedFields,
  };
}

/**
 * Validates and prepares a manually recorded studio communication entry (`QuoteCommunicationLog`)
 * and derives the quote's updated `lastContactDate`, `lastContactAt`, `lastContactChannel`,
 * `lastContactSummary`, and explicit next follow-up disposition (`keep`, `reschedule`, or `clear`).
 *
 * - Never silently discards an existing `nextFollowUpDate`: requires an explicit `nextFollowUpDecision`.
 * - Clearly marks the entry with `isManualLog: true` (never claims automated email sending, open tracking, or call completion).
 * - Derives `lastContactDate` strictly from recorded communications in the workspace timezone.
 */
export function prepareQuoteCommunicationLog(params: {
  id: string;
  quote: Quote;
  contactedAt: string;
  workspaceTimezone?: string;
  channel: QuoteContactChannel;
  summary: string;
  outcome: string;
  nextFollowUpDecision: QuoteFollowUpNextActionDecision;
  rescheduledFollowUpDate?: string;
  nextActionNote?: string;
  existingLogs?: QuoteCommunicationLog[];
  actorUid: string;
  actorName: string;
  nowISO: string;
}): {
  communicationLog: QuoteCommunicationLog;
  updatedQuote: Quote;
  updatedQuoteFields: {
    lastContactDate: string;
    lastContactAt: string;
    lastContactChannel: QuoteContactChannel;
    lastContactSummary: string;
    nextFollowUpDate: string;
    nextActionNote: string;
    updatedBy: string;
    updatedAt: string;
  };
} {
  const {
    id,
    quote,
    contactedAt,
    workspaceTimezone = 'Europe/Athens',
    channel,
    summary,
    outcome,
    nextFollowUpDecision,
    rescheduledFollowUpDate,
    nextActionNote,
    existingLogs = [],
    actorUid,
    actorName,
    nowISO,
  } = params;

  if (!VALID_QUOTE_CONTACT_CHANNELS.includes(channel)) {
    throw new Error(`Invalid communication channel: ${channel}`);
  }

  const cleanSummary = summary.trim().slice(0, 1000);
  if (!cleanSummary) {
    throw new Error('Communication summary is required.');
  }

  const cleanOutcome = outcome.trim().slice(0, 500);
  if (!cleanOutcome) {
    throw new Error('Communication outcome is required.');
  }

  if (!['keep', 'reschedule', 'clear'].includes(nextFollowUpDecision)) {
    throw new Error(
      'Explicitly specify whether to keep, reschedule, or clear the next follow-up.'
    );
  }

  const rawContactedAt = contactedAt.trim() || nowISO;
  let contactDateISO = '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(rawContactedAt)) {
    parseISODateParts(rawContactedAt);
    contactDateISO = rawContactedAt;
  } else if (/^\d{4}-\d{2}-\d{2}T/.test(rawContactedAt)) {
    // If full ISO timestamp with Z or offset, evaluate date in workspaceTimezone; if local datetime-local (no offset), take YYYY-MM-DD prefix
    if (/[Z+\-]\d*:?\d*$/.test(rawContactedAt.slice(10))) {
      const parsed = new Date(rawContactedAt);
      if (Number.isNaN(parsed.getTime())) {
        throw new Error(`Invalid contact timestamp: ${rawContactedAt}`);
      }
      contactDateISO = getWorkspaceTodayISO(workspaceTimezone, parsed);
    } else {
      const prefix = rawContactedAt.slice(0, 10);
      parseISODateParts(prefix);
      contactDateISO = prefix;
    }
  } else {
    throw new Error('Contact date and time must be a valid ISO date or timestamp.');
  }

  let resolvedNextFollowUpDate = quote.nextFollowUpDate || '';
  let resolvedNextActionNote =
    nextActionNote !== undefined
      ? nextActionNote.trim().slice(0, 500)
      : quote.nextActionNote || '';

  if (nextFollowUpDecision === 'reschedule') {
    const candidate = (rescheduledFollowUpDate || '').trim();
    if (!candidate) {
      throw new Error('Select a new follow-up date when choosing to reschedule.');
    }
    parseISODateParts(candidate);
    resolvedNextFollowUpDate = candidate;
  } else if (nextFollowUpDecision === 'clear') {
    resolvedNextFollowUpDate = '';
    resolvedNextActionNote =
      nextActionNote !== undefined ? nextActionNote.trim().slice(0, 500) : '';
  }

  const communicationLog: QuoteCommunicationLog = {
    id,
    workspaceId: quote.workspaceId,
    quoteId: quote.id,
    rootQuoteId: quote.rootQuoteId || quote.id,
    quoteNumber: quote.quoteNumber,
    revisionNumber: quote.revisionNumber,
    clientId: quote.clientId,
    contactedAt: rawContactedAt.slice(0, 64),
    contactDate: contactDateISO,
    channel,
    summary: cleanSummary,
    outcome: cleanOutcome,
    nextFollowUpDecision,
    nextFollowUpDateAfter: resolvedNextFollowUpDate,
    nextActionNoteAfter: resolvedNextActionNote,
    actorUid,
    actorName: actorName.trim().slice(0, 120) || 'Studio Member',
    isManualLog: true,
    isDemo: quote.isDemo,
    createdAt: nowISO,
  };

  // Derive last contact from all recorded communications for this quote (or root quote chain)
  const relevantLogs = [
    ...existingLogs.filter((l) => l.quoteId === quote.id),
    communicationLog,
  ].sort((a, b) => {
    const dateCmp = b.contactDate.localeCompare(a.contactDate);
    if (dateCmp !== 0) return dateCmp;
    return b.contactedAt.localeCompare(a.contactedAt);
  });

  const latest = relevantLogs[0] || communicationLog;

  const updatedQuoteFields = {
    lastContactDate: latest.contactDate,
    lastContactAt: latest.contactedAt,
    lastContactChannel: latest.channel,
    lastContactSummary: latest.summary.slice(0, 240),
    nextFollowUpDate: resolvedNextFollowUpDate,
    nextActionNote: resolvedNextActionNote,
    updatedBy: actorUid,
    updatedAt: nowISO,
  };

  return {
    communicationLog,
    updatedQuote: {
      ...quote,
      ...updatedQuoteFields,
    },
    updatedQuoteFields,
  };
}

export interface QuoteStudioFilterOptions {
  statusFilter?: 'all' | QuoteStatus;
  clientFilter?: 'all' | string;
  responsibleFilter?: 'all' | 'my_quotes' | 'unassigned' | string;
  currentUserUid?: string;
  followUpFilter?:
    | 'all'
    | 'due_today'
    | 'overdue'
    | 'awaiting_no_followup'
    | 'scheduled';
  showSuperseded?: boolean;
  searchQuery?: string;
  workspaceTodayISO: string;
  clientNameMap?: ReadonlyMap<string, string>;
}

/**
 * Filters studio quotes according to status, client, responsible member (`my_quotes`, `unassigned`, or member UID),
 * follow-up queue state (`due_today`, `overdue`, `awaiting_no_followup`, `scheduled`), revision visibility, and search query.
 */
export function filterQuotesForStudioView(
  quotes: Quote[],
  options: QuoteStudioFilterOptions
): Quote[] {
  const {
    statusFilter = 'all',
    clientFilter = 'all',
    responsibleFilter = 'all',
    currentUserUid = '',
    followUpFilter = 'all',
    showSuperseded = false,
    searchQuery = '',
    workspaceTodayISO,
    clientNameMap,
  } = options;

  const token = searchQuery.trim().toLowerCase();

  return quotes.filter((q) => {
    if (!showSuperseded && !q.isCurrentRevision) return false;

    const effectiveStatus = deriveQuoteEffectiveStatus(q, workspaceTodayISO);
    if (statusFilter !== 'all' && effectiveStatus !== statusFilter) return false;
    if (clientFilter !== 'all' && q.clientId !== clientFilter) return false;

    if (responsibleFilter !== 'all') {
      const assignedUid = (q.responsibleMemberUid || '').trim();
      if (responsibleFilter === 'my_quotes') {
        if (!currentUserUid || assignedUid !== currentUserUid) return false;
      } else if (responsibleFilter === 'unassigned') {
        if (assignedUid !== '') return false;
      } else {
        if (assignedUid !== responsibleFilter) return false;
      }
    }

    if (followUpFilter !== 'all') {
      const followUp = deriveQuoteFollowUpState(q, workspaceTodayISO);
      if (followUpFilter === 'due_today' && !followUp.isDueToday) return false;
      if (followUpFilter === 'overdue' && !followUp.isOverdue) return false;
      if (
        followUpFilter === 'awaiting_no_followup' &&
        !followUp.isAwaitingWithoutFollowUp
      ) {
        return false;
      }
      if (followUpFilter === 'scheduled' && followUp.state !== 'scheduled') {
        return false;
      }
    }

    if (token) {
      const clientName = (
        q.clientSnapshot?.name ||
        clientNameMap?.get(q.clientId) ||
        ''
      ).toLowerCase();
      const responsibleName = (q.responsibleMemberName || '').toLowerCase();
      const matches =
        q.quoteNumber.toLowerCase().includes(token) ||
        q.title.toLowerCase().includes(token) ||
        clientName.includes(token) ||
        responsibleName.includes(token);
      if (!matches) return false;
    }

    return true;
  });
}

export interface QuoteCurrencyPipelineBucket {
  currency: CurrencyCode;
  sentQuotesCount: number;
  oneTimeTotalMinor: number;
  recurringMonthlyMinor: number;
  recurringAnnualMinor: number;
  recurringBiennialMinor: number;
}

export interface QuotesSalesSummary {
  currentSentQuotesCount: number;
  followUpsDueTodayCount: number;
  overdueFollowUpsCount: number;
  awaitingResponseNoFollowUpCount: number;
  /**
   * Prospective pipeline totals grouped strictly by currency for current, non-expired `sent` quote revisions.
   * One-time totals and recurring interval totals are kept separate and never summed across currencies.
   * Explicitly represents prospective open offers — never billed revenue or cash received.
   */
  pipelineByCurrency: QuoteCurrencyPipelineBucket[];
}

/**
 * Computes lightweight sales & follow-up visibility summaries across workspace quotes:
 * - Current sent quotes (current revision, non-expired `sent`)
 * - Follow-ups due today
 * - Overdue follow-ups
 * - Quotes awaiting response without a next action (`sent`, current revision, non-expired, no `nextFollowUpDate`)
 * - Monetary prospective pipeline grouped strictly by currency (`EUR`, `USD`, `GBP`), separating one-time and recurring intervals,
 *   and excluding draft, accepted, declined, expired, and superseded revisions.
 */
export function computeQuotesSalesSummary(
  quotes: Quote[],
  workspaceTodayISO: string
): QuotesSalesSummary {
  let currentSentQuotesCount = 0;
  let followUpsDueTodayCount = 0;
  let overdueFollowUpsCount = 0;
  let awaitingResponseNoFollowUpCount = 0;

  const currencyMap = new Map<CurrencyCode, QuoteCurrencyPipelineBucket>();

  for (const quote of quotes) {
    if (!quote.isCurrentRevision) continue;

    const effectiveStatus = deriveQuoteEffectiveStatus(quote, workspaceTodayISO);
    if (effectiveStatus !== 'sent') continue;

    currentSentQuotesCount += 1;

    const followUp = deriveQuoteFollowUpState(quote, workspaceTodayISO);
    if (followUp.isDueToday) {
      followUpsDueTodayCount += 1;
    } else if (followUp.isOverdue) {
      overdueFollowUpsCount += 1;
    } else if (followUp.isAwaitingWithoutFollowUp) {
      awaitingResponseNoFollowUpCount += 1;
    }

    const existingBucket = currencyMap.get(quote.currency) || {
      currency: quote.currency,
      sentQuotesCount: 0,
      oneTimeTotalMinor: 0,
      recurringMonthlyMinor: 0,
      recurringAnnualMinor: 0,
      recurringBiennialMinor: 0,
    };

    existingBucket.sentQuotesCount += 1;
    existingBucket.oneTimeTotalMinor += quote.oneTimeTotalMinor || 0;
    existingBucket.recurringMonthlyMinor += quote.recurringMonthlyMinor || 0;
    existingBucket.recurringAnnualMinor += quote.recurringAnnualMinor || 0;
    existingBucket.recurringBiennialMinor += quote.recurringBiennialMinor || 0;

    currencyMap.set(quote.currency, existingBucket);
  }

  const currencyOrder: CurrencyCode[] = ['EUR', 'USD', 'GBP'];
  const pipelineByCurrency = currencyOrder
    .filter((curr) => currencyMap.has(curr))
    .map((curr) => currencyMap.get(curr)!);

  return {
    currentSentQuotesCount,
    followUpsDueTodayCount,
    overdueFollowUpsCount,
    awaitingResponseNoFollowUpCount,
    pipelineByCurrency,
  };
}

/**
 * Prepares or updates a linked follow-up `Task` from a quote's follow-up panel.
 * - Quote follow-up fields remain the authoritative source of truth.
 * - Detects if an open task (`status !== 'done'`) already represents that quote's follow-up
 *   (via `quote.linkedFollowUpTaskId`, `task.sourceQuoteId === quote.id`, or deterministic ID `tsk_qfu_${quote.id}`)
 *   and updates it in place (`mode: 'update_existing'`) rather than creating a duplicate task.
 * - Completing a linked task in Tasks never marks the quote accepted, never clears future follow-ups,
 *   and never claims that client contact occurred.
 */
export function prepareQuoteFollowUpTaskPlan(params: {
  quote: Quote;
  client?: Client;
  existingTasks: Task[];
  actorUid: string;
  nowISO: string;
  workspaceTodayISO: string;
}): {
  mode: 'create' | 'update_existing';
  task: Task;
  quoteLinkedTaskId: string;
} {
  const { quote, client, existingTasks, actorUid, nowISO, workspaceTodayISO } = params;

  if (!quote.isCurrentRevision) {
    throw new Error('Cannot create a follow-up task for a superseded quote revision.');
  }

  const deterministicTaskId = `tsk_qfu_${quote.id}`
    .replace(/[^a-zA-Z0-9_\-]/g, '')
    .slice(0, 120);

  const existingOpenTask = existingTasks.find(
    (t) =>
      t.workspaceId === quote.workspaceId &&
      t.status !== 'done' &&
      (t.id === deterministicTaskId ||
        (quote.linkedFollowUpTaskId && t.id === quote.linkedFollowUpTaskId) ||
        t.sourceQuoteId === quote.id)
  );

  const clientDisplayName =
    quote.clientSnapshot?.name || client?.name || 'Client';
  const taskTitle = `Quote follow-up · ${quote.quoteNumber} (${clientDisplayName})`.slice(
    0,
    200
  );
  const taskDescription = (
    quote.nextActionNote?.trim()
      ? `Follow up on "${quote.title}" (${quote.quoteNumber}). Next action: ${quote.nextActionNote.trim()}`
      : `Follow up with ${clientDisplayName} regarding quote ${quote.quoteNumber} ("${quote.title}").`
  ).slice(0, 2000);
  const taskDueDate = (quote.nextFollowUpDate || '').trim() || workspaceTodayISO;
  const taskAssigneeName = (quote.responsibleMemberName || '').trim().slice(0, 120);

  if (existingOpenTask) {
    const updatedTask: Task = {
      ...existingOpenTask,
      clientId: quote.clientId,
      projectId: quote.linkedProjectId || existingOpenTask.projectId || '',
      title: taskTitle,
      description: taskDescription,
      dueDate: taskDueDate,
      assigneeName: taskAssigneeName || existingOpenTask.assigneeName,
      sourceQuoteId: quote.id,
      updatedAt: nowISO,
    };
    return {
      mode: 'update_existing',
      task: updatedTask,
      quoteLinkedTaskId: updatedTask.id,
    };
  }

  // If a completed ('done') task already occupied `deterministicTaskId`, suffix with date/timestamp so history is preserved
  const completedCollision = existingTasks.some((t) => t.id === deterministicTaskId);
  const newTaskId = completedCollision
    ? `${deterministicTaskId}_${taskDueDate.replace(/[^0-9]/g, '')}`.slice(0, 120)
    : deterministicTaskId;

  const newTask: Task = {
    id: newTaskId,
    workspaceId: quote.workspaceId,
    clientId: quote.clientId,
    projectId: quote.linkedProjectId || '',
    websiteId: '',
    serviceId: '',
    title: taskTitle,
    description: taskDescription,
    dueDate: taskDueDate,
    priority: 'medium',
    assigneeName: taskAssigneeName,
    status: 'todo',
    billingClassification: 'standard',
    timeSpentMinutes: 0,
    sourceQuoteId: quote.id,
    isDemo: quote.isDemo,
    createdBy: actorUid,
    createdAt: nowISO,
    updatedAt: nowISO,
  };

  return {
    mode: 'create',
    task: newTask,
    quoteLinkedTaskId: newTask.id,
  };
}

/**
 * Builds an in-app studio reminder notification (`PortalNotification` with `recipientScope: 'studio'`)
 * when a quote follow-up is due today or overdue in the workspace timezone.
 *
 * - Returns `null` if the quote is not eligible (`draft`, `accepted`, `declined`, `expired`, or `!isCurrentRevision`),
 *   has no `nextFollowUpDate`, or its `nextFollowUpDate` is in the future (`> workspaceTodayISO`).
 * - Returns `null` if an open linked follow-up `Task` already covers this exact quote and due date,
 *   preventing duplicate reminders across Tasks and Quotes for the same action.
 * - Uses deterministic ID `notif_qfu_${quote.id}_${nextFollowUpDate}` so repeated evaluations never duplicate
 *   the reminder, and rescheduling supersedes prior reminders.
 * - Unassigned quotes (`!quote.responsibleMemberUid`) are explicitly marked as unassigned and visible to all
 *   studio workspace members; assigned quotes identify the responsible studio member.
 */
export function buildQuoteFollowUpReminderNotification(params: {
  quote: Quote;
  clientName: string;
  workspaceTodayISO: string;
  existingTasks?: Task[];
  actorUid: string;
  nowISO: string;
}): PortalNotification | null {
  const {
    quote,
    clientName,
    workspaceTodayISO,
    existingTasks = [],
    actorUid,
    nowISO,
  } = params;

  const followUp = deriveQuoteFollowUpState(quote, workspaceTodayISO);
  if (!followUp.isDueToday && !followUp.isOverdue) {
    return null;
  }

  const nextDate = (quote.nextFollowUpDate || '').trim();
  if (!nextDate) return null;

  // Avoid duplicate reminders when an open linked follow-up task already tracks this exact due date
  const hasOpenTaskForSameDueDate = existingTasks.some(
    (t) =>
      t.workspaceId === quote.workspaceId &&
      t.status !== 'done' &&
      (t.id === quote.linkedFollowUpTaskId || t.sourceQuoteId === quote.id) &&
      t.dueDate === nextDate
  );
  if (hasOpenTaskForSameDueDate) {
    return null;
  }

  const cleanDateToken = nextDate.replace(/[^0-9]/g, '');
  const notificationId = `notif_qfu_${quote.id}_${cleanDateToken}`
    .replace(/[^a-zA-Z0-9_\-]/g, '')
    .slice(0, 120);
  const dedupeKey = `quote_followup:${quote.id}:${nextDate}`.slice(0, 180);

  const assignmentNote = quote.responsibleMemberName
    ? `Assigned to ${quote.responsibleMemberName}`
    : 'Unassigned (visible to all studio members)';

  const title = followUp.isOverdue
    ? `Quote follow-up overdue · ${quote.quoteNumber}`
    : `Quote follow-up due today · ${quote.quoteNumber}`;

  const summary = `${quote.quoteNumber} ("${quote.title}") for ${clientName} — follow-up scheduled for ${nextDate}${
    quote.nextActionNote ? ` (${quote.nextActionNote})` : ''
  } · ${assignmentNote}.`.slice(0, 500);

  return {
    id: notificationId,
    workspaceId: quote.workspaceId,
    recipientScope: 'studio',
    clientId: quote.clientId,
    category: 'quotes',
    dedupeKey,
    sourceEventId: dedupeKey,
    eventType: 'quote.followup_due',
    title: title.slice(0, 160),
    summary,
    message: summary,
    read: false,
    entityType: 'quote',
    entityId: quote.id,
    actionUrl: '#quotes',
    actorUid,
    readByUids: [],
    createdBy: actorUid,
    createdAt: nowISO,
    updatedAt: nowISO,
  };
}

/**
 * Finds any existing studio quote follow-up reminder notifications (`eventType === 'quote.followup_due'`)
 * for a given quote that are now obsolete because the follow-up was rescheduled, cleared, or the quote
 * was closed (`accepted`, `declined`, `expired`) or superseded (`!isCurrentRevision`).
 */
export function findObsoleteQuoteFollowUpNotificationIds(params: {
  quote: Quote;
  existingNotifications: PortalNotification[];
  workspaceTodayISO: string;
}): string[] {
  const { quote, existingNotifications, workspaceTodayISO } = params;
  const eligible = isQuoteEligibleForSalesFollowUp(quote, workspaceTodayISO);
  const activeDate = eligible ? (quote.nextFollowUpDate || '').trim() : '';
  const activeDedupeKey = activeDate ? `quote_followup:${quote.id}:${activeDate}` : '';

  return existingNotifications
    .filter(
      (n) =>
        n.workspaceId === quote.workspaceId &&
        n.recipientScope === 'studio' &&
        n.entityType === 'quote' &&
        n.entityId === quote.id &&
        (n.eventType === 'quote.followup_due' || n.id.startsWith(`notif_qfu_${quote.id}_`)) &&
        n.dedupeKey !== activeDedupeKey
    )
    .map((n) => n.id);
}

// ============================================================================
// Email & Password Authentication Domain Logic & Policy Validation
// ============================================================================

export const MIN_PASSWORD_LENGTH = 12;
export const MAX_PASSWORD_LENGTH = 256;

const EMAIL_REGEX = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;

/**
 * Validates an email address against RFC standards.
 */
export function isValidEmail(email: string): boolean {
  if (!email || typeof email !== 'string') return false;
  const trimmed = email.trim();
  if (trimmed.length === 0 || trimmed.length > 254) return false;
  return EMAIL_REGEX.test(trimmed);
}

/**
 * Enforces Yillee's password security policy:
 * - Minimum 12 characters for all accounts
 * - Maximum 256 characters
 * - Non-empty and not only whitespace
 */
export function validatePasswordStrength(password: string): {
  isValid: boolean;
  error?: string;
} {
  if (!password || typeof password !== 'string') {
    return { isValid: false, error: 'Password cannot be empty.' };
  }
  if (password.trim().length === 0) {
    return { isValid: false, error: 'Password cannot consist only of whitespace.' };
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    return {
      isValid: false,
      error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters long.`,
    };
  }
  if (password.length > MAX_PASSWORD_LENGTH) {
    return {
      isValid: false,
      error: `Password cannot exceed ${MAX_PASSWORD_LENGTH} characters.`,
    };
  }
  return { isValid: true };
}

export interface RegistrationValidationResult {
  isValid: boolean;
  errors: {
    fullName?: string;
    email?: string;
    password?: string;
    confirmPassword?: string;
  };
}

/**
 * Validates all fields for email & password account registration.
 */
export function validateRegistrationInput(params: {
  fullName: string;
  email: string;
  password: string;
  confirmPassword: string;
}): RegistrationValidationResult {
  const errors: RegistrationValidationResult['errors'] = {};

  const cleanName = (params.fullName || '').trim();
  if (!cleanName) {
    errors.fullName = 'Please enter your full name.';
  } else if (cleanName.length < 2) {
    errors.fullName = 'Full name must be at least 2 characters.';
  } else if (cleanName.length > 120) {
    errors.fullName = 'Full name cannot exceed 120 characters.';
  }

  const cleanEmail = (params.email || '').trim();
  if (!cleanEmail) {
    errors.email = 'Please enter your email address.';
  } else if (!isValidEmail(cleanEmail)) {
    errors.email = 'Please enter a valid email address.';
  }

  const pwdCheck = validatePasswordStrength(params.password);
  if (!pwdCheck.isValid) {
    errors.password = pwdCheck.error;
  }

  if (!params.confirmPassword) {
    errors.confirmPassword = 'Please confirm your password.';
  } else if (params.confirmPassword !== params.password) {
    errors.confirmPassword = 'Passwords do not match.';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

export interface LoginValidationResult {
  isValid: boolean;
  errors: {
    email?: string;
    password?: string;
  };
}

/**
 * Validates fields for email & password login.
 */
export function validateLoginInput(params: {
  email: string;
  password: string;
}): LoginValidationResult {
  const errors: LoginValidationResult['errors'] = {};

  const cleanEmail = (params.email || '').trim();
  if (!cleanEmail) {
    errors.email = 'Please enter your email address.';
  } else if (!isValidEmail(cleanEmail)) {
    errors.email = 'Please enter a valid email address.';
  }

  if (!params.password) {
    errors.password = 'Please enter your password.';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

/**
 * Validates email input for password reset requests.
 */
export function validatePasswordResetInput(email: string): {
  isValid: boolean;
  error?: string;
} {
  const cleanEmail = (email || '').trim();
  if (!cleanEmail) {
    return { isValid: false, error: 'Please enter your email address.' };
  }
  if (!isValidEmail(cleanEmail)) {
    return { isValid: false, error: 'Please enter a valid email address.' };
  }
  return { isValid: true };
}

/**
 * Sanitizes Firebase Authentication errors into clear, secure, and user-friendly messages.
 * Prevents account enumeration and internal token leaks.
 */
export function sanitizeFirebaseAuthErrorMessage(error: unknown): string {
  if (!error) return 'An unexpected authentication error occurred.';

  const code = (error as { code?: string })?.code || '';
  const message = error instanceof Error ? error.message : String(error);

  switch (code) {
    case 'auth/email-already-in-use':
      return 'An account with this email address already exists. Please use a different email address or sign in to that account.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email address or password. Please check your credentials and try again.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/weak-password':
      return `Password is too weak. Please use at least ${MIN_PASSWORD_LENGTH} characters.`;
    case 'auth/user-disabled':
      return 'This account has been disabled. Please contact your studio administrator.';
    case 'auth/too-many-requests':
      return 'Access to this account has been temporarily disabled due to many failed login attempts. Please wait a few minutes or reset your password.';
    case 'auth/network-request-failed':
      return 'Network connection failed. Please check your internet connection and try again.';
    case 'auth/credential-already-in-use':
      return 'This Google account or credential is already linked with another Yillee account.';
    case 'auth/account-exists-with-different-credential':
      return 'An account already exists with this email using a different sign-in method. Please sign in with that method first, then link your accounts in Settings.';
    case 'auth/requires-recent-login':
      return 'For your security, this sensitive account change requires recent authentication. Please verify your password or reauthenticate with Google to continue.';
    case 'auth/popup-closed-by-user':
      return 'Sign-in was cancelled before completion.';
    case 'auth/popup-blocked':
      return 'The authentication popup was blocked by your browser. Please allow popups for this site and try again.';
    case 'auth/provider-already-linked':
      return 'This authentication method is already linked to your Yillee account.';
    case 'auth/no-such-provider':
      return 'This authentication method is not currently linked to your Yillee account.';
    case 'auth/operation-not-allowed':
      return 'This authentication operation is not enabled or requires verification before completion.';
    case 'auth/expired-action-code':
      return 'This verification or email-change link has expired. Please request a new verification email from Settings.';
    case 'auth/invalid-action-code':
      return 'This verification link is invalid or has already been used.';
    default:
      if (message.includes('auth/')) {
        return 'Authentication failed. Please verify your credentials and try again.';
      }
      return message.length > 200 ? 'An unexpected authentication error occurred.' : message;
  }
}

/**
 * Classifies Firebase email action code (`applyActionCode`) errors into clear, actionable messages
 * for expired, already-used, or malformed verification or email-change links.
 */
export function classifyEmailActionError(error: unknown): string {
  const code = (error as { code?: string })?.code || '';
  const message = error instanceof Error ? error.message : String(error || '');

  if (code === 'auth/expired-action-code' || message.includes('auth/expired-action-code')) {
    return 'This email verification link has expired. Sign in and request a fresh verification email.';
  }
  if (code === 'auth/invalid-action-code' || message.includes('auth/invalid-action-code')) {
    return 'This email verification link is invalid or has already been used. If you already verified your email, click "I\'ve Verified My Email" below.';
  }
  if (code === 'auth/email-already-in-use' || message.includes('auth/email-already-in-use')) {
    return 'This email address is already associated with another Yillee account and cannot be applied.';
  }
  if (code === 'auth/user-disabled' || message.includes('auth/user-disabled')) {
    return 'This account has been disabled. Please contact your studio administrator.';
  }
  if (code === 'auth/user-not-found' || message.includes('auth/user-not-found')) {
    return 'No matching Yillee account was found for this verification link.';
  }
  return 'Could not verify email link. The link may have expired or already been used.';
}

/**
 * Builds optional Firebase `ActionCodeSettings` when a safe, non-preview HTTP/HTTPS origin is configured,
 * allowing users to return smoothly to Yillee after clicking email verification or password reset links.
 */
export function buildSafeActionCodeSettings(
  origin?: string
): { url: string; handleCodeInApp: false } | undefined {
  const safeOrigin = sanitizeSharedApplicationOrigin(origin || '');
  if (!safeOrigin) {
    return undefined;
  }
  return {
    url: safeOrigin,
    handleCodeInApp: false,
  };
}

/**
 * Validates input for creating a Studio Team Member invitation by email.
 */
export function validateWorkspaceMemberInvitationInput(params: {
  email: string;
  fullName?: string;
  role: WorkspaceRole;
}): {
  valid: boolean;
  normalizedEmail: string;
  normalizedFullName: string;
  role: WorkspaceRole;
  error?: string;
} {
  const normalizedEmail = (params.email || '').trim().toLowerCase();
  const normalizedFullName = (params.fullName || '').trim().slice(0, 120);
  const role = params.role;

  if (!normalizedEmail || !isValidEmail(normalizedEmail)) {
    return {
      valid: false,
      normalizedEmail,
      normalizedFullName,
      role: 'member',
      error: 'Enter a valid email address for the invited team member.',
    };
  }

  if (role !== 'member' && role !== 'owner') {
    return {
      valid: false,
      normalizedEmail,
      normalizedFullName,
      role: 'member',
      error: 'Role must be either "member" or "owner".',
    };
  }

  return {
    valid: true,
    normalizedEmail,
    normalizedFullName,
    role,
  };
}

// ============================================================================
// ACCOUNT IDENTITY & AUTHENTICATION MANAGEMENT v1.0
// ============================================================================

export interface AccountProviderDataItem {
  providerId: string;
  uid?: string;
  displayName?: string | null;
  email?: string | null;
}

export interface AccountAuthUserLike {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  displayName?: string | null;
  providerData: ReadonlyArray<AccountProviderDataItem>;
}

export interface AccountProviderStatus {
  uid: string;
  primaryEmail: string;
  emailVerified: boolean;
  linkedProviderIds: string[];
  providerCount: number;
  hasGoogle: boolean;
  hasPassword: boolean;
  googleEmail: string | null;
  passwordEmail: string | null;
  hasProviderEmailMismatch: boolean;
  canLinkGoogle: boolean;
  canSetPassword: boolean;
  canChangePassword: boolean;
  canUnlinkGoogle: boolean;
  unlinkGoogleBlockReason: string | null;
}

export const DISCONNECT_GOOGLE_MODAL_COPY = {
  title: 'Disconnect Google Account?',
  message:
    'You will no longer be able to sign in to this Yillee account using this Google account. Make sure you can sign in using your email address and password before continuing.',
  cancelLabel: 'Cancel',
  confirmLabel: 'Disconnect Google',
} as const;

/**
 * Inspects a Firebase Auth user's `providerData` and derives deterministic
 * provider connection flags, linked emails, mismatch awareness, and safe unlink eligibility.
 */
export function inspectUserAuthProviders(
  user: AccountAuthUserLike | null | undefined
): AccountProviderStatus {
  if (!user) {
    return {
      uid: '',
      primaryEmail: '',
      emailVerified: false,
      linkedProviderIds: [],
      providerCount: 0,
      hasGoogle: false,
      hasPassword: false,
      googleEmail: null,
      passwordEmail: null,
      hasProviderEmailMismatch: false,
      canLinkGoogle: false,
      canSetPassword: false,
      canChangePassword: false,
      canUnlinkGoogle: false,
      unlinkGoogleBlockReason: 'Not signed in.',
    };
  }

  const providerData = Array.isArray(user.providerData) ? user.providerData : [];
  const linkedProviderIds = Array.from(
    new Set(providerData.map((p) => p?.providerId).filter((id): id is string => Boolean(id)))
  );

  const googleEntry = providerData.find((p) => p?.providerId === 'google.com');
  const passwordEntry = providerData.find((p) => p?.providerId === 'password');

  const hasGoogle = linkedProviderIds.includes('google.com');
  const hasPassword = linkedProviderIds.includes('password');
  const primaryEmail = (user.email || '').trim().toLowerCase();
  const googleEmail = googleEntry?.email ? googleEntry.email.trim().toLowerCase() : null;
  const passwordEmail = passwordEntry?.email
    ? passwordEntry.email.trim().toLowerCase()
    : hasPassword && primaryEmail
    ? primaryEmail
    : null;

  const hasProviderEmailMismatch = Boolean(
    hasGoogle && googleEmail && primaryEmail && googleEmail !== primaryEmail
  );

  const providerCount = linkedProviderIds.length;
  const canLinkGoogle = Boolean(user.uid) && !hasGoogle;
  const canSetPassword = Boolean(user.uid) && !hasPassword && Boolean(primaryEmail);
  const canChangePassword = Boolean(user.uid) && hasPassword;

  let canUnlinkGoogle = false;
  let unlinkGoogleBlockReason: string | null = null;

  if (!hasGoogle) {
    unlinkGoogleBlockReason = 'Google is not currently connected to this account.';
  } else if (!hasPassword || providerCount <= 1) {
    unlinkGoogleBlockReason =
      'Google is your only active sign-in method. Set an Email & Password first before disconnecting Google.';
  } else if (!primaryEmail) {
    unlinkGoogleBlockReason =
      'A valid primary email address is required before disconnecting Google.';
  } else {
    canUnlinkGoogle = true;
  }

  return {
    uid: user.uid,
    primaryEmail,
    emailVerified: Boolean(user.emailVerified),
    linkedProviderIds,
    providerCount,
    hasGoogle,
    hasPassword,
    googleEmail,
    passwordEmail,
    hasProviderEmailMismatch,
    canLinkGoogle,
    canSetPassword,
    canChangePassword,
    canUnlinkGoogle,
    unlinkGoogleBlockReason,
  };
}

/**
 * Validates a user's request to change their primary account email via `verifyBeforeUpdateEmail`.
 */
export function validateChangeEmailInput(params: {
  currentEmail: string | null | undefined;
  newEmail: string;
  confirmEmail?: string;
}): {
  valid: boolean;
  normalizedNewEmail: string;
  normalizedCurrentEmail: string;
  error?: string;
} {
  const normalizedCurrentEmail = (params.currentEmail || '').trim().toLowerCase();
  const normalizedNewEmail = (params.newEmail || '').trim().toLowerCase();
  const normalizedConfirm =
    params.confirmEmail !== undefined ? params.confirmEmail.trim().toLowerCase() : normalizedNewEmail;

  if (!normalizedNewEmail || !isValidEmail(normalizedNewEmail)) {
    return {
      valid: false,
      normalizedNewEmail,
      normalizedCurrentEmail,
      error: 'Please enter a valid email address.',
    };
  }

  if (normalizedNewEmail === normalizedCurrentEmail) {
    return {
      valid: false,
      normalizedNewEmail,
      normalizedCurrentEmail,
      error: 'The new email address must be different from your current email address.',
    };
  }

  if (params.confirmEmail !== undefined && normalizedNewEmail !== normalizedConfirm) {
    return {
      valid: false,
      normalizedNewEmail,
      normalizedCurrentEmail,
      error: 'New email address and confirmation email do not match.',
    };
  }

  return {
    valid: true,
    normalizedNewEmail,
    normalizedCurrentEmail,
  };
}

/**
 * Enforces safety constraints before unlinking an authentication provider.
 * Ensures the user never unlinks their last remaining provider and requires
 * verified password knowledge before disconnecting Google.
 */
export function validateProviderUnlinkSafety(params: {
  user: AccountAuthUserLike | null | undefined;
  providerIdToUnlink: string;
  passwordVerified?: boolean;
}): {
  allowed: boolean;
  error?: string;
} {
  const { user, providerIdToUnlink, passwordVerified = false } = params;
  if (!user || !user.uid) {
    return { allowed: false, error: 'You must be signed in to manage authentication methods.' };
  }

  const status = inspectUserAuthProviders(user);

  if (!status.linkedProviderIds.includes(providerIdToUnlink)) {
    return {
      allowed: false,
      error: 'This authentication method is not currently linked to your Yillee account.',
    };
  }

  if (status.providerCount <= 1) {
    return {
      allowed: false,
      error:
        'You cannot disconnect your only sign-in method. Link another authentication method first so you are not locked out of your account.',
    };
  }

  if (providerIdToUnlink === 'password') {
    return {
      allowed: false,
      error:
        'Email & Password sign-in cannot be disconnected directly. You can change your password at any time.',
    };
  }

  if (providerIdToUnlink === 'google.com') {
    if (!status.hasPassword) {
      return {
        allowed: false,
        error:
          'Set an Email & Password on your account before disconnecting Google so you retain access.',
      };
    }
    if (!status.primaryEmail) {
      return {
        allowed: false,
        error: 'Your account must have a valid primary email address before disconnecting Google.',
      };
    }
    if (!passwordVerified) {
      return {
        allowed: false,
        error:
          'Please confirm your account password to verify you can sign in with Email & Password before disconnecting Google.',
      };
    }
  }

  return { allowed: true };
}

/**
 * Validates input when changing an existing Email & Password credential.
 */
export function validatePasswordChangeInput(params: {
  currentPassword: string;
  newPassword: string;
  confirmNewPassword: string;
}): {
  valid: boolean;
  error?: string;
} {
  const { currentPassword, newPassword, confirmNewPassword } = params;
  if (!currentPassword) {
    return { valid: false, error: 'Please enter your current password.' };
  }
  const strength = validatePasswordStrength(newPassword);
  if (!strength.isValid) {
    return { valid: false, error: strength.error };
  }
  if (newPassword !== confirmNewPassword) {
    return { valid: false, error: 'New password and confirmation do not match.' };
  }
  if (currentPassword === newPassword) {
    return { valid: false, error: 'New password must be different from your current password.' };
  }
  return { valid: true };
}

/**
 * Builds a safe, non-destructive Firestore `/users/{uid}` update payload after a confirmed
 * Firebase Authentication email update or profile displayName change.
 *
 * Strictly preserves:
 * - uid
 * - notificationPreferences
 * - activeWorkspaceId
 * - themePreference
 * - reducedTransparency
 * - dismissedSetupChecklists
 * - createdAt
 */
export function buildSynchronizedUserProfileUpdate(params: {
  authUser: {
    uid: string;
    email: string | null;
    emailVerified: boolean;
    displayName?: string | null;
  };
  existingProfile: UserProfile;
  displayNameOverride?: string;
  nowISO?: string;
}): {
  shouldUpdate: boolean;
  emailChanged: boolean;
  displayNameChanged: boolean;
  patch: {
    email: string;
    displayName: string;
    updatedAt: string;
  };
  mergedProfile: UserProfile;
} {
  const { authUser, existingProfile, displayNameOverride, nowISO = new Date().toISOString() } = params;

  if (!authUser.uid || authUser.uid !== existingProfile.uid) {
    throw new Error('Cannot synchronize profile: authenticated UID does not match profile UID.');
  }

  const verifiedAuthEmail =
    authUser.emailVerified && authUser.email
      ? authUser.email.trim().toLowerCase()
      : existingProfile.email.trim().toLowerCase();

  const nextDisplayName =
    displayNameOverride !== undefined
      ? displayNameOverride.trim()
      : existingProfile.displayName || (authUser.displayName || '').trim();

  const emailChanged = verifiedAuthEmail !== (existingProfile.email || '').trim().toLowerCase();
  const displayNameChanged = nextDisplayName !== (existingProfile.displayName || '');
  const shouldUpdate = emailChanged || displayNameChanged;

  const patch = {
    email: verifiedAuthEmail,
    displayName: nextDisplayName,
    updatedAt: nowISO,
  };

  const mergedProfile: UserProfile = {
    ...existingProfile,
    uid: existingProfile.uid,
    email: verifiedAuthEmail,
    displayName: nextDisplayName,
    updatedAt: shouldUpdate ? nowISO : existingProfile.updatedAt,
  };

  return {
    shouldUpdate,
    emailChanged,
    displayNameChanged,
    patch,
    mergedProfile,
  };
}

// ============================================================================
// Leads & Rainbyte Studio Incoming Inquiries Domain Logic
// ============================================================================

export interface ValidatedRainbyteInquiry {
  inquiryId: string;
  contactName: string;
  contactEmail: string;
  contactPhone?: string;
  companyName?: string;
  projectTitle?: string;
  projectBrief: string;
  selectedServices: string[];
  budgetRange?: string;
  targetTimeline?: string;
  portfolioReference?: string;
  source: string;
}

export function validateRainbyteInquiryPayload(
  payload: unknown,
  fallbackInquiryId?: string
): { valid: true; inquiry: ValidatedRainbyteInquiry } | { valid: false; error: string; code: string } {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return { valid: false, error: 'Inquiry payload must be a JSON object.', code: 'INVALID_PAYLOAD' };
  }

  const p = payload as Record<string, unknown>;

  const rawInquiryId = String(p.inquiryId || p.id || fallbackInquiryId || '').trim();
  const inquiryId = rawInquiryId || `inq_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  // Name / Contact Name
  const rawName = p.contactName ?? p.name ?? p.fullName;
  const contactName = typeof rawName === 'string' ? rawName.trim() : '';
  if (!contactName || contactName.length < 1 || contactName.length > 160) {
    return {
      valid: false,
      error: 'Contact name is required and must be between 1 and 160 characters.',
      code: 'INVALID_CONTACT_NAME',
    };
  }

  // Email
  const rawEmail = p.contactEmail ?? p.email;
  const contactEmail = typeof rawEmail === 'string' ? rawEmail.trim().toLowerCase() : '';
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!contactEmail || !emailRegex.test(contactEmail) || contactEmail.length > 254) {
    return {
      valid: false,
      error: 'A valid contact email address is required.',
      code: 'INVALID_CONTACT_EMAIL',
    };
  }

  // Project Brief / Message
  const rawBrief = p.projectBrief ?? p.projectDescription ?? p.brief ?? p.message ?? p.description;
  const projectBrief = typeof rawBrief === 'string' ? rawBrief.trim() : '';
  if (!projectBrief || projectBrief.length < 5 || projectBrief.length > 5000) {
    return {
      valid: false,
      error: 'Project brief is required and must be between 5 and 5,000 characters.',
      code: 'INVALID_PROJECT_BRIEF',
    };
  }

  // Optional Phone
  const rawPhone = p.contactPhone ?? p.phone ?? p.telephone;
  const contactPhone = typeof rawPhone === 'string' && rawPhone.trim() ? rawPhone.trim().slice(0, 50) : undefined;

  // Optional Company
  const rawCompany = p.companyName ?? p.company ?? p.organization;
  const companyName = typeof rawCompany === 'string' && rawCompany.trim() ? rawCompany.trim().slice(0, 160) : undefined;

  // Optional Project Title
  const rawTitle = p.projectTitle ?? p.title ?? p.subject;
  const projectTitle = typeof rawTitle === 'string' && rawTitle.trim() ? rawTitle.trim().slice(0, 200) : undefined;

  // Selected Services
  const rawServices = p.selectedServices ?? p.services ?? p.requestedServices;
  let selectedServices: string[] = [];
  if (Array.isArray(rawServices)) {
    selectedServices = rawServices
      .map((s) => typeof s === 'string' ? s.trim().slice(0, 100) : '')
      .filter(Boolean)
      .slice(0, 50);
  } else if (typeof rawServices === 'string' && rawServices.trim()) {
    selectedServices = rawServices
      .split(',')
      .map((s) => s.trim().slice(0, 100))
      .filter(Boolean)
      .slice(0, 50);
  }

  // Optional Budget
  const rawBudget = p.budgetRange ?? p.budget ?? p.estimatedBudget;
  const budgetRange = typeof rawBudget === 'string' && rawBudget.trim() ? rawBudget.trim().slice(0, 80) : undefined;

  // Optional Timeline
  const rawTimeline = p.targetTimeline ?? p.timeline ?? p.deadline;
  const targetTimeline = typeof rawTimeline === 'string' && rawTimeline.trim() ? rawTimeline.trim().slice(0, 80) : undefined;

  // Optional Portfolio Reference
  const rawRef = p.portfolioReference ?? p.referenceUrl ?? p.websiteUrl;
  const portfolioReference = typeof rawRef === 'string' && rawRef.trim() ? rawRef.trim().slice(0, 500) : undefined;

  const source = typeof p.source === 'string' && p.source.trim() ? p.source.trim().slice(0, 64) : 'rainbyte_inquiry';

  return {
    valid: true,
    inquiry: {
      inquiryId,
      contactName,
      contactEmail,
      contactPhone,
      companyName,
      projectTitle,
      projectBrief,
      selectedServices,
      budgetRange,
      targetTimeline,
      portfolioReference,
      source,
    },
  };
}

export function canTransitionLeadStatus(
  currentStatus: LeadStatus,
  targetStatus: LeadStatus
): boolean {
  if (currentStatus === targetStatus) return true;
  // All transitions are allowed in studio management to allow reopening or status adjustments
  return true;
}

export function formatLeadStatusLabel(status: LeadStatus): string {
  switch (status) {
    case 'new':
      return 'New';
    case 'contacted':
      return 'Contacted';
    case 'qualified':
      return 'Qualified';
    case 'converted':
      return 'Converted';
    case 'closed':
      return 'Closed';
    default:
      return String(status);
  }
}

export function getLeadStatusBadgeStyle(status: LeadStatus): {
  bg: string;
  text: string;
  border: string;
  dot: string;
} {
  switch (status) {
    case 'new':
      return {
        bg: 'bg-blue-500/10 dark:bg-blue-400/15',
        text: 'text-blue-700 dark:text-blue-300',
        border: 'border-blue-500/20 dark:border-blue-400/30',
        dot: 'bg-blue-600 dark:bg-blue-400',
      };
    case 'contacted':
      return {
        bg: 'bg-amber-500/10 dark:bg-amber-400/15',
        text: 'text-amber-700 dark:text-amber-300',
        border: 'border-amber-500/20 dark:border-amber-400/30',
        dot: 'bg-amber-600 dark:bg-amber-400',
      };
    case 'qualified':
      return {
        bg: 'bg-purple-500/10 dark:bg-purple-400/15',
        text: 'text-purple-700 dark:text-purple-300',
        border: 'border-purple-500/20 dark:border-purple-400/30',
        dot: 'bg-purple-600 dark:bg-purple-400',
      };
    case 'converted':
      return {
        bg: 'bg-emerald-500/10 dark:bg-emerald-400/15',
        text: 'text-emerald-700 dark:text-emerald-300',
        border: 'border-emerald-500/20 dark:border-emerald-400/30',
        dot: 'bg-emerald-600 dark:bg-emerald-400',
      };
    case 'closed':
      return {
        bg: 'bg-zinc-500/10 dark:bg-zinc-400/15',
        text: 'text-zinc-600 dark:text-zinc-400',
        border: 'border-zinc-500/20 dark:border-zinc-400/30',
        dot: 'bg-zinc-500 dark:bg-zinc-400',
      };
    default:
      return {
        bg: 'bg-zinc-100 dark:bg-zinc-800',
        text: 'text-zinc-700 dark:text-zinc-300',
        border: 'border-zinc-200 dark:border-zinc-700',
        dot: 'bg-zinc-400',
      };
  }
}

export const MANUAL_LEAD_CHANNELS: readonly ManualLeadChannel[] = [
  'website',
  'email',
  'phone',
  'referral',
  'social_media',
  'other',
] as const;

export function formatManualLeadChannelLabel(channel?: ManualLeadChannel | string | null): string {
  switch (channel) {
    case 'website':
      return 'Website';
    case 'email':
      return 'Email';
    case 'phone':
      return 'Phone';
    case 'referral':
      return 'Referral';
    case 'social_media':
      return 'Social Media';
    case 'other':
      return 'Other';
    default:
      return channel ? String(channel) : 'Direct';
  }
}

export function formatLeadSourceBadge(lead: Pick<Lead, 'source' | 'leadChannel'>): {
  isManual: boolean;
  isWebhook: boolean;
  primaryLabel: string;
  secondaryLabel?: string;
  fullLabel: string;
} {
  if (lead.source === 'manual') {
    const channelLabel = lead.leadChannel ? formatManualLeadChannelLabel(lead.leadChannel) : undefined;
    return {
      isManual: true,
      isWebhook: false,
      primaryLabel: 'Manual',
      secondaryLabel: channelLabel,
      fullLabel: channelLabel ? `Manual · ${channelLabel}` : 'Manual',
    };
  }

  if (lead.source === 'rainbyte_inquiry') {
    return {
      isManual: false,
      isWebhook: true,
      primaryLabel: 'Webhook',
      secondaryLabel: 'Rainbyte Studio',
      fullLabel: 'Rainbyte Studio Webhook',
    };
  }

  const fallback = String(lead.source || 'Unknown').trim() || 'Unknown';
  return {
    isManual: false,
    isWebhook: false,
    primaryLabel: fallback,
    fullLabel: fallback,
  };
}

export interface ValidatedManualLeadPayload {
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  companyName: string;
  projectTitle: string;
  projectBrief: string;
  selectedServices: string[];
  budgetRange: string;
  targetTimeline: string;
  portfolioReference: string;
  leadChannel?: ManualLeadChannel;
  internalNotes: string;
}

export function validateManualLeadInput(
  raw: ManualLeadCreateInput | ManualLeadUpdateInput | Record<string, unknown> | null | undefined
): {
  valid: boolean;
  errors: string[];
  normalized?: ValidatedManualLeadPayload;
} {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { valid: false, errors: ['Lead payload must be a valid JSON object.'] };
  }

  const record = raw as Record<string, unknown>;
  const errors: string[] = [];

  const contactName = typeof record.contactName === 'string' ? record.contactName.trim() : '';
  if (!contactName) {
    errors.push('Contact name is required.');
  } else if (contactName.length > 160) {
    errors.push('Contact name cannot exceed 160 characters.');
  }

  const contactEmail =
    typeof record.contactEmail === 'string' ? record.contactEmail.trim().toLowerCase() : '';
  const contactPhone =
    typeof record.contactPhone === 'string' ? record.contactPhone.trim() : '';

  if (!contactEmail && !contactPhone) {
    errors.push('At least an email address or a phone number is required.');
  }

  if (contactEmail) {
    if (contactEmail.length > 254) {
      errors.push('Email address cannot exceed 254 characters.');
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) {
      errors.push('Please enter a valid email address.');
    }
  }

  if (contactPhone) {
    if (contactPhone.length < 3) {
      errors.push('Phone number must be at least 3 characters.');
    } else if (contactPhone.length > 50) {
      errors.push('Phone number cannot exceed 50 characters.');
    }
  }

  const companyName = typeof record.companyName === 'string' ? record.companyName.trim() : '';
  if (companyName.length > 160) {
    errors.push('Company / organization cannot exceed 160 characters.');
  }

  const projectTitle = typeof record.projectTitle === 'string' ? record.projectTitle.trim() : '';
  if (projectTitle.length > 200) {
    errors.push('Project title cannot exceed 200 characters.');
  }

  const projectBrief = typeof record.projectBrief === 'string' ? record.projectBrief.trim() : '';
  if (projectBrief.length > 5000) {
    errors.push('Project description cannot exceed 5,000 characters.');
  }

  let selectedServices: string[] = [];
  if (record.selectedServices !== undefined && record.selectedServices !== null) {
    if (!Array.isArray(record.selectedServices)) {
      errors.push('Interested services must be a list of service labels.');
    } else if (record.selectedServices.length > 50) {
      errors.push('Interested services cannot exceed 50 items.');
    } else {
      const seen = new Set<string>();
      for (const item of record.selectedServices) {
        if (typeof item !== 'string') {
          errors.push('Each interested service must be a string.');
          break;
        }
        const trimmed = item.trim();
        if (!trimmed) continue;
        if (trimmed.length > 100) {
          errors.push('Each interested service label cannot exceed 100 characters.');
          break;
        }
        const key = trimmed.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          selectedServices.push(trimmed);
        }
      }
    }
  }

  const budgetRange = typeof record.budgetRange === 'string' ? record.budgetRange.trim() : '';
  if (budgetRange.length > 80) {
    errors.push('Budget range cannot exceed 80 characters.');
  }

  const targetTimeline =
    typeof record.targetTimeline === 'string' ? record.targetTimeline.trim() : '';
  if (targetTimeline.length > 80) {
    errors.push('Expected timeline cannot exceed 80 characters.');
  }

  const portfolioReference =
    typeof record.portfolioReference === 'string' ? record.portfolioReference.trim() : '';
  if (portfolioReference.length > 500) {
    errors.push('Reference URL cannot exceed 500 characters.');
  }

  let leadChannel: ManualLeadChannel | undefined;
  if (
    record.leadChannel !== undefined &&
    record.leadChannel !== null &&
    String(record.leadChannel).trim() !== ''
  ) {
    const rawChannel = String(record.leadChannel).trim() as ManualLeadChannel;
    if (!MANUAL_LEAD_CHANNELS.includes(rawChannel)) {
      errors.push(
        `Lead source must be one of: ${MANUAL_LEAD_CHANNELS.join(', ')}.`
      );
    } else {
      leadChannel = rawChannel;
    }
  }

  const internalNotes =
    typeof record.internalNotes === 'string' ? record.internalNotes.slice(0, 5000) : '';
  if (typeof record.internalNotes === 'string' && record.internalNotes.length > 5000) {
    errors.push('Internal notes cannot exceed 5,000 characters.');
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    errors: [],
    normalized: {
      contactName,
      contactEmail,
      contactPhone,
      companyName,
      projectTitle,
      projectBrief,
      selectedServices,
      budgetRange,
      targetTimeline,
      portfolioReference,
      leadChannel,
      internalNotes,
    },
  };
}

export interface PotentialDuplicateClientMatch {
  client: Client;
  matchedOn: Array<'email' | 'phone' | 'company_or_contact'>;
  confidence: 'high' | 'medium';
}

function normalizePhoneDigits(phone?: string | null): string {
  if (!phone) return '';
  return phone.replace(/\D/g, '');
}

function phonesMatch(leadDigits: string, clientDigits: string): boolean {
  if (leadDigits.length < 7 || clientDigits.length < 7) return false;
  if (leadDigits === clientDigits) return true;
  // Handle international prefix differences (e.g. +306912345678 vs 6912345678) when both have >= 9 digits
  if (leadDigits.length >= 9 && clientDigits.length >= 9) {
    return leadDigits.slice(-9) === clientDigits.slice(-9);
  }
  return false;
}

export function findPotentialDuplicateClientsForLead(
  lead: Pick<Lead, 'contactName' | 'contactEmail' | 'contactPhone' | 'companyName'>,
  clients: Client[]
): PotentialDuplicateClientMatch[] {
  const leadEmail = (lead.contactEmail || '').trim().toLowerCase();
  const leadPhoneDigits = normalizePhoneDigits(lead.contactPhone);
  const leadCompanyNorm = (lead.companyName || '').trim().toLowerCase();
  const leadContactNorm = (lead.contactName || '').trim().toLowerCase();

  const matches: PotentialDuplicateClientMatch[] = [];

  for (const client of clients) {
    const matchedOn: Array<'email' | 'phone' | 'company_or_contact'> = [];

    const clientEmail = (client.email || '').trim().toLowerCase();
    if (leadEmail && clientEmail && leadEmail === clientEmail) {
      matchedOn.push('email');
    }

    const clientPhoneDigits = normalizePhoneDigits(client.phone);
    if (phonesMatch(leadPhoneDigits, clientPhoneDigits)) {
      matchedOn.push('phone');
    }

    const clientNameNorm = (client.name || '').trim().toLowerCase();
    const clientContactNorm = (client.contactName || '').trim().toLowerCase();

    const nameMatches =
      (leadCompanyNorm.length >= 3 &&
        (leadCompanyNorm === clientNameNorm || leadCompanyNorm === clientContactNorm)) ||
      (leadContactNorm.length >= 3 &&
        (leadContactNorm === clientNameNorm || leadContactNorm === clientContactNorm));

    if (nameMatches) {
      matchedOn.push('company_or_contact');
    }

    if (matchedOn.length > 0) {
      const confidence: 'high' | 'medium' =
        matchedOn.includes('email') || matchedOn.includes('phone') ? 'high' : 'medium';
      matches.push({ client, matchedOn, confidence });
    }
  }

  return matches.sort((a, b) => {
    if (a.confidence !== b.confidence) {
      return a.confidence === 'high' ? -1 : 1;
    }
    if (b.matchedOn.length !== a.matchedOn.length) {
      return b.matchedOn.length - a.matchedOn.length;
    }
    return a.client.name.localeCompare(b.client.name);
  });
}

export interface PrepareLeadClientConversionParams {
  lead: Lead;
  mode: 'create_new' | 'link_existing';
  existingClientId?: string;
  existingClientName?: string;
  newClientData?: {
    name: string;
    contactName: string;
    email: string;
    phone?: string;
    billingAddress?: string;
    taxId?: string;
    notes?: string;
  };
  actorUid: string;
  actorName: string;
  nowISO?: string;
}

export function prepareLeadClientConversion(params: PrepareLeadClientConversionParams): {
  valid: boolean;
  error?: string;
  targetClientId: string;
  targetClientName: string;
  leadUpdatePatch: Partial<Lead>;
  newClientDraft?: Partial<Client>;
} {
  const { lead, mode, existingClientId, existingClientName, newClientData, actorUid, actorName } = params;
  const nowISO = params.nowISO || new Date().toISOString();

  if (lead.status === 'converted' && lead.convertedClientId) {
    return {
      valid: false,
      error: `This lead was already converted to client "${lead.convertedClientName || lead.convertedClientId}" on ${lead.convertedAt || 'an earlier date'}.`,
      targetClientId: lead.convertedClientId,
      targetClientName: lead.convertedClientName || '',
      leadUpdatePatch: {},
    };
  }

  if (mode === 'link_existing') {
    if (!existingClientId) {
      return {
        valid: false,
        error: 'Please select an existing client to convert this lead to.',
        targetClientId: '',
        targetClientName: '',
        leadUpdatePatch: {},
      };
    }

    return {
      valid: true,
      targetClientId: existingClientId,
      targetClientName: existingClientName || 'Existing Client',
      leadUpdatePatch: {
        status: 'converted',
        convertedClientId: existingClientId,
        convertedClientName: existingClientName || 'Existing Client',
        convertedAt: nowISO,
        convertedByUid: actorUid,
        convertedByName: actorName,
        updatedByUid: actorUid,
        updatedByName: actorName,
        updatedAt: nowISO,
      },
    };
  }

  // Create new client mode
  if (!newClientData) {
    return {
      valid: false,
      error: 'Client data is required to create a new client record.',
      targetClientId: '',
      targetClientName: '',
      leadUpdatePatch: {},
    };
  }

  const clientName = (newClientData.name || lead.companyName || lead.contactName).trim();
  if (!clientName) {
    return {
      valid: false,
      error: 'Client business or individual name is required.',
      targetClientId: '',
      targetClientName: '',
      leadUpdatePatch: {},
    };
  }
  if (clientName.length > 160) {
    return {
      valid: false,
      error: 'Client name cannot exceed 160 characters.',
      targetClientId: '',
      targetClientName: '',
      leadUpdatePatch: {},
    };
  }

  const clientContactName = (newClientData.contactName || lead.contactName).trim().slice(0, 120);
  const clientEmail = (
    newClientData.email !== undefined ? newClientData.email : lead.contactEmail
  )
    .trim()
    .toLowerCase();
  const clientPhone = (
    newClientData.phone !== undefined ? newClientData.phone : lead.contactPhone || ''
  )
    .trim()
    .slice(0, 50);

  if (!clientEmail && !clientPhone) {
    return {
      valid: false,
      error: 'Provide at least an email address or a phone number for the client record.',
      targetClientId: '',
      targetClientName: '',
      leadUpdatePatch: {},
    };
  }

  if (clientEmail && (clientEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clientEmail))) {
    return {
      valid: false,
      error: 'Please enter a valid client email address.',
      targetClientId: '',
      targetClientName: '',
      leadUpdatePatch: {},
    };
  }

  const generatedClientId = `client_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const clientBillingAddress = (newClientData.billingAddress || '').trim().slice(0, 500);
  const clientTaxId = (newClientData.taxId || '').trim().slice(0, 80);

  const originLabel =
    lead.source === 'manual'
      ? `Converted from Manual Lead (${lead.inquiryId}${
          lead.leadChannel ? ` · ${formatManualLeadChannelLabel(lead.leadChannel)}` : ''
        }).`
      : `Converted from Rainbyte Inquiry (${lead.inquiryId}).`;

  const defaultNotesLines = [originLabel];
  if (lead.projectBrief?.trim()) {
    defaultNotesLines.push(`Initial brief: ${lead.projectBrief.trim()}`);
  }
  if (lead.budgetRange?.trim()) {
    defaultNotesLines.push(`Budget: ${lead.budgetRange.trim()}`);
  }
  if (lead.targetTimeline?.trim()) {
    defaultNotesLines.push(`Timeline: ${lead.targetTimeline.trim()}`);
  }

  const clientNotes = (
    newClientData.notes !== undefined ? newClientData.notes : defaultNotesLines.join('\n')
  )
    .trim()
    .slice(0, 2000);

  const newClientDraft: Partial<Client> = {
    id: generatedClientId,
    workspaceId: lead.workspaceId,
    name: clientName,
    contactName: clientContactName,
    email: clientEmail,
    phone: clientPhone,
    billingAddress: clientBillingAddress,
    taxId: clientTaxId,
    notes: clientNotes,
    status: 'active',
    isDemo: false,
    createdBy: actorUid,
    createdAt: nowISO,
    updatedAt: nowISO,
  };

  return {
    valid: true,
    targetClientId: generatedClientId,
    targetClientName: clientName,
    leadUpdatePatch: {
      status: 'converted',
      convertedClientId: generatedClientId,
      convertedClientName: clientName,
      convertedAt: nowISO,
      convertedByUid: actorUid,
      convertedByName: actorName,
      updatedByUid: actorUid,
      updatedByName: actorName,
      updatedAt: nowISO,
    },
    newClientDraft,
  };
}


