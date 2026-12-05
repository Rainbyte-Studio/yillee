import React, { useMemo, useState } from 'react';
import { useWorkspace } from '../context/WorkspaceContext';
import {
  addSupportRequestPublicReplyRecord,
  completePortalProjectClientActionRecord,
  createClientInvitationRecord,
  createSupportRequestRecord,
  markPortalNotificationReadRecord,
  recordChangeRequestDecisionRecord,
  recordClientPortalQuoteDecisionRecord,
  reopenSupportRequestRecord,
} from '../services/workspaceRepository';
import {
  ClientMembership,
  ClientPortalRole,
  PortalChargeProjection,
  PortalNotification,
  PortalProjectClientAction,
  PortalProjectProjection,
  PortalQuoteProjection,
  PortalSectionId,
  PortalServiceProjection,
  SupportRequest,
  SupportRequestCategory,
  SupportRequestReply,
  SupportRequestType,
  SupportRequestUrgency,
} from '../types/domain';
import {
  canAccessClientPortalSection,
  canClientAdminInviteMembers,
  computeClientPortalOverviewMetrics,
  evaluateChangeProposalEligibility,
  formatClientPortalChangeStatusLabel,
  formatMoneyMinor,
  formatScheduleImpactLabel,
  formatScopeAssessmentLabel,
  prepareServiceChangeOrNonRenewalRequest,
  resolveChangeWorkflowState,
  resolveRequestType,
  validateAndResolveNotificationNavigation,
} from '../domain/businessLogic';
import {
  NotificationCenterBell,
  NotificationsPageView,
} from './NotificationCenter';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import {
  APP_ENVIRONMENT_LABEL,
  APP_VERSION,
  OFFICIAL_SUPPORT_EMAIL,
} from '../config/appMeta';

