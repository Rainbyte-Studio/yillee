import crypto from 'crypto';
import type { Firestore } from 'firebase-admin/firestore';
import type {
  ActivityEvent,
  PortalNotification,
  Workspace,
  WorkspaceMember,
  WorkspaceMemberInvitation,
  WorkspaceRole,
} from '../types/domain.ts';
import { resolveServerCanonicalAppOrigin } from './studioInvitationService.ts';
import {
  buildWorkspaceMemberInvitationUrl,
  isValidEmail,
  sanitizeSharedApplicationOrigin,
  validateWorkspaceMemberInvitationInput,
} from '../domain/businessLogic.ts';
import {
  InvitationRedemptionError,
  type VerifiedCallerIdentity,
  computeServerTokenSha256Hex,
  parseServerTimestampMillis,
  verifyTokenAgainstHashTimingSafe,
} from './invitationRedemptionService.ts';

function sanitizeMemberInvitationResponse(
  inv: WorkspaceMemberInvitation
): Omit<WorkspaceMemberInvitation, 'tokenHash' | 'redeemedTokenHash'> {
  const { tokenHash: _th, redeemedTokenHash: _rth, ...safe } = inv;
  return safe;
}

async function assertCallerIsWorkspaceOwner(
  db: Firestore,
  workspaceId: string,
  caller: VerifiedCallerIdentity
): Promise<{ workspace: Workspace; callerMember: WorkspaceMember | null }> {
  const cleanWorkspaceId = (workspaceId || '').trim();
  if (!cleanWorkspaceId) {
    throw new InvitationRedemptionError(
      400,
      'INVALID_ARGUMENT',
      'Workspace ID is required.'
    );
  }

  const wsRef = db.doc(`workspaces/${cleanWorkspaceId}`);
  const memberRef = db.doc(`workspaces/${cleanWorkspaceId}/members/${caller.uid}`);
  const [wsSnap, memberSnap] = await Promise.all([wsRef.get(), memberRef.get()]);

  if (!wsSnap.exists) {
    throw new InvitationRedemptionError(
      404,
      'WORKSPACE_NOT_FOUND',
      'Target studio workspace does not exist.'
    );
  }

  const workspace = wsSnap.data() as Workspace;
  const callerMember = memberSnap.exists ? (memberSnap.data() as WorkspaceMember) : null;

  const isOwner =
    (callerMember && callerMember.role === 'owner') || workspace.ownerId === caller.uid;

  if (!isOwner) {
    throw new InvitationRedemptionError(
      403,
      'FORBIDDEN',
      'Only studio workspace owners can create, reissue, or revoke team member invitations.'
    );
  }

  return { workspace, callerMember };
}

/**
 * Trusted server-side creation of a Studio Team Member Invitation by email.
 * Generates a cryptographically random 32-byte raw token, stores ONLY its SHA-256 hash
 * in `workspaces/{workspaceId}/member_invitations/{invitationId}`, and returns the
 * single-use manual share link. Never sends automated emails.
 */
