import React, { useMemo, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { useWorkspace } from '../context/WorkspaceContext';
import { db } from '../lib/firebase';
import {
  addCalendarDays,
  deriveChangeRequestBillingSummary,
  detectProjectTargetDateConflict,
  evaluateChangeProposalEligibility,
  formatChangeWorkflowLabel,
  formatDurationMinutes,
  formatMoneyMinor,
  formatScheduleImpactLabel,
  formatScopeAssessmentLabel,
  formatTimeEntryClassificationLabel,
  getWorkspaceTodayISO,
  normalizeQuoteLineItem,
  parseAmountToMinor,
  resolveChangeWorkflowState,
  resolveRequestType,
  resolveSupportRequestTimeBreakdown,
  validateChangeRequestAssessmentForProposal,
  type ChangeRequestServiceExecutionInput,
  type ChangeRequestTaskExecutionInput,
} from '../domain/businessLogic';
import {
  addSupportRequestInternalNoteRecord,
  addSupportRequestPublicReplyRecord,
  applyApprovedChangeRequestRecord,
  applyChangeRequestHoursToProjectBudgetRecord,
  createLinkedTaskFromSupportRequestRecord,
  createOrLinkChangeRequestChargeRecord,
  createSupportRequestRecord,
  linkQuoteToChangeRequestRecord,
  publishChangeRequestProposalRecord,
  reclassifySupportRequestAsChangeRequestRecord,
  recordChangeRequestDecisionRecord,
  saveChangeRequestAssessmentRecord,
  saveQuoteDraftRecord,
  saveSupportRequestInternalTriageRecord,
  startWorkspaceTimerRecord,
  updateChangeRequestWorkflowStateRecord,
  updateSupportRequestStatusRecord,
} from '../services/workspaceRepository';
import {
  ChangeRequestDecisionSource,
  ChangeRequestScheduleImpactType,
  ChangeRequestScopeAssessment,
  ChangeRequestWorkflowState,
  RequestType,
  SupportRequest,
  SupportRequestBillingAssessment,
  SupportRequestCategory,
  SupportRequestInternal,
  SupportRequestInternalNote,
  SupportRequestReply,
  SupportRequestStatus,
  SupportRequestUrgency,
  TimeEntry,
} from '../types/domain';

interface SupportRequestsViewProps {
  initialSelectedRequestId?: string | null;
  onClearInitialSelectedRequest?: () => void;
  initialNewChangeRequestProjectId?: string | null;
  onClearInitialNewChangeRequestProject?: () => void;
  onClearInitialSelection?: () => void;
  onNavigateToQuotes?: () => void;
  onNavigateToTasks?: () => void;
  onNavigateToProjects?: () => void;
  onNavigateToBilling?: (chargeId?: string) => void;
  onOpenLogTime?: (prefill: {
    clientId?: string;
    projectId?: string;
    taskId?: string;
    requestId?: string;
    changeRequestId?: string;
    serviceId?: string;
  }) => void;
  onEditTimeEntry?: (entry: TimeEntry) => void;
}

export function SupportRequestsView({
  initialSelectedRequestId,
  onClearInitialSelectedRequest,
  initialNewChangeRequestProjectId,
  onClearInitialNewChangeRequestProject,
  onClearInitialSelection,
  onNavigateToQuotes,
  onNavigateToTasks,
  onNavigateToProjects,
  onNavigateToBilling,
  onOpenLogTime,
  onEditTimeEntry,
}: SupportRequestsViewProps) {
  const {
    activeWorkspace: workspace,
    activeWorkspaceId,
    user,
    profile,
    clients,
    projects,
    websites,
    services,
    renewals,
    quotes,
    charges,
    tasks,
    timeEntries,
    currentUserActiveTimer,
    portalProjects,
    supportRequests,
    supportRequestInternalMap,
  } = useWorkspace();

  const todayISO = useMemo(
    () => getWorkspaceTodayISO(workspace?.timezone || 'Europe/Athens'),
    [workspace?.timezone]
  );

  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(null);
  const [filterRequestType, setFilterRequestType] = useState<'all' | 'change_request' | 'support'>('all');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [filterChangeWorkflow, setFilterChangeWorkflow] = useState<string>('all');
  const [filterProjectId, setFilterProjectId] = useState<string>('all');
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // New Request / New Change Request modal state
  const [isCreating, setIsCreating] = useState(false);
  const [createRequestType, setCreateRequestType] = useState<RequestType>('support');
  const [createClientId, setCreateClientId] = useState('');
  const [createProjectId, setCreateProjectId] = useState('');
  const [createCategory, setCreateCategory] = useState<SupportRequestCategory>('support');
  const [createUrgency, setCreateUrgency] = useState<SupportRequestUrgency>('standard');
  const [createSubject, setCreateSubject] = useState('');
  const [createDescription, setCreateDescription] = useState('');
  const [createAssetId, setCreateAssetId] = useState('');
  const [createServiceId, setCreateServiceId] = useState('');
  const [createSubmitting, setCreateSubmitting] = useState(false);
  const [createError, setCreateError] = useState('');

  // Handle deep-link selection from ProjectsView or Notifications
  React.useEffect(() => {
    if (initialSelectedRequestId) {
      setSelectedRequestId(initialSelectedRequestId);
      if (onClearInitialSelectedRequest) {
        onClearInitialSelectedRequest();
      }
      if (onClearInitialSelection) {
        onClearInitialSelection();
      }
    }
  }, [initialSelectedRequestId, onClearInitialSelectedRequest, onClearInitialSelection]);

  // Handle "Project details -> Changes -> New change request" entry point
  React.useEffect(() => {
    if (initialNewChangeRequestProjectId) {
      const targetProject = projects.find((p) => p.id === initialNewChangeRequestProjectId);
      if (targetProject) {
        setCreateRequestType('change_request');
        setCreateCategory('change_request');
        setCreateClientId(targetProject.clientId);
        setCreateProjectId(targetProject.id);
        setCreateAssetId(targetProject.websiteId || '');
        setCreateServiceId('');
        setCreateError('');
        setIsCreating(true);
      }
      if (onClearInitialNewChangeRequestProject) {
        onClearInitialNewChangeRequestProject();
      }
      if (onClearInitialSelection) {
        onClearInitialSelection();
      }
    }
  }, [initialNewChangeRequestProjectId, projects, onClearInitialNewChangeRequestProject, onClearInitialSelection]);

  const selectedRequest = useMemo(
    () => supportRequests.find((r) => r.id === selectedRequestId) || null,
    [supportRequests, selectedRequestId]
  );

  const selectedInternal: SupportRequestInternal | null = useMemo(() => {
    if (!selectedRequestId) return null;
    return supportRequestInternalMap[selectedRequestId] || null;
  }, [selectedRequestId, supportRequestInternalMap]);

  const selectedProject = useMemo(() => {
    if (!selectedRequest?.projectId) return null;
    return projects.find((p) => p.id === selectedRequest.projectId) || null;
  }, [projects, selectedRequest?.projectId]);

  const selectedClient = useMemo(() => {
    if (!selectedRequest) return null;
    return clients.find((c) => c.id === selectedRequest.clientId) || null;
  }, [clients, selectedRequest]);

  const linkedQuote = useMemo(() => {
    const qId =
      selectedRequest?.linkedQuoteId ||
      selectedRequest?.currentProposal?.linkedQuoteId ||
      selectedInternal?.linkedQuoteId ||
      '';
    if (!qId) return null;
    return quotes.find((q) => q.id === qId) || null;
  }, [quotes, selectedRequest, selectedInternal]);

  const eligibleClientQuotes = useMemo(() => {
    if (!selectedRequest) return [];
    return quotes.filter(
      (q) =>
        q.clientId === selectedRequest.clientId &&
        q.isCurrentRevision &&
        q.status !== 'declined' &&
        q.status !== 'expired'
    );
  }, [quotes, selectedRequest]);

  // Public replies state
  const [replies, setReplies] = useState<SupportRequestReply[]>([]);
  const [newReplyMessage, setNewReplyMessage] = useState('');
  const [isSendingReply, setIsSendingReply] = useState(false);

  // Internal notes state
  const [internalNotes, setInternalNotes] = useState<SupportRequestInternalNote[]>([]);
  const [newInternalNote, setNewInternalNote] = useState('');
  const [isAddingInternalNote, setIsAddingInternalNote] = useState(false);

  // Standard Support Triage state
  const [triagePriority, setTriagePriority] = useState<'low' | 'medium' | 'high' | 'urgent'>('medium');
  const [triageAssigneeName, setTriageAssigneeName] = useState('');
  const [triageTimeSpent, setTriageTimeSpent] = useState<number>(0);
  const [triageBilling, setTriageBilling] = useState<SupportRequestBillingAssessment>('awaiting_assessment');
  const [isSavingTriage, setIsSavingTriage] = useState(false);
  const [triageSavedMessage, setTriageSavedMessage] = useState(false);

  // Reclassify ordinary Support Request -> Change Request state
  const [reclassifyProjectId, setReclassifyProjectId] = useState('');
  const [isReclassifying, setIsReclassifying] = useState(false);

  // Change Request Assessment state
  const [crScopeAssessment, setCrScopeAssessment] =
    useState<ChangeRequestScopeAssessment>('not_assessed');
  const [crAssessmentSummary, setCrAssessmentSummary] = useState('');
  const [crProposedScope, setCrProposedScope] = useState('');
  const [crProposedExclusions, setCrProposedExclusions] = useState('');
  const [crScheduleImpactType, setCrScheduleImpactType] =
    useState<ChangeRequestScheduleImpactType>('no_change');
  const [crProposedTargetDate, setCrProposedTargetDate] = useState('');
  const [crScheduleImpactNotes, setCrScheduleImpactNotes] = useState('');
  const [crEstimatedHours, setCrEstimatedHours] = useState('');
  const [crProposedAdditionalHours, setCrProposedAdditionalHours] = useState('');
  const [crEstimatedDirectCost, setCrEstimatedDirectCost] = useState('');
  const [crInternalAssessmentNotes, setCrInternalAssessmentNotes] = useState('');
  const [isSavingCrAssessment, setIsSavingCrAssessment] = useState(false);
  const [isApplyingBudgetHours, setIsApplyingBudgetHours] = useState(false);
  const [isStartingRequestTimer, setIsStartingRequestTimer] = useState(false);
  const [crActionMessage, setCrActionMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Create draft quote inline modal state
  const [isCreatingDraftQuote, setIsCreatingDraftQuote] = useState(false);
  const [draftQuoteTitle, setDraftQuoteTitle] = useState('');
  const [draftQuoteAmount, setDraftQuoteAmount] = useState('');
  const [draftQuotePaymentTerms, setDraftQuotePaymentTerms] = useState('');
  const [isSavingDraftQuote, setIsSavingDraftQuote] = useState(false);

  // Manual studio decision modal state
  const [isManualDecisionModalOpen, setIsManualDecisionModalOpen] = useState(false);
  const [manualDecisionValue, setManualDecisionValue] = useState<'approved' | 'declined'>('approved');
  const [manualDecisionSource, setManualDecisionSource] =
    useState<ChangeRequestDecisionSource>('manual_email');
  const [manualDecisionRef, setManualDecisionRef] = useState('');
  const [isSubmittingManualDecision, setIsSubmittingManualDecision] = useState(false);

  // Apply Approved Change modal state
  const [isApplyModalOpen, setIsApplyModalOpen] = useState(false);
  const [applyTaskInputs, setApplyTaskInputs] = useState<ChangeRequestTaskExecutionInput[]>([]);
  const [applyServiceInputs, setApplyServiceInputs] = useState<ChangeRequestServiceExecutionInput[]>([]);
  const [applyTargetDateChange, setApplyTargetDateChange] = useState(true);
  const [confirmTargetDateOverwrite, setConfirmTargetDateOverwrite] = useState(false);
  const [applyExecutionNotes, setApplyExecutionNotes] = useState('');
  const [isApplyingChange, setIsApplyingChange] = useState(false);

  // Create or Link Charge modal state
  const [isChargeModalOpen, setIsChargeModalOpen] = useState(false);
  const [chargeDescription, setChargeDescription] = useState('');
  const [chargeIssueDate, setChargeIssueDate] = useState(todayISO);
  const [chargeDueDate, setChargeDueDate] = useState(addCalendarDays(todayISO, 14));
  const [chargeInvoiceRef, setChargeInvoiceRef] = useState('');
  const [isCreatingCharge, setIsCreatingCharge] = useState(false);

  // Synchronize triage & change request fields when selected request changes
  React.useEffect(() => {
    setCrActionMessage(null);
    if (selectedInternal) {
      setTriagePriority(selectedInternal.priority || 'medium');
      setTriageAssigneeName(selectedInternal.assigneeName || '');
      setTriageTimeSpent(selectedInternal.timeSpentMinutes || 0);
      setTriageBilling(selectedInternal.billingAssessment || 'awaiting_assessment');
      setCrEstimatedHours(
        selectedInternal.estimatedHours !== undefined && selectedInternal.estimatedHours !== null
          ? String(selectedInternal.estimatedHours)
          : ''
      );
      setCrEstimatedDirectCost(
        selectedInternal.estimatedDirectCostMinor !== undefined &&
          selectedInternal.estimatedDirectCostMinor !== null
          ? (selectedInternal.estimatedDirectCostMinor / 100).toFixed(2)
          : ''
      );
      setCrInternalAssessmentNotes(selectedInternal.internalAssessmentNotes || '');
    } else if (selectedRequest) {
      setTriagePriority(selectedRequest.clientUrgency === 'urgent' ? 'high' : 'medium');
      setTriageAssigneeName('');
      setTriageTimeSpent(0);
      setTriageBilling('awaiting_assessment');
      setCrEstimatedHours('');
      setCrEstimatedDirectCost('');
      setCrInternalAssessmentNotes('');
    }

    if (selectedRequest) {
      setCrScopeAssessment(selectedRequest.scopeAssessment || 'not_assessed');
      setCrAssessmentSummary(selectedRequest.assessmentSummary || '');
      setCrProposedScope(
        selectedRequest.proposedScopeAndDeliverables ||
          selectedRequest.assessmentSummary ||
          ''
      );
      setCrProposedExclusions(selectedRequest.proposedExclusions || '');
      setCrScheduleImpactType(selectedRequest.scheduleImpactType || 'no_change');
      setCrProposedTargetDate(selectedRequest.proposedProjectTargetDate || '');
      setCrScheduleImpactNotes(selectedRequest.scheduleImpactNotes || '');
      setCrProposedAdditionalHours(
        selectedRequest.proposedAdditionalMinutes !== undefined &&
          selectedRequest.proposedAdditionalMinutes !== null
          ? String(Math.round((selectedRequest.proposedAdditionalMinutes / 60) * 100) / 100)
          : selectedInternal?.estimatedHours !== undefined && selectedInternal?.estimatedHours !== null
          ? String(selectedInternal.estimatedHours)
          : ''
      );
      setReclassifyProjectId('');
    }
  }, [selectedRequestId, selectedInternal, selectedRequest]);

  // Subscribe to public replies
  React.useEffect(() => {
    if (!activeWorkspaceId || !selectedRequestId) {
      setReplies([]);
      return;
    }
    const unsub = onSnapshot(
      collection(db, 'workspaces', activeWorkspaceId, 'support_requests', selectedRequestId, 'replies'),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as SupportRequestReply)
          .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
        setReplies(list);
      },
      (err) => console.warn('Error fetching replies:', err)
    );
    return () => unsub();
  }, [activeWorkspaceId, selectedRequestId]);

  // Subscribe to internal notes
  React.useEffect(() => {
    if (!activeWorkspaceId || !selectedRequestId) {
      setInternalNotes([]);
      return;
    }
    const unsub = onSnapshot(
      collection(db, 'workspaces', activeWorkspaceId, 'support_request_notes'),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as SupportRequestInternalNote)
          .filter((n) => n.requestId === selectedRequestId)
          .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
        setInternalNotes(list);
      },
      (err) => console.warn('Error fetching internal notes:', err)
    );
    return () => unsub();
  }, [activeWorkspaceId, selectedRequestId]);

  // Filter requests
  const filteredRequests = useMemo(() => {
    return supportRequests.filter((r) => {
      const rType = resolveRequestType(r);
      if (filterRequestType !== 'all' && rType !== filterRequestType) return false;
      if (filterStatus !== 'all' && r.status !== filterStatus) return false;
      if (filterChangeWorkflow !== 'all') {
        if (rType !== 'change_request') return false;
        if (resolveChangeWorkflowState(r) !== filterChangeWorkflow) return false;
      }
      if (filterProjectId !== 'all' && r.projectId !== filterProjectId) return false;
      if (filterCategory !== 'all' && r.category !== filterCategory) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesSubject = r.subject.toLowerCase().includes(q);
        const matchesClient = r.clientName.toLowerCase().includes(q);
        const matchesNumber = r.requestNumber.toLowerCase().includes(q);
        const matchesProject = (r.projectName || '').toLowerCase().includes(q);
        if (!matchesSubject && !matchesClient && !matchesNumber && !matchesProject) return false;
      }
      return true;
    });
  }, [
    supportRequests,
    filterRequestType,
    filterStatus,
    filterChangeWorkflow,
    filterProjectId,
    filterCategory,
    searchQuery,
  ]);

  const changeRequestCounts = useMemo(() => {
    let total = 0;
    let awaitingDecision = 0;
    let approvedPendingExecution = 0;
    for (const r of supportRequests) {
      if (resolveRequestType(r) === 'change_request') {
        total += 1;
        const wf = resolveChangeWorkflowState(r);
        if (wf === 'awaiting_client_decision') awaitingDecision += 1;
        if (wf === 'approved') approvedPendingExecution += 1;
      }
    }
    return { total, awaitingDecision, approvedPendingExecution };
  }, [supportRequests]);

  const openNewRequestModal = (type: RequestType) => {
    setCreateRequestType(type);
    setCreateCategory(type === 'change_request' ? 'change_request' : 'support');
    setCreateClientId('');
    setCreateProjectId('');
    setCreateAssetId('');
    setCreateServiceId('');
    setCreateSubject('');
    setCreateDescription('');
    setCreateError('');
    setIsCreating(true);
  };

  const handleCreateRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError('');
    if (!createClientId || !createSubject.trim() || !createDescription.trim() || !user) return;
    const client = clients.find((c) => c.id === createClientId);
    if (!client) return;

    const isChangeReq = createRequestType === 'change_request' || createCategory === 'change_request';
    const targetProject = isChangeReq
      ? projects.find((p) => p.id === createProjectId && p.clientId === client.id)
      : undefined;

    if (isChangeReq && !targetProject) {
      setCreateError('Select a linked project belonging to this client for a Change Request.');
      return;
    }

    setCreateSubmitting(true);
    try {
      const selectedAsset = websites.find((w) => w.id === createAssetId);
      const selectedService = services.find((s) => s.id === createServiceId);

      const created = await createSupportRequestRecord({
        workspaceId: activeWorkspaceId,
        clientId: client.id,
        clientName: client.name,
        requestType: isChangeReq ? 'change_request' : 'support',
        category: isChangeReq ? 'change_request' : createCategory,
        subject: createSubject.trim(),
        description: createDescription.trim(),
        clientUrgency: createUrgency,
        projectId: targetProject?.id,
        projectName: targetProject?.name,
        baselineProjectTargetDate: targetProject?.targetDate || '',
        assetId: selectedAsset?.id,
        assetName: selectedAsset?.name,
        serviceId: selectedService?.id,
        serviceName: selectedService?.name,
        actorUid: user.uid,
        actorName: profile?.displayName || user.displayName || 'Studio Member',
        actorEmail: user.email || '',
        actorType: 'studio',
        existingRequestsCount: supportRequests.length,
      });

      setIsCreating(false);
      setCreateSubject('');
      setCreateDescription('');
      setCreateClientId('');
      setCreateProjectId('');
      setCreateAssetId('');
      setCreateServiceId('');
      setSelectedRequestId(created.id);
    } catch (err: any) {
      setCreateError(err?.message || 'Failed to create request.');
    } finally {
      setCreateSubmitting(false);
    }
  };

  const handleReclassifyAsChangeRequest = async () => {
    if (!selectedRequest || !reclassifyProjectId || !user) return;
    const targetProject = projects.find(
      (p) => p.id === reclassifyProjectId && p.clientId === selectedRequest.clientId
    );
    if (!targetProject) {
      setCrActionMessage({
        type: 'error',
        text: 'Select a valid project belonging to this client.',
      });
      return;
    }
    setIsReclassifying(true);
    setCrActionMessage(null);
    try {
      await reclassifySupportRequestAsChangeRequestRecord({
        workspaceId: activeWorkspaceId,
        request: selectedRequest,
        project: targetProject,
        actorUid: user.uid,
        actorName: profile?.displayName || user.displayName || 'Studio Member',
      });
      setCrActionMessage({
        type: 'success',
        text: `Reclassified as a Project Change Request linked to "${targetProject.name}".`,
      });
    } catch (err: any) {
      setCrActionMessage({
        type: 'error',
        text: err?.message || 'Could not reclassify request.',
      });
    } finally {
      setIsReclassifying(false);
    }
  };

  const handleSaveCrAssessment = async () => {
    if (!selectedRequest || !selectedProject || !user) return;
    setIsSavingCrAssessment(true);
    setCrActionMessage(null);
    try {
      const parsedHours = crEstimatedHours.trim() ? Number(crEstimatedHours.trim()) : null;
      const parsedAdditionalMins = crProposedAdditionalHours.trim()
        ? Math.max(0, Math.round(Number(crProposedAdditionalHours.trim()) * 60))
        : parsedHours !== null
        ? Math.max(0, Math.round(parsedHours * 60))
        : null;
      const parsedCostMinor = crEstimatedDirectCost.trim()
        ? parseAmountToMinor(crEstimatedDirectCost.trim())
        : null;

      await saveChangeRequestAssessmentRecord({
        workspaceId: activeWorkspaceId,
        request: selectedRequest,
        project: selectedProject,
        internal: selectedInternal,
        scopeAssessment: crScopeAssessment,
        assessmentSummary: crAssessmentSummary,
        proposedScopeAndDeliverables: crProposedScope || crAssessmentSummary,
        proposedExclusions: crProposedExclusions,
        scheduleImpactType: crScheduleImpactType,
        proposedProjectTargetDate:
          crScheduleImpactType === 'revised_target_date' ? crProposedTargetDate : '',
        scheduleImpactNotes: crScheduleImpactNotes,
        estimatedHours: parsedHours,
        proposedAdditionalMinutes: parsedAdditionalMins,
        estimatedDirectCostMinor: parsedCostMinor,
        internalAssessmentNotes: crInternalAssessmentNotes,
        priority: triagePriority,
        assigneeName: triageAssigneeName,
        timeSpentMinutes: triageTimeSpent,
        actorUid: user.uid,
        actorName: profile?.displayName || user.displayName || 'Studio Member',
      });
      setCrActionMessage({
        type: 'success',
        text: 'Change request assessment saved.',
      });
    } catch (err: any) {
      setCrActionMessage({
        type: 'error',
        text: err?.message || 'Failed to save assessment.',
      });
    } finally {
      setIsSavingCrAssessment(false);
    }
  };

  const handleCreateLinkedDraftQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRequest || !selectedProject || !user) return;
    const amountMinor = parseAmountToMinor(draftQuoteAmount);
    if (amountMinor <= 0) {
      setCrActionMessage({
        type: 'error',
        text: 'Enter a valid positive amount for the additional work quote.',
      });
      return;
    }
    setIsSavingDraftQuote(true);
    setCrActionMessage(null);
    try {
      const currency = selectedProject.currency || workspace?.defaultCurrency || 'EUR';
      const title =
        draftQuoteTitle.trim() ||
        `${selectedProject.name} — Change Request ${selectedRequest.requestNumber}: ${selectedRequest.subject}`.slice(
          0,
          160
        );
      const scopeText =
        crProposedScope.trim() ||
        crAssessmentSummary.trim() ||
        selectedRequest.description;

      const lineItem = normalizeQuoteLineItem({
        id: 'li_cr_1',
        itemType: 'one_time',
        description: `${selectedRequest.subject} (${selectedRequest.requestNumber})`,
        quantity: 1,
        unitPriceMinor: amountMinor,
        lineTotalMinor: amountMinor,
      });

      const createdQuote = await saveQuoteDraftRecord({
        workspaceId: activeWorkspaceId,
        actorUid: user.uid,
        actorName: profile?.displayName || user.displayName || 'Studio Member',
        existingQuotes: quotes,
        data: {
          clientId: selectedRequest.clientId,
          linkedProjectId: selectedProject.id,
          linkedChangeRequestId: selectedRequest.id,
          title,
          currency,
          issueDate: todayISO,
          validUntilDate: addCalendarDays(todayISO, 30),
          lineItems: [lineItem],
          scopeAndDeliverables: scopeText,
          exclusions: crProposedExclusions.trim(),
          paymentTerms:
            draftQuotePaymentTerms.trim() ||
            '100% upon approval of additional project scope.',
          recurringStartConditions: '',
          taxHandlingStatement: 'Prices exclude applicable VAT.',
          clientFacingNotes: `Prepared for Change Request ${selectedRequest.requestNumber} on project "${selectedProject.name}".`,
          internalNotes: crInternalAssessmentNotes.trim(),
        },
      });

      setCrScopeAssessment('additional_billable_work');
      setIsCreatingDraftQuote(false);
      setDraftQuoteTitle('');
      setDraftQuoteAmount('');
      setCrActionMessage({
        type: 'success',
        text: `Created and linked draft quote ${createdQuote.quoteNumber}.`,
      });
    } catch (err: any) {
      setCrActionMessage({
        type: 'error',
        text: err?.message || 'Could not create linked draft quote.',
      });
    } finally {
      setIsSavingDraftQuote(false);
    }
  };

  const handleLinkExistingQuote = async (quoteId: string) => {
    if (!selectedRequest || !quoteId || !user) return;
    const targetQuote = quotes.find((q) => q.id === quoteId);
    if (!targetQuote) return;
    setCrActionMessage(null);
    try {
      await linkQuoteToChangeRequestRecord({
        workspaceId: activeWorkspaceId,
        request: selectedRequest,
        quote: targetQuote,
        actorUid: user.uid,
        actorName: profile?.displayName || user.displayName || 'Studio Member',
      });
      setCrScopeAssessment('additional_billable_work');
      setCrActionMessage({
        type: 'success',
        text: `Linked quote ${targetQuote.quoteNumber} (Rev ${targetQuote.revisionNumber}).`,
      });
    } catch (err: any) {
      setCrActionMessage({
        type: 'error',
        text: err?.message || 'Failed to link quote.',
      });
    }
  };

  const handlePublishProposal = async () => {
    if (!selectedRequest || !selectedProject || !selectedClient || !workspace || !user) return;
    setCrActionMessage(null);
    try {
      // Save current assessment fields first so what the studio sees is published
      const parsedHours = crEstimatedHours.trim() ? Number(crEstimatedHours.trim()) : null;
      const parsedAdditionalMins = crProposedAdditionalHours.trim()
        ? Math.max(0, Math.round(Number(crProposedAdditionalHours.trim()) * 60))
        : parsedHours !== null
        ? Math.max(0, Math.round(parsedHours * 60))
        : null;
      const savedReq = await saveChangeRequestAssessmentRecord({
        workspaceId: activeWorkspaceId,
        request: selectedRequest,
        project: selectedProject,
        internal: selectedInternal,
        scopeAssessment: crScopeAssessment,
        assessmentSummary: crAssessmentSummary,
        proposedScopeAndDeliverables: crProposedScope || crAssessmentSummary,
        proposedExclusions: crProposedExclusions,
        scheduleImpactType: crScheduleImpactType,
        proposedProjectTargetDate:
          crScheduleImpactType === 'revised_target_date' ? crProposedTargetDate : '',
        scheduleImpactNotes: crScheduleImpactNotes,
        estimatedHours: parsedHours,
        proposedAdditionalMinutes: parsedAdditionalMins,
        estimatedDirectCostMinor: crEstimatedDirectCost.trim()
          ? parseAmountToMinor(crEstimatedDirectCost.trim())
          : null,
        internalAssessmentNotes: crInternalAssessmentNotes,
        priority: triagePriority,
        assigneeName: triageAssigneeName,
        timeSpentMinutes: triageTimeSpent,
        actorUid: user.uid,
        actorName: profile?.displayName || user.displayName || 'Studio Member',
      });

      const published = await publishChangeRequestProposalRecord({
        workspace,
        client: selectedClient,
        request: savedReq,
        project: selectedProject,
        linkedQuote,
        actorUid: user.uid,
        actorName: profile?.displayName || user.displayName || 'Studio Member',
      });

      setCrActionMessage({
        type: 'success',
        text: `Published Proposal Rev ${published.currentProposal?.revisionNumber} — now awaiting client decision.`,
      });
    } catch (err: any) {
      setCrActionMessage({
        type: 'error',
        text: err?.message || 'Could not publish change proposal.',
      });
    }
  };

  const handleRecordManualDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRequest || !selectedRequest.currentProposal || !user) return;
    setIsSubmittingManualDecision(true);
    setCrActionMessage(null);
    try {
      await recordChangeRequestDecisionRecord({
        workspaceId: activeWorkspaceId,
        request: selectedRequest,
        linkedQuote,
        decision: manualDecisionValue,
        expectedProposalRevisionNumber: selectedRequest.currentProposal.revisionNumber,
        expectedQuoteId: selectedRequest.currentProposal.linkedQuoteId || undefined,
        expectedQuoteRevisionNumber:
          selectedRequest.currentProposal.linkedQuoteRevisionNumber || undefined,
        actorType: 'studio_manual',
        user,
        actorName: profile?.displayName || user.displayName || 'Studio Member',
        decisionSource: manualDecisionSource,
        reasonOrReference: manualDecisionRef,
      });
      setIsManualDecisionModalOpen(false);
      setManualDecisionRef('');
      setCrActionMessage({
        type: 'success',
        text: `Recorded manual ${manualDecisionValue} decision for Proposal Rev ${selectedRequest.currentProposal.revisionNumber}.`,
      });
    } catch (err: any) {
      setCrActionMessage({
        type: 'error',
        text: err?.message || 'Could not record manual decision.',
      });
    } finally {
      setIsSubmittingManualDecision(false);
    }
  };

  const openApplyApprovedChangeModal = () => {
    if (!selectedRequest || !selectedProject) return;
    const proposal = selectedRequest.approvedProposalSnapshot || selectedRequest.currentProposal;
    const defaultTasks: ChangeRequestTaskExecutionInput[] = [];

    if (linkedQuote && linkedQuote.lineItems.length > 0) {
      const oneTimeItems = linkedQuote.lineItems.filter((li) => li.itemType === 'one_time');
      if (oneTimeItems.length > 0) {
        oneTimeItems.forEach((li, idx) => {
          defaultTasks.push({
            key: li.id || `item_${idx + 1}`,
            include: true,
            title: `[${selectedRequest.requestNumber}] ${li.description}`.slice(0, 200),
            description:
              proposal?.proposedScopeAndDeliverables || selectedRequest.description,
            dueDate:
              proposal?.proposedProjectTargetDate || selectedProject.targetDate || todayISO,
            priority: triagePriority || 'medium',
            assigneeName: triageAssigneeName || profile?.displayName || '',
          });
        });
      }
    }

    if (defaultTasks.length === 0) {
      defaultTasks.push({
        key: 'main',
        include: true,
        title: `[${selectedRequest.requestNumber}] ${selectedRequest.subject}`.slice(0, 200),
        description:
          proposal?.proposedScopeAndDeliverables || selectedRequest.description,
        dueDate:
          proposal?.proposedProjectTargetDate || selectedProject.targetDate || todayISO,
        priority: triagePriority || 'medium',
        assigneeName: triageAssigneeName || profile?.displayName || '',
      });
    }

    const defaultServices: ChangeRequestServiceExecutionInput[] = [];
    if (linkedQuote && linkedQuote.lineItems.length > 0) {
      linkedQuote.lineItems.forEach((li, idx) => {
        const isRecurring = li.itemType === 'recurring';
        defaultServices.push({
          key: li.id || `srv_${idx + 1}`,
          include: isRecurring,
          name: li.description.slice(0, 160),
          description: li.description,
          category: li.serviceCategory || (isRecurring ? 'support' : 'custom'),
          billingType: isRecurring ? 'recurring' : 'one_time',
          sellingPriceMinor: li.lineTotalMinor,
          billingInterval: li.billingInterval || 'annual',
          sourceCatalogItemId: li.sourceCatalogItemId,
          sourceQuoteLineItemId: li.id,
          notes: li.startConditionNote || '',
        });
      });
    }

    setApplyTaskInputs(defaultTasks);
    setApplyServiceInputs(defaultServices);
    setApplyTargetDateChange(
      proposal?.scheduleImpactType === 'revised_target_date' &&
        Boolean(proposal?.proposedProjectTargetDate)
    );
    setConfirmTargetDateOverwrite(false);
    setApplyExecutionNotes(selectedRequest.execution?.notes || '');
    setIsApplyModalOpen(true);
  };

  const handleApplyApprovedChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRequest || !selectedProject || !user) return;
    setIsApplyingChange(true);
    setCrActionMessage(null);
    try {
      const portalProject =
        portalProjects.find((pp) => pp.id === selectedProject.id) || null;
      await applyApprovedChangeRequestRecord({
        workspaceId: activeWorkspaceId,
        request: selectedRequest,
        project: selectedProject,
        portalProject,
        linkedQuote,
        existingTasks: tasks,
        existingServices: services,
        taskInputs: applyTaskInputs,
        serviceInputs: applyServiceInputs,
        applyTargetDateChange,
        confirmTargetDateOverwrite,
        executionNotes: applyExecutionNotes,
        actorUid: user.uid,
        actorName: profile?.displayName || user.displayName || 'Studio Member',
      });
      setIsApplyModalOpen(false);
      setCrActionMessage({
        type: 'success',
        text: 'Applied approved change request to project, tasks, and services.',
      });
    } catch (err: any) {
      setCrActionMessage({
        type: 'error',
        text: err?.message || 'Could not apply approved change request.',
      });
    } finally {
      setIsApplyingChange(false);
    }
  };

  const openCreateChargeModal = () => {
    if (!selectedRequest || !selectedProject) return;
    setChargeDescription(
      `${selectedProject.name} — Additional work (${selectedRequest.requestNumber}: ${selectedRequest.subject})`.slice(
        0,
        240
      )
    );
    setChargeIssueDate(todayISO);
    setChargeDueDate(addCalendarDays(todayISO, 14));
    setChargeInvoiceRef('');
    setIsChargeModalOpen(true);
  };

  const handleCreateOrLinkCharge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRequest || !selectedProject || !user) return;
    setIsCreatingCharge(true);
    setCrActionMessage(null);
    try {
      const result = await createOrLinkChangeRequestChargeRecord({
        workspaceId: activeWorkspaceId,
        request: selectedRequest,
        project: selectedProject,
        linkedQuote,
        existingCharges: charges,
        existingServices: services,
        issueDateISO: chargeIssueDate,
        dueDateISO: chargeDueDate,
        description: chargeDescription,
        externalInvoiceRef: chargeInvoiceRef,
        actorUid: user.uid,
        actorName: profile?.displayName || user.displayName || 'Studio Member',
      });
      setIsChargeModalOpen(false);
      setCrActionMessage({
        type: 'success',
        text: result.alreadyExists
          ? `Linked existing charge "${result.charge.description}" without duplicating billing.`
          : `Created charge "${result.charge.description}" in Billing.`,
      });
    } catch (err: any) {
      setCrActionMessage({
        type: 'error',
        text: err?.message || 'Could not create or link charge.',
      });
    } finally {
      setIsCreatingCharge(false);
    }
  };

  const handleWorkflowStateTransition = async (
    nextState: 'under_review' | 'completed' | 'cancelled'
  ) => {
    if (!selectedRequest || !user) return;
    setCrActionMessage(null);
    try {
      await updateChangeRequestWorkflowStateRecord({
        workspaceId: activeWorkspaceId,
        request: selectedRequest,
        nextState,
        actorUid: user.uid,
        actorName: profile?.displayName || user.displayName || 'Studio Member',
      });
      setCrActionMessage({
        type: 'success',
        text: `Change request marked as ${formatChangeWorkflowLabel(nextState)}.`,
      });
    } catch (err: any) {
      setCrActionMessage({
        type: 'error',
        text: err?.message || 'Could not update workflow state.',
      });
    }
  };

  const handleSendReply = async () => {
    if (!selectedRequest || !newReplyMessage.trim() || !user) return;
    setIsSendingReply(true);
    try {
      await addSupportRequestPublicReplyRecord({
        workspaceId: activeWorkspaceId,
        requestId: selectedRequest.id,
        clientId: selectedRequest.clientId,
        requestNumber: selectedRequest.requestNumber,
        requestSubject: selectedRequest.subject,
        authorUid: user.uid,
        authorName: profile?.displayName || user.displayName || 'Studio Member',
        authorType: 'studio',
        message: newReplyMessage.trim(),
        currentReplyCount: selectedRequest.replyCount || replies.length,
        isAwaitingProposalDecision:
          resolveRequestType(selectedRequest) === 'change_request' &&
          resolveChangeWorkflowState(selectedRequest) === 'awaiting_client_decision',
      });
      setNewReplyMessage('');
    } catch (err) {
      console.error('Failed to send reply:', err);
    } finally {
      setIsSendingReply(false);
    }
  };

  const handleAddInternalNote = async () => {
    if (!selectedRequest || !newInternalNote.trim() || !user) return;
    setIsAddingInternalNote(true);
    try {
      await addSupportRequestInternalNoteRecord({
        workspaceId: activeWorkspaceId,
        requestId: selectedRequest.id,
        authorUid: user.uid,
        authorName: profile?.displayName || user.displayName || 'Studio Member',
        note: newInternalNote.trim(),
      });
      setNewInternalNote('');
    } catch (err) {
      console.error('Failed to add internal note:', err);
    } finally {
      setIsAddingInternalNote(false);
    }
  };

  const handleSaveTriage = async () => {
    if (!selectedRequest || !user) return;
    setIsSavingTriage(true);
    try {
      await saveSupportRequestInternalTriageRecord({
        workspaceId: activeWorkspaceId,
        requestId: selectedRequest.id,
        clientId: selectedRequest.clientId,
        priority: triagePriority,
        assigneeUid: '',
        assigneeName: triageAssigneeName.trim(),
        timeSpentMinutes: triageTimeSpent,
        billingAssessment: triageBilling,
        linkedTaskId: selectedInternal?.linkedTaskId,
        linkedQuoteId: selectedInternal?.linkedQuoteId,
        actorUid: user.uid,
        actorName: profile?.displayName || user.displayName || 'Studio Member',
      });
      setTriageSavedMessage(true);
      setTimeout(() => setTriageSavedMessage(false), 2500);
    } catch (err) {
      console.error('Failed to save triage assessment:', err);
    } finally {
      setIsSavingTriage(false);
    }
  };

  const handleStatusChange = async (newStatus: SupportRequestStatus) => {
    if (!selectedRequest || !user) return;
    try {
      await updateSupportRequestStatusRecord({
        workspaceId: activeWorkspaceId,
        requestId: selectedRequest.id,
        clientId: selectedRequest.clientId,
        requestNumber: selectedRequest.requestNumber,
        newStatus,
        actorUid: user.uid,
        actorName: profile?.displayName || user.displayName || 'Studio Member',
      });
    } catch (err) {
      console.error('Failed to update status:', err);
    }
  };

  const handleCreateLinkedTask = async () => {
    if (!selectedRequest || !user) return;
    try {
      await createLinkedTaskFromSupportRequestRecord({
        workspaceId: activeWorkspaceId,
        request: selectedRequest,
        internal: selectedInternal || {
          id: selectedRequest.id,
          requestId: selectedRequest.id,
          workspaceId: activeWorkspaceId,
          clientId: selectedRequest.clientId,
          priority: triagePriority,
          assigneeUid: '',
          assigneeName: triageAssigneeName,
          timeSpentMinutes: triageTimeSpent,
          billingAssessment: triageBilling,
          linkedTaskId: '',
          linkedQuoteId: '',
          internalSummary: '',
          updatedBy: user.uid,
          updatedAt: new Date().toISOString(),
        },
        actorUid: user.uid,
        actorName: profile?.displayName || user.displayName || 'Studio Member',
      });
      if (onNavigateToTasks) {
        onNavigateToTasks();
      }
    } catch (err) {
      console.error('Failed to create linked task:', err);
    }
  };

  // Derived change request state for selectedRequest
  const isSelectedChangeRequest =
    selectedRequest ? resolveRequestType(selectedRequest) === 'change_request' : false;
  const selectedChangeWorkflow: ChangeRequestWorkflowState = selectedRequest
    ? resolveChangeWorkflowState(selectedRequest)
    : 'submitted';

  const requestTimeBreakdown = useMemo(() => {
    if (!selectedRequest) return null;
    return resolveSupportRequestTimeBreakdown(
      selectedRequest,
      selectedInternal,
      timeEntries,
      tasks
    );
  }, [selectedRequest, selectedInternal, timeEntries, tasks]);

  const handleStartRequestTimer = async () => {
    if (!selectedRequest || !user) return;
    setIsStartingRequestTimer(true);
    setCrActionMessage(null);
    try {
      const isChange = resolveRequestType(selectedRequest) === 'change_request';
      await startWorkspaceTimerRecord({
        workspaceId: activeWorkspaceId,
        userId: user.uid,
        userDisplayName: profile?.displayName || user.displayName || 'Studio Member',
        description: `${selectedRequest.requestNumber}: ${selectedRequest.subject}`,
        classification:
          (isChange && selectedRequest.scopeAssessment === 'additional_billable_work') ||
          triageBilling === 'additional_billable'
            ? 'additional_billable'
            : 'included',
        projectId: selectedRequest.projectId || undefined,
        requestId: isChange ? undefined : selectedRequest.id,
        changeRequestId: isChange ? selectedRequest.id : undefined,
        serviceId: selectedRequest.serviceId || undefined,
        existingTimer: currentUserActiveTimer,
        clients,
        projects,
        tasks,
        requests: supportRequests,
        services,
        renewals,
        todayISO,
      });
      setCrActionMessage({
        type: 'success',
        text: `Started timer for ${selectedRequest.requestNumber}.`,
      });
    } catch (err: any) {
      setCrActionMessage({
        type: 'error',
        text: err?.message || 'Could not start timer.',
      });
    } finally {
      setIsStartingRequestTimer(false);
    }
  };

  const handleApplyApprovedHoursToProjectBudget = async () => {
    if (!selectedRequest || !selectedProject || !user) return;
    setIsApplyingBudgetHours(true);
    setCrActionMessage(null);
    try {
      const res = await applyChangeRequestHoursToProjectBudgetRecord({
        project: selectedProject,
        changeRequest: selectedRequest,
        internal: selectedInternal,
        confirmBudgetConflictOverwrite: true,
        actorUid: user.uid,
        actorName: profile?.displayName || user.displayName || 'Studio Member',
      });
      setCrActionMessage({
        type: 'success',
        text: res.alreadyApplied
          ? 'Approved Change Request hours are already applied to the project budget.'
          : `Applied approved Change Request hours to "${selectedProject.name}" budget (now ${formatDurationMinutes(
              res.updatedProject.estimatedMinutes || 0
            )}).`,
      });
    } catch (err: any) {
      setCrActionMessage({
        type: 'error',
        text: err?.message || 'Could not apply Change Request hours to project budget.',
      });
    } finally {
      setIsApplyingBudgetHours(false);
    }
  };

  const proposalEligibility = useMemo(() => {
    if (!selectedRequest || !isSelectedChangeRequest) return null;
    return evaluateChangeProposalEligibility({
      request: selectedRequest,
      linkedQuote,
      referenceDateISO: todayISO,
    });
  }, [selectedRequest, isSelectedChangeRequest, linkedQuote, todayISO]);

  const billingSummary = useMemo(() => {
    if (!selectedRequest || !isSelectedChangeRequest) return null;
    return deriveChangeRequestBillingSummary({
      request: selectedRequest,
      linkedQuote,
      existingCharges: charges,
      existingServices: services,
      referenceDateISO: todayISO,
    });
  }, [selectedRequest, isSelectedChangeRequest, linkedQuote, charges, services, todayISO]);

  const targetDateConflictCheck = useMemo(() => {
    if (!selectedRequest || !selectedProject) return null;
    const proposal =
      selectedRequest.approvedProposalSnapshot || selectedRequest.currentProposal;
    if (!proposal) return null;
    return detectProjectTargetDateConflict({
      project: selectedProject,
      proposal,
      execution: selectedRequest.execution,
    });
  }, [selectedRequest, selectedProject]);

  const assessmentValidationPreview = useMemo(() => {
    if (!selectedRequest || !isSelectedChangeRequest) return null;
    return validateChangeRequestAssessmentForProposal({
      request: {
        ...selectedRequest,
        scopeAssessment: crScopeAssessment,
        assessmentSummary: crAssessmentSummary,
        proposedScopeAndDeliverables: crProposedScope || crAssessmentSummary,
        proposedExclusions: crProposedExclusions,
        scheduleImpactType: crScheduleImpactType,
        proposedProjectTargetDate:
          crScheduleImpactType === 'revised_target_date' ? crProposedTargetDate : '',
      },
      linkedQuote,
      referenceDateISO: todayISO,
    });
  }, [
    selectedRequest,
    isSelectedChangeRequest,
    crScopeAssessment,
    crAssessmentSummary,
    crProposedScope,
    crProposedExclusions,
    crScheduleImpactType,
    crProposedTargetDate,
    linkedQuote,
    todayISO,
  ]);

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="yille-page-title text-[#111114] dark:text-[#F5F5F7]">
            Requests &amp; Project Change Approvals
          </h2>
          <p className="text-xs text-zinc-600 dark:text-zinc-400">
            Triage client requests, assess project scope adjustments, track quote approvals, and schedule approved work.
          </p>
        </div>
        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={() => openNewRequestModal('change_request')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg yille-btn-secondary whitespace-nowrap"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
            </svg>
            <span>New Change Request</span>
          </button>
          <button
            type="button"
            onClick={() => openNewRequestModal('support')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg yille-btn-primary whitespace-nowrap"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            <span>New Support Request</span>
          </button>
        </div>
      </div>

      {/* Request Type Segmented Bar + Summary Metrics */}
      <div className="rounded-xl yille-solid-card p-4 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div
            className="flex items-center gap-1 p-1 rounded-xl liquid-glass-control max-w-full overflow-x-auto scrollbar-none"
            role="tablist"
            aria-label="Request types"
          >
            <button
              type="button"
              role="tab"
              aria-selected={filterRequestType === 'all'}
              onClick={() => {
                setFilterRequestType('all');
                setFilterChangeWorkflow('all');
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-all ${
                filterRequestType === 'all'
                  ? 'bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-[#111114] dark:hover:text-[#F5F5F7]'
              }`}
            >
              <span>All Requests</span>
              <span className="font-mono text-[11px] opacity-75">({supportRequests.length})</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={filterRequestType === 'change_request'}
              onClick={() => setFilterRequestType('change_request')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-all ${
                filterRequestType === 'change_request'
                  ? 'bg-[var(--surface-solid)] text-[#0066CC] dark:text-[#409CFF] shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-[#111114] dark:hover:text-[#F5F5F7]'
              }`}
            >
              <span>Change Requests</span>
              <span className="font-mono text-[11px] opacity-75">({changeRequestCounts.total})</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={filterRequestType === 'support'}
              onClick={() => {
                setFilterRequestType('support');
                setFilterChangeWorkflow('all');
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-all ${
                filterRequestType === 'support'
                  ? 'bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-[#111114] dark:hover:text-[#F5F5F7]'
              }`}
            >
              <span>Support Tickets</span>
              <span className="font-mono text-[11px] opacity-75">
                ({supportRequests.length - changeRequestCounts.total})
              </span>
            </button>
          </div>

          <div className="flex items-center gap-3 text-xs text-zinc-500 dark:text-zinc-400 flex-wrap">
            <span className="inline-flex items-center gap-1.5">
              <span>Awaiting Client Decision:</span>
              <span className="font-mono font-semibold tabular-nums text-amber-700 dark:text-amber-400">
                {changeRequestCounts.awaitingDecision}
              </span>
            </span>
            <span>•</span>
            <span className="inline-flex items-center gap-1.5">
              <span>Approved (Pending Execution):</span>
              <span className="font-mono font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                {changeRequestCounts.approvedPendingExecution}
              </span>
            </span>
          </div>
        </div>
      </div>

      {/* Filter and search bar */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center flex-wrap">
        <div className="relative flex-1 min-w-[220px]">
          <svg
            className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by subject, client, project, or ticket number..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] placeholder-zinc-400 focus:outline-none focus:ring-1 focus:ring-[#0066CC]"
          />
        </div>

        {filterRequestType !== 'support' && (
          <select
            value={filterChangeWorkflow}
            onChange={(e) => setFilterChangeWorkflow(e.target.value)}
            aria-label="Filter by change workflow"
            className="px-3 py-2 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] focus:outline-none focus:ring-1 focus:ring-[#0066CC]"
          >
            <option value="all">All Change Workflows</option>
            <option value="submitted">Submitted</option>
            <option value="under_review">Under review</option>
            <option value="awaiting_client_decision">Awaiting client decision</option>
            <option value="approved">Approved</option>
            <option value="in_progress">In progress</option>
            <option value="completed">Completed</option>
            <option value="declined">Declined</option>
            <option value="cancelled">Cancelled</option>
          </select>
        )}

        <select
          value={filterProjectId}
          onChange={(e) => setFilterProjectId(e.target.value)}
          aria-label="Filter by project"
          className="px-3 py-2 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] focus:outline-none focus:ring-1 focus:ring-[#0066CC]"
        >
          <option value="all">All Projects</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>

        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          aria-label="Filter by status"
          className="px-3 py-2 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] focus:outline-none focus:ring-1 focus:ring-[#0066CC]"
        >
          <option value="all">All Statuses</option>
          <option value="new">New</option>
          <option value="in_progress">In Progress</option>
          <option value="awaiting_client">Awaiting Client</option>
          <option value="resolved">Resolved</option>
          <option value="closed">Closed</option>
        </select>
      </div>

      {/* Requests table / list */}
      <div className="rounded-xl yille-solid-card overflow-hidden shadow-xs border border-[var(--border-subtle)]">
        {filteredRequests.length === 0 ? (
          <div className="p-12 text-center">
            <div className="w-10 h-10 rounded-lg bg-[var(--surface-elevated)] border border-[var(--border-subtle)] flex items-center justify-center mx-auto mb-3 text-zinc-400">
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
              </svg>
            </div>
            <h3 className="text-sm font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
              No requests found
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 max-w-sm mx-auto">
              Create a Project Change Request or Support Request, or adjust your filters.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)]">
            {filteredRequests.map((req) => {
              const internal = supportRequestInternalMap[req.id];
              const isSelected = selectedRequestId === req.id;
              const isChangeReq = resolveRequestType(req) === 'change_request';
              const changeWf = isChangeReq ? resolveChangeWorkflowState(req) : null;

              return (
                <div
                  key={req.id}
                  onClick={() => setSelectedRequestId(req.id)}
                  className={`p-4 transition-colors cursor-pointer flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 ${
                    isSelected
                      ? 'bg-[#0066CC]/5 dark:bg-[#0066CC]/10 border-l-2 border-l-[#0066CC]'
                      : 'hover:bg-[var(--surface-elevated)]'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      <span className="text-[11px] font-mono font-medium px-2 py-0.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-zinc-700 dark:text-zinc-300">
                        {req.requestNumber}
                      </span>
                      {isChangeReq ? (
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded border border-blue-500/20 bg-blue-500/10 text-[#0066CC] dark:text-[#409CFF]">
                          Change Request
                        </span>
                      ) : (
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-zinc-600 dark:text-zinc-400 capitalize">
                          {req.category.replace('_', ' ')}
                        </span>
                      )}
                      <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                        {req.clientName}
                      </span>
                      {req.projectName && (
                        <span className="text-[11px] px-2 py-0.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-zinc-600 dark:text-zinc-400">
                          Project: {req.projectName}
                        </span>
                      )}
                      {req.clientUrgency === 'urgent' && (
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded border border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-400">
                          Urgent
                        </span>
                      )}
                      {isChangeReq && req.scopeAssessment && req.scopeAssessment !== 'not_assessed' && (
                        <span
                          className={`text-[11px] px-2 py-0.5 rounded font-medium border ${
                            req.scopeAssessment === 'additional_billable_work'
                              ? 'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300'
                              : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
                          }`}
                        >
                          {formatScopeAssessmentLabel(req.scopeAssessment)}
                        </span>
                      )}
                      {isChangeReq && req.linkedQuoteNumber && (
                        <span className="text-[11px] font-mono px-2 py-0.5 rounded border border-blue-500/20 bg-blue-500/5 text-[#0066CC] dark:text-[#409CFF]">
                          {req.linkedQuoteNumber}
                          {req.linkedQuoteRevisionNumber && req.linkedQuoteRevisionNumber > 1
                            ? ` · Rev ${req.linkedQuoteRevisionNumber}`
                            : ''}
                        </span>
                      )}
                    </div>
                    <h4 className="text-sm font-semibold text-[#111114] dark:text-[#F5F5F7] truncate">
                      {req.subject}
                    </h4>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 line-clamp-1 mt-0.5">
                      {req.description}
                    </p>
                  </div>

                  <div className="flex items-center gap-4 shrink-0">
                    <div className="text-right">
                      {isChangeReq && changeWf ? (
                        <span
                          className={`inline-block px-2.5 py-0.5 text-xs font-medium rounded border ${
                            changeWf === 'submitted'
                              ? 'border-blue-500/30 bg-blue-500/10 text-[#0066CC] dark:text-[#409CFF]'
                              : changeWf === 'under_review'
                              ? 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400'
                              : changeWf === 'awaiting_client_decision'
                              ? 'border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-400'
                              : changeWf === 'approved' || changeWf === 'in_progress'
                              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                              : changeWf === 'completed'
                              ? 'border-teal-500/30 bg-teal-500/10 text-teal-700 dark:text-teal-400'
                              : 'border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-zinc-600 dark:text-zinc-400'
                          }`}
                        >
                          {formatChangeWorkflowLabel(changeWf)}
                        </span>
                      ) : (
                        <span
                          className={`inline-block px-2.5 py-0.5 text-xs font-medium rounded border ${
                            req.status === 'new'
                              ? 'border-blue-500/30 bg-blue-500/10 text-[#0066CC] dark:text-[#409CFF]'
                              : req.status === 'in_progress'
                              ? 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400'
                              : req.status === 'awaiting_client'
                              ? 'border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-400'
                              : req.status === 'resolved'
                              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                              : 'border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-zinc-600 dark:text-zinc-400'
                          }`}
                        >
                          {req.status.replace('_', ' ')}
                        </span>
                      )}
                      <div className="text-[11px] text-zinc-400 mt-1">
                        {(req.replyCount ?? 0) > 0 ? `${req.replyCount} replies` : 'No replies yet'}
                      </div>
                    </div>
                    {internal?.priority && (
                      <span
                        className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 border border-[var(--border-subtle)] rounded px-1.5 py-0.5 uppercase tracking-wider"
                        title="Studio-assigned priority"
                      >
                        {internal.priority}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Selected Request Detail Drawer */}
      {selectedRequest && (
        <div className="fixed inset-0 z-50 overflow-hidden bg-black/40 backdrop-blur-xs flex justify-end">
          <div className="w-full max-w-3xl bg-[var(--surface-solid)] h-full shadow-2xl flex flex-col border-l border-[var(--border-subtle)] animate-in slide-in-from-right duration-200">
            {/* Drawer Header */}
            <div className="p-4 sm:p-6 border-b border-[var(--border-subtle)] flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 flex-wrap mb-1">
                  <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-zinc-700 dark:text-zinc-300">
                    {selectedRequest.requestNumber}
                  </span>
                  {isSelectedChangeRequest ? (
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded border border-blue-500/20 bg-blue-500/10 text-[#0066CC] dark:text-[#409CFF]">
                      Project Change Request
                    </span>
                  ) : (
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-zinc-600 dark:text-zinc-400 capitalize">
                      Support Request
                    </span>
                  )}
                  <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                    • {selectedRequest.clientName}
                  </span>
                  {selectedRequest.projectName && (
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-zinc-700 dark:text-zinc-300">
                      Project: {selectedRequest.projectName}
                    </span>
                  )}
                  {selectedRequest.clientUrgency === 'urgent' && (
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded border border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-400">
                      Urgent
                    </span>
                  )}
                </div>
                <h3 className="text-lg font-bold text-[#111114] dark:text-[#F5F5F7] font-display">
                  {selectedRequest.subject}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRequestId(null)}
                aria-label="Close details"
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-[var(--surface-elevated)] transition-colors"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Drawer Content */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
              {crActionMessage && (
                <div
                  className={`p-3 rounded-lg text-xs font-medium border ${
                    crActionMessage.type === 'success'
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-800 dark:text-emerald-200'
                      : 'bg-red-500/10 border-red-500/30 text-red-800 dark:text-red-200'
                  }`}
                >
                  {crActionMessage.text}
                </div>
              )}

              {/* Status & Category Strip */}
              <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs">
                {isSelectedChangeRequest ? (
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-zinc-500 dark:text-zinc-400">Workflow:</span>
                    <span className="px-2.5 py-1 rounded text-xs font-medium border border-blue-500/30 bg-blue-500/10 text-[#0066CC] dark:text-[#409CFF]">
                      {formatChangeWorkflowLabel(selectedChangeWorkflow)}
                    </span>
                    {selectedChangeWorkflow === 'in_progress' && (
                      <button
                        type="button"
                        onClick={() => handleWorkflowStateTransition('completed')}
                        className="px-2.5 py-1 rounded yille-btn-primary text-xs font-medium transition-colors"
                      >
                        Mark Completed
                      </button>
                    )}
                    {selectedChangeWorkflow !== 'completed' &&
                      selectedChangeWorkflow !== 'cancelled' && (
                        <button
                          type="button"
                          onClick={() => handleWorkflowStateTransition('cancelled')}
                          className="px-2.5 py-1 rounded yille-btn-secondary text-xs transition-colors"
                        >
                          Cancel Request
                        </button>
                      )}
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <span className="text-zinc-500 dark:text-zinc-400">Status:</span>
                    <select
                      value={selectedRequest.status}
                      onChange={(e) => handleStatusChange(e.target.value as SupportRequestStatus)}
                      aria-label="Change status"
                      className="font-medium bg-[var(--surface-solid)] border border-[var(--border-subtle)] rounded-lg px-2.5 py-1 text-xs text-[#111114] dark:text-[#F5F5F7] focus:outline-none focus:ring-1 focus:ring-[#0066CC]"
                    >
                      <option value="new">New</option>
                      <option value="in_progress">In Progress</option>
                      <option value="awaiting_client">Awaiting Client</option>
                      <option value="resolved">Resolved</option>
                      <option value="closed">Closed</option>
                    </select>
                  </div>
                )}

                <div className="flex items-center gap-3 text-zinc-500 dark:text-zinc-400 flex-wrap">
                  {selectedProject && (
                    <span>
                      Project:{' '}
                      <strong className="text-zinc-800 dark:text-zinc-200">
                        {selectedProject.name}
                      </strong>
                      {onNavigateToProjects && (
                        <button
                          type="button"
                          onClick={onNavigateToProjects}
                          className="ml-1.5 text-[#0066CC] dark:text-[#409CFF] hover:underline"
                        >
                          Open
                        </button>
                      )}
                    </span>
                  )}
                  {selectedRequest.assetName && (
                    <span>
                      Asset:{' '}
                      <strong className="text-zinc-800 dark:text-zinc-200">
                        {selectedRequest.assetName}
                      </strong>
                    </span>
                  )}
                  {selectedRequest.serviceName && (
                    <span>
                      Service:{' '}
                      <strong className="text-zinc-800 dark:text-zinc-200">
                        {selectedRequest.serviceName}
                      </strong>
                    </span>
                  )}
                </div>
              </div>

              {/* Initial Message / Description */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
                  <span>
                    Submitted by{' '}
                    <strong className="text-zinc-700 dark:text-zinc-300">
                      {selectedRequest.createdByName || selectedRequest.requesterName}
                    </strong>{' '}
                    ({selectedRequest.createdByRole || selectedRequest.requesterRole})
                    {selectedRequest.requestSource === 'reclassified_from_support' && (
                      <span className="ml-1.5 text-[#0066CC] dark:text-[#409CFF]">
                        • Reclassified from Support Request
                      </span>
                    )}
                  </span>
                  <span className="font-mono">{new Date(selectedRequest.createdAt || '').toLocaleString()}</span>
                </div>
                <div className="p-4 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs text-[#111114] dark:text-[#F5F5F7] whitespace-pre-wrap leading-relaxed">
                  {selectedRequest.description}
                </div>
              </div>

              {/* Reclassify Ordinary Support Request -> Project Change Request */}
              {!isSelectedChangeRequest && (
                <div className="p-3.5 rounded-xl yille-solid-card border border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs">
                  <div>
                    <div className="font-semibold text-[#111114] dark:text-[#F5F5F7]">
                      Is this a change to an agreed project's scope?
                    </div>
                    <p className="text-zinc-500 dark:text-zinc-400 mt-0.5">
                      Reclassify this ticket as a Project Change Request to assess scope, link a quote, and track formal client approval while preserving all replies and notes.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      value={reclassifyProjectId}
                      onChange={(e) => setReclassifyProjectId(e.target.value)}
                      aria-label="Select project to reclassify"
                      className="px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] text-xs"
                    >
                      <option value="">Select client project...</option>
                      {projects
                        .filter((p) => p.clientId === selectedRequest.clientId)
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                    </select>
                    <button
                      type="button"
                      disabled={!reclassifyProjectId || isReclassifying}
                      onClick={handleReclassifyAsChangeRequest}
                      className="px-3.5 py-1.5 rounded-lg font-medium text-xs yille-btn-primary disabled:opacity-50 transition-colors"
                    >
                      {isReclassifying ? 'Converting...' : 'Reclassify as Change Request'}
                    </button>
                  </div>
                </div>
              )}

              {/* CHANGE REQUEST WORKFLOW PANELS */}
              {isSelectedChangeRequest && selectedProject && (
                <div className="space-y-5">
                  {/* 1. Scope & Schedule Assessment */}
                  <div className="p-4 rounded-xl yille-solid-card border border-[var(--border-subtle)] space-y-4">
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
                        1. Scope, Schedule &amp; Commercial Assessment
                      </h4>
                      <span className="text-[11px] text-zinc-500">
                        Summary fields below are shared when you publish a proposal
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div>
                        <label className="block font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                          Scope Classification
                        </label>
                        <select
                          value={crScopeAssessment}
                          onChange={(e) =>
                            setCrScopeAssessment(e.target.value as ChangeRequestScopeAssessment)
                          }
                          className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] focus:outline-none focus:ring-1 focus:ring-[#0066CC]"
                        >
                          <option value="not_assessed">Not assessed</option>
                          <option value="included_in_agreement">
                            Included in existing agreement (No additional fee)
                          </option>
                          <option value="additional_billable_work">
                            Additional billable work (Requires linked quote)
                          </option>
                        </select>
                      </div>

                      <div>
                        <label className="block font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                          Proposed Delivery Schedule Impact
                        </label>
                        <select
                          value={crScheduleImpactType}
                          onChange={(e) =>
                            setCrScheduleImpactType(
                              e.target.value as ChangeRequestScheduleImpactType
                            )
                          }
                          className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] focus:outline-none focus:ring-1 focus:ring-[#0066CC]"
                        >
                          <option value="no_change">
                            No schedule change (Current target: {selectedProject.targetDate || 'unscheduled'})
                          </option>
                          <option value="revised_target_date">Revised project target date</option>
                          <option value="to_be_confirmed">Delivery date impact to be confirmed</option>
                        </select>
                      </div>
                    </div>

                    {crScheduleImpactType === 'revised_target_date' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs p-3 rounded-lg bg-[var(--surface-elevated)] border border-[var(--border-subtle)]">
                        <div>
                          <span className="block text-zinc-500 mb-1">
                            Baseline Project Target Date
                          </span>
                          <span className="font-mono font-medium text-[#111114] dark:text-[#F5F5F7]">
                            {selectedRequest.baselineProjectTargetDate ||
                              selectedProject.targetDate ||
                              'Not set'}
                          </span>
                        </div>
                        <div>
                          <label className="block font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                            Proposed Revised Target Date <span className="text-red-500">*</span>
                          </label>
                          <input
                            type="date"
                            value={crProposedTargetDate}
                            onChange={(e) => setCrProposedTargetDate(e.target.value)}
                            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] font-mono focus:outline-none focus:ring-1 focus:ring-[#0066CC]"
                          />
                        </div>
                      </div>
                    )}

                    <div className="space-y-3 text-xs">
                      <div>
                        <label className="block font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                          Client-Visible Proposed Scope &amp; Deliverables <span className="text-red-500">*</span>
                        </label>
                        <textarea
                          rows={3}
                          value={crProposedScope}
                          onChange={(e) => {
                            setCrProposedScope(e.target.value);
                            if (!crAssessmentSummary) {
                              setCrAssessmentSummary(e.target.value);
                            }
                          }}
                          placeholder="Describe the additional deliverables, scope changes, and acceptance criteria..."
                          className="w-full p-2.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] focus:outline-none focus:ring-1 focus:ring-[#0066CC]"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                            Proposed Exclusions / Assumptions (Optional)
                          </label>
                          <input
                            type="text"
                            value={crProposedExclusions}
                            onChange={(e) => setCrProposedExclusions(e.target.value)}
                            placeholder="e.g. Excludes third-party payment gateway fees"
                            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] focus:outline-none focus:ring-1 focus:ring-[#0066CC]"
                          />
                        </div>
                        <div>
                          <label className="block font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                            Schedule Impact Notes (Optional)
                          </label>
                          <input
                            type="text"
                            value={crScheduleImpactNotes}
                            onChange={(e) => setCrScheduleImpactNotes(e.target.value)}
                            placeholder="e.g. Adds 5 business days after approval"
                            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] focus:outline-none focus:ring-1 focus:ring-[#0066CC]"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Studio-Only Internal Effort & Cost Estimate inside Assessment */}
                    <div className="p-3.5 rounded-xl bg-amber-500/5 dark:bg-amber-500/10 border border-amber-500/20 space-y-2.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-amber-900 dark:text-amber-200">
                          Studio-Only Internal Effort &amp; Cost Estimate
                        </span>
                        <span className="text-[11px] font-mono text-amber-700/80 dark:text-amber-400/80">
                          Strictly private — never exposed to client
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                        <div>
                          <label className="block text-zinc-600 dark:text-zinc-400 mb-1">
                            Estimated Hours (Internal)
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="0.5"
                            value={crEstimatedHours}
                            onChange={(e) => setCrEstimatedHours(e.target.value)}
                            placeholder="e.g. 12"
                            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] font-mono focus:outline-none focus:ring-1 focus:ring-[#0066CC]"
                          />
                        </div>
                        <div>
                          <label className="block text-zinc-600 dark:text-zinc-400 mb-1">
                            Budget Hours Delta (For Project Budget)
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="0.5"
                            value={crProposedAdditionalHours}
                            onChange={(e) => setCrProposedAdditionalHours(e.target.value)}
                            placeholder="e.g. 12"
                            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] font-mono focus:outline-none focus:ring-1 focus:ring-[#0066CC]"
                          />
                        </div>
                        <div>
                          <label className="block text-zinc-600 dark:text-zinc-400 mb-1">
                            Estimated Direct Cost ({selectedProject.currency})
                          </label>
                          <input
                            type="text"
                            value={crEstimatedDirectCost}
                            onChange={(e) => setCrEstimatedDirectCost(e.target.value)}
                            placeholder="e.g. 150.00"
                            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] font-mono focus:outline-none focus:ring-1 focus:ring-[#0066CC]"
                          />
                        </div>
                        <div>
                          <label className="block text-zinc-600 dark:text-zinc-400 mb-1">
                            Private Assessment Notes
                          </label>
                          <input
                            type="text"
                            value={crInternalAssessmentNotes}
                            onChange={(e) => setCrInternalAssessmentNotes(e.target.value)}
                            placeholder="Internal margin or technical notes..."
                            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] focus:outline-none focus:ring-1 focus:ring-[#0066CC]"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        disabled={isSavingCrAssessment}
                        onClick={handleSaveCrAssessment}
                        className="px-3.5 py-1.5 text-xs font-medium rounded-lg yille-btn-primary transition-colors"
                      >
                        {isSavingCrAssessment ? 'Saving...' : 'Save Assessment'}
                      </button>
                    </div>
                  </div>

                  {/* 2. Linked Commercial Quote (when additional_billable_work) */}
                  {crScopeAssessment === 'additional_billable_work' && (
                    <div className="p-4 rounded-xl yille-solid-card border border-[var(--border-subtle)] space-y-3 text-xs">
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <div>
                          <h4 className="text-sm font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
                            2. Linked Commercial Quote (Source of Truth)
                          </h4>
                          <p className="text-zinc-500 mt-0.5">
                            Commercial amounts and payment terms are derived from the linked Quote.
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setIsCreatingDraftQuote((v) => !v)}
                            className="px-3 py-1.5 rounded-lg text-xs font-medium yille-btn-secondary transition-colors"
                          >
                            + Create Linked Draft Quote
                          </button>
                          {onNavigateToQuotes && (
                            <button
                              type="button"
                              onClick={onNavigateToQuotes}
                              className="px-3 py-1.5 rounded-lg text-xs font-medium border border-[var(--border-subtle)] text-zinc-700 dark:text-zinc-300 hover:bg-[var(--surface-elevated)] transition-colors"
                            >
                              Open Quotes
                            </button>
                          )}
                        </div>
                      </div>

                      {linkedQuote ? (
                        <div className="p-3.5 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-bold text-[#111114] dark:text-[#F5F5F7]">
                                {linkedQuote.quoteNumber}
                                {linkedQuote.revisionNumber > 1
                                  ? ` · Rev ${linkedQuote.revisionNumber}`
                                  : ''}
                              </span>
                              <span className="px-2 py-0.5 rounded text-[11px] font-medium uppercase border border-blue-500/20 bg-blue-500/10 text-[#0066CC] dark:text-[#409CFF]">
                                {linkedQuote.status}
                              </span>
                              {!linkedQuote.isCurrentRevision && (
                                <span className="px-2 py-0.5 rounded text-[11px] font-medium border border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-400">
                                  Superseded
                                </span>
                              )}
                            </div>
                            <div className="text-zinc-700 dark:text-zinc-300 font-medium mt-1">
                              {linkedQuote.title}
                            </div>
                            <div className="text-zinc-500 mt-0.5">
                              Valid until {linkedQuote.validUntilDate || '—'} • Payment terms:{' '}
                              {linkedQuote.paymentTerms || 'Standard'}
                            </div>
                          </div>
                          <div className="text-right font-mono">
                            <div className="text-sm font-bold text-[#111114] dark:text-[#F5F5F7]">
                              One-time:{' '}
                              {formatMoneyMinor(linkedQuote.oneTimeTotalMinor, linkedQuote.currency)}
                            </div>
                            {linkedQuote.annualizedRecurringEstimateMinor > 0 && (
                              <div className="text-xs text-zinc-500">
                                +{' '}
                                {formatMoneyMinor(
                                  linkedQuote.annualizedRecurringEstimateMinor,
                                  linkedQuote.currency
                                )}
                                /yr recurring
                              </div>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-800 dark:text-amber-200">
                          No quote linked yet. Create a linked draft quote or select an existing client quote below before requesting client approval.
                        </div>
                      )}

                      {eligibleClientQuotes.length > 0 && (
                        <div className="flex items-center gap-2 pt-1">
                          <label className="text-zinc-600 dark:text-zinc-400">
                            Link existing client quote:
                          </label>
                          <select
                            value={linkedQuote?.id || ''}
                            onChange={(e) => handleLinkExistingQuote(e.target.value)}
                            className="px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] text-xs"
                          >
                            <option value="">Select quote...</option>
                            {eligibleClientQuotes.map((q) => (
                              <option key={q.id} value={q.id}>
                                {q.quoteNumber}
                                {q.revisionNumber > 1 ? ` (Rev ${q.revisionNumber})` : ''} —{' '}
                                {q.title} ({formatMoneyMinor(q.oneTimeTotalMinor, q.currency)})
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      {isCreatingDraftQuote && (
                        <form
                          onSubmit={handleCreateLinkedDraftQuote}
                          className="p-3.5 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] space-y-3"
                        >
                          <div className="font-semibold text-[#111114] dark:text-[#F5F5F7]">
                            Quick Create Linked Draft Quote
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-zinc-600 dark:text-zinc-400 mb-1">
                                Quote Title
                              </label>
                              <input
                                type="text"
                                value={draftQuoteTitle}
                                onChange={(e) => setDraftQuoteTitle(e.target.value)}
                                placeholder={`${selectedProject.name} — ${selectedRequest.subject}`}
                                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
                              />
                            </div>
                            <div>
                              <label className="block text-zinc-600 dark:text-zinc-400 mb-1">
                                One-Time Fee ({selectedProject.currency}){' '}
                                <span className="text-red-500">*</span>
                              </label>
                              <input
                                type="text"
                                required
                                value={draftQuoteAmount}
                                onChange={(e) => setDraftQuoteAmount(e.target.value)}
                                placeholder="e.g. 650.00"
                                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] font-mono"
                              />
                            </div>
                          </div>
                          <div>
                            <label className="block text-zinc-600 dark:text-zinc-400 mb-1">
                              Payment Terms
                            </label>
                            <input
                              type="text"
                              value={draftQuotePaymentTerms}
                              onChange={(e) => setDraftQuotePaymentTerms(e.target.value)}
                              placeholder="100% upon approval of additional project scope."
                              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
                            />
                          </div>
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setIsCreatingDraftQuote(false)}
                              className="px-3 py-1.5 rounded-lg text-xs text-zinc-500 hover:bg-[var(--surface-elevated)]"
                            >
                              Cancel
                            </button>
                            <button
                              type="submit"
                              disabled={isSavingDraftQuote}
                              className="px-3.5 py-1.5 rounded-lg font-medium text-xs yille-btn-primary"
                            >
                              {isSavingDraftQuote ? 'Creating...' : 'Create & Link Quote'}
                            </button>
                          </div>
                        </form>
                      )}
                    </div>
                  )}

                  {/* 3. Publish Change Proposal & Client Approval */}
                  <div className="p-4 rounded-xl yille-solid-card border border-[var(--border-subtle)] space-y-3 text-xs">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div>
                        <h4 className="text-sm font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
                          3. Client Proposal &amp; Approval Decision
                        </h4>
                        <p className="text-zinc-500 mt-0.5">
                          Publish an immutable proposal snapshot for Client Admin approval, or record an external client confirmation.
                        </p>
                      </div>
                      <div className="flex items-center gap-2 flex-wrap">
                        {selectedChangeWorkflow !== 'approved' &&
                          selectedChangeWorkflow !== 'in_progress' &&
                          selectedChangeWorkflow !== 'completed' &&
                          selectedChangeWorkflow !== 'cancelled' && (
                            <button
                              type="button"
                              disabled={!assessmentValidationPreview?.valid}
                              onClick={handlePublishProposal}
                              className="px-3.5 py-1.5 rounded-lg font-medium text-xs yille-btn-primary disabled:opacity-50 transition-colors"
                            >
                              {selectedRequest.currentProposal
                                ? `Publish Updated Proposal (Rev ${
                                    (selectedRequest.currentProposal.revisionNumber || 1) + 1
                                  })`
                                : 'Request Client Approval (Publish Proposal)'}
                            </button>
                          )}

                        {selectedChangeWorkflow === 'awaiting_client_decision' &&
                          selectedRequest.currentProposal && (
                            <button
                              type="button"
                              onClick={() => {
                                setManualDecisionValue('approved');
                                setManualDecisionSource('manual_email');
                                setManualDecisionRef('');
                                setIsManualDecisionModalOpen(true);
                              }}
                              className="px-3.5 py-1.5 rounded-lg font-medium text-xs yille-btn-secondary transition-colors"
                            >
                              Record Manual Client Decision
                            </button>
                          )}
                      </div>
                    </div>

                    {assessmentValidationPreview &&
                      !assessmentValidationPreview.valid &&
                      selectedChangeWorkflow !== 'approved' &&
                      selectedChangeWorkflow !== 'in_progress' &&
                      selectedChangeWorkflow !== 'completed' && (
                        <div className="p-2.5 rounded-lg bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-zinc-600 dark:text-zinc-400">
                          To request client approval: {assessmentValidationPreview.errors[0]}
                        </div>
                      )}

                    {proposalEligibility &&
                      !proposalEligibility.eligible &&
                      proposalEligibility.quoteInvalidated && (
                        <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-800 dark:text-amber-200">
                          <strong>Proposal revision out of sync with linked quote:</strong>{' '}
                          {proposalEligibility.reason} Click "Publish Updated Proposal" above to issue a synchronized revision.
                        </div>
                      )}

                    {selectedRequest.currentProposal && (
                      <div className="p-3.5 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] space-y-2">
                        <div className="flex items-center justify-between flex-wrap gap-2">
                          <span className="font-semibold text-[#111114] dark:text-[#F5F5F7]">
                            Published Proposal Rev {selectedRequest.currentProposal.revisionNumber} (
                            {selectedRequest.currentProposal.status.toUpperCase()})
                          </span>
                          <span className="text-zinc-500 font-mono">
                            Published{' '}
                            {new Date(
                              selectedRequest.currentProposal.publishedAt
                            ).toLocaleDateString()}{' '}
                            by {selectedRequest.currentProposal.publishedByName}
                          </span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                          <div>
                            <span className="text-zinc-500 block">Classification:</span>
                            <strong className="text-zinc-800 dark:text-zinc-200">
                              {formatScopeAssessmentLabel(
                                selectedRequest.currentProposal.scopeAssessment
                              )}
                            </strong>
                          </div>
                          <div>
                            <span className="text-zinc-500 block">Schedule Impact:</span>
                            <strong className="text-zinc-800 dark:text-zinc-200">
                              {formatScheduleImpactLabel(
                                selectedRequest.currentProposal.scheduleImpactType,
                                selectedRequest.currentProposal.proposedProjectTargetDate,
                                selectedRequest.currentProposal.baselineProjectTargetDate
                              )}
                            </strong>
                          </div>
                          <div>
                            <span className="text-zinc-500 block">Commercial Summary:</span>
                            <strong className="text-zinc-800 dark:text-zinc-200 font-mono">
                              {selectedRequest.currentProposal.scopeAssessment ===
                              'included_in_agreement'
                                ? 'Included (€0.00 extra)'
                                : `${formatMoneyMinor(
                                    selectedRequest.currentProposal.oneTimeTotalMinor,
                                    selectedRequest.currentProposal.currency
                                  )} (${selectedRequest.currentProposal.linkedQuoteNumber} · Rev ${
                                    selectedRequest.currentProposal.linkedQuoteRevisionNumber
                                  })`}
                            </strong>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Decision History */}
                    {selectedRequest.decisionHistory &&
                      selectedRequest.decisionHistory.length > 0 && (
                        <div className="space-y-2 pt-2">
                          <div className="font-semibold text-zinc-700 dark:text-zinc-300">
                            Approval &amp; Decision Audit Trail
                          </div>
                          {selectedRequest.decisionHistory.map((d) => (
                            <div
                              key={d.id}
                              className="p-2.5 rounded-lg bg-[var(--surface-elevated)] border border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                            >
                              <div>
                                <span
                                  className={`inline-block px-2 py-0.5 rounded font-semibold uppercase text-[10px] mr-2 border ${
                                    d.decision === 'approved'
                                      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
                                      : 'border-red-500/30 bg-red-500/10 text-red-800 dark:text-red-300'
                                  }`}
                                >
                                  {d.decision} (Rev {d.proposalRevisionNumber})
                                </span>
                                <span className="font-medium text-[#111114] dark:text-[#F5F5F7]">
                                  {d.actorName}
                                </span>{' '}
                                <span className="text-zinc-500">
                                  (
                                  {d.actorRole === 'client_admin'
                                    ? 'Client Admin in Portal'
                                    : `Studio Manual Record — ${d.source.replace('manual_', '')}`}
                                  )
                                </span>
                                <div className="text-zinc-600 dark:text-zinc-400 mt-0.5">
                                  {d.reasonOrReference}
                                </div>
                              </div>
                              <div className="text-zinc-400 font-mono text-[11px] shrink-0">
                                {d.decidedDate}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                  </div>

                  {/* 4. Explicit Execution ("Apply approved change") & Billing ("Create or link charge") */}
                  {(selectedChangeWorkflow === 'approved' ||
                    selectedChangeWorkflow === 'in_progress' ||
                    selectedChangeWorkflow === 'completed') && (
                    <div className="p-4 rounded-xl yille-solid-card border border-emerald-500/30 bg-emerald-500/5 dark:bg-emerald-500/10 space-y-4 text-xs">
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                        <div>
                          <h4 className="text-sm font-semibold text-emerald-950 dark:text-emerald-200 font-display">
                            4. Approved Change Execution &amp; Billing
                          </h4>
                          <p className="text-emerald-800/80 dark:text-emerald-300/80 mt-0.5">
                            Explicitly schedule tasks, create proposed services, update the project target date, and bill additional work.
                          </p>
                        </div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <button
                            type="button"
                            onClick={openApplyApprovedChangeModal}
                            className="px-3.5 py-1.5 rounded-lg font-medium text-xs yille-btn-primary transition-colors"
                          >
                            {selectedRequest.execution?.appliedAt
                              ? 'Review / Update Applied Change'
                              : 'Apply Approved Change'}
                          </button>
                          {billingSummary && billingSummary.canCreateOrLinkCharge && (
                            <button
                              type="button"
                              onClick={openCreateChargeModal}
                              className="px-3.5 py-1.5 rounded-lg font-medium text-xs yille-btn-secondary transition-colors"
                            >
                              Create or Link Charge
                            </button>
                          )}
                          {!selectedRequest.execution?.budgetMinutesApplied &&
                            ((selectedRequest.proposedAdditionalMinutes ?? 0) > 0 ||
                              (selectedInternal?.estimatedHours ?? 0) > 0) && (
                              <button
                                type="button"
                                disabled={isApplyingBudgetHours}
                                onClick={handleApplyApprovedHoursToProjectBudget}
                                className="px-3.5 py-1.5 rounded-lg font-medium text-xs yille-btn-secondary transition-colors"
                              >
                                {isApplyingBudgetHours
                                  ? 'Applying to Budget...'
                                  : 'Apply Approved Hours to Project Budget'}
                              </button>
                            )}
                          {selectedRequest.execution?.budgetMinutesApplied && (
                            <span className="px-2.5 py-1 rounded text-[11px] font-mono font-medium border border-blue-500/20 bg-blue-500/10 text-[#0066CC] dark:text-[#409CFF]">
                              +{formatDurationMinutes(selectedRequest.execution.appliedAdditionalMinutes || 0)} added to Project Budget
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {/* Execution Summary Box */}
                        <div className="p-3 rounded-lg bg-[var(--surface-solid)] border border-[var(--border-subtle)] space-y-1">
                          <div className="text-zinc-500 font-medium">Execution Status</div>
                          {selectedRequest.execution?.appliedAt ? (
                            <>
                              <div className="font-semibold text-[#111114] dark:text-[#F5F5F7]">
                                Applied on{' '}
                                {new Date(
                                  selectedRequest.execution.appliedAt
                                ).toLocaleDateString()}{' '}
                                by {selectedRequest.execution.appliedByName}
                              </div>
                              <div className="text-zinc-600 dark:text-zinc-400">
                                Linked Tasks: {selectedRequest.execution.linkedTaskIds.length} •
                                Linked Services: {selectedRequest.execution.linkedServiceIds.length}
                              </div>
                              {selectedRequest.execution.targetDateApplied && (
                                <div className="text-emerald-700 dark:text-emerald-400 font-mono">
                                  Project target date updated to{' '}
                                  {selectedRequest.execution.appliedProjectTargetDate}
                                </div>
                              )}
                            </>
                          ) : (
                            <div className="text-amber-700 dark:text-amber-400 font-medium">
                              Not applied yet — click "Apply Approved Change" to create tasks and update project schedule.
                            </div>
                          )}
                        </div>

                        {/* Billing Summary Box */}
                        {billingSummary && (
                          <div className="p-3 rounded-lg bg-[var(--surface-solid)] border border-[var(--border-subtle)] space-y-1">
                            <div className="text-zinc-500 font-medium">Billing Status</div>
                            <div className="font-semibold text-[#111114] dark:text-[#F5F5F7]">
                              {billingSummary.statusLabel}
                            </div>
                            {billingSummary.isIncludedInAgreement ? (
                              <div className="text-zinc-500">
                                Included in existing agreement — no extra charge created.
                              </div>
                            ) : billingSummary.linkedCharge ? (
                              <div className="text-zinc-600 dark:text-zinc-400 font-mono">
                                {billingSummary.linkedCharge.description} •{' '}
                                {formatMoneyMinor(
                                  billingSummary.linkedCharge.amountMinor,
                                  billingSummary.linkedCharge.currency
                                )}{' '}
                                (Paid:{' '}
                                {formatMoneyMinor(
                                  billingSummary.linkedCharge.paidMinor,
                                  billingSummary.linkedCharge.currency
                                )}
                                )
                                {onNavigateToBilling && (
                                  <button
                                    type="button"
                                    onClick={() => onNavigateToBilling(billingSummary.linkedCharge?.id)}
                                    className="ml-2 text-[#0066CC] dark:text-[#409CFF] hover:underline font-sans"
                                  >
                                    View in Billing
                                  </button>
                                )}
                              </div>
                            ) : (
                              <div className="text-zinc-500 font-mono">
                                Expected one-time fee:{' '}
                                {formatMoneyMinor(
                                  billingSummary.expectedAmountMinor,
                                  billingSummary.currency
                                )}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Public Conversation Replies */}
              <div className="space-y-4 pt-2">
                <h4 className="text-sm font-semibold text-[#111114] dark:text-[#F5F5F7] font-display flex items-center justify-between">
                  <span>Public Conversation ({replies.length})</span>
                  <span className="text-xs font-normal text-zinc-500">Visible to client</span>
                </h4>

                <div className="space-y-3">
                  {replies.map((reply) => {
                    const isStudio = reply.authorType === 'studio';
                    return (
                      <div
                        key={reply.id}
                        className={`p-3.5 rounded-xl border text-xs leading-relaxed ${
                          isStudio
                            ? 'bg-[#0066CC]/5 dark:bg-[#0066CC]/10 border-blue-500/20 text-[#111114] dark:text-[#F5F5F7] ml-4'
                            : 'bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-[#111114] dark:text-[#F5F5F7] mr-4'
                        }`}
                      >
                        <div className="flex items-center justify-between text-[11px] mb-1">
                          <span className="font-semibold text-[#111114] dark:text-[#F5F5F7]">
                            {reply.authorName}{' '}
                            <span className="font-normal text-zinc-500">
                              ({isStudio ? 'Studio Team' : 'Client'})
                            </span>
                          </span>
                          <span className="text-zinc-400 font-mono">
                            {new Date(reply.createdAt).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                        <p className="whitespace-pre-wrap">{reply.message}</p>
                      </div>
                    );
                  })}
                </div>

                {/* Reply composer */}
                <div className="space-y-2 pt-1">
                  <textarea
                    rows={3}
                    value={newReplyMessage}
                    onChange={(e) => setNewReplyMessage(e.target.value)}
                    placeholder="Write a public response to the client..."
                    className="w-full p-3 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] placeholder-zinc-400 focus:outline-none focus:ring-1 focus:ring-[#0066CC]"
                  />
                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={isSendingReply || !newReplyMessage.trim()}
                      onClick={handleSendReply}
                      className="px-4 py-2 text-xs font-medium rounded-lg yille-btn-primary disabled:opacity-50 transition-colors"
                    >
                      {isSendingReply ? 'Sending...' : 'Send Public Reply'}
                    </button>
                  </div>
                </div>
              </div>

              {/* STUDIO-ONLY INTERNAL TRIAGE & PRIVATE NOTES */}
              <div className="mt-8 pt-6 border-t border-[var(--border-subtle)] space-y-4">
                <div className="p-4 rounded-xl bg-amber-500/5 dark:bg-amber-500/10 border border-amber-500/20 space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <svg
                        className="w-4 h-4 text-amber-600 dark:text-amber-400"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
                        />
                      </svg>
                      <h4 className="text-sm font-semibold text-amber-900 dark:text-amber-200 font-display">
                        Studio-Only Triage &amp; Private Notes
                      </h4>
                    </div>
                    <span className="text-[11px] font-mono text-amber-700/80 dark:text-amber-400/80">
                      Never visible to clients
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <label className="block text-zinc-600 dark:text-zinc-400 mb-1">
                        Priority
                      </label>
                      <select
                        value={triagePriority}
                        onChange={(e) => setTriagePriority(e.target.value as any)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] text-xs focus:outline-none focus:ring-1 focus:ring-[#0066CC]"
                      >
                        <option value="low">Low</option>
                        <option value="medium">Medium</option>
                        <option value="high">High</option>
                        <option value="urgent">Urgent</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-zinc-600 dark:text-zinc-400 mb-1">
                        Assignee
                      </label>
                      <input
                        type="text"
                        value={triageAssigneeName}
                        onChange={(e) => setTriageAssigneeName(e.target.value)}
                        placeholder="e.g. Lead Developer"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] text-xs focus:outline-none focus:ring-1 focus:ring-[#0066CC]"
                      />
                    </div>

                    <div>
                      <label className="block text-zinc-600 dark:text-zinc-400 mb-1">
                        Legacy Triage Time (Minutes)
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="15"
                        value={triageTimeSpent}
                        onChange={(e) => setTriageTimeSpent(Number(e.target.value))}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] text-xs font-mono focus:outline-none focus:ring-1 focus:ring-[#0066CC]"
                      />
                    </div>

                    <div>
                      <label className="block text-zinc-600 dark:text-zinc-400 mb-1">
                        Billing Assessment
                      </label>
                      <select
                        value={triageBilling}
                        onChange={(e) =>
                          setTriageBilling(e.target.value as SupportRequestBillingAssessment)
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] text-xs focus:outline-none focus:ring-1 focus:ring-[#0066CC]"
                      >
                        <option value="awaiting_assessment">Awaiting Assessment</option>
                        <option value="included">Included in Package</option>
                        <option value="additional_billable">Additional Billable Work</option>
                      </select>
                    </div>
                  </div>

                  {/* Structured Time Entries & Timer Panel */}
                  {requestTimeBreakdown && (
                    <div className="p-3.5 rounded-xl bg-[var(--surface-solid)] border border-amber-500/20 space-y-2.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-semibold text-[#111114] dark:text-[#F5F5F7]">
                            Logged Time on Request:{' '}
                            <span className="font-mono">
                              {formatDurationMinutes(requestTimeBreakdown.totalMinutes)}
                            </span>
                          </span>
                          <span className="text-[11px] text-zinc-500 ml-2">
                            ({formatDurationMinutes(requestTimeBreakdown.entryMinutes)} in{' '}
                            {requestTimeBreakdown.entries.length} structured entry(s)
                            {requestTimeBreakdown.legacyUnattributedMinutes > 0
                              ? ` + ${formatDurationMinutes(
                                  requestTimeBreakdown.legacyUnattributedMinutes
                                )} legacy unattributed`
                              : ''}
                            )
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          {onOpenLogTime && (
                            <button
                              type="button"
                              onClick={() =>
                                onOpenLogTime({
                                  clientId: selectedRequest.clientId,
                                  projectId: selectedRequest.projectId || undefined,
                                  requestId: isSelectedChangeRequest
                                    ? undefined
                                    : selectedRequest.id,
                                  changeRequestId: isSelectedChangeRequest
                                    ? selectedRequest.id
                                    : undefined,
                                  serviceId: selectedRequest.serviceId || undefined,
                                })
                              }
                              className="px-2.5 py-1 rounded text-xs font-medium yille-btn-primary transition-colors"
                            >
                              + Log Time Entry
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={
                              Boolean(currentUserActiveTimer) || isStartingRequestTimer
                            }
                            onClick={handleStartRequestTimer}
                            className="px-2.5 py-1 rounded text-xs border border-[var(--border-subtle)] text-zinc-700 dark:text-zinc-200 hover:bg-[var(--surface-elevated)] disabled:opacity-50 transition-colors"
                          >
                            {currentUserActiveTimer &&
                            (currentUserActiveTimer.requestId === selectedRequest.id ||
                              currentUserActiveTimer.changeRequestId === selectedRequest.id)
                              ? 'Timer Running'
                              : 'Start Timer'}
                          </button>
                        </div>
                      </div>

                      {requestTimeBreakdown.entries.length > 0 && (
                        <div className="divide-y divide-[var(--border-subtle)] pt-1">
                          {requestTimeBreakdown.entries.map((entry) => (
                            <div
                              key={entry.id}
                              className="py-1.5 flex items-center justify-between gap-2 text-[11px]"
                            >
                              <div className="min-w-0">
                                <span className="font-mono text-zinc-500">
                                  {entry.workDate}
                                </span>{' '}
                                •{' '}
                                <span className="font-medium text-zinc-800 dark:text-zinc-200">
                                  {entry.userDisplayName}
                                </span>{' '}
                                •{' '}
                                <span className="text-zinc-600 dark:text-zinc-400">
                                  {entry.description}
                                </span>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <span className="px-1.5 py-0.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-zinc-600 dark:text-zinc-300">
                                  {formatTimeEntryClassificationLabel(entry.classification)}
                                </span>
                                <span className="font-mono font-semibold text-[#111114] dark:text-[#F5F5F7]">
                                  {formatDurationMinutes(entry.durationMinutes)}
                                </span>
                                {onEditTimeEntry && (
                                  <button
                                    type="button"
                                    onClick={() => onEditTimeEntry(entry)}
                                    className="text-[#0066CC] dark:text-[#409CFF] hover:underline"
                                  >
                                    Edit
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-1">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleCreateLinkedTask}
                        className="px-2.5 py-1 text-xs font-medium rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--surface-elevated)] text-zinc-700 dark:text-zinc-300 transition-colors"
                      >
                        {selectedInternal?.linkedTaskId ? 'View Linked Task' : '+ Convert to Task'}
                      </button>
                      {triageBilling === 'additional_billable' && onNavigateToQuotes && (
                        <button
                          type="button"
                          onClick={onNavigateToQuotes}
                          className="px-2.5 py-1 text-xs font-medium rounded-lg yille-btn-secondary transition-colors"
                        >
                          Draft Quote
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      {triageSavedMessage && (
                        <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                          Saved
                        </span>
                      )}
                      <button
                        type="button"
                        disabled={isSavingTriage}
                        onClick={handleSaveTriage}
                        className="px-3.5 py-1.5 text-xs font-medium rounded-lg yille-btn-primary transition-colors"
                      >
                        {isSavingTriage ? 'Saving...' : 'Save Triage'}
                      </button>
                    </div>
                  </div>

                  {/* Private Internal Notes */}
                  <div className="pt-3 border-t border-amber-500/20 space-y-2">
                    <h5 className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                      Private Internal Notes ({internalNotes.length})
                    </h5>
                    {internalNotes.map((note) => (
                      <div
                        key={note.id}
                        className="p-2.5 rounded-lg bg-[var(--surface-solid)] border border-[var(--border-subtle)] text-xs"
                      >
                        <div className="flex justify-between text-zinc-400 mb-1">
                          <span className="font-medium text-zinc-700 dark:text-zinc-300">
                            {note.authorName}
                          </span>
                          <span className="font-mono text-[11px]">{new Date(note.createdAt).toLocaleDateString()}</span>
                        </div>
                        <p className="text-zinc-800 dark:text-zinc-200">{note.note}</p>
                      </div>
                    ))}

                    <div className="flex gap-2 pt-1">
                      <input
                        type="text"
                        value={newInternalNote}
                        onChange={(e) => setNewInternalNote(e.target.value)}
                        placeholder="Add a private studio note..."
                        className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] focus:outline-none focus:ring-1 focus:ring-[#0066CC]"
                      />
                      <button
                        type="button"
                        disabled={isAddingInternalNote || !newInternalNote.trim()}
                        onClick={handleAddInternalNote}
                        className="px-3.5 py-1.5 text-xs font-medium rounded-lg yille-btn-primary disabled:opacity-50 transition-colors"
                      >
                        Add Note
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Manual Studio Decision Modal */}
      {isManualDecisionModalOpen && selectedRequest?.currentProposal && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[var(--surface-solid)] rounded-2xl max-w-md w-full my-auto p-6 shadow-2xl border border-[var(--border-subtle)] space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <h4 className="text-base font-bold text-[#111114] dark:text-[#F5F5F7] font-display">
                Record Manual Client Decision (Rev {selectedRequest.currentProposal.revisionNumber})
              </h4>
              <button
                type="button"
                onClick={() => setIsManualDecisionModalOpen(false)}
                className="p-1 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
              >
                ✕
              </button>
            </div>
            <p className="text-zinc-500">
              Use this when the client confirmed approval or decline outside the portal (e.g. via email or signed document). This is recorded with studio manual attribution.
            </p>
            <form onSubmit={handleRecordManualDecision} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                    Decision
                  </label>
                  <select
                    value={manualDecisionValue}
                    onChange={(e) =>
                      setManualDecisionValue(e.target.value as 'approved' | 'declined')
                    }
                    className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] focus:outline-none focus:ring-1 focus:ring-[#0066CC]"
                  >
                    <option value="approved">Approved</option>
                    <option value="declined">Declined</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                    Confirmation Channel
                  </label>
                  <select
                    value={manualDecisionSource}
                    onChange={(e) =>
                      setManualDecisionSource(e.target.value as ChangeRequestDecisionSource)
                    }
                    className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] focus:outline-none focus:ring-1 focus:ring-[#0066CC]"
                  >
                    <option value="manual_email">Email confirmation</option>
                    <option value="manual_signed_doc">Signed PDF / document</option>
                    <option value="manual_meeting">Recorded meeting sign-off</option>
                    <option value="manual_other">Other written reference</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                  Reference / Confirmation Note <span className="text-red-500">*</span>
                </label>
                <textarea
                  rows={3}
                  required
                  value={manualDecisionRef}
                  onChange={(e) => setManualDecisionRef(e.target.value)}
                  placeholder="e.g. Approved via email from Eleni Papadopoulou on 2026-04-19"
                  className="w-full p-2.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] focus:outline-none focus:ring-1 focus:ring-[#0066CC]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsManualDecisionModalOpen(false)}
                  className="px-3 py-1.5 rounded-lg text-xs text-zinc-500 hover:bg-[var(--surface-elevated)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingManualDecision || !manualDecisionRef.trim()}
                  className="px-4 py-2 rounded-lg text-xs font-medium yille-btn-primary disabled:opacity-50"
                >
                  {isSubmittingManualDecision ? 'Recording...' : 'Record Decision'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Apply Approved Change Modal */}
      {isApplyModalOpen && selectedRequest && selectedProject && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[var(--surface-solid)] rounded-2xl max-w-xl w-full my-auto p-6 shadow-2xl border border-[var(--border-subtle)] space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <div>
                <h4 className="text-base font-bold text-[#111114] dark:text-[#F5F5F7] font-display">
                  Apply Approved Change ({selectedRequest.requestNumber})
                </h4>
                <p className="text-zinc-500 mt-0.5">
                  Project: <strong className="text-[#111114] dark:text-[#F5F5F7]">{selectedProject.name}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsApplyModalOpen(false)}
                className="p-1 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleApplyApprovedChange} className="space-y-4">
              {/* Tasks to create / link */}
              <div className="space-y-2">
                <div className="font-semibold text-zinc-800 dark:text-zinc-200">
                  1. Project Tasks to Create or Link
                </div>
                {applyTaskInputs.map((tItem, idx) => (
                  <div
                    key={tItem.key}
                    className="p-2.5 rounded-lg bg-[var(--surface-elevated)] border border-[var(--border-subtle)] flex items-start gap-2.5"
                  >
                    <input
                      type="checkbox"
                      checked={tItem.include}
                      onChange={(e) => {
                        const next = [...applyTaskInputs];
                        next[idx] = { ...tItem, include: e.target.checked };
                        setApplyTaskInputs(next);
                      }}
                      className="mt-1"
                    />
                    <div className="flex-1 space-y-1.5">
                      <input
                        type="text"
                        value={tItem.title}
                        onChange={(e) => {
                          const next = [...applyTaskInputs];
                          next[idx] = { ...tItem, title: e.target.value };
                          setApplyTaskInputs(next);
                        }}
                        className="w-full px-2.5 py-1 text-xs rounded border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] font-medium"
                      />
                      <div className="flex items-center gap-2 text-[11px] text-zinc-500">
                        <span>Due:</span>
                        <input
                          type="date"
                          value={tItem.dueDate || ''}
                          onChange={(e) => {
                            const next = [...applyTaskInputs];
                            next[idx] = { ...tItem, dueDate: e.target.value };
                            setApplyTaskInputs(next);
                          }}
                          className="px-2 py-0.5 text-xs rounded border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] font-mono"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Services to create / link */}
              {applyServiceInputs.length > 0 && (
                <div className="space-y-2">
                  <div className="font-semibold text-zinc-800 dark:text-zinc-200">
                    2. Client Services to Create or Link (Proposed Status)
                  </div>
                  {applyServiceInputs.map((sItem, idx) => (
                    <label
                      key={sItem.key}
                      className="p-2.5 rounded-lg bg-[var(--surface-elevated)] border border-[var(--border-subtle)] flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={sItem.include}
                          onChange={(e) => {
                            const next = [...applyServiceInputs];
                            next[idx] = { ...sItem, include: e.target.checked };
                            setApplyServiceInputs(next);
                          }}
                        />
                        <span>
                          <strong className="text-[#111114] dark:text-[#F5F5F7]">
                            {sItem.name}
                          </strong>{' '}
                          <span className="text-zinc-500">
                            ({sItem.billingType === 'recurring' ? 'Recurring' : 'One-time'})
                          </span>
                        </span>
                      </div>
                      <span className="font-mono font-semibold text-zinc-800 dark:text-zinc-200">
                        {formatMoneyMinor(sItem.sellingPriceMinor, selectedProject.currency)}
                      </span>
                    </label>
                  ))}
                </div>
              )}

              {/* Proposed Target Date Update & Conflict Check */}
              {targetDateConflictCheck &&
                targetDateConflictCheck.hasProposedTargetDateChange && (
                  <div className="p-3 rounded-lg bg-[var(--surface-elevated)] border border-[var(--border-subtle)] space-y-2">
                    <label className="flex items-center gap-2 font-semibold text-[#111114] dark:text-[#F5F5F7] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={applyTargetDateChange}
                        onChange={(e) => setApplyTargetDateChange(e.target.checked)}
                      />
                      <span>
                        Update Project Target Date to{' '}
                        <span className="font-mono">
                          {targetDateConflictCheck.proposedTargetDate}
                        </span>{' '}
                        (Proposal baseline:{' '}
                        <span className="font-mono">
                          {targetDateConflictCheck.baselineTargetDate || 'none'}
                        </span>
                        )
                      </span>
                    </label>

                    {targetDateConflictCheck.hasConflict && applyTargetDateChange && (
                      <div className="p-2.5 rounded bg-amber-500/10 border border-amber-500/20 text-amber-900 dark:text-amber-200 space-y-1.5">
                        <div>
                          <strong>Target-date conflict detected:</strong> The project's current target date is{' '}
                          <span className="font-mono">
                            {targetDateConflictCheck.currentProjectTargetDate || 'none'}
                          </span>
                          , which differs from the proposal's baseline snapshot (
                          <span className="font-mono">
                            {targetDateConflictCheck.baselineTargetDate || 'none'}
                          </span>
                          ).
                        </div>
                        <label className="flex items-center gap-2 font-medium cursor-pointer">
                          <input
                            type="checkbox"
                            checked={confirmTargetDateOverwrite}
                            onChange={(e) =>
                              setConfirmTargetDateOverwrite(e.target.checked)
                            }
                          />
                          <span>
                            Confirm overwriting project target date with{' '}
                            {targetDateConflictCheck.proposedTargetDate}
                          </span>
                        </label>
                      </div>
                    )}
                  </div>
                )}

              <div>
                <label className="block font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                  Execution Notes (Optional)
                </label>
                <input
                  type="text"
                  value={applyExecutionNotes}
                  onChange={(e) => setApplyExecutionNotes(e.target.value)}
                  placeholder="Notes on scheduled tasks or sprint..."
                  className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsApplyModalOpen(false)}
                  className="px-3 py-1.5 rounded-lg text-xs text-zinc-500 hover:bg-[var(--surface-elevated)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    isApplyingChange ||
                    Boolean(
                      targetDateConflictCheck?.hasConflict &&
                        applyTargetDateChange &&
                        !confirmTargetDateOverwrite
                    )
                  }
                  className="px-4 py-2 rounded-lg font-medium text-xs yille-btn-primary disabled:opacity-50"
                >
                  {isApplyingChange ? 'Applying...' : 'Confirm & Apply Approved Change'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create or Link Charge Modal */}
      {isChargeModalOpen && selectedRequest && selectedProject && billingSummary && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[var(--surface-solid)] rounded-2xl max-w-md w-full my-auto p-6 shadow-2xl border border-[var(--border-subtle)] space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <h4 className="text-base font-bold text-[#111114] dark:text-[#F5F5F7] font-display">
                Create or Link Charge ({selectedRequest.requestNumber})
              </h4>
              <button
                type="button"
                onClick={() => setIsChargeModalOpen(false)}
                className="p-1 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
              >
                ✕
              </button>
            </div>
            <div className="p-3 rounded-lg bg-[var(--surface-elevated)] border border-[var(--border-subtle)] flex items-center justify-between">
              <span className="text-zinc-600 dark:text-zinc-400">
                Approved Additional Work Amount:
              </span>
              <span className="font-mono text-sm font-bold text-[#111114] dark:text-[#F5F5F7]">
                {formatMoneyMinor(billingSummary.expectedAmountMinor, billingSummary.currency)}
              </span>
            </div>
            <form onSubmit={handleCreateOrLinkCharge} className="space-y-3">
              <div>
                <label className="block font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                  Charge Description <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={chargeDescription}
                  onChange={(e) => setChargeDescription(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                    Issue Date
                  </label>
                  <input
                    type="date"
                    required
                    value={chargeIssueDate}
                    onChange={(e) => setChargeIssueDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                    Due Date
                  </label>
                  <input
                    type="date"
                    required
                    value={chargeDueDate}
                    onChange={(e) => setChargeDueDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                  External Invoice Ref (Optional)
                </label>
                <input
                  type="text"
                  value={chargeInvoiceRef}
                  onChange={(e) => setChargeInvoiceRef(e.target.value)}
                  placeholder="e.g. INV-2026-082"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] font-mono"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsChargeModalOpen(false)}
                  className="px-3 py-1.5 rounded-lg text-xs text-zinc-500 hover:bg-[var(--surface-elevated)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isCreatingCharge || !chargeDescription.trim()}
                  className="px-4 py-2 rounded-lg font-medium text-xs yille-btn-primary disabled:opacity-50"
                >
                  {isCreatingCharge ? 'Creating...' : 'Create Charge in Billing'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New Request / New Change Request Creation Modal */}
      {isCreating && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[var(--surface-solid)] rounded-2xl max-w-lg w-full my-auto p-6 shadow-2xl border border-[var(--border-subtle)] space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <h3 className="text-base font-bold text-[#111114] dark:text-[#F5F5F7] font-display">
                {createRequestType === 'change_request'
                  ? 'New Project Change Request'
                  : 'Create Support Request'}
              </h3>
              <button
                type="button"
                onClick={() => setIsCreating(false)}
                className="p-1 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {createError && (
              <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-700 dark:text-red-300">
                {createError}
              </div>
            )}

            <form onSubmit={handleCreateRequest} className="space-y-4 text-xs">
              <div>
                <label className="block text-zinc-600 dark:text-zinc-400 font-medium mb-1">
                  Request Type
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setCreateRequestType('support');
                      setCreateCategory('support');
                    }}
                    className={`py-2 px-3 rounded-lg border text-xs font-medium transition-colors ${
                      createRequestType === 'support'
                        ? 'border-blue-500/40 bg-blue-500/10 text-[#0066CC] dark:text-[#409CFF]'
                        : 'border-[var(--border-subtle)] text-zinc-600 dark:text-zinc-400 hover:bg-[var(--surface-elevated)]'
                    }`}
                  >
                    Standard Support Request
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCreateRequestType('change_request');
                      setCreateCategory('change_request');
                    }}
                    className={`py-2 px-3 rounded-lg border text-xs font-medium transition-colors ${
                      createRequestType === 'change_request'
                        ? 'border-blue-500/40 bg-blue-500/10 text-[#0066CC] dark:text-[#409CFF]'
                        : 'border-[var(--border-subtle)] text-zinc-600 dark:text-zinc-400 hover:bg-[var(--surface-elevated)]'
                    }`}
                  >
                    Project Change Request
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-zinc-600 dark:text-zinc-400 font-medium mb-1">
                  Client <span className="text-red-500">*</span>
                </label>
                <select
                  required
                  value={createClientId}
                  onChange={(e) => {
                    setCreateClientId(e.target.value);
                    setCreateProjectId('');
                    setCreateAssetId('');
                    setCreateServiceId('');
                  }}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
                >
                  <option value="">Select client...</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              {createRequestType === 'change_request' && (
                <div>
                  <label className="block text-zinc-600 dark:text-zinc-400 font-medium mb-1">
                    Linked Project <span className="text-red-500">*</span>
                  </label>
                  <select
                    required
                    value={createProjectId}
                    onChange={(e) => setCreateProjectId(e.target.value)}
                    disabled={!createClientId}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] disabled:opacity-50"
                  >
                    <option value="">
                      {createClientId ? 'Select client project...' : 'Select a client first...'}
                    </option>
                    {projects
                      .filter((p) => p.clientId === createClientId)
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.status.replace('_', ' ')})
                        </option>
                      ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                {createRequestType === 'support' && (
                  <div>
                    <label className="block text-zinc-600 dark:text-zinc-400 font-medium mb-1">
                      Category
                    </label>
                    <select
                      value={createCategory}
                      onChange={(e) => {
                        const val = e.target.value as SupportRequestCategory;
                        setCreateCategory(val);
                        if (val === 'change_request') {
                          setCreateRequestType('change_request');
                        }
                      }}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
                    >
                      <option value="support">Support</option>
                      <option value="change_request">Change Request</option>
                      <option value="plan_change">Plan Change</option>
                      <option value="non_renewal">Non-Renewal</option>
                      <option value="billing">Billing Inquiry</option>
                      <option value="other">Other</option>
                    </select>
                  </div>
                )}

                <div className={createRequestType === 'change_request' ? 'col-span-2' : ''}>
                  <label className="block text-zinc-600 dark:text-zinc-400 font-medium mb-1">
                    Client Urgency
                  </label>
                  <select
                    value={createUrgency}
                    onChange={(e) => setCreateUrgency(e.target.value as SupportRequestUrgency)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
                  >
                    <option value="standard">Standard</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
              </div>

              {createClientId && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-zinc-600 dark:text-zinc-400 font-medium mb-1">
                      Related Asset
                    </label>
                    <select
                      value={createAssetId}
                      onChange={(e) => setCreateAssetId(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
                    >
                      <option value="">None / General</option>
                      {websites
                        .filter((w) => w.clientId === createClientId)
                        .map((w) => (
                          <option key={w.id} value={w.id}>
                            {w.name}
                          </option>
                        ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-zinc-600 dark:text-zinc-400 font-medium mb-1">
                      Related Service
                    </label>
                    <select
                      value={createServiceId}
                      onChange={(e) => setCreateServiceId(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
                    >
                      <option value="">None / General</option>
                      {services
                        .filter((s) => s.clientId === createClientId)
                        .map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                    </select>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-zinc-600 dark:text-zinc-400 font-medium mb-1">
                  Subject <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={createSubject}
                  onChange={(e) => setCreateSubject(e.target.value)}
                  placeholder={
                    createRequestType === 'change_request'
                      ? 'e.g. Add online appointment booking system to website'
                      : 'e.g. Update company phone number on contact page'
                  }
                  className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
                />
              </div>

              <div>
                <label className="block text-zinc-600 dark:text-zinc-400 font-medium mb-1">
                  Description <span className="text-red-500">*</span>
                </label>
                <textarea
                  rows={4}
                  required
                  value={createDescription}
                  onChange={(e) => setCreateDescription(e.target.value)}
                  placeholder={
                    createRequestType === 'change_request'
                      ? 'Describe the requested change to agreed project scope, goals, and any desired timeline...'
                      : 'Provide full details of the request...'
                  }
                  className="w-full p-3 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsCreating(false)}
                  className="px-4 py-2 text-xs font-medium rounded-lg text-zinc-500 hover:bg-[var(--surface-elevated)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createSubmitting}
                  className="px-4 py-2 text-xs font-medium rounded-lg yille-btn-primary disabled:opacity-50"
                >
                  {createSubmitting
                    ? 'Creating...'
                    : createRequestType === 'change_request'
                    ? 'Create Change Request'
                    : 'Create Support Request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