export function ClientPortalView() {
  const {
    user,
    profile,
    activeClientMembership,
    clientMemberships,
    selectClientMembership,
    memberships,
    switchSurface,
    themePreference,
    resolvedTheme,
    setThemePreference,
    logout,
    portalConfig,
    portalClients,
    portalAssets,
    portalServices,
    portalServicePricing,
    portalCharges,
    portalPayments,
    portalProjects,
    portalQuotes,
    supportRequests,
    portalNotifications,
    notificationsLoading,
    notificationsError,
    retryNotifications,
    markNotificationRead,
    markNotificationGroupRead,
    markAllNotificationsRead,
    notificationPreferences,
    updateNotificationPreference,
    clientInvitations,
    clientMembershipsInWorkspace,
  } = useWorkspace();

  const [activeTab, setActiveTab] = useState<PortalSectionId>('overview');
  const [portalNoticeBanner, setPortalNoticeBanner] = useState<string | null>(null);

  // Multi-membership context switcher dropdown
  const [showOrgSwitcher, setShowOrgSwitcher] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);

  // My Services Modals
  const [serviceChangeModal, setServiceChangeModal] = useState<{
    service: PortalServiceProjection;
    type: 'plan_change' | 'non_renewal';
  } | null>(null);
  const [serviceChangeNotes, setServiceChangeNotes] = useState('');
  const [serviceChangeSubmitting, setServiceChangeSubmitting] = useState(false);

  // My Requests State
  const [isCreatingRequest, setIsCreatingRequest] = useState(false);
  const [requestType, setRequestType] = useState<SupportRequestType>('support');
  const [requestProjectId, setRequestProjectId] = useState('');
  const [requestSubject, setRequestSubject] = useState('');
  const [requestDescription, setRequestDescription] = useState('');
  const [requestCategory, setRequestCategory] = useState<SupportRequestCategory>('support');
  const [requestUrgency, setRequestUrgency] = useState<SupportRequestUrgency>('standard');
  const [requestAssetId, setRequestAssetId] = useState('');
  const [requestServiceId, setRequestServiceId] = useState('');
  const [requestError, setRequestError] = useState<string | null>(null);
  const [requestSubmitting, setRequestSubmitting] = useState(false);

  // Request Details State
  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(null);
  const selectedRequest = useMemo(
    () => supportRequests.find((r) => r.id === selectedRequestId) || null,
    [supportRequests, selectedRequestId]
  );
  const [replies, setReplies] = useState<SupportRequestReply[]>([]);
  const [replyMessage, setReplyMessage] = useState('');
  const [replySubmitting, setReplySubmitting] = useState(false);
  const [reopenReason, setReopenReason] = useState('');
  const [showReopenInput, setShowReopenInput] = useState(false);

  // Change Request Proposal Decision State (Client Admin)
  const [changeDecisionNotes, setChangeDecisionNotes] = useState('');
  const [changeDecisionSubmitting, setChangeDecisionSubmitting] = useState(false);
  const [changeDecisionError, setChangeDecisionError] = useState<string | null>(null);

  // Quote Decision State
  const [selectedQuoteForDecision, setSelectedQuoteForDecision] = useState<{
    quote: PortalQuoteProjection;
    action: 'accepted' | 'declined';
  } | null>(null);
  const [quoteDecisionNotes, setQuoteDecisionNotes] = useState('');
  const [quoteDecisionSubmitting, setQuoteDecisionSubmitting] = useState(false);

  // Project Action Response State
  const [respondingAction, setRespondingAction] = useState<{
    project: PortalProjectProjection;
    action: PortalProjectClientAction;
  } | null>(null);
  const [actionResponseNotes, setActionResponseNotes] = useState('');
  const [actionResponseSubmitting, setActionResponseSubmitting] = useState(false);

  // Invite Team Member State
  const [isInvitingMember, setIsInvitingMember] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<ClientPortalRole>('client_member');
  const [inviteSuccessLink, setInviteSuccessLink] = useState<{
    url: string;
    expiresAt: string;
    email: string;
  } | null>(null);
  const [inviteSubmitting, setInviteSubmitting] = useState(false);

  // Active membership data
  const clientRole: ClientPortalRole = activeClientMembership?.role || 'client_member';
  const isClientAdmin = clientRole === 'client_admin';
  const workspaceId = activeClientMembership?.workspaceId || '';
  const clientId = activeClientMembership?.clientId || '';
  const clientProfile = portalClients[0] || null;
  const publishedClientProjects = useMemo(
    () => portalProjects.filter((p) => p.isPublished && p.clientId === clientId),
    [portalProjects, clientId]
  );
  const canViewCommercialDetails =
    isClientAdmin &&
    (canAccessClientPortalSection(portalConfig, 'quotes', clientRole) ||
      canAccessClientPortalSection(portalConfig, 'billing', clientRole));

  // Subscribe to public replies of selected support request
  React.useEffect(() => {
    if (!workspaceId || !selectedRequestId) {
      setReplies([]);
      return;
    }
    const unsub = onSnapshot(
      collection(db, 'workspaces', workspaceId, 'support_requests', selectedRequestId, 'replies'),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as SupportRequestReply)
          .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
        setReplies(list);
      },
      (err) => console.warn('Error fetching replies:', err)
    );
    return () => unsub();
  }, [workspaceId, selectedRequestId]);

  // Overview metrics & attention items calculation
  const overviewData = useMemo(() => {
    return computeClientPortalOverviewMetrics({
      services: portalServices,
      servicePricing: portalServicePricing,
      charges: portalCharges,
      projects: portalProjects,
      quotes: portalQuotes,
      requests: supportRequests,
      role: clientRole,
      portalConfig,
    });
  }, [
    portalServices,
    portalServicePricing,
    portalCharges,
    portalProjects,
    portalQuotes,
    supportRequests,
    clientRole,
    portalConfig,
  ]);

  // Navigation tabs allowed
  const navTabs: Array<{ id: PortalSectionId; label: string }> = useMemo(() => {
    const list: Array<{ id: PortalSectionId; label: string }> = [];
    if (canAccessClientPortalSection(portalConfig, 'overview', clientRole)) {
      list.push({ id: 'overview', label: 'Overview' });
    }
    if (canAccessClientPortalSection(portalConfig, 'services', clientRole)) {
      list.push({ id: 'services', label: 'My Services' });
    }
    if (canAccessClientPortalSection(portalConfig, 'requests', clientRole)) {
      list.push({ id: 'requests', label: 'My Requests' });
    }
    if (canAccessClientPortalSection(portalConfig, 'billing', clientRole)) {
      list.push({ id: 'billing', label: 'Billing' });
    }
    if (canAccessClientPortalSection(portalConfig, 'projects', clientRole)) {
      list.push({ id: 'projects', label: 'Projects' });
    }
    if (canAccessClientPortalSection(portalConfig, 'quotes', clientRole)) {
      list.push({ id: 'quotes', label: 'Quotes' });
    }
    if (canClientAdminInviteMembers(portalConfig, clientRole)) {
      list.push({ id: 'team', label: 'My Team' });
    }
    return list;
  }, [portalConfig, clientRole]);

  // Handle service change request
  const handleServiceChangeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!serviceChangeModal || !activeClientMembership || !user) return;

    setServiceChangeSubmitting(true);
    try {
      const prepared = prepareServiceChangeOrNonRenewalRequest({
        service: serviceChangeModal.service,
        clientMembership: activeClientMembership,
        requestType: serviceChangeModal.type,
        clientNotes: serviceChangeNotes,
      });

      await createSupportRequestRecord({
        workspaceId,
        clientId,
        clientName: activeClientMembership.clientName,
        category: prepared.category,
        subject: prepared.subject,
        description: prepared.description,
        clientUrgency: 'standard',
        serviceId: serviceChangeModal.service.id,
        serviceName: serviceChangeModal.service.name,
        actorUid: user.uid,
        actorName: activeClientMembership.displayName,
        actorType: 'client',
        existingRequestsCount: supportRequests.length,
      });

      setServiceChangeModal(null);
      setServiceChangeNotes('');
      setActiveTab('requests');
    } catch (err) {
      console.error('Failed to submit service request:', err);
    } finally {
      setServiceChangeSubmitting(false);
    }
  };

  // Handle support / change request creation
  const handleCreateRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requestSubject.trim() || !requestDescription.trim() || !activeClientMembership || !user) return;

    setRequestError(null);
    if (requestType === 'change_request' && !requestProjectId) {
      setRequestError('Please select a published project for this change request.');
      return;
    }

    setRequestSubmitting(true);
    try {
      const selectedAsset = portalAssets.find((a) => a.id === requestAssetId);
      const selectedService = portalServices.find((s) => s.id === requestServiceId);
      const selectedPortalProject =
        requestType === 'change_request'
          ? publishedClientProjects.find((p) => p.id === requestProjectId) || null
          : null;

      if (requestType === 'change_request' && !selectedPortalProject) {
        setRequestError('Selected project is not published to your portal.');
        setRequestSubmitting(false);
        return;
      }

      const created = await createSupportRequestRecord({
        workspaceId,
        clientId,
        clientName: activeClientMembership.clientName,
        requestType,
        category: requestType === 'change_request' ? 'change_request' : requestCategory,
        subject: requestSubject.trim(),
        description: requestDescription.trim(),
        clientUrgency: requestUrgency,
        projectId: selectedPortalProject?.id,
        projectName: selectedPortalProject?.title,
        baselineProjectTargetDate: selectedPortalProject?.targetDate,
        portalProjectProjection: selectedPortalProject,
        assetId: selectedAsset?.id,
        assetName: selectedAsset?.name,
        serviceId: selectedService?.id,
        serviceName: selectedService?.name,
        actorUid: user.uid,
        actorName: activeClientMembership.displayName,
        actorEmail: activeClientMembership.email,
        actorType: 'client',
        requestSource: 'client_portal',
        existingRequestsCount: supportRequests.length,
      });

      setIsCreatingRequest(false);
      setRequestType('support');
      setRequestProjectId('');
      setRequestSubject('');
      setRequestDescription('');
      setRequestAssetId('');
      setRequestServiceId('');
      setSelectedRequestId(created.id);
    } catch (err) {
      setRequestError(err instanceof Error ? err.message : 'Failed to submit request.');
    } finally {
      setRequestSubmitting(false);
    }
  };

  // Handle Client Admin decision on a Change Request Proposal
  const handleClientChangeProposalDecision = async (decision: 'approved' | 'declined') => {
    if (!selectedRequest || !activeClientMembership || !user) return;
    setChangeDecisionError(null);
    setChangeDecisionSubmitting(true);
    try {
      const activeProposal =
        selectedRequest.approvedProposalSnapshot || selectedRequest.currentProposal;
      const linkedPortalQuote = selectedRequest.linkedQuoteId
        ? portalQuotes.find((q) => q.id === selectedRequest.linkedQuoteId) || null
        : null;
      await recordChangeRequestDecisionRecord({
        workspaceId,
        request: selectedRequest,
        linkedQuote: null,
        portalQuote: linkedPortalQuote,
        decision,
        expectedProposalRevisionNumber: activeProposal?.revisionNumber || 1,
        expectedQuoteId: activeProposal?.linkedQuoteId || selectedRequest.linkedQuoteId || '',
        expectedQuoteRevisionNumber:
          activeProposal?.linkedQuoteRevisionNumber ||
          selectedRequest.linkedQuoteRevisionNumber ||
          undefined,
        actorType: 'client',
        user,
        clientMembership: activeClientMembership,
        portalConfig,
        clientProfile,
        actorName: activeClientMembership.displayName,
        reasonOrReference: changeDecisionNotes.trim() || undefined,
      });
      setChangeDecisionNotes('');
    } catch (err) {
      setChangeDecisionError(
        err instanceof Error ? err.message : 'Failed to record change proposal decision.'
      );
    } finally {
      setChangeDecisionSubmitting(false);
    }
  };

  // Handle sending reply
  const handleSendReply = async () => {
    if (!selectedRequest || !replyMessage.trim() || !activeClientMembership || !user) return;
    setReplySubmitting(true);
    try {
      await addSupportRequestPublicReplyRecord({
        workspaceId,
        requestId: selectedRequest.id,
        clientId,
        requestNumber: selectedRequest.requestNumber,
        requestSubject: selectedRequest.subject,
        authorUid: user.uid,
        authorName: activeClientMembership.displayName,
        authorType: 'client',
        message: replyMessage.trim(),
        currentReplyCount: selectedRequest.replyCount || replies.length,
      });
      setReplyMessage('');
    } catch (err) {
      console.error('Failed to send reply:', err);
    } finally {
      setReplySubmitting(false);
    }
  };

  // Handle reopening a resolved request
  const handleReopenRequest = async () => {
    if (!selectedRequest || !reopenReason.trim() || !activeClientMembership || !user) return;
    try {
      await reopenSupportRequestRecord({
        workspaceId,
        requestId: selectedRequest.id,
        clientId,
        requestNumber: selectedRequest.requestNumber,
        authorUid: user.uid,
        authorName: activeClientMembership.displayName,
        reason: reopenReason.trim(),
      });
      setShowReopenInput(false);
      setReopenReason('');
    } catch (err) {
      console.error('Failed to reopen request:', err);
    }
  };

  // Handle quote decision (Client Admin)
  const handleQuoteDecisionSubmit = async () => {
    if (!selectedQuoteForDecision || !activeClientMembership || !user) return;
    setQuoteDecisionSubmitting(true);
    try {
      await recordClientPortalQuoteDecisionRecord({
        workspaceId,
        quoteId: selectedQuoteForDecision.quote.id,
        decision: selectedQuoteForDecision.action,
        decisionNotes: quoteDecisionNotes.trim(),
        clientUser: user,
        clientMembership: activeClientMembership,
      });
      setSelectedQuoteForDecision(null);
      setQuoteDecisionNotes('');
    } catch (err) {
      console.error('Failed to record quote decision:', err);
    } finally {
      setQuoteDecisionSubmitting(false);
    }
  };

  // Handle completing requested project client action
  const handleCompleteAction = async () => {
    if (!respondingAction || !activeClientMembership || !user) return;
    setActionResponseSubmitting(true);
    try {
      await completePortalProjectClientActionRecord({
        workspaceId,
        projectId: respondingAction.project.id,
        clientId,
        actionId: respondingAction.action.id,
        responseNotes: actionResponseNotes.trim(),
        actorUid: user.uid,
        actorName: activeClientMembership.displayName,
      });
      setRespondingAction(null);
      setActionResponseNotes('');
    } catch (err) {
      console.error('Failed to complete project action:', err);
    } finally {
      setActionResponseSubmitting(false);
    }
  };

  // Handle inviting client team member
  const handleInviteMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim() || !activeClientMembership || !user) return;
    setInviteSubmitting(true);
    try {
      const res = await createClientInvitationRecord({
        workspaceId,
        client: {
          id: clientId,
          workspaceId,
          name: activeClientMembership.clientName,
          contactName: '',
          email: '',
          phone: '',
          billingAddress: '',
          taxId: '',
          notes: '',
          status: 'active',
          isDemo: false,
          createdBy: '',
          createdAt: '',
          updatedAt: '',
        },
        workspaceName: activeClientMembership.workspaceName,
        email: inviteEmail.trim(),
        role: inviteRole,
        invitedByUid: user.uid,
        invitedByName: activeClientMembership.displayName,
        expirationDays: 7,
      });

      setInviteSuccessLink({
        url: res.invitationUrl,
        expiresAt: res.invitation.expiresAt,
        email: res.invitation.email,
      });
      setInviteEmail('');
      setIsInvitingMember(false);
    } catch (err) {
      console.error('Failed to create invitation:', err);
    } finally {
      setInviteSubmitting(false);
    }
  };

  if (!activeClientMembership) {
    return (
      <div className="min-h-dvh bg-neutral-50 dark:bg-neutral-950 flex flex-col items-center justify-center p-6 text-center">
        <div className="max-w-md w-full bg-white dark:bg-neutral-900 p-8 rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-xl space-y-4">
          <div className="w-12 h-12 rounded-full bg-blue-100 dark:bg-blue-950 text-blue-600 dark:text-blue-400 flex items-center justify-center mx-auto text-xl font-bold font-display">
            Y
          </div>
          <h2 className="text-xl font-bold text-neutral-900 dark:text-neutral-100 font-display">
            No Client Portal Memberships
          </h2>
          <p className="text-sm text-neutral-500 dark:text-neutral-400">
            Your account does not have active client portal access. If you received an invitation link, please open that link to activate access.
          </p>
          {memberships.length > 0 && (
            <button
              type="button"
              onClick={() => switchSurface('studio')}
              className="w-full py-2.5 px-4 text-sm font-medium rounded-lg text-white bg-blue-600 hover:bg-blue-700 transition-colors"
            >
              Go to Studio Workspace
            </button>
          )}
          <button
            type="button"
            onClick={logout}
            className="w-full py-2.5 px-4 text-sm font-medium rounded-lg text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  const handleSelectPortalNotification = async (notif: PortalNotification) => {
    const resolution = validateAndResolveNotificationNavigation({
      notification: notif,
      userUid: user?.uid || null,
      emailVerified: Boolean(user?.emailVerified),
      activeSurface: 'client_portal',
      activeWorkspaceId: workspaceId,
      studioMemberships: memberships,
      clientMemberships,
      activeClientMembership,
      portalConfig,
      entityExists: (entityType, entityId) => {
        if (!entityId || entityId === 'global' || notif.workspaceId !== workspaceId) {
          return true;
        }
        switch (entityType) {
          case 'support_request':
          case 'change_request':
            return supportRequests.some((r) => r.id === entityId);
          case 'quote':
            return portalQuotes.some((q) => q.id === entityId);
          case 'project':
            return publishedClientProjects.some((p) => p.id === entityId);
          case 'service':
            return portalServices.some((s) => s.id === entityId);
          case 'charge':
            return portalCharges.some((c) => c.id === entityId);
          case 'payment':
            return portalPayments.some((p) => p.id === entityId);
          default:
            return true;
        }
      },
    });

    if (!resolution.allowed) {
      setPortalNoticeBanner(
        resolution.message || 'The linked record is no longer available in your Client Portal.'
      );
      return;
    }

    if (resolution.requiresSurfaceSwitch === 'studio') {
      switchSurface('studio');
      return;
    }

    const targetTab = (resolution.targetSection as PortalSectionId) || 'overview';
    setActiveTab(targetTab);
    if (targetTab === 'requests' && resolution.targetEntityId) {
      setSelectedRequestId(resolution.targetEntityId);
    }
  };

  return (
    <div className="min-h-dvh bg-neutral-50/70 dark:bg-neutral-950 text-neutral-900 dark:text-neutral-100 flex flex-col selection:bg-blue-500 selection:text-white">
      {/* Top Liquid Glass Navigation Header */}
      <header className="sticky top-0 z-40 bg-white/70 dark:bg-neutral-900/70 backdrop-blur-md border-b border-neutral-200/80 dark:border-neutral-800/80">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          {/* Brand & Organization context */}
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-semibold text-base text-neutral-900 dark:text-neutral-100 font-display truncate">
                  {activeClientMembership.clientName}
                </span>
                <span className="hidden sm:inline shrink-0 text-[11px] font-medium px-2 py-0.5 rounded-full bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 uppercase tracking-wider">
                  {clientRole === 'client_admin' ? 'Client Admin' : 'Client Member'}
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-xs text-neutral-400 dark:text-neutral-500 min-w-0">
                <span className="truncate">Studio: {activeClientMembership.workspaceName}</span>
                <span className="hidden sm:inline">•</span>
                <span className="hidden sm:inline whitespace-nowrap font-brand text-xs text-neutral-400 hover:text-neutral-600 transition-colors">
                  Powered by Yillee
                </span>
              </div>
            </div>

            {/* Org Switcher for users with multiple client organizations */}
            {clientMemberships.length > 1 && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowOrgSwitcher(!showOrgSwitcher)}
                  className="p-1.5 text-xs text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-300 rounded border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors flex items-center gap-1"
                >
                  <span>Switch</span>
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                  </svg>
                </button>
                {showOrgSwitcher && (
                  <div className="absolute left-0 mt-2 w-64 bg-white dark:bg-neutral-900 rounded-xl shadow-xl border border-neutral-200 dark:border-neutral-800 p-2 z-50">
                    <div className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider px-2 py-1">
                      Your Organizations
                    </div>
                    {clientMemberships.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          selectClientMembership(m.id);
                          setShowOrgSwitcher(false);
                        }}
                        className={`w-full text-left px-2.5 py-2 text-xs rounded-lg transition-colors flex items-center justify-between ${
                          m.id === activeClientMembership.id
                            ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-600 font-medium'
                            : 'hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-800 dark:text-neutral-200'
                        }`}
                      >
                        <div>
                          <div className="font-medium">{m.clientName}</div>
                          <div className="text-[10px] text-neutral-400">{m.workspaceName}</div>
                        </div>
                        {m.id === activeClientMembership.id && (
                          <svg className="w-4 h-4 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                          </svg>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right Header actions */}
          <div className="flex items-center gap-2 shrink-0">
            {/* If user also belongs to studio, allow switching */}
            {memberships.length > 0 && (
              <button
                type="button"
                onClick={() => switchSurface('studio')}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300 transition-colors"
              >
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
                </svg>
                Studio Mode
              </button>
            )}

            {/* Notification Center Bell & Dropdown */}
            <NotificationCenterBell
              notifications={portalNotifications}
              userUid={user?.uid || ''}
              loading={notificationsLoading}
              error={notificationsError}
              actionContext={{
                surface: 'client_portal',
                userUid: user?.uid || '',
                workspaceId,
                clientMembership: activeClientMembership,
                supportRequests,
                portalQuotes,
                portalProjects: publishedClientProjects,
                portalCharges,
                portalServices,
              }}
              onRetry={retryNotifications}
              onMarkRead={markNotificationRead}
              onMarkGroupRead={markNotificationGroupRead}
              onMarkAllRead={markAllNotificationsRead}
              onSelectNotification={handleSelectPortalNotification}
              onOpenNotificationsPage={() => setActiveTab('notifications')}
              onOpenNotificationPreferences={() => setActiveTab('notifications')}
            />

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={() => {
                const next = themePreference === 'light' ? 'dark' : themePreference === 'dark' ? 'system' : 'light';
                setThemePreference(next);
              }}
              aria-label="Toggle theme"
              className="p-2 rounded-lg text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
            >
              {resolvedTheme === 'dark' ? (
                <svg className="w-5 h-5 text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
                </svg>
              ) : (
                <svg className="w-5 h-5 text-neutral-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
                </svg>
              )}
            </button>

            {/* User Profile Popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowUserMenu(!showUserMenu)}
                aria-label="User account menu"
                className="flex items-center gap-2 pl-2 pr-1 py-1 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
              >
                <div className="w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-xs">
                  {(activeClientMembership.displayName || user?.email || 'U').charAt(0).toUpperCase()}
                </div>
              </button>

              {showUserMenu && (
                <div className="absolute right-0 mt-2 w-60 bg-white dark:bg-neutral-900 rounded-xl shadow-2xl border border-neutral-200 dark:border-neutral-800 p-2 z-50">
                  <div className="p-2 border-b border-neutral-100 dark:border-neutral-800 text-xs">
                    <div className="font-semibold text-neutral-900 dark:text-neutral-100 truncate">
                      {activeClientMembership.displayName}
                    </div>
                    <div className="text-neutral-400 truncate">{activeClientMembership.email}</div>
                  </div>
                  {memberships.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowUserMenu(false);
                        switchSurface('studio');
                      }}
                      className="w-full text-left px-3 py-2 text-xs text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-lg transition-colors"
                    >
                      Switch to Studio
                    </button>
                  )}
                  <div className="py-1 border-b border-neutral-100 dark:border-neutral-800">
                    <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-neutral-400">
                      Help &amp; Support
                    </div>
                    <a
                      href="/support"
                      className="block w-full text-left px-3 py-1.5 text-xs text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-lg transition-colors"
                    >
                      Support page
                    </a>
                    <a
                      href={`mailto:${OFFICIAL_SUPPORT_EMAIL}`}
                      className="block w-full text-left px-3 py-1.5 text-xs text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-lg transition-colors"
                    >
                      {OFFICIAL_SUPPORT_EMAIL}
                    </a>
                    <button
                      type="button"
                      onClick={async () => {
                        const details = `Yillee v${APP_VERSION} (${APP_ENVIRONMENT_LABEL}) · Client Portal: ${activeClientMembership.clientName} (${activeClientMembership.workspaceName})`;
                        try {
                          await navigator.clipboard.writeText(details);
                        } catch {
                          // Ignore clipboard errors in restricted environments
                        }
                        setShowUserMenu(false);
                      }}
                      className="w-full text-left px-3 py-1.5 text-xs text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-lg transition-colors"
                    >
                      Copy app details
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setShowUserMenu(false);
                      logout();
                    }}
                    className="w-full text-left px-3 py-2 text-xs text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg transition-colors mt-1 font-medium"
                  >
                    Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Tab navigation bar */}
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex gap-1 overflow-x-auto scrollbar-none py-1">
          {navTabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-1.5 text-xs sm:text-sm font-medium rounded-lg transition-all shrink-0 ${
                  isActive
                    ? 'bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-900 shadow-xs'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200 hover:bg-neutral-100/60 dark:hover:bg-neutral-800/60'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Body Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-8">
        {portalNoticeBanner && (
          <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-900 text-xs text-amber-800 dark:text-amber-200 flex items-center justify-between gap-4">
            <span>{portalNoticeBanner}</span>
            <button
              type="button"
              onClick={() => setPortalNoticeBanner(null)}
              className="text-xs font-semibold underline shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* =========================================================================
            SECTION: OVERVIEW
        ========================================================================== */}
        {activeTab === 'overview' && (
          <div className="space-y-6 animate-in fade-in duration-200">
            {/* Attention banner if items exist */}
            {overviewData.attentionItems.length > 0 && (
              <div className="p-4 sm:p-5 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-3">
                <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 font-semibold text-sm">
                  <svg className="w-5 h-5 text-amber-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                  </svg>
                  <span>Needs your attention ({overviewData.attentionItems.length})</span>
                </div>
                <div className="space-y-2">
                  {overviewData.attentionItems.map((item) => (
                    <div
                      key={item.id}
                      className="p-3 bg-white/80 dark:bg-neutral-900/80 rounded-lg border border-amber-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <div className="font-semibold text-neutral-900 dark:text-neutral-100">{item.title}</div>
                        <div className="text-neutral-500 dark:text-neutral-400 mt-0.5">{item.description}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (item.actionSection) setActiveTab(item.actionSection);
                        }}
                        className="self-start sm:self-auto px-3 py-1 text-xs font-medium rounded-lg text-white bg-blue-600 hover:bg-blue-700 transition-colors"
                      >
                        {item.actionLabel}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Metrics cards grid */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-4 rounded-xl bg-white/80 dark:bg-neutral-900/80 backdrop-blur-md border border-neutral-200/80 dark:border-neutral-800/80 shadow-xs">
                <div className="text-xs text-neutral-500 dark:text-neutral-400 font-medium">Active Services</div>
                <div className="text-2xl font-bold font-display text-neutral-900 dark:text-neutral-100 mt-1">
                  {overviewData.activeServiceCount}
                </div>
                <div className="text-[11px] text-neutral-400 mt-1">Protected & managed</div>
              </div>

              <div className="p-4 rounded-xl bg-white/80 dark:bg-neutral-900/80 backdrop-blur-md border border-neutral-200/80 dark:border-neutral-800/80 shadow-xs">
                <div className="text-xs text-neutral-500 dark:text-neutral-400 font-medium">Next Renewal</div>
                <div className="text-lg font-bold font-display text-neutral-900 dark:text-neutral-100 mt-1 truncate">
                  {overviewData.nextRenewalDate || 'No upcoming renewals'}
                </div>
                <div className="text-[11px] text-neutral-400 mt-1">Automated notice lead time</div>
              </div>

              <div className="p-4 rounded-xl bg-white/80 dark:bg-neutral-900/80 backdrop-blur-md border border-neutral-200/80 dark:border-neutral-800/80 shadow-xs">
                <div className="text-xs text-neutral-500 dark:text-neutral-400 font-medium">Open Support Requests</div>
                <div className="text-2xl font-bold font-display text-neutral-900 dark:text-neutral-100 mt-1">
                  {overviewData.openSupportRequestsCount}
                </div>
                <div className="text-[11px] text-neutral-400 mt-1">In progress with studio team</div>
              </div>

              {overviewData.outstandingBalanceMinor !== null && (
                <div className="p-4 rounded-xl bg-white/80 dark:bg-neutral-900/80 backdrop-blur-md border border-neutral-200/80 dark:border-neutral-800/80 shadow-xs">
                  <div className="text-xs text-neutral-500 dark:text-neutral-400 font-medium">Outstanding Balance</div>
                  <div className="text-2xl font-bold font-display text-neutral-900 dark:text-neutral-100 mt-1 text-blue-600 dark:text-blue-400">
                    {formatMoneyMinor(overviewData.outstandingBalanceMinor, overviewData.currency)}
                  </div>
                  <div className="text-[11px] text-neutral-400 mt-1">Operational charges balance</div>
                </div>
              )}
            </div>

            {/* Quick Actions & Overview Sections */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* My Services summary */}
              <div className="p-5 rounded-xl bg-white/80 dark:bg-neutral-900/80 backdrop-blur-md border border-neutral-200/80 dark:border-neutral-800/80 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold font-display text-neutral-900 dark:text-neutral-100">
                    My Services
                  </h3>
                  <button
                    type="button"
                    onClick={() => setActiveTab('services')}
                    className="text-xs text-blue-600 hover:underline"
                  >
                    View all ({portalServices.length})
                  </button>
                </div>
                {portalServices.length === 0 ? (
                  <p className="text-xs text-neutral-400 py-4">No services currently assigned.</p>
                ) : (
                  <div className="space-y-2">
                    {portalServices.slice(0, 3).map((s) => {
                      const isOneTime = s.billingType === 'one_time';
                      return (
                        <div
                          key={s.id}
                          className="p-3 rounded-lg border border-neutral-100 dark:border-neutral-800/60 bg-neutral-50/50 dark:bg-neutral-800/30 flex items-center justify-between text-xs"
                        >
                          <div>
                            <div className="font-semibold text-neutral-900 dark:text-neutral-100">{s.name}</div>
                            <div className="text-neutral-400 capitalize">
                              {isOneTime ? 'One-time' : 'Recurring'} • {s.category} •{' '}
                              {isOneTime
                                ? `Scheduled: ${s.performedDate || 'TBD'}`
                                : `Renewal: ${s.nextRenewalDate || 'N/A'}`}
                            </div>
                          </div>
                          <span className="px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-medium capitalize">
                            {s.status.replace('_', ' ')}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Recent Support Requests */}
              <div className="p-5 rounded-xl bg-white/80 dark:bg-neutral-900/80 backdrop-blur-md border border-neutral-200/80 dark:border-neutral-800/80 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold font-display text-neutral-900 dark:text-neutral-100">
                    Recent Support Requests
                  </h3>
                  <button
                    type="button"
                    onClick={() => setActiveTab('requests')}
                    className="text-xs text-blue-600 hover:underline"
                  >
                    View all ({supportRequests.length})
                  </button>
                </div>
                {supportRequests.length === 0 ? (
                  <p className="text-xs text-neutral-400 py-4">No support requests submitted yet.</p>
                ) : (
                  <div className="space-y-2">
                    {supportRequests.slice(0, 3).map((r) => (
                      <div
                        key={r.id}
                        onClick={() => {
                          setSelectedRequestId(r.id);
                          setActiveTab('requests');
                        }}
                        className="p-3 rounded-lg border border-neutral-100 dark:border-neutral-800/60 bg-neutral-50/50 dark:bg-neutral-800/30 flex items-center justify-between text-xs cursor-pointer hover:bg-neutral-100/50 transition-colors"
                      >
                        <div>
                          <div className="font-semibold text-neutral-900 dark:text-neutral-100 truncate max-w-xs">{r.subject}</div>
                          <div className="text-neutral-400">
                            {r.requestNumber}
                            {resolveRequestType(r) === 'change_request' ? ' • Change Request' : ''} •{' '}
                            {new Date(r.createdAt || '').toLocaleDateString()}
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-medium capitalize">
                          {resolveRequestType(r) === 'change_request'
                            ? formatClientPortalChangeStatusLabel(r)
                            : r.status.replace('_', ' ')}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* =========================================================================
            SECTION: MY SERVICES
        ========================================================================== */}
        {activeTab === 'services' && (
          <div className="space-y-6 animate-in fade-in duration-200">
            <div>
              <h2 className="text-xl font-bold font-display text-neutral-900 dark:text-neutral-100">
                My Services
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
                One-time and recurring services managed for your organization by {activeClientMembership.workspaceName}.
              </p>
            </div>

            {portalServices.length === 0 ? (
              <div className="p-12 text-center bg-white/80 dark:bg-neutral-900/80 rounded-xl border border-neutral-200 dark:border-neutral-800">
                <p className="text-sm text-neutral-500">No services are currently linked to your organization.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {portalServices.map((service) => {
                  const pricing = portalServicePricing.find((p) => p.id === service.id);
                  const relatedAsset = portalAssets.find((a) => a.id === service.assetId);
                  const isOneTime = service.billingType === 'one_time';

                  return (
                    <div
                      key={service.id}
                      className="p-5 rounded-xl bg-white/80 dark:bg-neutral-900/80 backdrop-blur-md border border-neutral-200/80 dark:border-neutral-800/80 shadow-xs space-y-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] font-medium uppercase tracking-wider text-blue-600 dark:text-blue-400">
                              {service.category}
                            </span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 font-medium">
                              {isOneTime ? 'One-time' : 'Recurring'}
                            </span>
                          </div>
                          <h3 className="text-base font-bold text-neutral-900 dark:text-neutral-100 font-display mt-0.5">
                            {service.name}
                          </h3>
                          {relatedAsset && (
                            <div className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                              Asset: {relatedAsset.name} {relatedAsset.url ? `(${relatedAsset.url})` : ''}
                            </div>
                          )}
                        </div>
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 capitalize">
                          {service.status.replace('_', ' ')}
                        </span>
                      </div>

                      {service.description && (
                        <p className="text-xs text-neutral-600 dark:text-neutral-400 whitespace-pre-wrap">
                          {service.description}
                        </p>
                      )}

                      <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-neutral-100 dark:border-neutral-800">
                        {isOneTime ? (
                          <div className="col-span-2">
                            <span className="text-neutral-400">Scheduled / Performed Date:</span>
                            <div className="font-medium text-neutral-800 dark:text-neutral-200">
                              {service.performedDate || 'Scheduled with studio'}
                            </div>
                          </div>
                        ) : (
                          <>
                            <div>
                              <span className="text-neutral-400">Coverage End:</span>
                              <div className="font-medium text-neutral-800 dark:text-neutral-200">
                                {service.coverageEndDate || 'Active ongoing'}
                              </div>
                            </div>
                            <div>
                              <span className="text-neutral-400">Next Renewal:</span>
                              <div className="font-medium text-neutral-800 dark:text-neutral-200">
                                {service.nextRenewalDate || 'None scheduled'}
                              </div>
                            </div>
                          </>
                        )}

                        {pricing && (
                          <>
                            <div>
                              <span className="text-neutral-400">
                                {isOneTime ? 'Agreed Price:' : 'Price / Interval:'}
                              </span>
                              <div className="font-semibold text-neutral-900 dark:text-neutral-100">
                                {formatMoneyMinor(pricing.sellingPriceMinor ?? pricing.priceMinor ?? 0, pricing.currency)}
                                {isOneTime ? '' : ` / ${pricing.billingInterval}`}
                              </div>
                            </div>
                            <div>
                              <span className="text-neutral-400">Payment Status:</span>
                              <div className="font-medium text-neutral-800 dark:text-neutral-200 capitalize">
                                {pricing.relatedPaymentStatus === 'partially_paid'
                                  ? `Partially Paid${pricing.paymentDueDate ? ` (Due ${pricing.paymentDueDate})` : ''}`
                                  : pricing.relatedPaymentStatus === 'overdue'
                                  ? `Overdue${pricing.paymentDueDate ? ` (Due ${pricing.paymentDueDate})` : ''}`
                                  : pricing.relatedPaymentStatus === 'unpaid'
                                  ? `Unpaid${pricing.paymentDueDate ? ` (Due ${pricing.paymentDueDate})` : ''}`
                                  : pricing.relatedPaymentStatus === 'paid'
                                  ? 'Paid'
                                  : pricing.paymentDueDate
                                  ? `Due ${pricing.paymentDueDate}`
                                  : isOneTime
                                  ? 'Pending billing'
                                  : 'Up to date'}
                              </div>
                            </div>
                          </>
                        )}
                      </div>

                      {!isOneTime && (
                        <div className="flex items-center gap-2 pt-2 border-t border-neutral-100 dark:border-neutral-800">
                          <button
                            type="button"
                            onClick={() => setServiceChangeModal({ service, type: 'plan_change' })}
                            className="flex-1 py-1.5 px-3 text-xs font-medium rounded-lg border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300 transition-colors"
                          >
                            Request Plan Change
                          </button>
                          <button
                            type="button"
                            onClick={() => setServiceChangeModal({ service, type: 'non_renewal' })}
                            className="flex-1 py-1.5 px-3 text-xs font-medium rounded-lg border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300 transition-colors"
                          >
                            Request Non-Renewal
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Service Change / Non-Renewal Modal */}
            {serviceChangeModal && (
              <div className="fixed inset-0 z-50 overflow-y-auto bg-neutral-900/50 backdrop-blur-xs flex items-center justify-center p-4">
                <div className="bg-white dark:bg-neutral-900 rounded-xl max-w-md w-full my-auto p-6 shadow-2xl border border-neutral-200 dark:border-neutral-800 space-y-4">
                  <h3 className="text-base font-bold font-display text-neutral-900 dark:text-neutral-100">
                    {serviceChangeModal.type === 'plan_change'
                      ? `Request Plan Change: ${serviceChangeModal.service.name}`
                      : `Request Non-Renewal: ${serviceChangeModal.service.name}`}
                  </h3>
                  <p className="text-xs text-neutral-500">
                    This submits a formal request directly to {activeClientMembership.workspaceName} for review. Services remain active until mutually confirmed.
                  </p>

                  <form onSubmit={handleServiceChangeSubmit} className="space-y-3">
                    <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                      Reason & Specifications
                    </label>
                    <textarea
                      required
                      rows={4}
                      value={serviceChangeNotes}
                      onChange={(e) => setServiceChangeNotes(e.target.value)}
                      placeholder={
                        serviceChangeModal.type === 'plan_change'
                          ? 'Describe the changes needed (e.g. increase storage, change billing cycle)...'
                          : 'Please specify the reason for non-renewal (e.g. shutting down property, transferring domain)...'
                      }
                      className="w-full p-2.5 text-xs rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100"
                    />

                    <div className="flex justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setServiceChangeModal(null)}
                        className="px-3 py-1.5 text-xs rounded-lg text-neutral-600 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={serviceChangeSubmitting}
                        className="px-4 py-1.5 text-xs font-medium rounded-lg text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50"
                      >
                        {serviceChangeSubmitting ? 'Submitting...' : 'Submit Request'}
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}
          </div>
        )}

        {/* =========================================================================
            SECTION: MY REQUESTS
        ========================================================================== */}
        {activeTab === 'requests' && (
          <div className="space-y-6 animate-in fade-in duration-200">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold font-display text-neutral-900 dark:text-neutral-100">
                  Support &amp; Project Change Requests
                </h2>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
                  Submit support inquiries or project scope change requests directly to your studio team.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                {publishedClientProjects.length > 0 &&
                  canAccessClientPortalSection(portalConfig, 'projects', clientRole) && (
                    <button
                      type="button"
                      onClick={() => {
                        setRequestType('change_request');
                        setRequestCategory('change_request');
                        setRequestProjectId(publishedClientProjects[0]?.id || '');
                        setRequestError(null);
                        setIsCreatingRequest(true);
                      }}
                      className="px-3.5 py-2 text-xs sm:text-sm font-medium rounded-lg border border-indigo-300 dark:border-indigo-700 bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 transition-colors"
                    >
                      + Request Project Change
                    </button>
                  )}
                <button
                  type="button"
                  onClick={() => {
                    setRequestType('support');
                    setRequestCategory('support');
                    setRequestProjectId('');
                    setRequestError(null);
                    setIsCreatingRequest(true);
                  }}
                  className="px-4 py-2 text-xs sm:text-sm font-medium rounded-lg text-white bg-blue-600 hover:bg-blue-700 transition-colors"
                >
                  + New Request
                </button>
              </div>
            </div>

            {/* List of Requests */}
            {supportRequests.length === 0 ? (
              <div className="p-12 text-center bg-white/80 dark:bg-neutral-900/80 rounded-xl border border-neutral-200 dark:border-neutral-800">
                <p className="text-sm text-neutral-500">You haven&apos;t submitted any support or change requests yet.</p>
              </div>
            ) : (
              <div className="bg-white/80 dark:bg-neutral-900/80 rounded-xl border border-neutral-200/80 dark:border-neutral-800/80 divide-y divide-neutral-100 dark:divide-neutral-800/60 overflow-hidden shadow-xs">
                {supportRequests.map((req) => {
                  const isChangeReq = resolveRequestType(req) === 'change_request';
                  const wfState = resolveChangeWorkflowState(req);
                  return (
                    <div
                      key={req.id}
                      onClick={() => {
                        setSelectedRequestId(req.id);
                        setChangeDecisionError(null);
                      }}
                      className="p-4 hover:bg-neutral-50 dark:hover:bg-neutral-800/40 transition-colors cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center gap-2 mb-1 flex-wrap">
                          <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300">
                            {req.requestNumber}
                          </span>
                          {isChangeReq ? (
                            <span className="text-xs px-2 py-0.5 rounded bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-semibold">
                              Project Change Request
                            </span>
                          ) : (
                            <span className="text-xs text-neutral-400 capitalize">
                              {req.category.replace('_', ' ')}
                            </span>
                          )}
                          {req.projectName && (
                            <span className="text-xs text-neutral-500 dark:text-neutral-400">
                              Project: <strong>{req.projectName}</strong>
                            </span>
                          )}
                          {req.clientUrgency === 'urgent' && (
                            <span className="text-xs px-2 py-0.5 rounded bg-red-100 text-red-700 font-medium">
                              Urgent
                            </span>
                          )}
                        </div>
                        <h4 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                          {req.subject}
                        </h4>
                        <p className="text-xs text-neutral-500 line-clamp-1 mt-0.5">
                          {req.description}
                        </p>
                      </div>

                      <div className="flex items-center gap-4 text-right shrink-0">
                        <div>
                          {isChangeReq ? (
                            <span
                              className={`inline-block px-2.5 py-0.5 text-xs font-medium rounded-full ${
                                wfState === 'awaiting_client_decision'
                                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                                  : wfState === 'approved' || wfState === 'completed'
                                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                  : wfState === 'declined' || wfState === 'cancelled'
                                  ? 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                                  : 'bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                              }`}
                            >
                              {formatClientPortalChangeStatusLabel(req)}
                            </span>
                          ) : (
                            <span
                              className={`inline-block px-2.5 py-0.5 text-xs font-medium rounded-full capitalize ${
                                req.status === 'new'
                                  ? 'bg-blue-100 text-blue-700'
                                  : req.status === 'in_progress'
                                  ? 'bg-amber-100 text-amber-700'
                                  : req.status === 'awaiting_client'
                                  ? 'bg-purple-100 text-purple-700'
                                  : req.status === 'resolved'
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : 'bg-neutral-100 text-neutral-600'
                              }`}
                            >
                              {req.status.replace('_', ' ')}
                            </span>
                          )}
                          <div className="text-[11px] text-neutral-400 mt-1">
                            {(req.replyCount ?? 0) > 0
                              ? `${req.replyCount} messages`
                              : 'Awaiting review'}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Request Detail Drawer */}
            {selectedRequest && (
              <div className="fixed inset-0 z-50 overflow-hidden bg-neutral-900/40 backdrop-blur-xs flex justify-end">
                <div className="w-full max-w-2xl bg-white dark:bg-neutral-900 h-full shadow-2xl flex flex-col border-l border-neutral-200 dark:border-neutral-800 animate-in slide-in-from-right duration-200">
                  <div className="p-4 sm:p-6 border-b border-neutral-200 dark:border-neutral-800 flex items-start justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2 mb-1 flex-wrap">
                        <span className="font-mono text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                          {selectedRequest.requestNumber}
                        </span>
                        {resolveRequestType(selectedRequest) === 'change_request' ? (
                          <>
                            <span className="text-xs px-2 py-0.5 rounded bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-semibold">
                              Project Change Request
                            </span>
                            <span className="text-xs px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 font-medium">
                              {formatClientPortalChangeStatusLabel(selectedRequest)}
                            </span>
                          </>
                        ) : (
                          <span className="text-xs px-2 py-0.5 rounded-full capitalize bg-blue-100 text-blue-700 font-medium">
                            {selectedRequest.status.replace('_', ' ')}
                          </span>
                        )}
                      </div>
                      <h3 className="text-base font-bold text-neutral-900 dark:text-neutral-100 font-display">
                        {selectedRequest.subject}
                      </h3>
                      {selectedRequest.projectName && (
                        <div className="text-xs text-neutral-500 mt-0.5">
                          Linked Project: <strong>{selectedRequest.projectName}</strong>
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedRequestId(null)}
                      className="p-1 rounded text-neutral-400 hover:text-neutral-600"
                    >
                      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </button>
                  </div>

                  <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
                    {/* Original Message */}
                    <div className="space-y-1">
                      <div className="text-xs text-neutral-400 flex justify-between">
                        <span>
                          Submitted by {selectedRequest.createdByName || selectedRequest.requesterName}
                        </span>
                        <span>{new Date(selectedRequest.createdAt || '').toLocaleString()}</span>
                      </div>
                      <div className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-800/50 border border-neutral-200 dark:border-neutral-800 text-xs sm:text-sm text-neutral-800 dark:text-neutral-200 whitespace-pre-wrap">
                        {selectedRequest.description}
                      </div>
                    </div>

                    {/* Change Request Proposal & Decision Panel */}
                    {resolveRequestType(selectedRequest) === 'change_request' && (
                      <div className="space-y-4">
                        {(() => {
                          const wfState = resolveChangeWorkflowState(selectedRequest);
                          const activeProposal =
                            selectedRequest.approvedProposalSnapshot ||
                            selectedRequest.currentProposal ||
                            null;
                          const linkedQuoteProj = selectedRequest.linkedQuoteId
                            ? portalQuotes.find((q) => q.id === selectedRequest.linkedQuoteId) ||
                              null
                            : null;
                          const eligibility = evaluateChangeProposalEligibility({
                            request: selectedRequest,
                            linkedQuote: linkedQuoteProj,
                          });

                          if (!activeProposal) {
                            return (
                              <div className="p-4 rounded-xl border border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/40 dark:bg-indigo-950/20 text-xs space-y-1.5">
                                <div className="font-semibold text-indigo-900 dark:text-indigo-200">
                                  {formatClientPortalChangeStatusLabel(selectedRequest)}
                                </div>
                                <p className="text-neutral-600 dark:text-neutral-400">
                                  Your studio team is assessing the scope, delivery schedule impact,
                                  and commercial terms for this request. You will be notified when a
                                  formal change proposal is ready for review.
                                </p>
                              </div>
                            );
                          }

                          return (
                            <div className="p-5 rounded-xl border border-indigo-200 dark:border-indigo-800/70 bg-indigo-50/30 dark:bg-indigo-950/20 space-y-4 text-xs">
                              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-indigo-200/60 dark:border-indigo-800/60 pb-3">
                                <div>
                                  <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                                    Studio Change Proposal (Rev {activeProposal.revisionNumber})
                                  </span>
                                  <div className="text-neutral-500 dark:text-neutral-400 mt-0.5">
                                    Published by {activeProposal.publishedByName} on{' '}
                                    {new Date(activeProposal.publishedAt).toLocaleDateString()}
                                  </div>
                                </div>
                                <span className="px-2.5 py-0.5 rounded-full font-semibold bg-indigo-100 dark:bg-indigo-900 text-indigo-800 dark:text-indigo-200">
                                  {formatScopeAssessmentLabel(activeProposal.scopeAssessment)}
                                </span>
                              </div>

                              {/* Scope & Schedule Details */}
                              <div className="space-y-3">
                                <div>
                                  <span className="font-semibold text-neutral-700 dark:text-neutral-300 block mb-0.5">
                                    Assessment Summary
                                  </span>
                                  <p className="text-neutral-700 dark:text-neutral-300 whitespace-pre-wrap">
                                    {activeProposal.assessmentSummary}
                                  </p>
                                </div>

                                {activeProposal.deliverablesSummary && (
                                  <div>
                                    <span className="font-semibold text-neutral-700 dark:text-neutral-300 block mb-0.5">
                                      Proposed Deliverables &amp; Scope
                                    </span>
                                    <p className="text-neutral-700 dark:text-neutral-300 whitespace-pre-wrap">
                                      {activeProposal.deliverablesSummary}
                                    </p>
                                  </div>
                                )}

                                {activeProposal.exclusionsAndAssumptions && (
                                  <div>
                                    <span className="font-semibold text-neutral-700 dark:text-neutral-300 block mb-0.5">
                                      Exclusions &amp; Assumptions
                                    </span>
                                    <p className="text-neutral-700 dark:text-neutral-300 whitespace-pre-wrap">
                                      {activeProposal.exclusionsAndAssumptions}
                                    </p>
                                  </div>
                                )}

                                <div className="p-3 rounded-lg bg-white/80 dark:bg-neutral-900/70 border border-neutral-200/80 dark:border-neutral-800">
                                  <span className="text-neutral-400 block">
                                    Delivery Schedule Impact:
                                  </span>
                                  <div className="font-semibold text-neutral-900 dark:text-neutral-100 mt-0.5">
                                    {formatScheduleImpactLabel(
                                      activeProposal.scheduleImpactType,
                                      activeProposal.proposedProjectTargetDate
                                    )}
                                  </div>
                                  {activeProposal.baselineProjectTargetDate && (
                                    <div className="text-[11px] text-neutral-500 mt-0.5">
                                      Previous agreed target date:{' '}
                                      {activeProposal.baselineProjectTargetDate}
                                    </div>
                                  )}
                                  {activeProposal.scheduleImpactNote && (
                                    <div className="text-[11px] text-neutral-600 dark:text-neutral-400 mt-1">
                                      {activeProposal.scheduleImpactNote}
                                    </div>
                                  )}
                                </div>
                              </div>

                              {/* Commercial Quote Details (Client Admin Only) */}
                              {activeProposal.scopeAssessment === 'additional_billable_work' ? (
                                canViewCommercialDetails ? (
                                  <div className="p-3.5 rounded-lg bg-white/90 dark:bg-neutral-900/80 border border-indigo-200 dark:border-indigo-800 space-y-2">
                                    <div className="flex items-center justify-between">
                                      <span className="font-semibold text-neutral-900 dark:text-neutral-100">
                                        Linked Commercial Quote: {activeProposal.linkedQuoteNumber}{' '}
                                        (Rev {activeProposal.linkedQuoteRevisionNumber})
                                      </span>
                                      {activeProposal.validUntilDate && (
                                        <span className="text-[11px] text-neutral-500">
                                          Valid until {activeProposal.validUntilDate}
                                        </span>
                                      )}
                                    </div>
                                    <div className="grid grid-cols-2 gap-3 pt-1">
                                      <div>
                                        <span className="text-neutral-400 block">
                                          Additional One-Time Fee:
                                        </span>
                                        <span className="text-sm font-bold text-neutral-900 dark:text-neutral-100">
                                          {formatMoneyMinor(
                                            activeProposal.oneTimeTotalMinor || 0,
                                            activeProposal.currency || 'EUR'
                                          )}
                                        </span>
                                      </div>
                                      {(activeProposal.annualizedRecurringEstimateMinor || 0) >
                                        0 && (
                                        <div>
                                          <span className="text-neutral-400 block">
                                            Proposed Recurring (Annualized):
                                          </span>
                                          <span className="text-sm font-bold text-neutral-900 dark:text-neutral-100">
                                            {formatMoneyMinor(
                                              activeProposal.annualizedRecurringEstimateMinor || 0,
                                              activeProposal.currency || 'EUR'
                                            )}
                                            /yr
                                          </span>
                                        </div>
                                      )}
                                    </div>
                                    {activeProposal.paymentTerms && (
                                      <div className="text-[11px] text-neutral-600 dark:text-neutral-400 pt-1 border-t border-neutral-100 dark:border-neutral-800">
                                        <strong>Payment Terms:</strong> {activeProposal.paymentTerms}
                                      </div>
                                    )}
                                  </div>
                                ) : (
                                  <div className="p-3 rounded-lg bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300">
                                    Commercial quote figures and approval actions are restricted to{' '}
                                    <strong>Client Admins</strong>.
                                  </div>
                                )
                              ) : (
                                <div className="p-3 rounded-lg bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 font-medium">
                                  Included in existing agreement — no additional fee required.
                                </div>
                              )}

                              {/* Client Decision Controls when awaiting_client_decision */}
                              {wfState === 'awaiting_client_decision' && (
                                <div className="pt-3 border-t border-indigo-200/70 dark:border-indigo-800/70 space-y-3">
                                  {changeDecisionError && (
                                    <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 text-red-700 dark:text-red-300">
                                      {changeDecisionError}
                                    </div>
                                  )}

                                  {isClientAdmin ? (
                                    !eligibility.eligible ? (
                                      <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-300 text-amber-800 dark:text-amber-200">
                                        <strong>Proposal Revision Update Pending:</strong>{' '}
                                        {eligibility.reason}
                                      </div>
                                    ) : (
                                      <div className="space-y-3">
                                        <p className="text-[11px] text-neutral-600 dark:text-neutral-300">
                                          {activeProposal.scopeAssessment ===
                                          'additional_billable_work'
                                            ? `Approving this change proposal atomically records your acceptance of both Proposal Rev ${activeProposal.revisionNumber} (scope & schedule impact) and Quote ${activeProposal.linkedQuoteNumber} (Rev ${activeProposal.linkedQuoteRevisionNumber}). It does not automatically start work or charge your account.`
                                            : `Approving this change proposal confirms Proposal Rev ${activeProposal.revisionNumber} (scope & schedule impact) as included in your existing agreement.`}
                                        </p>
                                        <div>
                                          <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                                            Optional Decision Note / Reference
                                          </label>
                                          <input
                                            type="text"
                                            value={changeDecisionNotes}
                                            onChange={(e) => setChangeDecisionNotes(e.target.value)}
                                            placeholder="e.g. Approved to proceed per our review..."
                                            className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900"
                                          />
                                        </div>
                                        <div className="flex flex-wrap items-center justify-end gap-2">
                                          <button
                                            type="button"
                                            disabled={changeDecisionSubmitting}
                                            onClick={() =>
                                              handleClientChangeProposalDecision('declined')
                                            }
                                            className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-red-200 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-50"
                                          >
                                            Decline Change Proposal
                                          </button>
                                          <button
                                            type="button"
                                            disabled={changeDecisionSubmitting}
                                            onClick={() =>
                                              handleClientChangeProposalDecision('approved')
                                            }
                                            className="px-4 py-2 text-xs font-semibold rounded-lg text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50"
                                          >
                                            {changeDecisionSubmitting
                                              ? 'Recording...'
                                              : 'Approve Change Proposal'}
                                          </button>
                                        </div>
                                      </div>
                                    )
                                  ) : (
                                    <div className="p-3 rounded-lg bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300">
                                      Client Members can submit requests and reply in the
                                      conversation below. Only a <strong>Client Admin</strong> can
                                      approve or decline change proposals.
                                    </div>
                                  )}
                                </div>
                              )}

                              {/* Decision Audit History */}
                              {selectedRequest.decisionHistory &&
                                selectedRequest.decisionHistory.length > 0 && (
                                  <div className="pt-2 border-t border-indigo-200/60 dark:border-indigo-800/60 space-y-1">
                                    <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                                      Decision Audit Record
                                    </span>
                                    {selectedRequest.decisionHistory.map((d) => (
                                      <div
                                        key={d.id}
                                        className="text-[11px] text-neutral-600 dark:text-neutral-400"
                                      >
                                        <strong className="capitalize">{d.decision}</strong> (Rev{' '}
                                        {d.proposalRevisionNumber}
                                        {d.linkedQuoteRevisionNumber
                                          ? ` · Quote Rev ${d.linkedQuoteRevisionNumber}`
                                          : ''}
                                        ) by {d.decidedByName} (
                                        {d.actorRole === 'studio_manual'
                                          ? `Recorded by studio · ${d.source.replace(/_/g, ' ')}`
                                          : 'Client Admin in Portal'}
                                        ) on {new Date(d.decidedAt).toLocaleDateString()}
                                        {d.reasonOrReference ? ` — "${d.reasonOrReference}"` : ''}
                                      </div>
                                    ))}
                                  </div>
                                )}
                            </div>
                          );
                        })()}
                      </div>
                    )}

                    {/* Replies */}
                    <div className="space-y-3">
                      <h4 className="text-xs font-semibold text-neutral-500 uppercase tracking-wider">
                        Conversation History
                      </h4>
                      {replies.map((r) => {
                        const isStudio = r.authorType === 'studio';
                        return (
                          <div
                            key={r.id}
                            className={`p-3 rounded-xl border text-xs sm:text-sm ${
                              isStudio
                                ? 'bg-blue-50/70 dark:bg-blue-950/30 border-blue-200/80 mr-6'
                                : 'bg-neutral-50 dark:bg-neutral-800/40 border-neutral-200 dark:border-neutral-800 ml-6'
                            }`}
                          >
                            <div className="flex items-center justify-between text-xs mb-1">
                              <span className="font-semibold text-neutral-900 dark:text-neutral-100">
                                {r.authorName} ({isStudio ? 'Studio Team' : 'You'})
                              </span>
                              <span className="text-neutral-400">{new Date(r.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                            </div>
                            <p className="whitespace-pre-wrap text-neutral-800 dark:text-neutral-200">{r.message}</p>
                          </div>
                        );
                      })}
                    </div>

                    {/* Reopen Action if Resolved */}
                    {selectedRequest.status === 'resolved' &&
                      resolveRequestType(selectedRequest) === 'support' && (
                        <div className="p-4 rounded-xl bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-medium text-neutral-800 dark:text-neutral-200">
                              This request was marked as resolved.
                            </span>
                            {!showReopenInput && (
                              <button
                                type="button"
                                onClick={() => setShowReopenInput(true)}
                                className="text-xs text-blue-600 font-semibold hover:underline"
                              >
                                Reopen Request
                              </button>
                            )}
                          </div>
                          {showReopenInput && (
                            <div className="space-y-2 pt-2">
                              <input
                                type="text"
                                value={reopenReason}
                                onChange={(e) => setReopenReason(e.target.value)}
                                placeholder="Please explain why this request needs to be reopened..."
                                className="w-full p-2 text-xs rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900"
                              />
                              <div className="flex justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => setShowReopenInput(false)}
                                  className="px-2.5 py-1 text-xs text-neutral-500"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  disabled={!reopenReason.trim()}
                                  onClick={handleReopenRequest}
                                  className="px-3 py-1 text-xs font-medium rounded-lg text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50"
                                >
                                  Confirm Reopen
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                    {/* Reply Composer */}
                    {selectedRequest.status !== 'closed' && (
                      <div className="space-y-2 pt-2">
                        <textarea
                          rows={3}
                          value={replyMessage}
                          onChange={(e) => setReplyMessage(e.target.value)}
                          placeholder="Type your response to the studio team..."
                          className="w-full p-3 text-xs sm:text-sm rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900"
                        />
                        <div className="flex justify-end">
                          <button
                            type="button"
                            disabled={replySubmitting || !replyMessage.trim()}
                            onClick={handleSendReply}
                            className="px-4 py-1.5 text-xs font-medium rounded-lg text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50"
                          >
                            {replySubmitting ? 'Sending...' : 'Send Message'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Create Request Modal */}
            {isCreatingRequest && (
              <div className="fixed inset-0 z-50 overflow-y-auto bg-neutral-900/50 backdrop-blur-xs flex items-center justify-center p-4">
                <div className="bg-white dark:bg-neutral-900 rounded-xl max-w-lg w-full my-auto p-6 shadow-2xl border border-neutral-200 dark:border-neutral-800 space-y-4">
                  <div className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 pb-3">
                    <h3 className="text-base font-bold font-display text-neutral-900 dark:text-neutral-100">
                      {requestType === 'change_request'
                        ? 'Request a Project Change'
                        : 'Submit Support Request'}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setIsCreatingRequest(false)}
                      className="text-neutral-400 hover:text-neutral-600"
                    >
                      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </button>
                  </div>

                  <form onSubmit={handleCreateRequestSubmit} className="space-y-4 text-xs">
                    {requestError && (
                      <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 text-red-700 dark:text-red-300">
                        {requestError}
                      </div>
                    )}

                    {/* Request Type Selector */}
                    <div>
                      <label className="block text-neutral-700 dark:text-neutral-300 font-medium mb-1">
                        Request Type
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setRequestType('support');
                            setRequestError(null);
                          }}
                          className={`px-3 py-2 rounded-lg border text-xs font-medium transition-colors ${
                            requestType === 'support'
                              ? 'bg-blue-50 dark:bg-blue-950/40 border-blue-500 text-blue-700 dark:text-blue-300'
                              : 'border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-400'
                          }`}
                        >
                          General Support Request
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRequestType('change_request');
                            setRequestCategory('change_request');
                            if (!requestProjectId && publishedClientProjects.length > 0) {
                              setRequestProjectId(publishedClientProjects[0].id);
                            }
                            setRequestError(null);
                          }}
                          className={`px-3 py-2 rounded-lg border text-xs font-medium transition-colors ${
                            requestType === 'change_request'
                              ? 'bg-indigo-50 dark:bg-indigo-950/40 border-indigo-500 text-indigo-700 dark:text-indigo-300'
                              : 'border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-400'
                          }`}
                        >
                          Project Change Request
                        </button>
                      </div>
                    </div>

                    {requestType === 'change_request' && (
                      <div>
                        <label className="block text-neutral-700 dark:text-neutral-300 font-medium mb-1">
                          Published Project <span className="text-red-500">*</span>
                        </label>
                        {publishedClientProjects.length === 0 ? (
                          <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 text-amber-800 dark:text-amber-200 space-y-2">
                            <p>
                              No published projects are currently eligible for a direct Project
                              Change Request. Please submit a{' '}
                              <strong>General Support Request</strong> and the studio team will
                              assess and link it to your project.
                            </p>
                            <button
                              type="button"
                              onClick={() => setRequestType('support')}
                              className="px-3 py-1 rounded bg-amber-700 text-white font-medium"
                            >
                              Switch to General Support Request
                            </button>
                          </div>
                        ) : (
                          <select
                            required
                            value={requestProjectId}
                            onChange={(e) => setRequestProjectId(e.target.value)}
                            className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900"
                          >
                            <option value="">Select published project...</option>
                            {publishedClientProjects.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.title} (Target: {p.targetDate || 'TBD'})
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-3">
                      {requestType === 'support' && (
                        <div>
                          <label className="block text-neutral-700 dark:text-neutral-300 font-medium mb-1">
                            Category
                          </label>
                          <select
                            value={requestCategory}
                            onChange={(e) =>
                              setRequestCategory(e.target.value as SupportRequestCategory)
                            }
                            className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900"
                          >
                            <option value="support">General Support</option>
                            <option value="change_request">Content / Layout Change</option>
                            <option value="billing">Billing Inquiry</option>
                            <option value="other">Other</option>
                          </select>
                        </div>
                      )}

                      <div className={requestType === 'change_request' ? 'col-span-2' : ''}>
                        <label className="block text-neutral-700 dark:text-neutral-300 font-medium mb-1">
                          Urgency
                        </label>
                        <select
                          value={requestUrgency}
                          onChange={(e) =>
                            setRequestUrgency(e.target.value as SupportRequestUrgency)
                          }
                          className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900"
                        >
                          <option value="standard">Standard Priority</option>
                          <option value="urgent">Urgent / Time-Sensitive</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-neutral-700 dark:text-neutral-300 font-medium mb-1">
                          Related Asset
                        </label>
                        <select
                          value={requestAssetId}
                          onChange={(e) => setRequestAssetId(e.target.value)}
                          className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900"
                        >
                          <option value="">None / General</option>
                          {portalAssets.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-neutral-700 dark:text-neutral-300 font-medium mb-1">
                          Related Service
                        </label>
                        <select
                          value={requestServiceId}
                          onChange={(e) => setRequestServiceId(e.target.value)}
                          className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900"
                        >
                          <option value="">None / General</option>
                          {portalServices.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-neutral-700 dark:text-neutral-300 font-medium mb-1">
                        Subject <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={requestSubject}
                        onChange={(e) => setRequestSubject(e.target.value)}
                        placeholder={
                          requestType === 'change_request'
                            ? 'e.g. Add online booking & calendar integration'
                            : 'Brief summary of what you need...'
                        }
                        className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900"
                      />
                    </div>

                    <div>
                      <label className="block text-neutral-700 dark:text-neutral-300 font-medium mb-1">
                        Description &amp; Requested Outcome <span className="text-red-500">*</span>
                      </label>
                      <textarea
                        required
                        rows={4}
                        value={requestDescription}
                        onChange={(e) => setRequestDescription(e.target.value)}
                        placeholder={
                          requestType === 'change_request'
                            ? 'Describe the requested scope addition or change, desired workflow, and any timing considerations...'
                            : 'Please include full context, URLs, or reproduction steps...'
                        }
                        className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900"
                      />
                    </div>

                    {/* Informative attachment notice (no broken file inputs) */}
                    <div className="p-3 rounded-lg bg-neutral-50 dark:bg-neutral-800/50 border border-neutral-200 dark:border-neutral-800 text-[11px] text-neutral-500 dark:text-neutral-400">
                      <strong>Attachments Note:</strong> Direct binary file uploads are deferred. If you have screenshots or design files, please include a secure link (Google Drive, Dropbox, Loom) directly in the description.
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setIsCreatingRequest(false)}
                        className="px-3.5 py-1.5 text-xs text-neutral-600 hover:bg-neutral-100 rounded-lg"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={
                          requestSubmitting ||
                          (requestType === 'change_request' &&
                            publishedClientProjects.length === 0)
                        }
                        className="px-4 py-1.5 text-xs font-medium rounded-lg text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50"
                      >
                        {requestSubmitting
                          ? 'Submitting...'
                          : requestType === 'change_request'
                          ? 'Submit Change Request'
                          : 'Submit Request'}
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}
          </div>
        )}

        {/* =========================================================================
            SECTION: BILLING (Client Admin Only)
        ========================================================================== */}
        {activeTab === 'billing' && isClientAdmin && (
          <div className="space-y-6 animate-in fade-in duration-200">
            <div>
              <h2 className="text-xl font-bold font-display text-neutral-900 dark:text-neutral-100">
                Charges & Payment History
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
                View agreed project charges, recurring service billings, and payment allocation records.
              </p>
            </div>

            {/* Charges List */}
            <div className="space-y-4">
              <h3 className="text-sm font-bold text-neutral-800 dark:text-neutral-200">
                Charges & Statements
              </h3>
              {portalCharges.length === 0 ? (
                <div className="p-8 text-center bg-white/80 dark:bg-neutral-900/80 rounded-xl border border-neutral-200 dark:border-neutral-800 text-xs text-neutral-500">
                  No charges currently recorded.
                </div>
              ) : (
                <div className="bg-white/80 dark:bg-neutral-900/80 rounded-xl border border-neutral-200/80 dark:border-neutral-800/80 divide-y divide-neutral-100 dark:divide-neutral-800/60 overflow-hidden shadow-xs">
                  {portalCharges.map((ch) => (
                    <div key={ch.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                      <div>
                        <div className="font-semibold text-neutral-900 dark:text-neutral-100 text-sm">
                          {ch.description}
                        </div>
                        <div className="text-neutral-400 mt-0.5">
                          Due: {ch.dueDate} {ch.externalInvoiceRef ? `• Ref: ${ch.externalInvoiceRef}` : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-4 text-right">
                        <div>
                          <div className="font-bold text-neutral-900 dark:text-neutral-100 text-sm">
                            {formatMoneyMinor(ch.amountMinor, ch.currency)}
                          </div>
                          {ch.isVoid ? (
                            <div className="text-neutral-400 font-medium">Voided</div>
                          ) : ch.remainingMinor > 0 ? (
                            <div className="text-amber-600 font-medium">
                              Remaining: {formatMoneyMinor(ch.remainingMinor, ch.currency)}
                            </div>
                          ) : (
                            <div className="text-emerald-600 font-medium">Fully Paid</div>
                          )}
                        </div>
                        <span
                          className={`px-2.5 py-0.5 rounded-full font-medium ${
                            ch.isVoid || ch.status === 'void' || ch.status === 'voided'
                              ? 'bg-neutral-100 text-neutral-500'
                              : ch.remainingMinor === 0 || ch.status === 'paid'
                              ? 'bg-emerald-100 text-emerald-700'
                              : ch.status === 'overdue'
                              ? 'bg-red-100 text-red-700'
                              : ch.status === 'partially_paid' || ch.paidMinor > 0
                              ? 'bg-blue-100 text-blue-700'
                              : 'bg-amber-100 text-amber-700'
                          }`}
                        >
                          {ch.isVoid || ch.status === 'void' || ch.status === 'voided'
                            ? 'Voided'
                            : ch.remainingMinor === 0 || ch.status === 'paid'
                            ? 'Paid'
                            : ch.status === 'overdue'
                            ? 'Overdue'
                            : ch.status === 'partially_paid' || ch.paidMinor > 0
                            ? 'Partially Paid'
                            : 'Unpaid'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Payments List */}
            <div className="space-y-4">
              <h3 className="text-sm font-bold text-neutral-800 dark:text-neutral-200">
                Payment History
              </h3>
              {portalPayments.length === 0 ? (
                <div className="p-8 text-center bg-white/80 dark:bg-neutral-900/80 rounded-xl border border-neutral-200 dark:border-neutral-800 text-xs text-neutral-500">
                  No payments recorded yet.
                </div>
              ) : (
                <div className="bg-white/80 dark:bg-neutral-900/80 rounded-xl border border-neutral-200/80 dark:border-neutral-800/80 divide-y divide-neutral-100 dark:divide-neutral-800/60 overflow-hidden shadow-xs">
                  {portalPayments.map((p) => (
                    <div key={p.id} className="p-4 flex items-center justify-between text-xs">
                      <div>
                        <div className="font-medium text-neutral-900 dark:text-neutral-100">
                          {p.method.replace('_', ' ').toUpperCase()} {p.reference ? `• Ref: ${p.reference}` : ''}
                        </div>
                        <div className="text-neutral-400 mt-0.5">Date: {p.paymentDate}</div>
                      </div>
                      <div className="font-semibold text-emerald-600 text-sm">
                        +{formatMoneyMinor(p.amountMinor, p.currency)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Statutory invoice disclaimer and contact action */}
            <div className="p-4 rounded-xl bg-neutral-100 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <span className="text-neutral-500">
                Charges displayed are operational studio tracking records. Formal tax invoices are issued directly by {activeClientMembership.workspaceName}.
              </span>
              <button
                type="button"
                onClick={() => {
                  setRequestType('support');
                  setRequestCategory('billing');
                  setRequestSubject('Billing & Payment Inquiry');
                  setIsCreatingRequest(true);
                  setActiveTab('requests');
                }}
                className="px-3.5 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 font-medium text-neutral-800 dark:text-neutral-200 hover:bg-neutral-50 shrink-0"
              >
                Contact Studio Regarding Billing
              </button>
            </div>
          </div>
        )}

        {/* =========================================================================
            SECTION: PROJECTS
        ========================================================================== */}
        {activeTab === 'projects' && (
          <div className="space-y-6 animate-in fade-in duration-200">
            <div>
              <h2 className="text-xl font-bold font-display text-neutral-900 dark:text-neutral-100">
                Published Projects & Milestones
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
                Follow project progress, milestones, and client-requested action items.
              </p>
            </div>

            {portalProjects.length === 0 ? (
              <div className="p-12 text-center bg-white/80 dark:bg-neutral-900/80 rounded-xl border border-neutral-200 dark:border-neutral-800 text-xs text-neutral-500">
                No projects have been published to your portal yet.
              </div>
            ) : (
              <div className="space-y-6">
                {portalProjects.map((proj) => (
                  <div
                    key={proj.id}
                    className="p-6 rounded-xl bg-white/80 dark:bg-neutral-900/80 backdrop-blur-md border border-neutral-200/80 dark:border-neutral-800/80 shadow-xs space-y-5"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <h3 className="text-lg font-bold font-display text-neutral-900 dark:text-neutral-100">
                          {proj.title}
                        </h3>
                        <p className="text-xs text-neutral-500 mt-0.5">
                          Target Completion: {proj.targetDate || 'TBD'}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                        <span className="px-3 py-1 rounded-full text-xs font-semibold bg-blue-100 text-blue-700">
                          {proj.clientStatusSummary || 'In Progress'}
                        </span>
                        {canAccessClientPortalSection(portalConfig, 'requests', clientRole) && (
                          <button
                            type="button"
                            onClick={() => {
                              setRequestType('change_request');
                              setRequestCategory('change_request');
                              setRequestProjectId(proj.id);
                              setRequestError(null);
                              setIsCreatingRequest(true);
                              setActiveTab('requests');
                            }}
                            className="px-3 py-1 rounded-lg text-xs font-medium border border-indigo-300 dark:border-indigo-700 bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 transition-colors"
                          >
                            Request a change
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Milestones Checklist */}
                    {proj.milestones && proj.milestones.length > 0 && (
                      <div className="space-y-2 pt-2">
                        <h4 className="text-xs font-semibold uppercase tracking-wider text-neutral-400">
                          Milestones
                        </h4>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {proj.milestones.map((m) => (
                            <div
                              key={m.id}
                              className="p-3 rounded-lg border border-neutral-100 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-800/30 flex items-center gap-3 text-xs"
                            >
                              <div
                                className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                                  m.completed
                                    ? 'bg-emerald-500 text-white'
                                    : 'border-2 border-neutral-300 dark:border-neutral-700'
                                }`}
                              >
                                {m.completed && (
                                  <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                                  </svg>
                                )}
                              </div>
                              <span className={m.completed ? 'line-through text-neutral-400' : 'font-medium text-neutral-800 dark:text-neutral-200'}>
                                {m.title}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Requested Client Actions */}
                    {proj.clientActions && proj.clientActions.length > 0 && (
                      <div className="space-y-2 pt-3 border-t border-neutral-100 dark:border-neutral-800">
                        <h4 className="text-xs font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                          Action Required From Your Team
                        </h4>
                        <div className="space-y-2">
                          {proj.clientActions.map((act) => (
                            <div
                              key={act.id}
                              className={`p-3.5 rounded-lg border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                                act.completed
                                  ? 'bg-neutral-50 dark:bg-neutral-800/30 border-neutral-200 dark:border-neutral-800 opacity-70'
                                  : 'bg-amber-50/60 dark:bg-amber-950/20 border-amber-300/80 dark:border-amber-900/60'
                              }`}
                            >
                              <div>
                                <div className="font-semibold text-neutral-900 dark:text-neutral-100">{act.title}</div>
                                {act.description && (
                                  <div className="text-neutral-500 mt-0.5">{act.description}</div>
                                )}
                                {act.completed && act.responseNotes && (
                                  <div className="text-emerald-600 mt-1 font-medium">Response: {act.responseNotes}</div>
                                )}
                              </div>
                              {!act.completed && (
                                <button
                                  type="button"
                                  onClick={() => setRespondingAction({ project: proj, action: act })}
                                  className="self-start sm:self-auto px-3 py-1.5 text-xs font-medium rounded-lg text-white bg-blue-600 hover:bg-blue-700 shrink-0"
                                >
                                  Complete Action
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Complete Action Modal */}
            {respondingAction && (
              <div className="fixed inset-0 z-50 overflow-y-auto bg-neutral-900/50 backdrop-blur-xs flex items-center justify-center p-4">
                <div className="bg-white dark:bg-neutral-900 rounded-xl max-w-md w-full my-auto p-6 shadow-2xl border border-neutral-200 dark:border-neutral-800 space-y-4">
                  <h3 className="text-base font-bold font-display text-neutral-900 dark:text-neutral-100">
                    Complete Action: {respondingAction.action.title}
                  </h3>
                  <p className="text-xs text-neutral-500">
                    Provide any notes, feedback, or verification for the studio team.
                  </p>
                  <textarea
                    rows={4}
                    value={actionResponseNotes}
                    onChange={(e) => setActionResponseNotes(e.target.value)}
                    placeholder="e.g. Uploaded copy to Google Drive / Approved the design mockup..."
                    className="w-full p-2.5 text-xs rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setRespondingAction(null)}
                      className="px-3 py-1.5 text-xs text-neutral-600 hover:bg-neutral-100 rounded-lg"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={actionResponseSubmitting}
                      onClick={handleCompleteAction}
                      className="px-4 py-1.5 text-xs font-medium rounded-lg text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50"
                    >
                      {actionResponseSubmitting ? 'Saving...' : 'Mark as Completed'}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* =========================================================================
            SECTION: QUOTES (Client Admin Only)
        ========================================================================== */}
        {activeTab === 'quotes' && isClientAdmin && (
          <div className="space-y-6 animate-in fade-in duration-200">
            <div>
              <h2 className="text-xl font-bold font-display text-neutral-900 dark:text-neutral-100">
                Commercial Offers & Quotes
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
                Review, accept, or decline proposals prepared by {activeClientMembership.workspaceName}.
              </p>
            </div>

            {portalQuotes.length === 0 ? (
              <div className="p-12 text-center bg-white/80 dark:bg-neutral-900/80 rounded-xl border border-neutral-200 dark:border-neutral-800 text-xs text-neutral-500">
                No quotes currently available for review.
              </div>
            ) : (
              <div className="space-y-6">
                {portalQuotes.map((quote) => (
                  <div
                    key={quote.id}
                    className="p-6 rounded-xl bg-white/80 dark:bg-neutral-900/80 backdrop-blur-md border border-neutral-200/80 dark:border-neutral-800/80 shadow-xs space-y-5"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-neutral-100 dark:border-neutral-800 pb-4">
                      <div>
                        <div className="flex items-center gap-2 mb-1 flex-wrap">
                          <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300">
                            {quote.quoteNumber}
                          </span>
                          {quote.linkedChangeRequestId && (
                            <span className="text-xs px-2 py-0.5 rounded bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-semibold">
                              Linked to Project Change Request
                            </span>
                          )}
                          <span className="text-xs text-neutral-400">Valid until {quote.validUntilDate}</span>
                        </div>
                        <h3 className="text-lg font-bold font-display text-neutral-900 dark:text-neutral-100">
                          {quote.title}
                        </h3>
                      </div>
                      <span
                        className={`self-start sm:self-auto px-3 py-1 rounded-full text-xs font-semibold capitalize ${
                          quote.status === 'sent'
                            ? 'bg-blue-100 text-blue-700'
                            : quote.status === 'accepted'
                            ? 'bg-emerald-100 text-emerald-700'
                            : quote.status === 'declined'
                            ? 'bg-red-100 text-red-700'
                            : 'bg-neutral-100 text-neutral-500'
                        }`}
                      >
                        {quote.status}
                      </span>
                    </div>

                    {/* Financial Summary */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-4 rounded-xl bg-neutral-50/70 dark:bg-neutral-800/40 text-xs">
                      <div>
                        <span className="text-neutral-400">One-Time Project Fee:</span>
                        <div className="text-base font-bold text-neutral-900 dark:text-neutral-100 mt-0.5">
                          {formatMoneyMinor(quote.oneTimeTotalMinor, quote.currency)}
                        </div>
                      </div>
                      <div>
                        <span className="text-neutral-400">Recurring Annualized:</span>
                        <div className="text-base font-bold text-neutral-900 dark:text-neutral-100 mt-0.5">
                          {formatMoneyMinor(quote.annualizedRecurringEstimateMinor, quote.currency)}/yr
                        </div>
                      </div>
                      {quote.taxHandlingStatement && (
                        <div className="col-span-2 sm:col-span-1">
                          <span className="text-neutral-400">Tax Treatment:</span>
                          <div className="font-medium text-neutral-800 dark:text-neutral-200 mt-0.5">
                            {quote.taxHandlingStatement}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Scope & Deliverables */}
                    {quote.scopeAndDeliverables && (
                      <div className="space-y-1 text-xs">
                        <span className="font-semibold text-neutral-500 uppercase tracking-wider">
                          Scope & Deliverables
                        </span>
                        <p className="text-neutral-700 dark:text-neutral-300 whitespace-pre-wrap">
                          {quote.scopeAndDeliverables}
                        </p>
                      </div>
                    )}

                    {/* Exclusions */}
                    {quote.exclusions && (
                      <div className="space-y-1 text-xs">
                        <span className="font-semibold text-neutral-500 uppercase tracking-wider">
                          Exclusions
                        </span>
                        <p className="text-neutral-700 dark:text-neutral-300 whitespace-pre-wrap">
                          {quote.exclusions}
                        </p>
                      </div>
                    )}

                    {/* Payment Terms */}
                    {quote.paymentTerms && (
                      <div className="space-y-1 text-xs">
                        <span className="font-semibold text-neutral-500 uppercase tracking-wider">
                          Payment Terms
                        </span>
                        <p className="text-neutral-700 dark:text-neutral-300 whitespace-pre-wrap">
                          {quote.paymentTerms}
                        </p>
                      </div>
                    )}

                    {/* Decision Action Buttons for Sent Quotes */}
                    {quote.status === 'sent' && (
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-3 pt-4 border-t border-neutral-100 dark:border-neutral-800">
                        {quote.linkedChangeRequestId ? (
                          <div className="w-full flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-lg bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 text-xs">
                            <span className="text-indigo-900 dark:text-indigo-200">
                              This quote is part of a Project Change Request. Please review the full
                              scope and schedule impact in Requests to approve or decline both
                              together.
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedRequestId(quote.linkedChangeRequestId!);
                                setActiveTab('requests');
                              }}
                              className="px-4 py-2 text-xs font-semibold rounded-lg text-white bg-indigo-600 hover:bg-indigo-700 shrink-0"
                            >
                              Review Change Proposal
                            </button>
                          </div>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedQuoteForDecision({ quote, action: 'declined' })
                              }
                              className="px-4 py-2 text-xs font-semibold rounded-lg border border-red-200 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/20 transition-colors"
                            >
                              Decline Offer
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedQuoteForDecision({ quote, action: 'accepted' })
                              }
                              className="px-5 py-2 text-xs font-semibold rounded-lg text-white bg-blue-600 hover:bg-blue-700 transition-colors"
                            >
                              Accept Offer
                            </button>
                          </>
                        )}
                      </div>
                    )}

                    {quote.decisionAt && (
                      <div className="text-[11px] text-neutral-400 pt-2 border-t border-neutral-100 dark:border-neutral-800">
                        Decided by {quote.decisionByName} on {new Date(quote.decisionAt).toLocaleDateString()}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Quote Decision Modal */}
            {selectedQuoteForDecision && (
              <div className="fixed inset-0 z-50 overflow-y-auto bg-neutral-900/50 backdrop-blur-xs flex items-center justify-center p-4">
                <div className="bg-white dark:bg-neutral-900 rounded-xl max-w-md w-full my-auto p-6 shadow-2xl border border-neutral-200 dark:border-neutral-800 space-y-4">
                  <h3 className="text-base font-bold font-display text-neutral-900 dark:text-neutral-100">
                    {selectedQuoteForDecision.action === 'accepted' ? 'Accept Quote Offer' : 'Decline Quote Offer'}
                  </h3>
                  <p className="text-xs text-neutral-500">
                    {selectedQuoteForDecision.action === 'accepted'
                      ? `Accepting quote ${selectedQuoteForDecision.quote.quoteNumber} records your commercial approval in Yillee and notifies the studio team. This records an agreement audit record and is not an automated certified electronic signature.`
                      : `Declining quote ${selectedQuoteForDecision.quote.quoteNumber} will inform the studio team to revise or withdraw this proposal.`}
                  </p>

                  <div className="space-y-2">
                    <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                      Optional Notes / Reference
                    </label>
                    <textarea
                      rows={3}
                      value={quoteDecisionNotes}
                      onChange={(e) => setQuoteDecisionNotes(e.target.value)}
                      placeholder="e.g. Approved per email discussion..."
                      className="w-full p-2.5 text-xs rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900"
                    />
                  </div>

                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setSelectedQuoteForDecision(null)}
                      className="px-3 py-1.5 text-xs rounded-lg text-neutral-600 hover:bg-neutral-100"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={quoteDecisionSubmitting}
                      onClick={handleQuoteDecisionSubmit}
                      className={`px-4 py-1.5 text-xs font-semibold rounded-lg text-white ${
                        selectedQuoteForDecision.action === 'accepted'
                          ? 'bg-blue-600 hover:bg-blue-700'
                          : 'bg-red-600 hover:bg-red-700'
                      }`}
                    >
                      {quoteDecisionSubmitting ? 'Processing...' : `Confirm ${selectedQuoteForDecision.action === 'accepted' ? 'Acceptance' : 'Decline'}`}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* =========================================================================
            SECTION: MY TEAM (Client Admin Only, when enabled by Studio)
        ========================================================================== */}
        {activeTab === 'team' && isClientAdmin && (
          <div className="space-y-6 animate-in fade-in duration-200">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold font-display text-neutral-900 dark:text-neutral-100">
                  Client Organization Team
                </h2>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
                  Manage members of your organization with access to this Client Portal.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsInvitingMember(true)}
                className="px-4 py-2 text-sm font-medium rounded-lg text-white bg-blue-600 hover:bg-blue-700 transition-colors self-start sm:self-auto"
              >
                + Invite Team Member
              </button>
            </div>

            {inviteSuccessLink && (
              <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                    Invitation Created for {inviteSuccessLink.email}
                  </div>
                  <button
                    type="button"
                    onClick={() => setInviteSuccessLink(null)}
                    className="text-xs text-emerald-600 hover:underline"
                  >
                    Dismiss
                  </button>
                </div>
                <p className="text-xs text-emerald-700 dark:text-emerald-400">
                  Share this single-use link with your colleague. It will expire on {new Date(inviteSuccessLink.expiresAt).toLocaleDateString()}.
                </p>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={inviteSuccessLink.url}
                    className="flex-1 p-2 text-xs rounded border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-neutral-900 font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => navigator.clipboard.writeText(inviteSuccessLink.url)}
                    className="px-3 py-2 text-xs font-medium rounded bg-emerald-600 hover:bg-emerald-700 text-white shrink-0"
                  >
                    Copy Link
                  </button>
                </div>
              </div>
            )}

            {/* List Active Members in this client org */}
            <div className="bg-white/80 dark:bg-neutral-900/80 rounded-xl border border-neutral-200/80 dark:border-neutral-800/80 divide-y divide-neutral-100 dark:divide-neutral-800/60 overflow-hidden shadow-xs">
              {clientMembershipsInWorkspace
                .filter((m) => m.clientId === clientId)
                .map((m) => (
                  <div key={m.id} className="p-4 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-semibold text-neutral-900 dark:text-neutral-100">{m.displayName}</div>
                      <div className="text-neutral-400">{m.email}</div>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full font-medium bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 uppercase tracking-wider text-[11px]">
                      {m.role === 'client_admin' ? 'Client Admin' : 'Client Member'}
                    </span>
                  </div>
                ))}
            </div>

            {/* Invite Modal */}
            {isInvitingMember && (
              <div className="fixed inset-0 z-50 overflow-y-auto bg-neutral-900/50 backdrop-blur-xs flex items-center justify-center p-4">
                <div className="bg-white dark:bg-neutral-900 rounded-xl max-w-md w-full my-auto p-6 shadow-2xl border border-neutral-200 dark:border-neutral-800 space-y-4">
                  <h3 className="text-base font-bold font-display text-neutral-900 dark:text-neutral-100">
                    Invite Team Member
                  </h3>
                  <p className="text-xs text-neutral-500">
                    Invited colleagues will be able to follow support requests and view published project updates.
                  </p>

                  <form onSubmit={handleInviteMember} className="space-y-4 text-xs">
                    <div>
                      <label className="block text-neutral-700 dark:text-neutral-300 font-medium mb-1">
                        Email Address <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="email"
                        required
                        value={inviteEmail}
                        onChange={(e) => setInviteEmail(e.target.value)}
                        placeholder="colleague@example.com"
                        className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900"
                      />
                    </div>

                    <div>
                      <label className="block text-neutral-700 dark:text-neutral-300 font-medium mb-1">
                        Role
                      </label>
                      <select
                        value={inviteRole}
                        onChange={(e) => setInviteRole(e.target.value as ClientPortalRole)}
                        className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900"
                      >
                        <option value="client_member">Client Member (Tickets & Projects)</option>
                        <option value="client_admin">Client Admin (Billing & Quotes)</option>
                      </select>
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setIsInvitingMember(false)}
                        className="px-3 py-1.5 text-xs text-neutral-600 hover:bg-neutral-100 rounded-lg"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={inviteSubmitting}
                        className="px-4 py-1.5 text-xs font-medium rounded-lg text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50"
                      >
                        {inviteSubmitting ? 'Generating...' : 'Generate Invitation Link'}
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}
          </div>
        )}

        {/* =========================================================================
            SECTION: NOTIFICATIONS (Full Notification Center Page)
        ========================================================================== */}
        {activeTab === 'notifications' && (
          <NotificationsPageView
            notifications={portalNotifications}
            userUid={user?.uid || ''}
            surface="client_portal"
            loading={notificationsLoading}
            error={notificationsError}
            actionContext={{
              surface: 'client_portal',
              userUid: user?.uid || '',
              workspaceId,
              clientMembership: activeClientMembership,
              supportRequests,
              portalQuotes,
              portalProjects: publishedClientProjects,
              portalCharges,
              portalServices,
            }}
            notificationPreferences={notificationPreferences}
            userNotificationPreferences={profile?.notificationPreferences || null}
            onUpdateNotificationPreference={updateNotificationPreference}
            onRetry={retryNotifications}
            onMarkRead={markNotificationRead}
            onMarkGroupRead={markNotificationGroupRead}
            onMarkAllRead={markAllNotificationsRead}
            onSelectNotification={handleSelectPortalNotification}
          />
        )}
      </main>
    </div>
  );
}