export async function createWorkspaceMemberInvitationOnServer(params: {
  db: Firestore;
  caller: VerifiedCallerIdentity | null;
  workspaceId: string;
  email: string;
  fullName?: string;
  role: WorkspaceRole;
  expiresInDays?: number;
  reissue?: boolean;
  appOrigin?: string;
  serverNow?: Date;
}): Promise<{
  invitation: Omit<WorkspaceMemberInvitation, 'tokenHash' | 'redeemedTokenHash'>;
  invitationUrl: string;
  rawToken: string;
}> {
  const {
    db,
    caller,
    workspaceId,
    email,
    fullName = '',
    role,
    expiresInDays = 7,
    reissue = false,
    appOrigin = '',
    serverNow = new Date(),
  } = params;

  if (!caller || !caller.uid || !caller.email.trim()) {
    throw new InvitationRedemptionError(
      401,
      'UNAUTHENTICATED',
      'Sign in to your Yillee account before managing workspace team invitations.'
    );
  }
  if (!caller.emailVerified) {
    throw new InvitationRedemptionError(
      403,
      'EMAIL_NOT_VERIFIED',
      'Verify your email address before issuing workspace team invitations.'
    );
  }

  const cleanWorkspaceId = (workspaceId || '').trim();
  const { workspace, callerMember } = await assertCallerIsWorkspaceOwner(
    db,
    cleanWorkspaceId,
    caller
  );

  const validation = validateWorkspaceMemberInvitationInput({
    email,
    fullName,
    role,
  });
  if (!validation.valid) {
    throw new InvitationRedemptionError(
      400,
      'INVALID_ARGUMENT',
      validation.error || 'Invalid team member invitation parameters.'
    );
  }

  const normalizedEmail = validation.normalizedEmail;
  const normalizedFullName = validation.normalizedFullName;
  const targetRole = validation.role;

  const days = Number(expiresInDays);
  if (!Number.isFinite(days) || days < 1 || days > 30) {
    throw new InvitationRedemptionError(
      400,
      'INVALID_EXPIRATION',
      'Invitation expiration must be between 1 and 30 days.'
    );
  }

  const serverNowMs = serverNow.getTime();
  const nowISO = serverNow.toISOString();
  const expiresAtISO = new Date(
    serverNowMs + Math.round(days) * 24 * 60 * 60 * 1000
  ).toISOString();

  // Check if user is already an active member of this workspace
  const existingMembersSnap = await db
    .collection(`workspaces/${cleanWorkspaceId}/members`)
    .get();
  const alreadyMember = existingMembersSnap.docs.some((docSnap) => {
    const member = docSnap.data() as WorkspaceMember;
    return (member.email || '').trim().toLowerCase() === normalizedEmail;
  });

  if (alreadyMember) {
    throw new InvitationRedemptionError(
      409,
      'ALREADY_WORKSPACE_MEMBER',
      `${normalizedEmail} is already a member of ${workspace.name}.`
    );
  }

  // Check for existing pending non-expired invitations for the same email in this workspace
  const existingInvitesSnap = await db
    .collection(`workspaces/${cleanWorkspaceId}/member_invitations`)
    .where('email', '==', normalizedEmail)
    .get();

  const activePendingDoc = existingInvitesSnap.docs.find((docSnap) => {
    const inv = docSnap.data() as WorkspaceMemberInvitation;
    if (inv.status !== 'pending') return false;
    const expMs = parseServerTimestampMillis(inv.expiresAt);
    return expMs === null || expMs > serverNowMs;
  });

  if (activePendingDoc && !reissue) {
    throw new InvitationRedemptionError(
      409,
      'DUPLICATE_PENDING_INVITATION',
      `An active pending invitation already exists for ${normalizedEmail}. Use "Reissue & Copy Link" to rotate its token.`
    );
  }

  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = computeServerTokenSha256Hex(rawToken);
  const invitedByName = (
    callerMember?.displayName ||
    caller.displayName ||
    caller.email.split('@')[0] ||
    'Workspace Owner'
  )
    .trim()
    .slice(0, 120);

  let savedInvitation: WorkspaceMemberInvitation;

  if (activePendingDoc && reissue) {
    const existingData = activePendingDoc.data() as WorkspaceMemberInvitation;
    savedInvitation = {
      ...existingData,
      fullName: normalizedFullName || existingData.fullName || '',
      role: targetRole,
      tokenHash,
      status: 'pending',
      expiresAt: expiresAtISO,
      invitedByUid: caller.uid,
      invitedByName,
      updatedAt: nowISO,
    };
    delete savedInvitation.redeemedTokenHash;
    delete savedInvitation.acceptedByUid;
    delete savedInvitation.acceptedAt;
    delete savedInvitation.revokedAt;
    delete savedInvitation.revokedByUid;

    const activityId = `act_${serverNowMs}_${crypto.randomBytes(3).toString('hex')}`;
    const activityRecord: ActivityEvent = {
      id: activityId,
      workspaceId: cleanWorkspaceId,
      actorUid: caller.uid,
      actorName: invitedByName,
      eventType: 'member_invitation_reissued',
      entityType: 'member_invitation',
      entityId: savedInvitation.id,
      clientId: '',
      summary: `Reissued studio ${targetRole} invitation link for ${normalizedEmail}`,
      isDemo: false,
      createdAt: nowISO,
    };

    const batch = db.batch();
    batch.set(activePendingDoc.ref, savedInvitation);
    batch.set(db.doc(`workspaces/${cleanWorkspaceId}/activities/${activityId}`), activityRecord);
    await batch.commit();
  } else {
    const invitationId = `minv_${serverNowMs}_${crypto.randomBytes(4).toString('hex')}`;
    savedInvitation = {
      id: invitationId,
      workspaceId: cleanWorkspaceId,
      workspaceName: workspace.name,
      email: normalizedEmail,
      ...(normalizedFullName ? { fullName: normalizedFullName } : {}),
      role: targetRole,
      tokenHash,
      status: 'pending',
      expiresAt: expiresAtISO,
      invitedByUid: caller.uid,
      invitedByName,
      createdAt: nowISO,
      updatedAt: nowISO,
    };

    const activityId = `act_${serverNowMs}_${crypto.randomBytes(3).toString('hex')}`;
    const activityRecord: ActivityEvent = {
      id: activityId,
      workspaceId: cleanWorkspaceId,
      actorUid: caller.uid,
      actorName: invitedByName,
      eventType: 'member_invitation_created',
      entityType: 'member_invitation',
      entityId: invitationId,
      clientId: '',
      summary: `Generated studio ${targetRole} invitation link for ${normalizedEmail}`,
      isDemo: false,
      createdAt: nowISO,
    };

    const batch = db.batch();
    batch.set(
      db.doc(`workspaces/${cleanWorkspaceId}/member_invitations/${invitationId}`),
      savedInvitation
    );
    batch.set(db.doc(`workspaces/${cleanWorkspaceId}/activities/${activityId}`), activityRecord);
    await batch.commit();
  }

  const resolvedOrigin =
    sanitizeSharedApplicationOrigin(appOrigin || '') || resolveServerCanonicalAppOrigin(process.env);
  const invitationUrl = buildWorkspaceMemberInvitationUrl(
    resolvedOrigin,
    cleanWorkspaceId,
    savedInvitation.id,
    rawToken
  );

  return {
    invitation: sanitizeMemberInvitationResponse(savedInvitation),
    invitationUrl,
    rawToken,
  };
}

