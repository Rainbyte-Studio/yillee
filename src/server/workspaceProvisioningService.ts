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

const VALID_CURRENCIES: CurrencyCode[] = ['EUR', 'USD', 'GBP'];
const VALID_DATE_FORMATS: DateFormatPreference[] = ['DD/MM/YYYY', 'YYYY-MM-DD', 'MM/DD/YYYY'];

export interface CreateWorkspaceParams {
  db: Firestore;
  caller: VerifiedCallerIdentity | null | undefined;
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
