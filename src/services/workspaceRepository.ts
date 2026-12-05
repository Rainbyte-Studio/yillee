import { User } from 'firebase/auth';
import {
  arrayUnion,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { isValidWorkspaceLogoImage } from '../lib/workspaceAvatar';
import {
  addCalendarDays,
  addCalendarInterval,
  buildPortalAssetProjection,
  buildPortalChargeProjection,
  buildPortalClientProfile,
  buildPortalNotificationRecord,
  buildPortalPaymentProjection,
  buildPortalQuoteProjection,
  buildPortalServicePricingProjection,
  buildPortalServiceProjection,
  buildPortalInvitationUrl,
  canDeleteSupplier,
  computeDeterministicClientMembershipId,
  computeDeterministicNotificationId,
  computeExpenseSchedulePeriodKey,
  computeQuoteTotals,
  createDefaultDeliveryChecklist,
  createDefaultWorkspacePortalConfig,
  createQuoteRevisionDraft,
  createSentQuoteSnapshot,
  formatMoneyMinor,
  generateNextQuoteNumber,
  generateNextSupportRequestNumber,
  generateSecureInvitationToken,
  getWorkspaceTodayISO,
  hashInvitationTokenSync,
  normalizeQuoteLineItem,
  prepareOneTimeServiceCharge,
  prepareQuoteConversionPlan,
  PrepareQuoteConversionParams,
  prepareRecurringExpenseOccurrence,
  prepareRecurringServicePeriodCharge,
  prepareServiceRenewalExecution,
  recordQuoteDecisionState,
  resolveServiceBillingType,
  validateClientInvitationRedemption,
  validateClientPortalQuoteDecision,
  validateExpensePaymentAllocation,
  validatePaymentAllocation,
  resolveRequestType,
  resolveChangeWorkflowState,
  mapChangeWorkflowToSupportStatus,
  formatChangeWorkflowLabel,
  validateChangeRequestProjectLink,
  prepareReclassifySupportRequestAsChangeRequest,
  prepareChangeProposalPublication,
  prepareChangeProposalDecision,
  prepareChangeRequestExecutionPlan,
  prepareChangeRequestCharge,
  type ChangeRequestTaskExecutionInput,
  type ChangeRequestServiceExecutionInput,
  formatDurationMinutes,
  validateAndPrepareTimeEntry,
  prepareTimeEntryUpdate,
  prepareStartWorkspaceTimer,
  prepareStopWorkspaceTimer,
  resolveTaskTimeBreakdown,
  resolveSupportRequestTimeBreakdown,
  prepareProjectEffortBudgetUpdate,
  prepareApplyChangeRequestHoursToProjectBudget,
  prepareServiceAllowanceUpdate,
  validateAndPrepareMemberCostRate,
  buildTimeEntryCostSnapshot,
  prepareQuoteFollowUpUpdate,
  prepareQuoteCommunicationLog,
  prepareQuoteFollowUpTaskPlan,
  buildQuoteFollowUpReminderNotification,
  findObsoleteQuoteFollowUpNotificationIds,
  formatQuoteDeclineReasonLabel,
  formatQuoteContactChannelLabel,
  prepareLeadClientConversion,
  validateManualLeadInput,
} from '../domain/businessLogic';
import { db, getCanonicalPortalOrigin, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  ActivityEntityType,
  ActivityEvent,
  BillingInterval,
  Charge,
  Client,
  ClientInvitation,
  ClientInvitationStatus,
  ClientMembership,
  ClientMembershipStatus,
  ClientPortalRole,
  CurrencyCode,
  DateFormatPreference,
  Expense,
  ExpensePayment,
  ExpenseStatus,
  Lead,
  LeadStatus,
  ManualLeadCreateInput,
  ManualLeadUpdateInput,
  PackageTemplate,
  PackageTemplateStatus,
  Payment,
  PaymentMethod,
  PortalAssetProjection,
  PortalChargeProjection,
  PortalClientProfile,
  PortalNotification,
  PortalNotificationEventType,
  PortalPaymentProjection,
  PortalProjectClientAction,
  PortalProjectMilestone,
  PortalProjectProjection,
  PortalProjectUpdateItem,
  PortalQuoteProjection,
  PortalSectionId,
  PortalSectionsConfig,
  PortalServicePricingProjection,
  PortalServiceProjection,
  Project,
  Quote,
  QuoteCommunicationLog,
  QuoteContactChannel,
  QuoteConversionRecord,
  QuoteDeclineReasonCategory,
  QuoteFollowUpNextActionDecision,
  QuoteLineItem,
  RecurringExpenseSchedule,
  RecurringExpenseScheduleStatus,
  RenewalRecord,
  Service,
  ServiceBillingType,
  ServiceCatalogItem,
  ServiceCatalogStatus,
  Supplier,
  SupplierCategory,
  SupplierStatus,
  SupportRequest,
  SupportRequestBillingAssessment,
  SupportRequestCategory,
  SupportRequestInternal,
  SupportRequestInternalNote,
  SupportRequestReply,
  SupportRequestStatus,
  SupportRequestUrgency,
  RequestType,
  ChangeRequestWorkflowState,
  ChangeRequestScopeAssessment,
  ChangeRequestScheduleImpactType,
  ChangeRequestDecisionSource,
  TimeEntryClassification,
  TimeEntry,
  ActiveWorkspaceTimer,
  MemberCostRate,
  TimeEntryCostSnapshot,
  Task,
  ThemePreference,
  UserProfile,
  Website,
  Workspace,
  WorkspaceEntitlement,
  WorkspaceMember,
  WorkspaceMemberInvitation,
  WorkspacePortalConfig,
  WorkspaceRole,
} from '../types/domain';

export function generateSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_\-]/g, '');
}

export function getTodayISO(timezone?: string): string {
  if (timezone) {
    return getWorkspaceTodayISO(timezone);
  }
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function buildActivityDoc(params: {
  workspaceId: string;
  actorUid: string;
  actorName: string;
  eventType: string;
  entityType: ActivityEntityType;
  entityId: string;
  clientId?: string;
  summary: string;
  isDemo?: boolean;
  nowISO: string;
}): ActivityEvent {
  return {
    id: generateSafeId('act'),
    workspaceId: params.workspaceId,
    actorUid: params.actorUid,
    actorName: (params.actorName || 'Studio Member').slice(0, 120),
    eventType: params.eventType.slice(0, 80),
    entityType: params.entityType,
    entityId: params.entityId.slice(0, 128),
    clientId: (params.clientId || '').slice(0, 128),
    summary: params.summary.slice(0, 400),
    isDemo: Boolean(params.isDemo),
    createdAt: params.nowISO,
  };
}

export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  try {
    const ref = doc(db, 'users', user.uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const existing = snap.data() as UserProfile;
      const verifiedAuthEmail =
        user.emailVerified && user.email ? user.email.trim().toLowerCase() : '';
      if (
        verifiedAuthEmail &&
        verifiedAuthEmail !== (existing.email || '').trim().toLowerCase()
      ) {
        try {
          await user.getIdToken(true);
          const nowISO = new Date().toISOString();
          await updateDoc(ref, {
            email: verifiedAuthEmail,
            updatedAt: nowISO,
          });
          return {
            ...existing,
            email: verifiedAuthEmail,
            updatedAt: nowISO,
          };
        } catch {
          return existing;
        }
      }
      return existing;
    }
    const nowISO = new Date().toISOString();
    const profile: UserProfile = {
      uid: user.uid,
      email: (user.email || '').trim().toLowerCase().slice(0, 254),
      displayName: (user.displayName || user.email?.split('@')[0] || 'Studio User').slice(0, 120),
      themePreference: 'system',
      reducedTransparency: false,
      activeWorkspaceId: '',
      createdAt: nowISO,
      updatedAt: nowISO,
    };
    await setDoc(ref, profile);
    return profile;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updateUserPreferences(
  uid: string,
  updates: Partial<
    Pick<
      UserProfile,
      | 'email'
      | 'displayName'
      | 'themePreference'
      | 'reducedTransparency'
      | 'activeWorkspaceId'
      | 'dismissedSetupChecklists'
      | 'notificationPreferences'
    >
  >
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const ref = doc(db, 'users', uid);
    await updateDoc(ref, {
      ...updates,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function syncUserProfileIdentity(params: {
  user: User;
  displayName?: string;
}): Promise<{
  profile: UserProfile | null;
  emailChanged: boolean;
  syncedViaBackend: boolean;
}> {
  const { user, displayName } = params;
  const idToken = await user.getIdToken(true);

  try {
    const response = await fetch('/api/account/sync-profile', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(
        displayName !== undefined ? { displayName: displayName.trim() } : {}
      ),
    });

    if (response.ok) {
      const payload = (await response.json()) as {
        profile: UserProfile;
        emailChanged: boolean;
      };
      return {
        profile: payload.profile,
        emailChanged: Boolean(payload.emailChanged),
        syncedViaBackend: true,
      };
    }
  } catch {
    // Fallback to direct client SDK Firestore update below when backend ADC is restricted in sandbox
  }

  const path = `users/${user.uid}`;
  try {
    const ref = doc(db, 'users', user.uid);
    const snap = await getDoc(ref);
    const nowISO = new Date().toISOString();
    const verifiedEmail = (user.email || '').trim().toLowerCase();

    if (!snap.exists()) {
      const created = await ensureUserProfile(user);
      return {
        profile: created,
        emailChanged: false,
        syncedViaBackend: false,
      };
    }

    const existing = snap.data() as UserProfile;
    const emailChanged =
      Boolean(user.emailVerified && verifiedEmail) &&
      verifiedEmail !== (existing.email || '').trim().toLowerCase();
    const nextDisplayName =
      displayName !== undefined ? displayName.trim().slice(0, 120) : existing.displayName;
    const displayNameChanged = nextDisplayName !== existing.displayName;

    if (emailChanged || displayNameChanged) {
      const patch: Record<string, unknown> = {
        updatedAt: nowISO,
      };
      if (emailChanged && user.emailVerified && verifiedEmail) {
        patch.email = verifiedEmail;
      }
      if (displayNameChanged) {
        patch.displayName = nextDisplayName;
      }
      await updateDoc(ref, patch);
      return {
        profile: {
          ...existing,
          email: (patch.email as string) || existing.email,
          displayName: nextDisplayName,
          updatedAt: nowISO,
        },
        emailChanged,
        syncedViaBackend: false,
      };
    }

    return {
      profile: existing,
      emailChanged: false,
      syncedViaBackend: false,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export type StudioSignupMode = 'invite' | 'waitlist' | 'open';
export type StudioWaitlistStatus = 'pending' | 'approved' | 'declined';

export interface StudioWaitlistEntryRecord {
  uid: string;
  email: string;
  displayName: string;
  studioName: string;
  website: string;
  message: string;
  status: StudioWaitlistStatus;
  createdAt: string;
  updatedAt: string;
  decidedAt?: string;
  decidedBy?: string;
}

export interface WorkspaceCreationEligibilityResult {
  eligible: boolean;
  reason:
    | 'platform_operator'
    | 'existing_owner'
    | 'open_signup'
    | 'waitlist_approved'
    | 'invitation_required'
    | 'owner_limit_reached'
    | 'email_not_verified'
    | 'unauthenticated';
  ownedWorkspaceCount: number;
  maxOwnedWorkspaces: number;
  signupMode: StudioSignupMode;
  waitlistStatus: StudioWaitlistStatus | 'none';
  isPlatformOperator: boolean;
}

/**
 * Asks the backend whether the signed-in user may create a studio workspace.
 * Public self-service signup is closed; the server is the source of truth.
 */
export async function fetchWorkspaceCreationEligibility(user: User): Promise<WorkspaceCreationEligibilityResult> {
  const idToken = await user.getIdToken();
  const response = await fetch('/api/workspaces/creation-eligibility', {
    method: 'GET',
    headers: { Authorization: `Bearer ${idToken}` },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || typeof payload?.eligible !== 'boolean') {
    throw new Error(payload?.error || 'Could not check workspace eligibility.');
  }
  return payload as WorkspaceCreationEligibilityResult;
}

async function callStudioSignupApi<T>(user: User, path: string, init?: { method?: 'GET' | 'POST'; body?: unknown }): Promise<T> {
  const idToken = await user.getIdToken();
  const response = await fetch(path, {
    method: init?.method || 'GET',
    headers: {
      Authorization: `Bearer ${idToken}`,
      ...(init?.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = new Error(payload?.error || 'Request failed. Please try again.') as Error & { code?: string };
    err.code = payload?.code;
    throw err;
  }
  return payload as T;
}

/**
 * Public: how new studios can join right now. Falls back to `invite` (the most
 * restrictive mode) if the mode cannot be loaded.
 */
export async function fetchStudioSignupMode(): Promise<StudioSignupMode> {
  try {
    const response = await fetch('/api/studio-signup/mode');
    const payload = await response.json().catch(() => ({}));
    const mode = payload?.mode;
    return mode === 'waitlist' || mode === 'open' || mode === 'invite' ? mode : 'invite';
  } catch {
    return 'invite';
  }
}

/** Signed-in user requests early access (only while the signup mode is `waitlist`). */
export function joinStudioWaitlistRecord(
  user: User,
  details: { studioName: string; website?: string; message?: string }
): Promise<{ entry: StudioWaitlistEntryRecord; created: boolean }> {
  return callStudioSignupApi(user, '/api/studio-signup/waitlist/join', { method: 'POST', body: details });
}

/** Platform operator: current signup mode and waitlist entries. */
export function fetchStudioSignupAdminRecord(
  user: User
): Promise<{ mode: StudioSignupMode; entries: StudioWaitlistEntryRecord[] }> {
  return callStudioSignupApi(user, '/api/platform/studio-signup');
}

/** Platform operator: switch the studio signup mode. */
export function setStudioSignupModeRecord(user: User, mode: StudioSignupMode): Promise<{ mode: StudioSignupMode }> {
  return callStudioSignupApi(user, '/api/platform/studio-signup/mode', { method: 'POST', body: { mode } });
}

/** Platform operator: approve or decline a waitlist request. */
export function decideStudioWaitlistEntryRecord(
  user: User,
  uid: string,
  decision: 'approve' | 'decline'
): Promise<{ entry: StudioWaitlistEntryRecord }> {
  return callStudioSignupApi(user, '/api/platform/studio-signup/waitlist/decide', {
    method: 'POST',
    body: { uid, decision },
  });
}

export async function createWorkspaceViaBackend(params: {
  user: User;
  name: string;
  defaultCurrency?: CurrencyCode;
  timezone?: string;
  dateFormat?: DateFormatPreference;
  clientRequestId?: string;
}): Promise<{ workspace: Workspace; membership: WorkspaceMember }> {
  const {
    user,
    name,
    defaultCurrency = 'EUR',
    timezone = 'Europe/Athens',
    dateFormat = 'DD/MM/YYYY',
    clientRequestId,
  } = params;
  const idToken = await user.getIdToken(true);
  const response = await fetch('/api/workspaces/create', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      workspaceName: name,
      defaultCurrency,
      timezone,
      dateFormat,
      clientRequestId,
    }),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload?.workspace) {
    const err = new Error(payload?.error || 'Failed to create workspace.') as Error & { code?: string };
    err.code = payload?.code;
    throw err;
  }
  return {
    workspace: payload.workspace as Workspace,
    membership: payload.membership as WorkspaceMember,
  };
}

export async function createWorkspaceWithOwner(params: {
  user: User;
  name: string;
  logoText?: string;
  contactEmail?: string;
  contactPhone?: string;
  billingAddress?: string;
  taxId?: string;
  defaultCurrency?: CurrencyCode;
  timezone?: string;
  dateFormat?: DateFormatPreference;
  clientRequestId?: string;
}): Promise<Workspace> {
  const result = await createWorkspaceViaBackend({
    user: params.user,
    name: params.name,
    defaultCurrency: params.defaultCurrency,
    timezone: params.timezone,
    dateFormat: params.dateFormat,
    clientRequestId: params.clientRequestId,
  });
  return result.workspace;
}

function userEmailFallback(user: User): string {
  return user.email || '';
}

export async function updateWorkspaceSettings(params: {
  workspace: Workspace;
  actorUid: string;
  actorName: string;
  updates: Pick<
    Workspace,
    | 'name'
    | 'slug'
    | 'logoText'
    | 'contactEmail'
    | 'contactPhone'
    | 'billingAddress'
    | 'taxId'
    | 'defaultCurrency'
    | 'timezone'
    | 'dateFormat'
  >;
}): Promise<void> {
  const { workspace, actorUid, actorName, updates } = params;
  const nowISO = new Date().toISOString();
  const path = `workspaces/${workspace.id}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'workspaces', workspace.id), {
      name: updates.name.trim().slice(0, 120),
      slug: updates.slug.trim().slice(0, 80),
      logoText: updates.logoText.trim().slice(0, 12),
      contactEmail: updates.contactEmail.trim().slice(0, 254),
      contactPhone: updates.contactPhone.trim().slice(0, 50),
      billingAddress: updates.billingAddress.trim().slice(0, 500),
      taxId: updates.taxId.trim().slice(0, 80),
      defaultCurrency: updates.defaultCurrency,
      timezone: updates.timezone.trim().slice(0, 80),
      dateFormat: updates.dateFormat,
      businessDetailsConfirmed: true,
      updatedAt: nowISO,
    });

    const act = buildActivityDoc({
      workspaceId: workspace.id,
      actorUid,
      actorName,
      eventType: 'workspace.settings_updated',
      entityType: 'workspace',
      entityId: workspace.id,
      summary: `Updated workspace settings for "${updates.name.trim()}".`,
      nowISO,
    });
    batch.set(doc(db, 'workspaces', workspace.id, 'activities', act.id), act);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

/** Sets (or, with `null`, removes) the workspace avatar image. Owner only (enforced by rules). */
export async function updateWorkspaceLogoImage(params: {
  workspace: Workspace;
  actorUid: string;
  actorName: string;
  logoImage: string | null;
}): Promise<void> {
  const { workspace, actorUid, actorName, logoImage } = params;
  if (logoImage !== null && !isValidWorkspaceLogoImage(logoImage)) {
    throw new Error('Invalid workspace avatar image.');
  }
  const nowISO = new Date().toISOString();
  const path = `workspaces/${workspace.id}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'workspaces', workspace.id), {
      logoImage: logoImage === null ? deleteField() : logoImage,
      updatedAt: nowISO,
    });
    const act = buildActivityDoc({
      workspaceId: workspace.id,
      actorUid,
      actorName,
      eventType: 'workspace.settings_updated',
      entityType: 'workspace',
      entityId: workspace.id,
      summary: logoImage === null ? 'Removed the workspace avatar.' : 'Updated the workspace avatar.',
      nowISO,
    });
    batch.set(doc(db, 'workspaces', workspace.id, 'activities', act.id), act);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function addWorkspaceMemberRecord(params: {
  workspace: Workspace;
  actorUid: string;
  actorName: string;
  targetUserId: string;
  email: string;
  displayName: string;
  role: WorkspaceRole;
}): Promise<void> {
  const { workspace, actorUid, actorName, email, displayName, role } = params;
  const cleanUserId = params.targetUserId.trim().replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 120);
  if (!cleanUserId) {
    throw new Error('Member User ID is required.');
  }
  const nowISO = new Date().toISOString();
  const member: WorkspaceMember = {
    userId: cleanUserId,
    workspaceId: workspace.id,
    workspaceName: workspace.name,
    email: email.trim().slice(0, 254),
    displayName: displayName.trim().slice(0, 120),
    role,
    addedBy: actorUid,
    createdAt: nowISO,
    updatedAt: nowISO,
  };
  const membershipIndexId = `${cleanUserId}_${workspace.id}`.slice(0, 128);
  const act = buildActivityDoc({
    workspaceId: workspace.id,
    actorUid,
    actorName,
    eventType: 'member.added',
    entityType: 'member',
    entityId: cleanUserId,
    summary: `Added ${member.displayName} (${member.email}) as ${role}.`,
    nowISO,
  });

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'workspaces', workspace.id, 'members', cleanUserId), member);
    batch.set(doc(db, 'user_memberships', membershipIndexId), member);
    batch.set(doc(db, 'workspaces', workspace.id, 'activities', act.id), act);
    if (cleanUserId !== actorUid) {
      const notif = buildPortalNotificationRecord({
        workspaceId: workspace.id,
        recipientScope: 'user',
        targetUserUid: cleanUserId,
        clientId: '',
        category: 'workspace',
        dedupeKey: `member_added:${workspace.id}:${cleanUserId}:${nowISO}`,
        eventType: 'workspace.member_added',
        title: `Added to Workspace · ${workspace.name}`,
        summary: `${actorName} added you to "${workspace.name}" as ${role}.`,
        entityType: 'member',
        entityId: cleanUserId,
        actorUid,
        actorName,
        nowISO,
      });
      batch.set(doc(db, 'workspaces', workspace.id, 'portal_notifications', notif.id), notif);
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `workspaces/${workspace.id}/members/${cleanUserId}`);
  }
}

export async function updateWorkspaceMemberRole(params: {
  workspace: Workspace;
  actorUid: string;
  actorName: string;
  member: WorkspaceMember;
  newRole: WorkspaceRole;
}): Promise<void> {
  const { workspace, actorUid, actorName, member, newRole } = params;
  const nowISO = new Date().toISOString();
  const membershipIndexId = `${member.userId}_${workspace.id}`.slice(0, 128);
  const act = buildActivityDoc({
    workspaceId: workspace.id,
    actorUid,
    actorName,
    eventType: 'member.role_changed',
    entityType: 'member',
    entityId: member.userId,
    summary: `Changed role of ${member.displayName} to ${newRole}.`,
    nowISO,
  });

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'workspaces', workspace.id, 'members', member.userId), {
      role: newRole,
      updatedAt: nowISO,
    });
    batch.update(doc(db, 'user_memberships', membershipIndexId), {
      role: newRole,
      updatedAt: nowISO,
    });
    batch.set(doc(db, 'workspaces', workspace.id, 'activities', act.id), act);
    if (member.userId !== actorUid && member.role !== newRole) {
      const notif = buildPortalNotificationRecord({
        workspaceId: workspace.id,
        recipientScope: 'user',
        targetUserUid: member.userId,
        clientId: '',
        category: 'workspace',
        dedupeKey: `member_role_changed:${workspace.id}:${member.userId}:${newRole}:${nowISO}`,
        eventType: 'workspace.role_changed',
        title: `Workspace Role Updated · ${workspace.name}`,
        summary: `${actorName} updated your role in "${workspace.name}" to ${newRole}.`,
        entityType: 'member',
        entityId: member.userId,
        actorUid,
        actorName,
        nowISO,
      });
      batch.set(doc(db, 'workspaces', workspace.id, 'portal_notifications', notif.id), notif);
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `workspaces/${workspace.id}/members/${member.userId}`
    );
  }
}

export async function removeWorkspaceMemberRecord(params: {
  workspaceId: string;
  actorUid: string;
  actorName: string;
  member: WorkspaceMember;
}): Promise<void> {
  const { workspaceId, actorUid, actorName, member } = params;
  const nowISO = new Date().toISOString();
  const membershipIndexId = `${member.userId}_${workspaceId}`.slice(0, 128);
  const act = buildActivityDoc({
    workspaceId,
    actorUid,
    actorName,
    eventType: 'member.removed',
    entityType: 'member',
    entityId: member.userId,
    summary: `Removed member ${member.displayName} (${member.email}) from workspace.`,
    nowISO,
  });

  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'workspaces', workspaceId, 'members', member.userId));
    batch.delete(doc(db, 'user_memberships', membershipIndexId));
    batch.set(doc(db, 'workspaces', workspaceId, 'activities', act.id), act);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.DELETE,
      `workspaces/${workspaceId}/members/${member.userId}`
    );
  }
}

export async function saveClientRecord(params: {
  workspaceId: string;
  actorUid: string;
  actorName: string;
  existingClient?: Client;
  data: Pick<
    Client,
    'name' | 'contactName' | 'email' | 'phone' | 'billingAddress' | 'taxId' | 'notes' | 'status'
  >;
}): Promise<Client> {
  const { workspaceId, actorUid, actorName, existingClient, data } = params;
  const nowISO = new Date().toISOString();
  const clientId = existingClient?.id || generateSafeId('cli');
  const client: Client = {
    id: clientId,
    workspaceId,
    name: data.name.trim().slice(0, 160),
    contactName: data.contactName.trim().slice(0, 120),
    email: data.email.trim().slice(0, 254),
    phone: data.phone.trim().slice(0, 50),
    billingAddress: data.billingAddress.trim().slice(0, 500),
    taxId: data.taxId.trim().slice(0, 80),
    notes: data.notes.trim().slice(0, 2000),
    status: data.status,
    isDemo: existingClient?.isDemo ?? false,
    createdBy: existingClient?.createdBy || actorUid,
    createdAt: existingClient?.createdAt || nowISO,
    updatedAt: nowISO,
  };

  const act = buildActivityDoc({
    workspaceId,
    actorUid,
    actorName,
    eventType: existingClient ? 'client.updated' : 'client.created',
    entityType: 'client',
    entityId: clientId,
    clientId,
    summary: existingClient
      ? `Updated client "${client.name}" (${client.status}).`
      : `Created client "${client.name}".`,
    isDemo: client.isDemo,
    nowISO,
  });

  try {
    const batch = writeBatch(db);
    if (existingClient) {
      batch.update(doc(db, 'workspaces', workspaceId, 'clients', clientId), {
        name: client.name,
        contactName: client.contactName,
        email: client.email,
        phone: client.phone,
        billingAddress: client.billingAddress,
        taxId: client.taxId,
        notes: client.notes,
        status: client.status,
        updatedAt: nowISO,
      });
    } else {
      batch.set(doc(db, 'workspaces', workspaceId, 'clients', clientId), client);
    }
    batch.set(doc(db, 'workspaces', workspaceId, 'activities', act.id), act);
    await batch.commit();
    return client;
  } catch (err) {
    handleFirestoreError(
      err,
      existingClient ? OperationType.UPDATE : OperationType.CREATE,
      `workspaces/${workspaceId}/clients/${clientId}`
    );
  }
}

export async function saveProjectRecord(params: {
  workspaceId: string;
  actorUid: string;
  actorName: string;
  existingProject?: Project;
  data: Pick<
    Project,
    | 'clientId'
    | 'name'
    | 'description'
    | 'projectType'
    | 'status'
    | 'agreedFeeMinor'
    | 'currency'
    | 'startDate'
    | 'targetDate'
    | 'websiteId'
    | 'notes'
    | 'checklist'
  >;
}): Promise<Project> {
  const { workspaceId, actorUid, actorName, existingProject, data } = params;
  const nowISO = new Date().toISOString();
  const projectId = existingProject?.id || generateSafeId('prj');
  const checklist = (
    data.checklist && data.checklist.length > 0
      ? data.checklist
      : createDefaultDeliveryChecklist(data.projectType)
  ).slice(0, 30);

  const project: Project = {
    id: projectId,
    workspaceId,
    clientId: data.clientId,
    name: data.name.trim().slice(0, 160),
    description: data.description.trim().slice(0, 2000),
    projectType: data.projectType,
    status: data.status,
    agreedFeeMinor: Math.max(0, Math.trunc(data.agreedFeeMinor)),
    currency: data.currency,
    startDate: data.startDate.slice(0, 20),
    targetDate: data.targetDate.slice(0, 20),
    websiteId: (data.websiteId || '').slice(0, 128),
    initialChargeId: existingProject?.initialChargeId || '',
    notes: data.notes.trim().slice(0, 2000),
    checklist,
    isDemo: existingProject?.isDemo ?? false,
    createdBy: existingProject?.createdBy || actorUid,
    createdAt: existingProject?.createdAt || nowISO,
    updatedAt: nowISO,
  };

  const statusChanged = existingProject && existingProject.status !== project.status;
  const deadlineChanged =
    existingProject &&
    Boolean(project.targetDate) &&
    existingProject.targetDate !== project.targetDate;
  const act = buildActivityDoc({
    workspaceId,
    actorUid,
    actorName,
    eventType: statusChanged
      ? 'project.status_changed'
      : existingProject
      ? 'project.updated'
      : 'project.created',
    entityType: 'project',
    entityId: projectId,
    clientId: project.clientId,
    summary: statusChanged
      ? `Project "${project.name}" status changed from ${existingProject.status} to ${project.status}.`
      : existingProject
      ? `Updated project "${project.name}".`
      : `Created project "${project.name}".`,
    isDemo: project.isDemo,
    nowISO,
  });

  try {
    const batch = writeBatch(db);
    if (existingProject) {
      batch.update(doc(db, 'workspaces', workspaceId, 'projects', projectId), {
        clientId: project.clientId,
        name: project.name,
        description: project.description,
        projectType: project.projectType,
        status: project.status,
        agreedFeeMinor: project.agreedFeeMinor,
        currency: project.currency,
        startDate: project.startDate,
        targetDate: project.targetDate,
        websiteId: project.websiteId,
        initialChargeId: project.initialChargeId,
        notes: project.notes,
        checklist: project.checklist,
        updatedAt: nowISO,
      });
    } else {
      batch.set(doc(db, 'workspaces', workspaceId, 'projects', projectId), project);
    }
    if (statusChanged && project.clientId) {
      const statusNotif = buildPortalNotificationRecord({
        workspaceId,
        recipientScope: 'client',
        clientId: project.clientId,
        targetClientRole: 'all',
        category: 'projects',
        dedupeKey: `project_status:${projectId}:${project.status}:${nowISO}`,
        eventType: 'project.status_changed',
        title: `Project Status Updated · ${project.name}`,
        summary: `Project "${project.name}" is now ${project.status.replace('_', ' ')}.`,
        entityType: 'project',
        entityId: projectId,
        actorUid,
        actorName,
        nowISO,
      });
      batch.set(doc(db, 'workspaces', workspaceId, 'portal_notifications', statusNotif.id), statusNotif);
    } else if (deadlineChanged && project.clientId) {
      const deadlineNotif = buildPortalNotificationRecord({
        workspaceId,
        recipientScope: 'client',
        clientId: project.clientId,
        targetClientRole: 'all',
        category: 'projects',
        dedupeKey: `project_deadline:${projectId}:${project.targetDate}:${nowISO}`,
        eventType: 'project.deadline_changed',
        title: `Project Target Date Updated · ${project.name}`,
        summary: `Target delivery date for "${project.name}" is now ${project.targetDate}.`,
        entityType: 'project',
        entityId: projectId,
        actorUid,
        actorName,
        nowISO,
      });
      batch.set(doc(db, 'workspaces', workspaceId, 'portal_notifications', deadlineNotif.id), deadlineNotif);
    }
    batch.set(doc(db, 'workspaces', workspaceId, 'activities', act.id), act);
    await batch.commit();
    return project;
  } catch (err) {
    handleFirestoreError(
      err,
      existingProject ? OperationType.UPDATE : OperationType.CREATE,
      `workspaces/${workspaceId}/projects/${projectId}`
    );
  }
}

/**
 * Explicitly creates the initial one-time project charge.
 * Deterministic charge ID (`chg_init_${project.id}`) and check against `existingCharges`
 * prevent duplicate charges if the action is retried.
 */
export async function createInitialProjectChargeRecord(params: {
  project: Project;
  existingCharges: Charge[];
  actorUid: string;
  actorName: string;
  issueDateISO: string;
  dueDateISO: string;
}): Promise<Charge> {
  const { project, existingCharges, actorUid, actorName, issueDateISO, dueDateISO } = params;
  const deterministicChargeId = `chg_init_${project.id}`.slice(0, 120);

  const duplicate = existingCharges.find(
    (c) =>
      !c.isVoid &&
      (c.id === deterministicChargeId ||
        c.id === project.initialChargeId ||
        (c.sourceType === 'project' && c.sourceId === project.id))
  );
  if (duplicate) {
    throw new Error('An active initial project charge already exists for this project.');
  }

  const nowISO = new Date().toISOString();
  const charge: Charge = {
    id: deterministicChargeId,
    workspaceId: project.workspaceId,
    clientId: project.clientId,
    sourceType: 'project',
    sourceId: project.id,
    description: `${project.name} — One-time project fee`,
    issueDate: issueDateISO,
    dueDate: dueDateISO,
    currency: project.currency,
    amountMinor: project.agreedFeeMinor,
    paidMinor: 0,
    remainingMinor: project.agreedFeeMinor,
    isVoid: false,
    voidReason: '',
    externalInvoiceRef: '',
    isDemo: project.isDemo,
    createdBy: actorUid,
    createdAt: nowISO,
    updatedAt: nowISO,
  };

  const act = buildActivityDoc({
    workspaceId: project.workspaceId,
    actorUid,
    actorName,
    eventType: 'charge.project_created',
    entityType: 'charge',
    entityId: charge.id,
    clientId: project.clientId,
    summary: `Created initial project charge of ${formatMoneyMinor(
      charge.amountMinor,
      charge.currency
    )} for "${project.name}".`,
    isDemo: project.isDemo,
    nowISO,
  });

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'workspaces', project.workspaceId, 'charges', charge.id), charge);
    batch.set(
      doc(db, 'workspaces', project.workspaceId, 'portal_charges', charge.id),
      buildPortalChargeProjection(charge, nowISO)
    );
    batch.update(doc(db, 'workspaces', project.workspaceId, 'projects', project.id), {
      initialChargeId: charge.id,
      updatedAt: nowISO,
    });
    const chargeNotif = buildPortalNotificationRecord({
      workspaceId: project.workspaceId,
      recipientScope: 'client',
      clientId: project.clientId,
      targetClientRole: 'client_admin',
      category: 'billing',
      dedupeKey: `charge_issued:${charge.id}`,
      eventType: 'billing.charge_issued',
      title: `New Charge Issued · ${formatMoneyMinor(charge.amountMinor, charge.currency)}`,
      summary: `${charge.description} (${formatMoneyMinor(charge.amountMinor, charge.currency)}) — due ${charge.dueDate}.`,
      entityType: 'charge',
      entityId: charge.id,
      actorUid,
      actorName,
      nowISO,
    });
    batch.set(
      doc(db, 'workspaces', project.workspaceId, 'portal_notifications', chargeNotif.id),
      chargeNotif
    );
    batch.set(doc(db, 'workspaces', project.workspaceId, 'activities', act.id), act);
    await batch.commit();
    return charge;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.CREATE,
      `workspaces/${project.workspaceId}/charges/${charge.id}`
    );
  }
}