/**
 * Rotates (reissues) an existing non-accepted Studio Team Member invitation,
 * invalidating any prior raw token and extending the expiration window.
 */
export async function rotateWorkspaceMemberInvitationOnServer(params: {
  db: Firestore;
  caller: VerifiedCallerIdentity | null;
  workspaceId: string;
  invitationId: string;
  expiresInDays?: number;
  appOrigin?: string;
  serverNow?: Date;
}): Promise<{
  invitation: Omit<WorkspaceMemberInvitation, 'tokenHash' | 'redeemedTokenHash'>;
  invitationUrl: string;
  rawToken: string;
}> {
  const {
    db,
    caller,
    workspaceId,
    invitationId,
    expiresInDays = 7,
    appOrigin = '',
    serverNow = new Date(),
  } = params;

  if (!caller || !caller.uid || !caller.email.trim()) {
    throw new InvitationRedemptionError(
      401,
      'UNAUTHENTICATED',
      'Sign in to your Yillee account before reissuing a team invitation.'
    );
  }
  if (!caller.emailVerified) {
    throw new InvitationRedemptionError(
      403,
      'EMAIL_NOT_VERIFIED',
      'Verify your email address before reissuing a team invitation.'
    );
  }

  const cleanWorkspaceId = (workspaceId || '').trim();
  const cleanInviteId = (invitationId || '').trim();
  if (!cleanWorkspaceId || !cleanInviteId) {
    throw new InvitationRedemptionError(
      400,
      'INVALID_ARGUMENT',
      'Workspace ID and invitation ID are required.'
    );
  }

  const { callerMember } = await assertCallerIsWorkspaceOwner(
    db,
    cleanWorkspaceId,
    caller
  );

  const days = Number(expiresInDays);
  if (!Number.isFinite(days) || days < 1 || days > 30) {
    throw new InvitationRedemptionError(
      400,
      'INVALID_EXPIRATION',
      'Invitation expiration must be between 1 and 30 days.'
    );
  }

  const invRef = db.doc(
    `workspaces/${cleanWorkspaceId}/member_invitations/${cleanInviteId}`
  );
  const invSnap = await invRef.get();
  if (!invSnap.exists) {
    throw new InvitationRedemptionError(
      404,
      'INVITATION_NOT_FOUND',
      'Team member invitation does not exist.'
    );
  }

  const existing = invSnap.data() as WorkspaceMemberInvitation;
  if (existing.status === 'accepted') {
    throw new InvitationRedemptionError(
      409,
      'INVITATION_ALREADY_USED',
      'Cannot rotate an invitation that has already been accepted.'
    );
  }

  const serverNowMs = serverNow.getTime();
  const nowISO = serverNow.toISOString();
  const expiresAtISO = new Date(
    serverNowMs + Math.round(days) * 24 * 60 * 60 * 1000
  ).toISOString();

  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = computeServerTokenSha256Hex(rawToken);
  const invitedByName = (
    callerMember?.displayName ||
    caller.displayName ||
    caller.email.split('@')[0] ||
    'Workspace Owner'
  )
    .trim()
    .slice(0, 120);

  const updated: WorkspaceMemberInvitation = {
    ...existing,
    tokenHash,
    status: 'pending',
    expiresAt: expiresAtISO,
    invitedByUid: caller.uid,
    invitedByName,
    updatedAt: nowISO,
  };
  delete updated.redeemedTokenHash;
  delete updated.acceptedByUid;
  delete updated.acceptedAt;
  delete updated.revokedAt;
  delete updated.revokedByUid;

  const activityId = `act_${serverNowMs}_${crypto.randomBytes(3).toString('hex')}`;
  const activityRecord: ActivityEvent = {
    id: activityId,
    workspaceId: cleanWorkspaceId,
    actorUid: caller.uid,
    actorName: invitedByName,
    eventType: 'member_invitation_reissued',
    entityType: 'member_invitation',
    entityId: cleanInviteId,
    clientId: '',
    summary: `Rotated studio ${existing.role} invitation link for ${existing.email}`,
    isDemo: false,
    createdAt: nowISO,
  };

  const batch = db.batch();
  batch.set(invRef, updated);
  batch.set(db.doc(`workspaces/${cleanWorkspaceId}/activities/${activityId}`), activityRecord);
  await batch.commit();

  const resolvedOrigin =
    sanitizeSharedApplicationOrigin(appOrigin || '') || resolveServerCanonicalAppOrigin(process.env);
  const invitationUrl = buildWorkspaceMemberInvitationUrl(
    resolvedOrigin,
    cleanWorkspaceId,
    cleanInviteId,
    rawToken
  );

  return {
    invitation: sanitizeMemberInvitationResponse(updated),
    invitationUrl,
    rawToken,
  };
}

