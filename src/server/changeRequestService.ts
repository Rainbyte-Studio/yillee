import type { Firestore } from 'firebase-admin/firestore';
import type {
  ClientMembership,
  ChangeRequestDecisionRecord,
  ChangeRequestDecisionSource,
  PortalClientProfile,
  PortalNotification,
  PortalQuoteProjection,
  Quote,
  SupportRequest,
  WorkspaceMember,
  WorkspacePortalConfig,
} from '../types/domain.ts';
import {
  computeDeterministicClientMembershipId,
  prepareChangeProposalDecision,
} from '../domain/businessLogic.ts';
import {
  InvitationRedemptionError,
  type VerifiedCallerIdentity,
} from './invitationRedemptionService.ts';

function isValidId(val: unknown): val is string {
  return typeof val === 'string' && val.length >= 1 && val.length <= 128 && /^[a-zA-Z0-9_\-]+$/.test(val);
}

/**
 * Atomically validates and records a Change Request proposal decision (Approve or Decline)
 * on the trusted backend using a Firestore transaction.
 *
 * - Verifies caller identity and verified email.
 * - For client portal decisions (`actorType === 'client'`), verifies active `client_admin` membership,
 *   portal enablement, and section access; strictly rejects `client_member` users.
 * - For manual studio decisions (`actorType === 'studio_manual'`), verifies workspace studio membership
 *   and requires an explicit external confirmation source (`manual_email`, `manual_meeting`, etc.)
 *   and reference note — never falsely attributing a manual studio action to a client portal login.
 * - For billable changes (`additional_billable_work`), atomically accepts or declines BOTH the exact
 *   published Change Request proposal revision AND the exact linked Quote revision (`quotes` + `portal_quotes`).
 * - Handles concurrent or repeated requests idempotently.
 */
