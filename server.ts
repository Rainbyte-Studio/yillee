import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response } from 'express';
import { applicationDefault, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import {
  InvitationRedemptionError,
  previewClientInvitationOnServer,
  redeemClientInvitationOnServer,
  type VerifiedCallerIdentity,
} from './src/server/invitationRedemptionService.ts';
import {
  createStudioInvitationOnServer,
  isPlatformOperatorAuthorized,
  previewStudioInvitationOnServer,
  redeemStudioInvitationOnServer,
  type VerifiedOperatorIdentity,
} from './src/server/studioInvitationService.ts';
import { decideChangeRequestProposalOnServer } from './src/server/changeRequestService.ts';
import { readServerVersionInfo } from './src/server/versionInfo.ts';
import {
  API_RATE_LIMITS,
  FixedWindowRateLimiter,
  createRateLimitMiddleware,
  resolveTrustProxyHops,
} from './src/server/rateLimit.ts';
import {
  createWorkspaceOnServer,
  resolveWorkspaceCreationEligibility,
} from './src/server/workspaceProvisioningService.ts';
import {
  decideStudioWaitlistEntry,
  getStudioSignupMode,
  joinStudioWaitlist,
  listStudioWaitlist,
  setStudioSignupMode,
} from './src/server/studioSignupService.ts';
import {
  createWorkspaceMemberInvitationOnServer,
  previewWorkspaceMemberInvitationOnServer,
  redeemWorkspaceMemberInvitationOnServer,
  revokeWorkspaceMemberInvitationOnServer,
  rotateWorkspaceMemberInvitationOnServer,
} from './src/server/workspaceMemberInvitationService.ts';
import { syncUserProfileIdentityOnServer } from './src/server/accountIdentityService.ts';
import {
  processRainbyteInquiryWebhook,
  validateRainbyteWebhookConfig,
  WebhookProcessingError,
} from './src/server/rainbyteInquiryWebhookService.ts';
import { createManualLeadOnServer } from './src/server/manualLeadService.ts';

export interface AppletFirebaseConfig {
  projectId: string;
  firestoreDatabaseId: string;
}

export type BackendErrorCategory =
  | 'BACKEND_MISCONFIGURED_TARGET'
  | 'PREVIEW_SANDBOX_BACKEND_RESTRICTED'
  | 'BACKEND_ADC_CREDENTIALS_MISSING'
  | 'BACKEND_IAM_PERMISSION_DENIED'
  | 'INTERNAL_SERVER_ERROR';

export class BackendConfigurationError extends Error {
  readonly statusCode: number;
  readonly code: BackendErrorCategory;

  constructor(statusCode: number, code: BackendErrorCategory, message: string) {
    super(message);
    this.name = 'BackendConfigurationError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function loadFirebaseAppletConfig(
  env: NodeJS.ProcessEnv = process.env
): AppletFirebaseConfig {
  let fileProjectId = '';
  let fileDatabaseId = '';

  try {
    const raw = fs.readFileSync(path.resolve(process.cwd(), 'firebase-applet-config.json'), 'utf8');
    const parsed = JSON.parse(raw) as Partial<AppletFirebaseConfig>;
    fileProjectId = (parsed.projectId || '').trim();
    fileDatabaseId = (parsed.firestoreDatabaseId || '').trim();
  } catch {
    // Fallback when config file is absent in isolated test runners
  }

  if (env.FIRESTORE_EMULATOR_HOST) {
    return {
      projectId: fileProjectId || 'demo-yillee-test',
      firestoreDatabaseId: '(default)',
    };
  }

  if (!fileProjectId || fileProjectId === 'remixed-project-id') {
    throw new BackendConfigurationError(
      503,
      'BACKEND_MISCONFIGURED_TARGET',
      'Backend Firebase project ID is missing or unconfigured in firebase-applet-config.json.'
    );
  }

  if (!fileDatabaseId || fileDatabaseId === '(default)') {
    throw new BackendConfigurationError(
      503,
      'BACKEND_MISCONFIGURED_TARGET',
      `Backend Firestore named database ID is required for project "${fileProjectId}". Refusing to fall back to the (default) database.`
    );
  }

  return {
    projectId: fileProjectId,
    firestoreDatabaseId: fileDatabaseId,
  };
}

function isAiStudioSandboxIdentity(): boolean {
  const saEmail = (process.env.AUTHORIZED_SERVICE_ACCOUNT_EMAIL || '').trim().toLowerCase();
  return saEmail.startsWith('ais-sandbox@') && saEmail.endsWith('.iam.gserviceaccount.com');
}

let cachedAdminApp: App | null = null;
let cachedAdminDb: Firestore | null = null;
let cachedConfig: AppletFirebaseConfig | null = null;

/**
 * Initializes Firebase Admin using keyless Application Default Credentials (ADC)
 * and explicitly targets the verified project (`gen-lang-client-0745142337`) and
 * named Firestore database (`ai-studio-cc5e9d77-8fc2-4d44-9d66-6d8be37ccead`).
 * Never connects to the `(default)` database in non-emulator environments.
 */
export function getServerFirebaseAdmin(): {
  app: App;
  db: Firestore;
  config: AppletFirebaseConfig;
} {
  const config = loadFirebaseAppletConfig();

  if (
    !cachedAdminApp ||
    !cachedConfig ||
    cachedConfig.projectId !== config.projectId ||
    cachedConfig.firestoreDatabaseId !== config.firestoreDatabaseId
  ) {
    const existing = getApps().find((a) => a.name === 'yillee-backend');
    if (existing) {
      cachedAdminApp = existing;
    } else if (process.env.FIRESTORE_EMULATOR_HOST) {
      cachedAdminApp = initializeApp({ projectId: config.projectId }, 'yillee-backend');
    } else {
      cachedAdminApp = initializeApp(
        {
          credential: applicationDefault(),
          projectId: config.projectId,
        },
        'yillee-backend'
      );
    }

    cachedAdminDb = process.env.FIRESTORE_EMULATOR_HOST
      ? getFirestore(cachedAdminApp)
      : getFirestore(cachedAdminApp, config.firestoreDatabaseId);
    cachedConfig = config;
  }

  return { app: cachedAdminApp, db: cachedAdminDb!, config };
}

const CLIENT_SAFE_BACKEND_MESSAGES: Record<BackendErrorCategory, string> = {
  BACKEND_MISCONFIGURED_TARGET: 'The service is temporarily unavailable. Please try again later.',
  PREVIEW_SANDBOX_BACKEND_RESTRICTED: 'This action is not available in the preview environment.',
  BACKEND_ADC_CREDENTIALS_MISSING: 'The service is temporarily unavailable. Please try again later.',
  BACKEND_IAM_PERMISSION_DENIED: 'The service is temporarily unavailable. Please try again later.',
  INTERNAL_SERVER_ERROR: 'An unexpected server error occurred. Please try again.',
};

/**
 * Classifies backend Firestore/Admin failures. Diagnostic detail (project ID,
 * database ID, IAM guidance) goes to server logs only; the returned `error`
 * string is safe to send to any caller.
 */
export function classifyBackendFirestoreError(
  err: unknown,
  config: AppletFirebaseConfig,
  featureLabel = 'Client portal invitation redemption'
): { statusCode: number; code: BackendErrorCategory; error: string } {
  const diagnostic = diagnoseBackendFirestoreError(err, config, featureLabel);
  console.error(
    JSON.stringify({
      event: 'backend_firestore_error',
      feature: featureLabel,
      code: diagnostic.code,
      detail: diagnostic.error,
    })
  );
  return {
    statusCode: diagnostic.statusCode,
    code: diagnostic.code,
    error: CLIENT_SAFE_BACKEND_MESSAGES[diagnostic.code],
  };
}

function diagnoseBackendFirestoreError(
  err: unknown,
  config: AppletFirebaseConfig,
  featureLabel = 'Client portal invitation redemption'
): { statusCode: number; code: BackendErrorCategory; error: string } {
  if (err instanceof BackendConfigurationError) {
    return {
      statusCode: err.statusCode,
      code: err.code,
      error: err.message,
    };
  }

  const anyErr = err as { code?: number | string; message?: string };
  const rawMessage = String(anyErr?.message || '');
  const numericCode = typeof anyErr?.code === 'number' ? anyErr.code : null;

  // 1. Missing Application Default Credentials (ADC)
  if (
    numericCode === 16 ||
    rawMessage.includes('Could not load the default credentials') ||
    rawMessage.includes('UNAUTHENTICATED')
  ) {
    return {
      statusCode: 503,
      code: 'BACKEND_ADC_CREDENTIALS_MISSING',
      error:
        'Backend Application Default Credentials (ADC) are unavailable in this runtime. Run on Cloud Run with an attached service account or against the Firestore Emulator.',
    };
  }

  // 2. Wrong project or non-existent named Firestore database
  if (
    numericCode === 5 ||
    rawMessage.includes('NOT_FOUND') ||
    rawMessage.includes('database (') ||
    rawMessage.includes('does not exist')
  ) {
    return {
      statusCode: 503,
      code: 'BACKEND_MISCONFIGURED_TARGET',
      error: `Configured Firestore database "${config.firestoreDatabaseId}" was not found in project "${config.projectId}". Verify firebase-applet-config.json target settings.`,
    };
  }

  // 3. Permission denied: distinguish AI Studio multi-tenant preview sandbox vs. dedicated Cloud Run service account IAM
  if (numericCode === 7 || rawMessage.includes('PERMISSION_DENIED')) {
    if (isAiStudioSandboxIdentity()) {
      return {
        statusCode: 503,
        code: 'PREVIEW_SANDBOX_BACKEND_RESTRICTED',
        error: `${featureLabel} is restricted in the AI Studio preview sandbox because the shared sandbox identity lacks cross-project Firestore IAM access to project "${config.projectId}" (database "${config.firestoreDatabaseId}"). Deploy to Cloud Run with a dedicated service account granted roles/datastore.user to enable live server-side writes.`,
      };
    }

    return {
      statusCode: 503,
      code: 'BACKEND_IAM_PERMISSION_DENIED',
      error: `The attached Cloud Run runtime service account lacks Firestore permissions on project "${config.projectId}" (database "${config.firestoreDatabaseId}"). Grant roles/datastore.user to the runtime service account.`,
    };
  }

  return {
    statusCode: 500,
    code: 'INTERNAL_SERVER_ERROR',
    error: `An unexpected server error occurred while processing ${featureLabel.toLowerCase()}.`,
  };
}

export type IdTokenVerifierFn = (idToken: string) => Promise<{
  uid: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  platformOperator?: boolean;
}>;

export async function verifyBearerTokenIdentity(
  req: Request,
  app?: App,
  customVerifyIdToken?: IdTokenVerifierFn
): Promise<VerifiedOperatorIdentity> {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    throw new InvitationRedemptionError(
      401,
      'MISSING_AUTH_TOKEN',
      'Please sign in to continue.'
    );
  }

  const idToken = authHeader.slice('Bearer '.length).trim();
  if (!idToken) {
    throw new InvitationRedemptionError(
      401,
      'EMPTY_AUTH_TOKEN',
      'Authentication token is empty.'
    );
  }

  try {
    const decoded = customVerifyIdToken
      ? await customVerifyIdToken(idToken)
      : ((await getAuth(app!).verifyIdToken(idToken)) as {
          uid: string;
          email?: string;
          email_verified?: boolean;
          name?: string;
          platformOperator?: boolean;
        });
    return {
      uid: decoded.uid,
      email: decoded.email || '',
      emailVerified: Boolean(decoded.email_verified),
      displayName: decoded.name || undefined,
      platformOperatorClaim: decoded.platformOperator === true,
    };
  } catch {
    throw new InvitationRedemptionError(
      401,
      'INVALID_AUTH_TOKEN',
      'Invalid or expired authentication session. Please sign in again.'
    );
  }
}

export function createInvitationApiRouter(
  customDb?: Firestore,
  customApp?: App,
  customVerifyIdToken?: IdTokenVerifierFn,
  customEnv: NodeJS.ProcessEnv = process.env
) {
  const router = express.Router();

  // Best-effort abuse protection for the public API (per instance, keyed by client IP).
  const rateLimiter = new FixedWindowRateLimiter();
  router.use(createRateLimitMiddleware(rateLimiter, API_RATE_LIMITS.global));
  router.use(/\/webhooks\/rainbyte-inquiries$/, createRateLimitMiddleware(rateLimiter, API_RATE_LIMITS.webhook));
  router.post(
    /\/(portal\/invitations|studio-invitations|workspaces\/member-invitations)\/(preview|redeem)$/,
    createRateLimitMiddleware(rateLimiter, API_RATE_LIMITS.invitations)
  );
  router.post('/studio-signup/waitlist/join', createRateLimitMiddleware(rateLimiter, API_RATE_LIMITS.waitlist));
  router.post('/workspaces/create', createRateLimitMiddleware(rateLimiter, API_RATE_LIMITS.workspaceCreate));

  // POST /api/csp-report — receives report-only CSP violations; logs a minimal, PII-free summary.
  router.post(
    '/csp-report',
    express.json({ type: ['application/csp-report', 'application/reports+json', 'application/json'], limit: '16kb' }),
    (req: Request, res: Response) => {
      const body = req.body as Record<string, unknown> | Record<string, unknown>[] | undefined;
      const reports = Array.isArray(body) ? body.map((r) => (r?.body ?? r) as Record<string, unknown>) : [
        ((body as Record<string, unknown> | undefined)?.['csp-report'] ?? body ?? {}) as Record<string, unknown>,
      ];
      for (const r of reports.slice(0, 10)) {
        const pick = (k1: string, k2: string) => String(r?.[k1] ?? r?.[k2] ?? '').slice(0, 200);
        const stripQuery = (u: string) => u.split(/[?#]/)[0];
        console.warn(
          JSON.stringify({
            event: 'csp_violation',
            directive: pick('effective-directive', 'effectiveDirective') || pick('violated-directive', 'violatedDirective'),
            blocked: stripQuery(pick('blocked-uri', 'blockedURL')),
            page: stripQuery(pick('document-uri', 'documentURL')),
          })
        );
      }
      res.status(204).end();
    }
  );

  router.use(createRainbyteWebhookRouter(customDb, customEnv));
  router.use(express.json({ limit: '64kb' }));

  // POST /api/portal/invitations/preview
  // Validates the raw token on the server and returns sanitized invitation metadata without exposing tokenHash.
  router.post('/portal/invitations/preview', async (req: Request, res: Response) => {
    let targetConfig: AppletFirebaseConfig = {
      projectId: 'unknown',
      firestoreDatabaseId: 'unknown',
    };
    try {
      const { workspaceId, invitationId, rawToken } = req.body || {};
      const adminCtx = customDb
        ? {
            db: customDb,
            config: { projectId: 'demo-yillee-test', firestoreDatabaseId: '(default)' },
          }
        : getServerFirebaseAdmin();
      targetConfig = adminCtx.config;

      const preview = await previewClientInvitationOnServer({
        db: adminCtx.db,
        workspaceId: String(workspaceId || ''),
        invitationId: String(invitationId || ''),
        rawToken: String(rawToken || ''),
      });

      res.status(200).json({ preview });
    } catch (err: unknown) {
      if (err instanceof InvitationRedemptionError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      const classified = classifyBackendFirestoreError(err, targetConfig);
      res.status(classified.statusCode).json({
        error: classified.error,
        code: classified.code,
      });
    }
  });

  // POST /api/portal/invitations/redeem
  // Authenticates the caller via Firebase ID token and atomically redeems the single-use invitation.
  router.post('/portal/invitations/redeem', async (req: Request, res: Response) => {
    let targetConfig: AppletFirebaseConfig = {
      projectId: 'unknown',
      firestoreDatabaseId: 'unknown',
    };
    try {
      const { workspaceId, invitationId, rawToken } = req.body || {};
      const adminCtx =
        customDb && (customApp || customVerifyIdToken)
          ? {
              db: customDb,
              app: customApp,
              config: { projectId: 'demo-yillee-test', firestoreDatabaseId: '(default)' },
            }
          : getServerFirebaseAdmin();
      targetConfig = adminCtx.config;

      const caller = await verifyBearerTokenIdentity(req, adminCtx.app, customVerifyIdToken);

      const result = await redeemClientInvitationOnServer({
        db: adminCtx.db,
        caller,
        workspaceId: String(workspaceId || ''),
        invitationId: String(invitationId || ''),
        rawToken: String(rawToken || ''),
      });

      res.status(200).json(result);
    } catch (err: unknown) {
      if (err instanceof InvitationRedemptionError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      const classified = classifyBackendFirestoreError(err, targetConfig);
      res.status(classified.statusCode).json({
        error: classified.error,
        code: classified.code,
      });
    }
  });

  // GET /api/studio-invitations/status
  // Reports whether platform-level studio provisioning is configured and whether the caller is an authorized operator.
  router.get('/studio-invitations/status', async (req: Request, res: Response) => {
    try {
      const adminCtx =
        customDb && (customApp || customVerifyIdToken)
          ? {
              db: customDb,
              app: customApp,
              config: { projectId: 'demo-yillee-test', firestoreDatabaseId: '(default)' },
            }
          : getServerFirebaseAdmin();

      const caller = await verifyBearerTokenIdentity(req, adminCtx.app, customVerifyIdToken);
      const status = isPlatformOperatorAuthorized(caller, customEnv);
      res.status(200).json({
        configured: status.configured,
        authorized: status.authorized,
        requiredEnvVar: 'PLATFORM_OPERATOR_UIDS',
      });
    } catch (err: unknown) {
      if (err instanceof InvitationRedemptionError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      res.status(200).json({
        configured: Boolean((customEnv.PLATFORM_OPERATOR_UIDS || '').trim()),
        authorized: false,
        requiredEnvVar: 'PLATFORM_OPERATOR_UIDS',
      });
    }
  });

  // POST /api/studio-invitations/create
  // Platform-operator-only endpoint to issue a single-use early-access studio invitation.
  router.post('/studio-invitations/create', async (req: Request, res: Response) => {
    let targetConfig: AppletFirebaseConfig = {
      projectId: 'unknown',
      firestoreDatabaseId: 'unknown',
    };
    try {
      const { email, suggestedStudioName, expirationDays } = req.body || {};
      const adminCtx =
        customDb && (customApp || customVerifyIdToken)
          ? {
              db: customDb,
              app: customApp,
              config: { projectId: 'demo-yillee-test', firestoreDatabaseId: '(default)' },
            }
          : getServerFirebaseAdmin();
      targetConfig = adminCtx.config;

      const caller = await verifyBearerTokenIdentity(req, adminCtx.app, customVerifyIdToken);
      const result = await createStudioInvitationOnServer({
        db: adminCtx.db,
        caller,
        email: String(email || ''),
        suggestedStudioName: String(suggestedStudioName || ''),
        expirationDays: Number(expirationDays || 7),
        env: customEnv,
      });

      res.status(200).json({
        invitation: result.invitation,
        invitationUrl: result.invitationUrl,
      });
    } catch (err: unknown) {
      if (err instanceof InvitationRedemptionError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      const classified = classifyBackendFirestoreError(err, targetConfig);
      res.status(classified.statusCode).json({
        error: classified.error,
        code: classified.code,
      });
    }
  });

  // POST /api/studio-invitations/preview
  // Validates a studio invitation token and returns sanitized preview metadata without exposing tokenHash.
  router.post('/studio-invitations/preview', async (req: Request, res: Response) => {
    let targetConfig: AppletFirebaseConfig = {
      projectId: 'unknown',
      firestoreDatabaseId: 'unknown',
    };
    try {
      const { invitationId, rawToken } = req.body || {};
      const adminCtx = customDb
        ? {
            db: customDb,
            config: { projectId: 'demo-yillee-test', firestoreDatabaseId: '(default)' },
          }
        : getServerFirebaseAdmin();
      targetConfig = adminCtx.config;

      const preview = await previewStudioInvitationOnServer({
        db: adminCtx.db,
        invitationId: String(invitationId || ''),
        rawToken: String(rawToken || ''),
      });

      res.status(200).json({ preview });
    } catch (err: unknown) {
      if (err instanceof InvitationRedemptionError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      const classified = classifyBackendFirestoreError(err, targetConfig);
      res.status(classified.statusCode).json({
        error: classified.error,
        code: classified.code,
      });
    }
  });

  // POST /api/studio-invitations/redeem
  // Authenticates the invited studio owner and atomically creates their workspace, owner membership, and entitlement.
  router.post('/studio-invitations/redeem', async (req: Request, res: Response) => {
    let targetConfig: AppletFirebaseConfig = {
      projectId: 'unknown',
      firestoreDatabaseId: 'unknown',
    };
    try {
      const { invitationId, rawToken, studioName, defaultCurrency, timezone, dateFormat } =
        req.body || {};
      const adminCtx =
        customDb && (customApp || customVerifyIdToken)
          ? {
              db: customDb,
              app: customApp,
              config: { projectId: 'demo-yillee-test', firestoreDatabaseId: '(default)' },
            }
          : getServerFirebaseAdmin();
      targetConfig = adminCtx.config;

      const caller = await verifyBearerTokenIdentity(req, adminCtx.app, customVerifyIdToken);
      const result = await redeemStudioInvitationOnServer({
        db: adminCtx.db,
        caller,
        invitationId: String(invitationId || ''),
        rawToken: String(rawToken || ''),
        studioName: String(studioName || ''),
        defaultCurrency,
        timezone: String(timezone || 'Europe/Athens'),
        dateFormat,
      });

      res.status(200).json(result);
    } catch (err: unknown) {
      if (err instanceof InvitationRedemptionError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      const classified = classifyBackendFirestoreError(err, targetConfig);
      res.status(classified.statusCode).json({
        error: classified.error,
        code: classified.code,
      });
    }
  });

  // POST /api/portal/change-requests/decide
  // Authenticates the caller (Client Admin or Studio Member) and atomically approves or declines
  // a Change Request proposal revision alongside its linked Quote revision.
  router.post('/portal/change-requests/decide', async (req: Request, res: Response) => {
    let targetConfig: AppletFirebaseConfig = {
      projectId: 'unknown',
      firestoreDatabaseId: 'unknown',
    };
    try {
      const {
        workspaceId,
        requestId,
        decision,
        expectedProposalRevisionNumber,
        expectedQuoteId,
        expectedQuoteRevisionNumber,
        actorType,
        decisionSource,
        reasonOrReference,
      } = req.body || {};

      const adminCtx =
        customDb && (customApp || customVerifyIdToken)
          ? {
              db: customDb,
              app: customApp,
              config: { projectId: 'demo-yillee-test', firestoreDatabaseId: '(default)' },
            }
          : getServerFirebaseAdmin();
      targetConfig = adminCtx.config;

      const caller = await verifyBearerTokenIdentity(req, adminCtx.app, customVerifyIdToken);
      const result = await decideChangeRequestProposalOnServer({
        db: adminCtx.db,
        caller,
        workspaceId: String(workspaceId || ''),
        requestId: String(requestId || ''),
        decision: decision === 'declined' ? 'declined' : 'approved',
        expectedProposalRevisionNumber: Number(expectedProposalRevisionNumber || 0),
        expectedQuoteId: expectedQuoteId ? String(expectedQuoteId) : undefined,
        expectedQuoteRevisionNumber:
          expectedQuoteRevisionNumber !== undefined
            ? Number(expectedQuoteRevisionNumber)
            : undefined,
        actorType: actorType === 'studio_manual' ? 'studio_manual' : 'client',
        decisionSource,
        reasonOrReference: String(reasonOrReference || ''),
      });

      res.status(200).json(result);
    } catch (err: unknown) {
      if (err instanceof InvitationRedemptionError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      const classified = classifyBackendFirestoreError(err, targetConfig);
      res.status(classified.statusCode).json({
        error: classified.error,
        code: classified.code,
      });
    }
  });

  // ---- Studio signup mode & waitlist -------------------------------------
  const resolveAdminCtx = () =>
    customDb && (customApp || customVerifyIdToken)
      ? {
          db: customDb,
          app: customApp,
          config: { projectId: 'demo-yillee-test', firestoreDatabaseId: '(default)' } as AppletFirebaseConfig,
        }
      : getServerFirebaseAdmin();

  const handleSignupRoute =
    (featureLabel: string, handler: (req: Request, ctx: ReturnType<typeof resolveAdminCtx>) => Promise<unknown>) =>
    async (req: Request, res: Response) => {
      let targetConfig: AppletFirebaseConfig = { projectId: 'unknown', firestoreDatabaseId: 'unknown' };
      try {
        const ctx = resolveAdminCtx();
        targetConfig = ctx.config;
        res.status(200).json(await handler(req, ctx));
      } catch (err: unknown) {
        if (err instanceof InvitationRedemptionError) {
          res.status(err.statusCode).json({ error: err.message, code: err.code });
          return;
        }
        const classified = classifyBackendFirestoreError(err, targetConfig, featureLabel);
        res.status(classified.statusCode).json({ error: classified.error, code: classified.code });
      }
    };

  // GET /api/studio-signup/mode — public: how new studios can join (invite | waitlist | open).
  // Only the mode is returned, so the sign-up screen can explain the private beta before
  // someone creates an account. Waitlist entries and operator data stay private.
  router.get(
    '/studio-signup/mode',
    handleSignupRoute('Studio signup mode', async (_req, ctx) => ({
      mode: await getStudioSignupMode(ctx.db, customEnv),
    }))
  );

  // POST /api/studio-signup/waitlist/join — signed-in user requests early access (waitlist mode only).
  router.post(
    '/studio-signup/waitlist/join',
    handleSignupRoute('Studio waitlist', async (req, ctx) => {
      const caller = await verifyBearerTokenIdentity(req, ctx.app, customVerifyIdToken);
      const { studioName, website, message } = req.body || {};
      return joinStudioWaitlist({ db: ctx.db, caller, studioName, website, message, env: customEnv });
    })
  );

  // GET /api/platform/studio-signup — operator: current mode and waitlist entries.
  router.get(
    '/platform/studio-signup',
    handleSignupRoute('Studio signup administration', async (req, ctx) => {
      const caller = await verifyBearerTokenIdentity(req, ctx.app, customVerifyIdToken);
      return listStudioWaitlist({ db: ctx.db, caller, env: customEnv });
    })
  );

  // POST /api/platform/studio-signup/mode — operator: switch invite | waitlist | open.
  router.post(
    '/platform/studio-signup/mode',
    handleSignupRoute('Studio signup administration', async (req, ctx) => {
      const caller = await verifyBearerTokenIdentity(req, ctx.app, customVerifyIdToken);
      return setStudioSignupMode({ db: ctx.db, caller, mode: (req.body || {}).mode, env: customEnv });
    })
  );

  // POST /api/platform/studio-signup/waitlist/decide — operator: approve or decline a request.
  router.post(
    '/platform/studio-signup/waitlist/decide',
    handleSignupRoute('Studio signup administration', async (req, ctx) => {
      const caller = await verifyBearerTokenIdentity(req, ctx.app, customVerifyIdToken);
      const { uid, decision } = req.body || {};
      return decideStudioWaitlistEntry({ db: ctx.db, caller, uid, decision, env: customEnv });
    })
  );

  // GET /api/workspaces/creation-eligibility
  // Tells the signed-in caller whether they may create a studio workspace (closed self-service signup).
  router.get('/workspaces/creation-eligibility', async (req: Request, res: Response) => {
    let targetConfig: AppletFirebaseConfig = {
      projectId: 'unknown',
      firestoreDatabaseId: 'unknown',
    };
    try {
      const adminCtx =
        customDb && (customApp || customVerifyIdToken)
          ? {
              db: customDb,
              app: customApp,
              config: { projectId: 'demo-yillee-test', firestoreDatabaseId: '(default)' },
            }
          : getServerFirebaseAdmin();
      targetConfig = adminCtx.config;
      const caller = await verifyBearerTokenIdentity(req, adminCtx.app, customVerifyIdToken);
      const eligibility = await resolveWorkspaceCreationEligibility({ db: adminCtx.db, caller, env: customEnv });
      res.status(200).json(eligibility);
    } catch (err: unknown) {
      if (err instanceof InvitationRedemptionError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      const classified = classifyBackendFirestoreError(err, targetConfig, 'Workspace creation eligibility');
      res.status(classified.statusCode).json({ error: classified.error, code: classified.code });
    }
  });

  // POST /api/workspaces/create
  // Authenticates caller, validates input, and atomically creates new workspace & owner membership
  router.post('/workspaces/create', async (req: Request, res: Response) => {
    let targetConfig: AppletFirebaseConfig = {
      projectId: 'unknown',
      firestoreDatabaseId: 'unknown',
    };
    try {
      const { workspaceName, defaultCurrency, timezone, dateFormat, clientRequestId } =
        req.body || {};
      const adminCtx =
        customDb && (customApp || customVerifyIdToken)
          ? {
              db: customDb,
              app: customApp,
              config: { projectId: 'demo-yillee-test', firestoreDatabaseId: '(default)' },
            }
          : getServerFirebaseAdmin();
      targetConfig = adminCtx.config;

      const caller = await verifyBearerTokenIdentity(req, adminCtx.app, customVerifyIdToken);
      const result = await createWorkspaceOnServer({
        db: adminCtx.db,
        caller,
        workspaceName: String(workspaceName || ''),
        defaultCurrency,
        timezone: timezone ? String(timezone) : undefined,
        dateFormat,
        clientRequestId: clientRequestId ? String(clientRequestId) : undefined,
        env: customEnv,
      });

      res.status(200).json(result);
    } catch (err: unknown) {
      if (err instanceof InvitationRedemptionError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      const classified = classifyBackendFirestoreError(err, targetConfig);
      res.status(classified.statusCode).json({
        error: classified.error,
        code: classified.code,
      });
    }
  });

  // POST /api/workspaces/member-invitations/create
  // Owner-only endpoint to create a single-use Studio Team Member invitation by email.
  router.post('/workspaces/member-invitations/create', async (req: Request, res: Response) => {
    let targetConfig: AppletFirebaseConfig = {
      projectId: 'unknown',
      firestoreDatabaseId: 'unknown',
    };
    try {
      const { workspaceId, email, fullName, role, expiresInDays, reissue, appOrigin } =
        req.body || {};
      const adminCtx =
        customDb && (customApp || customVerifyIdToken)
          ? {
              db: customDb,
              app: customApp,
              config: { projectId: 'demo-yillee-test', firestoreDatabaseId: '(default)' },
            }
          : getServerFirebaseAdmin();
      targetConfig = adminCtx.config;

      const caller = await verifyBearerTokenIdentity(req, adminCtx.app, customVerifyIdToken);
      const result = await createWorkspaceMemberInvitationOnServer({
        db: adminCtx.db,
        caller,
        workspaceId: String(workspaceId || ''),
        email: String(email || ''),
        fullName: fullName ? String(fullName) : undefined,
        role: role === 'owner' ? 'owner' : 'member',
        expiresInDays: expiresInDays !== undefined ? Number(expiresInDays) : 7,
        reissue: Boolean(reissue),
        appOrigin: appOrigin ? String(appOrigin) : undefined,
      });

      res.status(200).json(result);
    } catch (err: unknown) {
      if (err instanceof InvitationRedemptionError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      const classified = classifyBackendFirestoreError(err, targetConfig);
      res.status(classified.statusCode).json({
        error: classified.error,
        code: classified.code,
      });
    }
  });

  // POST /api/workspaces/member-invitations/rotate
  // Owner-only endpoint to reissue/rotate a Studio Team Member invitation token and extend expiration.
  router.post('/workspaces/member-invitations/rotate', async (req: Request, res: Response) => {
    let targetConfig: AppletFirebaseConfig = {
      projectId: 'unknown',
      firestoreDatabaseId: 'unknown',
    };
    try {
      const { workspaceId, invitationId, expiresInDays, appOrigin } = req.body || {};
      const adminCtx =
        customDb && (customApp || customVerifyIdToken)
          ? {
              db: customDb,
              app: customApp,
              config: { projectId: 'demo-yillee-test', firestoreDatabaseId: '(default)' },
            }
          : getServerFirebaseAdmin();
      targetConfig = adminCtx.config;

      const caller = await verifyBearerTokenIdentity(req, adminCtx.app, customVerifyIdToken);
      const result = await rotateWorkspaceMemberInvitationOnServer({
        db: adminCtx.db,
        caller,
        workspaceId: String(workspaceId || ''),
        invitationId: String(invitationId || ''),
        expiresInDays: expiresInDays !== undefined ? Number(expiresInDays) : 7,
        appOrigin: appOrigin ? String(appOrigin) : undefined,
      });

      res.status(200).json(result);
    } catch (err: unknown) {
      if (err instanceof InvitationRedemptionError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      const classified = classifyBackendFirestoreError(err, targetConfig);
      res.status(classified.statusCode).json({
        error: classified.error,
        code: classified.code,
      });
    }
  });

  // POST /api/workspaces/member-invitations/revoke
  // Owner-only endpoint to revoke a pending Studio Team Member invitation.
  router.post('/workspaces/member-invitations/revoke', async (req: Request, res: Response) => {
    let targetConfig: AppletFirebaseConfig = {
      projectId: 'unknown',
      firestoreDatabaseId: 'unknown',
    };
    try {
      const { workspaceId, invitationId } = req.body || {};
      const adminCtx =
        customDb && (customApp || customVerifyIdToken)
          ? {
              db: customDb,
              app: customApp,
              config: { projectId: 'demo-yillee-test', firestoreDatabaseId: '(default)' },
            }
          : getServerFirebaseAdmin();
      targetConfig = adminCtx.config;

      const caller = await verifyBearerTokenIdentity(req, adminCtx.app, customVerifyIdToken);
      const result = await revokeWorkspaceMemberInvitationOnServer({
        db: adminCtx.db,
        caller,
        workspaceId: String(workspaceId || ''),
        invitationId: String(invitationId || ''),
      });

      res.status(200).json(result);
    } catch (err: unknown) {
      if (err instanceof InvitationRedemptionError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      const classified = classifyBackendFirestoreError(err, targetConfig);
      res.status(classified.statusCode).json({
        error: classified.error,
        code: classified.code,
      });
    }
  });

  // POST /api/workspaces/member-invitations/preview
  // Validates a Studio Team Member invitation token and returns sanitized metadata without exposing tokenHash.
  router.post('/workspaces/member-invitations/preview', async (req: Request, res: Response) => {
    let targetConfig: AppletFirebaseConfig = {
      projectId: 'unknown',
      firestoreDatabaseId: 'unknown',
    };
    try {
      const { workspaceId, invitationId, rawToken } = req.body || {};
      const adminCtx = customDb
        ? {
            db: customDb,
            config: { projectId: 'demo-yillee-test', firestoreDatabaseId: '(default)' },
          }
        : getServerFirebaseAdmin();
      targetConfig = adminCtx.config;

      const preview = await previewWorkspaceMemberInvitationOnServer({
        db: adminCtx.db,
        workspaceId: String(workspaceId || ''),
        invitationId: String(invitationId || ''),
        rawToken: String(rawToken || ''),
      });

      res.status(200).json({ preview });
    } catch (err: unknown) {
      if (err instanceof InvitationRedemptionError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      const classified = classifyBackendFirestoreError(err, targetConfig);
      res.status(classified.statusCode).json({
        error: classified.error,
        code: classified.code,
      });
    }
  });

  // POST /api/workspaces/member-invitations/redeem
  // Authenticates the invited colleague and atomically grants studio workspace membership.
  router.post('/workspaces/member-invitations/redeem', async (req: Request, res: Response) => {
    let targetConfig: AppletFirebaseConfig = {
      projectId: 'unknown',
      firestoreDatabaseId: 'unknown',
    };
    try {
      const { workspaceId, invitationId, rawToken } = req.body || {};
      const adminCtx =
        customDb && (customApp || customVerifyIdToken)
          ? {
              db: customDb,
              app: customApp,
              config: { projectId: 'demo-yillee-test', firestoreDatabaseId: '(default)' },
            }
          : getServerFirebaseAdmin();
      targetConfig = adminCtx.config;

      const caller = await verifyBearerTokenIdentity(req, adminCtx.app, customVerifyIdToken);
      const result = await redeemWorkspaceMemberInvitationOnServer({
        db: adminCtx.db,
        caller,
        workspaceId: String(workspaceId || ''),
        invitationId: String(invitationId || ''),
        rawToken: String(rawToken || ''),
      });

      res.status(200).json(result);
    } catch (err: unknown) {
      if (err instanceof InvitationRedemptionError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      const classified = classifyBackendFirestoreError(err, targetConfig);
      res.status(classified.statusCode).json({
        error: classified.error,
        code: classified.code,
      });
    }
  });

  // POST /api/account/sync-profile
  // Synchronizes the caller's Firestore /users/{uid} and UID-bound memberships with their verified Firebase Auth email.
  router.post('/account/sync-profile', async (req: Request, res: Response) => {
    let targetConfig: AppletFirebaseConfig = {
      projectId: 'unknown',
      firestoreDatabaseId: 'unknown',
    };
    try {
      const { displayName } = req.body || {};
      const adminCtx =
        customDb && (customApp || customVerifyIdToken)
          ? {
              db: customDb,
              app: customApp,
              config: { projectId: 'demo-yillee-test', firestoreDatabaseId: '(default)' },
            }
          : getServerFirebaseAdmin();
      targetConfig = adminCtx.config;

      const caller = await verifyBearerTokenIdentity(req, adminCtx.app, customVerifyIdToken);
      const result = await syncUserProfileIdentityOnServer({
        db: adminCtx.db,
        caller,
        displayName: typeof displayName === 'string' ? displayName : undefined,
      });

      res.status(200).json(result);
    } catch (err: unknown) {
      if (err instanceof InvitationRedemptionError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      const classified = classifyBackendFirestoreError(err, targetConfig);
      res.status(classified.statusCode).json({
        error: classified.error,
        code: classified.code,
      });
    }
  });

  // POST /api/workspaces/leads/create
  // Authenticated Studio-only endpoint to create manual Leads while preserving `allow create: if false` in Firestore rules.
  router.post('/workspaces/leads/create', async (req: Request, res: Response) => {
    let targetConfig: AppletFirebaseConfig = {
      projectId: 'unknown',
      firestoreDatabaseId: 'unknown',
    };
    try {
      const { workspaceId, lead, clientRequestId } = req.body || {};
      const adminCtx =
        customDb && (customApp || customVerifyIdToken)
          ? {
              db: customDb,
              app: customApp,
              config: { projectId: 'demo-yillee-test', firestoreDatabaseId: '(default)' },
            }
          : getServerFirebaseAdmin();
      targetConfig = adminCtx.config;

      const caller = await verifyBearerTokenIdentity(req, adminCtx.app, customVerifyIdToken);
      const result = await createManualLeadOnServer({
        db: adminCtx.db,
        caller,
        workspaceId: String(workspaceId || ''),
        payload: lead,
        clientRequestId: clientRequestId ? String(clientRequestId) : undefined,
      });

      res.status(result.status === 'duplicate' ? 200 : 201).json(result);
    } catch (err: unknown) {
      if (err instanceof InvitationRedemptionError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      const classified = classifyBackendFirestoreError(err, targetConfig, 'Manual lead creation');
      res.status(classified.statusCode).json({
        error: classified.error,
        code: classified.code,
      });
    }
  });

  return router;
}

export function createRainbyteWebhookRouter(
  customDb?: Firestore,
  customEnv: NodeJS.ProcessEnv = process.env
) {
  const router = express.Router();
  const paths = ['/webhooks/rainbyte-inquiries', '/v1/webhooks/rainbyte-inquiries', '/v1/v1/webhooks/rainbyte-inquiries'];
  const parseBody = express.raw({ limit: '64kb', type: 'application/json', inflate: false });

  router.post(paths, parseBody, async (req: Request, res: Response) => {
    try {
      if (!req.is('application/json') || !Buffer.isBuffer(req.body)) {
        res.status(415).json({ code: 'UNSUPPORTED_MEDIA_TYPE' });
        return;
      }
      const result = await processRainbyteInquiryWebhook({
        db: customDb ?? (() => getServerFirebaseAdmin().db),
        headers: req.headers,
        rawBody: req.body,
        env: customEnv,
      });
      res.status(200).json(result);
    } catch (err: unknown) {
      if (err instanceof WebhookProcessingError) {
        res.status(err.statusCode).json({ code: err.code, error: err.message });
        return;
      }
      console.error(JSON.stringify({ event: 'rainbyte_inquiry_ingestion_failed', code: 'STORAGE_UNAVAILABLE' }));
      res.status(503).json({ code: 'STORAGE_UNAVAILABLE' });
    }
  }, (err: { status?: number }, _req: Request, res: Response, _next: express.NextFunction) => {
    if (err.status === 413) {
      res.status(413).json({ code: 'PAYLOAD_TOO_LARGE' });
    } else if (err.status === 415) {
      res.status(415).json({ code: 'UNSUPPORTED_MEDIA_TYPE' });
    } else {
      res.status(400).json({ code: 'INVALID_REQUEST_BODY' });
    }
  });

  return router;
}

export function resolveServerPort(raw: string | undefined): number {
  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed > 0 && parsed < 65536 ? parsed : 3000;
}

/** Candidate Content-Security-Policy (report-only). Allows Firebase Auth/Firestore and Google Fonts. */
export const CSP_REPORT_ONLY_POLICY = [
  "default-src 'self'",
  "script-src 'self' https://apis.google.com https://www.gstatic.com https://*.firebaseapp.com https://www.google.com https://www.recaptcha.net",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https:",
  "connect-src 'self' https://*.googleapis.com https://*.firebaseio.com wss://*.firebaseio.com https://*.firebaseapp.com https://www.google.com https://content-firebaseappcheck.googleapis.com",
  'frame-src https://*.firebaseapp.com https://accounts.google.com https://apis.google.com https://www.google.com https://www.recaptcha.net',
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  'report-uri /api/csp-report',
].join('; ');

/**
 * Baseline security headers for the production server. `FRAME_ANCESTORS`
 * (space-separated origins) can extend the allowed embedders when needed.
 */
export function createSecurityHeadersMiddleware(env: NodeJS.ProcessEnv = process.env) {
  const extraAncestors = (env.FRAME_ANCESTORS || '').trim();
  const frameAncestors = `'self'${extraAncestors ? ` ${extraAncestors}` : ''}`;
  return (_req: Request, res: Response, next: express.NextFunction) => {
    res.setHeader('Content-Security-Policy', `frame-ancestors ${frameAncestors}`);
    // Full policy in report-only mode first: violations are reported to /api/csp-report
    // without blocking anything, so the policy can be tuned before it is enforced.
    res.setHeader('Content-Security-Policy-Report-Only', CSP_REPORT_ONLY_POLICY);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Strict-Transport-Security', 'max-age=31536000');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  };
}

/**
 * Serves the built SPA: static assets from `distPath`, JSON 404 for unknown
 * `/api` routes and missing asset files, and `index.html` for every other GET
 * so deep links and refreshes (e.g. /privacy, /clients) load the app.
 */
export function createSpaRouter(distPath: string) {
  const router = express.Router();
  router.use(express.static(distPath, { index: false }));
  router.all(/^\/api(\/.*)?$/, (_req, res) => {
    res.status(404).json({ code: 'NOT_FOUND' });
  });
  router.get(/^\/assets\//, (_req, res) => {
    res.status(404).end();
  });
  router.get('*', (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(distPath, 'index.html'));
  });
  return router;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  // Resolve the real client IP behind Google Front End (used by rate limiting).
  app.set('trust proxy', resolveTrustProxyHops(process.env));
  const httpServer = http.createServer(app);
  const PORT = resolveServerPort(process.env.PORT);

  const integrationEnv = ['RAINBYTE_WORKSPACE_ID', 'YILLEE_CRM_API_KEY', 'YILLEE_CRM_WEBHOOK_SECRET'];
  if (integrationEnv.some((name) => process.env[name]?.trim())) {
    validateRainbyteWebhookConfig(process.env);
  }
  // GET /api/version — public, no secrets: which release is running (deploy verification).
  const versionInfo = readServerVersionInfo(process.cwd(), process.env.NODE_ENV === 'production');
  console.log(`Yillee ${versionInfo.version} (${versionInfo.buildId ?? 'dev build'})`);
  app.get('/api/version', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(versionInfo);
  });
  app.use('/api', createInvitationApiRouter());

  if (process.env.NODE_ENV !== 'production') {
    if (process.env.DISABLE_HMR === undefined) {
      process.env.DISABLE_HMR = 'true';
    }
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: {
          server: httpServer,
        },
        allowedHosts: true,
        watch: null,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(createSecurityHeadersMiddleware(process.env));
    app.use(createSpaRouter(path.join(process.cwd(), 'dist')));
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Yillee server running on http://0.0.0.0:${PORT}`);
  });
}

const isMainModule =
  !process.env.VITEST &&
  Boolean(
    process.argv[1] &&
      (path.resolve(process.argv[1]) === fileURLToPath(import.meta.url) ||
        path.resolve(process.argv[1]) === path.resolve(process.cwd(), 'server.ts') ||
        process.argv[1].endsWith('server.ts'))
  );

if (isMainModule) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}
