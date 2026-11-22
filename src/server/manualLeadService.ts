import crypto from 'node:crypto';
import type { Firestore } from 'firebase-admin/firestore';
import type { ActivityEvent, Lead, ManualLeadCreateInput, WorkspaceMember } from '../types/domain.ts';
import { formatManualLeadChannelLabel, validateManualLeadInput } from '../domain/businessLogic.ts';
import {
  InvitationRedemptionError,
  isValidFirestoreId,
  type VerifiedCallerIdentity,
} from './invitationRedemptionService.ts';

export interface CreateManualLeadOnServerParams {
  db: Firestore;
  caller: VerifiedCallerIdentity | null | undefined;
  workspaceId: string;
  payload: ManualLeadCreateInput | Record<string, unknown> | null | undefined;
  clientRequestId?: string;
  serverNowMs?: number;
}

function computeDeterministicManualLeadId(
  workspaceId: string,
  callerUid: string,
  clientRequestId: string
): string {
  const digest = crypto
    .createHash('sha256')
    .update(`${workspaceId.trim()}:${callerUid.trim()}:${clientRequestId.trim()}`, 'utf8')
    .digest('hex')
    .slice(0, 18);
  return `lead_man_${digest}`;
}

function buildManualInquiryReference(nowDate: Date, suffixSeed: string): string {
  const yyyy = String(nowDate.getUTCFullYear());
  const mm = String(nowDate.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(nowDate.getUTCDate()).padStart(2, '0');
  const code = crypto
    .createHash('sha256')
    .update(suffixSeed, 'utf8')
    .digest('hex')
    .slice(0, 4)
    .toUpperCase();
  return `MAN-${yyyy}${mm}${dd}-${code}`;
}

/**
 * Creates a manual Lead inside `/workspaces/{workspaceId}/leads/{leadId}` on the server:
 * - Enforces authenticated Firebase caller with `emailVerified === true`.
 * - Enforces strict workspace isolation by verifying `/workspaces/{workspaceId}/members/{caller.uid}`
 *   with an active Studio role (`owner` or `member`). Client Portal users and cross-workspace users
 *   are deterministically denied.
 * - Forces `source: 'manual'` and `status: 'new'`, keeping webhook-created leads (`rainbyte_inquiry`)
 *   strictly separated while preserving `allow create: if false` in Firestore Security Rules.
 * - Atomically writes the Lead document and an append-only Workspace `ActivityEvent` audit log.
 */
export async function createManualLeadOnServer(params: CreateManualLeadOnServerParams): Promise<{
  status: 'created' | 'duplicate';
  lead: Lead;
}> {
  const { db, caller, workspaceId, payload, clientRequestId, serverNowMs = Date.now() } = params;

  if (!caller || !isValidFirestoreId(caller.uid) || !caller.email?.trim()) {
    throw new InvitationRedemptionError(
      401,
      'UNAUTHENTICATED',
      'You must sign in to create a lead.'
    );
  }

  if (!caller.emailVerified) {
    throw new InvitationRedemptionError(
      403,
      'EMAIL_NOT_VERIFIED',
      'Your email address must be verified before you can create leads.'
    );
  }

  const cleanWorkspaceId = typeof workspaceId === 'string' ? workspaceId.trim() : '';
  if (!isValidFirestoreId(cleanWorkspaceId)) {
    throw new InvitationRedemptionError(
      400,
      'INVALID_WORKSPACE_ID',
      'A valid workspace ID is required.'
    );
  }

  const validation = validateManualLeadInput(payload);
  if (!validation.valid || !validation.normalized) {
    throw new InvitationRedemptionError(
      400,
      'VALIDATION_ERROR',
      validation.errors.join(' ') || 'Invalid manual lead input.'
    );
  }

  const normalized = validation.normalized;
  const cleanRequestId =
    typeof clientRequestId === 'string' && /^[a-zA-Z0-9_-]{4,80}$/.test(clientRequestId.trim())
      ? clientRequestId.trim()
      : '';

  const leadId = cleanRequestId
    ? computeDeterministicManualLeadId(cleanWorkspaceId, caller.uid, cleanRequestId)
    : `lead_man_${serverNowMs}_${crypto.randomBytes(4).toString('hex')}`;

  const nowDate = new Date(serverNowMs);
  const nowISO = nowDate.toISOString();
  const inquiryId = buildManualInquiryReference(nowDate, leadId);

  const wsRef = db.collection('workspaces').doc(cleanWorkspaceId);
  const memberRef = wsRef.collection('members').doc(caller.uid);
  const leadRef = wsRef.collection('leads').doc(leadId);

  return await db.runTransaction(async (tx) => {
    const [wsSnap, memberSnap, existingLeadSnap] = await Promise.all([
      tx.get(wsRef),
      tx.get(memberRef),
      tx.get(leadRef),
    ]);

    if (!wsSnap.exists) {
      throw new InvitationRedemptionError(
        404,
        'WORKSPACE_NOT_FOUND',
        'Target workspace does not exist.'
      );
    }

    if (!memberSnap.exists) {
      throw new InvitationRedemptionError(
        403,
        'FORBIDDEN_WORKSPACE_ACCESS',
        'Only authorized Studio members of this workspace can create leads.'
      );
    }

    const memberData = memberSnap.data() as Partial<WorkspaceMember> | undefined;
    if (
      !memberData ||
      memberData.workspaceId !== cleanWorkspaceId ||
      (memberData.role !== 'owner' && memberData.role !== 'member')
    ) {
      throw new InvitationRedemptionError(
        403,
        'FORBIDDEN_WORKSPACE_ROLE',
        'Only authorized Studio workspace owners or members can create leads.'
      );
    }

    if (existingLeadSnap.exists) {
      return {
        status: 'duplicate' as const,
        lead: existingLeadSnap.data() as Lead,
      };
    }

    const actorDisplayName = (
      memberData.displayName ||
      caller.displayName ||
      caller.email ||
      'Studio Member'
    )
      .trim()
      .slice(0, 120);

    const leadDoc: Lead = {
      id: leadId,
      workspaceId: cleanWorkspaceId,
      inquiryId,
      status: 'new',
      source: 'manual',
      ...(normalized.leadChannel ? { leadChannel: normalized.leadChannel } : {}),
      contactName: normalized.contactName,
      contactEmail: normalized.contactEmail,
      ...(normalized.contactPhone ? { contactPhone: normalized.contactPhone } : {}),
      ...(normalized.companyName ? { companyName: normalized.companyName } : {}),
      ...(normalized.projectTitle ? { projectTitle: normalized.projectTitle } : {}),
      projectBrief: normalized.projectBrief,
      selectedServices: normalized.selectedServices,
      ...(normalized.budgetRange ? { budgetRange: normalized.budgetRange } : {}),
      ...(normalized.targetTimeline ? { targetTimeline: normalized.targetTimeline } : {}),
      ...(normalized.portfolioReference
        ? { portfolioReference: normalized.portfolioReference }
        : {}),
      ...(normalized.internalNotes ? { internalNotes: normalized.internalNotes } : {}),
      createdByUid: caller.uid,
      createdByName: actorDisplayName,
      updatedByUid: caller.uid,
      updatedByName: actorDisplayName,
      isDemo: false,
      createdAt: nowISO,
      updatedAt: nowISO,
    };

    const channelSuffix = normalized.leadChannel
      ? ` via ${formatManualLeadChannelLabel(normalized.leadChannel)}`
      : '';
    const actId = `act_${serverNowMs}_${crypto.randomBytes(3).toString('hex')}`;
    const activityDoc: ActivityEvent = {
      id: actId,
      workspaceId: cleanWorkspaceId,
      actorUid: caller.uid,
      actorName: actorDisplayName,
      eventType: 'lead.created',
      entityType: 'workspace',
      entityId: leadId,
      clientId: '',
      summary: `Created manual lead for "${normalized.contactName}"${
        normalized.companyName ? ` (${normalized.companyName})` : ''
      }${channelSuffix}.`.slice(0, 400),
      isDemo: false,
      createdAt: nowISO,
    };

    tx.set(leadRef, leadDoc);
    tx.set(wsRef.collection('activities').doc(actId), activityDoc);

    return {
      status: 'created' as const,
      lead: leadDoc,
    };
  });
}
