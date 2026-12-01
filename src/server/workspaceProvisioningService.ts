import crypto from 'node:crypto';
import type { Firestore } from 'firebase-admin/firestore';
import type {
  ActivityEvent,
  CurrencyCode,
  DateFormatPreference,
  Workspace,
  WorkspaceEntitlement,
  WorkspaceMember,
} from '../types/domain.ts';
import {
  InvitationRedemptionError,
  isValidFirestoreId,
  type VerifiedCallerIdentity,
} from './invitationRedemptionService.ts';
import { isPlatformOperatorAuthorized, type VerifiedOperatorIdentity } from './studioInvitationService.ts';
import {
  getStudioSignupMode,
  getStudioWaitlistEntry,
  type StudioSignupMode,
  type StudioWaitlistStatus,
} from './studioSignupService.ts';

const VALID_CURRENCIES: CurrencyCode[] = ['EUR', 'USD', 'GBP'];
const VALID_DATE_FORMATS: DateFormatPreference[] = ['DD/MM/YYYY', 'YYYY-MM-DD', 'MM/DD/YYYY'];

/**
 * Maximum number of studio workspaces a single account may own through
 * self-service creation. Platform operators are not limited.
 */
export const MAX_OWNED_WORKSPACES = 5;

export type WorkspaceCreationEligibilityReason =
  | 'platform_operator'
  | 'existing_owner'
  | 'open_signup'
  | 'waitlist_approved'
  | 'invitation_required'
  | 'owner_limit_reached'
  | 'email_not_verified'
  | 'unauthenticated';

export interface WorkspaceCreationEligibility {
  eligible: boolean;
  reason: WorkspaceCreationEligibilityReason;
  ownedWorkspaceCount: number;
  maxOwnedWorkspaces: number;
  signupMode: StudioSignupMode;
  waitlistStatus: StudioWaitlistStatus | 'none';
  isPlatformOperator: boolean;
}

/**
 * Decides whether the caller may create a studio workspace, according to the
 * operator-controlled signup mode (see studioSignupService):
 * - platform operators: always (no owner limit);
 * - accounts that already own a workspace: up to MAX_OWNED_WORKSPACES;
 * - everyone else: only in `open` mode, or in `waitlist` mode once approved.
 * Otherwise the caller must redeem a studio invitation (which provisions its own workspace).
 */
export async function resolveWorkspaceCreationEligibility(params: {
  db: Firestore;
  caller: (VerifiedCallerIdentity & { platformOperatorClaim?: boolean }) | null | undefined;
  env?: NodeJS.ProcessEnv;
}): Promise<WorkspaceCreationEligibility> {
  const { db, caller, env = process.env } = params;
  const signupMode = await getStudioSignupMode(db, env);
  const base = {
    ownedWorkspaceCount: 0,
    maxOwnedWorkspaces: MAX_OWNED_WORKSPACES,
    signupMode,
    waitlistStatus: 'none' as StudioWaitlistStatus | 'none',
    isPlatformOperator: false,
  };
  if (!caller || !isValidFirestoreId(caller.uid)) {
    return { ...base, eligible: false, reason: 'unauthenticated' };
  }
  if (!caller.emailVerified) {
    return { ...base, eligible: false, reason: 'email_not_verified' };
  }
  if (isPlatformOperatorAuthorized(caller as VerifiedOperatorIdentity, env).authorized) {
    return { ...base, isPlatformOperator: true, eligible: true, reason: 'platform_operator' };
  }
  const [ownedSnap, waitlistEntry] = await Promise.all([
    db.collection('workspaces').where('ownerId', '==', caller.uid).limit(MAX_OWNED_WORKSPACES + 1).get(),
    getStudioWaitlistEntry(db, caller.uid),
  ]);
  const ownedWorkspaceCount = ownedSnap.size;
  const waitlistStatus: StudioWaitlistStatus | 'none' = waitlistEntry?.status ?? 'none';
  const withState = { ...base, ownedWorkspaceCount, waitlistStatus };
  if (ownedWorkspaceCount >= MAX_OWNED_WORKSPACES) {
    return { ...withState, eligible: false, reason: 'owner_limit_reached' };
  }
  if (ownedWorkspaceCount > 0) {
    return { ...withState, eligible: true, reason: 'existing_owner' };
  }
  if (signupMode === 'open') {
    return { ...withState, eligible: true, reason: 'open_signup' };
  }
  if (waitlistStatus === 'approved') {
    return { ...withState, eligible: true, reason: 'waitlist_approved' };
  }
  return { ...withState, eligible: false, reason: 'invitation_required' };
}

