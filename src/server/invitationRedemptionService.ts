import crypto from 'node:crypto';
import type { Firestore } from 'firebase-admin/firestore';
import {
  buildPortalNotificationRecord,
  computeDeterministicClientMembershipId,
} from '../domain/businessLogic.ts';
import type {
  ActivityEvent,
  ClientInvitation,
  ClientMembership,
  PortalClientProfile,
  WorkspacePortalConfig,
} from '../types/domain.ts';

export class InvitationRedemptionError extends Error {
  readonly statusCode: number;
  readonly code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.name = 'InvitationRedemptionError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export interface VerifiedCallerIdentity {
  uid: string;
  email: string;
  emailVerified: boolean;
  displayName?: string;
}

export interface SanitizedInvitationPreview {
  id: string;
  workspaceId: string;
  workspaceName: string;
  clientId: string;
  clientName: string;
  role: ClientInvitation['role'];
  invitedByName: string;
  status: ClientInvitation['status'];
  expiresAt: string;
}

const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

export function isValidFirestoreId(value: unknown): value is string {
  return typeof value === 'string' && SAFE_ID_REGEX.test(value);
}

/**
 * Computes SHA-256 hex digest using Node crypto without logging raw tokens.
 */
export function computeServerTokenSha256Hex(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken.trim(), 'utf8').digest('hex');
}

/**
 * Constant-time comparison of a raw invitation token against a stored 64-char SHA-256 hex digest.
 */
export function verifyTokenAgainstHashTimingSafe(
  rawToken: unknown,
  storedTokenHash: unknown
): boolean {
  if (typeof rawToken !== 'string' || rawToken.trim().length < 32 || rawToken.trim().length > 256) {
    return false;
  }
  if (typeof storedTokenHash !== 'string' || !/^[a-f0-9]{64}$/i.test(storedTokenHash.trim())) {
    return false;
  }
  const computedHex = computeServerTokenSha256Hex(rawToken);
  const a = Buffer.from(computedHex.toLowerCase(), 'utf8');
  const b = Buffer.from(storedTokenHash.trim().toLowerCase(), 'utf8');
  if (a.length !== b.length) {
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}

/**
 * Parses a stored expiration timestamp (Firestore Timestamp, epoch milliseconds, Date, or ISO string)
 * into UTC epoch milliseconds for authoritative server-clock comparison.
 */
export function parseServerTimestampMillis(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (value instanceof Date) {
    const ms = value.getTime();
    return Number.isFinite(ms) ? ms : null;
  }
  if (typeof value === 'object') {
    const maybeTs = value as { toMillis?: () => number; _seconds?: number; seconds?: number };
    if (typeof maybeTs.toMillis === 'function') {
      const ms = maybeTs.toMillis();
      return Number.isFinite(ms) ? ms : null;
    }
    const secs =
      typeof maybeTs._seconds === 'number'
        ? maybeTs._seconds
        : typeof maybeTs.seconds === 'number'
        ? maybeTs.seconds
        : null;
    if (secs !== null && Number.isFinite(secs)) {
      return secs * 1000;
    }
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return null;
    // If date-only YYYY-MM-DD, interpret as end of that UTC day
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      const ms = Date.parse(`${trimmed}T23:59:59.999Z`);
      return Number.isFinite(ms) ? ms : null;
    }
    const ms = Date.parse(trimmed);
    return Number.isFinite(ms) ? ms : null;
  }
  return null;
}

/**
 * Previews an invitation on the trusted backend after verifying the supplied raw token.
 * Never exposes `tokenHash`, `redeemedTokenHash`, or invitation lists to prospective client users.
 */