/**
 * Revokes a pending Studio Team Member invitation so its link can no longer be redeemed.
 */
export async function revokeWorkspaceMemberInvitationOnServer(params: {
  db: Firestore;
  caller: VerifiedCallerIdentity | null;
  workspaceId: string;
  invitationId: string;
  serverNow?: Date;
}): Promise<{
  invitation: Omit<WorkspaceMemberInvitation, 'tokenHash' | 'redeemedTokenHash'>;
}> {
  const { db, caller, workspaceId, invitationId, serverNow = new Date() } = params;

  if (!caller || !caller.uid || !caller.email.trim()) {
    throw new InvitationRedemptionError(
      401,
      'UNAUTHENTICATED',
      'Sign in to your Yillee account before revoking a team invitation.'
    );
  }
  if (!caller.emailVerified) {
    throw new InvitationRedemptionError(
      403,
      'EMAIL_NOT_VERIFIED',
      'Verify your email address before revoking a team invitation.'
    );
  }

  const cleanWorkspaceId = (workspaceId || '').trim();
  const cleanInviteId = (invitationId || '').trim();
  if (!cleanWorkspaceId || !cleanInviteId) {
    throw new InvitationRedemptionError(
      400,
      'INVALID_ARGUMENT',
      'Workspace ID and invitation ID are required.'
    );
  }

  const { callerMember } = await assertCallerIsWorkspaceOwner(
    db,
    cleanWorkspaceId,
    caller
  );

  const invRef = db.doc(
    `workspaces/${cleanWorkspaceId}/member_invitations/${cleanInviteId}`
  );
  const invSnap = await invRef.get();
  if (!invSnap.exists) {
    throw new InvitationRedemptionError(
      404,
      'INVITATION_NOT_FOUND',
      'Team member invitation does not exist.'
    );
  }

  const existing = invSnap.data() as WorkspaceMemberInvitation;
  if (existing.status === 'accepted') {
    throw new InvitationRedemptionError(
      409,
      'INVITATION_ALREADY_USED',
      'Cannot revoke an invitation that has already been accepted.'
    );
  }

  const serverNowMs = serverNow.getTime();
  const nowISO = serverNow.toISOString();
  const actorName = (
    callerMember?.displayName ||
    caller.displayName ||
    caller.email.split('@')[0] ||
    'Workspace Owner'
  )
    .trim()
    .slice(0, 120);

  const updated: WorkspaceMemberInvitation = {
    ...existing,
    status: 'revoked',
    revokedAt: nowISO,
    revokedByUid: caller.uid,
    updatedAt: nowISO,
  };

  const activityId = `act_${serverNowMs}_${crypto.randomBytes(3).toString('hex')}`;
  const activityRecord: ActivityEvent = {
    id: activityId,
    workspaceId: cleanWorkspaceId,
    actorUid: caller.uid,
    actorName,
    eventType: 'member_invitation_revoked',
    entityType: 'member_invitation',
    entityId: cleanInviteId,
    clientId: '',
    summary: `Revoked studio ${existing.role} invitation for ${existing.email}`,
    isDemo: false,
    createdAt: nowISO,
  };

  const batch = db.batch();
  batch.set(invRef, updated);
  batch.set(db.doc(`workspaces/${cleanWorkspaceId}/activities/${activityId}`), activityRecord);
  await batch.commit();

  return {
    invitation: sanitizeMemberInvitationResponse(updated),
  };
}

