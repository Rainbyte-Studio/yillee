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
import { createWorkspaceOnServer } from './src/server/workspaceProvisioningService.ts';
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

function classifyBackendFirestoreError(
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
      'Authentication token is required to accept an invitation.'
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
  router.use(
    express.json({
      limit: '64kb',
      verify: (req: Request, _res: Response, buf: Buffer) => {
        (req as any).rawBody = buf.toString('utf8');
      },
    })
  );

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

  // POST /api/v1/webhooks/rainbyte-inquiries & /api/webhooks/rainbyte-inquiries
  // Authenticated receiving endpoint for incoming project inquiries from Rainbyte Studio.
  const handleRainbyteInquiryWebhook = async (req: Request, res: Response) => {
    let targetConfig: AppletFirebaseConfig = {
      projectId: 'unknown',
      firestoreDatabaseId: 'unknown',
    };
    try {
      const adminCtx = customDb
        ? {
            db: customDb,
            config: { projectId: 'demo-yillee-test', firestoreDatabaseId: '(default)' },
          }
        : getServerFirebaseAdmin();
      targetConfig = adminCtx.config;

      const rawBody = (req as any).rawBody ?? JSON.stringify(req.body ?? {});

      const result = await processRainbyteInquiryWebhook({
        db: adminCtx.db,
        headers: req.headers as Record<string, string | string[] | undefined>,
        rawBody,
        body: req.body,
        env: customEnv,
        clientIp: req.ip,
        userAgent: req.get('user-agent'),
      });

      res.status(200).json(result);
    } catch (err: unknown) {
      if (err instanceof WebhookProcessingError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      const classified = classifyBackendFirestoreError(err, targetConfig);
      res.status(classified.statusCode).json({
        error: classified.error,
        code: classified.code,
      });
    }
  };

  router.post('/v1/webhooks/rainbyte-inquiries', handleRainbyteInquiryWebhook);
  router.post('/webhooks/rainbyte-inquiries', handleRainbyteInquiryWebhook);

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
  router.use(
    express.json({
      limit: '64kb',
      verify: (req: Request, _res: Response, buf: Buffer) => {
        (req as any).rawBody = buf.toString('utf8');
      },
    })
  );

  const handleWebhook = async (req: Request, res: Response) => {
    let targetConfig: AppletFirebaseConfig = {
      projectId: 'unknown',
      firestoreDatabaseId: 'unknown',
    };
    try {
      const adminCtx = customDb
        ? {
            db: customDb,
            config: { projectId: 'demo-yillee-test', firestoreDatabaseId: '(default)' },
          }
        : getServerFirebaseAdmin();
      targetConfig = adminCtx.config;

      const rawBody = (req as any).rawBody ?? JSON.stringify(req.body ?? {});

      const result = await processRainbyteInquiryWebhook({
        db: adminCtx.db,
        headers: req.headers as Record<string, string | string[] | undefined>,
        rawBody,
        body: req.body,
        env: customEnv,
        clientIp: req.ip,
        userAgent: req.get('user-agent'),
      });

      res.status(200).json(result);
    } catch (err: unknown) {
      if (err instanceof WebhookProcessingError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      const classified = classifyBackendFirestoreError(err, targetConfig);
      res.status(classified.statusCode).json({
        error: classified.error,
        code: classified.code,
      });
    }
  };

  router.post('/webhooks/rainbyte-inquiries', handleWebhook);
  router.post('/v1/webhooks/rainbyte-inquiries', handleWebhook);

  return router;
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  const PORT = 3000;

  app.use('/api/v1', createRainbyteWebhookRouter());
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
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*all', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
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