export async function saveWebsiteRecord(params: {
  workspaceId: string;
  actorUid: string;
  actorName: string;
  existingWebsite?: Website;
  data: Pick<
    Website,
    | 'clientId'
    | 'assetType'
    | 'name'
    | 'url'
    | 'platform'
    | 'hostingProvider'
    | 'registrar'
    | 'status'
    | 'ownershipBilling'
    | 'credentialRef'
    | 'notes'
  >;
}): Promise<Website> {
  const { workspaceId, actorUid, actorName, existingWebsite, data } = params;
  const nowISO = new Date().toISOString();
  const websiteId = existingWebsite?.id || generateSafeId('web');
  const resolvedType = data.assetType || existingWebsite?.assetType || 'website';
  const website: Website = {
    id: websiteId,
    workspaceId,
    clientId: data.clientId,
    assetType: resolvedType,
    name: data.name.trim().slice(0, 160),
    url: data.url.trim().slice(0, 300),
    platform: data.platform.trim().slice(0, 100),
    hostingProvider: data.hostingProvider.trim().slice(0, 100),
    registrar: data.registrar.trim().slice(0, 100),
    status: data.status,
    ownershipBilling: data.ownershipBilling,
    credentialRef: data.credentialRef.trim().slice(0, 250),
    notes: data.notes.trim().slice(0, 2000),
    isDemo: existingWebsite?.isDemo ?? false,
    createdBy: existingWebsite?.createdBy || actorUid,
    createdAt: existingWebsite?.createdAt || nowISO,
    updatedAt: nowISO,
  };

  const act = buildActivityDoc({
    workspaceId,
    actorUid,
    actorName,
    eventType: existingWebsite ? 'website.updated' : 'website.created',
    entityType: 'website',
    entityId: websiteId,
    clientId: website.clientId,
    summary: existingWebsite
      ? `Updated digital asset "${website.name}" (${website.status}).`
      : `Added digital asset "${website.name}".`,
    isDemo: website.isDemo,
    nowISO,
  });

  try {
    const batch = writeBatch(db);
    if (existingWebsite) {
      batch.update(doc(db, 'workspaces', workspaceId, 'websites', websiteId), {
        clientId: website.clientId,
        assetType: website.assetType,
        name: website.name,
        url: website.url,
        platform: website.platform,
        hostingProvider: website.hostingProvider,
        registrar: website.registrar,
        status: website.status,
        ownershipBilling: website.ownershipBilling,
        credentialRef: website.credentialRef,
        notes: website.notes,
        updatedAt: nowISO,
      });
    } else {
      batch.set(doc(db, 'workspaces', workspaceId, 'websites', websiteId), website);
    }
    batch.set(
      doc(db, 'workspaces', workspaceId, 'portal_assets', websiteId),
      buildPortalAssetProjection({ website, nowISO })
    );
    batch.set(doc(db, 'workspaces', workspaceId, 'activities', act.id), act);
    await batch.commit();
    return website;
  } catch (err) {
    handleFirestoreError(
      err,
      existingWebsite ? OperationType.UPDATE : OperationType.CREATE,
      `workspaces/${workspaceId}/websites/${websiteId}`
    );
  }
}

export async function saveServiceCatalogItemRecord(params: {
  workspaceId: string;
  actorUid: string;
  actorName: string;
  existingItem?: ServiceCatalogItem;
  data: Pick<
    ServiceCatalogItem,
    | 'name'
    | 'description'
    | 'category'
    | 'billingType'
    | 'defaultPriceMinor'
    | 'currency'
    | 'billingInterval'
    | 'directCostMinor'
    | 'defaultScope'
    | 'status'
  >;
}): Promise<ServiceCatalogItem> {
  const { workspaceId, actorUid, actorName, existingItem, data } = params;
  const nowISO = new Date().toISOString();
  const catalogItemId = existingItem?.id || generateSafeId('cat');
  const billingType: ServiceBillingType =
    data.billingType === 'one_time' ? 'one_time' : 'recurring';

  const catalogItem: ServiceCatalogItem = {
    id: catalogItemId,
    workspaceId,
    name: data.name.trim().slice(0, 160),
    description: (data.description || '').trim().slice(0, 2000),
    category: data.category,
    billingType,
    defaultPriceMinor: Math.max(0, Math.trunc(data.defaultPriceMinor)),
    currency: data.currency,
    ...(billingType === 'recurring'
      ? { billingInterval: data.billingInterval || 'annual' }
      : {}),
    directCostMinor:
      data.directCostMinor === null || data.directCostMinor === undefined
        ? null
        : Math.max(0, Math.trunc(data.directCostMinor)),
    defaultScope: (data.defaultScope || '').trim().slice(0, 2000),
    status: data.status === 'archived' ? 'archived' : 'active',
    isDemo: existingItem?.isDemo ?? false,
    createdBy: existingItem?.createdBy || actorUid,
    createdAt: existingItem?.createdAt || nowISO,
    updatedAt: nowISO,
  };

  const act = buildActivityDoc({
    workspaceId,
    actorUid,
    actorName,
    eventType: existingItem ? 'service_catalog.updated' : 'service_catalog.created',
    entityType: 'service_catalog',
    entityId: catalogItemId,
    summary: existingItem
      ? `Updated catalog item "${catalogItem.name}" (${formatMoneyMinor(
          catalogItem.defaultPriceMinor,
          catalogItem.currency
        )}${billingType === 'recurring' ? `/${catalogItem.billingInterval || 'annual'}` : ' one-time'}).`
      : `Created ${billingType === 'one_time' ? 'one-time' : 'recurring'} catalog item "${catalogItem.name}".`,
    isDemo: catalogItem.isDemo,
    nowISO,
  });

  try {
    const batch = writeBatch(db);
    if (existingItem) {
      batch.set(doc(db, 'workspaces', workspaceId, 'service_catalog', catalogItemId), catalogItem);
    } else {
      batch.set(doc(db, 'workspaces', workspaceId, 'service_catalog', catalogItemId), catalogItem);
    }
    batch.set(doc(db, 'workspaces', workspaceId, 'activities', act.id), act);
    await batch.commit();
    return catalogItem;
  } catch (err) {
    handleFirestoreError(
      err,
      existingItem ? OperationType.UPDATE : OperationType.CREATE,
      `workspaces/${workspaceId}/service_catalog/${catalogItemId}`
    );
  }
}

export async function archiveServiceCatalogItemRecord(params: {
  item: ServiceCatalogItem;
  nextStatus: ServiceCatalogStatus;
  actorUid: string;
  actorName: string;
}): Promise<void> {
  const { item, nextStatus, actorUid, actorName } = params;
  const nowISO = new Date().toISOString();
  const act = buildActivityDoc({
    workspaceId: item.workspaceId,
    actorUid,
    actorName,
    eventType: nextStatus === 'archived' ? 'service_catalog.archived' : 'service_catalog.restored',
    entityType: 'service_catalog',
    entityId: item.id,
    summary: `${nextStatus === 'archived' ? 'Archived' : 'Restored'} catalog item "${item.name}".`,
    isDemo: item.isDemo,
    nowISO,
  });

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'workspaces', item.workspaceId, 'service_catalog', item.id), {
      status: nextStatus,
      updatedAt: nowISO,
    });
    batch.set(doc(db, 'workspaces', item.workspaceId, 'activities', act.id), act);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `workspaces/${item.workspaceId}/service_catalog/${item.id}`
    );
  }
}

export async function saveServiceRecord(params: {
  workspaceId: string;
  actorUid: string;
  actorName: string;
  existingService?: Service;
  idempotencyServiceId?: string;
  data: Pick<
    Service,
    | 'clientId'
    | 'websiteId'
    | 'name'
    | 'category'
    | 'sellingPriceMinor'
    | 'directCostMinor'
    | 'currency'
    | 'billingInterval'
    | 'startDate'
    | 'coverageStartDate'
    | 'coverageEndDate'
    | 'nextRenewalDate'
    | 'paymentDueDate'
    | 'provider'
    | 'providerRenewalDate'
    | 'providerAutoRenew'
    | 'status'
    | 'notes'
  > &
    Partial<
      Pick<
        Service,
        | 'projectId'
        | 'description'
        | 'billingType'
        | 'performedDate'
        | 'sourceCatalogItemId'
        | 'sourceQuoteId'
        | 'sourceQuoteLineItemId'
        | 'linkedChargeId'
      >
    >;
}): Promise<Service> {
  const { workspaceId, actorUid, actorName, existingService, idempotencyServiceId, data } = params;
  const nowISO = new Date().toISOString();
  const serviceId =
    existingService?.id ||
    (idempotencyServiceId && /^[a-zA-Z0-9_-]{1,128}$/.test(idempotencyServiceId)
      ? idempotencyServiceId
      : generateSafeId('srv'));
  const billingType: ServiceBillingType =
    data.billingType === 'one_time'
      ? 'one_time'
      : data.billingType === 'recurring'
      ? 'recurring'
      : resolveServiceBillingType(existingService);

  const service: Service = {
    id: serviceId,
    workspaceId,
    clientId: data.clientId,
    websiteId: (data.websiteId || '').slice(0, 128),
    projectId: (data.projectId ?? existingService?.projectId ?? '').slice(0, 128),
    name: data.name.trim().slice(0, 160),
    description: (data.description ?? existingService?.description ?? '').trim().slice(0, 2000),
    category: data.category,
    billingType,
    sellingPriceMinor: Math.max(0, Math.trunc(data.sellingPriceMinor)),
    directCostMinor:
      data.directCostMinor === null || data.directCostMinor === undefined
        ? null
        : Math.max(0, Math.trunc(data.directCostMinor)),
    currency: data.currency,
    billingInterval: data.billingInterval || 'annual',
    startDate: (data.startDate || '').slice(0, 20),
    performedDate: (data.performedDate ?? existingService?.performedDate ?? '').slice(0, 20),
    coverageStartDate: (data.coverageStartDate || '').slice(0, 20),
    coverageEndDate: (data.coverageEndDate || '').slice(0, 20),
    nextRenewalDate: (data.nextRenewalDate || '').slice(0, 20),
    paymentDueDate: (data.paymentDueDate || '').slice(0, 20),
    provider: (data.provider || '').trim().slice(0, 120),
    providerRenewalDate: (data.providerRenewalDate || '').slice(0, 20),
    providerAutoRenew: Boolean(data.providerAutoRenew),
    status: data.status,
    sourceCatalogItemId: (data.sourceCatalogItemId ?? existingService?.sourceCatalogItemId ?? '').slice(0, 128),
    sourceQuoteId: (data.sourceQuoteId ?? existingService?.sourceQuoteId ?? '').slice(0, 128),
    sourceQuoteLineItemId: (data.sourceQuoteLineItemId ?? existingService?.sourceQuoteLineItemId ?? '').slice(0, 128),
    linkedChargeId: (data.linkedChargeId ?? existingService?.linkedChargeId ?? '').slice(0, 128),
    notes: (data.notes || '').trim().slice(0, 2000),
    isDemo: existingService?.isDemo ?? false,
    createdBy: existingService?.createdBy || actorUid,
    createdAt: existingService?.createdAt || nowISO,
    updatedAt: nowISO,
  };

  const priceSummary =
    billingType === 'one_time'
      ? `${formatMoneyMinor(service.sellingPriceMinor, service.currency)} one-time`
      : `${formatMoneyMinor(service.sellingPriceMinor, service.currency)}/${service.billingInterval}`;

  const act = buildActivityDoc({
    workspaceId,
    actorUid,
    actorName,
    eventType: existingService ? 'service.updated' : 'service.created',
    entityType: 'service',
    entityId: serviceId,
    clientId: service.clientId,
    summary: existingService
      ? `Updated ${billingType === 'one_time' ? 'one-time' : 'recurring'} service "${service.name}" (${priceSummary}).`
      : `Created ${billingType === 'one_time' ? 'one-time' : 'recurring'} service "${service.name}" (${priceSummary}).`,
    isDemo: service.isDemo,
    nowISO,
  });

  try {
    const batch = writeBatch(db);
    if (existingService) {
      batch.update(doc(db, 'workspaces', workspaceId, 'services', serviceId), {
        clientId: service.clientId,
        websiteId: service.websiteId,
        projectId: service.projectId || '',
        name: service.name,
        description: service.description || '',
        category: service.category,
        billingType: service.billingType || 'recurring',
        sellingPriceMinor: service.sellingPriceMinor,
        directCostMinor: service.directCostMinor,
        currency: service.currency,
        billingInterval: service.billingInterval,
        startDate: service.startDate,
        performedDate: service.performedDate || '',
        coverageStartDate: service.coverageStartDate,
        coverageEndDate: service.coverageEndDate,
        nextRenewalDate: service.nextRenewalDate,
        paymentDueDate: service.paymentDueDate,
        provider: service.provider,
        providerRenewalDate: service.providerRenewalDate,
        providerAutoRenew: service.providerAutoRenew,
        status: service.status,
        sourceCatalogItemId: service.sourceCatalogItemId || '',
        sourceQuoteId: service.sourceQuoteId || '',
        sourceQuoteLineItemId: service.sourceQuoteLineItemId || '',
        linkedChargeId: service.linkedChargeId || '',
        notes: service.notes,
        updatedAt: nowISO,
      });
    } else {
      batch.set(doc(db, 'workspaces', workspaceId, 'services', serviceId), service);
    }
    let clientCharges: Charge[] = [];
    try {
      const chargesSnap = await getDocs(collection(db, 'workspaces', workspaceId, 'charges'));
      clientCharges = chargesSnap.docs
        .map((d) => d.data() as Charge)
        .filter((c) => c.clientId === service.clientId);
    } catch {
      // Offline or unindexed fallback
    }
    batch.set(
      doc(db, 'workspaces', workspaceId, 'portal_services', serviceId),
      buildPortalServiceProjection({ service, nowISO })
    );
    batch.set(
      doc(db, 'workspaces', workspaceId, 'portal_service_pricing', serviceId),
      buildPortalServicePricingProjection({
        service,
        charges: clientCharges,
        referenceDateISO: nowISO.slice(0, 10),
        nowISO,
      })
    );
    batch.set(doc(db, 'workspaces', workspaceId, 'activities', act.id), act);
    await batch.commit();
    return service;
  } catch (err) {
    handleFirestoreError(
      err,
      existingService ? OperationType.UPDATE : OperationType.CREATE,
      `workspaces/${workspaceId}/services/${serviceId}`
    );
  }
}

/**
 * Creates an explicit, idempotent charge for a one-time client service (`chg_srv_${service.id}`)
 * and links the service to that charge.
 */
export async function createOneTimeServiceChargeRecord(params: {
  service: Service;
  existingCharges: Charge[];
  actorUid: string;
  actorName: string;
  issueDateISO: string;
  dueDateISO: string;
  description?: string;
  externalInvoiceRef?: string;
  amountMinor?: number;
}): Promise<Charge> {
  const {
    service,
    existingCharges,
    actorUid,
    actorName,
    issueDateISO,
    dueDateISO,
    description,
    externalInvoiceRef,
    amountMinor,
  } = params;
  const nowISO = new Date().toISOString();

  const prepared = prepareOneTimeServiceCharge({
    service,
    existingCharges,
    actorUid,
    nowISO,
    issueDateISO,
    dueDateISO,
    description,
    externalInvoiceRef,
    amountMinor,
  });

  if (prepared.alreadyExists && prepared.existingCharge) {
    throw new Error(
      `An active charge ("${prepared.existingCharge.description}") is already linked to "${service.name}".`
    );
  }

  const updatedService: Service = {
    ...service,
    ...prepared.updatedServiceFields,
  };

  const act = buildActivityDoc({
    workspaceId: service.workspaceId,
    actorUid,
    actorName,
    eventType: 'charge.service_one_time_created',
    entityType: 'charge',
    entityId: prepared.chargeRecord.id,
    clientId: service.clientId,
    summary: `Created one-time service charge of ${formatMoneyMinor(
      prepared.chargeRecord.amountMinor,
      prepared.chargeRecord.currency
    )} for "${service.name}".`,
    isDemo: service.isDemo,
    nowISO,
  });

  try {
    const batch = writeBatch(db);
    batch.set(
      doc(db, 'workspaces', service.workspaceId, 'charges', prepared.chargeRecord.id),
      prepared.chargeRecord
    );
    batch.set(
      doc(db, 'workspaces', service.workspaceId, 'portal_charges', prepared.chargeRecord.id),
      buildPortalChargeProjection(prepared.chargeRecord, nowISO)
    );
    batch.update(
      doc(db, 'workspaces', service.workspaceId, 'services', service.id),
      prepared.updatedServiceFields
    );
    batch.set(
      doc(db, 'workspaces', service.workspaceId, 'portal_services', service.id),
      buildPortalServiceProjection({ service: updatedService, nowISO })
    );
    batch.set(
      doc(db, 'workspaces', service.workspaceId, 'portal_service_pricing', service.id),
      buildPortalServicePricingProjection({
        service: updatedService,
        charges: [...existingCharges, prepared.chargeRecord],
        referenceDateISO: nowISO.slice(0, 10),
        nowISO,
      })
    );
    const chargeNotif = buildPortalNotificationRecord({
      workspaceId: service.workspaceId,
      recipientScope: 'client',
      clientId: service.clientId,
      targetClientRole: 'client_admin',
      category: 'billing',
      dedupeKey: `charge_issued:${prepared.chargeRecord.id}`,
      eventType: 'billing.charge_issued',
      title: `New Charge Issued · ${formatMoneyMinor(prepared.chargeRecord.amountMinor, prepared.chargeRecord.currency)}`,
      summary: `${prepared.chargeRecord.description} (${formatMoneyMinor(prepared.chargeRecord.amountMinor, prepared.chargeRecord.currency)}) — due ${prepared.chargeRecord.dueDate}.`,
      entityType: 'charge',
      entityId: prepared.chargeRecord.id,
      actorUid,
      actorName,
      nowISO,
    });
    batch.set(
      doc(db, 'workspaces', service.workspaceId, 'portal_notifications', chargeNotif.id),
      chargeNotif
    );
    batch.set(doc(db, 'workspaces', service.workspaceId, 'activities', act.id), act);
    await batch.commit();
    return prepared.chargeRecord;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.CREATE,
      `workspaces/${service.workspaceId}/charges/${prepared.chargeRecord.id}`
    );
  }
}

/**
 * Links an existing workspace/client charge (such as a quote conversion or project charge)
 * to a one-time client service so the client is not billed twice.
 */
export async function linkExistingChargeToServiceRecord(params: {
  service: Service;
  charge: Charge;
  allClientCharges: Charge[];
  actorUid: string;
  actorName: string;
}): Promise<void> {
  const { service, charge, allClientCharges, actorUid, actorName } = params;
  if (service.workspaceId !== charge.workspaceId || service.clientId !== charge.clientId) {
    throw new Error('Cannot link a charge belonging to a different workspace or client.');
  }
  if (charge.isVoid) {
    throw new Error('Cannot link a voided charge to a service.');
  }

  const nowISO = new Date().toISOString();
  const nextCoveredServiceIds = Array.from(
    new Set([...(charge.coveredServiceIds || []), service.id])
  );
  const updatedCharge: Charge = {
    ...charge,
    coveredServiceIds: nextCoveredServiceIds,
    updatedAt: nowISO,
  };
  const updatedService: Service = {
    ...service,
    linkedChargeId: charge.id,
    updatedAt: nowISO,
  };

  const act = buildActivityDoc({
    workspaceId: service.workspaceId,
    actorUid,
    actorName,
    eventType: 'service.charge_linked',
    entityType: 'service',
    entityId: service.id,
    clientId: service.clientId,
    summary: `Linked existing charge "${charge.description}" (${formatMoneyMinor(
      charge.amountMinor,
      charge.currency
    )}) to service "${service.name}".`,
    isDemo: service.isDemo,
    nowISO,
  });

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'workspaces', service.workspaceId, 'services', service.id), {
      linkedChargeId: charge.id,
      updatedAt: nowISO,
    });
    batch.update(doc(db, 'workspaces', service.workspaceId, 'charges', charge.id), {
      coveredServiceIds: nextCoveredServiceIds,
      updatedAt: nowISO,
    });
    batch.set(
      doc(db, 'workspaces', service.workspaceId, 'portal_services', service.id),
      buildPortalServiceProjection({ service: updatedService, nowISO })
    );
    batch.set(
      doc(db, 'workspaces', service.workspaceId, 'portal_service_pricing', service.id),
      buildPortalServicePricingProjection({
        service: updatedService,
        charges: allClientCharges.map((c) => (c.id === charge.id ? updatedCharge : c)),
        referenceDateISO: nowISO.slice(0, 10),
        nowISO,
      })
    );
    batch.set(doc(db, 'workspaces', service.workspaceId, 'activities', act.id), act);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `workspaces/${service.workspaceId}/services/${service.id}`
    );
  }
}

/**
 * Bills the initial / current coverage period of a recurring service (and activates it if proposed/pending),
 * creating an immutable `RenewalRecord` and linked `Charge` with deterministic IDs (`ren_${periodKey}`, `chg_${periodKey}`).
 */
export async function billRecurringServiceCurrentPeriodRecord(params: {
  service: Service;
  existingRenewals: RenewalRecord[];
  existingCharges: Charge[];
  actorUid: string;
  actorName: string;
  coverageStartDateISO?: string;
  issueDateISO: string;
  dueDateISO: string;
  description?: string;
  externalInvoiceRef?: string;
  notes?: string;
}): Promise<{ renewal: RenewalRecord; charge: Charge }> {
  const {
    service,
    existingRenewals,
    existingCharges,
    actorUid,
    actorName,
    coverageStartDateISO,
    issueDateISO,
    dueDateISO,
    description,
    externalInvoiceRef,
    notes,
  } = params;
  const nowISO = new Date().toISOString();

  const prepared = prepareRecurringServicePeriodCharge({
    service,
    existingRenewals,
    existingCharges,
    actorUid,
    nowISO,
    coverageStartDateISO,
    issueDateISO,
    dueDateISO,
    description,
    externalInvoiceRef,
    notes,
  });

  if (prepared.alreadyExists) {
    throw new Error(
      `Coverage period ${prepared.renewalRecord.coverageStart} → ${prepared.renewalRecord.coverageEnd} has already been billed.`
    );
  }

  const updatedService: Service = {
    ...service,
    ...prepared.updatedServiceFields,
  };

  const act = buildActivityDoc({
    workspaceId: service.workspaceId,
    actorUid,
    actorName,
    eventType: 'service.period_billed',
    entityType: 'charge',
    entityId: prepared.chargeRecord.id,
    clientId: service.clientId,
    summary: `${
      service.status !== 'active' ? 'Activated and billed' : 'Billed'
    } "${service.name}" for ${prepared.renewalRecord.coverageStart} → ${
      prepared.renewalRecord.coverageEnd
    } (${formatMoneyMinor(prepared.chargeRecord.amountMinor, prepared.chargeRecord.currency)}).`,
    isDemo: service.isDemo,
    nowISO,
  });

  try {
    const batch = writeBatch(db);
    batch.set(
      doc(db, 'workspaces', service.workspaceId, 'renewals', prepared.renewalRecord.id),
      prepared.renewalRecord
    );
    batch.set(
      doc(db, 'workspaces', service.workspaceId, 'charges', prepared.chargeRecord.id),
      prepared.chargeRecord
    );
    batch.update(
      doc(db, 'workspaces', service.workspaceId, 'services', service.id),
      prepared.updatedServiceFields
    );
    batch.set(
      doc(db, 'workspaces', service.workspaceId, 'portal_charges', prepared.chargeRecord.id),
      buildPortalChargeProjection(prepared.chargeRecord, nowISO)
    );
    batch.set(
      doc(db, 'workspaces', service.workspaceId, 'portal_services', service.id),
      buildPortalServiceProjection({ service: updatedService, nowISO })
    );
    batch.set(
      doc(db, 'workspaces', service.workspaceId, 'portal_service_pricing', service.id),
      buildPortalServicePricingProjection({
        service: updatedService,
        charges: [...existingCharges, prepared.chargeRecord],
        referenceDateISO: nowISO.slice(0, 10),
        nowISO,
      })
    );
    const chargeNotif = buildPortalNotificationRecord({
      workspaceId: service.workspaceId,
      recipientScope: 'client',
      clientId: service.clientId,
      targetClientRole: 'client_admin',
      category: 'billing',
      dedupeKey: `charge_issued:${prepared.chargeRecord.id}`,
      eventType: 'billing.charge_issued',
      title: `New Charge Issued · ${formatMoneyMinor(prepared.chargeRecord.amountMinor, prepared.chargeRecord.currency)}`,
      summary: `${prepared.chargeRecord.description} (${formatMoneyMinor(prepared.chargeRecord.amountMinor, prepared.chargeRecord.currency)}) — due ${prepared.chargeRecord.dueDate}.`,
      entityType: 'charge',
      entityId: prepared.chargeRecord.id,
      actorUid,
      actorName,
      nowISO,
    });
    batch.set(
      doc(db, 'workspaces', service.workspaceId, 'portal_notifications', chargeNotif.id),
      chargeNotif
    );
    batch.set(doc(db, 'workspaces', service.workspaceId, 'activities', act.id), act);
    await batch.commit();
    return {
      renewal: prepared.renewalRecord,
      charge: prepared.chargeRecord,
    };
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.CREATE,
      `workspaces/${service.workspaceId}/charges/${prepared.chargeRecord.id}`
    );
  }
}

/**
 * Executes an idempotent service renewal:
 * - Creates an immutable historical RenewalRecord snapshot with current sellingPriceMinor & directCostMinor.
 * - Creates a linked client Charge for the new coverage period.
 * - Advances the service's coverageStartDate, coverageEndDate, nextRenewalDate, and paymentDueDate.
 */
export async function executeServiceRenewalRecord(params: {
  service: Service;
  existingRenewals: RenewalRecord[];
  actorUid: string;
  actorName: string;
  issueDateISO: string;
  paymentTermsDays?: number;
  notes?: string;
}): Promise<{ renewal: RenewalRecord; charge: Charge }> {
  const { service, existingRenewals, actorUid, actorName, issueDateISO, paymentTermsDays, notes } =
    params;
  const nowISO = new Date().toISOString();

  const prepared = prepareServiceRenewalExecution({
    service,
    existingRenewals,
    actorUid,
    nowISO,
    issueDateISO,
    paymentTermsDays,
    notes,
  });

  if (prepared.alreadyExists) {
    throw new Error(
      `Renewal period ${prepared.renewalRecord.coverageStart} → ${prepared.renewalRecord.coverageEnd} has already been recorded.`
    );
  }

  const act = buildActivityDoc({
    workspaceId: service.workspaceId,
    actorUid,
    actorName,
    eventType: 'service.renewed',
    entityType: 'renewal',
    entityId: prepared.renewalRecord.id,
    clientId: service.clientId,
    summary: `Renewed "${service.name}" for ${prepared.renewalRecord.coverageStart} → ${
      prepared.renewalRecord.coverageEnd
    } (${formatMoneyMinor(
      prepared.renewalRecord.sellingPriceMinor,
      prepared.renewalRecord.currency
    )}).`,
    isDemo: service.isDemo,
    nowISO,
  });

  try {
    const batch = writeBatch(db);
    batch.set(
      doc(db, 'workspaces', service.workspaceId, 'renewals', prepared.renewalRecord.id),
      prepared.renewalRecord
    );
    batch.set(
      doc(db, 'workspaces', service.workspaceId, 'charges', prepared.chargeRecord.id),
      prepared.chargeRecord
    );
    batch.update(
      doc(db, 'workspaces', service.workspaceId, 'services', service.id),
      prepared.updatedServiceFields
    );
    const updatedService: Service = {
      ...service,
      ...prepared.updatedServiceFields,
    };
    batch.set(
      doc(db, 'workspaces', service.workspaceId, 'portal_charges', prepared.chargeRecord.id),
      buildPortalChargeProjection(prepared.chargeRecord, nowISO)
    );
    batch.set(
      doc(db, 'workspaces', service.workspaceId, 'portal_services', service.id),
      buildPortalServiceProjection({ service: updatedService, nowISO })
    );
    batch.set(
      doc(db, 'workspaces', service.workspaceId, 'portal_service_pricing', service.id),
      buildPortalServicePricingProjection({
        service: updatedService,
        charges: [prepared.chargeRecord],
        referenceDateISO: nowISO.slice(0, 10),
        nowISO,
      })
    );
    const chargeNotif = buildPortalNotificationRecord({
      workspaceId: service.workspaceId,
      recipientScope: 'client',
      clientId: service.clientId,
      targetClientRole: 'client_admin',
      category: 'billing',
      dedupeKey: `charge_issued:${prepared.chargeRecord.id}`,
      eventType: 'billing.charge_issued',
      title: `Service Renewal Charge · ${formatMoneyMinor(prepared.chargeRecord.amountMinor, prepared.chargeRecord.currency)}`,
      summary: `${prepared.chargeRecord.description} (${formatMoneyMinor(prepared.chargeRecord.amountMinor, prepared.chargeRecord.currency)}) — due ${prepared.chargeRecord.dueDate}.`,
      entityType: 'charge',
      entityId: prepared.chargeRecord.id,
      actorUid,
      actorName,
      nowISO,
    });
    batch.set(
      doc(db, 'workspaces', service.workspaceId, 'portal_notifications', chargeNotif.id),
      chargeNotif
    );
    batch.set(doc(db, 'workspaces', service.workspaceId, 'activities', act.id), act);
    await batch.commit();

    return {
      renewal: prepared.renewalRecord,
      charge: prepared.chargeRecord,
    };
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.CREATE,
      `workspaces/${service.workspaceId}/renewals/${prepared.renewalRecord.id}`
    );
  }
}

export async function createManualChargeRecord(params: {
  workspaceId: string;
  actorUid: string;
  actorName: string;
  clientId: string;
  sourceType: Charge['sourceType'];
  sourceId?: string;
  description: string;
  issueDate: string;
  dueDate: string;
  currency: CurrencyCode;
  amountMinor: number;
  externalInvoiceRef?: string;
}): Promise<Charge> {
  const nowISO = new Date().toISOString();
  const chargeId = generateSafeId('chg');
  const cleanAmount = Math.max(0, Math.trunc(params.amountMinor));

  const charge: Charge = {
    id: chargeId,
    workspaceId: params.workspaceId,
    clientId: params.clientId,
    sourceType: params.sourceType,
    sourceId: (params.sourceId || '').slice(0, 128),
    description: params.description.trim().slice(0, 240),
    issueDate: params.issueDate.slice(0, 20),
    dueDate: params.dueDate.slice(0, 20),
    currency: params.currency,
    amountMinor: cleanAmount,
    paidMinor: 0,
    remainingMinor: cleanAmount,
    isVoid: false,
    voidReason: '',
    externalInvoiceRef: (params.externalInvoiceRef || '').trim().slice(0, 120),
    isDemo: false,
    createdBy: params.actorUid,
    createdAt: nowISO,
    updatedAt: nowISO,
  };

  const act = buildActivityDoc({
    workspaceId: params.workspaceId,
    actorUid: params.actorUid,
    actorName: params.actorName,
    eventType: 'charge.created',
    entityType: 'charge',
    entityId: chargeId,
    clientId: params.clientId,
    summary: `Created charge "${charge.description}" for ${formatMoneyMinor(
      charge.amountMinor,
      charge.currency
    )}.`,
    nowISO,
  });

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'workspaces', params.workspaceId, 'charges', chargeId), charge);
    batch.set(
      doc(db, 'workspaces', params.workspaceId, 'portal_charges', chargeId),
      buildPortalChargeProjection(charge, nowISO)
    );
    const chargeNotif = buildPortalNotificationRecord({
      workspaceId: params.workspaceId,
      recipientScope: 'client',
      clientId: params.clientId,
      targetClientRole: 'client_admin',
      category: 'billing',
      dedupeKey: `charge_issued:${chargeId}`,
      eventType: 'billing.charge_issued',
      title: `New Charge Issued · ${formatMoneyMinor(charge.amountMinor, charge.currency)}`,
      summary: `${charge.description} (${formatMoneyMinor(charge.amountMinor, charge.currency)}) — due ${charge.dueDate}.`,
      entityType: 'charge',
      entityId: chargeId,
      actorUid: params.actorUid,
      actorName: params.actorName,
      nowISO,
    });
    batch.set(
      doc(db, 'workspaces', params.workspaceId, 'portal_notifications', chargeNotif.id),
      chargeNotif
    );
    batch.set(doc(db, 'workspaces', params.workspaceId, 'activities', act.id), act);
    await batch.commit();
    return charge;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.CREATE,
      `workspaces/${params.workspaceId}/charges/${chargeId}`
    );
  }
}

export async function voidChargeRecord(params: {
  charge: Charge;
  actorUid: string;
  actorName: string;
  voidReason: string;
}): Promise<void> {
  const { charge, actorUid, actorName, voidReason } = params;
  if (charge.paidMinor > 0) {
    throw new Error(
      'Cannot void a charge that already has allocated payments. Record a payment correction first.'
    );
  }
  const nowISO = new Date().toISOString();
  const act = buildActivityDoc({
    workspaceId: charge.workspaceId,
    actorUid,
    actorName,
    eventType: 'charge.voided',
    entityType: 'charge',
    entityId: charge.id,
    clientId: charge.clientId,
    summary: `Voided charge "${charge.description}". Reason: ${
      voidReason.trim() || 'Administrative void'
    }`,
    isDemo: charge.isDemo,
    nowISO,
  });

  try {
    const voidedReason = (voidReason.trim() || 'Voided').slice(0, 500);
    const voidedCharge: Charge = {
      ...charge,
      remainingMinor: 0,
      isVoid: true,
      voidReason: voidedReason,
      updatedAt: nowISO,
    };
    const batch = writeBatch(db);
    batch.update(doc(db, 'workspaces', charge.workspaceId, 'charges', charge.id), {
      isVoid: true,
      voidReason: voidedReason,
      updatedAt: nowISO,
    });
    batch.set(
      doc(db, 'workspaces', charge.workspaceId, 'portal_charges', charge.id),
      buildPortalChargeProjection(voidedCharge, nowISO)
    );
    const linkedServiceIds = Array.from(
      new Set(
        [
          charge.serviceId,
          charge.sourceType === 'service_renewal' || charge.sourceType === 'service_one_time'
            ? charge.sourceId
            : '',
          ...(charge.coveredServiceIds || []),
        ].filter(Boolean) as string[]
      )
    );
    if (linkedServiceIds.length > 0) {
      try {
        const chargesSnap = await getDocs(collection(db, 'workspaces', charge.workspaceId, 'charges'));
        for (const srvId of linkedServiceIds) {
          const srvSnap = await getDoc(doc(db, 'workspaces', charge.workspaceId, 'services', srvId));
          if (srvSnap.exists()) {
            const srv = srvSnap.data() as Service;
            const allClientCharges = chargesSnap.docs
              .map((d) => (d.id === charge.id ? voidedCharge : (d.data() as Charge)))
              .filter((c) => c.clientId === srv.clientId);
            batch.set(
              doc(db, 'workspaces', charge.workspaceId, 'portal_service_pricing', srv.id),
              buildPortalServicePricingProjection({
                service: srv,
                charges: allClientCharges,
                referenceDateISO: nowISO.slice(0, 10),
                nowISO,
              })
            );
          }
        }
      } catch {
        // Ignore if service lookup fails
      }
    }
    const voidNotif = buildPortalNotificationRecord({
      workspaceId: charge.workspaceId,
      recipientScope: 'client',
      clientId: charge.clientId,
      targetClientRole: 'client_admin',
      category: 'billing',
      dedupeKey: `charge_voided:${charge.id}:${nowISO}`,
      eventType: 'billing.charge_voided',
      title: `Charge Voided · ${charge.description}`,
      summary: `Charge "${charge.description}" (${formatMoneyMinor(charge.amountMinor, charge.currency)}) has been voided.`,
      entityType: 'charge',
      entityId: charge.id,
      actorUid,
      actorName,
      nowISO,
    });
    batch.set(
      doc(db, 'workspaces', charge.workspaceId, 'portal_notifications', voidNotif.id),
      voidNotif
    );
    batch.set(doc(db, 'workspaces', charge.workspaceId, 'activities', act.id), act);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `workspaces/${charge.workspaceId}/charges/${charge.id}`
    );
  }
}

