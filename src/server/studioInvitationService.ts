import crypto from 'node:crypto';
import type { Firestore } from 'firebase-admin/firestore';
import { OFFICIAL_APP_URL } from '../config/appMeta.ts';
import {
  buildStudioInvitationUrl,
  sanitizeSharedApplicationOrigin,
} from '../domain/businessLogic.ts';
import type {
  ActivityEvent,
  CurrencyCode,
  DateFormatPreference,
  StudioInvitation,
  Workspace,
  WorkspaceEntitlement,
  WorkspaceMember,
} from '../types/domain.ts';
import {
  computeServerTokenSha256Hex,
  InvitationRedemptionError,
  isValidFirestoreId,
  parseServerTimestampMillis,
  type VerifiedCallerIdentity,
  verifyTokenAgainstHashTimingSafe,
} from './invitationRedemptionService.ts';

export interface VerifiedOperatorIdentity extends VerifiedCallerIdentity {
  platformOperatorClaim?: boolean;
}

export interface SanitizedStudioInvitationPreview {
  id: string;
  suggestedStudioName: string;
  invitedByName: string;
  status: StudioInvitation['status'];
  expiresAt: string;
}

const VALID_CURRENCIES: CurrencyCode[] = ['EUR', 'USD', 'GBP'];
const VALID_DATE_FORMATS: DateFormatPreference[] = ['DD/MM/YYYY', 'YYYY-MM-DD', 'MM/DD/YYYY'];

/**
 * Parses the explicit server-side allowlist of verified Firebase Auth UIDs authorized
 * to issue early-access studio invitations (`PLATFORM_OPERATOR_UIDS`).
 * Never infers authority from workspace ownership, workspace membership, email domain, or guessed UIDs.
 */
export function parsePlatformOperatorUids(env: NodeJS.ProcessEnv = process.env): string[] {
  const raw = (env.PLATFORM_OPERATOR_UIDS || '').trim();
  if (!raw) return [];
  return Array.from(
    new Set(
      raw
        .split(',')
        .map((s) => s.trim())
        .filter((uid) => isValidFirestoreId(uid))
    )
  );
}

export function isPlatformOperatorAuthorized(
  caller: VerifiedOperatorIdentity | null | undefined,
  env: NodeJS.ProcessEnv = process.env
): {
  configured: boolean;
  authorized: boolean;
} {
  const allowlist = parsePlatformOperatorUids(env);
  const hasExplicitClaim = caller?.platformOperatorClaim === true;
  const configured = allowlist.length > 0 || hasExplicitClaim;

  if (!caller || !caller.uid || !caller.emailVerified) {
    return { configured, authorized: false };
  }

  if (hasExplicitClaim) {
    return { configured: true, authorized: true };
  }

  if (allowlist.length === 0) {
    return { configured: false, authorized: false };
  }

  return {
    configured: true,
    authorized: allowlist.includes(caller.uid),
  };
}

/**
 * Resolves the canonical application origin for server-generated invitation links
 * from explicit configuration, never from unvalidated `Host` / `X-Forwarded-Host`
 * headers and never from AI Studio `ais-dev-*` / `ais-pre-*` preview URLs.
 *
 * Order: `PUBLIC_APP_URL` → `APP_URL` (ignored when it is an auto-assigned
 * `*.run.app` service URL, which AI Studio injects on publish) → OFFICIAL_APP_URL.
 * Links on the run.app host would bypass the official domain (and its OAuth
 * authorized-domain configuration).
 */
export function resolveServerCanonicalAppOrigin(env: NodeJS.ProcessEnv = process.env): string {
  const publicAppUrl = sanitizeSharedApplicationOrigin(env.PUBLIC_APP_URL || '');
  if (publicAppUrl) {
    return publicAppUrl;
  }
  const configuredAppUrl = sanitizeSharedApplicationOrigin(env.APP_URL || '');
  if (configuredAppUrl && !isAutoAssignedRunAppOrigin(configuredAppUrl)) {
    return configuredAppUrl;
  }
  return OFFICIAL_APP_URL;
}

export function isAutoAssignedRunAppOrigin(origin: string): boolean {
  try {
    return new URL(origin).hostname.toLowerCase().endsWith('.run.app');
  } catch {
    return false;
  }
}

