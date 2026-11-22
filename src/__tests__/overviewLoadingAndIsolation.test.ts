import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  OVERVIEW_DEPENDENCY_KEYS,
  classifyLeadsSubscriptionError,
  createIdleOverviewDependencyState,
  createInitialOverviewDependencyState,
  getFailedOverviewDependencies,
  isOverviewLoading,
  markOverviewDependencyError,
  markOverviewDependencyReady,
} from '../domain/overviewLoading';
import {
  WebhookProcessingError,
  resolveRainbyteWorkspaceId,
} from '../server/rainbyteInquiryWebhookService';

describe('Overview Data-Loading Lifecycle & Leads Isolation Suite', () => {
  it('1. Excludes optional/studio-internal subcollections (leads, support_request_internal) from Overview blocking dependencies', () => {
    const keys = [...OVERVIEW_DEPENDENCY_KEYS] as string[];
    expect(keys).not.toContain('leads');
    expect(keys).not.toContain('support_request_internal');
    expect(keys).not.toContain('supportRequestInternal');
    expect(keys).toEqual([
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
    ]);
  });

  it('2. Idle Overview state is immediately non-loading prior to workspace activation', () => {
    const idle = createIdleOverviewDependencyState();
    expect(isOverviewLoading(idle)).toBe(false);
    expect(getFailedOverviewDependencies(idle)).toEqual([]);
  });

  it('3. Repeated snapshots on one collection are idempotent and never prematurely complete Overview loading', () => {
    let state = createInitialOverviewDependencyState();
    expect(isOverviewLoading(state)).toBe(true);

    // Simulate 15 rapid snapshots on `clients` while other collections are still in flight
    for (let i = 0; i < 15; i++) {
      state = markOverviewDependencyReady(state, 'clients');
    }
    expect(state.clients.status).toBe('ready');
    expect(isOverviewLoading(state)).toBe(true);

    // Mark remaining dependencies ready
    for (const key of OVERVIEW_DEPENDENCY_KEYS) {
      state = markOverviewDependencyReady(state, key);
    }
    expect(isOverviewLoading(state)).toBe(false);
    expect(getFailedOverviewDependencies(state)).toEqual([]);
  });

  it('4. Permission or network failure on individual dependencies settles loading (no infinite skeleton) and records scoped failure', () => {
    let state = createInitialOverviewDependencyState();

    for (const key of OVERVIEW_DEPENDENCY_KEYS) {
      if (key === 'recurringExpenseSchedules' || key === 'quotes') {
        state = markOverviewDependencyError(
          state,
          key,
          'FirebaseError: Missing or insufficient permissions.'
        );
      } else {
        state = markOverviewDependencyReady(state, key);
      }
    }

    // Critical invariant: Overview NEVER stays stuck in an infinite skeleton state
    expect(isOverviewLoading(state)).toBe(false);

    const failed = getFailedOverviewDependencies(state);
    expect(failed.map((f) => f.key)).toEqual(['quotes', 'recurringExpenseSchedules']);
    expect(failed.map((f) => f.label)).toEqual(['Quotes', 'Recurring Expense Schedules']);
  });

  it('5. Classifies Leads permission-denied errors with an actionable undeployed-rules message', () => {
    const permErr = {
      code: 'permission-denied',
      message: 'FirebaseError: Missing or insufficient permissions.',
    };
    const classifiedPerm = classifyLeadsSubscriptionError(permErr);
    expect(classifiedPerm.isPermissionDenied).toBe(true);
    expect(classifiedPerm.userMessage).toContain('/workspaces/{workspaceId}/leads');

    const netErr = new Error('Network unavailable');
    const classifiedNet = classifyLeadsSubscriptionError(netErr);
    expect(classifiedNet.isPermissionDenied).toBe(false);
    expect(classifiedNet.userMessage).toBe('Network unavailable');
  });

  it('6. Fails closed when RAINBYTE_WORKSPACE_ID is unset and only unrelated workspaces exist (prevents cross-tenant routing)', async () => {
    const unrelatedOnlyDb = {
      collection: () => ({
        where: () => ({
          limit: () => ({
            get: async () => ({ empty: true, docs: [] }),
          }),
        }),
        limit: () => ({
          get: async () => ({
            empty: false,
            docs: [{ id: 'ws_unrelated_customer_tenant', data: () => ({ name: 'Other Agency' }) }],
          }),
        }),
      }),
    };

    await expect(
      resolveRainbyteWorkspaceId(unrelatedOnlyDb as any, {})
    ).rejects.toMatchObject({
      name: 'WebhookProcessingError',
      statusCode: 503,
      code: 'WORKSPACE_NOT_CONFIGURED',
    } satisfies Partial<WebhookProcessingError>);
  });

  it('7. Verifies named Firestore database binding, per-doc support_request_internal subscription, lazy Leads isolation, and Vite HMR fix', () => {
    const rootDir = process.cwd();

    const firebaseConfig = JSON.parse(
      fs.readFileSync(path.join(rootDir, 'firebase-applet-config.json'), 'utf8')
    );
    expect(firebaseConfig.projectId).toBe('gen-lang-client-0745142337');
    expect(firebaseConfig.firestoreDatabaseId).toBe(
      'ai-studio-cc5e9d77-8fc2-4d44-9d66-6d8be37ccead'
    );

    const wsContextSource = fs.readFileSync(
      path.join(rootDir, 'src/context/WorkspaceContext.tsx'),
      'utf8'
    );
    // Must NOT perform an unconstrained collection-wide list on support_request_internal
    expect(wsContextSource).not.toContain(
      "collection(db, 'workspaces', wsId, 'support_request_internal')"
    );
    // Must subscribe per bound requestId document
    expect(wsContextSource).toContain(
      "doc(db, 'workspaces', wsId, 'support_request_internal', reqId)"
    );
    // Must lazy-gate Leads listener behind leadsSubscriptionActive
    expect(wsContextSource).toContain('!leadsSubscriptionActive');

    const serverSource = fs.readFileSync(path.join(rootDir, 'server.ts'), 'utf8');
    expect(serverSource).toContain("process.env.DISABLE_HMR = 'true'");
    expect(serverSource).toContain('http.createServer(app)');
    expect(serverSource).toContain('server: httpServer');
  });
});