export async function recordPaymentForCharge(params: {
  charge: Charge;
  actorUid: string;
  actorName: string;
  amountMinor: number;
  paymentDate: string;
  method: PaymentMethod;
  reference: string;
  notes: string;
  isCorrection?: boolean;
}): Promise<Payment> {
  const {
    charge,
    actorUid,
    actorName,
    amountMinor,
    paymentDate,
    method,
    reference,
    notes,
    isCorrection = false,
  } = params;

  const validation = validatePaymentAllocation(
    charge,
    amountMinor,
    charge.currency,
    isCorrection
  );
  if (!validation.valid) {
    throw new Error(validation.error || 'Invalid payment allocation.');
  }

  const nowISO = new Date().toISOString();
  const paymentId = generateSafeId('pay');
  const payment: Payment = {
    id: paymentId,
    workspaceId: charge.workspaceId,
    clientId: charge.clientId,
    chargeId: charge.id,
    amountMinor,
    currency: charge.currency,
    paymentDate: paymentDate.slice(0, 20),
    method,
    reference: reference.trim().slice(0, 160),
    notes: notes.trim().slice(0, 1000),
    isCorrection,
    isDemo: charge.isDemo,
    createdBy: actorUid,
    createdAt: nowISO,
  };

  const act = buildActivityDoc({
    workspaceId: charge.workspaceId,
    actorUid,
    actorName,
    eventType: isCorrection ? 'payment.corrected' : 'payment.recorded',
    entityType: 'payment',
    entityId: paymentId,
    clientId: charge.clientId,
    summary: `${isCorrection ? 'Recorded payment adjustment' : 'Recorded payment'} of ${formatMoneyMinor(
      amountMinor,
      charge.currency
    )} for "${charge.description}". Remaining: ${formatMoneyMinor(
      validation.nextRemainingMinor,
      charge.currency
    )}.`,
    isDemo: charge.isDemo,
    nowISO,
  });

  try {
    const updatedCharge: Charge = {
      ...charge,
      paidMinor: validation.nextPaidMinor,
      remainingMinor: validation.nextRemainingMinor,
      updatedAt: nowISO,
    };
    const batch = writeBatch(db);
    batch.set(doc(db, 'workspaces', charge.workspaceId, 'payments', paymentId), payment);
    batch.set(
      doc(db, 'workspaces', charge.workspaceId, 'portal_payments', paymentId),
      buildPortalPaymentProjection(payment)
    );
    batch.update(doc(db, 'workspaces', charge.workspaceId, 'charges', charge.id), {
      paidMinor: validation.nextPaidMinor,
      remainingMinor: validation.nextRemainingMinor,
      updatedAt: nowISO,
    });
    batch.set(
      doc(db, 'workspaces', charge.workspaceId, 'portal_charges', charge.id),
      buildPortalChargeProjection(updatedCharge, nowISO)
    );
    const linkedServiceIds = Array.from(
      new Set(
        [
          charge.serviceId,
          charge.sourceType === 'service_renewal' || charge.sourceType === 'service_one_time'
            ? charge.sourceId
            : '',
          ...(charge.coveredServiceIds || []),
        ].filter(Boolean) as string[]
      )
    );
    if (linkedServiceIds.length > 0) {
      try {
        const chargesSnap = await getDocs(collection(db, 'workspaces', charge.workspaceId, 'charges'));
        for (const srvId of linkedServiceIds) {
          const srvSnap = await getDoc(doc(db, 'workspaces', charge.workspaceId, 'services', srvId));
          if (srvSnap.exists()) {
            const srv = srvSnap.data() as Service;
            const allClientCharges = chargesSnap.docs
              .map((d) => (d.id === charge.id ? updatedCharge : (d.data() as Charge)))
              .filter((c) => c.clientId === srv.clientId);
            if (!allClientCharges.some((c) => c.id === updatedCharge.id)) {
              allClientCharges.push(updatedCharge);
            }
            batch.set(
              doc(db, 'workspaces', charge.workspaceId, 'portal_service_pricing', srv.id),
              buildPortalServicePricingProjection({
                service: srv,
                charges: allClientCharges,
                referenceDateISO: nowISO.slice(0, 10),
                nowISO,
              })
            );
          }
        }
      } catch {
        // Ignore if service lookup fails
      }
    }
    const payNotif = buildPortalNotificationRecord({
      workspaceId: charge.workspaceId,
      recipientScope: 'client',
      clientId: charge.clientId,
      targetClientRole: 'client_admin',
      category: 'billing',
      dedupeKey: `payment_recorded:${paymentId}`,
      eventType: 'billing.payment_recorded',
      title: `${isCorrection ? 'Payment Adjustment' : 'Payment Recorded'} · ${formatMoneyMinor(amountMinor, charge.currency)}`,
      summary: `Recorded ${formatMoneyMinor(amountMinor, charge.currency)} for "${charge.description}". Remaining balance: ${formatMoneyMinor(validation.nextRemainingMinor, charge.currency)}.`,
      entityType: 'payment',
      entityId: paymentId,
      relatedEntityId: charge.id,
      actorUid,
      actorName,
      nowISO,
    });
    batch.set(
      doc(db, 'workspaces', charge.workspaceId, 'portal_notifications', payNotif.id),
      payNotif
    );
    batch.set(doc(db, 'workspaces', charge.workspaceId, 'activities', act.id), act);
    await batch.commit();
    return payment;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.CREATE,
      `workspaces/${charge.workspaceId}/payments/${paymentId}`
    );
  }
}

export async function saveTaskRecord(params: {
  workspaceId: string;
  actorUid: string;
  actorName: string;
  existingTask?: Task;
  data: Pick<
    Task,
    | 'clientId'
    | 'projectId'
    | 'websiteId'
    | 'serviceId'
    | 'title'
    | 'description'
    | 'dueDate'
    | 'priority'
    | 'assigneeName'
    | 'status'
    | 'billingClassification'
    | 'timeSpentMinutes'
  > & {
    assigneeUid?: string;
  };
}): Promise<Task> {
  const { workspaceId, actorUid, actorName, existingTask, data } = params;
  const nowISO = new Date().toISOString();
  const taskId = existingTask?.id || generateSafeId('tsk');
  const cleanAssigneeUid = (data.assigneeUid ?? existingTask?.assigneeUid ?? '').trim().slice(0, 128);

  const task: Task = {
    id: taskId,
    workspaceId,
    clientId: (data.clientId || '').slice(0, 128),
    projectId: (data.projectId || '').slice(0, 128),
    websiteId: (data.websiteId || '').slice(0, 128),
    serviceId: (data.serviceId || '').slice(0, 128),
    title: data.title.trim().slice(0, 200),
    description: data.description.trim().slice(0, 2000),
    dueDate: data.dueDate.slice(0, 20),
    priority: data.priority,
    assigneeName: data.assigneeName.trim().slice(0, 120),
    ...(cleanAssigneeUid ? { assigneeUid: cleanAssigneeUid } : {}),
    status: data.status,
    billingClassification: data.billingClassification,
    timeSpentMinutes: Math.max(0, Math.trunc(data.timeSpentMinutes || 0)),
    isDemo: existingTask?.isDemo ?? false,
    createdBy: existingTask?.createdBy || actorUid,
    createdAt: existingTask?.createdAt || nowISO,
    updatedAt: nowISO,
  };

  const act = buildActivityDoc({
    workspaceId,
    actorUid,
    actorName,
    eventType: existingTask ? 'task.updated' : 'task.created',
    entityType: 'task',
    entityId: taskId,
    clientId: task.clientId,
    summary: existingTask
      ? `Updated task "${task.title}" (${task.status}).`
      : `Created task "${task.title}".`,
    isDemo: task.isDemo,
    nowISO,
  });

  try {
    const batch = writeBatch(db);
    if (existingTask) {
      batch.update(doc(db, 'workspaces', workspaceId, 'tasks', taskId), {
        clientId: task.clientId,
        projectId: task.projectId,
        websiteId: task.websiteId,
        serviceId: task.serviceId,
        title: task.title,
        description: task.description,
        dueDate: task.dueDate,
        priority: task.priority,
        assigneeName: task.assigneeName,
        ...(cleanAssigneeUid ? { assigneeUid: cleanAssigneeUid } : {}),
        status: task.status,
        billingClassification: task.billingClassification,
        timeSpentMinutes: task.timeSpentMinutes,
        updatedAt: nowISO,
      });
    } else {
      batch.set(doc(db, 'workspaces', workspaceId, 'tasks', taskId), task);
    }

    if (cleanAssigneeUid && cleanAssigneeUid !== actorUid) {
      const isNewAssignment = !existingTask || existingTask.assigneeUid !== cleanAssigneeUid;
      const hasTaskChange =
        existingTask &&
        (existingTask.status !== task.status ||
          existingTask.priority !== task.priority ||
          existingTask.dueDate !== task.dueDate);

      if (isNewAssignment || hasTaskChange) {
        const taskNotif = buildPortalNotificationRecord({
          workspaceId,
          recipientScope: 'user',
          targetUserUid: cleanAssigneeUid,
          clientId: task.clientId,
          category: 'tasks',
          dedupeKey: isNewAssignment
            ? `task_assigned:${taskId}:${cleanAssigneeUid}:${nowISO}`
            : `task_updated:${taskId}:${task.status}:${task.priority}:${task.dueDate}:${nowISO}`,
          eventType: isNewAssignment ? 'task.assigned' : 'task.updated',
          title: isNewAssignment
            ? `Task Assigned · ${task.title}`
            : `Task Updated · ${task.title}`,
          summary: isNewAssignment
            ? `${actorName} assigned "${task.title}" to you${task.dueDate ? ` (due ${task.dueDate})` : ''}.`
            : `${actorName} updated "${task.title}" (${task.status.replace('_', ' ')} · ${task.priority}).`,
          entityType: 'task',
          entityId: taskId,
          actorUid,
          actorName,
          nowISO,
        });
        batch.set(
          doc(db, 'workspaces', workspaceId, 'portal_notifications', taskNotif.id),
          taskNotif
        );
      }
    }

    batch.set(doc(db, 'workspaces', workspaceId, 'activities', act.id), act);
    await batch.commit();
    return task;
  } catch (err) {
    handleFirestoreError(
      err,
      existingTask ? OperationType.UPDATE : OperationType.CREATE,
      `workspaces/${workspaceId}/tasks/${taskId}`
    );
  }
}

/**
 * Seeds owner-only labeled Demo Data into an empty workspace.
 * Strictly workspace-scoped and never mixed with real records.
 */
export async function seedDemoWorkspaceData(params: {
  workspace: Workspace;
  actorUid: string;
  actorName: string;
  existingClientCount: number;
}): Promise<void> {
  const { workspace, actorUid, actorName, existingClientCount } = params;
  if (existingClientCount > 0) {
    throw new Error(
      'Demo data can only be seeded into an empty workspace so it never mixes with real client records.'
    );
  }

  const todayISO = getTodayISO();
  const nowISO = new Date().toISOString();

  const projectStartDate = addCalendarDays(todayISO, -20);
  const projectTargetDate = addCalendarDays(todayISO, 15);
  const hostingRenewalDate = addCalendarDays(todayISO, 10);
  const hostingStartDate = addCalendarDays(hostingRenewalDate, -365);
  const domainRenewalDate = addCalendarDays(todayISO, 24);
  const domainStartDate = addCalendarDays(domainRenewalDate, -365);

  const clientId = 'demo_cli_kallisto';
  const projectId = 'demo_prj_kallisto_shop';
  const websiteId = 'demo_web_kallisto';
  const hostingServiceId = 'demo_srv_hosting_support';
  const domainServiceId = 'demo_srv_domain_gr';
  const projectChargeId = 'demo_chg_project_start';
  const renewalChargeId = 'demo_chg_hosting_upcoming';
  const depositPaymentId = 'demo_pay_project_deposit';
  const initialRenewalId = 'demo_ren_hosting_initial';
  const taskId1 = 'demo_tsk_checkout_qa';
  const taskId2 = 'demo_tsk_shipping_rates';

  const client: Client = {
    id: clientId,
    workspaceId: workspace.id,
    name: 'Kallisto Ceramics Athens (Καλλιστώ Κεραμικά)',
    contactName: 'Eleni Papadopoulou (Ελένη Παπαδοπούλου)',
    email: 'eleni@kallistoceramics.gr',
    phone: '+30 210 321 9840',
    billingAddress: 'Αιόλου 48, Αθήνα 105 60, Ελλάδα',
    taxId: 'EL099482173',
    notes: '[DEMO] Contemporary handmade stoneware studio in central Athens.',
    status: 'active',
    isDemo: true,
    createdBy: actorUid,
    createdAt: nowISO,
    updatedAt: nowISO,
  };

  const checklist = createDefaultDeliveryChecklist('ecommerce').map((item, idx) => ({
    ...item,
    completed: idx < 3,
  }));

  const project: Project = {
    id: projectId,
    workspaceId: workspace.id,
    clientId,
    name: 'Kallisto Bilingual E-Commerce Store',
    description:
      'Custom storefront with bilingual Greek/English catalog, DHL Express international shipping calculator, and MyDATA receipt bridge.',
    projectType: 'ecommerce',
    status: 'awaiting_client',
    agreedFeeMinor: 200000, // €2,000.00
    currency: 'EUR',
    startDate: projectStartDate,
    targetDate: projectTargetDate,
    websiteId,
    initialChargeId: projectChargeId,
    notes: 'Awaiting final photography for the Autumn/Winter ceramic collection.',
    checklist,
    isDemo: true,
    createdBy: actorUid,
    createdAt: nowISO,
    updatedAt: nowISO,
  };

  const website: Website = {
    id: websiteId,
    workspaceId: workspace.id,
    clientId,
    assetType: 'ecommerce_store',
    name: 'Kallisto Ceramics Online Shop',
    url: 'https://kallistoceramics.gr',
    platform: 'Shopify Plus / Custom Hydrogen',
    hostingProvider: 'Cloudflare & Hetzner EU',
    registrar: 'Papaki (.gr Registry)',
    status: 'live',
    ownershipBilling: 'studio_managed',
    credentialRef: '1Password://Rainbyte-Vault/Kallisto-Ceramics-Production',
    notes: 'Managed DNS on Cloudflare. Never store raw credentials here.',
    isDemo: true,
    createdBy: actorUid,
    createdAt: nowISO,
    updatedAt: nowISO,
  };

  const hostingService: Service = {
    id: hostingServiceId,
    workspaceId: workspace.id,
    clientId,
    websiteId,
    name: 'Annual Managed Hosting & Studio Support Plan',
    category: 'hosting',
    sellingPriceMinor: 30000, // €300.00
    directCostMinor: 7200, // €72.00 direct provider cost estimate
    currency: 'EUR',
    billingInterval: 'annual',
    startDate: hostingStartDate,
    coverageStartDate: hostingStartDate,
    coverageEndDate: hostingRenewalDate,
    nextRenewalDate: hostingRenewalDate,
    paymentDueDate: hostingRenewalDate,
    provider: 'Hetzner Cloud EU (Falkenstein)',
    providerRenewalDate: addCalendarDays(hostingRenewalDate, 2),
    providerAutoRenew: true,
    status: 'active',
    notes: 'Includes daily off-site backups, security updates, and up to 4h/year content support.',
    isDemo: true,
    createdBy: actorUid,
    createdAt: nowISO,
    updatedAt: nowISO,
  };

  const domainService: Service = {
    id: domainServiceId,
    workspaceId: workspace.id,
    clientId,
    websiteId,
    name: 'kallistoceramics.gr — Domain Registration (.gr)',
    category: 'domain',
    sellingPriceMinor: 2500, // €25.00
    directCostMinor: 1350, // €13.50 registry cost
    currency: 'EUR',
    billingInterval: 'annual',
    startDate: domainStartDate,
    coverageStartDate: domainStartDate,
    coverageEndDate: domainRenewalDate,
    nextRenewalDate: domainRenewalDate,
    paymentDueDate: domainRenewalDate,
    provider: 'Papaki Domain Registrar',
    providerRenewalDate: domainRenewalDate,
    providerAutoRenew: true,
    status: 'active',
    notes: 'Greek ccTLD domain registration managed by studio.',
    isDemo: true,
    createdBy: actorUid,
    createdAt: nowISO,
    updatedAt: nowISO,
  };

  // €2,000.00 one-time project charge at project start, partially paid (€1,200.00 paid, €800.00 remaining)
  const projectCharge: Charge = {
    id: projectChargeId,
    workspaceId: workspace.id,
    clientId,
    sourceType: 'project',
    sourceId: projectId,
    description: 'Kallisto Bilingual E-Commerce Store — One-time project fee',
    issueDate: projectStartDate,
    dueDate: addCalendarDays(todayISO, 5),
    currency: 'EUR',
    amountMinor: 200000, // €2,000.00
    paidMinor: 120000, // €1,200.00
    remainingMinor: 80000, // €800.00 remaining
    isVoid: false,
    voidReason: '',
    externalInvoiceRef: 'RB-2026-041',
    isDemo: true,
    createdBy: actorUid,
    createdAt: nowISO,
    updatedAt: nowISO,
  };

  // Payment received this month (€1,200.00 initial 60% deposit)
  const depositPayment: Payment = {
    id: depositPaymentId,
    workspaceId: workspace.id,
    clientId,
    chargeId: projectChargeId,
    amountMinor: 120000,
    currency: 'EUR',
    paymentDate: todayISO,
    method: 'bank_transfer',
    reference: 'ALPHA-BNK-994021',
    notes: '60% project kickoff deposit received via Alpha Bank SEPA transfer.',
    isCorrection: false,
    isDemo: true,
    createdBy: actorUid,
    createdAt: nowISO,
  };

  // Historical renewal snapshot for the initial hosting year
  const initialRenewal: RenewalRecord = {
    id: initialRenewalId,
    workspaceId: workspace.id,
    serviceId: hostingServiceId,
    clientId,
    periodKey: `${hostingServiceId}_${hostingStartDate}_${hostingRenewalDate}`,
    coverageStart: hostingStartDate,
    coverageEnd: hostingRenewalDate,
    sellingPriceMinor: 30000,
    directCostMinor: 7200,
    currency: 'EUR',
    chargeId: renewalChargeId,
    outcome: 'renewed',
    notes: 'Initial annual hosting & support coverage period.',
    isDemo: true,
    createdBy: actorUid,
    createdAt: nowISO,
  };

  // Upcoming renewal charge (€300.00 unpaid, due on renewal date)
  const renewalCharge: Charge = {
    id: renewalChargeId,
    workspaceId: workspace.id,
    clientId,
    sourceType: 'service_renewal',
    sourceId: hostingServiceId,
    description: 'Annual Managed Hosting & Studio Support Plan (Upcoming Renewal)',
    issueDate: todayISO,
    dueDate: hostingRenewalDate,
    currency: 'EUR',
    amountMinor: 30000,
    paidMinor: 0,
    remainingMinor: 30000,
    isVoid: false,
    voidReason: '',
    externalInvoiceRef: 'RB-2026-048',
    isDemo: true,
    createdBy: actorUid,
    createdAt: nowISO,
    updatedAt: nowISO,
  };

  const task1: Task = {
    id: taskId1,
    workspaceId: workspace.id,
    clientId,
    projectId,
    websiteId,
    serviceId: '',
    title: 'Review client product descriptions (EL/EN) and import SKU prices',
    description: 'Import 42 stoneware SKUs and verify Greek VAT 24% display at checkout.',
    dueDate: addCalendarDays(todayISO, 3),
    priority: 'high',
    assigneeName: actorName,
    status: 'in_progress',
    billingClassification: 'standard',
    timeSpentMinutes: 95,
    isDemo: true,
    createdBy: actorUid,
    createdAt: nowISO,
    updatedAt: nowISO,
  };

  const task2: Task = {
    id: taskId2,
    workspaceId: workspace.id,
    clientId,
    projectId: '',
    websiteId,
    serviceId: hostingServiceId,
    title: 'Configure seasonal wholesale lookbook PDF download landing page',
    description: 'Requested as an extra landing template outside standard maintenance scope.',
    dueDate: addCalendarDays(todayISO, 6),
    priority: 'medium',
    assigneeName: actorName,
    status: 'todo',
    billingClassification: 'billable_extra',
    timeSpentMinutes: 60,
    isDemo: true,
    createdBy: actorUid,
    createdAt: nowISO,
    updatedAt: nowISO,
  };

  const demoTemplateId = 'demo_tpl_ecommerce_care';
  const demoQuoteId = 'demo_quo_kallisto_v1';

  const demoTemplateItems: QuoteLineItem[] = [
    normalizeQuoteLineItem({
      id: 'demo_li_store_build',
      itemType: 'one_time',
      description: 'Bilingual E-Commerce Store Design & Development (EL/EN)',
      quantity: 1,
      unitPriceMinor: 200000,
      lineTotalMinor: 200000,
    }),
    normalizeQuoteLineItem({
      id: 'demo_li_annual_care',
      itemType: 'recurring',
      description: 'Annual Managed Hosting & Studio Support Plan',
      quantity: 1,
      unitPriceMinor: 30000,
      lineTotalMinor: 30000,
      billingInterval: 'annual',
      serviceCategory: 'hosting',
      startConditionNote: 'Starts upon storefront production launch.',
    }),
    normalizeQuoteLineItem({
      id: 'demo_li_domain_gr',
      itemType: 'recurring',
      description: 'Greek ccTLD (.gr) Domain Registration & DNS Management',
      quantity: 1,
      unitPriceMinor: 2500,
      lineTotalMinor: 2500,
      billingInterval: 'annual',
      serviceCategory: 'domain',
      startConditionNote: 'Annual registry renewal.',
    }),
  ];

  const demoTemplate: PackageTemplate = {
    id: demoTemplateId,
    workspaceId: workspace.id,
    name: 'E-Commerce Store & Annual Care [DEMO]',
    description:
      '[DEMO] Standard studio package combining a custom bilingual storefront build with managed EU hosting and .gr domain care.',
    currency: 'EUR',
    defaultLineItems: demoTemplateItems,
    defaultScopeAndDeliverables:
      '• Custom responsive storefront design (Light & Dark ready)\n• Bilingual Greek & English catalog structure (up to 50 initial SKUs)\n• Checkout, shipping zones, and MyDATA bridge configuration\n• Technical SEO, sitemap.xml, and OpenGraph setup',
    defaultExclusions:
      '• Studio product photography and copywriting translation fees\n• Paid third-party ERP connectors or custom font licenses',
    defaultPaymentTerms:
      '60% kickoff deposit upon acceptance; 40% upon staging sign-off prior to live DNS cutover.',
    defaultRecurringStartConditions:
      'Annual hosting and support coverage begins on production launch and is confirmed before activation.',
    defaultTaxHandlingStatement: 'Prices exclude applicable VAT (24%).',
    defaultValidityDays: 30,
    status: 'active',
    isDemo: true,
    createdBy: actorUid,
    createdAt: nowISO,
    updatedAt: nowISO,
  };

  const demoQuoteTotals = computeQuoteTotals(demoTemplateItems);
  const demoQuote: Quote = {
    id: demoQuoteId,
    workspaceId: workspace.id,
    quoteNumber: `Q-${todayISO.slice(0, 4)}-001`,
    rootQuoteId: demoQuoteId,
    revisionNumber: 1,
    isCurrentRevision: true,
    previousRevisionQuoteId: '',
    supersededByQuoteId: '',
    clientId,
    title: 'Kallisto Bilingual E-Commerce Store & Annual Care',
    currency: 'EUR',
    issueDate: projectStartDate,
    validUntilDate: addCalendarDays(projectStartDate, 30),
    status: 'accepted',
    lineItems: demoTemplateItems,
    ...demoQuoteTotals,
    scopeAndDeliverables: demoTemplate.defaultScopeAndDeliverables,
    exclusions: demoTemplate.defaultExclusions,
    paymentTerms: demoTemplate.defaultPaymentTerms,
    recurringStartConditions: demoTemplate.defaultRecurringStartConditions,
    taxHandlingStatement: demoTemplate.defaultTaxHandlingStatement,
    clientFacingNotes:
      'Thank you for choosing our studio for the Kallisto Ceramics online storefront.',
    internalNotes: '[DEMO] Internal margin note: estimated 32 engineering hours for custom storefront.',
    issuerSnapshot: {
      name: workspace.name,
      logoText: workspace.logoText,
      contactEmail: workspace.contactEmail,
      contactPhone: workspace.contactPhone,
      billingAddress: workspace.billingAddress,
      taxId: workspace.taxId,
    },
    clientSnapshot: {
      id: client.id,
      name: client.name,
      contactName: client.contactName,
      email: client.email,
      phone: client.phone,
      billingAddress: client.billingAddress,
      taxId: client.taxId,
    },
    sentAt: nowISO,
    sentBy: actorUid,
    decisionAt: nowISO,
    decisionDate: projectStartDate,
    decisionBy: actorUid,
    decisionByName: actorName,
    decisionReference: 'Accepted via signed PDF email confirmation from Eleni Papadopoulou',
    conversion: {
      convertedAt: nowISO,
      convertedBy: actorUid,
      convertedByName: actorName,
      projectId,
      projectMode: 'linked',
      serviceIds: [hostingServiceId, domainServiceId],
      initialChargeId: projectChargeId,
    },
    isDemo: true,
    createdBy: actorUid,
    updatedBy: actorUid,
    createdAt: nowISO,
    updatedAt: nowISO,
  };

  const demoSupplierHostingId = 'demo_sup_hetzner_eu';
  const demoSupplierRegistrarId = 'demo_sup_papaki_gr';
  const demoScheduleId = 'demo_sch_hetzner_cluster';
  const demoExpenseId = 'demo_exp_hetzner_annual';
  const demoExpensePaymentId = 'demo_exppay_hetzner_partial';

  const demoSupplierHosting: Supplier = {
    id: demoSupplierHostingId,
    workspaceId: workspace.id,
    name: 'Hetzner Online GmbH [DEMO]',
    category: 'hosting',
    contactEmail: 'billing@hetzner.example.com',
    website: 'https://www.hetzner.com',
    billingDetails: 'SEPA Direct Debit / EU VAT DE812808713 (Falkenstein DC)',
    notes: '[DEMO] Primary managed cloud cluster provider for studio-hosted client storefronts.',
    status: 'active',
    isDemo: true,
    createdBy: actorUid,
    createdAt: nowISO,
    updatedAt: nowISO,
  };

  const demoSupplierRegistrar: Supplier = {
    id: demoSupplierRegistrarId,
    workspaceId: workspace.id,
    name: 'Papaki Domain Registrar [DEMO]',
    category: 'registrar',
    contactEmail: 'support@papaki.example.gr',
    website: 'https://www.papaki.com',
    billingDetails: 'Greek VAT Invoice (myDATA) — Prepaid domain reseller account',
    notes: '[DEMO] Accredited .gr and .eu domain registrar.',
    status: 'active',
    isDemo: true,
    createdBy: actorUid,
    createdAt: nowISO,
    updatedAt: nowISO,
  };

  const demoSchedule: RecurringExpenseSchedule = {
    id: demoScheduleId,
    workspaceId: workspace.id,
    supplierId: demoSupplierHostingId,
    description: 'Managed EU Cloud Server Node & Automated Backups [DEMO]',
    category: 'hosting',
    currency: 'EUR',
    expectedAmountMinor: 14400, // €144.00/yr studio server node cost
    billingInterval: 'annual',
    nextRenewalDate: addCalendarDays(todayISO, 14),
    providerAutoRenew: true,
    reminderLeadDays: 30,
    status: 'active',
    linkedAssetIds: [websiteId],
    linkedServiceIds: [hostingServiceId, domainServiceId],
    notes:
      '[DEMO] Shared production cloud node supporting client storefront and managed services.',
    isDemo: true,
    createdBy: actorUid,
    updatedBy: actorUid,
    createdAt: nowISO,
    updatedAt: nowISO,
  };

  const demoExpense: Expense = {
    id: demoExpenseId,
    workspaceId: workspace.id,
    supplierId: demoSupplierHostingId,
    description: 'Hetzner Cloud EU Production Node & Snapshot Storage [DEMO]',
    category: 'hosting',
    currency: 'EUR',
    amountMinor: 14400, // €144.00
    paidMinor: 7200, // €72.00 paid
    remainingMinor: 7200, // €72.00 remaining
    issueDate: projectStartDate,
    dueDate: addCalendarDays(todayISO, 7),
    coverageStartDate: hostingStartDate,
    coverageEndDate: hostingRenewalDate,
    supplierInvoiceRef: 'HTZ-2026-88412',
    notes: '[DEMO] Shared infrastructure expense linked to storefront asset and hosting service.',
    scheduleId: demoScheduleId,
    schedulePeriodKey: computeExpenseSchedulePeriodKey(
      demoScheduleId,
      hostingStartDate,
      hostingRenewalDate
    ),
    linkedAssetIds: [websiteId],
    linkedServiceIds: [hostingServiceId, domainServiceId],
    status: 'active',
    voidReason: '',
    isDemo: true,
    createdBy: actorUid,
    updatedBy: actorUid,
    createdAt: nowISO,
    updatedAt: nowISO,
  };

  const demoExpensePayment: ExpensePayment = {
    id: demoExpensePaymentId,
    workspaceId: workspace.id,
    expenseId: demoExpenseId,
    supplierId: demoSupplierHostingId,
    amountMinor: 7200,
    currency: 'EUR',
    paymentDate: todayISO,
    method: 'card',
    reference: 'VISA-STUDIO-4419',
    notes: '[DEMO] Initial 50% supplier settlement.',
    isCorrection: false,
    isDemo: true,
    createdBy: actorUid,
    createdAt: nowISO,
  };

  const act = buildActivityDoc({
    workspaceId: workspace.id,
    actorUid,
    actorName,
    eventType: 'workspace.demo_seeded',
    entityType: 'workspace',
    entityId: workspace.id,
    clientId,
    summary:
      'Loaded labeled Demo Data (Kallisto Ceramics client, Q-2026-001 quote, €2,000 e-commerce project, €1,200 partial client payment, €300 hosting & €25 domain services, plus Hetzner & Papaki demo suppliers and expenses).',
    isDemo: true,
    nowISO,
  });

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'workspaces', workspace.id, 'clients', client.id), client);
    batch.set(
      doc(db, 'workspaces', workspace.id, 'package_templates', demoTemplate.id),
      demoTemplate
    );
    batch.set(doc(db, 'workspaces', workspace.id, 'quotes', demoQuote.id), demoQuote);
    batch.set(doc(db, 'workspaces', workspace.id, 'websites', website.id), website);
    batch.set(doc(db, 'workspaces', workspace.id, 'projects', project.id), project);
    batch.set(
      doc(db, 'workspaces', workspace.id, 'services', hostingService.id),
      hostingService
    );
    batch.set(doc(db, 'workspaces', workspace.id, 'services', domainService.id), domainService);
    batch.set(doc(db, 'workspaces', workspace.id, 'charges', projectCharge.id), projectCharge);
    batch.set(doc(db, 'workspaces', workspace.id, 'charges', renewalCharge.id), renewalCharge);
    batch.set(doc(db, 'workspaces', workspace.id, 'payments', depositPayment.id), depositPayment);
    batch.set(
      doc(db, 'workspaces', workspace.id, 'renewals', initialRenewal.id),
      initialRenewal
    );
    batch.set(
      doc(db, 'workspaces', workspace.id, 'suppliers', demoSupplierHosting.id),
      demoSupplierHosting
    );
    batch.set(
      doc(db, 'workspaces', workspace.id, 'suppliers', demoSupplierRegistrar.id),
      demoSupplierRegistrar
    );
    batch.set(
      doc(db, 'workspaces', workspace.id, 'recurring_expense_schedules', demoSchedule.id),
      demoSchedule
    );
    batch.set(doc(db, 'workspaces', workspace.id, 'expenses', demoExpense.id), demoExpense);
    batch.set(
      doc(db, 'workspaces', workspace.id, 'expense_payments', demoExpensePayment.id),
      demoExpensePayment
    );
    batch.set(doc(db, 'workspaces', workspace.id, 'tasks', task1.id), task1);
    batch.set(doc(db, 'workspaces', workspace.id, 'tasks', task2.id), task2);
    batch.set(doc(db, 'workspaces', workspace.id, 'activities', act.id), act);
    batch.update(doc(db, 'workspaces', workspace.id), {
      hasDemoData: true,
      updatedAt: nowISO,
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `workspaces/${workspace.id}/demo_seed`);
  }
}

/**
 * Removes all records marked `isDemo: true` from the workspace.
 * Owner-only action.
 */
export async function clearDemoWorkspaceData(params: {
  workspace: Workspace;
  actorUid: string;
  actorName: string;
}): Promise<void> {
  const { workspace, actorUid, actorName } = params;
  const subcollections = [
    'clients',
    'quotes',
    'package_templates',
    'projects',
    'websites',
    'service_catalog',
    'services',
    'renewals',
    'charges',
    'payments',
    'suppliers',
    'expenses',
    'expense_payments',
    'recurring_expense_schedules',
    'tasks',
    'activities',
  ];

  try {
    const batch = writeBatch(db);
    for (const sub of subcollections) {
      const snap = await getDocs(collection(db, 'workspaces', workspace.id, sub));
      snap.docs.forEach((d) => {
        if (d.data().isDemo === true) {
          batch.delete(d.ref);
        }
      });
    }
    const nowISO = new Date().toISOString();
    const act = buildActivityDoc({
      workspaceId: workspace.id,
      actorUid,
      actorName,
      eventType: 'workspace.demo_cleared',
      entityType: 'workspace',
      entityId: workspace.id,
      summary: 'Cleared all labeled demo data records from workspace.',
      isDemo: false,
      nowISO,
    });
    batch.set(doc(db, 'workspaces', workspace.id, 'activities', act.id), act);
    batch.update(doc(db, 'workspaces', workspace.id), {
      hasDemoData: false,
      updatedAt: nowISO,
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `workspaces/${workspace.id}/demo_clear`);
  }
}

/**
 * Creates or updates a Draft Quote record.
 * Sent or accepted quotes cannot be edited via this method; use `createQuoteRevisionRecord` instead.
 */
export async function saveQuoteDraftRecord(params: {
  workspaceId: string;
  actorUid: string;
  actorName: string;
  existingQuotes: Quote[];
  existingQuote?: Quote;
  data: {
    clientId: string;
    title: string;
    currency: CurrencyCode;
    issueDate: string;
    validUntilDate: string;
    lineItems: QuoteLineItem[];
    scopeAndDeliverables: string;
    exclusions: string;
    paymentTerms: string;
    recurringStartConditions: string;
    taxHandlingStatement: string;
    clientFacingNotes: string;
    internalNotes: string;
    linkedProjectId?: string;
    linkedChangeRequestId?: string;
  };
}): Promise<Quote> {
  const { workspaceId, actorUid, actorName, existingQuotes, existingQuote, data } = params;
  if (existingQuote && existingQuote.status !== 'draft') {
    throw new Error(
      'Sent or decided quotes are frozen for historical integrity. Create a new revision instead.'
    );
  }

  const nowISO = new Date().toISOString();
  const quoteId = existingQuote?.id || generateSafeId('quo');
  const year = parseInt((data.issueDate || getTodayISO()).slice(0, 4), 10) || new Date().getFullYear();
  const quoteNumber =
    existingQuote?.quoteNumber || generateNextQuoteNumber(existingQuotes, year);

  const normalizedItems = data.lineItems.map((item, idx) =>
    normalizeQuoteLineItem({
      ...item,
      id: item.id || `li_${idx + 1}`,
    })
  );
  const totals = computeQuoteTotals(normalizedItems);

  const linkedProjectId = (
    data.linkedProjectId !== undefined
      ? data.linkedProjectId
      : existingQuote?.linkedProjectId || ''
  )
    .trim()
    .slice(0, 128);
  const linkedChangeRequestId = (
    data.linkedChangeRequestId !== undefined
      ? data.linkedChangeRequestId
      : existingQuote?.linkedChangeRequestId || ''
  )
    .trim()
    .slice(0, 128);

  const quote: Quote = {
    id: quoteId,
    workspaceId,
    quoteNumber: quoteNumber.slice(0, 40),
    rootQuoteId: existingQuote?.rootQuoteId || quoteId,
    revisionNumber: existingQuote?.revisionNumber || 1,
    isCurrentRevision: existingQuote?.isCurrentRevision ?? true,
    previousRevisionQuoteId: existingQuote?.previousRevisionQuoteId || '',
    supersededByQuoteId: existingQuote?.supersededByQuoteId || '',
    clientId: data.clientId,
    ...(linkedProjectId ? { linkedProjectId } : {}),
    ...(linkedChangeRequestId ? { linkedChangeRequestId } : {}),
    title: data.title.trim().slice(0, 160),
    currency: data.currency,
    issueDate: data.issueDate.slice(0, 20),
    validUntilDate: data.validUntilDate.slice(0, 20),
    status: 'draft',
    lineItems: normalizedItems,
    ...totals,
    scopeAndDeliverables: data.scopeAndDeliverables.trim().slice(0, 4000),
    exclusions: data.exclusions.trim().slice(0, 3000),
    paymentTerms: data.paymentTerms.trim().slice(0, 2000),
    recurringStartConditions: data.recurringStartConditions.trim().slice(0, 2000),
    taxHandlingStatement: data.taxHandlingStatement.trim().slice(0, 300),
    clientFacingNotes: data.clientFacingNotes.trim().slice(0, 2000),
    internalNotes: data.internalNotes.trim().slice(0, 2000),
    issuerSnapshot: null,
    clientSnapshot: null,
    sentAt: '',
    sentBy: '',
    decisionAt: '',
    decisionDate: '',
    decisionBy: '',
    decisionByName: '',
    decisionReference: '',
    conversion: null,
    isDemo: existingQuote?.isDemo ?? false,
    createdBy: existingQuote?.createdBy || actorUid,
    updatedBy: actorUid,
    createdAt: existingQuote?.createdAt || nowISO,
    updatedAt: nowISO,
  };

  const act = buildActivityDoc({
    workspaceId,
    actorUid,
    actorName,
    eventType: existingQuote ? 'quote.draft_updated' : 'quote.draft_created',
    entityType: 'quote',
    entityId: quote.id,
    clientId: quote.clientId,
    summary: `${existingQuote ? 'Updated' : 'Created'} draft quote ${quote.quoteNumber}${
      quote.revisionNumber > 1 ? ` (Rev ${quote.revisionNumber})` : ''
    } — "${quote.title}".`,
    isDemo: quote.isDemo,
    nowISO,
  });

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'workspaces', workspaceId, 'quotes', quote.id), quote);
    if (linkedChangeRequestId) {
      batch.update(doc(db, 'workspaces', workspaceId, 'support_requests', linkedChangeRequestId), {
        linkedQuoteId: quote.id,
        linkedQuoteNumber: quote.quoteNumber,
        linkedQuoteRevisionNumber: quote.revisionNumber,
        scopeAssessment: 'additional_billable_work',
        updatedAt: nowISO,
      });
      batch.set(
        doc(db, 'workspaces', workspaceId, 'support_request_internal', linkedChangeRequestId),
        {
          id: linkedChangeRequestId,
          requestId: linkedChangeRequestId,
          workspaceId,
          clientId: quote.clientId,
          linkedQuoteId: quote.id,
          billingAssessment: 'additional_billable',
          updatedBy: actorUid,
          updatedAt: nowISO,
        },
        { merge: true }
      );
    }
    batch.set(doc(db, 'workspaces', workspaceId, 'activities', act.id), act);
    await batch.commit();
    return quote;
  } catch (err) {
    handleFirestoreError(
      err,
      existingQuote ? OperationType.UPDATE : OperationType.CREATE,
      `workspaces/${workspaceId}/quotes/${quote.id}`
    );
  }
}