export async function decideChangeRequestProposalOnServer(params: {
  db: Firestore;
  caller: VerifiedCallerIdentity;
  workspaceId: string;
  requestId: string;
  decision: 'approved' | 'declined';
  expectedProposalRevisionNumber: number;
  expectedQuoteId?: string;
  expectedQuoteRevisionNumber?: number;
  actorType?: 'client' | 'studio_manual';
  decisionSource?: ChangeRequestDecisionSource;
  reasonOrReference?: string;
  now?: Date;
}): Promise<{
  idempotent: boolean;
  request: SupportRequest;
  decisionRecord: ChangeRequestDecisionRecord;
  updatedQuoteStatus?: 'accepted' | 'declined';
}> {
  const {
    db,
    caller,
    workspaceId,
    requestId,
    decision,
    expectedProposalRevisionNumber,
    expectedQuoteId,
    expectedQuoteRevisionNumber,
    actorType = 'client',
    decisionSource,
    reasonOrReference = '',
    now = new Date(),
  } = params;

  if (!caller.uid) {
    throw new InvitationRedemptionError(401, 'UNAUTHENTICATED', 'Authentication is required.');
  }
  if (!caller.emailVerified) {
    throw new InvitationRedemptionError(
      403,
      'EMAIL_NOT_VERIFIED',
      'Your email address must be verified before confirming change proposals.'
    );
  }
  if (!isValidId(workspaceId) || !isValidId(requestId)) {
    throw new InvitationRedemptionError(
      400,
      'INVALID_PARAMETERS',
      'Invalid workspace or change request identifier.'
    );
  }
  if (decision !== 'approved' && decision !== 'declined') {
    throw new InvitationRedemptionError(
      400,
      'INVALID_DECISION',
      'Decision must be either "approved" or "declined".'
    );
  }
  const revNum = Math.trunc(Number(expectedProposalRevisionNumber));
  if (!Number.isFinite(revNum) || revNum < 1) {
    throw new InvitationRedemptionError(
      400,
      'INVALID_REVISION',
      'A valid proposal revision number is required.'
    );
  }

  const nowISO = now.toISOString();
  const referenceDateISO = nowISO.slice(0, 10);

  const requestRef = db.doc(`workspaces/${workspaceId}/support_requests/${requestId}`);
  const portalConfigRef = db.doc(`workspaces/${workspaceId}/portal_config/settings`);

  return db.runTransaction(async (tx) => {
    const requestSnap = await tx.get(requestRef);
    if (!requestSnap.exists) {
      throw new InvitationRedemptionError(
        404,
        'CHANGE_REQUEST_NOT_FOUND',
        'Change request was not found.'
      );
    }

    const request = requestSnap.data() as SupportRequest;
    if (request.workspaceId !== workspaceId) {
      throw new InvitationRedemptionError(
        403,
        'WORKSPACE_MISMATCH',
        'Change request does not belong to the requested workspace.'
      );
    }

    let clientMembership: ClientMembership | null = null;
    let portalConfig: WorkspacePortalConfig | null = null;
    let clientProfile: PortalClientProfile | null = null;
    let resolvedActorName = (caller.displayName || caller.email || '').trim();

    if (actorType === 'client') {
      const membershipId = computeDeterministicClientMembershipId(workspaceId, request.clientId, caller.uid);
      const membershipRef = db.doc(`workspaces/${workspaceId}/client_memberships/${membershipId}`);
      const clientProfileRef = db.doc(`workspaces/${workspaceId}/portal_clients/${request.clientId}`);

      const [membershipSnap, configSnap, profileSnap] = await Promise.all([
        tx.get(membershipRef),
        tx.get(portalConfigRef),
        tx.get(clientProfileRef),
      ]);

      clientMembership = membershipSnap.exists
        ? (membershipSnap.data() as ClientMembership)
        : null;
      portalConfig = configSnap.exists ? (configSnap.data() as WorkspacePortalConfig) : null;
      clientProfile = profileSnap.exists ? (profileSnap.data() as PortalClientProfile) : null;

      if (!clientMembership || clientMembership.status !== 'active') {
        throw new InvitationRedemptionError(
          403,
          'CLIENT_ACCESS_DENIED',
          'You do not have active client portal access for this organization.'
        );
      }
      if (clientMembership.role !== 'client_admin') {
        throw new InvitationRedemptionError(
          403,
          'CLIENT_ADMIN_REQUIRED',
          'Only Client Admins are authorized to approve or decline project change proposals.'
        );
      }
      resolvedActorName =
        resolvedActorName || clientMembership.displayName || clientMembership.email || 'Client Admin';
    } else {
      const studioMemberRef = db.doc(`workspaces/${workspaceId}/members/${caller.uid}`);
      const studioMemberSnap = await tx.get(studioMemberRef);
      if (!studioMemberSnap.exists) {
        throw new InvitationRedemptionError(
          403,
          'STUDIO_MEMBER_REQUIRED',
          'Only authorized studio members can record a manual client decision.'
        );
      }
      const studioMember = studioMemberSnap.data() as WorkspaceMember;
      resolvedActorName =
        resolvedActorName || studioMember.displayName || studioMember.email || 'Studio Member';
    }

    const linkedQuoteId =
      request.currentProposal?.linkedQuoteId || request.linkedQuoteId || '';
    let linkedQuote: Quote | null = null;
    let portalQuote: PortalQuoteProjection | null = null;

    if (linkedQuoteId && isValidId(linkedQuoteId)) {
      const quoteRef = db.doc(`workspaces/${workspaceId}/quotes/${linkedQuoteId}`);
      const portalQuoteRef = db.doc(`workspaces/${workspaceId}/portal_quotes/${linkedQuoteId}`);
      const [quoteSnap, portalQuoteSnap] = await Promise.all([
        tx.get(quoteRef),
        tx.get(portalQuoteRef),
      ]);
      if (quoteSnap.exists) {
        linkedQuote = quoteSnap.data() as Quote;
      }
      if (portalQuoteSnap.exists) {
        portalQuote = portalQuoteSnap.data() as PortalQuoteProjection;
      }
    }

    const decisionResult = prepareChangeProposalDecision({
      request,
      linkedQuote,
      portalQuote,
      decision,
      expectedProposalRevisionNumber: revNum,
      expectedQuoteId,
      expectedQuoteRevisionNumber,
      actorType,
      clientMembership,
      portalConfig,
      clientProfile,
      actorUid: caller.uid,
      actorName: resolvedActorName,
      actorEmail: caller.email,
      decisionSource,
      reasonOrReference,
      referenceDateISO,
      nowISO,
    });

    if (!decisionResult.valid || !decisionResult.updatedRequest || !decisionResult.decisionRecord) {
      const errMsg = decisionResult.error || 'Change proposal decision could not be validated.';
      const isForbidden =
        errMsg.includes('Only Client Admins') ||
        errMsg.includes('permission') ||
        errMsg.includes('organization');
      throw new InvitationRedemptionError(
        isForbidden ? 403 : 409,
        isForbidden ? 'FORBIDDEN_DECISION' : 'PROPOSAL_NOT_ELIGIBLE',
        errMsg
      );
    }

    if (decisionResult.idempotentNoOp) {
      return {
        idempotent: true,
        request: decisionResult.updatedRequest,
        decisionRecord: decisionResult.decisionRecord,
        updatedQuoteStatus:
          decisionResult.updatedRequest.currentProposal?.scopeAssessment ===
          'additional_billable_work'
            ? decision === 'approved'
              ? 'accepted'
              : 'declined'
            : undefined,
      };
    }

    tx.set(requestRef, decisionResult.updatedRequest);

    if (linkedQuoteId && decisionResult.updatedQuoteFields) {
      const quoteRef = db.doc(`workspaces/${workspaceId}/quotes/${linkedQuoteId}`);
      tx.set(quoteRef, decisionResult.updatedQuoteFields, { merge: true });
      if (decisionResult.updatedPortalQuote) {
        const portalQuoteRef = db.doc(`workspaces/${workspaceId}/portal_quotes/${linkedQuoteId}`);
        tx.set(portalQuoteRef, decisionResult.updatedPortalQuote);
      }
    }

    const notifDedupeKey = `cr_decision_${request.id}_rev${revNum}_${decision}`;
    const notifId = `pnotif_${notifDedupeKey}`.replace(/[^a-zA-Z0-9_\-]/g, '-').slice(0, 110);
    const notifRef = db.doc(`workspaces/${workspaceId}/portal_notifications/${notifId}`);
    const notifDoc: PortalNotification = {
      id: notifId,
      workspaceId,
      clientId: request.clientId,
      recipientScope: actorType === 'client' ? 'studio' : 'client',
      ...(actorType === 'client' ? {} : { targetClientRole: 'client_admin' }),
      eventType:
        decision === 'approved'
          ? 'change_request_approved'
          : 'change_request_declined',
      title: `Change Request ${request.requestNumber} ${decision}`,
      message: `${resolvedActorName} ${decision} Change Request ${request.requestNumber} (${request.subject}).`,
      summary: `${resolvedActorName} ${decision} Change Request ${request.requestNumber} (${request.subject}).`,
      entityType: 'support_request',
      entityId: request.id,
      relatedEntityId: request.id,
      dedupeKey: notifDedupeKey,
      readByUids: [caller.uid],
      read: false,
      createdBy: caller.uid,
      createdAt: nowISO,
      updatedAt: nowISO,
    };
    tx.set(notifRef, notifDoc);

    return {
      idempotent: false,
      request: decisionResult.updatedRequest,
      decisionRecord: decisionResult.decisionRecord,
      updatedQuoteStatus: decisionResult.updatedQuoteFields?.status as
        | 'accepted'
        | 'declined'
        | undefined,
    };
  });
}