export async function previewClientInvitationOnServer(params: {
  db: Firestore;
  workspaceId: string;
  invitationId: string;
  rawToken: string;
  serverNowMs?: number;
}): Promise<SanitizedInvitationPreview> {
  const { db, workspaceId, invitationId, rawToken, serverNowMs = Date.now() } = params;

  if (!isValidFirestoreId(workspaceId) || !isValidFirestoreId(invitationId)) {
    throw new InvitationRedemptionError(
      400,
      'INVALID_PARAMETERS',
      'Invalid workspace or invitation identifier.'
    );
  }

  const invRef = db
    .collection('workspaces')
    .doc(workspaceId)
    .collection('client_invitations')
    .doc(invitationId);
  const invSnap = await invRef.get();

  if (!invSnap.exists) {
    throw new InvitationRedemptionError(
      404,
      'INVITATION_NOT_FOUND',
      'This invitation link could not be found or has expired.'
    );
  }

  const invitation = invSnap.data() as ClientInvitation & { expiresAtMillis?: unknown };

  const matchesActiveHash = verifyTokenAgainstHashTimingSafe(rawToken, invitation.tokenHash);
  const matchesRedeemedHash =
    invitation.status === 'accepted' &&
    Boolean(invitation.redeemedTokenHash) &&
    verifyTokenAgainstHashTimingSafe(rawToken, invitation.redeemedTokenHash);

  if (!matchesActiveHash && !matchesRedeemedHash) {
    throw new InvitationRedemptionError(
      403,
      'INVALID_TOKEN',
      'Invalid or unrecognized invitation token.'
    );
  }

  if (invitation.status === 'revoked') {
    throw new InvitationRedemptionError(
      410,
      'INVITATION_REVOKED',
      'This invitation has been revoked by the studio.'
    );
  }

  const expiresAtMs = parseServerTimestampMillis(
    invitation.expiresAtMillis ?? invitation.expiresAt
  );
  if (
    invitation.status === 'expired' ||
    expiresAtMs === null ||
    (invitation.status !== 'accepted' && expiresAtMs <= serverNowMs)
  ) {
    throw new InvitationRedemptionError(
      410,
      'INVITATION_EXPIRED',
      'This invitation has expired. Request a new invitation link from the studio.'
    );
  }

  return {
    id: invitation.id,
    workspaceId: invitation.workspaceId,
    workspaceName: invitation.workspaceName,
    clientId: invitation.clientId,
    clientName: invitation.clientName,
    role: invitation.role,
    invitedByName: invitation.invitedByName || 'Studio Team',
    status: invitation.status,
    expiresAt:
      typeof invitation.expiresAt === 'string'
        ? invitation.expiresAt
        : new Date(expiresAtMs).toISOString(),
  };
}

/**
 * Atomically validates and redeems a single-use client portal invitation on the trusted backend.
 * - Verifies caller authentication and verified email.
 * - Loads invitation independently of browser claims.
 * - Verifies raw token against stored SHA-256 hash using timing-safe comparison.
 * - Enforces expiration using server clock time (`serverNowMs`).
 * - Rejects revoked, used, expired, or email-mismatched invitations.
 * - Derives workspaceId, clientId, and role strictly from the stored invitation.
 * - Verifies workspace portal and client portal enablement.
 * - Blocks revoked users from restoring access via any invitation.
 * - Atomically marks the invitation accepted and writes workspace-qualified membership records.
 */