/**
 * Updates internal-only studio notes on an already-sent or decided quote without mutating frozen client-facing fields.
 */
export async function updateQuoteInternalNotesRecord(params: {
  quote: Quote;
  internalNotes: string;
  actorUid: string;
}): Promise<void> {
  const { quote, internalNotes, actorUid } = params;
  const nowISO = new Date().toISOString();
  const path = `workspaces/${quote.workspaceId}/quotes/${quote.id}`;
  try {
    await updateDoc(doc(db, 'workspaces', quote.workspaceId, 'quotes', quote.id), {
      internalNotes: internalNotes.trim().slice(0, 2000),
      updatedBy: actorUid,
      updatedAt: nowISO,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

/**
 * Marks a draft quote as Sent and freezes its issuerSnapshot, clientSnapshot, and commercial terms.
 * Manual operational status change — never sends emails.
 */
export async function markQuoteAsSentRecord(params: {
  quote: Quote;
  workspace: Workspace;
  client: Client;
  actorUid: string;
  actorName: string;
}): Promise<Quote> {
  const { quote, workspace, client, actorUid, actorName } = params;
  const nowISO = new Date().toISOString();
  const sentQuote = createSentQuoteSnapshot({
    quote,
    workspace,
    client,
    actorUid,
    nowISO,
  });

  const act = buildActivityDoc({
    workspaceId: workspace.id,
    actorUid,
    actorName,
    eventType: 'quote.marked_sent',
    entityType: 'quote',
    entityId: sentQuote.id,
    clientId: sentQuote.clientId,
    summary: `Marked quote ${sentQuote.quoteNumber}${
      sentQuote.revisionNumber > 1 ? ` (Rev ${sentQuote.revisionNumber})` : ''
    } as sent for "${client.name}" (frozen snapshot captured).`,
    isDemo: sentQuote.isDemo,
    nowISO,
  });

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'workspaces', workspace.id, 'quotes', sentQuote.id), sentQuote);
    const portalQuote = buildPortalQuoteProjection(sentQuote, nowISO.slice(0, 10), nowISO);
    if (portalQuote) {
      batch.set(doc(db, 'workspaces', workspace.id, 'portal_quotes', sentQuote.id), portalQuote);
    }
    const quoteNotif = buildPortalNotificationRecord({
      workspaceId: workspace.id,
      recipientScope: 'client',
      clientId: sentQuote.clientId,
      targetClientRole: 'client_admin',
      category: 'quotes',
      dedupeKey: `quote_sent:${sentQuote.id}:${sentQuote.revisionNumber}`,
      eventType: 'quote.awaiting_decision',
      title: `Quote ${sentQuote.quoteNumber} Ready for Review`,
      summary: `Quote "${sentQuote.title}" (${sentQuote.quoteNumber}) has been sent for your review and decision.`,
      entityType: 'quote',
      entityId: sentQuote.id,
      actorUid,
      actorName,
      nowISO,
    });
    batch.set(
      doc(db, 'workspaces', workspace.id, 'portal_notifications', quoteNotif.id),
      quoteNotif
    );
    batch.set(doc(db, 'workspaces', workspace.id, 'activities', act.id), act);
    await batch.commit();
    return sentQuote;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `workspaces/${workspace.id}/quotes/${sentQuote.id}`
    );
  }
}

/**
 * Records client acceptance or rejection on a sent quote.
 * Manual operational status record with actor, timestamp, date, and optional reference note.
 */
export async function recordQuoteDecisionRecord(params: {
  quote: Quote;
  decision: 'accepted' | 'declined';
  actorUid: string;
  actorName: string;
  decisionDateISO: string;
  decisionReference: string;
  declineReasonCategory?: QuoteDeclineReasonCategory | '';
  declineReasonNotes?: string;
  workspaceTimezone?: string;
  existingNotifications?: PortalNotification[];
}): Promise<Quote> {
  const {
    quote,
    decision,
    actorUid,
    actorName,
    decisionDateISO,
    decisionReference,
    declineReasonCategory,
    declineReasonNotes,
    workspaceTimezone = 'Europe/Athens',
    existingNotifications = [],
  } = params;
  const nowISO = new Date().toISOString();
  const workspaceTodayISO = getWorkspaceTodayISO(workspaceTimezone);
  const updated = recordQuoteDecisionState({
    quote,
    decision,
    actorUid,
    actorName,
    decisionDateISO,
    decisionReference,
    declineReasonCategory,
    declineReasonNotes,
    referenceDateISO: workspaceTodayISO,
    nowISO,
  });

  const declineReasonLabel =
    decision === 'declined' && updated.declineReasonCategory
      ? formatQuoteDeclineReasonLabel(updated.declineReasonCategory)
      : '';

  const act = buildActivityDoc({
    workspaceId: quote.workspaceId,
    actorUid,
    actorName,
    eventType: decision === 'accepted' ? 'quote.accepted' : 'quote.declined',
    entityType: 'quote',
    entityId: quote.id,
    clientId: quote.clientId,
    summary: `Recorded ${decision} status for quote ${quote.quoteNumber}${
      quote.revisionNumber > 1 ? ` (Rev ${quote.revisionNumber})` : ''
    }${declineReasonLabel ? ` · Reason: ${declineReasonLabel}` : ''}${
      decisionReference.trim() ? ` (${decisionReference.trim()})` : ''
    }.`,
    isDemo: quote.isDemo,
    nowISO,
  });

  const obsoleteNotifIds = findObsoleteQuoteFollowUpNotificationIds({
    quote: updated,
    existingNotifications,
    workspaceTodayISO,
  });

  try {
    const batch = writeBatch(db);
    const quoteUpdatePayload: Record<string, unknown> = {
      status: updated.status,
      decisionAt: updated.decisionAt,
      decisionDate: updated.decisionDate,
      decisionBy: updated.decisionBy,
      decisionByName: updated.decisionByName,
      decisionReference: updated.decisionReference,
      updatedBy: actorUid,
      updatedAt: nowISO,
    };
    if (updated.declineReasonCategory !== undefined) {
      quoteUpdatePayload.declineReasonCategory = updated.declineReasonCategory;
    }
    if (updated.declineReasonNotes !== undefined) {
      quoteUpdatePayload.declineReasonNotes = updated.declineReasonNotes;
    }
    batch.update(
      doc(db, 'workspaces', quote.workspaceId, 'quotes', quote.id),
      quoteUpdatePayload
    );
    const portalQuote = buildPortalQuoteProjection(updated, workspaceTodayISO, nowISO);
    if (portalQuote) {
      batch.set(doc(db, 'workspaces', quote.workspaceId, 'portal_quotes', quote.id), portalQuote);
    }
    for (const notifId of obsoleteNotifIds) {
      batch.delete(doc(db, 'workspaces', quote.workspaceId, 'portal_notifications', notifId));
    }
    const decisionNotif = buildPortalNotificationRecord({
      workspaceId: quote.workspaceId,
      recipientScope: 'client',
      clientId: quote.clientId,
      targetClientRole: 'client_admin',
      category: 'quotes',
      dedupeKey: `quote_decision:${quote.id}:${decision}:${nowISO}`,
      eventType: decision === 'accepted' ? 'quote_accepted' : 'quote_declined',
      title: `Quote ${quote.quoteNumber} ${decision === 'accepted' ? 'Accepted' : 'Declined'}`,
      summary: `Quote "${quote.title}" (${quote.quoteNumber}) was marked as ${decision}.`,
      entityType: 'quote',
      entityId: quote.id,
      actorUid,
      actorName,
      nowISO,
    });
    batch.set(
      doc(db, 'workspaces', quote.workspaceId, 'portal_notifications', decisionNotif.id),
      decisionNotif
    );
    batch.set(doc(db, 'workspaces', quote.workspaceId, 'activities', act.id), act);
    await batch.commit();
    return updated;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `workspaces/${quote.workspaceId}/quotes/${quote.id}`
    );
  }
}

/**
 * Creates a new linked revision draft (`Rev N+1`) from a sent/declined/expired quote
 * and atomically marks the previous revision as superseded (`isCurrentRevision: false`).
 */
export async function createQuoteRevisionRecord(params: {
  sourceQuote: Quote;
  actorUid: string;
  actorName: string;
  issueDateISO?: string;
  validUntilDateISO?: string;
}): Promise<Quote> {
  const { sourceQuote, actorUid, actorName } = params;
  const todayISO = getTodayISO();
  const issueDateISO = params.issueDateISO || todayISO;
  const validUntilDateISO = params.validUntilDateISO || addCalendarDays(issueDateISO, 30);
  const nowISO = new Date().toISOString();
  const newQuoteId = generateSafeId('quo');

  const { revisionDraft: baseRevisionDraft, supersededSourceFields } = createQuoteRevisionDraft({
    sourceQuote,
    newQuoteId,
    actorUid,
    nowISO,
    issueDateISO,
    validUntilDateISO,
  });

  const revisionDraft: Quote = {
    ...baseRevisionDraft,
    ...(sourceQuote.linkedProjectId ? { linkedProjectId: sourceQuote.linkedProjectId } : {}),
    ...(sourceQuote.linkedChangeRequestId
      ? { linkedChangeRequestId: sourceQuote.linkedChangeRequestId }
      : {}),
  };

  const act = buildActivityDoc({
    workspaceId: sourceQuote.workspaceId,
    actorUid,
    actorName,
    eventType: 'quote.revision_created',
    entityType: 'quote',
    entityId: revisionDraft.id,
    clientId: revisionDraft.clientId,
    summary: `Created Revision ${revisionDraft.revisionNumber} draft for quote ${revisionDraft.quoteNumber} (superseded Rev ${sourceQuote.revisionNumber}).`,
    isDemo: revisionDraft.isDemo,
    nowISO,
  });

  try {
    const supersededQuote: Quote = {
      ...sourceQuote,
      ...supersededSourceFields,
    };
    const supersededPortalQuote = buildPortalQuoteProjection(
      supersededQuote,
      nowISO.slice(0, 10),
      nowISO
    );
    const batch = writeBatch(db);
    batch.update(
      doc(db, 'workspaces', sourceQuote.workspaceId, 'quotes', sourceQuote.id),
      supersededSourceFields
    );
    if (supersededPortalQuote) {
      batch.set(
        doc(db, 'workspaces', sourceQuote.workspaceId, 'portal_quotes', sourceQuote.id),
        supersededPortalQuote
      );
    }
    batch.set(
      doc(db, 'workspaces', sourceQuote.workspaceId, 'quotes', revisionDraft.id),
      revisionDraft
    );
    if (sourceQuote.linkedChangeRequestId) {
      batch.update(
        doc(
          db,
          'workspaces',
          sourceQuote.workspaceId,
          'support_requests',
          sourceQuote.linkedChangeRequestId
        ),
        {
          linkedQuoteId: revisionDraft.id,
          linkedQuoteNumber: revisionDraft.quoteNumber,
          linkedQuoteRevisionNumber: revisionDraft.revisionNumber,
          updatedAt: nowISO,
        }
      );
      batch.set(
        doc(
          db,
          'workspaces',
          sourceQuote.workspaceId,
          'support_request_internal',
          sourceQuote.linkedChangeRequestId
        ),
        {
          id: sourceQuote.linkedChangeRequestId,
          requestId: sourceQuote.linkedChangeRequestId,
          workspaceId: sourceQuote.workspaceId,
          clientId: sourceQuote.clientId,
          linkedQuoteId: revisionDraft.id,
          updatedBy: actorUid,
          updatedAt: nowISO,
        },
        { merge: true }
      );
    }
    batch.set(doc(db, 'workspaces', sourceQuote.workspaceId, 'activities', act.id), act);
    await batch.commit();
    return revisionDraft;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.CREATE,
      `workspaces/${sourceQuote.workspaceId}/quotes/${revisionDraft.id}`
    );
  }
}

/**
 * Duplicates any existing quote into a brand-new independent draft quote with a fresh quote number.
 */
export async function duplicateQuoteAsDraftRecord(params: {
  sourceQuote: Quote;
  existingQuotes: Quote[];
  actorUid: string;
  actorName: string;
}): Promise<Quote> {
  const { sourceQuote, existingQuotes, actorUid, actorName } = params;
  const todayISO = getTodayISO();
  const validUntilDate = addCalendarDays(todayISO, 30);
  const clonedItems = sourceQuote.lineItems.map((item, idx) =>
    normalizeQuoteLineItem({
      ...item,
      id: `li_dup_${idx + 1}`,
    })
  );

  return saveQuoteDraftRecord({
    workspaceId: sourceQuote.workspaceId,
    actorUid,
    actorName,
    existingQuotes,
    data: {
      clientId: sourceQuote.clientId,
      title: `${sourceQuote.title} (Copy)`.slice(0, 160),
      currency: sourceQuote.currency,
      issueDate: todayISO,
      validUntilDate,
      lineItems: clonedItems,
      scopeAndDeliverables: sourceQuote.scopeAndDeliverables,
      exclusions: sourceQuote.exclusions,
      paymentTerms: sourceQuote.paymentTerms,
      recurringStartConditions: sourceQuote.recurringStartConditions,
      taxHandlingStatement: sourceQuote.taxHandlingStatement,
      clientFacingNotes: sourceQuote.clientFacingNotes,
      internalNotes: sourceQuote.internalNotes,
    },
  });
}

/**
 * Deletes a draft quote. Sent or accepted quotes cannot be deleted by ordinary UI actions.
 */
export async function deleteDraftQuoteRecord(params: {
  quote: Quote;
  actorUid: string;
  actorName: string;
}): Promise<void> {
  const { quote, actorUid, actorName } = params;
  if (quote.status !== 'draft') {
    throw new Error('Only draft quotes can be deleted. Sent and accepted quotes are preserved.');
  }
  const nowISO = new Date().toISOString();
  const act = buildActivityDoc({
    workspaceId: quote.workspaceId,
    actorUid,
    actorName,
    eventType: 'quote.draft_deleted',
    entityType: 'quote',
    entityId: quote.id,
    clientId: quote.clientId,
    summary: `Deleted draft quote ${quote.quoteNumber}${
      quote.revisionNumber > 1 ? ` (Rev ${quote.revisionNumber})` : ''
    } — "${quote.title}".`,
    isDemo: quote.isDemo,
    nowISO,
  });

  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'workspaces', quote.workspaceId, 'quotes', quote.id));
    batch.set(doc(db, 'workspaces', quote.workspaceId, 'activities', act.id), act);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.DELETE,
      `workspaces/${quote.workspaceId}/quotes/${quote.id}`
    );
  }
}

/**
 * Executes an idempotent conversion of an accepted current quote into:
 * 1. A created or linked client Project.
 * 2. Proposed recurring Services (`status: 'proposed'`, unconfirmed activation dates, no renewal charges).
 * 3. An optional initial one-time Charge.
 * Never creates Digital Assets (`Website`).
 */
export async function executeQuoteConversionRecord(
  params: Omit<PrepareQuoteConversionParams, 'nowISO'>
): Promise<{
  conversionRecord: QuoteConversionRecord;
  createdProject: Project | null;
  createdServices: Service[];
  createdCharge: Charge | null;
  alreadyConverted: boolean;
}> {
  const nowISO = new Date().toISOString();
  const plan = prepareQuoteConversionPlan({
    ...params,
    nowISO,
  });

  if (plan.alreadyConverted) {
    return {
      conversionRecord: plan.conversionRecord,
      createdProject: null,
      createdServices: [],
      createdCharge: null,
      alreadyConverted: true,
    };
  }

  const wsId = params.quote.workspaceId;
  const act = buildActivityDoc({
    workspaceId: wsId,
    actorUid: params.actorUid,
    actorName: params.actorName,
    eventType: 'quote.converted',
    entityType: 'quote',
    entityId: params.quote.id,
    clientId: params.quote.clientId,
    summary: `Converted accepted quote ${params.quote.quoteNumber}${
      params.quote.revisionNumber > 1 ? ` (Rev ${params.quote.revisionNumber})` : ''
    } (${plan.projectToCreate ? '1 project created' : plan.resolvedProjectId ? '1 project linked' : 'no project'}, ${
      plan.servicesToCreate.length
    } proposed recurring service(s), ${plan.chargeToCreate ? '1 initial charge' : 'no initial charge'}).`,
    isDemo: params.quote.isDemo,
    nowISO,
  });

  try {
    const batch = writeBatch(db);
    if (plan.projectToCreate) {
      batch.set(
        doc(db, 'workspaces', wsId, 'projects', plan.projectToCreate.id),
        plan.projectToCreate
      );
    }
    if (plan.projectToUpdateInitialChargeId) {
      batch.update(
        doc(db, 'workspaces', wsId, 'projects', plan.projectToUpdateInitialChargeId.projectId),
        {
          initialChargeId: plan.projectToUpdateInitialChargeId.initialChargeId,
          updatedAt: nowISO,
        }
      );
    }
    for (const srv of plan.servicesToCreate) {
      batch.set(doc(db, 'workspaces', wsId, 'services', srv.id), srv);
      batch.set(
        doc(db, 'workspaces', wsId, 'portal_services', srv.id),
        buildPortalServiceProjection({ service: srv, nowISO })
      );
      batch.set(
        doc(db, 'workspaces', wsId, 'portal_service_pricing', srv.id),
        buildPortalServicePricingProjection({
          service: srv,
          charges: plan.chargeToCreate ? [plan.chargeToCreate] : [],
          referenceDateISO: nowISO.slice(0, 10),
          nowISO,
        })
      );
    }
    if (plan.chargeToCreate) {
      batch.set(
        doc(db, 'workspaces', wsId, 'charges', plan.chargeToCreate.id),
        plan.chargeToCreate
      );
      batch.set(
        doc(db, 'workspaces', wsId, 'portal_charges', plan.chargeToCreate.id),
        buildPortalChargeProjection(plan.chargeToCreate, nowISO)
      );
    } else if (plan.chargeToUpdateCoveredServiceIds) {
      batch.update(
        doc(db, 'workspaces', wsId, 'charges', plan.chargeToUpdateCoveredServiceIds.chargeId),
        {
          coveredServiceIds: plan.chargeToUpdateCoveredServiceIds.coveredServiceIds,
          updatedAt: nowISO,
        }
      );
    }
    batch.update(doc(db, 'workspaces', wsId, 'quotes', params.quote.id), {
      conversion: plan.conversionRecord,
      updatedBy: params.actorUid,
      updatedAt: nowISO,
    });
    batch.set(doc(db, 'workspaces', wsId, 'activities', act.id), act);
    await batch.commit();

    return {
      conversionRecord: plan.conversionRecord,
      createdProject: plan.projectToCreate,
      createdServices: plan.servicesToCreate,
      createdCharge: plan.chargeToCreate,
      alreadyConverted: false,
    };
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `workspaces/${wsId}/quotes/${params.quote.id}`
    );
  }
}

/**
 * Creates or updates a reusable workspace PackageTemplate.
 * Editing a template only affects future draft quotes to which it is applied.
 */
export async function savePackageTemplateRecord(params: {
  workspaceId: string;
  actorUid: string;
  actorName: string;
  existingTemplate?: PackageTemplate;
  data: {
    name: string;
    description: string;
    currency: CurrencyCode;
    defaultLineItems: QuoteLineItem[];
    defaultScopeAndDeliverables: string;
    defaultExclusions: string;
    defaultPaymentTerms: string;
    defaultRecurringStartConditions: string;
    defaultTaxHandlingStatement: string;
    defaultValidityDays: number;
    status: PackageTemplateStatus;
  };
}): Promise<PackageTemplate> {
  const { workspaceId, actorUid, actorName, existingTemplate, data } = params;
  const nowISO = new Date().toISOString();
  const templateId = existingTemplate?.id || generateSafeId('tpl');

  const normalizedItems = data.defaultLineItems.map((item, idx) =>
    normalizeQuoteLineItem({
      ...item,
      id: item.id || `tpl_li_${idx + 1}`,
    })
  );

  const template: PackageTemplate = {
    id: templateId,
    workspaceId,
    name: data.name.trim().slice(0, 160),
    description: data.description.trim().slice(0, 1000),
    currency: data.currency,
    defaultLineItems: normalizedItems,
    defaultScopeAndDeliverables: data.defaultScopeAndDeliverables.trim().slice(0, 4000),
    defaultExclusions: data.defaultExclusions.trim().slice(0, 3000),
    defaultPaymentTerms: data.defaultPaymentTerms.trim().slice(0, 2000),
    defaultRecurringStartConditions: data.defaultRecurringStartConditions.trim().slice(0, 2000),
    defaultTaxHandlingStatement: data.defaultTaxHandlingStatement.trim().slice(0, 300),
    defaultValidityDays: Math.min(365, Math.max(1, Math.trunc(data.defaultValidityDays || 30))),
    status: data.status,
    isDemo: existingTemplate?.isDemo ?? false,
    createdBy: existingTemplate?.createdBy || actorUid,
    createdAt: existingTemplate?.createdAt || nowISO,
    updatedAt: nowISO,
  };

  const act = buildActivityDoc({
    workspaceId,
    actorUid,
    actorName,
    eventType: existingTemplate ? 'package_template.updated' : 'package_template.created',
    entityType: 'package_template',
    entityId: template.id,
    summary: `${existingTemplate ? 'Updated' : 'Created'} package template "${template.name}" (${template.status}).`,
    isDemo: template.isDemo,
    nowISO,
  });

  try {
    const batch = writeBatch(db);
    if (existingTemplate) {
      batch.update(doc(db, 'workspaces', workspaceId, 'package_templates', template.id), {
        name: template.name,
        description: template.description,
        currency: template.currency,
        defaultLineItems: template.defaultLineItems,
        defaultScopeAndDeliverables: template.defaultScopeAndDeliverables,
        defaultExclusions: template.defaultExclusions,
        defaultPaymentTerms: template.defaultPaymentTerms,
        defaultRecurringStartConditions: template.defaultRecurringStartConditions,
        defaultTaxHandlingStatement: template.defaultTaxHandlingStatement,
        defaultValidityDays: template.defaultValidityDays,
        status: template.status,
        updatedAt: nowISO,
      });
    } else {
      batch.set(doc(db, 'workspaces', workspaceId, 'package_templates', template.id), template);
    }
    batch.set(doc(db, 'workspaces', workspaceId, 'activities', act.id), act);
    await batch.commit();
    return template;
  } catch (err) {
    handleFirestoreError(
      err,
      existingTemplate ? OperationType.UPDATE : OperationType.CREATE,
      `workspaces/${workspaceId}/package_templates/${template.id}`
    );
  }
}

// ============================================================================
// Suppliers, Expenses, Supplier Payments & Recurring Expense Schedules
// ============================================================================

export async function saveSupplierRecord(params: {
  workspaceId: string;
  actorUid: string;
  actorName: string;
  existingSupplier?: Supplier;
  data: {
    name: string;
    category: SupplierCategory;
    contactEmail: string;
    website: string;
    billingDetails: string;
    notes: string;
    status: SupplierStatus;
  };
}): Promise<Supplier> {
  const { workspaceId, actorUid, actorName, existingSupplier, data } = params;
  const cleanName = data.name.trim().slice(0, 160);
  if (!cleanName) {
    throw new Error('Supplier name is required.');
  }

  const nowISO = new Date().toISOString();
  const supplierId = existingSupplier?.id || generateSafeId('sup');

  const supplier: Supplier = {
    id: supplierId,
    workspaceId,
    name: cleanName,
    category: data.category,
    contactEmail: data.contactEmail.trim().slice(0, 160),
    website: data.website.trim().slice(0, 300),
    billingDetails: data.billingDetails.trim().slice(0, 1000),
    notes: data.notes.trim().slice(0, 2000),
    status: data.status,
    isDemo: existingSupplier?.isDemo ?? false,
    createdBy: existingSupplier?.createdBy || actorUid,
    createdAt: existingSupplier?.createdAt || nowISO,
    updatedAt: nowISO,
  };

  const act = buildActivityDoc({
    workspaceId,
    actorUid,
    actorName,
    eventType: existingSupplier ? 'supplier.updated' : 'supplier.created',
    entityType: 'supplier',
    entityId: supplier.id,
    summary: `${existingSupplier ? 'Updated' : 'Added'} supplier "${supplier.name}" (${supplier.category}).`,
    isDemo: supplier.isDemo,
    nowISO,
  });

  try {
    const batch = writeBatch(db);
    if (existingSupplier) {
      batch.update(doc(db, 'workspaces', workspaceId, 'suppliers', supplier.id), {
        name: supplier.name,
        category: supplier.category,
        contactEmail: supplier.contactEmail,
        website: supplier.website,
        billingDetails: supplier.billingDetails,
        notes: supplier.notes,
        status: supplier.status,
        updatedAt: nowISO,
      });
    } else {
      batch.set(doc(db, 'workspaces', workspaceId, 'suppliers', supplier.id), supplier);
    }
    batch.set(doc(db, 'workspaces', workspaceId, 'activities', act.id), act);
    await batch.commit();
    return supplier;
  } catch (err) {
    handleFirestoreError(
      err,
      existingSupplier ? OperationType.UPDATE : OperationType.CREATE,
      `workspaces/${workspaceId}/suppliers/${supplier.id}`
    );
  }
}

export async function archiveSupplierRecord(params: {
  supplier: Supplier;
  nextStatus: SupplierStatus;
  actorUid: string;
  actorName: string;
}): Promise<void> {
  const { supplier, nextStatus, actorUid, actorName } = params;
  const nowISO = new Date().toISOString();
  const act = buildActivityDoc({
    workspaceId: supplier.workspaceId,
    actorUid,
    actorName,
    eventType: nextStatus === 'archived' ? 'supplier.archived' : 'supplier.restored',
    entityType: 'supplier',
    entityId: supplier.id,
    summary: `${nextStatus === 'archived' ? 'Archived' : 'Restored'} supplier "${supplier.name}".`,
    isDemo: supplier.isDemo,
    nowISO,
  });

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'workspaces', supplier.workspaceId, 'suppliers', supplier.id), {
      status: nextStatus,
      updatedAt: nowISO,
    });
    batch.set(doc(db, 'workspaces', supplier.workspaceId, 'activities', act.id), act);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `workspaces/${supplier.workspaceId}/suppliers/${supplier.id}`
    );
  }
}

export async function deleteSupplierRecord(params: {
  supplier: Supplier;
  expenses: Expense[];
  schedules: RecurringExpenseSchedule[];
  actorUid: string;
  actorName: string;
}): Promise<void> {
  const { supplier, expenses, schedules } = params;
  if (!canDeleteSupplier(supplier.id, expenses, schedules)) {
    throw new Error(
      'Cannot delete a supplier referenced by existing expenses or recurring schedules. Archive the supplier instead.'
    );
  }
  throw new Error(
    'Suppliers are preserved for operational history. Archive the supplier instead of deleting.'
  );
}

export async function saveExpenseRecord(params: {
  workspaceId: string;
  actorUid: string;
  actorName: string;
  suppliers: Supplier[];
  websites: Website[];
  services: Service[];
  existingExpense?: Expense;
  data: {
    supplierId: string;
    description: string;
    category: SupplierCategory;
    currency: CurrencyCode;
    amountMinor: number;
    issueDate: string;
    dueDate: string;
    coverageStartDate: string;
    coverageEndDate: string;
    supplierInvoiceRef: string;
    notes: string;
    linkedAssetIds: string[];
    linkedServiceIds: string[];
    status?: ExpenseStatus;
  };
}): Promise<Expense> {
  const {
    workspaceId,
    actorUid,
    actorName,
    suppliers,
    websites,
    services,
    existingExpense,
    data,
  } = params;

  const supplier = suppliers.find(
    (s) => s.id === data.supplierId && s.workspaceId === workspaceId
  );
  if (!supplier) {
    throw new Error('Select a valid supplier belonging to this workspace.');
  }

  const cleanDesc = data.description.trim().slice(0, 240);
  if (!cleanDesc) {
    throw new Error('Expense description is required.');
  }

  const amountMinor = Math.max(0, Math.trunc(data.amountMinor));
  const paidMinor = existingExpense ? existingExpense.paidMinor : 0;
  if (amountMinor < paidMinor) {
    throw new Error(
      `Expense amount cannot be less than the already paid supplier amount (${formatMoneyMinor(
        paidMinor,
        data.currency
      )}).`
    );
  }
  if (existingExpense && existingExpense.paidMinor > 0 && existingExpense.currency !== data.currency) {
    throw new Error('Cannot change currency on an expense that already has recorded supplier payments.');
  }

  // Validate same-workspace asset and service links
  const validAssetIds = Array.from(
    new Set(
      (data.linkedAssetIds || []).filter((aid) =>
        websites.some((w) => w.id === aid && w.workspaceId === workspaceId)
      )
    )
  ).slice(0, 50);

  const validServiceIds = Array.from(
    new Set(
      (data.linkedServiceIds || []).filter((sid) =>
        services.some((s) => s.id === sid && s.workspaceId === workspaceId)
      )
    )
  ).slice(0, 50);

  const nowISO = new Date().toISOString();
  const expenseId = existingExpense?.id || generateSafeId('exp');
  const remainingMinor = amountMinor - paidMinor;

  const expense: Expense = {
    id: expenseId,
    workspaceId,
    supplierId: supplier.id,
    description: cleanDesc,
    category: data.category,
    currency: data.currency,
    amountMinor,
    paidMinor,
    remainingMinor,
    issueDate: data.issueDate.slice(0, 20),
    dueDate: data.dueDate.slice(0, 20),
    coverageStartDate: (data.coverageStartDate || '').slice(0, 20),
    coverageEndDate: (data.coverageEndDate || '').slice(0, 20),
    supplierInvoiceRef: data.supplierInvoiceRef.trim().slice(0, 120),
    notes: data.notes.trim().slice(0, 2000),
    scheduleId: existingExpense?.scheduleId || '',
    schedulePeriodKey: existingExpense?.schedulePeriodKey || '',
    linkedAssetIds: validAssetIds,
    linkedServiceIds: validServiceIds,
    status: data.status || existingExpense?.status || 'active',
    voidReason: existingExpense?.voidReason || '',
    isDemo: existingExpense?.isDemo ?? false,
    createdBy: existingExpense?.createdBy || actorUid,
    updatedBy: actorUid,
    createdAt: existingExpense?.createdAt || nowISO,
    updatedAt: nowISO,
  };

  const act = buildActivityDoc({
    workspaceId,
    actorUid,
    actorName,
    eventType: existingExpense ? 'expense.updated' : 'expense.created',
    entityType: 'expense',
    entityId: expense.id,
    summary: `${existingExpense ? 'Updated' : 'Recorded'} expense "${expense.description}" (${formatMoneyMinor(
      expense.amountMinor,
      expense.currency
    )}) for supplier "${supplier.name}".`,
    isDemo: expense.isDemo,
    nowISO,
  });

  try {
    const batch = writeBatch(db);
    if (existingExpense) {
      batch.update(doc(db, 'workspaces', workspaceId, 'expenses', expense.id), {
        supplierId: expense.supplierId,
        description: expense.description,
        category: expense.category,
        currency: expense.currency,
        amountMinor: expense.amountMinor,
        paidMinor: expense.paidMinor,
        remainingMinor: expense.remainingMinor,
        issueDate: expense.issueDate,
        dueDate: expense.dueDate,
        coverageStartDate: expense.coverageStartDate,
        coverageEndDate: expense.coverageEndDate,
        supplierInvoiceRef: expense.supplierInvoiceRef,
        notes: expense.notes,
        linkedAssetIds: expense.linkedAssetIds,
        linkedServiceIds: expense.linkedServiceIds,
        status: expense.status,
        voidReason: expense.voidReason,
        updatedBy: actorUid,
        updatedAt: nowISO,
      });
    } else {
      batch.set(doc(db, 'workspaces', workspaceId, 'expenses', expense.id), expense);
    }
    batch.set(doc(db, 'workspaces', workspaceId, 'activities', act.id), act);
    await batch.commit();
    return expense;
  } catch (err) {
    handleFirestoreError(
      err,
      existingExpense ? OperationType.UPDATE : OperationType.CREATE,
      `workspaces/${workspaceId}/expenses/${expense.id}`
    );
  }
}

export async function voidExpenseRecord(params: {
  expense: Expense;
  reason: string;
  actorUid: string;
  actorName: string;
}): Promise<void> {
  const { expense, reason, actorUid, actorName } = params;
  if (expense.paidMinor > 0) {
    throw new Error(
      'Cannot void an expense that has positive recorded supplier payments. Record a payment reversal first.'
    );
  }
  const nowISO = new Date().toISOString();
  const cleanReason = (reason.trim() || 'Voided by user').slice(0, 400);

  const act = buildActivityDoc({
    workspaceId: expense.workspaceId,
    actorUid,
    actorName,
    eventType: 'expense.voided',
    entityType: 'expense',
    entityId: expense.id,
    summary: `Voided expense "${expense.description}" (${cleanReason}).`,
    isDemo: expense.isDemo,
    nowISO,
  });

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'workspaces', expense.workspaceId, 'expenses', expense.id), {
      status: 'voided',
      voidReason: cleanReason,
      updatedBy: actorUid,
      updatedAt: nowISO,
    });
    batch.set(doc(db, 'workspaces', expense.workspaceId, 'activities', act.id), act);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `workspaces/${expense.workspaceId}/expenses/${expense.id}`
    );
  }
}