export function computeDeterministicStudioWorkspaceId(invitationId: string): string {
  return `ws_studio_${invitationId.trim()}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
}

/**
 * Issues a single-use, expiring early-access studio invitation bound to a verified email.
 * Restricted strictly to configured platform operators (`PLATFORM_OPERATOR_UIDS` or verified custom claim).
 */
export async function createStudioInvitationOnServer(params: {
  db: Firestore;
  caller: VerifiedOperatorIdentity | null | undefined;
  email: string;
  suggestedStudioName?: string;
  expirationDays?: number;
  serverNowMs?: number;
  env?: NodeJS.ProcessEnv;
}): Promise<{
  invitation: Omit<StudioInvitation, 'tokenHash' | 'redeemedTokenHash'>;
  invitationUrl: string;
  rawToken: string;
}> {
  const {
    db,
    caller,
    email,
    suggestedStudioName = '',
    expirationDays = 7,
    serverNowMs = Date.now(),
    env = process.env,
  } = params;

  if (!caller || !isValidFirestoreId(caller.uid) || !caller.email?.trim()) {
    throw new InvitationRedemptionError(
      401,
      'UNAUTHENTICATED',
      'Authentication is required to issue a studio early-access invitation.'
    );
  }

  if (!caller.emailVerified) {
    throw new InvitationRedemptionError(
      403,
      'EMAIL_NOT_VERIFIED',
      'Verified operator email is required.'
    );
  }

  const operatorCheck = isPlatformOperatorAuthorized(caller, env);
  if (!operatorCheck.configured) {
    throw new InvitationRedemptionError(
      503,
      'PLATFORM_OPERATORS_UNCONFIGURED',
      'Early-access studio provisioning is currently disabled because PLATFORM_OPERATOR_UIDS is not configured on the server.'
    );
  }

  if (!operatorCheck.authorized) {
    throw new InvitationRedemptionError(
      403,
      'FORBIDDEN_NOT_PLATFORM_OPERATOR',
      'Your account is not authorized in PLATFORM_OPERATOR_UIDS to provision new studio workspaces.'
    );
  }

  const normalizedEmail = (email || '').trim().toLowerCase();
  if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    throw new InvitationRedemptionError(
      400,
      'INVALID_EMAIL',
      'Provide a valid email address for the invited studio owner.'
    );
  }

  const cleanStudioName = (suggestedStudioName || '').trim().slice(0, 120);
  const safeDays = Math.min(30, Math.max(1, Math.trunc(Number(expirationDays) || 7)));
  const nowISO = new Date(serverNowMs).toISOString();
  const expiresAtISO = new Date(serverNowMs + safeDays * 24 * 60 * 60 * 1000).toISOString();

  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = computeServerTokenSha256Hex(rawToken);
  const invitationId = `sinv_${serverNowMs.toString(36)}_${crypto.randomBytes(6).toString('hex')}`;

  const invitationDoc: StudioInvitation = {
    id: invitationId,
    email: normalizedEmail,
    suggestedStudioName: cleanStudioName,
    tokenHash,
    status: 'pending',
    expiresAt: expiresAtISO,
    invitedByUid: caller.uid,
    invitedByName: (caller.displayName || caller.email.split('@')[0] || 'Yillee Team')
      .trim()
      .slice(0, 120),
    createdAt: nowISO,
    updatedAt: nowISO,
  };

  await db.collection('studio_invitations').doc(invitationId).set(invitationDoc);

  const origin = resolveServerCanonicalAppOrigin(env);
  const invitationUrl = buildStudioInvitationUrl(origin, invitationId, rawToken);
  const { tokenHash: _omitted, ...sanitizedInvitation } = invitationDoc;

  return {
    invitation: sanitizedInvitation,
    invitationUrl,
    rawToken,
  };
}

/**
 * Previews an early-access studio invitation on the server after verifying the supplied raw token.
 * Never exposes `tokenHash` or invitee email to unauthenticated callers.
 */
export async function previewStudioInvitationOnServer(params: {
  db: Firestore;
  invitationId: string;
  rawToken: string;
  serverNowMs?: number;
}): Promise<SanitizedStudioInvitationPreview> {
  const { db, invitationId, rawToken, serverNowMs = Date.now() } = params;

  if (!isValidFirestoreId(invitationId)) {
    throw new InvitationRedemptionError(
      400,
      'INVALID_PARAMETERS',
      'Invalid studio invitation identifier.'
    );
  }

  const invSnap = await db.collection('studio_invitations').doc(invitationId).get();
  if (!invSnap.exists) {
    throw new InvitationRedemptionError(
      404,
      'INVITATION_NOT_FOUND',
      'This studio invitation link could not be found or has expired.'
    );
  }

  const invitation = invSnap.data() as StudioInvitation;

  const matchesActiveHash = verifyTokenAgainstHashTimingSafe(rawToken, invitation.tokenHash);
  const matchesRedeemedHash =
    invitation.status === 'accepted' &&
    Boolean(invitation.redeemedTokenHash) &&
    verifyTokenAgainstHashTimingSafe(rawToken, invitation.redeemedTokenHash);

  if (!matchesActiveHash && !matchesRedeemedHash) {
    throw new InvitationRedemptionError(
      403,
      'INVALID_TOKEN',
      'Invalid or unrecognized studio invitation token.'
    );
  }

  if (invitation.status === 'revoked') {
    throw new InvitationRedemptionError(
      410,
      'INVITATION_REVOKED',
      'This studio invitation has been revoked.'
    );
  }

  const expiresAtMs = parseServerTimestampMillis(invitation.expiresAt);
  if (
    invitation.status === 'expired' ||
    expiresAtMs === null ||
    (invitation.status !== 'accepted' && expiresAtMs <= serverNowMs)
  ) {
    throw new InvitationRedemptionError(
      410,
      'INVITATION_EXPIRED',
      'This studio invitation has expired. Request a new early-access invitation link.'
    );
  }

  return {
    id: invitation.id,
    suggestedStudioName: invitation.suggestedStudioName || '',
    invitedByName: invitation.invitedByName || 'Yillee Early Access',
    status: invitation.status,
    expiresAt: invitation.expiresAt,
  };
}

/**
 * Atomically redeems a single-use early-access studio invitation on the trusted backend:
 * - Verifies caller authentication, `emailVerified == true`, and email match.
 * - Verifies tokenHash in constant time and enforces server-clock expiration.
 * - Atomically creates the workspace (with `businessDetailsConfirmed: false` and safe defaults),
 *   owner membership (`workspaces/{ws}/members/{uid}` and `user_memberships/{uid}_{ws}`),
 *   entitlement (`workspaces/{ws}/entitlements/current`), and audit activity.
 * - Uses deterministic workspace ID `ws_studio_${invitation.id}` so concurrent calls or retries
 *   are idempotent and never create duplicate workspaces.
 * - Never grants platform-level permissions to the invited studio owner.
 */
export async function redeemStudioInvitationOnServer(params: {
  db: Firestore;
  caller: VerifiedCallerIdentity | null | undefined;
  invitationId: string;
  rawToken: string;
  studioName: string;
  defaultCurrency?: CurrencyCode;
  timezone?: string;
  dateFormat?: DateFormatPreference;
  serverNowMs?: number;
}): Promise<{
  workspace: Workspace;
  membership: WorkspaceMember;
  alreadyAccepted: boolean;
}> {
  const {
    db,
    caller,
    invitationId,
    rawToken,
    studioName,
    defaultCurrency = 'EUR',
    timezone = 'Europe/Athens',
    dateFormat = 'DD/MM/YYYY',
    serverNowMs = Date.now(),
  } = params;

  if (!caller || !isValidFirestoreId(caller.uid) || !caller.email?.trim()) {
    throw new InvitationRedemptionError(
      401,
      'UNAUTHENTICATED',
      'Sign in to your Yillee account before accepting this invitation.'
    );
  }

  if (!caller.emailVerified) {
    throw new InvitationRedemptionError(
      403,
      'EMAIL_NOT_VERIFIED',
      'Your authentication provider must verify your email address before activating a studio workspace.'
    );
  }

  if (!isValidFirestoreId(invitationId)) {
    throw new InvitationRedemptionError(
      400,
      'INVALID_PARAMETERS',
      'Invalid studio invitation identifier.'
    );
  }

  if (typeof rawToken !== 'string' || rawToken.trim().length < 32) {
    throw new InvitationRedemptionError(
      403,
      'INVALID_TOKEN',
      'Invalid or unrecognized studio invitation token.'
    );
  }

  const nowISO = new Date(serverNowMs).toISOString();
  const normalizedCallerEmail = caller.email.trim().toLowerCase();
  const tokenHash = computeServerTokenSha256Hex(rawToken);
  const safeCurrency: CurrencyCode = VALID_CURRENCIES.includes(defaultCurrency)
    ? defaultCurrency
    : 'EUR';
  const safeDateFormat: DateFormatPreference = VALID_DATE_FORMATS.includes(dateFormat)
    ? dateFormat
    : 'DD/MM/YYYY';
  const safeTimezone = (timezone || 'Europe/Athens').trim().slice(0, 80) || 'Europe/Athens';

  return db.runTransaction(async (tx) => {
    const invRef = db.collection('studio_invitations').doc(invitationId);
    const invSnap = await tx.get(invRef);

    if (!invSnap.exists) {
      throw new InvitationRedemptionError(
        404,
        'INVITATION_NOT_FOUND',
        'Studio invitation not found.'
      );
    }

    const invitation = invSnap.data() as StudioInvitation;

    const matchesCurrentHash = verifyTokenAgainstHashTimingSafe(rawToken, invitation.tokenHash);
    const matchesAcceptedHash =
      invitation.status === 'accepted' &&
      Boolean(invitation.redeemedTokenHash) &&
      verifyTokenAgainstHashTimingSafe(rawToken, invitation.redeemedTokenHash);

    if (!matchesCurrentHash && !matchesAcceptedHash) {
      throw new InvitationRedemptionError(
        403,
        'INVALID_TOKEN',
        'Invalid or unrecognized studio invitation token.'
      );
    }

    const invitedEmail = (invitation.email || '').trim().toLowerCase();
    if (!invitedEmail || normalizedCallerEmail !== invitedEmail) {
      throw new InvitationRedemptionError(
        403,
        'EMAIL_MISMATCH',
        `Invitation email mismatch: this studio invitation was issued for ${invitation.email}, but you are signed in as ${caller.email}.`
      );
    }

    if (invitation.status === 'revoked') {
      throw new InvitationRedemptionError(
        410,
        'INVITATION_REVOKED',
        'This studio invitation has been revoked.'
      );
    }

    const workspaceId =
      invitation.acceptedWorkspaceId && isValidFirestoreId(invitation.acceptedWorkspaceId)
        ? invitation.acceptedWorkspaceId
        : computeDeterministicStudioWorkspaceId(invitation.id);
    const membershipIndexId = `${caller.uid}_${workspaceId}`.slice(0, 128);

    const wsRef = db.collection('workspaces').doc(workspaceId);
    const wsMemberRef = wsRef.collection('members').doc(caller.uid);
    const userMemRef = db.collection('user_memberships').doc(membershipIndexId);

    const [wsSnap, wsMemberSnap] = await Promise.all([tx.get(wsRef), tx.get(wsMemberRef)]);

    // Handle idempotent retry by the same invited owner vs. replay attempt
    if (invitation.status === 'accepted') {
      if (
        invitation.acceptedByUid === caller.uid &&
        wsSnap.exists &&
        wsMemberSnap.exists
      ) {
        return {
          workspace: wsSnap.data() as Workspace,
          membership: wsMemberSnap.data() as WorkspaceMember,
          alreadyAccepted: true,
        };
      }

      throw new InvitationRedemptionError(
        409,
        'INVITATION_ALREADY_USED',
        'This single-use studio invitation has already been redeemed.'
      );
    }

    if (invitation.status !== 'pending') {
      throw new InvitationRedemptionError(
        410,
        'INVITATION_UNAVAILABLE',
        `This studio invitation cannot be redeemed (status: ${invitation.status}).`
      );
    }

    const expiresAtMs = parseServerTimestampMillis(invitation.expiresAt);
    if (expiresAtMs === null || expiresAtMs <= serverNowMs) {
      throw new InvitationRedemptionError(
        410,
        'INVITATION_EXPIRED',
        `This studio invitation expired on ${invitation.expiresAt}. Request a new invitation link.`
      );
    }

    const resolvedName = (studioName || invitation.suggestedStudioName || '').trim().slice(0, 120);
    if (!resolvedName) {
      throw new InvitationRedemptionError(
        400,
        'STUDIO_NAME_REQUIRED',
        'Please enter your studio or business name to initialize your workspace.'
      );
    }

    const slug =
      resolvedName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 60) || 'studio';

    const logoText = (
      resolvedName
        .split(/\s+/)
        .map((w) => w[0])
        .join('')
        .toUpperCase()
        .slice(0, 3) || 'ST'
    ).slice(0, 12);

    const workspace: Workspace = {
      id: workspaceId,
      name: resolvedName,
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
      workspaceName: workspace.name,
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
      summary: `Provisioned early-access studio workspace "${workspace.name}" (${workspace.defaultCurrency}, ${workspace.timezone}).`,
      isDemo: false,
      createdAt: nowISO,
    };

    tx.set(wsRef, workspace);
    tx.set(wsMemberRef, ownerMember);
    tx.set(userMemRef, ownerMember);
    tx.set(wsRef.collection('entitlements').doc('current'), entitlement);
    tx.set(wsRef.collection('activities').doc(activityId), activity);
    tx.update(invRef, {
      status: 'accepted',
      redeemedTokenHash: tokenHash,
      acceptedByUid: caller.uid,
      acceptedWorkspaceId: workspaceId,
      acceptedAt: nowISO,
      updatedAt: nowISO,
    });

    return {
      workspace,
      membership: ownerMember,
      alreadyAccepted: false,
    };
  });
}