/**
 * Previews a Studio Team Member invitation by verifying `workspaceId`, `invitationId`,
 * and `rawToken` against the stored SHA-256 `tokenHash`.
 * Never exposes `tokenHash` or `redeemedTokenHash`.
 */
export async function previewWorkspaceMemberInvitationOnServer(params: {
  db: Firestore;
  workspaceId: string;
  invitationId: string;
  rawToken: string;
  serverNow?: Date;
}): Promise<{
  id: string;
  workspaceId: string;
  workspaceName: string;
  email: string;
  fullName?: string;
  role: WorkspaceRole;
  invitedByName: string;
  status: string;
  expiresAt: string;
}> {
  const {
    db,
    workspaceId,
    invitationId,
    rawToken,
    serverNow = new Date(),
  } = params;

  const cleanWorkspaceId = (workspaceId || '').trim();
  const cleanInviteId = (invitationId || '').trim();
  const cleanToken = (rawToken || '').trim();

  if (!cleanWorkspaceId || !cleanInviteId || !cleanToken || cleanToken.length < 32) {
    throw new InvitationRedemptionError(
      400,
      'INVALID_ARGUMENT',
      'Workspace ID, invitation ID, and a valid invitation token are required.'
    );
  }

  const invSnap = await db
    .doc(`workspaces/${cleanWorkspaceId}/member_invitations/${cleanInviteId}`)
    .get();
  if (!invSnap.exists) {
    throw new InvitationRedemptionError(
      404,
      'INVITATION_NOT_FOUND',
      'Studio team invitation was not found.'
    );
  }

  const invitation = invSnap.data() as WorkspaceMemberInvitation;
  const matchesCurrent = verifyTokenAgainstHashTimingSafe(cleanToken, invitation.tokenHash);
  const matchesRedeemed = invitation.redeemedTokenHash
    ? verifyTokenAgainstHashTimingSafe(cleanToken, invitation.redeemedTokenHash)
    : false;

  if (!matchesCurrent && !matchesRedeemed) {
    throw new InvitationRedemptionError(
      403,
      'INVALID_TOKEN',
      'Invalid or unrecognized studio team invitation token.'
    );
  }

  const serverNowMs = serverNow.getTime();
  const expiresAtMs = parseServerTimestampMillis(invitation.expiresAt);
  const isExpired =
    invitation.status === 'expired' ||
    (invitation.status === 'pending' &&
      (expiresAtMs === null || expiresAtMs <= serverNowMs));

  return {
    id: invitation.id,
    workspaceId: invitation.workspaceId,
    workspaceName: invitation.workspaceName,
    email: invitation.email,
    ...(invitation.fullName ? { fullName: invitation.fullName } : {}),
    role: invitation.role,
    invitedByName: invitation.invitedByName,
    status: isExpired && invitation.status === 'pending' ? 'expired' : invitation.status,
    expiresAt: invitation.expiresAt,
  };
}