export async function recordSupplierPaymentForExpense(params: {
  expense: Expense;
  supplierName: string;
  amountMinor: number;
  paymentDate: string;
  method: PaymentMethod;
  reference: string;
  notes: string;
  isCorrection?: boolean;
  actorUid: string;
  actorName: string;
}): Promise<ExpensePayment> {
  const {
    expense,
    supplierName,
    amountMinor,
    paymentDate,
    method,
    reference,
    notes,
    isCorrection = false,
    actorUid,
    actorName,
  } = params;

  const alloc = validateExpensePaymentAllocation(
    expense,
    amountMinor,
    expense.currency,
    isCorrection
  );
  if (!alloc.valid) {
    throw new Error(alloc.error || 'Invalid supplier payment allocation.');
  }

  const nowISO = new Date().toISOString();
  const paymentId = generateSafeId('exppay');

  const payment: ExpensePayment = {
    id: paymentId,
    workspaceId: expense.workspaceId,
    expenseId: expense.id,
    supplierId: expense.supplierId,
    amountMinor,
    currency: expense.currency,
    paymentDate: paymentDate.slice(0, 20),
    method,
    reference: reference.trim().slice(0, 160),
    notes: notes.trim().slice(0, 1000),
    isCorrection,
    isDemo: expense.isDemo,
    createdBy: actorUid,
    createdAt: nowISO,
  };

  const act = buildActivityDoc({
    workspaceId: expense.workspaceId,
    actorUid,
    actorName,
    eventType: isCorrection ? 'expense_payment.correction' : 'expense_payment.recorded',
    entityType: 'expense_payment',
    entityId: payment.id,
    summary: `${isCorrection ? 'Recorded supplier payment correction' : 'Recorded supplier payment'} of ${formatMoneyMinor(
      payment.amountMinor,
      payment.currency
    )} to "${supplierName}" for "${expense.description}" (Remaining: ${formatMoneyMinor(
      alloc.nextRemainingMinor,
      expense.currency
    )}).`,
    isDemo: expense.isDemo,
    nowISO,
  });

  try {
    const batch = writeBatch(db);
    batch.set(
      doc(db, 'workspaces', expense.workspaceId, 'expense_payments', payment.id),
      payment
    );
    batch.update(doc(db, 'workspaces', expense.workspaceId, 'expenses', expense.id), {
      paidMinor: alloc.nextPaidMinor,
      remainingMinor: alloc.nextRemainingMinor,
      updatedBy: actorUid,
      updatedAt: nowISO,
    });
    batch.set(doc(db, 'workspaces', expense.workspaceId, 'activities', act.id), act);
    await batch.commit();
    return payment;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.CREATE,
      `workspaces/${expense.workspaceId}/expense_payments/${payment.id}`
    );
  }
}

export async function saveRecurringExpenseScheduleRecord(params: {
  workspaceId: string;
  actorUid: string;
  actorName: string;
  suppliers: Supplier[];
  websites: Website[];
  services: Service[];
  existingSchedule?: RecurringExpenseSchedule;
  data: {
    supplierId: string;
    description: string;
    category: SupplierCategory;
    currency: CurrencyCode;
    expectedAmountMinor: number;
    billingInterval: BillingInterval;
    nextRenewalDate: string;
    providerAutoRenew: boolean;
    reminderLeadDays: number;
    status: RecurringExpenseScheduleStatus;
    linkedAssetIds: string[];
    linkedServiceIds: string[];
    notes: string;
  };
}): Promise<RecurringExpenseSchedule> {
  const {
    workspaceId,
    actorUid,
    actorName,
    suppliers,
    websites,
    services,
    existingSchedule,
    data,
  } = params;

  const supplier = suppliers.find(
    (s) => s.id === data.supplierId && s.workspaceId === workspaceId
  );
  if (!supplier) {
    throw new Error('Select a valid supplier belonging to this workspace.');
  }

  const cleanDesc = data.description.trim().slice(0, 240);
  if (!cleanDesc) {
    throw new Error('Schedule description is required.');
  }

  const validAssetIds = Array.from(
    new Set(
      (data.linkedAssetIds || []).filter((aid) =>
        websites.some((w) => w.id === aid && w.workspaceId === workspaceId)
      )
    )
  ).slice(0, 50);

  const validServiceIds = Array.from(
    new Set(
      (data.linkedServiceIds || []).filter((sid) =>
        services.some((s) => s.id === sid && s.workspaceId === workspaceId)
      )
    )
  ).slice(0, 50);

  const nowISO = new Date().toISOString();
  const scheduleId = existingSchedule?.id || generateSafeId('sch');

  const schedule: RecurringExpenseSchedule = {
    id: scheduleId,
    workspaceId,
    supplierId: supplier.id,
    description: cleanDesc,
    category: data.category,
    currency: data.currency,
    expectedAmountMinor: Math.max(0, Math.trunc(data.expectedAmountMinor)),
    billingInterval: data.billingInterval,
    nextRenewalDate: data.nextRenewalDate.slice(0, 20),
    providerAutoRenew: Boolean(data.providerAutoRenew),
    reminderLeadDays: Math.max(0, Math.min(365, Math.trunc(data.reminderLeadDays ?? 30))),
    status: data.status,
    linkedAssetIds: validAssetIds,
    linkedServiceIds: validServiceIds,
    notes: data.notes.trim().slice(0, 2000),
    isDemo: existingSchedule?.isDemo ?? false,
    createdBy: existingSchedule?.createdBy || actorUid,
    updatedBy: actorUid,
    createdAt: existingSchedule?.createdAt || nowISO,
    updatedAt: nowISO,
  };

  const act = buildActivityDoc({
    workspaceId,
    actorUid,
    actorName,
    eventType: existingSchedule ? 'expense_schedule.updated' : 'expense_schedule.created',
    entityType: 'expense_schedule',
    entityId: schedule.id,
    summary: `${existingSchedule ? 'Updated' : 'Created'} recurring expense schedule "${schedule.description}" (${formatMoneyMinor(
      schedule.expectedAmountMinor,
      schedule.currency
    )} / ${schedule.billingInterval}) for "${supplier.name}".`,
    isDemo: schedule.isDemo,
    nowISO,
  });

  try {
    const batch = writeBatch(db);
    if (existingSchedule) {
      batch.update(
        doc(db, 'workspaces', workspaceId, 'recurring_expense_schedules', schedule.id),
        {
          supplierId: schedule.supplierId,
          description: schedule.description,
          category: schedule.category,
          currency: schedule.currency,
          expectedAmountMinor: schedule.expectedAmountMinor,
          billingInterval: schedule.billingInterval,
          nextRenewalDate: schedule.nextRenewalDate,
          providerAutoRenew: schedule.providerAutoRenew,
          reminderLeadDays: schedule.reminderLeadDays,
          status: schedule.status,
          linkedAssetIds: schedule.linkedAssetIds,
          linkedServiceIds: schedule.linkedServiceIds,
          notes: schedule.notes,
          updatedBy: actorUid,
          updatedAt: nowISO,
        }
      );
    } else {
      batch.set(
        doc(db, 'workspaces', workspaceId, 'recurring_expense_schedules', schedule.id),
        schedule
      );
    }
    batch.set(doc(db, 'workspaces', workspaceId, 'activities', act.id), act);
    await batch.commit();
    return schedule;
  } catch (err) {
    handleFirestoreError(
      err,
      existingSchedule ? OperationType.UPDATE : OperationType.CREATE,
      `workspaces/${workspaceId}/recurring_expense_schedules/${schedule.id}`
    );
  }
}

/**
 * Explicitly creates a persisted Expense occurrence for the current period of a RecurringExpenseSchedule
 * and advances `schedule.nextRenewalDate` to the end of the covered period.
 * Idempotent by `scheduleId` + `schedulePeriodKey`.
 */
export async function createExpenseFromScheduleRecord(params: {
  schedule: RecurringExpenseSchedule;
  supplierName: string;
  existingExpenses: Expense[];
  actorUid: string;
  actorName: string;
  issueDateISO?: string;
  dueDateISO?: string;
  supplierInvoiceRef?: string;
  overrideAmountMinor?: number;
  notes?: string;
}): Promise<{
  alreadyExists: boolean;
  expenseRecord: Expense;
}> {
  const {
    schedule,
    supplierName,
    existingExpenses,
    actorUid,
    actorName,
    issueDateISO,
    dueDateISO,
    supplierInvoiceRef,
    overrideAmountMinor,
    notes,
  } = params;

  const todayISO = getTodayISO();
  const nowISO = new Date().toISOString();
  const prep = prepareRecurringExpenseOccurrence({
    schedule,
    existingExpenses,
    actorUid,
    nowISO,
    issueDateISO: issueDateISO || todayISO,
    dueDateISO: dueDateISO || schedule.nextRenewalDate || todayISO,
    supplierInvoiceRef,
    overrideAmountMinor,
    notes,
  });

  if (prep.alreadyExists) {
    return {
      alreadyExists: true,
      expenseRecord: prep.expenseRecord,
    };
  }

  const act = buildActivityDoc({
    workspaceId: schedule.workspaceId,
    actorUid,
    actorName,
    eventType: 'expense.created_from_schedule',
    entityType: 'expense',
    entityId: prep.expenseRecord.id,
    summary: `Created expense occurrence "${prep.expenseRecord.description}" (${formatMoneyMinor(
      prep.expenseRecord.amountMinor,
      prep.expenseRecord.currency
    )}) from recurring schedule for "${supplierName}". Next renewal advanced to ${prep.updatedScheduleFields.nextRenewalDate}.`,
    isDemo: schedule.isDemo,
    nowISO,
  });

  try {
    const batch = writeBatch(db);
    batch.set(
      doc(db, 'workspaces', schedule.workspaceId, 'expenses', prep.expenseRecord.id),
      prep.expenseRecord
    );
    batch.update(
      doc(db, 'workspaces', schedule.workspaceId, 'recurring_expense_schedules', schedule.id),
      prep.updatedScheduleFields
    );
    batch.set(doc(db, 'workspaces', schedule.workspaceId, 'activities', act.id), act);
    await batch.commit();
    return {
      alreadyExists: false,
      expenseRecord: prep.expenseRecord,
    };
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.CREATE,
      `workspaces/${schedule.workspaceId}/expenses/${prep.expenseRecord.id}`
    );
  }
}

// ============================================================================
// CLIENT PORTAL, CLIENT ACCOUNTS & SUPPORT REQUESTS REPOSITORY
// ============================================================================

/**
 * Registers the signed-in client portal user as the active viewer of a workspace's
 * portal (`workspaces/{ws}/portal_viewers/{uid}`). Firestore rules accept the write
 * only when the user holds an active client membership for `clientId`, and every
 * portal_config read re-checks that membership, so revocation takes effect at once.
 */
export async function registerPortalViewerRecord(params: {
  userId: string;
  workspaceId: string;
  clientId: string;
}): Promise<void> {
  const { userId, workspaceId, clientId } = params;
  const path = `workspaces/${workspaceId}/portal_viewers/${userId}`;
  try {
    await setDoc(doc(db, 'workspaces', workspaceId, 'portal_viewers', userId), {
      userId,
      workspaceId,
      clientId,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fetchWorkspacePortalConfigRecord(
  workspaceId: string
): Promise<WorkspacePortalConfig | null> {
  try {
    const snap = await getDoc(doc(db, 'workspaces', workspaceId, 'portal_config', 'settings'));
    if (!snap.exists()) return null;
    return snap.data() as WorkspacePortalConfig;
  } catch (err) {
    console.warn('Could not fetch portal config:', err);
    return null;
  }
}

export async function saveWorkspacePortalConfigRecord(
  paramsOrDb: any,
  maybeWorkspaceIdOrActorUid?: string,
  maybeConfigOrActorName?: any,
  maybeConfig?: WorkspacePortalConfig
): Promise<WorkspacePortalConfig> {
  let workspaceId: string;
  let actorUid: string = 'system';
  let actorName: string = 'System';
  let config: WorkspacePortalConfig;

  if (paramsOrDb && typeof paramsOrDb === 'object' && 'workspaceId' in paramsOrDb && 'config' in paramsOrDb) {
    workspaceId = paramsOrDb.workspaceId;
    actorUid = paramsOrDb.actorUid || 'system';
    actorName = paramsOrDb.actorName || 'System';
    config = paramsOrDb.config;
  } else if (maybeConfig) {
    workspaceId = maybeWorkspaceIdOrActorUid!;
    config = maybeConfig;
    actorUid = config.updatedBy || 'system';
  } else if (maybeConfigOrActorName && typeof maybeConfigOrActorName === 'object') {
    workspaceId = maybeWorkspaceIdOrActorUid!;
    config = maybeConfigOrActorName;
    actorUid = config.updatedBy || 'system';
  } else {
    workspaceId = paramsOrDb;
    config = maybeWorkspaceIdOrActorUid as any;
    actorUid = config?.updatedBy || 'system';
  }

  const nowISO = new Date().toISOString();
  const updated: WorkspacePortalConfig = {
    ...config,
    updatedAt: nowISO,
  };

  const act = buildActivityDoc({
    workspaceId,
    actorUid,
    actorName,
    eventType: 'portal.config_updated',
    entityType: 'portal_settings',
    entityId: 'settings',
    summary: `Updated client portal settings (portal enabled: ${updated.portalEnabled}, allow client invites: ${updated.allowClientAdminInviteMembers}).`,
    nowISO,
  });

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'workspaces', workspaceId, 'portal_config', 'settings'), updated);
    batch.set(doc(db, 'workspaces', workspaceId, 'activities', act.id), act);
    await batch.commit();
    return updated;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `workspaces/${workspaceId}/portal_config/settings`);
    throw err;
  }
}

export async function syncAllClientPortalProjectionsForClient(params: {
  workspaceId: string;
  client: Client;
  portalEnabled: boolean;
}): Promise<void> {
  const { workspaceId, client, portalEnabled } = params;
  const clientId = client.id;

  try {
    const nowISO = new Date().toISOString();
    const referenceDateISO = nowISO.slice(0, 10);

    // 1. Sync client profile
    const clientProfile = buildPortalClientProfile({ client, portalEnabled, actorUid: 'system', nowISO });
    const batch = writeBatch(db);
    batch.set(doc(db, 'workspaces', workspaceId, 'portal_clients', clientId), clientProfile);

    // 2. Fetch websites, services, charges, payments, quotes for this client
    const [websitesSnap, servicesSnap, chargesSnap, paymentsSnap, quotesSnap] = await Promise.all([
      getDocs(collection(db, 'workspaces', workspaceId, 'websites')),
      getDocs(collection(db, 'workspaces', workspaceId, 'services')),
      getDocs(collection(db, 'workspaces', workspaceId, 'charges')),
      getDocs(collection(db, 'workspaces', workspaceId, 'payments')),
      getDocs(collection(db, 'workspaces', workspaceId, 'quotes')),
    ]);

    const allCharges = chargesSnap.docs.map((d) => d.data() as Charge);

    websitesSnap.forEach((d) => {
      const site = d.data() as Website;
      if (site.clientId === clientId) {
        batch.set(
          doc(db, 'workspaces', workspaceId, 'portal_assets', site.id),
          buildPortalAssetProjection({ website: site, nowISO })
        );
      }
    });

    servicesSnap.forEach((d) => {
      const s = d.data() as Service;
      if (s.clientId === clientId) {
        batch.set(
          doc(db, 'workspaces', workspaceId, 'portal_services', s.id),
          buildPortalServiceProjection({ service: s, nowISO })
        );
        batch.set(
          doc(db, 'workspaces', workspaceId, 'portal_service_pricing', s.id),
          buildPortalServicePricingProjection({
            service: s,
            charges: allCharges,
            referenceDateISO,
            nowISO,
          })
        );
      }
    });

    chargesSnap.forEach((d) => {
      const ch = d.data() as Charge;
      if (ch.clientId === clientId) {
        batch.set(
          doc(db, 'workspaces', workspaceId, 'portal_charges', ch.id),
          buildPortalChargeProjection(ch, nowISO)
        );
      }
    });

    paymentsSnap.forEach((d) => {
      const p = d.data() as Payment;
      if (p.clientId === clientId) {
        batch.set(
          doc(db, 'workspaces', workspaceId, 'portal_payments', p.id),
          buildPortalPaymentProjection(p)
        );
      }
    });

    quotesSnap.forEach((d) => {
      const q = d.data() as Quote;
      if (q.clientId === clientId && q.status !== 'draft') {
        const quoteProj = buildPortalQuoteProjection(q, referenceDateISO, nowISO);
        if (quoteProj) {
          batch.set(doc(db, 'workspaces', workspaceId, 'portal_quotes', q.id), quoteProj);
        }
      }
    });

    await batch.commit();
  } catch (err) {
    console.error('Error syncing client portal projections:', err);
  }
}

export async function setClientPortalAccessEnabledRecord(params: {
  workspaceId: string;
  client: Client;
  portalEnabled: boolean;
  actorUid: string;
  actorName: string;
}): Promise<void> {
  const { workspaceId, client, portalEnabled, actorUid, actorName } = params;
  const nowISO = new Date().toISOString();

  const act = buildActivityDoc({
    workspaceId,
    actorUid,
    actorName,
    eventType: portalEnabled ? 'portal.client_enabled' : 'portal.client_disabled',
    entityType: 'client',
    entityId: client.id,
    clientId: client.id,
    summary: portalEnabled
      ? `Enabled client portal access for "${client.name}".`
      : `Disabled client portal access for "${client.name}".`,
    isDemo: client.isDemo,
    nowISO,
  });

  try {
    await syncAllClientPortalProjectionsForClient({
      workspaceId,
      client,
      portalEnabled,
    });
    const batch = writeBatch(db);
    batch.set(doc(db, 'workspaces', workspaceId, 'activities', act.id), act);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `workspaces/${workspaceId}/portal_clients/${client.id}`);
    throw err;
  }
}

export async function createClientInvitationRecord(params: {
  workspaceId: string;
  client: Client;
  workspaceName: string;
  email: string;
  role: ClientPortalRole;
  invitedByUid: string;
  invitedByName: string;
  expirationDays?: number;
}): Promise<{ invitation: ClientInvitation; rawToken: string; invitationUrl: string }> {
  const {
    workspaceId,
    client,
    workspaceName,
    email,
    role,
    invitedByUid,
    invitedByName,
    expirationDays = 7,
  } = params;
  const nowISO = new Date().toISOString();
  const invitationId = generateSafeId('cinv');
  const rawToken = generateSecureInvitationToken();
  const tokenHash = hashInvitationTokenSync(rawToken);
  const expiresAt = addCalendarDays(nowISO.slice(0, 10), expirationDays) + 'T23:59:59.000Z';

  const cleanEmail = email.trim().toLowerCase().slice(0, 254);

  const invitation: ClientInvitation = {
    id: invitationId,
    workspaceId,
    clientId: client.id,
    clientName: client.name,
    workspaceName,
    email: cleanEmail,
    role,
    tokenHash,
    status: 'pending',
    expiresAt,
    invitedByUid,
    invitedByName: invitedByName.slice(0, 120),
    createdAt: nowISO,
    updatedAt: nowISO,
  };

  const act = buildActivityDoc({
    workspaceId,
    actorUid: invitedByUid,
    actorName: invitedByName,
    eventType: 'client_invitation.created',
    entityType: 'client_invitation',
    entityId: invitationId,
    clientId: client.id,
    summary: `Created client portal invitation for ${cleanEmail} (${role === 'client_admin' ? 'Client Admin' : 'Client Member'}) for "${client.name}".`,
    isDemo: client.isDemo,
    nowISO,
  });

  try {
    await setDoc(doc(db, 'workspaces', workspaceId, 'client_invitations', invitationId), invitation);

    // Studio members also enable portal_clients, record activity, and sync projections.
    // If invited by a Client Admin, those studio-only writes are skipped gracefully.
    try {
      const batch = writeBatch(db);
      batch.set(
        doc(db, 'workspaces', workspaceId, 'portal_clients', client.id),
        buildPortalClientProfile({ client, portalEnabled: true, actorUid: invitedByUid, nowISO }),
        { merge: true }
      );
      batch.set(doc(db, 'workspaces', workspaceId, 'activities', act.id), act);
      await batch.commit();

      await syncAllClientPortalProjectionsForClient({
        workspaceId,
        client,
        portalEnabled: true,
      });
    } catch {
      // Caller is a Client Admin without studio write permissions; invitation itself succeeded.
    }

    const origin = getCanonicalPortalOrigin();
    const invitationUrl = buildPortalInvitationUrl(origin, workspaceId, invitationId, rawToken);
    return { invitation, rawToken, invitationUrl };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `workspaces/${workspaceId}/client_invitations/${invitationId}`);
    throw err;
  }
}

export async function rotateClientInvitationTokenRecord(params: {
  workspaceId: string;
  invitation: ClientInvitation;
  actorUid: string;
  actorName: string;
  expirationDays?: number;
}): Promise<{ invitation: ClientInvitation; rawToken: string; invitationUrl: string }> {
  const { workspaceId, invitation, actorUid, actorName, expirationDays = 7 } = params;
  const nowISO = new Date().toISOString();
  const rawToken = generateSecureInvitationToken();
  const tokenHash = hashInvitationTokenSync(rawToken);
  const expiresAt = addCalendarDays(nowISO.slice(0, 10), expirationDays) + 'T23:59:59.000Z';

  const updatedInvitation: ClientInvitation = {
    ...invitation,
    tokenHash,
    status: 'pending',
    expiresAt,
    updatedAt: nowISO,
  };

  const act = buildActivityDoc({
    workspaceId,
    actorUid,
    actorName,
    eventType: 'client_invitation.rotated',
    entityType: 'client_invitation',
    entityId: invitation.id,
    clientId: invitation.clientId,
    summary: `Reissued client portal invitation token for ${invitation.email}.`,
    nowISO,
  });

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'workspaces', workspaceId, 'client_invitations', invitation.id), updatedInvitation);
    batch.set(doc(db, 'workspaces', workspaceId, 'activities', act.id), act);
    await batch.commit();

    const origin = getCanonicalPortalOrigin();
    const invitationUrl = buildPortalInvitationUrl(origin, workspaceId, invitation.id, rawToken);
    return { invitation: updatedInvitation, rawToken, invitationUrl };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `workspaces/${workspaceId}/client_invitations/${invitation.id}`);
    throw err;
  }
}

export async function revokeClientInvitationRecord(params: {
  workspaceId: string;
  invitationId: string;
  actorUid: string;
  actorName: string;
}): Promise<void> {
  const { workspaceId, invitationId, actorUid, actorName } = params;
  const nowISO = new Date().toISOString();

  const act = buildActivityDoc({
    workspaceId,
    actorUid,
    actorName,
    eventType: 'client_invitation.revoked',
    entityType: 'client_invitation',
    entityId: invitationId,
    summary: `Revoked client portal invitation.`,
    nowISO,
  });

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'workspaces', workspaceId, 'client_invitations', invitationId), {
      status: 'revoked',
      revokedAt: nowISO,
      updatedAt: nowISO,
    });
    batch.set(doc(db, 'workspaces', workspaceId, 'activities', act.id), act);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `workspaces/${workspaceId}/client_invitations/${invitationId}`);
    throw err;
  }
}

export interface PortalInvitationPreviewDTO {
  id: string;
  workspaceId: string;
  workspaceName: string;
  clientId: string;
  clientName: string;
  role: ClientPortalRole;
  invitedByName: string;
  status: ClientInvitation['status'];
  expiresAt: string;
}

/**
 * Fetches sanitized invitation preview metadata from the trusted backend endpoint
 * after server-side token verification. Never reads `client_invitations` directly from the browser.
 */
export async function previewClientInvitationRecord(params: {
  workspaceId: string;
  invitationId: string;
  rawToken: string;
}): Promise<PortalInvitationPreviewDTO> {
  const { workspaceId, invitationId, rawToken } = params;
  const response = await fetch('/api/portal/invitations/preview', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ workspaceId, invitationId, rawToken }),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload?.preview) {
    const err = new Error(
      payload?.error || 'This invitation link could not be verified or has expired.'
    ) as Error & { code?: string };
    err.code = payload?.code;
    throw err;
  }
  return payload.preview as PortalInvitationPreviewDTO;
}

/**
 * Redeems a single-use client portal invitation exclusively through the trusted backend endpoint
 * (`POST /api/portal/invitations/redeem`) using the caller's verified Firebase ID token.
 */
export async function redeemClientInvitationRecord(params: {
  workspaceId: string;
  invitationId: string;
  rawToken: string;
  user: User;
}): Promise<ClientMembership> {
  const { workspaceId, invitationId, rawToken, user } = params;
  const idToken = await user.getIdToken(true);

  const response = await fetch('/api/portal/invitations/redeem', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      workspaceId,
      invitationId,
      rawToken,
    }),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload?.membership) {
    const err = new Error(
      payload?.error || 'Failed to accept client portal invitation.'
    ) as Error & { code?: string };
    err.code = payload?.code;
    throw err;
  }

  return payload.membership as ClientMembership;
}

export interface StudioInvitationPreviewDTO {
  id: string;
  suggestedStudioName: string;
  invitedByName: string;
  status: 'pending' | 'accepted' | 'revoked' | 'expired';
  expiresAt: string;
}

export async function getStudioInvitationOperatorStatus(user: User): Promise<{
  configured: boolean;
  authorized: boolean;
  requiredEnvVar: string;
}> {
  const idToken = await user.getIdToken();
  const response = await fetch('/api/studio-invitations/status', {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
  });
  const payload = await response.json().catch(() => ({}));
  return {
    configured: Boolean(payload?.configured),
    authorized: Boolean(payload?.authorized),
    requiredEnvVar: String(payload?.requiredEnvVar || 'PLATFORM_OPERATOR_UIDS'),
  };
}

export async function createStudioInvitationRecord(params: {
  user: User;
  email: string;
  suggestedStudioName?: string;
  expirationDays?: number;
}): Promise<{
  invitationUrl: string;
  expiresAt: string;
  email: string;
}> {
  const { user, email, suggestedStudioName = '', expirationDays = 7 } = params;
  const idToken = await user.getIdToken(true);
  const response = await fetch('/api/studio-invitations/create', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      email,
      suggestedStudioName,
      expirationDays,
    }),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload?.invitationUrl) {
    const err = new Error(
      payload?.error || 'Failed to issue early-access studio invitation.'
    ) as Error & { code?: string };
    err.code = payload?.code;
    throw err;
  }
  return {
    invitationUrl: String(payload.invitationUrl),
    expiresAt: String(payload.invitation?.expiresAt || ''),
    email: String(payload.invitation?.email || email),
  };
}

export async function previewStudioInvitationRecord(params: {
  invitationId: string;
  rawToken: string;
}): Promise<StudioInvitationPreviewDTO> {
  const { invitationId, rawToken } = params;
  const response = await fetch('/api/studio-invitations/preview', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ invitationId, rawToken }),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload?.preview) {
    const err = new Error(
      payload?.error || 'This studio invitation link could not be verified or has expired.'
    ) as Error & { code?: string };
    err.code = payload?.code;
    throw err;
  }
  return payload.preview as StudioInvitationPreviewDTO;
}

export async function redeemStudioInvitationRecord(params: {
  invitationId: string;
  rawToken: string;
  studioName: string;
  defaultCurrency?: CurrencyCode;
  timezone?: string;
  dateFormat?: DateFormatPreference;
  user: User;
}): Promise<{ workspace: Workspace; membership: WorkspaceMember }> {
  const {
    invitationId,
    rawToken,
    studioName,
    defaultCurrency = 'EUR',
    timezone = 'Europe/Athens',
    dateFormat = 'DD/MM/YYYY',
    user,
  } = params;
  const idToken = await user.getIdToken(true);

  const response = await fetch('/api/studio-invitations/redeem', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      invitationId,
      rawToken,
      studioName,
      defaultCurrency,
      timezone,
      dateFormat,
    }),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload?.workspace) {
    const err = new Error(
      payload?.error || 'Failed to activate early-access studio workspace.'
    ) as Error & { code?: string };
    err.code = payload?.code;
    throw err;
  }

  return {
    workspace: payload.workspace as Workspace,
    membership: payload.membership as WorkspaceMember,
  };
}

export interface WorkspaceMemberInvitationPreviewDTO {
  id: string;
  workspaceId: string;
  workspaceName: string;
  email: string;
  fullName?: string;
  role: WorkspaceRole;
  invitedByName: string;
  status: 'pending' | 'accepted' | 'revoked' | 'expired';
  expiresAt: string;
}

export async function createWorkspaceMemberInvitationRecord(params: {
  user: User;
  workspaceId: string;
  email: string;
  fullName?: string;
  role: WorkspaceRole;
  expiresInDays?: number;
  reissue?: boolean;
}): Promise<{
  invitation: Omit<WorkspaceMemberInvitation, 'tokenHash' | 'redeemedTokenHash'>;
  invitationUrl: string;
  rawToken: string;
}> {
  const {
    user,
    workspaceId,
    email,
    fullName = '',
    role,
    expiresInDays = 7,
    reissue = false,
  } = params;
  const idToken = await user.getIdToken(true);
  const appOrigin = getCanonicalPortalOrigin();

  const response = await fetch('/api/workspaces/member-invitations/create', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      workspaceId,
      email,
      fullName,
      role,
      expiresInDays,
      reissue,
      appOrigin,
    }),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload?.invitation) {
    const err = new Error(
      payload?.error || 'Failed to generate studio team member invitation link.'
    ) as Error & { code?: string };
    err.code = payload?.code;
    throw err;
  }

  return {
    invitation: payload.invitation,
    invitationUrl: String(payload.invitationUrl || ''),
    rawToken: String(payload.rawToken || ''),
  };
}

export async function rotateWorkspaceMemberInvitationRecord(params: {
  user: User;
  workspaceId: string;
  invitationId: string;
  expiresInDays?: number;
}): Promise<{
  invitation: Omit<WorkspaceMemberInvitation, 'tokenHash' | 'redeemedTokenHash'>;
  invitationUrl: string;
  rawToken: string;
}> {
  const { user, workspaceId, invitationId, expiresInDays = 7 } = params;
  const idToken = await user.getIdToken(true);
  const appOrigin = getCanonicalPortalOrigin();

  const response = await fetch('/api/workspaces/member-invitations/rotate', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      workspaceId,
      invitationId,
      expiresInDays,
      appOrigin,
    }),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload?.invitation) {
    const err = new Error(
      payload?.error || 'Failed to reissue studio team member invitation link.'
    ) as Error & { code?: string };
    err.code = payload?.code;
    throw err;
  }

  return {
    invitation: payload.invitation,
    invitationUrl: String(payload.invitationUrl || ''),
    rawToken: String(payload.rawToken || ''),
  };
}

export async function revokeWorkspaceMemberInvitationRecord(params: {
  user: User;
  workspaceId: string;
  invitationId: string;
}): Promise<{
  invitation: Omit<WorkspaceMemberInvitation, 'tokenHash' | 'redeemedTokenHash'>;
}> {
  const { user, workspaceId, invitationId } = params;
  const idToken = await user.getIdToken(true);

  const response = await fetch('/api/workspaces/member-invitations/revoke', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      workspaceId,
      invitationId,
    }),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload?.invitation) {
    const err = new Error(
      payload?.error || 'Failed to revoke studio team member invitation.'
    ) as Error & { code?: string };
    err.code = payload?.code;
    throw err;
  }

  return {
    invitation: payload.invitation,
  };
}

export async function previewWorkspaceMemberInvitationRecord(params: {
  workspaceId: string;
  invitationId: string;
  rawToken: string;
}): Promise<WorkspaceMemberInvitationPreviewDTO> {
  const { workspaceId, invitationId, rawToken } = params;
  const response = await fetch('/api/workspaces/member-invitations/preview', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ workspaceId, invitationId, rawToken }),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload?.preview) {
    const err = new Error(
      payload?.error || 'This studio team invitation link could not be verified or has expired.'
    ) as Error & { code?: string };
    err.code = payload?.code;
    throw err;
  }
  return payload.preview as WorkspaceMemberInvitationPreviewDTO;
}

export async function redeemWorkspaceMemberInvitationRecord(params: {
  workspaceId: string;
  invitationId: string;
  rawToken: string;
  user: User;
}): Promise<{
  alreadyAccepted: boolean;
  workspace: Workspace;
  member: WorkspaceMember;
}> {
  const { workspaceId, invitationId, rawToken, user } = params;
  const idToken = await user.getIdToken(true);

  const response = await fetch('/api/workspaces/member-invitations/redeem', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      workspaceId,
      invitationId,
      rawToken,
    }),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload?.workspace || !payload?.member) {
    const err = new Error(
      payload?.error || 'Failed to accept studio team invitation.'
    ) as Error & { code?: string };
    err.code = payload?.code;
    throw err;
  }

  return {
    alreadyAccepted: Boolean(payload.alreadyAccepted),
    workspace: payload.workspace as Workspace,
    member: payload.member as WorkspaceMember,
  };
}

export async function revokeClientMembershipRecord(params: {
  workspaceId: string;
  membershipId: string;
  clientId: string;
  userId: string;
  actorUid: string;
  actorName: string;
}): Promise<void> {
  const { workspaceId, clientId, userId, actorUid, actorName } = params;
  const nowISO = new Date().toISOString();
  const canonicalId = computeDeterministicClientMembershipId(workspaceId, clientId, userId);

  const act = buildActivityDoc({
    workspaceId,
    actorUid,
    actorName,
    eventType: 'client_membership.revoked',
    entityType: 'client_membership',
    entityId: canonicalId,
    clientId,
    summary: `Revoked client portal access for membership ${canonicalId}.`,
    nowISO,
  });

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'workspaces', workspaceId, 'client_memberships', canonicalId), {
      status: 'revoked',
      revokedAt: nowISO,
      revokedBy: actorUid,
      updatedAt: nowISO,
    });
    batch.update(doc(db, 'user_client_memberships', canonicalId), {
      status: 'revoked',
      revokedAt: nowISO,
      revokedBy: actorUid,
      updatedAt: nowISO,
    });
    batch.set(doc(db, 'workspaces', workspaceId, 'activities', act.id), act);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `workspaces/${workspaceId}/client_memberships/${canonicalId}`);
    throw err;
  }
}

// ----------------------------------------------------------------------------
// SUPPORT REQUESTS REPOSITORY
// ----------------------------------------------------------------------------