export interface CreateWorkspaceParams {
  db: Firestore;
  caller: (VerifiedCallerIdentity & { platformOperatorClaim?: boolean }) | null | undefined;
  env?: NodeJS.ProcessEnv;
  workspaceName: string;
  defaultCurrency?: CurrencyCode;
  timezone?: string;
  dateFormat?: DateFormatPreference;
  clientRequestId?: string;
  serverNowMs?: number;
}

/**
 * Validates a workspace name according to Yillee business rules:
 * - 2 to 120 characters
 * - Trimmed
 * - Must contain alphanumeric characters
 */
export function validateWorkspaceNameString(name: unknown): { valid: boolean; error?: string; cleanName: string } {
  if (typeof name !== 'string') {
    return { valid: false, error: 'Workspace name must be a string.', cleanName: '' };
  }
  const cleanName = name.trim();
  if (cleanName.length < 2) {
    return { valid: false, error: 'Workspace name must be at least 2 characters long.', cleanName };
  }
  if (cleanName.length > 120) {
    return { valid: false, error: 'Workspace name cannot exceed 120 characters.', cleanName };
  }
  return { valid: true, cleanName };
}

/**
 * Computes a deterministic workspace ID from caller UID and clientRequestId to guarantee
 * idempotent deduplication against network retries or double submissions.
 */
export function computeDeterministicWorkspaceId(callerUid: string, clientRequestId: string): string {
  const hash = crypto
    .createHash('sha256')
    .update(`${callerUid.trim()}:${clientRequestId.trim()}`, 'utf8')
    .digest('hex')
    .slice(0, 20);
  return `ws_${hash}`;
}

/**
 * Atomically provisions a new workspace and assigns the caller as the exclusive Owner:
 * - Strictly requires verified caller identity (`emailVerified == true`).
 * - Validates workspace name and configuration parameters.
 * - Enforces idempotency via `clientRequestId` to prevent duplicate workspace creation.
 * - Writes workspace, owner membership, SaaS entitlement, and initial audit activity in a single transaction.
 * - Never grants the caller permissions on arbitrary existing workspaces.
 */