export async function redeemClientInvitationOnServer(params: {
  db: Firestore;
  caller: VerifiedCallerIdentity | null | undefined;
  workspaceId: string;
  invitationId: string;
  rawToken: string;
  serverNowMs?: number;
}): Promise<{ membership: ClientMembership; alreadyAccepted: boolean }> {
  const { db, caller, workspaceId, invitationId, rawToken, serverNowMs = Date.now() } = params;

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
      'Your authentication provider must verify your email address before accepting this invitation.'
    );
  }

  if (!isValidFirestoreId(workspaceId) || !isValidFirestoreId(invitationId)) {
    throw new InvitationRedemptionError(
      400,
      'INVALID_PARAMETERS',
      'Invalid workspace or invitation identifier.'
    );
  }

  if (typeof rawToken !== 'string' || rawToken.trim().length < 32) {
    throw new InvitationRedemptionError(
      403,
      'INVALID_TOKEN',
      'Invalid or unrecognized invitation token.'
    );
  }

  const nowISO = new Date(serverNowMs).toISOString();
  const normalizedCallerEmail = caller.email.trim().toLowerCase();
  const tokenHash = computeServerTokenSha256Hex(rawToken);

  return db.runTransaction(async (tx) => {
    const invRef = db
      .collection('workspaces')
      .doc(workspaceId)
      .collection('client_invitations')
      .doc(invitationId);
    const invSnap = await tx.get(invRef);

    if (!invSnap.exists) {
      throw new InvitationRedemptionError(
        404,
        'INVITATION_NOT_FOUND',
        'Invitation not found.'
      );
    }

    const invitation = invSnap.data() as ClientInvitation & { expiresAtMillis?: unknown };

    // Derive workspace, client, and role exclusively from the stored invitation
    const derivedWorkspaceId = invitation.workspaceId;
    const derivedClientId = invitation.clientId;
    const derivedRole = invitation.role;

    if (
      !isValidFirestoreId(derivedWorkspaceId) ||
      derivedWorkspaceId !== workspaceId ||
      !isValidFirestoreId(derivedClientId) ||
      (derivedRole !== 'client_admin' && derivedRole !== 'client_member')
    ) {
      throw new InvitationRedemptionError(
        400,
        'CORRUPT_INVITATION',
        'Stored invitation record is invalid.'
      );
    }

    // Verify supplied token against stored hash (never log rawToken or tokenHash)
    const matchesCurrentHash = verifyTokenAgainstHashTimingSafe(rawToken, invitation.tokenHash);
    const matchesAcceptedHash =
      invitation.status === 'accepted' &&
      Boolean(invitation.redeemedTokenHash) &&
      verifyTokenAgainstHashTimingSafe(rawToken, invitation.redeemedTokenHash);

    if (!matchesCurrentHash && !matchesAcceptedHash) {
      throw new InvitationRedemptionError(
        403,
        'INVALID_TOKEN',
        'Invalid or unrecognized invitation token.'
      );
    }

    // Verify email matches invited email address
    const invitedEmail = (invitation.email || '').trim().toLowerCase();
    if (!invitedEmail || normalizedCallerEmail !== invitedEmail) {
      throw new InvitationRedemptionError(
        403,
        'EMAIL_MISMATCH',
        `Invitation email mismatch: this invitation was issued for ${invitation.email}, but you are signed in as ${caller.email}.`
      );
    }

    if (invitation.status === 'revoked') {
      throw new InvitationRedemptionError(
        410,
        'INVITATION_REVOKED',
        'This invitation has been revoked by the studio.'
      );
    }

    // Check workspace portal enablement and client portal enablement
    const portalConfigRef = db
      .collection('workspaces')
      .doc(derivedWorkspaceId)
      .collection('portal_config')
      .doc('settings');
    const portalClientRef = db
      .collection('workspaces')
      .doc(derivedWorkspaceId)
      .collection('portal_clients')
      .doc(derivedClientId);

    const canonicalMembershipId = computeDeterministicClientMembershipId(
      derivedWorkspaceId,
      derivedClientId,
      caller.uid
    );

    const wsMembershipRef = db
      .collection('workspaces')
      .doc(derivedWorkspaceId)
      .collection('client_memberships')
      .doc(canonicalMembershipId);
    const userMembershipRef = db.collection('user_client_memberships').doc(canonicalMembershipId);

    const [
      portalConfigSnap,
      portalClientSnap,
      wsMembershipSnap,
      userMembershipSnap,
    ] = await Promise.all([
      tx.get(portalConfigRef),
      tx.get(portalClientRef),
      tx.get(wsMembershipRef),
      tx.get(userMembershipRef),
    ]);

    if (portalConfigSnap.exists) {
      const config = portalConfigSnap.data() as WorkspacePortalConfig;
      if (config.portalEnabled === false) {
        throw new InvitationRedemptionError(
          403,
          'WORKSPACE_PORTAL_DISABLED',
          'The Client Portal is currently disabled for this studio.'
        );
      }
    }

    if (portalClientSnap.exists) {
      const clientProfile = portalClientSnap.data() as PortalClientProfile;
      if (clientProfile.portalEnabled === false) {
        throw new InvitationRedemptionError(
          403,
          'CLIENT_PORTAL_DISABLED',
          'Client Portal access is currently disabled for this client organization.'
        );
      }
    }

    const existingCanonical = wsMembershipSnap.exists
      ? (wsMembershipSnap.data() as ClientMembership)
      : null;
    const existingUserCanonical = userMembershipSnap.exists
      ? (userMembershipSnap.data() as ClientMembership)
      : null;

    // Prevent revoked users from restoring access through an old or new invitation
    if (
      existingCanonical?.status === 'revoked' ||
      existingUserCanonical?.status === 'revoked'
    ) {
      throw new InvitationRedemptionError(
        403,
        'MEMBERSHIP_REVOKED',
        'Your client portal access for this organization has been revoked and cannot be restored through an invitation.'
      );
    }

    // Handle idempotent retry vs. replay on an already-accepted invitation
    if (invitation.status === 'accepted') {
      if (
        invitation.acceptedByUid === caller.uid &&
        existingCanonical?.status === 'active'
      ) {
        return { membership: existingCanonical, alreadyAccepted: true };
      }

      throw new InvitationRedemptionError(
        409,
        'INVITATION_ALREADY_USED',
        'This single-use invitation has already been redeemed.'
      );
    }

    if (invitation.status !== 'pending') {
      throw new InvitationRedemptionError(
        410,
        'INVITATION_UNAVAILABLE',
        `This invitation cannot be redeemed (status: ${invitation.status}).`
      );
    }

    // Enforce expiration using authoritative server time
    const expiresAtMs = parseServerTimestampMillis(
      invitation.expiresAtMillis ?? invitation.expiresAt
    );
    if (expiresAtMs === null || expiresAtMs <= serverNowMs) {
      throw new InvitationRedemptionError(
        410,
        'INVITATION_EXPIRED',
        'This invitation has expired. Request a new invitation link from the studio.'
      );
    }

    const displayName = (
      caller.displayName?.trim() ||
      normalizedCallerEmail.split('@')[0] ||
      'Client User'
    )
      .trim()
      .slice(0, 120);

    // Preserve higher privilege if user already has an active client_admin membership for this client
    const effectiveRole: ClientMembership['role'] =
      existingCanonical?.status === 'active' && existingCanonical.role === 'client_admin'
        ? 'client_admin'
        : derivedRole;

    const invitedByUid = (invitation.invitedBy || invitation.invitedByUid || '').slice(0, 128);

    const membership: ClientMembership = {
      id: canonicalMembershipId,
      workspaceId: derivedWorkspaceId,
      workspaceName: invitation.workspaceName.slice(0, 120),
      clientId: derivedClientId,
      clientName: invitation.clientName.slice(0, 160),
      userId: caller.uid,
      email: normalizedCallerEmail,
      displayName,
      role: effectiveRole,
      status: 'active',
      invitationId: invitation.id,
      invitedBy: invitedByUid,
      invitedByUid,
      revokedAt: '',
      revokedBy: '',
      createdAt: existingCanonical?.createdAt || nowISO,
      updatedAt: nowISO,
    };

    const actId = `act_cinv_${invitation.id}_${caller.uid}`
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 120);
    const activityDoc: ActivityEvent = {
      id: actId,
      workspaceId: derivedWorkspaceId,
      clientId: derivedClientId,
      entityType: 'client_membership',
      entityId: canonicalMembershipId,
      eventType: 'client_membership.activated',
      summary: `Client account activated for ${displayName} (${normalizedCallerEmail}) with role ${
        effectiveRole === 'client_admin' ? 'Client Admin' : 'Client Member'
      } on "${invitation.clientName}".`,
      actorUid: caller.uid,
      actorName: displayName,
      isDemo: false,
      createdAt: nowISO,
    };

    const notif = buildPortalNotificationRecord({
      workspaceId: derivedWorkspaceId,
      clientId: derivedClientId,
      dedupeKey: `inv_redeemed_${invitation.id}_${caller.uid}`,
      eventType: 'client_invitation_accepted',
      title: 'Client Portal Activated',
      summary: `${displayName} (${normalizedCallerEmail}) has activated access to "${invitation.clientName}".`,
      recipientScope: 'studio',
      entityType: 'service',
      entityId: canonicalMembershipId,
      actorUid: caller.uid,
      nowISO,
    });

    // 1. Consume the invitation atomically
    tx.update(invRef, {
      status: 'accepted',
      redeemedTokenHash: tokenHash,
      acceptedByUid: caller.uid,
      acceptedAt: nowISO,
      acceptedAtMillis: serverNowMs,
      updatedAt: nowISO,
    });

    // 2. Write consistent workspace and user membership copies
    tx.set(wsMembershipRef, membership);
    tx.set(userMembershipRef, membership);

    // 3. Write activity log and studio notification
    tx.set(
      db.collection('workspaces').doc(derivedWorkspaceId).collection('activities').doc(actId),
      activityDoc
    );
    tx.set(
      db
        .collection('workspaces')
        .doc(derivedWorkspaceId)
        .collection('portal_notifications')
        .doc(notif.id),
      notif
    );

    return { membership, alreadyAccepted: false };
  });
}