export async function createSupportRequestRecord(params: {
  workspaceId: string;
  clientId: string;
  clientName: string;
  requestType?: RequestType;
  category: SupportRequestCategory;
  subject: string;
  description: string;
  clientUrgency: SupportRequestUrgency;
  projectId?: string;
  projectName?: string;
  baselineProjectTargetDate?: string;
  portalProjectProjection?: PortalProjectProjection | null;
  requestSource?: SupportRequest['requestSource'];
  assetId?: string;
  assetName?: string;
  serviceId?: string;
  serviceName?: string;
  actorUid: string;
  actorName: string;
  actorEmail?: string;
  actorRole?: string;
  actorType: 'studio' | 'client';
  existingRequestsCount?: number;
}): Promise<SupportRequest> {
  const {
    workspaceId,
    clientId,
    clientName,
    requestType,
    category,
    subject,
    description,
    clientUrgency,
    projectId = '',
    projectName = '',
    baselineProjectTargetDate = '',
    assetId = '',
    assetName = '',
    serviceId = '',
    serviceName = '',
    actorUid,
    actorName,
    actorEmail = '',
    actorRole,
    actorType,
    existingRequestsCount = 0,
  } = params;
  const nowISO = new Date().toISOString();
  const requestId = generateSafeId('req');
  const requestNumber = generateNextSupportRequestNumber(nowISO.slice(0, 4), existingRequestsCount);

  const isChangeRequest =
    requestType === 'change_request' ||
    (category === 'change_request' && Boolean(projectId.trim()));

  if (isChangeRequest && !projectId.trim()) {
    throw new Error('A linked project is required when creating a Change Request.');
  }

  const reqDoc: SupportRequest = {
    id: requestId,
    workspaceId,
    clientId,
    clientName,
    requestNumber,
    requestType: isChangeRequest ? 'change_request' : 'support',
    category: isChangeRequest ? 'change_request' : category,
    subject: subject.trim().slice(0, 200),
    description: description.trim().slice(0, 4000),
    ...(projectId.trim() ? { projectId: projectId.trim().slice(0, 128) } : {}),
    ...(projectName.trim() ? { projectName: projectName.trim().slice(0, 160) } : {}),
    assetId: assetId.trim().slice(0, 128),
    assetName: assetName.trim().slice(0, 160),
    serviceId: serviceId.trim().slice(0, 128),
    serviceName: serviceName.trim().slice(0, 160),
    clientUrgency,
    status: 'new',
    ...(isChangeRequest
      ? {
          requestSource: actorType === 'client' ? 'client_portal' : 'studio',
          changeWorkflowState: 'submitted',
          scopeAssessment: 'not_assessed',
          scheduleImpactType: 'no_change',
          baselineProjectTargetDate: baselineProjectTargetDate.trim().slice(0, 20),
          proposedProjectTargetDate: '',
          proposalHistory: [],
          decisionHistory: [],
        }
      : {}),
    requesterUid: actorUid,
    requesterName: actorName.trim().slice(0, 120),
    requesterEmail: actorEmail.trim().toLowerCase().slice(0, 254),
    requesterRole: actorRole || (actorType === 'studio' ? 'studio' : 'client_member'),
    createdByName: actorName.trim().slice(0, 120),
    createdByRole: actorRole || (actorType === 'studio' ? 'studio' : 'client_member'),
    lastReplyAt: nowISO,
    lastReplyByRole: actorType === 'studio' ? 'studio' : 'client',
    replyCount: 0,
    isDemo: false,
    createdBy: actorUid,
    createdAt: nowISO,
    updatedAt: nowISO,
  };

  const internalDoc: SupportRequestInternal = {
    id: requestId,
    requestId,
    workspaceId,
    clientId,
    priority: (clientUrgency === 'urgent' || clientUrgency === 'critical') ? 'urgent' : 'medium',
    assigneeName: '',
    timeSpentMinutes: 0,
    billingAssessment: 'awaiting_assessment',
    linkedTaskId: '',
    linkedQuoteId: '',
    internalSummary: '',
    updatedBy: actorUid,
    updatedAt: nowISO,
  };

  const act = buildActivityDoc({
    workspaceId,
    actorUid,
    actorName,
    eventType: isChangeRequest ? 'change_request.created' : 'support_request.created',
    entityType: 'support_request',
    entityId: requestId,
    clientId,
    summary: `${isChangeRequest ? 'Change request' : 'Support request'} ${requestNumber} "${reqDoc.subject}" submitted by ${actorName} (${actorType}).`,
    nowISO,
  });

  const notif = buildPortalNotificationRecord({
    workspaceId,
    clientId,
    eventType: 'support_request_created',
    title: isChangeRequest
      ? `New Change Request ${requestNumber}`
      : `New Support Request ${requestNumber}`,
    message: `"${reqDoc.subject}" submitted by ${actorName}.`,
    recipientScope: actorType === 'client' ? 'studio' : 'client',
    entityType: 'support_request',
    entityId: requestId,
    actorUid,
    nowISO,
  });

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'workspaces', workspaceId, 'support_requests', requestId), reqDoc);
    if (actorType === 'studio') {
      batch.set(doc(db, 'workspaces', workspaceId, 'support_request_internal', requestId), internalDoc);
      batch.set(doc(db, 'workspaces', workspaceId, 'activities', act.id), act);
    }
    batch.set(doc(db, 'workspaces', workspaceId, 'portal_notifications', notif.id), notif);
    await batch.commit();
    return reqDoc;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `workspaces/${workspaceId}/support_requests/${requestId}`);
    throw err;
  }
}

export async function addSupportRequestPublicReplyRecord(params: {
  workspaceId: string;
  requestId: string;
  clientId: string;
  requestNumber: string;
  requestSubject: string;
  authorUid: string;
  authorName: string;
  authorType: 'studio' | 'client';
  message: string;
  currentReplyCount?: number;
  isAwaitingProposalDecision?: boolean;
}): Promise<SupportRequestReply> {
  const {
    workspaceId,
    requestId,
    clientId,
    requestNumber,
    authorUid,
    authorName,
    authorType,
    message,
    currentReplyCount = 0,
    isAwaitingProposalDecision = false,
  } = params;
  const nowISO = new Date().toISOString();
  const replyId = generateSafeId('rpl');

  const reply: SupportRequestReply = {
    id: replyId,
    requestId,
    workspaceId,
    clientId,
    authorUid,
    authorName: authorName.trim().slice(0, 120),
    authorRole: authorType,
    authorType,
    body: message.trim().slice(0, 4000),
    message: message.trim().slice(0, 4000),
    createdAt: nowISO,
  };

  const reqUpdates: Partial<SupportRequest> = {
    lastReplyAt: nowISO,
    lastReplyByRole: authorType,
    replyCount: currentReplyCount + 1,
    updatedAt: nowISO,
  };

  // If client replied on a standard support request awaiting info, move to in_progress.
  // Do NOT overwrite status when the request is awaiting a formal Change Proposal approval/decline.
  if (authorType === 'client' && !isAwaitingProposalDecision) {
    reqUpdates.status = 'in_progress';
  }

  const notif = buildPortalNotificationRecord({
    workspaceId,
    clientId,
    eventType: 'support_request_reply',
    title: `Reply on Request ${requestNumber}`,
    message: `${authorName}: ${reply.body.slice(0, 80)}...`,
    recipientScope: authorType === 'client' ? 'studio' : 'client',
    entityType: 'support_request',
    entityId: requestId,
    actorUid: authorUid,
    nowISO,
  });

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'workspaces', workspaceId, 'support_requests', requestId, 'replies', replyId), reply);
    batch.update(doc(db, 'workspaces', workspaceId, 'support_requests', requestId), reqUpdates);
    batch.set(doc(db, 'workspaces', workspaceId, 'portal_notifications', notif.id), notif);
    await batch.commit();
    return reply;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `workspaces/${workspaceId}/support_requests/${requestId}/replies/${replyId}`);
    throw err;
  }
}

export async function reopenSupportRequestRecord(params: {
  workspaceId: string;
  requestId: string;
  clientId: string;
  requestNumber: string;
  authorUid: string;
  authorName: string;
  reason: string;
}): Promise<void> {
  const { workspaceId, requestId, clientId, requestNumber, authorUid, authorName, reason } = params;
  const nowISO = new Date().toISOString();

  const updates: Partial<SupportRequest> = {
    status: 'in_progress',
    reopenedAt: nowISO,
    updatedAt: nowISO,
  };

  const notif = buildPortalNotificationRecord({
    workspaceId,
    clientId,
    eventType: 'support_request_reopened',
    title: `Request ${requestNumber} Reopened`,
    message: `${authorName} reopened the request: ${reason.slice(0, 100)}`,
    recipientScope: 'studio',
    entityType: 'support_request',
    entityId: requestId,
    actorUid: authorUid,
    nowISO,
  });

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'workspaces', workspaceId, 'support_requests', requestId), updates);
    batch.set(doc(db, 'workspaces', workspaceId, 'portal_notifications', notif.id), notif);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `workspaces/${workspaceId}/support_requests/${requestId}`);
    throw err;
  }
}

export async function updateSupportRequestStatusRecord(params: {
  workspaceId: string;
  requestId: string;
  clientId: string;
  requestNumber: string;
  newStatus: SupportRequestStatus;
  actorUid: string;
  actorName: string;
}): Promise<void> {
  const { workspaceId, requestId, clientId, requestNumber, newStatus, actorUid, actorName } = params;
  const nowISO = new Date().toISOString();

  const act = buildActivityDoc({
    workspaceId,
    actorUid,
    actorName,
    eventType: 'support_request.status_changed',
    entityType: 'support_request',
    entityId: requestId,
    clientId,
    summary: `Status of support request ${requestNumber} updated to ${newStatus}.`,
    nowISO,
  });

  const resolvedEventType: PortalNotificationEventType =
    newStatus === 'waiting_on_client'
      ? 'request.awaiting_client'
      : newStatus === 'resolved'
      ? 'request.resolved'
      : newStatus === 'closed'
      ? 'request.closed'
      : 'support_request_status_changed';

  const notif = buildPortalNotificationRecord({
    workspaceId,
    clientId,
    eventType: resolvedEventType,
    title: `Request ${requestNumber} · ${newStatus.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}`,
    message: `Status is now ${newStatus.replace(/_/g, ' ')}.`,
    recipientScope: 'client',
    entityType: 'support_request',
    entityId: requestId,
    actorUid,
    actorName,
    nowISO,
  });

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'workspaces', workspaceId, 'support_requests', requestId), {
      status: newStatus,
      updatedAt: nowISO,
    });
    batch.set(doc(db, 'workspaces', workspaceId, 'activities', act.id), act);
    batch.set(doc(db, 'workspaces', workspaceId, 'portal_notifications', notif.id), notif);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `workspaces/${workspaceId}/support_requests/${requestId}`);
    throw err;
  }
}

export async function saveSupportRequestInternalTriageRecord(params: {
  workspaceId: string;
  requestId: string;
  clientId: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  assigneeUid: string;
  assigneeName: string;
  timeSpentMinutes: number;
  billingAssessment: SupportRequestBillingAssessment;
  linkedTaskId?: string;
  linkedQuoteId?: string;
  actorUid: string;
  actorName: string;
}): Promise<void> {
  const {
    workspaceId,
    requestId,
    clientId,
    priority,
    assigneeUid,
    assigneeName,
    timeSpentMinutes,
    billingAssessment,
    linkedTaskId = '',
    linkedQuoteId = '',
    actorUid,
    actorName,
  } = params;
  const nowISO = new Date().toISOString();
  const cleanAssigneeUid = (assigneeUid || '').trim().slice(0, 128);

  const docData: SupportRequestInternal = {
    id: requestId,
    requestId,
    workspaceId,
    clientId,
    priority,
    assigneeName: assigneeName.trim().slice(0, 120),
    timeSpentMinutes: Math.max(0, Math.round(timeSpentMinutes)),
    billingAssessment,
    linkedTaskId,
    linkedQuoteId,
    internalSummary: '',
    updatedBy: actorUid,
    updatedAt: nowISO,
  };

  try {
    const batch = writeBatch(db);
    batch.set(
      doc(db, 'workspaces', workspaceId, 'support_request_internal', requestId),
      docData,
      { merge: true }
    );
    if (cleanAssigneeUid && cleanAssigneeUid !== actorUid) {
      const assignNotif = buildPortalNotificationRecord({
        workspaceId,
        recipientScope: 'user',
        targetUserUid: cleanAssigneeUid,
        clientId,
        category: 'requests',
        dedupeKey: `request_assigned:${requestId}:${cleanAssigneeUid}:${nowISO}`,
        eventType: 'request.assigned',
        title: 'Support Request Assigned to You',
        summary: `${actorName} assigned support request (${priority} priority) to you.`,
        entityType: 'support_request',
        entityId: requestId,
        actorUid,
        actorName,
        nowISO,
      });
      batch.set(
        doc(db, 'workspaces', workspaceId, 'portal_notifications', assignNotif.id),
        assignNotif
      );
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `workspaces/${workspaceId}/support_request_internal/${requestId}`);
    throw err;
  }
}

export async function addSupportRequestInternalNoteRecord(params: {
  workspaceId: string;
  requestId: string;
  authorUid: string;
  authorName: string;
  note: string;
}): Promise<SupportRequestInternalNote> {
  const { workspaceId, requestId, authorUid, authorName, note } = params;
  const nowISO = new Date().toISOString();
  const noteId = generateSafeId('snt');

  const noteDoc: SupportRequestInternalNote = {
    id: noteId,
    requestId,
    workspaceId,
    clientId: '',
    authorUid,
    authorName: authorName.trim().slice(0, 120),
    body: note.trim().slice(0, 3000),
    note: note.trim().slice(0, 3000),
    minutesLogged: 0,
    createdAt: nowISO,
  };

  try {
    await setDoc(doc(db, 'workspaces', workspaceId, 'support_request_notes', noteId), noteDoc);
    return noteDoc;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `workspaces/${workspaceId}/support_request_notes/${noteId}`);
    throw err;
  }
}

export async function createLinkedTaskFromSupportRequestRecord(params: {
  workspaceId: string;
  request: SupportRequest;
  internal: SupportRequestInternal;
  actorUid: string;
  actorName: string;
}): Promise<Task> {
  const { workspaceId, request, internal, actorUid, actorName } = params;
  const nowISO = new Date().toISOString();
  const taskId = generateSafeId('tsk');

  const task: Task = {
    id: taskId,
    workspaceId,
    clientId: request.clientId,
    projectId: '',
    websiteId: request.assetId || '',
    serviceId: request.serviceId || '',
    title: `[${request.requestNumber}] ${request.subject}`.slice(0, 200),
    description: `Created from Support Request ${request.requestNumber}:\n\n${request.description}`.slice(0, 2000),
    dueDate: nowISO.slice(0, 10),
    priority: internal.priority || 'medium',
    assigneeName: internal.assigneeName || actorName,
    status: 'todo',
    billingClassification:
      internal.billingAssessment === 'included'
        ? 'included_in_package'
        : internal.billingAssessment === 'additional_billable'
        ? 'billable_extra'
        : 'standard',
    timeSpentMinutes: internal.timeSpentMinutes || 0,
    isDemo: false,
    createdBy: actorUid,
    createdAt: nowISO,
    updatedAt: nowISO,
  };

  const act = buildActivityDoc({
    workspaceId,
    actorUid,
    actorName,
    eventType: 'task.created_from_support_request',
    entityType: 'task',
    entityId: taskId,
    clientId: request.clientId,
    summary: `Created task "${task.title}" linked to support request ${request.requestNumber}.`,
    nowISO,
  });

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'workspaces', workspaceId, 'tasks', taskId), task);
    batch.set(
      doc(db, 'workspaces', workspaceId, 'support_request_internal', request.id),
      {
        ...internal,
        id: request.id,
        requestId: request.id,
        workspaceId,
        clientId: request.clientId,
        linkedTaskId: taskId,
        updatedBy: actorUid,
        updatedAt: nowISO,
      },
      { merge: true }
    );
    batch.set(doc(db, 'workspaces', workspaceId, 'activities', act.id), act);
    await batch.commit();
    return task;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `workspaces/${workspaceId}/tasks/${taskId}`);
    throw err;
  }
}

// ----------------------------------------------------------------------------
// PUBLISHED PORTAL PROJECTS & CLIENT ACTIONS
// ----------------------------------------------------------------------------

export async function savePublishedPortalProjectRecord(params: {
  workspaceId: string;
  projectId: string;
  clientId: string;
  title: string;
  clientStatusSummary: string;
  targetDate: string;
  isPublished: boolean;
  milestones: PortalProjectMilestone[];
  updates: PortalProjectUpdateItem[];
  clientActions: PortalProjectClientAction[];
  actorUid: string;
  actorName: string;
}): Promise<PortalProjectProjection> {
  const {
    workspaceId,
    projectId,
    clientId,
    title,
    clientStatusSummary,
    targetDate,
    isPublished,
    milestones,
    updates,
    clientActions,
    actorUid,
    actorName,
  } = params;
  const nowISO = new Date().toISOString();

  const projection: PortalProjectProjection = {
    id: projectId,
    workspaceId,
    clientId,
    websiteId: '',
    assetName: '',
    name: title.slice(0, 160),
    title: title.slice(0, 160),
    clientSummary: clientStatusSummary.slice(0, 400),
    projectType: 'website',
    status: 'planned',
    startDate: '',
    targetDate,
    isPublished,
    milestones,
    publishedUpdates: updates,
    requestedActions: clientActions,
    clientActions,
    isDemo: false,
    updatedBy: actorUid,
    updatedAt: nowISO,
  };

  const act = buildActivityDoc({
    workspaceId,
    actorUid,
    actorName,
    eventType: 'portal_project.published',
    entityType: 'project',
    entityId: projectId,
    clientId,
    summary: `Published client-facing updates for project "${title}".`,
    nowISO,
  });

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'workspaces', workspaceId, 'portal_projects', projectId), projection);
    if (isPublished && clientId) {
      const pendingActionsCount = (clientActions || []).filter((a) => !a.completed && a.status !== 'completed').length;
      const projNotif = buildPortalNotificationRecord({
        workspaceId,
        recipientScope: 'client',
        clientId,
        targetClientRole: 'all',
        category: 'projects',
        dedupeKey: `portal_project_published:${projectId}:${nowISO}`,
        eventType: 'project.action_requested',
        title:
          pendingActionsCount > 0
            ? `Action Requested · ${title}`
            : `Project Update Published · ${title}`,
        summary:
          pendingActionsCount > 0
            ? `${pendingActionsCount} client action item${pendingActionsCount === 1 ? ' is' : 's are'} awaiting your response on "${title}".`
            : clientStatusSummary || `New client-facing progress update published for "${title}".`,
        entityType: 'project',
        entityId: projectId,
        actorUid,
        actorName,
        nowISO,
      });
      batch.set(
        doc(db, 'workspaces', workspaceId, 'portal_notifications', projNotif.id),
        projNotif
      );
    }
    batch.set(doc(db, 'workspaces', workspaceId, 'activities', act.id), act);
    await batch.commit();
    return projection;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `workspaces/${workspaceId}/portal_projects/${projectId}`);
    throw err;
  }
}

export async function completePortalProjectClientActionRecord(params: {
  workspaceId: string;
  projectId: string;
  clientId: string;
  actionId: string;
  responseNotes: string;
  actorUid: string;
  actorName: string;
}): Promise<void> {
  const { workspaceId, projectId, clientId, actionId, responseNotes, actorUid, actorName } = params;
  const nowISO = new Date().toISOString();

  const projSnap = await getDoc(doc(db, 'workspaces', workspaceId, 'portal_projects', projectId));
  if (!projSnap.exists()) return;

  const proj = projSnap.data() as PortalProjectProjection;
  const actionsList = proj.requestedActions || proj.clientActions || [];
  const updatedActions = actionsList.map((a: PortalProjectClientAction) => {
    if (a.id === actionId) {
      return {
        ...a,
        completed: true,
        status: 'completed' as const,
        completedAt: nowISO,
        completedByName: actorName,
        clientResponse: responseNotes.trim().slice(0, 2000),
      };
    }
    return a;
  });

  const notif = buildPortalNotificationRecord({
    workspaceId,
    clientId,
    eventType: 'project.action_completed',
    title: 'Client Action Completed',
    summary: `${actorName} completed a requested item on "${proj.name || proj.title}".`,
    recipientScope: 'studio',
    entityType: 'project',
    entityId: projectId,
    actorUid,
    nowISO,
  });

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'workspaces', workspaceId, 'portal_projects', projectId), {
      requestedActions: updatedActions,
      clientActions: updatedActions,
      updatedAt: nowISO,
    });
    batch.set(doc(db, 'workspaces', workspaceId, 'portal_notifications', notif.id), notif);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `workspaces/${workspaceId}/portal_projects/${projectId}`);
    throw err;
  }
}

// ----------------------------------------------------------------------------
// PORTAL QUOTES DECISION RECORDING
// ----------------------------------------------------------------------------

export async function recordClientPortalQuoteDecisionRecord(params: {
  workspaceId: string;
  quoteId: string;
  decision: 'accepted' | 'declined';
  decisionNotes?: string;
  clientUser: User;
  clientMembership: ClientMembership;
}): Promise<void> {
  const { workspaceId, quoteId, decision, decisionNotes = '', clientUser, clientMembership } = params;
  const nowISO = new Date().toISOString();

  // 1. Fetch client-safe quote projection from portal_quotes (authorized for Client Admin)
  const portalQuoteSnap = await getDoc(doc(db, 'workspaces', workspaceId, 'portal_quotes', quoteId));
  if (!portalQuoteSnap.exists()) {
    throw new Error('Quote not found.');
  }
  const portalQuote = portalQuoteSnap.data() as PortalQuoteProjection;

  // 2. Fetch portal config to verify quotes section is enabled
  const configSnap = await getDoc(doc(db, 'workspaces', workspaceId, 'portal_config', 'settings'));
  const portalConfig: WorkspacePortalConfig = configSnap.exists()
    ? (configSnap.data() as WorkspacePortalConfig)
    : {
        id: 'settings',
        workspaceId,
        portalEnabled: true,
        sections: {
          overview: true,
          services: true,
          requests: true,
          billing: true,
          projects: true,
          quotes: true,
        },
        updatedBy: 'system',
        updatedAt: nowISO,
      };

  // 3. Validate decision
  const validation = validateClientPortalQuoteDecision({
    quote: portalQuote,
    membership: clientMembership,
    portalConfig,
    clientProfile: null,
    decision,
    actorName: clientMembership.displayName || clientUser.email || 'Client Admin',
    decisionNote: decisionNotes,
    referenceDateISO: nowISO.slice(0, 10),
    nowISO,
  });

  if (!validation.valid || !validation.studioQuoteDecisionFields) {
    throw new Error(validation.error || 'Quote is not eligible for client decision.');
  }

  const decisionFields = validation.studioQuoteDecisionFields;

  const notif = buildPortalNotificationRecord({
    workspaceId,
    clientId: portalQuote.clientId,
    eventType: 'quote.client_decision',
    title: `Quote ${portalQuote.quoteNumber} ${decision === 'accepted' ? 'Accepted' : 'Declined'}`,
    summary: `${clientMembership.displayName} (${clientMembership.email}) has ${decision} quote "${portalQuote.title}".`,
    recipientScope: 'studio',
    entityType: 'quote',
    entityId: portalQuote.id,
    actorUid: clientUser.uid,
    nowISO,
  });

  try {
    const batch = writeBatch(db);
    // Update only the allowed decision fields on the studio quote and portal quote projection
    batch.update(doc(db, 'workspaces', workspaceId, 'quotes', portalQuote.id), decisionFields);
    batch.update(doc(db, 'workspaces', workspaceId, 'portal_quotes', portalQuote.id), decisionFields);
    batch.set(doc(db, 'workspaces', workspaceId, 'portal_notifications', notif.id), notif);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `workspaces/${workspaceId}/portal_quotes/${portalQuote.id}`);
    throw err;
  }
}

// ----------------------------------------------------------------------------
// PORTAL NOTIFICATIONS
// ----------------------------------------------------------------------------

export async function markPortalNotificationReadRecord(
  workspaceId: string,
  notificationId: string,
  userUid?: string
): Promise<void> {
  const nowISO = new Date().toISOString();
  const cleanUid = (userUid || '').trim();
  try {
    await updateDoc(doc(db, 'workspaces', workspaceId, 'portal_notifications', notificationId), {
      read: true,
      readAt: nowISO,
      updatedAt: nowISO,
      ...(cleanUid ? { readByUids: arrayUnion(cleanUid) } : {}),
    });
  } catch (err) {
    console.warn('Could not mark notification read:', err);
    throw err;
  }
}

export async function markAllPortalNotificationsReadRecord(params: {
  workspaceId: string;
  notifications: PortalNotification[];
  userUid: string;
}): Promise<void> {
  const { workspaceId, notifications, userUid } = params;
  const cleanUid = (userUid || '').trim();
  if (!workspaceId || !cleanUid || notifications.length === 0) return;

  const unreadList = notifications.filter((n) => {
    const alreadyInList = Array.isArray(n.readByUids) && n.readByUids.includes(cleanUid);
    const alreadyReadSingle =
      n.read === true && (n.recipientScope === 'user' || (n.readByUids || []).length === 0);
    return !alreadyInList && !alreadyReadSingle;
  });

  if (unreadList.length === 0) return;

  const nowISO = new Date().toISOString();
  const chunkSize = 400;
  for (let i = 0; i < unreadList.length; i += chunkSize) {
    const chunk = unreadList.slice(i, i + chunkSize);
    const batch = writeBatch(db);
    for (const notif of chunk) {
      batch.update(doc(db, 'workspaces', workspaceId, 'portal_notifications', notif.id), {
        read: true,
        readAt: nowISO,
        updatedAt: nowISO,
        readByUids: arrayUnion(cleanUid),
      });
    }
    await batch.commit();
  }
}

// ----------------------------------------------------------------------------
// PROJECT CHANGE REQUESTS & ADDITIONAL-WORK APPROVAL REPOSITORY
// ----------------------------------------------------------------------------

/**
 * Reclassifies an existing ordinary Support Request as a Project Change Request,
 * linking it to a valid client project and preserving its request number, replies, and internal notes.
 */
export async function reclassifySupportRequestAsChangeRequestRecord(params: {
  workspaceId: string;
  request: SupportRequest;
  project: Project;
  actorUid: string;
  actorName: string;
}): Promise<SupportRequest> {
  const { workspaceId, request, project, actorUid, actorName } = params;
  const nowISO = new Date().toISOString();

  const updatedRequest = prepareReclassifySupportRequestAsChangeRequest({
    request,
    project,
    actorUid,
    actorName,
    nowISO,
  });

  const act = buildActivityDoc({
    workspaceId,
    actorUid,
    actorName,
    eventType: 'change_request.reclassified',
    entityType: 'support_request',
    entityId: request.id,
    clientId: request.clientId,
    summary: `Reclassified request ${request.requestNumber} "${request.subject}" as a Project Change Request linked to project "${project.name}".`,
    nowISO,
  });

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'workspaces', workspaceId, 'support_requests', request.id), updatedRequest);
    batch.set(doc(db, 'workspaces', workspaceId, 'activities', act.id), act);
    await batch.commit();
    return updatedRequest;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `workspaces/${workspaceId}/support_requests/${request.id}`
    );
    throw err;
  }
}

/**
 * Saves the studio's Change Request assessment:
 * - Client-safe scope, schedule impact, and summary fields are written to `support_requests/{requestId}`.
 * - Studio-only internal estimates (`estimatedHours`, `estimatedDirectCostMinor`, `internalAssessmentNotes`)
 *   are written strictly to `support_request_internal/{requestId}`.
 */
export async function saveChangeRequestAssessmentRecord(params: {
  workspaceId: string;
  request: SupportRequest;
  project: Project;
  internal?: SupportRequestInternal | null;
  scopeAssessment: ChangeRequestScopeAssessment;
  assessmentSummary: string;
  proposedScopeAndDeliverables: string;
  proposedExclusions: string;
  scheduleImpactType: ChangeRequestScheduleImpactType;
  proposedProjectTargetDate: string;
  scheduleImpactNotes: string;
  proposedAdditionalMinutes?: number | null;
  estimatedHours?: number | null;
  estimatedDirectCostMinor?: number | null;
  internalAssessmentNotes?: string;
  priority?: 'low' | 'medium' | 'high' | 'urgent';
  assigneeName?: string;
  timeSpentMinutes?: number;
  actorUid: string;
  actorName: string;
}): Promise<SupportRequest> {
  const {
    workspaceId,
    request,
    project,
    internal,
    scopeAssessment,
    assessmentSummary,
    proposedScopeAndDeliverables,
    proposedExclusions,
    scheduleImpactType,
    proposedProjectTargetDate,
    scheduleImpactNotes,
    proposedAdditionalMinutes,
    estimatedHours = null,
    estimatedDirectCostMinor = null,
    internalAssessmentNotes = '',
    priority,
    assigneeName,
    timeSpentMinutes,
    actorUid,
    actorName,
  } = params;
  const nowISO = new Date().toISOString();

  const currentWorkflow = resolveChangeWorkflowState(request);
  const nextWorkflow: ChangeRequestWorkflowState =
    currentWorkflow === 'submitted' ? 'under_review' : currentWorkflow;

  const cleanProposedDate =
    scheduleImpactType === 'revised_target_date'
      ? proposedProjectTargetDate.trim().slice(0, 20)
      : '';

  const resolvedProposedMinutes =
    proposedAdditionalMinutes !== undefined
      ? proposedAdditionalMinutes !== null
        ? Math.max(0, Math.round(proposedAdditionalMinutes))
        : null
      : estimatedHours !== null && Number.isFinite(estimatedHours)
        ? Math.max(0, Math.round(Number(estimatedHours) * 60))
        : request.proposedAdditionalMinutes;

  const updatedRequest: SupportRequest = {
    ...request,
    requestType: 'change_request',
    category: 'change_request',
    projectId: project.id,
    projectName: project.name.trim().slice(0, 160),
    changeWorkflowState: nextWorkflow,
    status: mapChangeWorkflowToSupportStatus(nextWorkflow),
    scopeAssessment,
    assessmentSummary: assessmentSummary.trim().slice(0, 4000),
    proposedScopeAndDeliverables: proposedScopeAndDeliverables.trim().slice(0, 4000),
    proposedExclusions: proposedExclusions.trim().slice(0, 3000),
    scheduleImpactType,
    baselineProjectTargetDate: (
      request.baselineProjectTargetDate ||
      project.targetDate ||
      ''
    )
      .trim()
      .slice(0, 20),
    proposedProjectTargetDate: cleanProposedDate,
    scheduleImpactNotes: scheduleImpactNotes.trim().slice(0, 2000),
    ...(resolvedProposedMinutes !== undefined
      ? {
          proposedAdditionalMinutes: resolvedProposedMinutes,
          baselineProjectBudgetMinutes:
            request.baselineProjectBudgetMinutes !== undefined
              ? request.baselineProjectBudgetMinutes
              : project.estimatedMinutes ?? null,
          baselineProjectBudgetRevisionNumber:
            request.baselineProjectBudgetRevisionNumber !== undefined
              ? request.baselineProjectBudgetRevisionNumber
              : project.budgetRevisionNumber ?? 0,
        }
      : {}),
    ...(scopeAssessment === 'included_in_agreement'
      ? {
          linkedQuoteId: '',
          linkedQuoteNumber: '',
          linkedQuoteRevisionNumber: 0,
        }
      : {}),
    updatedAt: nowISO,
  };

  const billingAssessment: SupportRequestBillingAssessment =
    scopeAssessment === 'included_in_agreement'
      ? 'included'
      : scopeAssessment === 'additional_billable_work'
        ? 'additional_billable'
        : 'awaiting_assessment';

  const internalDoc: SupportRequestInternal = {
    id: request.id,
    requestId: request.id,
    workspaceId,
    clientId: request.clientId,
    priority: priority || internal?.priority || 'medium',
    assigneeName: (assigneeName !== undefined ? assigneeName : internal?.assigneeName || '')
      .trim()
      .slice(0, 120),
    timeSpentMinutes:
      timeSpentMinutes !== undefined
        ? Math.max(0, Math.round(timeSpentMinutes))
        : internal?.timeSpentMinutes || 0,
    ...(internal?.legacyUnattributedMinutes !== undefined
      ? { legacyUnattributedMinutes: internal.legacyUnattributedMinutes }
      : {}),
    billingAssessment,
    linkedTaskId: internal?.linkedTaskId || '',
    linkedQuoteId:
      scopeAssessment === 'included_in_agreement'
        ? ''
        : request.linkedQuoteId || internal?.linkedQuoteId || '',
    internalSummary: internal?.internalSummary || '',
    estimatedHours:
      estimatedHours !== null && Number.isFinite(estimatedHours)
        ? Math.max(0, Number(estimatedHours))
        : resolvedProposedMinutes !== null && resolvedProposedMinutes !== undefined
          ? Math.round((resolvedProposedMinutes / 60) * 100) / 100
          : null,
    estimatedDirectCostMinor:
      estimatedDirectCostMinor !== null && Number.isFinite(estimatedDirectCostMinor)
        ? Math.max(0, Math.trunc(estimatedDirectCostMinor))
        : null,
    internalAssessmentNotes: internalAssessmentNotes.trim().slice(0, 4000),
    updatedBy: actorUid,
    updatedAt: nowISO,
  };

  const act = buildActivityDoc({
    workspaceId,
    actorUid,
    actorName,
    eventType: 'change_request.assessed',
    entityType: 'support_request',
    entityId: request.id,
    clientId: request.clientId,
    summary: `Updated scope & schedule assessment for Change Request ${request.requestNumber} (${scopeAssessment.replace(/_/g, ' ')}).`,
    nowISO,
  });

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'workspaces', workspaceId, 'support_requests', request.id), updatedRequest);
    batch.set(
      doc(db, 'workspaces', workspaceId, 'support_request_internal', request.id),
      internalDoc,
      { merge: true }
    );
    batch.set(doc(db, 'workspaces', workspaceId, 'activities', act.id), act);
    await batch.commit();
    return updatedRequest;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `workspaces/${workspaceId}/support_requests/${request.id}`
    );
    throw err;
  }
}

/**
 * Links an eligible Quote for the same workspace and client to a Change Request.
 */
export async function linkQuoteToChangeRequestRecord(params: {
  workspaceId: string;
  request: SupportRequest;
  quote: Quote;
  actorUid: string;
  actorName: string;
}): Promise<SupportRequest> {
  const { workspaceId, request, quote, actorUid, actorName } = params;
  if (quote.workspaceId !== workspaceId || quote.clientId !== request.clientId) {
    throw new Error('Cannot link a quote belonging to a different workspace or client.');
  }
  if (!quote.isCurrentRevision) {
    throw new Error('Select the current quote revision to link to this Change Request.');
  }

  const nowISO = new Date().toISOString();
  const updatedRequest: SupportRequest = {
    ...request,
    requestType: 'change_request',
    category: 'change_request',
    scopeAssessment: 'additional_billable_work',
    linkedQuoteId: quote.id,
    linkedQuoteNumber: quote.quoteNumber,
    linkedQuoteRevisionNumber: quote.revisionNumber,
    proposedScopeAndDeliverables:
      request.proposedScopeAndDeliverables || quote.scopeAndDeliverables || '',
    proposedExclusions: request.proposedExclusions || quote.exclusions || '',
    updatedAt: nowISO,
  };

  const act = buildActivityDoc({
    workspaceId,
    actorUid,
    actorName,
    eventType: 'change_request.quote_linked',
    entityType: 'support_request',
    entityId: request.id,
    clientId: request.clientId,
    summary: `Linked quote ${quote.quoteNumber}${
      quote.revisionNumber > 1 ? ` (Rev ${quote.revisionNumber})` : ''
    } to Change Request ${request.requestNumber}.`,
    nowISO,
  });

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'workspaces', workspaceId, 'support_requests', request.id), updatedRequest);
    batch.set(
      doc(db, 'workspaces', workspaceId, 'support_request_internal', request.id),
      {
        id: request.id,
        requestId: request.id,
        workspaceId,
        clientId: request.clientId,
        billingAssessment: 'additional_billable',
        linkedQuoteId: quote.id,
        updatedBy: actorUid,
        updatedAt: nowISO,
      },
      { merge: true }
    );
    batch.update(doc(db, 'workspaces', workspaceId, 'quotes', quote.id), {
      ...(request.projectId ? { linkedProjectId: request.projectId } : {}),
      linkedChangeRequestId: request.id,
      updatedBy: actorUid,
      updatedAt: nowISO,
    });
    if (quote.status !== 'draft') {
      const updatedQuote: Quote = {
        ...quote,
        ...(request.projectId ? { linkedProjectId: request.projectId } : {}),
        linkedChangeRequestId: request.id,
        updatedBy: actorUid,
        updatedAt: nowISO,
      };
      const portalQuote = buildPortalQuoteProjection(updatedQuote, nowISO.slice(0, 10), nowISO);
      if (portalQuote) {
        batch.set(doc(db, 'workspaces', workspaceId, 'portal_quotes', quote.id), portalQuote);
      }
    }
    batch.set(doc(db, 'workspaces', workspaceId, 'activities', act.id), act);
    await batch.commit();
    return updatedRequest;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `workspaces/${workspaceId}/support_requests/${request.id}`
    );
    throw err;
  }
}