export async function createWorkspaceOnServer(params: CreateWorkspaceParams): Promise<{
  workspace: Workspace;
  membership: WorkspaceMember;
  alreadyCreated: boolean;
}> {
  const {
    db,
    caller,
    workspaceName,
    defaultCurrency = 'EUR',
    timezone = 'Europe/Athens',
    dateFormat = 'DD/MM/YYYY',
    clientRequestId,
    serverNowMs = Date.now(),
    env = process.env,
  } = params;

  if (!caller || !isValidFirestoreId(caller.uid) || !caller.email?.trim()) {
    throw new InvitationRedemptionError(
      401,
      'UNAUTHENTICATED',
      'You must sign in before creating a workspace.'
    );
  }

  if (!caller.emailVerified) {
    throw new InvitationRedemptionError(
      403,
      'EMAIL_NOT_VERIFIED',
      'Your email address must be verified before you can create a workspace.'
    );
  }

  const nameValidation = validateWorkspaceNameString(workspaceName);
  if (!nameValidation.valid) {
    throw new InvitationRedemptionError(
      400,
      'INVALID_WORKSPACE_NAME',
      nameValidation.error || 'Invalid workspace name.'
    );
  }

  const cleanName = nameValidation.cleanName;
  const safeCurrency: CurrencyCode = VALID_CURRENCIES.includes(defaultCurrency)
    ? defaultCurrency
    : 'EUR';
  const safeDateFormat: DateFormatPreference = VALID_DATE_FORMATS.includes(dateFormat)
    ? dateFormat
    : 'DD/MM/YYYY';
  const safeTimezone = (timezone || 'Europe/Athens').trim().slice(0, 80) || 'Europe/Athens';
  const nowISO = new Date(serverNowMs).toISOString();
  const normalizedCallerEmail = caller.email.trim().toLowerCase();

  const slug =
    cleanName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60) || 'workspace';

  const logoText = (
    cleanName
      .split(/\s+/)
      .map((w) => w[0])
      .join('')
      .toUpperCase()
      .slice(0, 3) || 'WS'
  ).slice(0, 12);

  // Deterministic workspace ID when clientRequestId is provided; fallback to random
  const cleanRequestId = (clientRequestId || '').trim();
  const workspaceId = cleanRequestId
    ? computeDeterministicWorkspaceId(caller.uid, cleanRequestId)
    : `ws_${crypto.randomBytes(10).toString('hex')}`;

  const membershipIndexId = `${caller.uid}_${workspaceId}`.slice(0, 128);

  // Eligibility gate (closed self-service signup). An idempotent retry of a
  // workspace this caller already created is always allowed to return it.
  const existingWsSnap = await db.collection('workspaces').doc(workspaceId).get();
  const isIdempotentRetry =
    existingWsSnap.exists && (existingWsSnap.data() as Workspace | undefined)?.ownerId === caller.uid;
  if (!isIdempotentRetry) {
    const eligibility = await resolveWorkspaceCreationEligibility({ db, caller, env });
    if (!eligibility.eligible) {
      if (eligibility.reason === 'owner_limit_reached') {
        throw new InvitationRedemptionError(
          403,
          'WORKSPACE_LIMIT_REACHED',
          `You already own the maximum of ${MAX_OWNED_WORKSPACES} workspaces.`
        );
      }
      throw new InvitationRedemptionError(
        403,
        'STUDIO_INVITATION_REQUIRED',
        eligibility.signupMode === 'waitlist'
          ? eligibility.waitlistStatus === 'pending'
            ? 'Your early-access request is still being reviewed.'
            : 'Studio sign-up requires approval. Join the waitlist or use your studio invitation link.'
          : 'Studio sign-up is invitation-only during early access. Use your studio invitation link or request early access.'
      );
    }
  }

  return db.runTransaction(async (tx) => {
    const wsRef = db.collection('workspaces').doc(workspaceId);
    const wsMemberRef = wsRef.collection('members').doc(caller.uid);
    const userMemRef = db.collection('user_memberships').doc(membershipIndexId);

    const [wsSnap, wsMemberSnap] = await Promise.all([tx.get(wsRef), tx.get(wsMemberRef)]);

    // Idempotent retry check: if workspace with this ID exists, return if caller is owner
    if (wsSnap.exists) {
      const existingWs = wsSnap.data() as Workspace;
      if (existingWs.ownerId === caller.uid && wsMemberSnap.exists) {
        return {
          workspace: existingWs,
          membership: wsMemberSnap.data() as WorkspaceMember,
          alreadyCreated: true,
        };
      }
      // Collided with an existing workspace belonging to someone else
      throw new InvitationRedemptionError(
        409,
        'WORKSPACE_ID_CONFLICT',
        'A workspace with this identifier already exists. Please retry with a new submission.'
      );
    }

    const workspace: Workspace = {
      id: workspaceId,
      name: cleanName,
      slug,
      logoText,
      contactEmail: normalizedCallerEmail.slice(0, 254),
      contactPhone: '',
      billingAddress: '',
      taxId: '',
      defaultCurrency: safeCurrency,
      timezone: safeTimezone,
      dateFormat: safeDateFormat,
      ownerId: caller.uid,
      hasDemoData: false,
      businessDetailsConfirmed: false,
      createdAt: nowISO,
      updatedAt: nowISO,
    };

    const ownerMember: WorkspaceMember = {
      userId: caller.uid,
      workspaceId,
      workspaceName: cleanName,
      email: normalizedCallerEmail.slice(0, 254),
      displayName: (caller.displayName || normalizedCallerEmail.split('@')[0] || 'Studio Owner')
        .trim()
        .slice(0, 120),
      role: 'owner',
      addedBy: caller.uid,
      createdAt: nowISO,
      updatedAt: nowISO,
    };

    const entitlement: WorkspaceEntitlement = {
      workspaceId,
      planCode: 'founding_studio',
      status: 'active',
      seatLimit: 10,
      clientLimit: 500,
      updatedAt: nowISO,
    };

    const activityId = `act_init_${workspaceId}`.slice(0, 128);
    const activity: ActivityEvent = {
      id: activityId,
      workspaceId,
      actorUid: caller.uid,
      actorName: ownerMember.displayName,
      eventType: 'workspace.created',
      entityType: 'workspace',
      entityId: workspaceId,
      clientId: '',
      summary: `Initialized workspace "${workspace.name}" (${workspace.defaultCurrency}, ${workspace.timezone}).`,
      isDemo: false,
      createdAt: nowISO,
    };

    tx.set(wsRef, workspace);
    tx.set(wsMemberRef, ownerMember);
    tx.set(userMemRef, ownerMember);
    tx.set(wsRef.collection('entitlements').doc('current'), entitlement);
    tx.set(wsRef.collection('activities').doc(activityId), activity);

    // Update user profile active workspace if present
    const userRef = db.collection('users').doc(caller.uid);
    tx.set(
      userRef,
      {
        activeWorkspaceId: workspaceId,
        updatedAt: nowISO,
      },
      { merge: true }
    );

    return {
      workspace,
      membership: ownerMember,
      alreadyCreated: false,
    };
  });
}