/**
 * Trusted server-side redemption of a Studio Team Member invitation.
 * Executes inside an atomic Firestore transaction (`db.runTransaction`):
 * - Verifies caller authentication and `emailVerified === true`
 * - Enforces exact case-insensitive email match between caller and `invitation.email`
 * - Verifies `rawToken` against `invitation.tokenHash` in constant time
 * - Enforces single-use status, revocation check, and server-clock expiration
 * - Prevents role escalation or cross-workspace membership injection
 * - Atomically writes `workspaces/{workspaceId}/members/{caller.uid}` and `user_memberships/${caller.uid}_${workspaceId}`
 */
export async function redeemWorkspaceMemberInvitationOnServer(params: {
  db: Firestore;
  caller: VerifiedCallerIdentity | null;
  workspaceId: string;
  invitationId: string;
  rawToken: string;
  serverNow?: Date;
}): Promise<{
  alreadyAccepted: boolean;
  workspace: Workspace;
  member: WorkspaceMember;
}> {
  const {
    db,
    caller,
    workspaceId,
    invitationId,
    rawToken,
    serverNow = new Date(),
  } = params;

  if (!caller || !caller.uid || !caller.email.trim()) {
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

  const cleanWorkspaceId = (workspaceId || '').trim();
  const cleanInviteId = (invitationId || '').trim();
  const cleanToken = (rawToken || '').trim();

  if (!cleanWorkspaceId || !cleanInviteId || !cleanToken || cleanToken.length < 32) {
    throw new InvitationRedemptionError(
      400,
      'INVALID_ARGUMENT',
      'Missing or malformed workspace ID, invitation ID, or token.'
    );
  }

  const serverNowMs = serverNow.getTime();
  const nowISO = serverNow.toISOString();
  const callerEmailNormalized = caller.email.trim().toLowerCase();

  const wsRef = db.doc(`workspaces/${cleanWorkspaceId}`);
  const invRef = db.doc(
    `workspaces/${cleanWorkspaceId}/member_invitations/${cleanInviteId}`
  );
  const memberRef = db.doc(
    `workspaces/${cleanWorkspaceId}/members/${caller.uid}`
  );
  const userMembershipRef = db.doc(
    `user_memberships/${caller.uid}_${cleanWorkspaceId}`
  );

  return db.runTransaction(async (tx) => {
    const [wsSnap, invSnap, existingMemberSnap] = await Promise.all([
      tx.get(wsRef),
      tx.get(invRef),
      tx.get(memberRef),
    ]);

    if (!wsSnap.exists) {
      throw new InvitationRedemptionError(
        404,
        'WORKSPACE_NOT_FOUND',
        'The studio workspace for this invitation no longer exists.'
      );
    }
    if (!invSnap.exists) {
      throw new InvitationRedemptionError(
        404,
        'INVITATION_NOT_FOUND',
        'This studio team invitation does not exist.'
      );
    }

    const workspace = wsSnap.data() as Workspace;
    const invitation = invSnap.data() as WorkspaceMemberInvitation;

    if (invitation.workspaceId !== cleanWorkspaceId) {
      throw new InvitationRedemptionError(
        403,
        'WORKSPACE_MISMATCH',
        'Invitation does not belong to the requested studio workspace.'
      );
    }

    if (!invitation.email || !isValidEmail(invitation.email)) {
      throw new InvitationRedemptionError(
        400,
        'INVALID_INVITATION_STATE',
        'Invitation record has an invalid email configuration.'
      );
    }

    if (invitation.role !== 'member' && invitation.role !== 'owner') {
      throw new InvitationRedemptionError(
        400,
        'INVALID_INVITATION_STATE',
        'Invitation record has an invalid studio role.'
      );
    }

    const matchesCurrent = verifyTokenAgainstHashTimingSafe(
      cleanToken,
      invitation.tokenHash || ''
    );
    const matchesRedeemed = invitation.redeemedTokenHash
      ? verifyTokenAgainstHashTimingSafe(cleanToken, invitation.redeemedTokenHash)
      : false;

    if (!matchesCurrent && !matchesRedeemed) {
      throw new InvitationRedemptionError(
        403,
        'INVALID_TOKEN',
        'Invalid or unrecognized studio team invitation token.'
      );
    }

    if (callerEmailNormalized !== invitation.email.trim().toLowerCase()) {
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
        'This studio team invitation has been revoked by a workspace owner.'
      );
    }

    // Idempotent retry by the exact same user
    if (invitation.status === 'accepted') {
      if (invitation.acceptedByUid === caller.uid && existingMemberSnap.exists) {
        return {
          alreadyAccepted: true,
          workspace,
          member: existingMemberSnap.data() as WorkspaceMember,
        };
      }
      throw new InvitationRedemptionError(
        409,
        'INVITATION_ALREADY_USED',
        'This single-use studio team invitation has already been redeemed.'
      );
    }

    const expiresAtMs = parseServerTimestampMillis(invitation.expiresAt);
    if (
      invitation.status === 'expired' ||
      expiresAtMs === null ||
      expiresAtMs <= serverNowMs
    ) {
      throw new InvitationRedemptionError(
        410,
        'INVITATION_EXPIRED',
        `This studio team invitation expired on ${invitation.expiresAt || 'an earlier date'}. Request a new invitation link from ${workspace.name}.`
      );
    }

    const existingMember = existingMemberSnap.exists
      ? (existingMemberSnap.data() as WorkspaceMember)
      : null;

    // Never downgrade an existing owner, and never escalate beyond invitation.role
    const resolvedRole: WorkspaceRole =
      existingMember?.role === 'owner' || workspace.ownerId === caller.uid
        ? 'owner'
        : invitation.role;

    const resolvedDisplayName = (
      caller.displayName ||
      existingMember?.displayName ||
      invitation.fullName ||
      callerEmailNormalized.split('@')[0] ||
      'Team Member'
    )
      .trim()
      .slice(0, 120);

    const memberRecord: WorkspaceMember = {
      userId: caller.uid,
      workspaceId: cleanWorkspaceId,
      workspaceName: workspace.name,
      email: callerEmailNormalized.slice(0, 254),
      displayName: resolvedDisplayName,
      role: resolvedRole,
      addedBy: invitation.invitedByUid || caller.uid,
      createdAt: existingMember?.createdAt || nowISO,
      updatedAt: nowISO,
    };

    const tokenHash = computeServerTokenSha256Hex(cleanToken);
    const activityId = `act_${serverNowMs}_${crypto.randomBytes(3).toString('hex')}`;
    const activityRecord: ActivityEvent = {
      id: activityId,
      workspaceId: cleanWorkspaceId,
      actorUid: caller.uid,
      actorName: resolvedDisplayName,
      eventType: 'member_invitation_accepted',
      entityType: 'member',
      entityId: caller.uid,
      clientId: '',
      summary: `${resolvedDisplayName} (${callerEmailNormalized}) joined ${workspace.name} as ${resolvedRole}`,
      isDemo: false,
      createdAt: nowISO,
    };

    const notifId = `notif_member_join_${cleanInviteId}_${caller.uid}`
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 120);
    const studioNotification: PortalNotification = {
      id: notifId,
      workspaceId: cleanWorkspaceId,
      recipientScope: 'studio',
      clientId: '',
      category: 'workspace',
      dedupeKey: `member_invitation_accepted:${cleanInviteId}:${caller.uid}`,
      sourceEventId: cleanInviteId,
      eventType: 'workspace.member_added',
      title: `Team member joined · ${resolvedDisplayName}`,
      summary: `${resolvedDisplayName} (${callerEmailNormalized}) accepted their invitation and joined ${workspace.name} as ${resolvedRole === 'owner' ? 'Owner' : 'Member'}.`,
      message: `${resolvedDisplayName} (${callerEmailNormalized}) accepted their invitation and joined ${workspace.name} as ${resolvedRole === 'owner' ? 'Owner' : 'Member'}.`,
      read: false,
      entityType: 'member',
      entityId: caller.uid,
      actionUrl: '#settings',
      actorUid: caller.uid,
      actorName: resolvedDisplayName,
      readByUids: [caller.uid],
      createdBy: caller.uid,
      createdAt: nowISO,
      updatedAt: nowISO,
    };

    tx.set(memberRef, memberRecord);
    tx.set(userMembershipRef, memberRecord);
    tx.update(invRef, {
      status: 'accepted',
      redeemedTokenHash: tokenHash,
      acceptedByUid: caller.uid,
      acceptedAt: nowISO,
      updatedAt: nowISO,
    });
    tx.set(
      db.doc(`workspaces/${cleanWorkspaceId}/activities/${activityId}`),
      activityRecord
    );
    tx.set(
      db.doc(`workspaces/${cleanWorkspaceId}/portal_notifications/${notifId}`),
      studioNotification
    );

    return {
      alreadyAccepted: false,
      workspace,
      member: memberRecord,
    };
  });
}