/**
 * Publishes an immutable ChangeRequestProposalSnapshot and moves the Change Request to `'awaiting_client_decision'`.
 * If the Change Request is `'additional_billable_work'` and its linked quote is still a `'draft'`,
 * freezes and sends the quote in the same atomic batch so the Client Admin can review and accept both together.
 */
export async function publishChangeRequestProposalRecord(params: {
  workspace: Workspace;
  client: Client;
  request: SupportRequest;
  project: Project;
  linkedQuote?: Quote | null;
  actorUid: string;
  actorName: string;
}): Promise<SupportRequest> {
  const { workspace, client, request, project, linkedQuote, actorUid, actorName } = params;
  const nowISO = new Date().toISOString();
  const referenceDateISO = getWorkspaceTodayISO(workspace.timezone);

  const { updatedRequest, proposalSnapshot, quoteNeedsSend } = prepareChangeProposalPublication({
    request,
    project,
    linkedQuote,
    actorUid,
    actorName,
    referenceDateISO,
    nowISO,
  });

  const act = buildActivityDoc({
    workspaceId: workspace.id,
    actorUid,
    actorName,
    eventType: 'change_request.proposal_published',
    entityType: 'support_request',
    entityId: request.id,
    clientId: request.clientId,
    summary: `Published Change Proposal Rev ${proposalSnapshot.revisionNumber} for Change Request ${request.requestNumber} ("${request.subject}").`,
    nowISO,
  });

  const notifDedupeKey = `cr_proposal_${request.id}_rev${proposalSnapshot.revisionNumber}`;
  const notif = buildPortalNotificationRecord({
    workspaceId: workspace.id,
    clientId: request.clientId,
    eventType: 'change_request_proposal_published',
    title: `Action Required: Change Proposal ${request.requestNumber}`,
    message: `${workspace.name} published Change Proposal Rev ${proposalSnapshot.revisionNumber} for "${request.subject}".`,
    recipientScope: 'client',
    targetClientRole: 'client_admin',
    entityType: 'support_request',
    entityId: request.id,
    dedupeKey: notifDedupeKey,
    actorUid,
    nowISO,
  });

  try {
    const batch = writeBatch(db);
    batch.set(
      doc(db, 'workspaces', workspace.id, 'support_requests', request.id),
      updatedRequest
    );

    if (
      proposalSnapshot.scopeAssessment === 'additional_billable_work' &&
      linkedQuote
    ) {
      const quoteWithLinks: Quote = {
        ...linkedQuote,
        linkedProjectId: project.id,
        linkedChangeRequestId: request.id,
      };
      if (quoteNeedsSend) {
        const sentQuote = createSentQuoteSnapshot({
          quote: quoteWithLinks,
          workspace,
          client,
          actorUid,
          nowISO,
        });
        batch.set(doc(db, 'workspaces', workspace.id, 'quotes', sentQuote.id), sentQuote);
        const portalQuote = buildPortalQuoteProjection(sentQuote, referenceDateISO, nowISO);
        if (portalQuote) {
          batch.set(
            doc(db, 'workspaces', workspace.id, 'portal_quotes', sentQuote.id),
            portalQuote
          );
        }
      } else {
        batch.update(doc(db, 'workspaces', workspace.id, 'quotes', linkedQuote.id), {
          linkedProjectId: project.id,
          linkedChangeRequestId: request.id,
          updatedBy: actorUid,
          updatedAt: nowISO,
        });
        const portalQuote = buildPortalQuoteProjection(
          { ...quoteWithLinks, updatedBy: actorUid, updatedAt: nowISO },
          referenceDateISO,
          nowISO
        );
        if (portalQuote) {
          batch.set(
            doc(db, 'workspaces', workspace.id, 'portal_quotes', linkedQuote.id),
            portalQuote
          );
        }
      }
    }

    batch.set(
      doc(db, 'workspaces', workspace.id, 'portal_notifications', notif.id),
      notif
    );
    batch.set(doc(db, 'workspaces', workspace.id, 'activities', act.id), act);
    await batch.commit();
    return updatedRequest;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `workspaces/${workspace.id}/support_requests/${request.id}`
    );
    throw err;
  }
}

/**
 * Records an approval or decline decision on a published Change Request proposal.
 * - For Client Portal decisions (`actorType === 'client'`), ALWAYS executes via the trusted backend
 *   endpoint (`POST /api/portal/change-requests/decide`) using a server-side Firestore transaction.
 *   Never falls back to direct browser writes on backend or network failure; throws an accurate
 *   retryable error instead.
 * - For Studio manual decisions (`actorType === 'studio_manual'`), calls the trusted backend endpoint
 *   first and, only in the restricted AI Studio preview sandbox where cross-project ADC is unavailable,
 *   allows authorized studio members to commit the validated studio batch.
 */
export async function recordChangeRequestDecisionRecord(params: {
  workspaceId: string;
  request: SupportRequest;
  linkedQuote?: Quote | null;
  portalQuote?: PortalQuoteProjection | null;
  decision: 'approved' | 'declined';
  expectedProposalRevisionNumber: number;
  expectedQuoteId?: string;
  expectedQuoteRevisionNumber?: number;
  actorType: 'client' | 'studio_manual';
  user: User;
  clientMembership?: ClientMembership | null;
  portalConfig?: WorkspacePortalConfig | null;
  clientProfile?: PortalClientProfile | null;
  actorName: string;
  decisionSource?: ChangeRequestDecisionSource;
  reasonOrReference?: string;
}): Promise<SupportRequest> {
  const {
    workspaceId,
    request,
    linkedQuote,
    portalQuote,
    decision,
    expectedProposalRevisionNumber,
    expectedQuoteId,
    expectedQuoteRevisionNumber,
    actorType,
    user,
    clientMembership,
    portalConfig,
    clientProfile,
    actorName,
    decisionSource,
    reasonOrReference = '',
  } = params;

  try {
    const idToken = await user.getIdToken();
    const response = await fetch('/api/portal/change-requests/decide', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        workspaceId,
        requestId: request.id,
        decision,
        expectedProposalRevisionNumber,
        expectedQuoteId,
        expectedQuoteRevisionNumber,
        actorType,
        decisionSource,
        reasonOrReference,
      }),
    });

    const payload = await response.json().catch(() => ({}));
    if (response.ok && payload?.request) {
      return payload.request as SupportRequest;
    }

    if (actorType === 'client') {
      throw new Error(
        payload?.error ||
          'Unable to record your change proposal decision right now. Please try again.'
      );
    }

    const code = String(payload?.code || '');
    const isPreviewSandboxFallbackAllowed =
      code === 'PREVIEW_SANDBOX_BACKEND_RESTRICTED' ||
      code === 'BACKEND_ADC_CREDENTIALS_MISSING';

    if (!isPreviewSandboxFallbackAllowed) {
      throw new Error(payload?.error || 'Could not record Change Request decision.');
    }
  } catch (err: any) {
    if (actorType === 'client') {
      const msg =
        err instanceof Error &&
        !err.message.includes('Failed to fetch') &&
        !err.message.includes('NetworkError')
          ? err.message
          : 'Network error while contacting the verification server. Your decision was not recorded — please check your connection and try again.';
      throw new Error(msg);
    }
    if (
      err instanceof Error &&
      !err.message.includes('Failed to fetch') &&
      !err.message.includes('NetworkError')
    ) {
      throw err;
    }
  }

  // Studio-only fallback (`actorType === 'studio_manual'`) when running in the restricted preview sandbox
  const nowISO = new Date().toISOString();
  const referenceDateISO = nowISO.slice(0, 10);

  const decisionResult = prepareChangeProposalDecision({
    request,
    linkedQuote,
    portalQuote,
    decision,
    expectedProposalRevisionNumber,
    expectedQuoteId,
    expectedQuoteRevisionNumber,
    actorType,
    clientMembership,
    portalConfig,
    clientProfile,
    actorUid: user.uid,
    actorName,
    actorEmail: user.email || '',
    decisionSource,
    reasonOrReference,
    referenceDateISO,
    nowISO,
  });

  if (!decisionResult.valid || !decisionResult.updatedRequest) {
    throw new Error(decisionResult.error || 'Change proposal is not eligible for decision.');
  }

  if (decisionResult.idempotentNoOp) {
    return decisionResult.updatedRequest;
  }

  const updatedRequest = decisionResult.updatedRequest;
  const linkedQuoteId =
    request.currentProposal?.linkedQuoteId || request.linkedQuoteId || '';

  const notifDedupeKey = `cr_decision_${request.id}_rev${expectedProposalRevisionNumber}_${decision}`;
  const notif = buildPortalNotificationRecord({
    workspaceId,
    clientId: request.clientId,
    eventType:
      decision === 'approved'
        ? 'change_request_approved'
        : 'change_request_declined',
    title: `Change Request ${request.requestNumber} ${
      decision === 'approved' ? 'Approved' : 'Declined'
    }`,
    message: `${actorName} ${decision} Change Request ${request.requestNumber} ("${request.subject}").`,
    recipientScope: 'client',
    targetClientRole: 'client_admin',
    entityType: 'support_request',
    entityId: request.id,
    dedupeKey: notifDedupeKey,
    actorUid: user.uid,
    nowISO,
  });

  try {
    const batch = writeBatch(db);
    batch.set(
      doc(db, 'workspaces', workspaceId, 'support_requests', request.id),
      updatedRequest
    );
    const act = buildActivityDoc({
      workspaceId,
      actorUid: user.uid,
      actorName,
      eventType:
        decision === 'approved'
          ? 'change_request.approved_manual'
          : 'change_request.declined_manual',
      entityType: 'support_request',
      entityId: request.id,
      clientId: request.clientId,
      summary: `Recorded manual ${decision} for Change Request ${request.requestNumber} (Rev ${expectedProposalRevisionNumber} via ${decisionSource}): ${reasonOrReference.trim()}.`,
      nowISO,
    });
    batch.set(doc(db, 'workspaces', workspaceId, 'activities', act.id), act);

    if (linkedQuoteId && decisionResult.updatedQuoteFields) {
      batch.update(
        doc(db, 'workspaces', workspaceId, 'quotes', linkedQuoteId),
        decisionResult.updatedQuoteFields
      );
      if (decisionResult.updatedPortalQuote) {
        batch.update(
          doc(db, 'workspaces', workspaceId, 'portal_quotes', linkedQuoteId),
          decisionResult.updatedQuoteFields
        );
      }
    }

    batch.set(
      doc(db, 'workspaces', workspaceId, 'portal_notifications', notif.id),
      notif
    );
    await batch.commit();
    return updatedRequest;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `workspaces/${workspaceId}/support_requests/${request.id}`
    );
    throw err;
  }
}

/**
 * Applies an approved Change Request ("Apply approved change"):
 * - Creates or links deterministic tasks (`tsk_cr_*`) and client services (`srv_qconv_*` / `srv_cr_*`).
 * - Updates `project.targetDate` (and `portal_projects/{projectId}.targetDate` if published) when confirmed.
 * - Reconciles with `quote.conversion` so quote conversion and change-request application never duplicate services.
 */
export async function applyApprovedChangeRequestRecord(params: {
  workspaceId: string;
  request: SupportRequest;
  project: Project;
  portalProject?: PortalProjectProjection | null;
  linkedQuote?: Quote | null;
  existingTasks: Task[];
  existingServices: Service[];
  taskInputs: ChangeRequestTaskExecutionInput[];
  serviceInputs: ChangeRequestServiceExecutionInput[];
  applyTargetDateChange: boolean;
  confirmTargetDateOverwrite?: boolean;
  executionNotes?: string;
  actorUid: string;
  actorName: string;
}): Promise<SupportRequest> {
  const {
    workspaceId,
    request,
    project,
    portalProject,
    linkedQuote,
    existingTasks,
    existingServices,
    taskInputs,
    serviceInputs,
    applyTargetDateChange,
    confirmTargetDateOverwrite = false,
    executionNotes = '',
    actorUid,
    actorName,
  } = params;
  const nowISO = new Date().toISOString();

  const plan = prepareChangeRequestExecutionPlan({
    request,
    project,
    linkedQuote,
    existingTasks,
    existingServices,
    taskInputs,
    serviceInputs,
    applyTargetDateChange,
    confirmTargetDateOverwrite,
    executionNotes,
    actorUid,
    actorName,
    nowISO,
  });

  const act = buildActivityDoc({
    workspaceId,
    actorUid,
    actorName,
    eventType: 'change_request.applied',
    entityType: 'support_request',
    entityId: request.id,
    clientId: request.clientId,
    summary: `Applied approved Change Request ${request.requestNumber} on project "${project.name}" (${plan.resolvedTaskIds.length} task(s), ${plan.resolvedServiceIds.length} service(s)${
      plan.updatedProjectFields ? `, target date updated to ${plan.updatedProjectFields.targetDate}` : ''
    }).`,
    nowISO,
  });

  try {
    const batch = writeBatch(db);
    for (const task of plan.tasksToCreate) {
      batch.set(doc(db, 'workspaces', workspaceId, 'tasks', task.id), task);
    }
    for (const srv of plan.servicesToCreate) {
      batch.set(doc(db, 'workspaces', workspaceId, 'services', srv.id), srv);
      const portalSrv = buildPortalServiceProjection({
        service: srv,
        assetName: '',
        nowISO,
      });
      const portalSrvPricing = buildPortalServicePricingProjection({
        service: srv,
        charges: [],
        referenceDateISO: nowISO.slice(0, 10),
        nowISO,
      });
      batch.set(doc(db, 'workspaces', workspaceId, 'portal_services', srv.id), portalSrv);
      batch.set(
        doc(db, 'workspaces', workspaceId, 'portal_service_pricing', srv.id),
        portalSrvPricing
      );
    }
    if (plan.updatedProjectFields) {
      batch.update(
        doc(db, 'workspaces', workspaceId, 'projects', project.id),
        plan.updatedProjectFields
      );
      if (portalProject) {
        batch.update(
          doc(db, 'workspaces', workspaceId, 'portal_projects', project.id),
          {
            targetDate: plan.updatedProjectFields.targetDate,
            updatedBy: actorUid,
            updatedAt: nowISO,
          }
        );
      }
    }
    if (linkedQuote && plan.updatedQuoteConversion) {
      batch.update(doc(db, 'workspaces', workspaceId, 'quotes', linkedQuote.id), {
        conversion: plan.updatedQuoteConversion,
        updatedBy: actorUid,
        updatedAt: nowISO,
      });
    }
    batch.set(
      doc(db, 'workspaces', workspaceId, 'support_requests', request.id),
      plan.updatedRequest
    );
    batch.set(doc(db, 'workspaces', workspaceId, 'activities', act.id), act);
    await batch.commit();
    return plan.updatedRequest;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `workspaces/${workspaceId}/support_requests/${request.id}`
    );
    throw err;
  }
}

/**
 * Creates or links a Charge in Billing for an approved billable Change Request (`chg_cr_${requestId}`),
 * preventing duplicate charges across quote conversions, one-time services, and change requests.
 */
export async function createOrLinkChangeRequestChargeRecord(params: {
  workspaceId: string;
  request: SupportRequest;
  project: Project;
  linkedQuote?: Quote | null;
  existingCharges: Charge[];
  existingServices: Service[];
  issueDateISO: string;
  dueDateISO: string;
  description?: string;
  externalInvoiceRef?: string;
  amountMinor?: number;
  actorUid: string;
  actorName: string;
}): Promise<{
  alreadyExists: boolean;
  charge: Charge;
  updatedRequest: SupportRequest;
}> {
  const {
    workspaceId,
    request,
    project,
    linkedQuote,
    existingCharges,
    existingServices,
    issueDateISO,
    dueDateISO,
    description,
    externalInvoiceRef,
    amountMinor,
    actorUid,
    actorName,
  } = params;
  const nowISO = new Date().toISOString();

  const plan = prepareChangeRequestCharge({
    request,
    project,
    linkedQuote,
    existingCharges,
    existingServices,
    actorUid,
    actorName,
    nowISO,
    issueDateISO,
    dueDateISO,
    description,
    externalInvoiceRef,
    amountMinor,
  });

  const act = buildActivityDoc({
    workspaceId,
    actorUid,
    actorName,
    eventType: plan.alreadyExists
      ? 'change_request.charge_linked'
      : 'change_request.charge_created',
    entityType: 'charge',
    entityId: plan.chargeRecord.id,
    clientId: request.clientId,
    summary: plan.alreadyExists
      ? `Linked existing charge "${plan.chargeRecord.description}" (${formatMoneyMinor(
          plan.chargeRecord.amountMinor,
          plan.chargeRecord.currency
        )}) to Change Request ${request.requestNumber}.`
      : `Created charge "${plan.chargeRecord.description}" (${formatMoneyMinor(
          plan.chargeRecord.amountMinor,
          plan.chargeRecord.currency
        )}) for approved Change Request ${request.requestNumber}.`,
    nowISO,
  });

  try {
    const batch = writeBatch(db);
    if (!plan.alreadyExists) {
      batch.set(
        doc(db, 'workspaces', workspaceId, 'charges', plan.chargeRecord.id),
        plan.chargeRecord
      );
      const portalCharge = buildPortalChargeProjection(
        plan.chargeRecord,
        nowISO,
        issueDateISO
      );
      batch.set(
        doc(db, 'workspaces', workspaceId, 'portal_charges', plan.chargeRecord.id),
        portalCharge
      );
    }
    for (const srvId of plan.servicesToLinkChargeId) {
      batch.update(doc(db, 'workspaces', workspaceId, 'services', srvId), {
        linkedChargeId: plan.chargeRecord.id,
        updatedAt: nowISO,
      });
    }
    if (linkedQuote && plan.updatedQuoteConversion) {
      batch.update(doc(db, 'workspaces', workspaceId, 'quotes', linkedQuote.id), {
        conversion: plan.updatedQuoteConversion,
        updatedBy: actorUid,
        updatedAt: nowISO,
      });
    }
    if (!plan.alreadyExists) {
      const chargeNotif = buildPortalNotificationRecord({
        workspaceId,
        recipientScope: 'client',
        clientId: request.clientId,
        targetClientRole: 'client_admin',
        category: 'billing',
        dedupeKey: `charge_issued:${plan.chargeRecord.id}`,
        eventType: 'billing.charge_issued',
        title: `New Charge Issued · ${formatMoneyMinor(plan.chargeRecord.amountMinor, plan.chargeRecord.currency)}`,
        summary: `${plan.chargeRecord.description} (${formatMoneyMinor(plan.chargeRecord.amountMinor, plan.chargeRecord.currency)}) — due ${plan.chargeRecord.dueDate}.`,
        entityType: 'charge',
        entityId: plan.chargeRecord.id,
        actorUid,
        actorName,
        nowISO,
      });
      batch.set(
        doc(db, 'workspaces', workspaceId, 'portal_notifications', chargeNotif.id),
        chargeNotif
      );
    }
    batch.set(
      doc(db, 'workspaces', workspaceId, 'support_requests', request.id),
      plan.updatedRequest
    );
    batch.set(doc(db, 'workspaces', workspaceId, 'activities', act.id), act);
    await batch.commit();

    return {
      alreadyExists: plan.alreadyExists,
      charge: plan.chargeRecord,
      updatedRequest: plan.updatedRequest,
    };
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.WRITE,
      `workspaces/${workspaceId}/charges/${plan.chargeRecord.id}`
    );
    throw err;
  }
}

/**
 * Transitions a Change Request to `'under_review'`, `'completed'`, or `'cancelled'`.
 */
export async function updateChangeRequestWorkflowStateRecord(params: {
  workspaceId: string;
  request: SupportRequest;
  nextState: 'under_review' | 'completed' | 'cancelled';
  actorUid: string;
  actorName: string;
}): Promise<SupportRequest> {
  const { workspaceId, request, nextState, actorUid, actorName } = params;
  const nowISO = new Date().toISOString();

  const updatedRequest: SupportRequest = {
    ...request,
    changeWorkflowState: nextState,
    status: mapChangeWorkflowToSupportStatus(nextState),
    updatedAt: nowISO,
  };

  const act = buildActivityDoc({
    workspaceId,
    actorUid,
    actorName,
    eventType: `change_request.${nextState}`,
    entityType: 'support_request',
    entityId: request.id,
    clientId: request.clientId,
    summary: `Marked Change Request ${request.requestNumber} as ${formatChangeWorkflowLabel(
      nextState
    )}.`,
    nowISO,
  });

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'workspaces', workspaceId, 'support_requests', request.id), updatedRequest);
    if (nextState === 'completed' && request.clientId) {
      const completedNotif = buildPortalNotificationRecord({
        workspaceId,
        recipientScope: 'client',
        clientId: request.clientId,
        targetClientRole: 'all',
        category: 'change_requests',
        dedupeKey: `cr_completed:${request.id}:${nowISO}`,
        eventType: 'change_request.completed',
        title: `Change Request ${request.requestNumber} Completed`,
        summary: `Change Request "${request.subject}" (${request.requestNumber}) has been completed.`,
        entityType: 'change_request',
        entityId: request.id,
        actorUid,
        actorName,
        nowISO,
      });
      batch.set(
        doc(db, 'workspaces', workspaceId, 'portal_notifications', completedNotif.id),
        completedNotif
      );
    }
    batch.set(doc(db, 'workspaces', workspaceId, 'activities', act.id), act);
    await batch.commit();
    return updatedRequest;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `workspaces/${workspaceId}/support_requests/${request.id}`
    );
    throw err;
  }
}

// ============================================================================
// TIME TRACKING, PROJECT BUDGETS, SERVICE EFFORT & OWNER COST RATES REPOSITORY
// ============================================================================

/**
 * Helper to apply linked Task and SupportRequestInternal aggregate `timeSpentMinutes`
 * while preserving `legacyUnattributedMinutes` so pre-existing unattributed time is never lost or double-counted.
 */
function appendLinkedAggregateTimeUpdatesToBatch(params: {
  batch: ReturnType<typeof writeBatch>;
  workspaceId: string;
  timeEntry: TimeEntry;
  existingTimeEntries: TimeEntry[];
  tasks: Task[];
  requestInternals: Record<string, SupportRequestInternal>;
  actorUid: string;
  nowISO: string;
}): void {
  const {
    batch,
    workspaceId,
    timeEntry,
    existingTimeEntries,
    tasks,
    requestInternals,
    actorUid,
    nowISO,
  } = params;

  const entriesWithoutCurrent = existingTimeEntries.filter((e) => e.id !== timeEntry.id);
  const entriesWithCurrent = [...entriesWithoutCurrent, timeEntry];

  if (timeEntry.taskId) {
    const linkedTask = tasks.find((t) => t.id === timeEntry.taskId);
    if (linkedTask) {
      const priorBreakdown = resolveTaskTimeBreakdown(linkedTask, entriesWithoutCurrent);
      const nextBreakdown = resolveTaskTimeBreakdown(
        {
          ...linkedTask,
          legacyUnattributedMinutes: priorBreakdown.legacyUnattributedMinutes,
        },
        entriesWithCurrent
      );
      batch.update(doc(db, 'workspaces', workspaceId, 'tasks', linkedTask.id), {
        legacyUnattributedMinutes: priorBreakdown.legacyUnattributedMinutes,
        timeSpentMinutes: nextBreakdown.totalMinutes,
        updatedAt: nowISO,
      });
    }
  }

  const effectiveReqId = timeEntry.requestId || timeEntry.changeRequestId;
  if (effectiveReqId) {
    const existingInternal = requestInternals[effectiveReqId];
    if (existingInternal) {
      const priorBreakdown = resolveSupportRequestTimeBreakdown(
        effectiveReqId,
        existingInternal,
        entriesWithoutCurrent
      );
      const nextBreakdown = resolveSupportRequestTimeBreakdown(
        effectiveReqId,
        {
          ...existingInternal,
          legacyUnattributedMinutes: priorBreakdown.legacyUnattributedMinutes,
        },
        entriesWithCurrent
      );
      batch.update(
        doc(db, 'workspaces', workspaceId, 'support_request_internal', effectiveReqId),
        {
          legacyUnattributedMinutes: priorBreakdown.legacyUnattributedMinutes,
          timeSpentMinutes: nextBreakdown.totalMinutes,
          updatedBy: actorUid,
          updatedAt: nowISO,
        }
      );
    }
  }
}

/**
 * Creates a manual `TimeEntry` record in `/workspaces/{workspaceId}/time_entries/{entryId}`.
 * - Validates work context (same workspace & client across Project, Task, Request, Change Request, Service).
 * - Preserves `legacyUnattributedMinutes` on linked Task / SupportRequestInternal while keeping `timeSpentMinutes` in sync.
 * - If `isOwner` is true, also writes an immutable `TimeEntryCostSnapshot` in `/time_entry_costs/{entryId}`.
 * - Never creates a Charge, Payment, Quote, or Service.
 */
export async function createTimeEntryRecord(params: {
  workspaceId: string;
  workspaceCurrency: CurrencyCode;
  isOwner: boolean;
  userId: string;
  userDisplayName: string;
  workDate: string;
  durationMinutes: number;
  description: string;
  classification: TimeEntryClassification;
  clientId?: string;
  projectId?: string;
  taskId?: string;
  requestId?: string;
  changeRequestId?: string;
  serviceId?: string;
  servicePeriodKey?: string;
  existingTimeEntries: TimeEntry[];
  projects: Project[];
  tasks: Task[];
  requests: SupportRequest[];
  requestInternals: Record<string, SupportRequestInternal>;
  services: Service[];
  renewals: RenewalRecord[];
  costRates?: MemberCostRate[];
  actorUid: string;
  actorName: string;
}): Promise<TimeEntry> {
  const {
    workspaceId,
    workspaceCurrency,
    isOwner,
    userId,
    userDisplayName,
    workDate,
    durationMinutes,
    description,
    classification,
    existingTimeEntries,
    projects,
    tasks,
    requests,
    requestInternals,
    services,
    renewals,
    costRates = [],
    actorUid,
    actorName,
  } = params;

  const nowISO = new Date().toISOString();
  const prep = validateAndPrepareTimeEntry({
    workspaceId,
    userId,
    userDisplayName,
    workDate,
    durationMinutes,
    description,
    classification,
    clientId: params.clientId,
    projectId: params.projectId,
    taskId: params.taskId,
    requestId: params.requestId,
    changeRequestId: params.changeRequestId,
    serviceId: params.serviceId,
    servicePeriodKey: params.servicePeriodKey,
    actorUid,
    nowISO,
    projects,
    tasks,
    requests,
    services,
    renewals,
  });

  if (!prep.valid || !prep.timeEntry) {
    throw new Error(prep.error || 'Invalid time entry.');
  }

  const timeEntry = prep.timeEntry;
  const act = buildActivityDoc({
    workspaceId,
    actorUid,
    actorName,
    eventType: 'time_entry.created',
    entityType: 'time_entry',
    entityId: timeEntry.id,
    clientId: timeEntry.clientId,
    summary: `Logged ${formatDurationMinutes(timeEntry.durationMinutes)} by ${
      timeEntry.userDisplayName
    } on ${timeEntry.workDate} (${timeEntry.description.slice(0, 80)}).`,
    isDemo: timeEntry.isDemo,
    nowISO,
  });

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'workspaces', workspaceId, 'time_entries', timeEntry.id), timeEntry);

    appendLinkedAggregateTimeUpdatesToBatch({
      batch,
      workspaceId,
      timeEntry,
      existingTimeEntries,
      tasks,
      requestInternals,
      actorUid,
      nowISO,
    });

    if (isOwner) {
      const costSnapshot = buildTimeEntryCostSnapshot({
        entry: timeEntry,
        currency: workspaceCurrency,
        costRates,
        actorUid,
        nowISO,
      });
      batch.set(
        doc(db, 'workspaces', workspaceId, 'time_entry_costs', timeEntry.id),
        costSnapshot
      );
    }

    batch.set(doc(db, 'workspaces', workspaceId, 'activities', act.id), act);
    await batch.commit();
    return timeEntry;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.CREATE,
      `workspaces/${workspaceId}/time_entries/${timeEntry.id}`
    );
    throw err;
  }
}

/**
 * Updates/corrects an existing `TimeEntry`, recording a `TimeEntryRevisionRecord` in `revisionHistory`.
 */
export async function updateTimeEntryRecord(params: {
  workspaceId: string;
  workspaceCurrency: CurrencyCode;
  isOwner: boolean;
  existingEntry: TimeEntry;
  userId?: string;
  userDisplayName?: string;
  workDate?: string;
  durationMinutes?: number;
  description?: string;
  classification?: TimeEntryClassification;
  projectId?: string;
  taskId?: string;
  requestId?: string;
  changeRequestId?: string;
  serviceId?: string;
  servicePeriodKey?: string;
  reason?: string;
  existingTimeEntries: TimeEntry[];
  projects: Project[];
  tasks: Task[];
  requests: SupportRequest[];
  requestInternals: Record<string, SupportRequestInternal>;
  services: Service[];
  renewals: RenewalRecord[];
  costRates?: MemberCostRate[];
  actorUid: string;
  actorName: string;
}): Promise<TimeEntry> {
  const {
    workspaceId,
    workspaceCurrency,
    isOwner,
    existingEntry,
    existingTimeEntries,
    projects,
    tasks,
    requests,
    requestInternals,
    services,
    renewals,
    costRates = [],
    actorUid,
    actorName,
  } = params;

  const nowISO = new Date().toISOString();
  const prep = prepareTimeEntryUpdate({
    existingEntry,
    userId: params.userId,
    userDisplayName: params.userDisplayName,
    workDate: params.workDate,
    durationMinutes: params.durationMinutes,
    description: params.description,
    classification: params.classification,
    projectId: params.projectId,
    taskId: params.taskId,
    requestId: params.requestId,
    changeRequestId: params.changeRequestId,
    serviceId: params.serviceId,
    servicePeriodKey: params.servicePeriodKey,
    reason: params.reason,
    actorUid,
    actorName,
    nowISO,
    projects,
    tasks,
    requests,
    services,
    renewals,
  });

  if (!prep.valid || !prep.updatedEntry) {
    throw new Error(prep.error || 'Could not update time entry.');
  }

  const updatedEntry = prep.updatedEntry;
  const act = buildActivityDoc({
    workspaceId,
    actorUid,
    actorName,
    eventType: 'time_entry.updated',
    entityType: 'time_entry',
    entityId: updatedEntry.id,
    clientId: updatedEntry.clientId,
    summary: `Updated time entry (Rev ${updatedEntry.revisionNumber}): ${formatDurationMinutes(
      existingEntry.durationMinutes
    )} → ${formatDurationMinutes(updatedEntry.durationMinutes)} on ${updatedEntry.workDate}.`,
    isDemo: updatedEntry.isDemo,
    nowISO,
  });

  try {
    const batch = writeBatch(db);
    batch.set(
      doc(db, 'workspaces', workspaceId, 'time_entries', updatedEntry.id),
      updatedEntry
    );

    appendLinkedAggregateTimeUpdatesToBatch({
      batch,
      workspaceId,
      timeEntry: updatedEntry,
      existingTimeEntries,
      tasks,
      requestInternals,
      actorUid,
      nowISO,
    });

    if (isOwner) {
      const costSnapshot = buildTimeEntryCostSnapshot({
        entry: updatedEntry,
        currency: workspaceCurrency,
        costRates,
        actorUid,
        nowISO,
      });
      batch.set(
        doc(db, 'workspaces', workspaceId, 'time_entry_costs', updatedEntry.id),
        costSnapshot
      );
    }

    batch.set(doc(db, 'workspaces', workspaceId, 'activities', act.id), act);
    await batch.commit();
    return updatedEntry;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `workspaces/${workspaceId}/time_entries/${updatedEntry.id}`
    );
    throw err;
  }
}

/**
 * Deletes a `TimeEntry` record and reconciles linked Task / SupportRequestInternal aggregate `timeSpentMinutes`.
 */
export async function deleteTimeEntryRecord(params: {
  workspaceId: string;
  isOwner: boolean;
  entry: TimeEntry;
  existingTimeEntries: TimeEntry[];
  tasks: Task[];
  requestInternals: Record<string, SupportRequestInternal>;
  actorUid: string;
  actorName: string;
}): Promise<void> {
  const {
    workspaceId,
    isOwner,
    entry,
    existingTimeEntries,
    tasks,
    requestInternals,
    actorUid,
    actorName,
  } = params;

  const nowISO = new Date().toISOString();
  const remainingEntries = existingTimeEntries.filter((e) => e.id !== entry.id);

  const act = buildActivityDoc({
    workspaceId,
    actorUid,
    actorName,
    eventType: 'time_entry.deleted',
    entityType: 'time_entry',
    entityId: entry.id,
    clientId: entry.clientId,
    summary: `Deleted time entry of ${formatDurationMinutes(entry.durationMinutes)} by ${
      entry.userDisplayName
    } on ${entry.workDate}.`,
    isDemo: entry.isDemo,
    nowISO,
  });

  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'workspaces', workspaceId, 'time_entries', entry.id));

    if (entry.taskId) {
      const linkedTask = tasks.find((t) => t.id === entry.taskId);
      if (linkedTask) {
        const nextBreakdown = resolveTaskTimeBreakdown(linkedTask, remainingEntries);
        batch.update(doc(db, 'workspaces', workspaceId, 'tasks', linkedTask.id), {
          timeSpentMinutes: nextBreakdown.totalMinutes,
          updatedAt: nowISO,
        });
      }
    }

    const effectiveReqId = entry.requestId || entry.changeRequestId;
    if (effectiveReqId && requestInternals[effectiveReqId]) {
      const existingInternal = requestInternals[effectiveReqId];
      const nextBreakdown = resolveSupportRequestTimeBreakdown(
        effectiveReqId,
        existingInternal,
        remainingEntries
      );
      batch.update(
        doc(db, 'workspaces', workspaceId, 'support_request_internal', effectiveReqId),
        {
          timeSpentMinutes: nextBreakdown.totalMinutes,
          updatedBy: actorUid,
          updatedAt: nowISO,
        }
      );
    }

    if (isOwner) {
      batch.delete(doc(db, 'workspaces', workspaceId, 'time_entry_costs', entry.id));
    }

    batch.set(doc(db, 'workspaces', workspaceId, 'activities', act.id), act);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.DELETE,
      `workspaces/${workspaceId}/time_entries/${entry.id}`
    );
    throw err;
  }
}

/**
 * Starts a persisted single-running timer (`ActiveWorkspaceTimer`) at `/workspaces/{workspaceId}/active_timers/{userId}`.
 * Enforces at most one active timer per user per workspace without per-second database writes.
 */
export async function startWorkspaceTimerRecord(params: {
  workspaceId: string;
  userId: string;
  userDisplayName: string;
  existingTimer?: ActiveWorkspaceTimer | null;
  description?: string;
  classification?: TimeEntryClassification;
  clientId?: string;
  projectId?: string;
  taskId?: string;
  requestId?: string;
  changeRequestId?: string;
  serviceId?: string;
  servicePeriodKey?: string;
  clients?: Client[];
  projects: Project[];
  tasks: Task[];
  requests: SupportRequest[];
  services: Service[];
  renewals: RenewalRecord[];
  todayISO?: string;
}): Promise<ActiveWorkspaceTimer> {
  const {
    workspaceId,
    userId,
    userDisplayName,
    existingTimer,
    projects,
    tasks,
    requests,
    services,
    renewals,
  } = params;

  const nowISO = new Date().toISOString();
  const prep = prepareStartWorkspaceTimer({
    workspaceId,
    userId,
    userDisplayName,
    existingTimer,
    description: params.description,
    classification: params.classification,
    clientId: params.clientId,
    projectId: params.projectId,
    taskId: params.taskId,
    requestId: params.requestId,
    changeRequestId: params.changeRequestId,
    serviceId: params.serviceId,
    servicePeriodKey: params.servicePeriodKey,
    startedAtISO: nowISO,
    projects,
    tasks,
    requests,
    services,
    renewals,
  });

  if (!prep.valid || !prep.activeTimer) {
    throw new Error(prep.error || 'Could not start timer.');
  }

  try {
    await setDoc(
      doc(db, 'workspaces', workspaceId, 'active_timers', userId),
      prep.activeTimer
    );
    return prep.activeTimer;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.CREATE,
      `workspaces/${workspaceId}/active_timers/${userId}`
    );
    throw err;
  }
}

