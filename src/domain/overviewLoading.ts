export const OVERVIEW_DEPENDENCY_KEYS = [
  'workspace',
  'clients',
  'quotes',
  'projects',
  'services',
  'charges',
  'payments',
  'suppliers',
  'expenses',
  'expensePayments',
  'recurringExpenseSchedules',
  'tasks',
] as const;

export type OverviewDependencyKey = (typeof OVERVIEW_DEPENDENCY_KEYS)[number];

export type DependencyLoadStatus = 'loading' | 'ready' | 'error';

export interface DependencyLoadEntry {
  status: DependencyLoadStatus;
  error: string | null;
}

export type OverviewDependencyStateMap = Record<OverviewDependencyKey, DependencyLoadEntry>;

export const OVERVIEW_DEPENDENCY_LABELS: Record<OverviewDependencyKey, string> = {
  workspace: 'Workspace Profile',
  clients: 'Clients',
  quotes: 'Quotes',
  projects: 'Projects',
  services: 'Services',
  charges: 'Charges',
  payments: 'Payments',
  suppliers: 'Suppliers',
  expenses: 'Expenses',
  expensePayments: 'Supplier Payments',
  recurringExpenseSchedules: 'Recurring Expense Schedules',
  tasks: 'Tasks',
};

export function createInitialOverviewDependencyState(): OverviewDependencyStateMap {
  return {
    workspace: { status: 'loading', error: null },
    clients: { status: 'loading', error: null },
    quotes: { status: 'loading', error: null },
    projects: { status: 'loading', error: null },
    services: { status: 'loading', error: null },
    charges: { status: 'loading', error: null },
    payments: { status: 'loading', error: null },
    suppliers: { status: 'loading', error: null },
    expenses: { status: 'loading', error: null },
    expensePayments: { status: 'loading', error: null },
    recurringExpenseSchedules: { status: 'loading', error: null },
    tasks: { status: 'loading', error: null },
  };
}

export function createIdleOverviewDependencyState(): OverviewDependencyStateMap {
  return {
    workspace: { status: 'ready', error: null },
    clients: { status: 'ready', error: null },
    quotes: { status: 'ready', error: null },
    projects: { status: 'ready', error: null },
    services: { status: 'ready', error: null },
    charges: { status: 'ready', error: null },
    payments: { status: 'ready', error: null },
    suppliers: { status: 'ready', error: null },
    expenses: { status: 'ready', error: null },
    expensePayments: { status: 'ready', error: null },
    recurringExpenseSchedules: { status: 'ready', error: null },
    tasks: { status: 'ready', error: null },
  };
}

/**
 * Idempotently marks a single Overview dependency as ready.
 * Repeated snapshot emissions on the same collection never affect other pending dependencies.
 */
export function markOverviewDependencyReady(
  prev: OverviewDependencyStateMap,
  key: OverviewDependencyKey
): OverviewDependencyStateMap {
  const existing = prev[key];
  if (existing && existing.status === 'ready' && existing.error === null) {
    return prev;
  }
  return {
    ...prev,
    [key]: { status: 'ready', error: null },
  };
}

/**
 * Marks a single Overview dependency as failed with a scoped error message.
 * Prevents any single failing subscription from leaving Overview in an infinite loading skeleton.
 */
export function markOverviewDependencyError(
  prev: OverviewDependencyStateMap,
  key: OverviewDependencyKey,
  errorMessage: string
): OverviewDependencyStateMap {
  const cleanMsg = (errorMessage || 'Unable to load module data.').trim();
  const existing = prev[key];
  if (existing && existing.status === 'error' && existing.error === cleanMsg) {
    return prev;
  }
  return {
    ...prev,
    [key]: { status: 'error', error: cleanMsg },
  };
}

/**
 * Returns true only while at least one Overview dependency has not yet settled ('ready' or 'error').
 */
export function isOverviewLoading(state: OverviewDependencyStateMap): boolean {
  for (const key of OVERVIEW_DEPENDENCY_KEYS) {
    if (state[key]?.status === 'loading') {
      return true;
    }
  }
  return false;
}

export interface FailedOverviewDependency {
  key: OverviewDependencyKey;
  label: string;
  error: string;
}

/**
 * Lists any Overview dependencies that settled into an 'error' state.
 */
export function getFailedOverviewDependencies(
  state: OverviewDependencyStateMap
): FailedOverviewDependency[] {
  const failed: FailedOverviewDependency[] = [];
  for (const key of OVERVIEW_DEPENDENCY_KEYS) {
    const entry = state[key];
    if (entry?.status === 'error') {
      failed.push({
        key,
        label: OVERVIEW_DEPENDENCY_LABELS[key],
        error: entry.error || 'Failed to load data.',
      });
    }
  }
  return failed;
}

export function classifyLeadsSubscriptionError(err: unknown): {
  isPermissionDenied: boolean;
  userMessage: string;
} {
  const anyErr = err as { code?: string; message?: string };
  const code = String(anyErr?.code || '').toLowerCase();
  const rawMessage = String(anyErr?.message || err || '');

  const isPerm =
    code === 'permission-denied' ||
    code.endsWith('/permission-denied') ||
    rawMessage.includes('Missing or insufficient permissions') ||
    rawMessage.includes('PERMISSION_DENIED');

  if (isPerm) {
    return {
      isPermissionDenied: true,
      userMessage:
        'Leads permissions are not yet active on the target Firestore database. Deploy the updated Firestore security rules for /workspaces/{workspaceId}/leads to enable live inquiry syncing.',
    };
  }

  return {
    isPermissionDenied: false,
    userMessage: rawMessage || 'Unable to load incoming leads for this workspace.',
  };
}