/**
 * Stops an active timer and atomically creates its finalized `TimeEntry` (`te_timer_${timerSessionId}`)
 * while deleting `/workspaces/{workspaceId}/active_timers/{userId}`.
 */
export async function stopWorkspaceTimerRecord(params: {
  workspaceId: string;
  workspaceCurrency: CurrencyCode;
  isOwner: boolean;
  activeTimer: ActiveWorkspaceTimer;
  confirmedDurationMinutes?: number;
  confirmLongRunningDuration?: boolean;
  workDateISO?: string;
  description?: string;
  classification?: TimeEntryClassification;
  projectId?: string;
  taskId?: string;
  requestId?: string;
  changeRequestId?: string;
  serviceId?: string;
  servicePeriodKey?: string;
  existingTimeEntries: TimeEntry[];
  projects: Project[];
  tasks: Task[];
  requests: SupportRequest[];
  requestInternals: Record<string, SupportRequestInternal>;
  services: Service[];
  renewals: RenewalRecord[];
  costRates?: MemberCostRate[];
  actorUid: string;
  actorName: string;
}): Promise<TimeEntry> {
  const {
    workspaceId,
    workspaceCurrency,
    isOwner,
    activeTimer,
    existingTimeEntries,
    projects,
    tasks,
    requests,
    requestInternals,
    services,
    renewals,
    costRates = [],
    actorUid,
    actorName,
  } = params;

  const stoppedAtISO = new Date().toISOString();
  const prep = prepareStopWorkspaceTimer({
    activeTimer,
    stoppedAtISO,
    workDateISO: params.workDateISO,
    confirmedDurationMinutes: params.confirmedDurationMinutes,
    confirmLongRunningDuration: params.confirmLongRunningDuration,
    description: params.description,
    classification: params.classification,
    projectId: params.projectId,
    taskId: params.taskId,
    requestId: params.requestId,
    changeRequestId: params.changeRequestId,
    serviceId: params.serviceId,
    servicePeriodKey: params.servicePeriodKey,
    projects,
    tasks,
    requests,
    services,
    renewals,
  });

  if (!prep.valid || !prep.timeEntry) {
    throw new Error(prep.error || 'Could not stop timer.');
  }

  const timeEntry = prep.timeEntry;
  const act = buildActivityDoc({
    workspaceId,
    actorUid,
    actorName,
    eventType: 'time_entry.stopped_timer',
    entityType: 'time_entry',
    entityId: timeEntry.id,
    clientId: timeEntry.clientId,
    summary: `Stopped timer and logged ${formatDurationMinutes(
      timeEntry.durationMinutes
    )} by ${timeEntry.userDisplayName} (${timeEntry.description.slice(0, 80)}).`,
    isDemo: timeEntry.isDemo,
    nowISO: stoppedAtISO,
  });

  try {
    const batch = writeBatch(db);
    batch.delete(
      doc(db, 'workspaces', workspaceId, 'active_timers', activeTimer.userId)
    );
    batch.set(
      doc(db, 'workspaces', workspaceId, 'time_entries', timeEntry.id),
      timeEntry
    );

    appendLinkedAggregateTimeUpdatesToBatch({
      batch,
      workspaceId,
      timeEntry,
      existingTimeEntries,
      tasks,
      requestInternals,
      actorUid,
      nowISO: stoppedAtISO,
    });

    if (isOwner) {
      const costSnapshot = buildTimeEntryCostSnapshot({
        entry: timeEntry,
        currency: workspaceCurrency,
        costRates,
        actorUid,
        nowISO: stoppedAtISO,
      });
      batch.set(
        doc(db, 'workspaces', workspaceId, 'time_entry_costs', timeEntry.id),
        costSnapshot
      );
    }

    batch.set(doc(db, 'workspaces', workspaceId, 'activities', act.id), act);
    await batch.commit();
    return timeEntry;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.WRITE,
      `workspaces/${workspaceId}/time_entries/${timeEntry.id}`
    );
    throw err;
  }
}

/**
 * Discards an active running timer without creating a `TimeEntry`.
 */
export async function discardWorkspaceTimerRecord(params: {
  workspaceId: string;
  userId: string;
}): Promise<void> {
  const { workspaceId, userId } = params;
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId, 'active_timers', userId));
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.DELETE,
      `workspaces/${workspaceId}/active_timers/${userId}`
    );
    throw err;
  }
}

/**
 * Updates a Project's effort budget (`estimatedMinutes`, `budgetWarningThresholdPercent`, `budgetBaselineDate`)
 * and appends a `ProjectBudgetRevisionRecord` to `project.budgetHistory`.
 */
export async function updateProjectEffortBudgetRecord(params: {
  workspaceId: string;
  project: Project;
  estimatedMinutes: number | null;
  warningThresholdPercent?: number;
  budgetBaselineDate?: string;
  reason?: string;
  resetBaseline?: boolean;
  actorUid: string;
  actorName: string;
}): Promise<Project> {
  const {
    workspaceId,
    project,
    estimatedMinutes,
    warningThresholdPercent,
    budgetBaselineDate,
    reason,
    resetBaseline,
    actorUid,
    actorName,
  } = params;

  const nowISO = new Date().toISOString();
  const prep = prepareProjectEffortBudgetUpdate({
    project,
    estimatedMinutes,
    warningThresholdPercent,
    budgetBaselineDate,
    reason,
    resetBaseline,
    actorUid,
    actorName,
    nowISO,
  });

  if (!prep.valid || !prep.updatedProjectFields) {
    throw new Error(prep.error || 'Could not update project effort budget.');
  }

  const updatedProject: Project = {
    ...project,
    ...prep.updatedProjectFields,
  };

  const act = buildActivityDoc({
    workspaceId,
    actorUid,
    actorName,
    eventType: 'project.budget_updated',
    entityType: 'project',
    entityId: project.id,
    clientId: project.clientId,
    summary:
      estimatedMinutes === null
        ? `Cleared effort budget on project "${project.name}".`
        : `Updated effort budget on project "${project.name}" to ${formatDurationMinutes(
            estimatedMinutes
          )} (Rev ${prep.updatedProjectFields.budgetRevisionNumber}, warning threshold ${
            prep.updatedProjectFields.budgetWarningThresholdPercent
          }%).`,
    isDemo: project.isDemo,
    nowISO,
  });

  try {
    const batch = writeBatch(db);
    batch.update(
      doc(db, 'workspaces', workspaceId, 'projects', project.id),
      prep.updatedProjectFields
    );
    batch.set(doc(db, 'workspaces', workspaceId, 'activities', act.id), act);
    await batch.commit();
    return updatedProject;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `workspaces/${workspaceId}/projects/${project.id}`
    );
    throw err;
  }
}

/**
 * Explicitly applies an approved Change Request's additional hours to its linked Project's effort budget.
 * - Idempotent: will not duplicate budget hours if already applied.
 * - Conflict-safe: protects against overwriting a newer project budget revision without confirmation.
 */
export async function applyChangeRequestHoursToProjectBudgetRecord(params: {
  workspaceId?: string;
  request?: SupportRequest;
  changeRequest?: SupportRequest;
  internal?: SupportRequestInternal | null;
  project: Project;
  overrideAdditionalMinutes?: number;
  confirmOverwrite?: boolean;
  confirmBudgetConflictOverwrite?: boolean;
  notes?: string;
  actorUid: string;
  actorName: string;
}): Promise<{
  alreadyApplied: boolean;
  additionalMinutesApplied: number;
  updatedProject: Project;
  updatedRequest: SupportRequest;
}> {
  const {
    project,
    overrideAdditionalMinutes,
    notes,
    actorUid,
    actorName,
  } = params;
  const request = params.request || params.changeRequest!;
  const workspaceId = params.workspaceId || project.workspaceId;
  const confirmOverwrite =
    params.confirmOverwrite ?? params.confirmBudgetConflictOverwrite ?? false;
  const fallbackInternalMinutes =
    params.internal?.estimatedHours && params.internal.estimatedHours > 0
      ? Math.round(params.internal.estimatedHours * 60)
      : undefined;
  const resolvedOverrideMinutes =
    overrideAdditionalMinutes ??
    (request.proposedAdditionalMinutes == null &&
    request.approvedProposalSnapshot?.proposedAdditionalMinutes == null &&
    request.currentProposal?.proposedAdditionalMinutes == null
      ? fallbackInternalMinutes
      : undefined);

  const nowISO = new Date().toISOString();
  const prep = prepareApplyChangeRequestHoursToProjectBudget({
    request,
    project,
    overrideAdditionalMinutes: resolvedOverrideMinutes,
    confirmOverwrite,
    notes,
    actorUid,
    actorName,
    nowISO,
  });

  if (!prep.valid) {
    const err = new Error(prep.error || 'Could not apply Change Request hours to project budget.') as Error & {
      hasConflict?: boolean;
    };
    err.hasConflict = prep.hasConflict;
    throw err;
  }

  if (prep.alreadyApplied || !prep.updatedProjectFields || !prep.updatedRequest) {
    return {
      alreadyApplied: true,
      additionalMinutesApplied: prep.additionalMinutesApplied,
      updatedProject: project,
      updatedRequest: request,
    };
  }

  const updatedProject: Project = {
    ...project,
    ...prep.updatedProjectFields,
  };

  const act = buildActivityDoc({
    workspaceId,
    actorUid,
    actorName,
    eventType: 'project.budget_change_request_applied',
    entityType: 'project',
    entityId: project.id,
    clientId: project.clientId,
    summary: `Applied +${formatDurationMinutes(
      prep.additionalMinutesApplied
    )} from approved Change Request ${request.requestNumber} to project "${
      project.name
    }" budget (new budget: ${formatDurationMinutes(
      updatedProject.estimatedMinutes
    )}, Rev ${updatedProject.budgetRevisionNumber}).`,
    isDemo: project.isDemo,
    nowISO,
  });

  try {
    const batch = writeBatch(db);
    batch.update(
      doc(db, 'workspaces', workspaceId, 'projects', project.id),
      prep.updatedProjectFields
    );
    batch.set(
      doc(db, 'workspaces', workspaceId, 'support_requests', request.id),
      prep.updatedRequest
    );
    batch.set(doc(db, 'workspaces', workspaceId, 'activities', act.id), act);
    await batch.commit();

    return {
      alreadyApplied: false,
      additionalMinutesApplied: prep.additionalMinutesApplied,
      updatedProject,
      updatedRequest: prep.updatedRequest,
    };
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `workspaces/${workspaceId}/projects/${project.id}`
    );
    throw err;
  }
}

/**
 * Updates a recurring service's included support allowance (`includedMinutesPerPeriod`)
 * and current-period snapshot without modifying historical `RenewalRecord` allowance snapshots.
 */
export async function updateServiceAllowanceRecord(params: {
  workspaceId: string;
  service: Service;
  includedMinutesPerPeriod: number | null;
  updateCurrentPeriodSnapshot?: boolean;
  actorUid: string;
  actorName: string;
}): Promise<Service> {
  const {
    workspaceId,
    service,
    includedMinutesPerPeriod,
    updateCurrentPeriodSnapshot = true,
    actorUid,
    actorName,
  } = params;

  const nowISO = new Date().toISOString();
  const prep = prepareServiceAllowanceUpdate({
    service,
    includedMinutesPerPeriod,
    updateCurrentPeriodSnapshot,
    nowISO,
  });

  if (!prep.valid || !prep.updatedServiceFields) {
    throw new Error(prep.error || 'Could not update service support allowance.');
  }

  const updatedService: Service = {
    ...service,
    ...prep.updatedServiceFields,
  };

  const allowanceDesc =
    includedMinutesPerPeriod === null
      ? 'No allowance configured'
      : includedMinutesPerPeriod === 0
        ? '0h included (all support billable)'
        : `${formatDurationMinutes(includedMinutesPerPeriod)} per period`;

  const act = buildActivityDoc({
    workspaceId,
    actorUid,
    actorName,
    eventType: 'service.allowance_updated',
    entityType: 'service',
    entityId: service.id,
    clientId: service.clientId,
    summary: `Updated recurring support allowance for "${service.name}" to ${allowanceDesc}.`,
    isDemo: service.isDemo,
    nowISO,
  });

  try {
    const batch = writeBatch(db);
    batch.update(
      doc(db, 'workspaces', workspaceId, 'services', service.id),
      prep.updatedServiceFields
    );
    batch.set(doc(db, 'workspaces', workspaceId, 'activities', act.id), act);
    await batch.commit();
    return updatedService;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `workspaces/${workspaceId}/services/${service.id}`
    );
    throw err;
  }
}

/**
 * Creates or updates an Owner-only `MemberCostRate` record in `/workspaces/{workspaceId}/member_cost_rates/{rateId}`.
 */
export async function saveMemberCostRateRecord(params: {
  workspaceId: string;
  existingRate?: MemberCostRate | null;
  userId: string;
  userDisplayName: string;
  userEmail?: string;
  hourlyCostMinor: number;
  currency: CurrencyCode;
  effectiveFrom: string;
  effectiveTo?: string;
  notes?: string;
  actorUid: string;
  actorName: string;
}): Promise<MemberCostRate> {
  const {
    workspaceId,
    existingRate,
    userId,
    userDisplayName,
    userEmail,
    hourlyCostMinor,
    currency,
    effectiveFrom,
    effectiveTo,
    notes,
    actorUid,
    actorName,
  } = params;

  const nowISO = new Date().toISOString();
  const prep = validateAndPrepareMemberCostRate({
    id: existingRate?.id,
    workspaceId,
    userId,
    userDisplayName,
    userEmail,
    hourlyCostMinor,
    currency,
    effectiveFrom,
    effectiveTo,
    notes,
    isDemo: existingRate?.isDemo ?? false,
    actorUid,
    nowISO,
  });

  if (!prep.valid || !prep.costRate) {
    throw new Error(prep.error || 'Invalid member cost rate.');
  }

  const rateRecord: MemberCostRate = existingRate
    ? {
        ...prep.costRate,
        createdBy: existingRate.createdBy,
        createdAt: existingRate.createdAt,
      }
    : prep.costRate;

  try {
    await setDoc(
      doc(db, 'workspaces', workspaceId, 'member_cost_rates', rateRecord.id),
      rateRecord
    );
    return rateRecord;
  } catch (err) {
    handleFirestoreError(
      err,
      existingRate ? OperationType.UPDATE : OperationType.CREATE,
      `workspaces/${workspaceId}/member_cost_rates/${rateRecord.id}`
    );
    throw err;
  }
}

/**
 * Deletes an Owner-only `MemberCostRate` record.
 */
export async function deleteMemberCostRateRecord(params: {
  workspaceId: string;
  rateId: string;
}): Promise<void> {
  const { workspaceId, rateId } = params;
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId, 'member_cost_rates', rateId));
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.DELETE,
      `workspaces/${workspaceId}/member_cost_rates/${rateId}`
    );
    throw err;
  }
}

// ============================================================================
// Quote Follow-Ups, Manual Communication History, Decline Reasons & Tasks Link
// ============================================================================

/**
 * Updates internal quote follow-up fields (`responsibleMemberUid`, `responsibleMemberName`,
 * `nextFollowUpDate`, `nextActionNote`) without creating a commercial revision or altering
 * the frozen client-facing quote snapshot.
 */
export async function updateQuoteFollowUpRecord(params: {
  quote: Quote;
  action: 'schedule' | 'reschedule' | 'clear' | 'assign_member';
  responsibleMemberUid?: string;
  nextFollowUpDate?: string;
  nextActionNote?: string;
  workspaceMembers: WorkspaceMember[];
  workspaceTimezone?: string;
  clientName?: string;
  existingTasks?: Task[];
  existingNotifications?: PortalNotification[];
  actorUid: string;
  actorName: string;
}): Promise<Quote> {
  const {
    quote,
    action,
    responsibleMemberUid,
    nextFollowUpDate,
    nextActionNote,
    workspaceMembers,
    workspaceTimezone = 'Europe/Athens',
    clientName = 'Client',
    existingTasks = [],
    existingNotifications = [],
    actorUid,
    actorName,
  } = params;

  const nowISO = new Date().toISOString();
  const workspaceTodayISO = getWorkspaceTodayISO(workspaceTimezone);

  const { updatedQuote, updatedFields } = prepareQuoteFollowUpUpdate({
    quote,
    action,
    responsibleMemberUid,
    nextFollowUpDate,
    nextActionNote,
    workspaceMembers,
    actorUid,
    nowISO,
  });

  const actionDesc =
    action === 'clear'
      ? `Cleared scheduled follow-up on quote ${quote.quoteNumber}`
      : action === 'assign_member'
      ? `Updated responsible studio member on quote ${quote.quoteNumber} to ${
          updatedFields.responsibleMemberName || 'Unassigned'
        }`
      : `${action === 'reschedule' ? 'Rescheduled' : 'Scheduled'} follow-up for quote ${
          quote.quoteNumber
        } on ${updatedFields.nextFollowUpDate}${
          updatedFields.responsibleMemberName
            ? ` (${updatedFields.responsibleMemberName})`
            : ''
        }`;

  const act = buildActivityDoc({
    workspaceId: quote.workspaceId,
    actorUid,
    actorName,
    eventType: `quote.followup_${action}`,
    entityType: 'quote',
    entityId: quote.id,
    clientId: quote.clientId,
    summary: `${actionDesc}.`,
    isDemo: quote.isDemo,
    nowISO,
  });

  const obsoleteNotifIds = findObsoleteQuoteFollowUpNotificationIds({
    quote: updatedQuote,
    existingNotifications,
    workspaceTodayISO,
  });

  const reminderNotif = buildQuoteFollowUpReminderNotification({
    quote: updatedQuote,
    clientName: quote.clientSnapshot?.name || clientName,
    workspaceTodayISO,
    existingTasks,
    actorUid,
    nowISO,
  });

  try {
    const batch = writeBatch(db);
    batch.update(
      doc(db, 'workspaces', quote.workspaceId, 'quotes', quote.id),
      updatedFields
    );
    for (const notifId of obsoleteNotifIds) {
      batch.delete(doc(db, 'workspaces', quote.workspaceId, 'portal_notifications', notifId));
    }
    if (
      reminderNotif &&
      !existingNotifications.some((n) => n.id === reminderNotif.id)
    ) {
      batch.set(
        doc(db, 'workspaces', quote.workspaceId, 'portal_notifications', reminderNotif.id),
        reminderNotif
      );
    }
    batch.set(doc(db, 'workspaces', quote.workspaceId, 'activities', act.id), act);
    await batch.commit();
    return updatedQuote;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `workspaces/${quote.workspaceId}/quotes/${quote.id}`
    );
    throw err;
  }
}

/**
 * Records a manual communication interaction (`QuoteCommunicationLog`) on a quote in
 * `/workspaces/{workspaceId}/quote_communications/{commId}` and atomically updates the quote's
 * derived `lastContactDate`, `lastContactAt`, `lastContactChannel`, `lastContactSummary`,
 * and explicit next follow-up decision (`keep`, `reschedule`, or `clear`).
 */
export async function recordQuoteCommunicationRecord(params: {
  quote: Quote;
  contactedAt: string;
  workspaceTimezone?: string;
  channel: QuoteContactChannel;
  summary: string;
  outcome: string;
  nextFollowUpDecision: QuoteFollowUpNextActionDecision;
  rescheduledFollowUpDate?: string;
  nextActionNote?: string;
  existingLogs?: QuoteCommunicationLog[];
  clientName?: string;
  existingTasks?: Task[];
  existingNotifications?: PortalNotification[];
  actorUid: string;
  actorName: string;
}): Promise<{ communicationLog: QuoteCommunicationLog; updatedQuote: Quote }> {
  const {
    quote,
    contactedAt,
    workspaceTimezone = 'Europe/Athens',
    channel,
    summary,
    outcome,
    nextFollowUpDecision,
    rescheduledFollowUpDate,
    nextActionNote,
    existingLogs = [],
    clientName = 'Client',
    existingTasks = [],
    existingNotifications = [],
    actorUid,
    actorName,
  } = params;

  const nowISO = new Date().toISOString();
  const workspaceTodayISO = getWorkspaceTodayISO(workspaceTimezone);
  const commId = generateSafeId('qcomm');

  const { communicationLog, updatedQuote, updatedQuoteFields } =
    prepareQuoteCommunicationLog({
      id: commId,
      quote,
      contactedAt,
      workspaceTimezone,
      channel,
      summary,
      outcome,
      nextFollowUpDecision,
      rescheduledFollowUpDate,
      nextActionNote,
      existingLogs,
      actorUid,
      actorName,
      nowISO,
    });

  const channelLabel = formatQuoteContactChannelLabel(channel);
  const followUpDispositionNote =
    nextFollowUpDecision === 'reschedule'
      ? ` · Next follow-up rescheduled to ${updatedQuoteFields.nextFollowUpDate}`
      : nextFollowUpDecision === 'clear'
      ? ' · Next follow-up cleared'
      : updatedQuoteFields.nextFollowUpDate
      ? ` · Kept next follow-up on ${updatedQuoteFields.nextFollowUpDate}`
      : '';

  const act = buildActivityDoc({
    workspaceId: quote.workspaceId,
    actorUid,
    actorName,
    eventType: 'quote.communication_logged',
    entityType: 'quote_communication',
    entityId: communicationLog.id,
    clientId: quote.clientId,
    summary: `Manually recorded ${channelLabel} contact for quote ${quote.quoteNumber} (${communicationLog.contactDate}): "${communicationLog.summary}"${followUpDispositionNote}.`,
    isDemo: quote.isDemo,
    nowISO,
  });

  const obsoleteNotifIds = findObsoleteQuoteFollowUpNotificationIds({
    quote: updatedQuote,
    existingNotifications,
    workspaceTodayISO,
  });

  const reminderNotif = buildQuoteFollowUpReminderNotification({
    quote: updatedQuote,
    clientName: quote.clientSnapshot?.name || clientName,
    workspaceTodayISO,
    existingTasks,
    actorUid,
    nowISO,
  });

  try {
    const batch = writeBatch(db);
    batch.set(
      doc(db, 'workspaces', quote.workspaceId, 'quote_communications', communicationLog.id),
      communicationLog
    );
    batch.update(
      doc(db, 'workspaces', quote.workspaceId, 'quotes', quote.id),
      updatedQuoteFields
    );
    for (const notifId of obsoleteNotifIds) {
      batch.delete(doc(db, 'workspaces', quote.workspaceId, 'portal_notifications', notifId));
    }
    if (
      reminderNotif &&
      !existingNotifications.some((n) => n.id === reminderNotif.id)
    ) {
      batch.set(
        doc(db, 'workspaces', quote.workspaceId, 'portal_notifications', reminderNotif.id),
        reminderNotif
      );
    }
    batch.set(doc(db, 'workspaces', quote.workspaceId, 'activities', act.id), act);
    await batch.commit();
    return { communicationLog, updatedQuote };
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.CREATE,
      `workspaces/${quote.workspaceId}/quote_communications/${communicationLog.id}`
    );
    throw err;
  }
}

/**
 * Creates or updates a linked follow-up `Task` from a quote's follow-up panel.
 * Prevents duplicate open follow-up tasks for the same quote and links `linkedFollowUpTaskId` on the quote.
 */
export async function createOrUpdateQuoteFollowUpTaskRecord(params: {
  quote: Quote;
  client?: Client;
  existingTasks: Task[];
  workspaceTimezone?: string;
  actorUid: string;
  actorName: string;
}): Promise<{ mode: 'create' | 'update_existing'; task: Task; updatedQuote: Quote }> {
  const {
    quote,
    client,
    existingTasks,
    workspaceTimezone = 'Europe/Athens',
    actorUid,
    actorName,
  } = params;

  const nowISO = new Date().toISOString();
  const workspaceTodayISO = getWorkspaceTodayISO(workspaceTimezone);

  const plan = prepareQuoteFollowUpTaskPlan({
    quote,
    client,
    existingTasks,
    actorUid,
    nowISO,
    workspaceTodayISO,
  });

  const act = buildActivityDoc({
    workspaceId: quote.workspaceId,
    actorUid,
    actorName,
    eventType:
      plan.mode === 'create'
        ? 'quote.followup_task_created'
        : 'quote.followup_task_updated',
    entityType: 'task',
    entityId: plan.task.id,
    clientId: quote.clientId,
    summary: `${
      plan.mode === 'create' ? 'Created' : 'Updated existing'
    } linked follow-up task for quote ${quote.quoteNumber} (due ${plan.task.dueDate}).`,
    isDemo: quote.isDemo,
    nowISO,
  });

  const updatedQuote: Quote = {
    ...quote,
    linkedFollowUpTaskId: plan.quoteLinkedTaskId,
    updatedBy: actorUid,
    updatedAt: nowISO,
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'workspaces', quote.workspaceId, 'tasks', plan.task.id), plan.task);
    batch.update(doc(db, 'workspaces', quote.workspaceId, 'quotes', quote.id), {
      linkedFollowUpTaskId: plan.quoteLinkedTaskId,
      updatedBy: actorUid,
      updatedAt: nowISO,
    });
    batch.set(doc(db, 'workspaces', quote.workspaceId, 'activities', act.id), act);
    await batch.commit();
    return {
      mode: plan.mode,
      task: plan.task,
      updatedQuote,
    };
  } catch (err) {
    handleFirestoreError(
      err,
      plan.mode === 'create' ? OperationType.CREATE : OperationType.UPDATE,
      `workspaces/${quote.workspaceId}/tasks/${plan.task.id}`
    );
    throw err;
  }
}

/**
 * Updates the studio-only structured decline reason (`declineReasonCategory` and `declineReasonNotes`)
 * on an already-declined quote while preserving client-supplied `decisionReference` intact.
 */
export async function updateQuoteDeclineReasonRecord(params: {
  quote: Quote;
  declineReasonCategory: QuoteDeclineReasonCategory | '';
  declineReasonNotes: string;
  actorUid: string;
  actorName: string;
}): Promise<Quote> {
  const { quote, declineReasonCategory, declineReasonNotes, actorUid, actorName } = params;
  if (quote.status !== 'declined') {
    throw new Error('Decline reason can only be updated on a declined quote.');
  }
  const nowISO = new Date().toISOString();
  const updated = recordQuoteDecisionState({
    quote,
    decision: 'declined',
    actorUid,
    actorName,
    decisionDateISO: quote.decisionDate || nowISO.slice(0, 10),
    declineReasonCategory,
    declineReasonNotes,
    allowLinkedChangeRequestQuoteDecision: true,
    nowISO,
  });

  const reasonLabel = declineReasonCategory
    ? formatQuoteDeclineReasonLabel(declineReasonCategory)
    : 'Cleared';

  const act = buildActivityDoc({
    workspaceId: quote.workspaceId,
    actorUid,
    actorName,
    eventType: 'quote.decline_reason_updated',
    entityType: 'quote',
    entityId: quote.id,
    clientId: quote.clientId,
    summary: `Updated internal decline reason for quote ${quote.quoteNumber}: ${reasonLabel}.`,
    isDemo: quote.isDemo,
    nowISO,
  });

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'workspaces', quote.workspaceId, 'quotes', quote.id), {
      declineReasonCategory: updated.declineReasonCategory || '',
      declineReasonNotes: updated.declineReasonNotes || '',
      updatedBy: actorUid,
      updatedAt: nowISO,
    });
    batch.set(doc(db, 'workspaces', quote.workspaceId, 'activities', act.id), act);
    await batch.commit();
    return updated;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `workspaces/${quote.workspaceId}/quotes/${quote.id}`
    );
    throw err;
  }
}

// ============================================================================
// Leads / Inquiries Repository Operations
// ============================================================================

export async function createManualLeadViaBackend(params: {
  user: User;
  workspaceId: string;
  input: ManualLeadCreateInput;
  clientRequestId?: string;
}): Promise<Lead> {
  const { user, workspaceId, input, clientRequestId } = params;

  const validation = validateManualLeadInput(input);
  if (!validation.valid) {
    throw new Error(validation.errors.join(' '));
  }

  const idToken = await user.getIdToken(true);
  const response = await fetch('/api/workspaces/leads/create', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      workspaceId,
      lead: input,
      clientRequestId,
    }),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload?.lead) {
    const err = new Error(payload?.error || 'Failed to create manual lead.') as Error & {
      code?: string;
    };
    err.code = payload?.code;
    throw err;
  }

  return payload.lead as Lead;
}

export async function updateLeadDetailsRecord(params: {
  workspaceId: string;
  lead: Lead;
  input: ManualLeadUpdateInput;
  actorUid: string;
  actorName: string;
}): Promise<void> {
  const { workspaceId, lead, input, actorUid, actorName } = params;
  const validation = validateManualLeadInput(input);
  if (!validation.valid || !validation.normalized) {
    throw new Error(validation.errors.join(' ') || 'Invalid lead details.');
  }

  const normalized = validation.normalized;
  const nowISO = new Date().toISOString();
  const leadPath = `workspaces/${workspaceId}/leads/${lead.id}`;

  const patch: Record<string, unknown> = {
    contactName: normalized.contactName,
    contactEmail: normalized.contactEmail,
    contactPhone: normalized.contactPhone,
    companyName: normalized.companyName,
    projectTitle: normalized.projectTitle,
    projectBrief: normalized.projectBrief,
    selectedServices: normalized.selectedServices,
    budgetRange: normalized.budgetRange,
    targetTimeline: normalized.targetTimeline,
    portfolioReference: normalized.portfolioReference,
    updatedByUid: actorUid,
    updatedByName: actorName,
    updatedAt: nowISO,
  };

  if (lead.source === 'manual' && normalized.leadChannel) {
    patch.leadChannel = normalized.leadChannel;
  }

  const act: ActivityEvent = {
    id: `act_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    workspaceId,
    actorUid,
    actorName,
    eventType: 'lead.updated',
    entityType: 'workspace',
    entityId: lead.id,
    clientId: '',
    summary: `Updated lead details for "${normalized.contactName}".`.slice(0, 400),
    isDemo: false,
    createdAt: nowISO,
  };

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'workspaces', workspaceId, 'leads', lead.id), patch);
    batch.set(doc(db, 'workspaces', workspaceId, 'activities', act.id), act);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, leadPath);
    throw err;
  }
}

export async function updateLeadStatusRecord(params: {
  workspaceId: string;
  leadId: string;
  status: LeadStatus;
  closedReason?: string;
  actorUid: string;
  actorName: string;
}): Promise<void> {
  const { workspaceId, leadId, status, closedReason, actorUid, actorName } = params;
  const nowISO = new Date().toISOString();
  const leadPath = `workspaces/${workspaceId}/leads/${leadId}`;

  const patch: Record<string, unknown> = {
    status,
    updatedByUid: actorUid,
    updatedByName: actorName,
    updatedAt: nowISO,
  };
  if (closedReason !== undefined) {
    patch.closedReason = closedReason.trim().slice(0, 500);
  }

  const act: ActivityEvent = {
    id: `act_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    workspaceId,
    actorUid,
    actorName,
    eventType: 'lead.status_updated',
    entityType: 'workspace',
    entityId: leadId,
    clientId: '',
    summary: `Changed lead status to "${status}".`,
    isDemo: false,
    createdAt: nowISO,
  };

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'workspaces', workspaceId, 'leads', leadId), patch);
    batch.set(doc(db, 'workspaces', workspaceId, 'activities', act.id), act);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, leadPath);
    throw err;
  }
}

export async function updateLeadInternalNotesRecord(params: {
  workspaceId: string;
  leadId: string;
  internalNotes: string;
  actorUid: string;
  actorName: string;
}): Promise<void> {
  const { workspaceId, leadId, internalNotes, actorUid, actorName } = params;
  const nowISO = new Date().toISOString();
  const leadPath = `workspaces/${workspaceId}/leads/${leadId}`;

  try {
    await updateDoc(doc(db, 'workspaces', workspaceId, 'leads', leadId), {
      internalNotes: internalNotes.slice(0, 5000),
      updatedByUid: actorUid,
      updatedByName: actorName,
      updatedAt: nowISO,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, leadPath);
    throw err;
  }
}

export async function convertLeadToClientRecord(params: {
  lead: Lead;
  mode: 'create_new' | 'link_existing';
  existingClientId?: string;
  existingClientName?: string;
  newClientData?: {
    name: string;
    contactName: string;
    email: string;
    phone?: string;
    billingAddress?: string;
    taxId?: string;
    notes?: string;
  };
  actorUid: string;
  actorName: string;
}): Promise<{ client: Client | null; targetClientId: string; targetClientName: string }> {
  const { lead, mode, existingClientId, existingClientName, newClientData, actorUid, actorName } = params;
  const nowISO = new Date().toISOString();

  const plan = prepareLeadClientConversion({
    lead,
    mode,
    existingClientId,
    existingClientName,
    newClientData,
    actorUid,
    actorName,
    nowISO,
  });

  if (!plan.valid) {
    throw new Error(plan.error || 'Failed to prepare lead conversion.');
  }

  const batch = writeBatch(db);
  const leadRef = doc(db, 'workspaces', lead.workspaceId, 'leads', lead.id);
  batch.update(leadRef, plan.leadUpdatePatch);

  let createdClient: Client | null = null;

  if (mode === 'create_new' && plan.newClientDraft) {
    const clientRef = doc(db, 'workspaces', lead.workspaceId, 'clients', plan.targetClientId);
    createdClient = plan.newClientDraft as Client;
    batch.set(clientRef, createdClient);

    // Also initialize client portal profile projection if portal is configured
    const portalClientRef = doc(db, 'workspaces', lead.workspaceId, 'portal_clients', plan.targetClientId);
    batch.set(portalClientRef, {
      id: plan.targetClientId,
      workspaceId: lead.workspaceId,
      name: createdClient.name,
      contactName: createdClient.contactName,
      email: createdClient.email,
      phone: createdClient.phone,
      billingAddress: createdClient.billingAddress,
      taxId: createdClient.taxId,
      status: 'active',
      portalEnabled: true,
      isDemo: false,
      updatedBy: actorUid,
      updatedAt: nowISO,
    });
  }

  const act: ActivityEvent = {
    id: `act_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    workspaceId: lead.workspaceId,
    actorUid,
    actorName,
    eventType: 'lead.converted',
    entityType: 'client',
    entityId: plan.targetClientId,
    clientId: plan.targetClientId,
    summary: `Converted lead from "${lead.contactName}" to client "${plan.targetClientName}".`,
    isDemo: false,
    createdAt: nowISO,
  };
  batch.set(doc(db, 'workspaces', lead.workspaceId, 'activities', act.id), act);

  try {
    await batch.commit();
    return {
      client: createdClient,
      targetClientId: plan.targetClientId,
      targetClientName: plan.targetClientName,
    };
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.WRITE,
      `workspaces/${lead.workspaceId}/leads/${lead.id}`
    );
    throw err;
  }
}

export async function deleteLeadRecord(params: {
  workspaceId: string;
  leadId: string;
}): Promise<void> {
  const { workspaceId, leadId } = params;
  const leadPath = `workspaces/${workspaceId}/leads/${leadId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId, 'leads', leadId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, leadPath);
    throw err;
  }
}


