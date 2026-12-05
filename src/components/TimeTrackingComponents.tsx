import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  FileText,
  Filter,
  History,
  Lock,
  Play,
  Plus,
  ShieldAlert,
  Square,
  Trash2,
  TrendingUp,
  UserCheck,
  X,
} from 'lucide-react';
import {
  buildServiceCoveragePeriods,
  computeElapsedTimerMinutes,
  computeProjectBudgetSummary,
  computeProjectFinancialEffortSummary,
  computeServiceEffortSummary,
  computeServiceFinancialEffortSummary,
  DEFAULT_PROJECT_BUDGET_WARNING_THRESHOLD_PERCENT,
  exportTimeEntriesToCsv,
  formatDateByPreference,
  formatDurationMinutes,
  formatHoursDecimal,
  formatMoneyMinor,
  formatTimeEntryClassificationLabel,
  parseAmountToMinor,
  parseDurationInputToMinutes,
  resolveServiceBillingType,
  resolveServicePeriodKeyForWorkDate,
} from '../domain/businessLogic';
import {
  ActiveWorkspaceTimer,
  Charge,
  Client,
  CurrencyCode,
  DateFormatPreference,
  Expense,
  MemberCostRate,
  Project,
  Quote,
  RecurringExpenseSchedule,
  RenewalRecord,
  Service,
  SupportRequest,
  SupportRequestInternal,
  Task,
  TimeEntry,
  TimeEntryClassification,
  TimeEntryCostSnapshot,
  Website,
  WorkspaceMember,
} from '../types/domain';
import { useWorkspace } from '../context/WorkspaceContext';
import {
  applyChangeRequestHoursToProjectBudgetRecord,
  createTimeEntryRecord,
  deleteMemberCostRateRecord,
  deleteTimeEntryRecord,
  discardWorkspaceTimerRecord,
  saveMemberCostRateRecord,
  startWorkspaceTimerRecord,
  stopWorkspaceTimerRecord,
  updateProjectEffortBudgetRecord,
  updateServiceAllowanceRecord,
  updateTimeEntryRecord,
} from '../services/workspaceRepository';

export interface TimeEntryModalPrefill {
  mode?: 'log' | 'timer' | 'edit';
  existingEntry?: TimeEntry;
  clientId?: string;
  projectId?: string;
  taskId?: string;
  requestId?: string;
  changeRequestId?: string;
  serviceId?: string;
  servicePeriodKey?: string;
  classification?: TimeEntryClassification;
  description?: string;
}

// ============================================================================
// 1. Persisted Active Timer Banner & Stop Confirmation Dialog
// ============================================================================

export function ActiveWorkspaceTimerBanner(props?: {
  activeTimer?: ActiveWorkspaceTimer | null;
  clients?: Client[];
  projects?: Project[];
  tasks?: Task[];
  requests?: SupportRequest[];
  services?: Service[];
  renewals?: RenewalRecord[];
  onStopTimer?: (params: {
    confirmedDurationMinutes: number;
    confirmLongRunningDuration: boolean;
    workDateISO: string;
    description: string;
    classification: TimeEntryClassification;
    projectId: string;
    taskId: string;
    requestId: string;
    changeRequestId: string;
    serviceId: string;
    servicePeriodKey: string;
  }) => Promise<void>;
  onDiscardTimer?: () => Promise<void>;
}) {
  const wsCtx = useWorkspace();
  const activeTimer =
    props?.activeTimer !== undefined ? props.activeTimer : wsCtx.currentUserActiveTimer;
  const clients = props?.clients ?? wsCtx.clients;
  const projects = props?.projects ?? wsCtx.projects;
  const tasks = props?.tasks ?? wsCtx.tasks;
  const requests = props?.requests ?? wsCtx.supportRequests;
  const services = props?.services ?? wsCtx.services;
  const renewals = props?.renewals ?? wsCtx.renewals;

  const actorUid = wsCtx.user?.uid || '';
  const actorName =
    wsCtx.profile?.displayName || wsCtx.user?.displayName || 'Studio Member';

  const onStopTimer =
    props?.onStopTimer ??
    (async (p) => {
      if (!activeTimer || !wsCtx.activeWorkspaceId || !actorUid) return;
      await stopWorkspaceTimerRecord({
        workspaceId: wsCtx.activeWorkspaceId,
        workspaceCurrency: wsCtx.activeWorkspace?.defaultCurrency ?? 'EUR',
        isOwner: wsCtx.isOwner,
        activeTimer,
        confirmedDurationMinutes: p.confirmedDurationMinutes,
        confirmLongRunningDuration: p.confirmLongRunningDuration,
        workDateISO: p.workDateISO,
        description: p.description,
        classification: p.classification,
        projectId: p.projectId,
        taskId: p.taskId,
        requestId: p.requestId,
        changeRequestId: p.changeRequestId,
        serviceId: p.serviceId,
        servicePeriodKey: p.servicePeriodKey,
        existingTimeEntries: wsCtx.timeEntries,
        projects,
        tasks,
        requests,
        requestInternals: wsCtx.supportRequestInternalMap,
        services,
        renewals,
        costRates: wsCtx.memberCostRates,
        actorUid,
        actorName,
      });
    });

  const onDiscardTimer =
    props?.onDiscardTimer ??
    (async () => {
      if (!activeTimer || !wsCtx.activeWorkspaceId) return;
      await discardWorkspaceTimerRecord({
        workspaceId: wsCtx.activeWorkspaceId,
        userId: activeTimer.userId,
      });
    });

  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [reviewOpen, setReviewOpen] = useState(false);
  const [stoppedAtISO, setStoppedAtISO] = useState('');
  const [hoursInput, setHoursInput] = useState('0');
  const [minutesInput, setMinutesInput] = useState('15');
  const [workDateInput, setWorkDateInput] = useState('');
  const [descriptionInput, setDescriptionInput] = useState('');
  const [classificationInput, setClassificationInput] =
    useState<TimeEntryClassification>('included');
  const [confirmLongRunning, setConfirmLongRunning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!activeTimer) {
      setReviewOpen(false);
      return;
    }
    setNowMs(Date.now());
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, [activeTimer]);

  if (!activeTimer) return null;

  const startMs = Date.parse(activeTimer.startedAt);
  const elapsedSeconds = Number.isFinite(startMs)
    ? Math.max(0, Math.floor((nowMs - startMs) / 1000))
    : 0;
  const hrs = Math.floor(elapsedSeconds / 3600);
  const mins = Math.floor((elapsedSeconds % 3600) / 60);
  const secs = elapsedSeconds % 60;
  const liveClock = `${String(hrs).padStart(2, '0')}:${String(mins).padStart(
    2,
    '0'
  )}:${String(secs).padStart(2, '0')}`;

  const clientName =
    clients.find((c) => c.id === activeTimer.clientId)?.name || activeTimer.clientId;
  const projectName = activeTimer.projectId
    ? projects.find((p) => p.id === activeTimer.projectId)?.name || ''
    : '';
  const taskTitle = activeTimer.taskId
    ? tasks.find((t) => t.id === activeTimer.taskId)?.title || ''
    : '';
  const reqObj = activeTimer.requestId
    ? requests.find((r) => r.id === activeTimer.requestId)
    : undefined;
  const serviceName = activeTimer.serviceId
    ? services.find((s) => s.id === activeTimer.serviceId)?.name || ''
    : '';

  const openStopReview = () => {
    const snapStopISO = new Date().toISOString();
    const { measuredMinutes, isLongRunning } = computeElapsedTimerMinutes(
      activeTimer.startedAt,
      snapStopISO
    );
    setStoppedAtISO(snapStopISO);
    setHoursInput(String(Math.floor(measuredMinutes / 60)));
    setMinutesInput(String(measuredMinutes % 60));
    setWorkDateInput(activeTimer.startedAt.slice(0, 10) || snapStopISO.slice(0, 10));
    setDescriptionInput(
      activeTimer.description ||
        (taskTitle
          ? `Work on ${taskTitle}`
          : reqObj
            ? `Work on ${reqObj.requestNumber}: ${reqObj.subject}`
            : projectName
              ? `Work on ${projectName}`
              : serviceName
                ? `Support for ${serviceName}`
                : '')
    );
    setClassificationInput(activeTimer.classification || 'included');
    setConfirmLongRunning(!isLongRunning);
    setError(null);
    setReviewOpen(true);
  };

  const measuredInfo = computeElapsedTimerMinutes(
    activeTimer.startedAt,
    stoppedAtISO || new Date().toISOString()
  );

  const handleConfirmStop = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsed = parseDurationInputToMinutes(
      { hours: hoursInput, minutes: minutesInput },
      { maxMinutes: 10080 }
    );
    if (!parsed.valid) {
      setError(parsed.error || 'Enter a valid duration.');
      return;
    }
    if (!descriptionInput.trim()) {
      setError('Enter a brief description of the work completed.');
      return;
    }
    if (measuredInfo.isLongRunning && !confirmLongRunning) {
      setError(
        'Please check the confirmation box after reviewing the duration for this long-running timer.'
      );
      return;
    }

    setBusy(true);
    try {
      await onStopTimer({
        confirmedDurationMinutes: parsed.minutes,
        confirmLongRunningDuration: true,
        workDateISO: workDateInput,
        description: descriptionInput.trim(),
        classification: classificationInput,
        projectId: activeTimer.projectId,
        taskId: activeTimer.taskId,
        requestId: activeTimer.requestId,
        changeRequestId: activeTimer.changeRequestId,
        serviceId: activeTimer.serviceId,
        servicePeriodKey: activeTimer.servicePeriodKey,
      });
      setReviewOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not stop timer.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="mb-4 rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span className="inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
          <div className="font-mono text-sm font-semibold text-indigo-950 dark:text-indigo-200 tabular-nums">
            {liveClock}
          </div>
          <div className="text-xs text-zinc-700 dark:text-zinc-300 truncate">
            <span className="font-semibold">{clientName}</span>
            {projectName && <span className="mx-1.5 text-zinc-400">•</span>}
            {projectName && <span>{projectName}</span>}
            {taskTitle && <span className="mx-1.5 text-zinc-400">•</span>}
            {taskTitle && <span>Task: {taskTitle}</span>}
            {reqObj && <span className="mx-1.5 text-zinc-400">•</span>}
            {reqObj && <span>{reqObj.requestNumber}</span>}
            {serviceName && <span className="mx-1.5 text-zinc-400">•</span>}
            {serviceName && <span>Service: {serviceName}</span>}
            {activeTimer.description && (
              <span className="ml-2 text-zinc-500 dark:text-zinc-400">
                — {activeTimer.description}
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={openStopReview}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500 transition-colors"
          >
            <Square className="w-3.5 h-3.5 fill-current" />
            Stop & Save
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onDiscardTimer();
              } finally {
                setBusy(false);
              }
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 dark:border-zinc-700 px-2.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/60 dark:hover:bg-zinc-800 transition-colors"
          >
            Discard
          </button>
        </div>
      </div>

      {reviewOpen && (
        <div className="fixed inset-0 overflow-y-auto overscroll-contain z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full my-auto max-w-lg rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Clock className="w-5 h-5 text-indigo-500" />
                <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                  Review & Save Stopped Timer
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setReviewOpen(false)}
                className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {measuredInfo.isLongRunning && (
              <div className="mb-4 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">
                      Long-running timer detected (
                      {formatDurationMinutes(measuredInfo.measuredMinutes)})
                    </p>
                    <p className="mt-0.5 text-amber-800/90 dark:text-amber-300/90">
                      This timer ran for more than 8 hours. Please adjust the hours/minutes below
                      if the timer was left running unintentionally, or confirm the measured
                      duration.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {error && (
              <div className="mb-4 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-300">
                {error}
              </div>
            )}

            <form onSubmit={handleConfirmStop} className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                    Hours
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="168"
                    value={hoursInput}
                    onChange={(e) => setHoursInput(e.target.value)}
                    className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                    Minutes
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="59"
                    value={minutesInput}
                    onChange={(e) => setMinutesInput(e.target.value)}
                    className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100"
                  />
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                    Work Date
                  </label>
                  <input
                    type="date"
                    value={workDateInput}
                    onChange={(e) => setWorkDateInput(e.target.value)}
                    className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                  Classification
                </label>
                <select
                  value={classificationInput}
                  onChange={(e) =>
                    setClassificationInput(e.target.value as TimeEntryClassification)
                  }
                  className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100"
                >
                  <option value="included">Included in project / service scope</option>
                  <option value="additional_billable">Additional billable work</option>
                  <option value="internal">Internal / non-billable studio work</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                  Work Description
                </label>
                <textarea
                  rows={2}
                  value={descriptionInput}
                  onChange={(e) => setDescriptionInput(e.target.value)}
                  placeholder="Describe what was completed..."
                  className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100"
                />
              </div>

              {measuredInfo.isLongRunning && (
                <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300">
                  <input
                    type="checkbox"
                    checked={confirmLongRunning}
                    onChange={(e) => setConfirmLongRunning(e.target.checked)}
                    className="rounded border-zinc-300 dark:border-zinc-700"
                  />
                  I have reviewed and confirmed the duration above.
                </label>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setReviewOpen(false)}
                  className="rounded-lg border border-zinc-300 dark:border-zinc-700 px-3.5 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-300"
                >
                  Keep Running
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
                >
                  {busy ? 'Saving...' : 'Save Time Entry'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

// ============================================================================
// 2. Shared Manual Time Entry & Start Timer Modal
// ============================================================================

export function TimeEntryModal(props: {
  open: boolean;
  onClose: () => void;
  prefill?: TimeEntryModalPrefill | null;
  editingEntry?: TimeEntry | null;
  defaultClientId?: string;
  defaultProjectId?: string;
  defaultTaskId?: string;
  defaultRequestId?: string;
  defaultChangeRequestId?: string;
  defaultServiceId?: string;
  defaultServicePeriodKey?: string;
  currentUserId?: string;
  currentUserDisplayName?: string;
  todayISO?: string;
  workspaceMembers?: WorkspaceMember[];
  clients?: Client[];
  projects?: Project[];
  tasks?: Task[];
  requests?: SupportRequest[];
  services?: Service[];
  renewals?: RenewalRecord[];
  hasRunningTimer?: boolean;
  onSaveTimeEntry?: (params: {
    existingEntry?: TimeEntry;
    userId: string;
    userDisplayName: string;
    workDate: string;
    durationMinutes: number;
    description: string;
    classification: TimeEntryClassification;
    clientId: string;
    projectId: string;
    taskId: string;
    requestId: string;
    changeRequestId: string;
    serviceId: string;
    servicePeriodKey: string;
    reason?: string;
  }) => Promise<void>;
  onStartTimer?: (params: {
    description: string;
    classification: TimeEntryClassification;
    clientId: string;
    projectId: string;
    taskId: string;
    requestId: string;
    changeRequestId: string;
    serviceId: string;
    servicePeriodKey: string;
  }) => Promise<void>;
}) {
  const wsCtx = useWorkspace();
  const { open, onClose } = props;
  const prefill = useMemo<TimeEntryModalPrefill | null>(() => {
    if (props.prefill) return props.prefill;
    return {
      mode: props.editingEntry ? 'edit' : 'log',
      existingEntry: props.editingEntry || undefined,
      clientId: props.defaultClientId,
      projectId: props.defaultProjectId,
      taskId: props.defaultTaskId,
      requestId: props.defaultRequestId,
      changeRequestId: props.defaultChangeRequestId,
      serviceId: props.defaultServiceId,
      servicePeriodKey: props.defaultServicePeriodKey,
    };
  }, [
    props.prefill,
    props.editingEntry,
    props.defaultClientId,
    props.defaultProjectId,
    props.defaultTaskId,
    props.defaultRequestId,
    props.defaultChangeRequestId,
    props.defaultServiceId,
    props.defaultServicePeriodKey,
  ]);

  const currentUserId = props.currentUserId ?? wsCtx.user?.uid ?? '';
  const currentUserDisplayName =
    props.currentUserDisplayName ??
    wsCtx.profile?.displayName ??
    wsCtx.user?.displayName ??
    'Studio Member';
  const todayISO =
    props.todayISO ?? new Date().toISOString().slice(0, 10);
  const workspaceMembers = props.workspaceMembers ?? wsCtx.workspaceMembers;
  const clients = props.clients ?? wsCtx.clients;
  const projects = props.projects ?? wsCtx.projects;
  const tasks = props.tasks ?? wsCtx.tasks;
  const requests = props.requests ?? wsCtx.supportRequests;
  const services = props.services ?? wsCtx.services;
  const renewals = props.renewals ?? wsCtx.renewals;
  const hasRunningTimer =
    props.hasRunningTimer ?? Boolean(wsCtx.currentUserActiveTimer);

  const onSaveTimeEntry =
    props.onSaveTimeEntry ??
    (async (p) => {
      if (!wsCtx.activeWorkspaceId || !currentUserId) return;
      if (p.existingEntry) {
        await updateTimeEntryRecord({
          workspaceId: wsCtx.activeWorkspaceId,
          workspaceCurrency: wsCtx.activeWorkspace?.defaultCurrency ?? 'EUR',
          isOwner: wsCtx.isOwner,
          existingEntry: p.existingEntry,
          userId: p.userId,
          userDisplayName: p.userDisplayName,
          workDate: p.workDate,
          durationMinutes: p.durationMinutes,
          description: p.description,
          classification: p.classification,
          projectId: p.projectId,
          taskId: p.taskId,
          requestId: p.requestId,
          changeRequestId: p.changeRequestId,
          serviceId: p.serviceId,
          servicePeriodKey: p.servicePeriodKey,
          reason: p.reason,
          existingTimeEntries: wsCtx.timeEntries,
          projects,
          tasks,
          requests,
          requestInternals: wsCtx.supportRequestInternalMap,
          services,
          renewals,
          costRates: wsCtx.memberCostRates,
          actorUid: currentUserId,
          actorName: currentUserDisplayName,
        });
      } else {
        await createTimeEntryRecord({
          workspaceId: wsCtx.activeWorkspaceId,
          workspaceCurrency: wsCtx.activeWorkspace?.defaultCurrency ?? 'EUR',
          isOwner: wsCtx.isOwner,
          userId: p.userId,
          userDisplayName: p.userDisplayName,
          workDate: p.workDate,
          durationMinutes: p.durationMinutes,
          description: p.description,
          classification: p.classification,
          clientId: p.clientId,
          projectId: p.projectId,
          taskId: p.taskId,
          requestId: p.requestId,
          changeRequestId: p.changeRequestId,
          serviceId: p.serviceId,
          servicePeriodKey: p.servicePeriodKey,
          existingTimeEntries: wsCtx.timeEntries,
          projects,
          tasks,
          requests,
          requestInternals: wsCtx.supportRequestInternalMap,
          services,
          renewals,
          costRates: wsCtx.memberCostRates,
          actorUid: currentUserId,
          actorName: currentUserDisplayName,
        });
      }
    });

  const onStartTimer =
    props.onStartTimer ??
    (async (p) => {
      if (!wsCtx.activeWorkspaceId || !currentUserId) return;
      await startWorkspaceTimerRecord({
        workspaceId: wsCtx.activeWorkspaceId,
        userId: currentUserId,
        userDisplayName: currentUserDisplayName,
        existingTimer: wsCtx.currentUserActiveTimer,
        description: p.description,
        classification: p.classification,
        clientId: p.clientId,
        projectId: p.projectId,
        taskId: p.taskId,
        requestId: p.requestId,
        changeRequestId: p.changeRequestId,
        serviceId: p.serviceId,
        servicePeriodKey: p.servicePeriodKey,
        projects,
        tasks,
        requests,
        services,
        renewals,
      });
    });

  const existingEntry = prefill?.existingEntry;
  const isEdit = Boolean(existingEntry);

  const [mode, setMode] = useState<'log' | 'timer'>(
    prefill?.mode === 'timer' && !isEdit ? 'timer' : 'log'
  );
  const [userId, setUserId] = useState(currentUserId);
  const [workDate, setWorkDate] = useState(todayISO);
  const [hoursInput, setHoursInput] = useState('1');
  const [minutesInput, setMinutesInput] = useState('0');
  const [classification, setClassification] = useState<TimeEntryClassification>('included');
  const [description, setDescription] = useState('');
  const [reason, setReason] = useState('');

  const [projectId, setProjectId] = useState('');
  const [taskId, setTaskId] = useState('');
  const [requestId, setRequestId] = useState('');
  const [serviceId, setServiceId] = useState('');
  const [servicePeriodKey, setServicePeriodKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (existingEntry) {
      setMode('log');
      setUserId(existingEntry.userId);
      setWorkDate(existingEntry.workDate);
      setHoursInput(String(Math.floor(existingEntry.durationMinutes / 60)));
      setMinutesInput(String(existingEntry.durationMinutes % 60));
      setClassification(existingEntry.classification);
      setDescription(existingEntry.description);
      setProjectId(existingEntry.projectId || '');
      setTaskId(existingEntry.taskId || '');
      setRequestId(existingEntry.requestId || existingEntry.changeRequestId || '');
      setServiceId(existingEntry.serviceId || '');
      setServicePeriodKey(existingEntry.servicePeriodKey || '');
      setReason('');
    } else {
      setMode(prefill?.mode === 'timer' ? 'timer' : 'log');
      setUserId(currentUserId);
      setWorkDate(todayISO);
      setHoursInput('1');
      setMinutesInput('0');
      setClassification(prefill?.classification || 'included');
      setDescription(prefill?.description || '');
      setProjectId(prefill?.projectId || '');
      setTaskId(prefill?.taskId || '');
      setRequestId(prefill?.requestId || prefill?.changeRequestId || '');
      setServiceId(prefill?.serviceId || '');
      setServicePeriodKey(prefill?.servicePeriodKey || '');
      setReason('');
    }
  }, [open, existingEntry, prefill, currentUserId, todayISO]);

  // Resolve active client filter so linked dropdowns stay consistent
  const resolvedClientId = useMemo(() => {
    if (projectId) {
      const p = projects.find((x) => x.id === projectId);
      if (p) return p.clientId;
    }
    if (taskId) {
      const t = tasks.find((x) => x.id === taskId);
      if (t) return t.clientId;
    }
    if (requestId) {
      const r = requests.find((x) => x.id === requestId);
      if (r) return r.clientId;
    }
    if (serviceId) {
      const s = services.find((x) => x.id === serviceId);
      if (s) return s.clientId;
    }
    return prefill?.clientId || '';
  }, [projectId, taskId, requestId, serviceId, projects, tasks, requests, services, prefill]);

  const selectedService = useMemo(
    () => (serviceId ? services.find((s) => s.id === serviceId) || null : null),
    [serviceId, services]
  );

  const servicePeriods = useMemo(
    () => (selectedService ? buildServiceCoveragePeriods(selectedService, renewals) : []),
    [selectedService, renewals]
  );

  useEffect(() => {
    if (selectedService && resolveServiceBillingType(selectedService) === 'recurring') {
      if (!servicePeriodKey) {
        setServicePeriodKey(
          resolveServicePeriodKeyForWorkDate(selectedService, renewals, workDate)
        );
      }
    } else {
      setServicePeriodKey('');
    }
  }, [selectedService, renewals, workDate, servicePeriodKey]);

  if (!open) return null;

  const filteredProjects = resolvedClientId
    ? projects.filter((p) => p.clientId === resolvedClientId)
    : projects;
  const filteredTasks = tasks.filter((t) => {
    if (projectId && t.projectId && t.projectId !== projectId) return false;
    if (resolvedClientId && t.clientId !== resolvedClientId) return false;
    return true;
  });
  const filteredRequests = requests.filter((r) => {
    if (projectId && r.projectId && r.projectId !== projectId) return false;
    if (resolvedClientId && r.clientId !== resolvedClientId) return false;
    return true;
  });
  const filteredServices = resolvedClientId
    ? services.filter((s) => s.clientId === resolvedClientId)
    : services;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const selectedReq = requestId ? requests.find((r) => r.id === requestId) : undefined;
    const changeRequestId =
      selectedReq?.requestType === 'change_request' ||
      selectedReq?.category === 'change_request'
        ? selectedReq.id
        : '';

    if (mode === 'timer' && !isEdit) {
      setBusy(true);
      try {
        await onStartTimer({
          description: description.trim(),
          classification,
          clientId: resolvedClientId,
          projectId,
          taskId,
          requestId,
          changeRequestId,
          serviceId,
          servicePeriodKey,
        });
        onClose();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not start timer.');
      } finally {
        setBusy(false);
      }
      return;
    }

    const parsedDuration = parseDurationInputToMinutes(
      { hours: hoursInput, minutes: minutesInput },
      { maxMinutes: isEdit ? 10080 : 1440 }
    );
    if (!parsedDuration.valid) {
      setError(parsedDuration.error || 'Enter a valid duration.');
      return;
    }

    const memberObj = workspaceMembers.find((m) => m.userId === userId);
    const resolvedUserName =
      memberObj?.displayName ||
      (userId === currentUserId
        ? currentUserDisplayName
        : existingEntry?.userDisplayName || 'Studio Member');

    setBusy(true);
    try {
      await onSaveTimeEntry({
        existingEntry,
        userId,
        userDisplayName: resolvedUserName,
        workDate,
        durationMinutes: parsedDuration.minutes,
        description: description.trim(),
        classification,
        clientId: resolvedClientId,
        projectId,
        taskId,
        requestId,
        changeRequestId,
        serviceId,
        servicePeriodKey,
        reason: reason.trim() || undefined,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save time entry.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 overflow-y-auto">
      <div className="w-full max-w-xl rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 shadow-2xl my-8">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Clock className="w-5 h-5 text-indigo-500" />
            <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
              {isEdit
                ? `Edit Time Entry (Rev ${existingEntry?.revisionNumber || 1})`
                : mode === 'timer'
                  ? 'Start Active Timer'
                  : 'Log Time Entry'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!isEdit && (
          <div className="mb-4 inline-flex rounded-lg border border-zinc-200 dark:border-zinc-800 p-0.5 bg-zinc-100 dark:bg-zinc-950">
            <button
              type="button"
              onClick={() => setMode('log')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                mode === 'log'
                  ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-sm'
                  : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              Log Manual Entry
            </button>
            <button
              type="button"
              onClick={() => setMode('timer')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                mode === 'timer'
                  ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-sm'
                  : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              Start Live Timer
            </button>
          </div>
        )}

        {mode === 'timer' && hasRunningTimer && (
          <div className="mb-4 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
            You already have an active timer running in this workspace. Stop or discard your
            active timer first, or switch to "Log Manual Entry".
          </div>
        )}

        {error && (
          <div className="mb-4 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-300">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'log' && (
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                  Person
                </label>
                <select
                  value={userId}
                  onChange={(e) => setUserId(e.target.value)}
                  className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100"
                >
                  {workspaceMembers.map((m) => (
                    <option key={m.userId} value={m.userId}>
                      {m.displayName || m.email} ({m.role})
                    </option>
                  ))}
                  {!workspaceMembers.some((m) => m.userId === currentUserId) && (
                    <option value={currentUserId}>{currentUserDisplayName}</option>
                  )}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                  Hours
                </label>
                <input
                  type="number"
                  min="0"
                  max="24"
                  value={hoursInput}
                  onChange={(e) => setHoursInput(e.target.value)}
                  className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                  Minutes
                </label>
                <input
                  type="number"
                  min="0"
                  max="59"
                  value={minutesInput}
                  onChange={(e) => setMinutesInput(e.target.value)}
                  className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {mode === 'log' && (
              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                  Work Date
                </label>
                <input
                  type="date"
                  value={workDate}
                  onChange={(e) => setWorkDate(e.target.value)}
                  className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100"
                />
              </div>
            )}
            <div className={mode === 'timer' ? 'sm:col-span-2' : ''}>
              <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                Classification
              </label>
              <select
                value={classification}
                onChange={(e) =>
                  setClassification(e.target.value as TimeEntryClassification)
                }
                className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100"
              >
                <option value="included">Included in agreement / scope</option>
                <option value="additional_billable">Additional billable work</option>
                <option value="internal">Internal / non-billable studio work</option>
              </select>
            </div>
          </div>

          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50 p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Work Context (Select at least one)
              </span>
              {resolvedClientId && (
                <span className="text-[11px] text-zinc-500">
                  Client:{' '}
                  <strong className="text-zinc-700 dark:text-zinc-200">
                    {clients.find((c) => c.id === resolvedClientId)?.name || resolvedClientId}
                  </strong>
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-zinc-500 mb-1">
                  Project
                </label>
                <select
                  value={projectId}
                  onChange={(e) => setProjectId(e.target.value)}
                  className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-900 dark:text-zinc-100"
                >
                  <option value="">— None —</option>
                  {filteredProjects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({clients.find((c) => c.id === p.clientId)?.name || p.clientId})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-zinc-500 mb-1">
                  Task
                </label>
                <select
                  value={taskId}
                  onChange={(e) => setTaskId(e.target.value)}
                  className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-900 dark:text-zinc-100"
                >
                  <option value="">— None —</option>
                  {filteredTasks.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-zinc-500 mb-1">
                  Support / Change Request
                </label>
                <select
                  value={requestId}
                  onChange={(e) => setRequestId(e.target.value)}
                  className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-900 dark:text-zinc-100"
                >
                  <option value="">— None —</option>
                  {filteredRequests.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.requestNumber}: {r.subject}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-zinc-500 mb-1">
                  Client Service
                </label>
                <select
                  value={serviceId}
                  onChange={(e) => {
                    setServiceId(e.target.value);
                    setServicePeriodKey('');
                  }}
                  className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-900 dark:text-zinc-100"
                >
                  <option value="">— None —</option>
                  {filteredServices.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({resolveServiceBillingType(s) === 'one_time' ? 'One-time' : s.billingInterval})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {selectedService &&
              resolveServiceBillingType(selectedService) === 'recurring' &&
              servicePeriods.length > 0 && (
                <div>
                  <label className="block text-[11px] font-medium text-zinc-500 mb-1">
                    Service Coverage Period
                  </label>
                  <select
                    value={servicePeriodKey}
                    onChange={(e) => setServicePeriodKey(e.target.value)}
                    className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-900 dark:text-zinc-100"
                  >
                    {servicePeriods.map((p) => (
                      <option key={p.periodKey} value={p.periodKey}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
              Description {mode === 'log' ? '*' : '(optional while running)'}
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What work was performed?"
              className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100"
            />
          </div>

          {isEdit && (
            <div>
              <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                Correction / Revision Note
              </label>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Reason for adjusting duration, date, or classification..."
                className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100"
              />
            </div>
          )}

          {isEdit && existingEntry && (existingEntry.revisionHistory || []).length > 0 && (
            <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 p-3 text-xs space-y-1.5 max-h-32 overflow-y-auto">
              <div className="font-semibold text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5">
                <History className="w-3.5 h-3.5" />
                Revision History
              </div>
              {existingEntry.revisionHistory?.map((rev) => (
                <div
                  key={rev.revisionNumber}
                  className="text-[11px] text-zinc-500 dark:text-zinc-400"
                >
                  Rev {rev.revisionNumber} by {rev.editedByName}:{' '}
                  {formatDurationMinutes(rev.previousDurationMinutes)} →{' '}
                  {formatDurationMinutes(rev.newDurationMinutes)} ({rev.reason})
                </div>
              ))}
            </div>
          )}

          <div className="flex items-center justify-between pt-2">
            <span className="text-[11px] text-zinc-500">
              Recording time never automatically creates a client charge or invoice.
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-zinc-300 dark:border-zinc-700 px-3.5 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy || (mode === 'timer' && hasRunningTimer)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
              >
                {mode === 'timer' ? (
                  <>
                    <Play className="w-3.5 h-3.5 fill-current" />
                    {busy ? 'Starting...' : 'Start Timer'}
                  </>
                ) : (
                  <>{busy ? 'Saving...' : isEdit ? 'Save Revision' : 'Log Time'}</>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

// ============================================================================
// 3. Projects → Time & Budget View & Project Effort Detail Panel
// ============================================================================

export function ProjectTimeAndBudgetPanel(props: {
  initialProjectId?: string | null;
  projects?: Project[];
  selectedProjectId?: string;
  onSelectProjectId?: (projectId: string) => void;
  clients?: Client[];
  quotes?: Quote[];
  charges?: Charge[];
  tasks?: Task[];
  requests?: SupportRequest[];
  requestInternals?: Record<string, SupportRequestInternal>;
  services?: Service[];
  websites?: Website[];
  expenses?: Expense[];
  timeEntries?: TimeEntry[];
  workspaceMembers?: WorkspaceMember[];
  isOwner?: boolean;
  workspaceCurrency?: CurrencyCode;
  dateFormat?: DateFormatPreference;
  costRates?: MemberCostRate[];
  costSnapshots?: Record<string, TimeEntryCostSnapshot>;
  onOpenLogTime: (prefill: TimeEntryModalPrefill) => void;
  onEditTimeEntry?: (entry: TimeEntry) => void;
  onDeleteTimeEntry?: (entry: TimeEntry) => Promise<void>;
  onUpdateProjectBudget?: (params: {
    project: Project;
    estimatedMinutes: number | null;
    warningThresholdPercent: number;
    budgetBaselineDate: string;
    reason: string;
    resetBaseline: boolean;
  }) => Promise<void>;
  onApplyChangeRequestBudget?: (params: {
    request: SupportRequest;
    project: Project;
    overrideAdditionalMinutes?: number;
    confirmOverwrite?: boolean;
  }) => Promise<void>;
}) {
  const wsCtx = useWorkspace();
  const projects = props.projects ?? wsCtx.projects;
  const [internalSelectedProjectId, setInternalSelectedProjectId] = useState<string>(
    props.selectedProjectId || props.initialProjectId || projects[0]?.id || ''
  );

  useEffect(() => {
    if (props.initialProjectId) {
      setInternalSelectedProjectId(props.initialProjectId);
    }
  }, [props.initialProjectId]);

  const selectedProjectId = props.selectedProjectId ?? internalSelectedProjectId;
  const onSelectProjectId = props.onSelectProjectId ?? setInternalSelectedProjectId;
  const clients = props.clients ?? wsCtx.clients;
  const quotes = props.quotes ?? wsCtx.quotes;
  const charges = props.charges ?? wsCtx.charges;
  const tasks = props.tasks ?? wsCtx.tasks;
  const requests = props.requests ?? wsCtx.supportRequests;
  const requestInternals = props.requestInternals ?? wsCtx.supportRequestInternalMap;
  const services = props.services ?? wsCtx.services;
  const websites = props.websites ?? wsCtx.websites;
  const expenses = props.expenses ?? wsCtx.expenses;
  const timeEntries = props.timeEntries ?? wsCtx.timeEntries;
  const workspaceMembers = props.workspaceMembers ?? wsCtx.workspaceMembers;
  const isOwner = props.isOwner ?? wsCtx.isOwner;
  const workspaceCurrency =
    props.workspaceCurrency ?? wsCtx.activeWorkspace?.defaultCurrency ?? 'EUR';
  const dateFormat =
    props.dateFormat ?? wsCtx.activeWorkspace?.dateFormat ?? 'DD/MM/YYYY';
  const costRates = props.costRates ?? wsCtx.memberCostRates;
  const costSnapshots = props.costSnapshots ?? wsCtx.timeEntryCostSnapshots;
  const { onOpenLogTime, onEditTimeEntry } = props;

  const actorUid = wsCtx.user?.uid || '';
  const actorName =
    wsCtx.profile?.displayName || wsCtx.user?.displayName || 'Studio Member';

  const onDeleteTimeEntry =
    props.onDeleteTimeEntry ??
    (async (entry: TimeEntry) => {
      if (!wsCtx.activeWorkspaceId || !actorUid) return;
      await deleteTimeEntryRecord({
        workspaceId: wsCtx.activeWorkspaceId,
        isOwner,
        entry,
        existingTimeEntries: timeEntries,
        tasks,
        requestInternals,
        actorUid,
        actorName,
      });
    });

  const onUpdateProjectBudget =
    props.onUpdateProjectBudget ??
    (async (p) => {
      if (!wsCtx.activeWorkspaceId || !actorUid) return;
      await updateProjectEffortBudgetRecord({
        workspaceId: wsCtx.activeWorkspaceId,
        project: p.project,
        estimatedMinutes: p.estimatedMinutes,
        warningThresholdPercent: p.warningThresholdPercent,
        budgetBaselineDate: p.budgetBaselineDate,
        reason: p.reason,
        resetBaseline: p.resetBaseline,
        actorUid,
        actorName,
      });
    });

  const onApplyChangeRequestBudget =
    props.onApplyChangeRequestBudget ??
    (async (p) => {
      if (!wsCtx.activeWorkspaceId || !actorUid) return;
      await applyChangeRequestHoursToProjectBudgetRecord({
        workspaceId: wsCtx.activeWorkspaceId,
        request: p.request,
        project: p.project,
        overrideAdditionalMinutes: p.overrideAdditionalMinutes,
        confirmOverwrite: p.confirmOverwrite ?? true,
        actorUid,
        actorName,
      });
    });

  const [personFilter, setPersonFilter] = useState('all');
  const [classificationFilter, setClassificationFilter] = useState('all');
  const [dateFromFilter, setDateFromFilter] = useState('');
  const [dateToFilter, setDateToFilter] = useState('');

  const [editingBudgetProject, setEditingBudgetProject] = useState<Project | null>(null);
  const [budgetHoursInput, setBudgetHoursInput] = useState('');
  const [budgetMinutesInput, setBudgetMinutesInput] = useState('0');
  const [warningThresholdInput, setWarningThresholdInput] = useState('80');
  const [baselineDateInput, setBaselineDateInput] = useState('');
  const [budgetReasonInput, setBudgetReasonInput] = useState('');
  const [resetBaselineInput, setResetBaselineInput] = useState(false);
  const [budgetBusy, setBudgetBusy] = useState(false);
  const [budgetError, setBudgetError] = useState<string | null>(null);

  const selectedProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) || projects[0] || null,
    [projects, selectedProjectId]
  );

  const openBudgetEditor = (prj: Project) => {
    setEditingBudgetProject(prj);
    if (prj.estimatedMinutes !== null && prj.estimatedMinutes !== undefined) {
      setBudgetHoursInput(String(Math.floor(prj.estimatedMinutes / 60)));
      setBudgetMinutesInput(String(prj.estimatedMinutes % 60));
    } else {
      setBudgetHoursInput('');
      setBudgetMinutesInput('0');
    }
    setWarningThresholdInput(
      String(
        prj.budgetWarningThresholdPercent ??
          DEFAULT_PROJECT_BUDGET_WARNING_THRESHOLD_PERCENT
      )
    );
    setBaselineDateInput(prj.budgetBaselineDate || new Date().toISOString().slice(0, 10));
    setBudgetReasonInput('');
    setResetBaselineInput(false);
    setBudgetError(null);
  };

  const handleSaveBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBudgetProject) return;
    setBudgetError(null);

    let estimatedMinutes: number | null = null;
    if (budgetHoursInput.trim() !== '' || (budgetMinutesInput.trim() !== '' && budgetMinutesInput !== '0')) {
      const parsed = parseDurationInputToMinutes(
        { hours: budgetHoursInput || '0', minutes: budgetMinutesInput || '0' },
        { allowZero: true, maxMinutes: 10000000 }
      );
      if (!parsed.valid) {
        setBudgetError(parsed.error || 'Enter a valid budget duration.');
        return;
      }
      estimatedMinutes = parsed.minutes;
    }

    const threshold = Math.trunc(Number(warningThresholdInput) || 80);
    if (threshold < 1 || threshold > 100) {
      setBudgetError('Warning threshold must be between 1% and 100%.');
      return;
    }

    setBudgetBusy(true);
    try {
      await onUpdateProjectBudget({
        project: editingBudgetProject,
        estimatedMinutes,
        warningThresholdPercent: threshold,
        budgetBaselineDate: baselineDateInput,
        reason: budgetReasonInput,
        resetBaseline: resetBaselineInput,
      });
      setEditingBudgetProject(null);
    } catch (err) {
      setBudgetError(err instanceof Error ? err.message : 'Failed to update project budget.');
    } finally {
      setBudgetBusy(false);
    }
  };

  const budgetSummary = useMemo(() => {
    if (!selectedProject) return null;
    return computeProjectBudgetSummary({
      project: selectedProject,
      timeEntries,
      tasks,
      requests,
      requestInternals,
    });
  }, [selectedProject, timeEntries, tasks, requests, requestInternals]);

  const financialSummary = useMemo(() => {
    if (!selectedProject) return null;
    return computeProjectFinancialEffortSummary({
      project: selectedProject,
      quotes,
      charges,
      timeEntries,
      tasks,
      requests,
      requestInternals,
      includeOwnerCosts: isOwner,
      costSnapshots,
      costRates,
      expenses,
      websites,
      services,
    });
  }, [
    selectedProject,
    quotes,
    charges,
    timeEntries,
    tasks,
    requests,
    requestInternals,
    isOwner,
    costSnapshots,
    costRates,
    expenses,
    websites,
    services,
  ]);

  // Approved Change Requests on this project that have proposedAdditionalMinutes not yet applied
  const approvedChangeRequestsWithPendingBudget = useMemo(() => {
    if (!selectedProject) return [];
    return requests.filter((r) => {
      if (r.projectId !== selectedProject.id) return false;
      const isCr = r.requestType === 'change_request' || r.category === 'change_request';
      if (!isCr) return false;
      const wf = r.changeWorkflowState || 'submitted';
      if (!['approved', 'in_progress', 'completed'].includes(wf)) return false;
      const mins =
        r.approvedProposalSnapshot?.proposedAdditionalMinutes ??
        r.currentProposal?.proposedAdditionalMinutes ??
        r.proposedAdditionalMinutes ??
        0;
      const alreadyApplied =
        Boolean(r.execution?.budgetMinutesApplied) ||
        (selectedProject.budgetHistory || []).some((h) => h.sourceChangeRequestId === r.id);
      return mins > 0 && !alreadyApplied;
    });
  }, [selectedProject, requests]);

  // Filtered time entries for table & CSV export
  const filteredEntries = useMemo(() => {
    const projectTaskIds = new Set(
      selectedProject
        ? tasks.filter((t) => t.projectId === selectedProject.id).map((t) => t.id)
        : []
    );
    const projectRequestIds = new Set(
      selectedProject
        ? requests.filter((r) => r.projectId === selectedProject.id).map((r) => r.id)
        : []
    );

    return timeEntries.filter((e) => {
      if (selectedProject) {
        const inProject =
          e.projectId === selectedProject.id ||
          (Boolean(e.taskId) && projectTaskIds.has(e.taskId)) ||
          (Boolean(e.requestId) && projectRequestIds.has(e.requestId)) ||
          (Boolean(e.changeRequestId) && projectRequestIds.has(e.changeRequestId));
        if (!inProject) return false;
      }
      if (personFilter !== 'all' && e.userId !== personFilter) return false;
      if (classificationFilter !== 'all' && e.classification !== classificationFilter)
        return false;
      if (dateFromFilter && e.workDate < dateFromFilter) return false;
      if (dateToFilter && e.workDate > dateToFilter) return false;
      return true;
    });
  }, [
    timeEntries,
    selectedProject,
    tasks,
    requests,
    personFilter,
    classificationFilter,
    dateFromFilter,
    dateToFilter,
  ]);

  const handleExportCsv = () => {
    const csv = exportTimeEntriesToCsv({
      entries: filteredEntries,
      clients,
      projects,
      tasks,
      requests,
      services,
      includeOwnerCosts: isOwner,
      costSnapshots,
      costRates,
      workspaceCurrency: selectedProject?.currency || workspaceCurrency,
    });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `yillee-time-entries-${
      selectedProject ? selectedProject.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') : 'workspace'
    }.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Project Budget Overview Grid across all projects */}
      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Project Effort Budgets & Time Tracking
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Compare estimated vs actual logged hours, track Change Request effort, and monitor
              effective project rates.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {selectedProject && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    onOpenLogTime({
                      mode: 'timer',
                      clientId: selectedProject.clientId,
                      projectId: selectedProject.id,
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-3 py-1.5 text-xs font-medium text-indigo-700 dark:text-indigo-300 hover:bg-indigo-500/20"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  Start Timer
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onOpenLogTime({
                      mode: 'log',
                      clientId: selectedProject.clientId,
                      projectId: selectedProject.id,
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Log Time
                </button>
              </>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {projects.map((prj) => {
            const sum = computeProjectBudgetSummary({
              project: prj,
              timeEntries,
              tasks,
              requests,
              requestInternals,
            });
            const isSelected = selectedProject?.id === prj.id;
            const clientName =
              clients.find((c) => c.id === prj.clientId)?.name || prj.clientId;
            return (
              <button
                key={prj.id}
                type="button"
                onClick={() => onSelectProjectId(prj.id)}
                className={`text-left rounded-xl border p-3.5 transition-all ${
                  isSelected
                    ? 'border-indigo-500 bg-indigo-500/5 ring-1 ring-indigo-500/30'
                    : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                      {prj.name}
                    </div>
                    <div className="text-[11px] text-zinc-500 truncate">{clientName}</div>
                  </div>
                  <span
                    className={`text-[11px] font-medium px-2 py-0.5 rounded-md shrink-0 ${
                      sum.budgetStatus === 'over_budget'
                        ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                        : sum.budgetStatus === 'warning'
                          ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                          : sum.budgetStatus === 'within_budget'
                            ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                            : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500'
                    }`}
                  >
                    {sum.statusLabel}
                  </span>
                </div>

                <div className="mt-3 flex items-baseline justify-between text-xs">
                  <span className="text-zinc-500">Logged / Est.</span>
                  <span className="font-mono font-semibold text-zinc-900 dark:text-zinc-100">
                    {formatDurationMinutes(sum.actualTotalMinutes, { showZeroAsHours: true })} /{' '}
                    {formatDurationMinutes(sum.estimatedMinutes, { emptyLabel: 'Not set' })}
                  </span>
                </div>

                {sum.estimatedMinutes !== null && sum.usagePercent !== null && (
                  <div className="mt-2 h-1.5 w-full rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        sum.isOverBudget
                          ? 'bg-rose-500'
                          : sum.isWarning
                            ? 'bg-amber-500'
                            : 'bg-emerald-500'
                      }`}
                      style={{ width: `${Math.min(100, sum.usagePercent)}%` }}
                    />
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Project Effort Budget & Financial Detail */}
      {selectedProject && budgetSummary && financialSummary && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Left card: Effort Budget & Scope Breakdown */}
          <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h4 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Effort Budget — {selectedProject.name}
                </h4>
                <p className="text-xs text-zinc-500">
                  Warning threshold: {budgetSummary.warningThresholdPercent}%
                  {budgetSummary.baselineDate
                    ? ` • Baseline date: ${formatDateByPreference(
                        budgetSummary.baselineDate,
                        dateFormat
                      )}`
                    : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => openBudgetEditor(selectedProject)}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 dark:border-zinc-700 px-2.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <Edit3 className="w-3.5 h-3.5" />
                {budgetSummary.estimatedMinutes === null ? 'Set Budget' : 'Edit Budget'}
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 p-3">
                <div className="text-[11px] text-zinc-500">Estimated Budget</div>
                <div className="mt-1 font-mono text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  {formatDurationMinutes(budgetSummary.estimatedMinutes, {
                    emptyLabel: 'Not set',
                  })}
                </div>
                {budgetSummary.baselineMinutes !== null &&
                  budgetSummary.baselineMinutes !== budgetSummary.estimatedMinutes && (
                    <div className="text-[10px] text-zinc-500 mt-0.5">
                      Initial baseline: {formatDurationMinutes(budgetSummary.baselineMinutes)}
                    </div>
                  )}
              </div>

              <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 p-3">
                <div className="text-[11px] text-zinc-500">Actual Logged</div>
                <div className="mt-1 font-mono text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  {formatDurationMinutes(budgetSummary.actualTotalMinutes, {
                    showZeroAsHours: true,
                  })}
                </div>
                <div className="text-[10px] text-zinc-500 mt-0.5">
                  {formatHoursDecimal(budgetSummary.actualTotalMinutes)}
                </div>
              </div>

              <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 p-3">
                <div className="text-[11px] text-zinc-500">
                  {budgetSummary.isOverBudget ? 'Overrun' : 'Remaining'}
                </div>
                <div
                  className={`mt-1 font-mono text-sm font-semibold ${
                    budgetSummary.isOverBudget
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-zinc-900 dark:text-zinc-100'
                  }`}
                >
                  {budgetSummary.estimatedMinutes === null
                    ? '—'
                    : budgetSummary.isOverBudget
                      ? `+${formatDurationMinutes(budgetSummary.overrunMinutes)}`
                      : formatDurationMinutes(budgetSummary.remainingMinutes, {
                          showZeroAsHours: true,
                        })}
                </div>
              </div>

              <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 p-3">
                <div className="text-[11px] text-zinc-500">Budget Used</div>
                <div className="mt-1 font-mono text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  {budgetSummary.usagePercent !== null ? `${budgetSummary.usagePercent}%` : '—'}
                </div>
                <div className="text-[10px] text-zinc-500 mt-0.5">
                  {budgetSummary.statusLabel}
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-950/40 p-3.5 space-y-2 text-xs">
              <div className="font-semibold text-zinc-700 dark:text-zinc-300">
                Effort Breakdown by Scope & Classification
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
                <div>
                  <span className="text-zinc-500">Original Scope:</span>{' '}
                  <strong className="font-mono text-zinc-900 dark:text-zinc-100">
                    {formatDurationMinutes(budgetSummary.originalScopeMinutes, {
                      showZeroAsHours: true,
                    })}
                  </strong>
                </div>
                <div>
                  <span className="text-zinc-500">Change Requests:</span>{' '}
                  <strong className="font-mono text-zinc-900 dark:text-zinc-100">
                    {formatDurationMinutes(budgetSummary.changeRequestMinutes, {
                      showZeroAsHours: true,
                    })}
                  </strong>
                </div>
                {budgetSummary.legacyUnattributedMinutes > 0 && (
                  <div>
                    <span className="text-zinc-500">Legacy Unattributed:</span>{' '}
                    <strong className="font-mono text-amber-600 dark:text-amber-400">
                      {formatDurationMinutes(budgetSummary.legacyUnattributedMinutes)}
                    </strong>
                  </div>
                )}
                <div>
                  <span className="text-zinc-500">Included:</span>{' '}
                  <strong className="font-mono text-zinc-900 dark:text-zinc-100">
                    {formatDurationMinutes(budgetSummary.includedMinutes, {
                      showZeroAsHours: true,
                    })}
                  </strong>
                </div>
                <div>
                  <span className="text-zinc-500">Additional Billable:</span>{' '}
                  <strong className="font-mono text-zinc-900 dark:text-zinc-100">
                    {formatDurationMinutes(budgetSummary.additionalBillableMinutes, {
                      showZeroAsHours: true,
                    })}
                  </strong>
                </div>
                <div>
                  <span className="text-zinc-500">Internal:</span>{' '}
                  <strong className="font-mono text-zinc-900 dark:text-zinc-100">
                    {formatDurationMinutes(budgetSummary.internalMinutes, {
                      showZeroAsHours: true,
                    })}
                  </strong>
                </div>
              </div>
            </div>

            {approvedChangeRequestsWithPendingBudget.length > 0 && (
              <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/5 p-3.5 space-y-2">
                <div className="text-xs font-semibold text-indigo-900 dark:text-indigo-200">
                  Approved Change Requests with Unapplied Effort Budget
                </div>
                {approvedChangeRequestsWithPendingBudget.map((cr) => {
                  const mins =
                    cr.approvedProposalSnapshot?.proposedAdditionalMinutes ??
                    cr.currentProposal?.proposedAdditionalMinutes ??
                    cr.proposedAdditionalMinutes ??
                    0;
                  return (
                    <div
                      key={cr.id}
                      className="flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <span className="text-zinc-700 dark:text-zinc-300">
                        <strong>{cr.requestNumber}</strong>: {cr.subject} (+
                        {formatDurationMinutes(mins)})
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onApplyChangeRequestBudget({
                            request: cr,
                            project: selectedProject,
                          })
                        }
                        className="rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-500"
                      >
                        Apply +{formatDurationMinutes(mins)} to Budget
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {budgetSummary.budgetHistory.length > 0 && (
              <div className="border-t border-zinc-200 dark:border-zinc-800 pt-3 space-y-1.5">
                <div className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5" />
                  Budget Revision History
                </div>
                <div className="space-y-1 max-h-28 overflow-y-auto text-[11px] text-zinc-500">
                  {[...budgetSummary.budgetHistory].reverse().map((rev) => (
                    <div key={rev.revisionNumber}>
                      <strong>Rev {rev.revisionNumber}</strong> (
                      {formatDurationMinutes(rev.previousEstimatedMinutes, {
                        emptyLabel: 'Not set',
                      })}{' '}
                      →{' '}
                      {formatDurationMinutes(rev.newEstimatedMinutes, {
                        emptyLabel: 'Not set',
                      })}
                      ): {rev.reason} — <span>{rev.actorName}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right card: Commercial Value, Effective Hourly Rate & Owner-Only Contribution */}
          <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-4">
            <div>
              <h4 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Commercial Value, Effective Rate & Cost Summary
              </h4>
              <p className="text-xs text-zinc-500">
                Agreed commercial value, billed charges, cash received, and effort metrics are kept
                strictly distinct.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 p-3">
                <div className="text-[11px] text-zinc-500">Agreed Project Fee</div>
                <div className="mt-1 font-mono text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  {formatMoneyMinor(
                    financialSummary.agreedOneTimeFeeMinor,
                    financialSummary.currency
                  )}
                </div>
              </div>
              <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 p-3">
                <div className="text-[11px] text-zinc-500">Charges Issued</div>
                <div className="mt-1 font-mono text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  {formatMoneyMinor(
                    financialSummary.chargesIssuedMinor,
                    financialSummary.currency
                  )}
                </div>
              </div>
              <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 p-3">
                <div className="text-[11px] text-zinc-500">Payments Received</div>
                <div className="mt-1 font-mono text-sm font-semibold text-emerald-600 dark:text-emerald-400">
                  {formatMoneyMinor(
                    financialSummary.paymentsReceivedMinor,
                    financialSummary.currency
                  )}
                </div>
              </div>
              <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 p-3">
                <div className="text-[11px] text-zinc-500">Outstanding</div>
                <div className="mt-1 font-mono text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  {formatMoneyMinor(
                    financialSummary.outstandingBalanceMinor,
                    financialSummary.currency
                  )}
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50 p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Effective Fee per Logged Hour
                </span>
                <span className="font-mono text-sm font-bold text-indigo-600 dark:text-indigo-400">
                  {financialSummary.effectiveFeePerHourMinor !== null
                    ? `${formatMoneyMinor(
                        financialSummary.effectiveFeePerHourMinor,
                        financialSummary.currency
                      )} / hr`
                    : 'Not available'}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-zinc-500">
                {financialSummary.effectiveFeePerHourMinor !== null
                  ? financialSummary.effectiveFeeBasisNote
                  : financialSummary.effectiveFeeUnavailableReason}
              </p>
            </div>

            {isOwner && financialSummary.ownerContribution && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    <Lock className="w-3.5 h-3.5 text-amber-500" />
                    Owner-Only Internal Cost & Estimated Contribution
                  </div>
                  {financialSummary.ownerContribution.isIncompleteCost && (
                    <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-amber-500/20 text-amber-800 dark:text-amber-300">
                      Incomplete cost coverage
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-3 text-xs">
                  <div>
                    <div className="text-[11px] text-zinc-500">Known Labor Cost</div>
                    <div className="font-mono font-semibold text-zinc-900 dark:text-zinc-100">
                      {formatMoneyMinor(
                        financialSummary.ownerContribution.knownLaborCostMinor,
                        financialSummary.currency
                      )}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-zinc-500">Direct Expenses</div>
                    <div className="font-mono font-semibold text-zinc-900 dark:text-zinc-100">
                      {formatMoneyMinor(
                        financialSummary.ownerContribution.attributableDirectExpenseMinor,
                        financialSummary.currency
                      )}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-zinc-500">Estimated Contribution</div>
                    <div className="font-mono font-semibold text-zinc-900 dark:text-zinc-100">
                      {financialSummary.ownerContribution.estimatedContributionMinor !== null
                        ? formatMoneyMinor(
                            financialSummary.ownerContribution.estimatedContributionMinor,
                            financialSummary.currency
                          )
                        : '—'}
                    </div>
                  </div>
                </div>

                <ul className="space-y-1 text-[11px] text-zinc-600 dark:text-zinc-400 list-disc pl-4">
                  {financialSummary.ownerContribution.disclosures.map((d, idx) => (
                    <li key={idx}>{d}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Time Entries Table & Filters */}
      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h4 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Logged Time Entries {selectedProject ? `— ${selectedProject.name}` : ''}
            </h4>
            <p className="text-xs text-zinc-500">
              {filteredEntries.length} entry(s) matching current filters
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={personFilter}
              onChange={(e) => setPersonFilter(e.target.value)}
              className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2.5 py-1.5 text-xs"
            >
              <option value="all">All contributors</option>
              {workspaceMembers.map((m) => (
                <option key={m.userId} value={m.userId}>
                  {m.displayName || m.email}
                </option>
              ))}
            </select>

            <select
              value={classificationFilter}
              onChange={(e) => setClassificationFilter(e.target.value)}
              className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2.5 py-1.5 text-xs"
            >
              <option value="all">All classifications</option>
              <option value="included">Included</option>
              <option value="additional_billable">Additional billable</option>
              <option value="internal">Internal</option>
            </select>

            <input
              type="date"
              value={dateFromFilter}
              onChange={(e) => setDateFromFilter(e.target.value)}
              className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2.5 py-1.5 text-xs"
              title="From date"
            />
            <input
              type="date"
              value={dateToFilter}
              onChange={(e) => setDateToFilter(e.target.value)}
              className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2.5 py-1.5 text-xs"
              title="To date"
            />

            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          </div>
        </div>

        {filteredEntries.length === 0 ? (
          <div className="rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800 p-8 text-center text-xs text-zinc-500">
            No structured time entries recorded for this selection yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-200 dark:border-zinc-800 text-zinc-500">
                  <th className="py-2 pr-3 font-medium">Date</th>
                  <th className="py-2 pr-3 font-medium">Person</th>
                  <th className="py-2 pr-3 font-medium">Duration</th>
                  <th className="py-2 pr-3 font-medium">Context</th>
                  <th className="py-2 pr-3 font-medium">Classification</th>
                  <th className="py-2 pr-3 font-medium">Description</th>
                  {isOwner && <th className="py-2 pr-3 font-medium">Labor Cost (Owner)</th>}
                  <th className="py-2 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
                {filteredEntries.map((entry) => {
                  const taskObj = entry.taskId
                    ? tasks.find((t) => t.id === entry.taskId)
                    : undefined;
                  const reqObj =
                    entry.requestId || entry.changeRequestId
                      ? requests.find(
                          (r) => r.id === (entry.requestId || entry.changeRequestId)
                        )
                      : undefined;
                  const srvObj = entry.serviceId
                    ? services.find((s) => s.id === entry.serviceId)
                    : undefined;
                  const snap = isOwner ? costSnapshots[entry.id] : undefined;

                  return (
                    <tr key={entry.id} className="hover:bg-zinc-50/60 dark:hover:bg-zinc-800/30">
                      <td className="py-2.5 pr-3 font-mono whitespace-nowrap">
                        {formatDateByPreference(entry.workDate, dateFormat)}
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap font-medium text-zinc-900 dark:text-zinc-100">
                        {entry.userDisplayName}
                      </td>
                      <td className="py-2.5 pr-3 font-mono font-semibold text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                        {formatDurationMinutes(entry.durationMinutes)}
                      </td>
                      <td className="py-2.5 pr-3 text-zinc-600 dark:text-zinc-400">
                        <div className="flex flex-wrap gap-1">
                          {taskObj && (
                            <span className="rounded bg-zinc-100 dark:bg-zinc-800 px-1.5 py-0.5 text-[11px]">
                              Task: {taskObj.title}
                            </span>
                          )}
                          {reqObj && (
                            <span className="rounded bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 px-1.5 py-0.5 text-[11px]">
                              {reqObj.requestNumber}
                            </span>
                          )}
                          {srvObj && (
                            <span className="rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 px-1.5 py-0.5 text-[11px]">
                              {srvObj.name}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        <span className="rounded-md bg-zinc-100 dark:bg-zinc-800 px-2 py-0.5 text-[11px] font-medium">
                          {formatTimeEntryClassificationLabel(entry.classification)}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 text-zinc-700 dark:text-zinc-300 max-w-xs truncate">
                        {entry.description}
                        {(entry.revisionNumber || 1) > 1 && (
                          <span className="ml-1.5 text-[10px] text-zinc-400">
                            (Rev {entry.revisionNumber})
                          </span>
                        )}
                      </td>
                      {isOwner && (
                        <td className="py-2.5 pr-3 font-mono whitespace-nowrap text-zinc-700 dark:text-zinc-300">
                          {snap && snap.laborCostMinor !== null
                            ? formatMoneyMinor(snap.laborCostMinor, snap.currency)
                            : 'Missing rate'}
                        </td>
                      )}
                      <td className="py-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              if (onEditTimeEntry) {
                                onEditTimeEntry(entry);
                              } else {
                                onOpenLogTime({
                                  mode: 'edit',
                                  existingEntry: entry,
                                });
                              }
                            }}
                            className="p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                            title="Edit / Correct Time Entry"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteTimeEntry(entry)}
                            className="p-1 text-zinc-400 hover:text-rose-600"
                            title="Delete Time Entry"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Edit Project Budget Modal */}
      {editingBudgetProject && (
        <div className="fixed inset-0 overflow-y-auto overscroll-contain z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full my-auto max-w-md rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                Effort Budget — {editingBudgetProject.name}
              </h3>
              <button
                type="button"
                onClick={() => setEditingBudgetProject(null)}
                className="text-zinc-400 hover:text-zinc-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {budgetError && (
              <div className="mb-4 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-300">
                {budgetError}
              </div>
            )}

            <form onSubmit={handleSaveBudget} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                    Estimated Hours (leave blank for Not set)
                  </label>
                  <input
                    type="number"
                    min="0"
                    placeholder="e.g. 40"
                    value={budgetHoursInput}
                    onChange={(e) => setBudgetHoursInput(e.target.value)}
                    className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                    Estimated Minutes
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="59"
                    value={budgetMinutesInput}
                    onChange={(e) => setBudgetMinutesInput(e.target.value)}
                    className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                    Warning Threshold (%)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    value={warningThresholdInput}
                    onChange={(e) => setWarningThresholdInput(e.target.value)}
                    className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                    Baseline Date
                  </label>
                  <input
                    type="date"
                    value={baselineDateInput}
                    onChange={(e) => setBaselineDateInput(e.target.value)}
                    className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                  Revision Note / Reason
                </label>
                <input
                  type="text"
                  value={budgetReasonInput}
                  onChange={(e) => setBudgetReasonInput(e.target.value)}
                  placeholder="Initial scope baseline or approved revision reason..."
                  className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm"
                />
              </div>

              {editingBudgetProject.budgetBaselineMinutes !== null &&
                editingBudgetProject.budgetBaselineMinutes !== undefined && (
                  <label className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400">
                    <input
                      type="checkbox"
                      checked={resetBaselineInput}
                      onChange={(e) => setResetBaselineInput(e.target.checked)}
                    />
                    Also replace original baseline hours (
                    {formatDurationMinutes(editingBudgetProject.budgetBaselineMinutes)})
                  </label>
                )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingBudgetProject(null)}
                  className="rounded-lg border border-zinc-300 dark:border-zinc-700 px-3.5 py-2 text-xs font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={budgetBusy}
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
                >
                  {budgetBusy ? 'Saving...' : 'Save Budget'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 4. Service Details → Time & Coverage Modal / Panel
// ============================================================================

export function ServiceTimeAndCoverageModal(props: {
  service: Service | null;
  onClose: () => void;
  clientName?: string;
  renewals?: RenewalRecord[];
  charges?: Charge[];
  timeEntries?: TimeEntry[];
  requests?: SupportRequest[];
  requestInternals?: Record<string, SupportRequestInternal>;
  tasks?: Task[];
  expenses?: Expense[];
  schedules?: RecurringExpenseSchedule[];
  websites?: Website[];
  services?: Service[];
  isOwner?: boolean;
  dateFormat?: DateFormatPreference;
  costRates?: MemberCostRate[];
  costSnapshots?: Record<string, TimeEntryCostSnapshot>;
  onOpenLogTime: (prefill: TimeEntryModalPrefill) => void;
  onEditTimeEntry?: (entry: TimeEntry) => void;
  onUpdateAllowance?: (params: {
    service: Service;
    includedMinutesPerPeriod: number | null;
  }) => Promise<void>;
}) {
  const wsCtx = useWorkspace();
  const { service, onClose, onOpenLogTime } = props;
  const clientName =
    props.clientName ??
    (service
      ? wsCtx.clients.find((c) => c.id === service.clientId)?.name || service.clientId
      : '');
  const renewals = props.renewals ?? wsCtx.renewals;
  const charges = props.charges ?? wsCtx.charges;
  const timeEntries = props.timeEntries ?? wsCtx.timeEntries;
  const requests = props.requests ?? wsCtx.supportRequests;
  const requestInternals = props.requestInternals ?? wsCtx.supportRequestInternalMap;
  const tasks = props.tasks ?? wsCtx.tasks;
  const expenses = props.expenses ?? wsCtx.expenses;
  const schedules = props.schedules ?? wsCtx.recurringExpenseSchedules;
  const websites = props.websites ?? wsCtx.websites;
  const services = props.services ?? wsCtx.services;
  const isOwner = props.isOwner ?? wsCtx.isOwner;
  const dateFormat =
    props.dateFormat ?? wsCtx.activeWorkspace?.dateFormat ?? 'DD/MM/YYYY';
  const costRates = props.costRates ?? wsCtx.memberCostRates;
  const costSnapshots = props.costSnapshots ?? wsCtx.timeEntryCostSnapshots;

  const actorUid = wsCtx.user?.uid || '';
  const actorName =
    wsCtx.profile?.displayName || wsCtx.user?.displayName || 'Studio Member';

  const onUpdateAllowance =
    props.onUpdateAllowance ??
    (async (p) => {
      if (!wsCtx.activeWorkspaceId || !actorUid) return;
      await updateServiceAllowanceRecord({
        workspaceId: wsCtx.activeWorkspaceId,
        service: p.service,
        includedMinutesPerPeriod: p.includedMinutesPerPeriod,
        actorUid,
        actorName,
      });
    });

  const [selectedPeriodKey, setSelectedPeriodKey] = useState<string>('');
  const [allowanceMode, setAllowanceMode] = useState<'not_configured' | 'zero' | 'custom'>(
    'not_configured'
  );
  const [allowanceHours, setAllowanceHours] = useState('2');
  const [allowanceMinutes, setAllowanceMinutes] = useState('0');
  const [savingAllowance, setSavingAllowance] = useState(false);

  useEffect(() => {
    if (!service) return;
    setSelectedPeriodKey('');
    if (
      service.includedMinutesPerPeriod === null ||
      service.includedMinutesPerPeriod === undefined
    ) {
      setAllowanceMode('not_configured');
      setAllowanceHours('2');
      setAllowanceMinutes('0');
    } else if (service.includedMinutesPerPeriod === 0) {
      setAllowanceMode('zero');
      setAllowanceHours('0');
      setAllowanceMinutes('0');
    } else {
      setAllowanceMode('custom');
      setAllowanceHours(String(Math.floor(service.includedMinutesPerPeriod / 60)));
      setAllowanceMinutes(String(service.includedMinutesPerPeriod % 60));
    }
  }, [service]);

  if (!service) return null;

  const effortSummary = computeServiceEffortSummary({
    service,
    renewals,
    timeEntries,
    requests,
    requestInternals,
    tasks,
    selectedPeriodKey: selectedPeriodKey || undefined,
  });

  const financialSummary = computeServiceFinancialEffortSummary({
    service,
    effortSummary,
    charges,
    timeEntries,
    includeOwnerCosts: isOwner,
    costSnapshots,
    costRates,
    expenses,
    schedules,
    websites,
    services,
  });

  const handleSaveAllowance = async (e: React.FormEvent) => {
    e.preventDefault();
    let nextAllowance: number | null = null;
    if (allowanceMode === 'zero') {
      nextAllowance = 0;
    } else if (allowanceMode === 'custom') {
      const parsed = parseDurationInputToMinutes(
        { hours: allowanceHours, minutes: allowanceMinutes },
        { allowZero: true, maxMinutes: 100000 }
      );
      if (!parsed.valid) return;
      nextAllowance = parsed.minutes;
    }
    setSavingAllowance(true);
    try {
      await onUpdateAllowance({
        service,
        includedMinutesPerPeriod: nextAllowance,
      });
    } finally {
      setSavingAllowance(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 overflow-y-auto">
      <div className="w-full max-w-3xl rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 shadow-2xl my-8 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Clock className="w-5 h-5 text-indigo-500" />
              <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                Time & Coverage — {service.name}
              </h3>
            </div>
            <p className="text-xs text-zinc-500 mt-0.5">
              {clientName} •{' '}
              {effortSummary.isRecurring
                ? `Recurring (${service.billingInterval})`
                : 'One-time service'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                onOpenLogTime({
                  mode: 'timer',
                  clientId: service.clientId,
                  projectId: service.projectId || '',
                  serviceId: service.id,
                  servicePeriodKey: effortSummary.selectedPeriod?.periodKey || '',
                })
              }
              className="inline-flex items-center gap-1 rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-1.5 text-xs font-medium text-indigo-700 dark:text-indigo-300"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              Start Timer
            </button>
            <button
              type="button"
              onClick={() =>
                onOpenLogTime({
                  mode: 'log',
                  clientId: service.clientId,
                  projectId: service.projectId || '',
                  serviceId: service.id,
                  servicePeriodKey: effortSummary.selectedPeriod?.periodKey || '',
                })
              }
              className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
            >
              <Plus className="w-3.5 h-3.5" />
              Log Time
            </button>
            <button
              type="button"
              onClick={onClose}
              className="text-zinc-400 hover:text-zinc-600 p-1"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Recurring Period Selector & Allowance Config */}
        {effortSummary.isRecurring && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50 p-4">
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Coverage Period
              </label>
              <select
                value={
                  selectedPeriodKey || effortSummary.selectedPeriod?.periodKey || ''
                }
                onChange={(e) => setSelectedPeriodKey(e.target.value)}
                className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-xs"
              >
                {effortSummary.periods.map((p) => (
                  <option key={p.periodKey} value={p.periodKey}>
                    {p.label}
                  </option>
                ))}
              </select>
              <div className="text-[11px] text-zinc-500">
                Period allowance snapshot:{' '}
                <strong className="text-zinc-800 dark:text-zinc-200">
                  {effortSummary.allowanceLabel}
                </strong>
              </div>
            </div>

            <form onSubmit={handleSaveAllowance} className="space-y-2">
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Included Support Allowance per Period
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={allowanceMode}
                  onChange={(e) =>
                    setAllowanceMode(
                      e.target.value as 'not_configured' | 'zero' | 'custom'
                    )
                  }
                  className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 py-1.5 text-xs"
                >
                  <option value="not_configured">No allowance configured</option>
                  <option value="zero">0h included (all support billable)</option>
                  <option value="custom">Custom included hours</option>
                </select>
                {allowanceMode === 'custom' && (
                  <>
                    <input
                      type="number"
                      min="0"
                      value={allowanceHours}
                      onChange={(e) => setAllowanceHours(e.target.value)}
                      className="w-16 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 py-1.5 text-xs"
                      title="Hours"
                    />
                    <span className="text-xs text-zinc-500">h</span>
                    <input
                      type="number"
                      min="0"
                      max="59"
                      value={allowanceMinutes}
                      onChange={(e) => setAllowanceMinutes(e.target.value)}
                      className="w-16 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 py-1.5 text-xs"
                      title="Minutes"
                    />
                    <span className="text-xs text-zinc-500">m</span>
                  </>
                )}
                <button
                  type="submit"
                  disabled={savingAllowance}
                  className="rounded-lg bg-zinc-900 dark:bg-zinc-100 px-3 py-1.5 text-xs font-medium text-white dark:text-zinc-900"
                >
                  {savingAllowance ? 'Saving...' : 'Save Allowance'}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Effort & Allowance Metrics */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-3">
            <div className="text-[11px] text-zinc-500">Total Logged</div>
            <div className="mt-1 font-mono text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              {formatDurationMinutes(effortSummary.totalLoggedMinutes, {
                showZeroAsHours: true,
              })}
            </div>
          </div>

          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-3">
            <div className="text-[11px] text-zinc-500">Included Consumed</div>
            <div className="mt-1 font-mono text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              {formatDurationMinutes(effortSummary.includedLoggedMinutes, {
                showZeroAsHours: true,
              })}
            </div>
          </div>

          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-3">
            <div className="text-[11px] text-zinc-500">Additional Billable</div>
            <div className="mt-1 font-mono text-sm font-semibold text-indigo-600 dark:text-indigo-400">
              {formatDurationMinutes(effortSummary.additionalBillableMinutes, {
                showZeroAsHours: true,
              })}
            </div>
          </div>

          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-3">
            <div className="text-[11px] text-zinc-500">
              {effortSummary.overrunMinutes && effortSummary.overrunMinutes > 0
                ? 'Allowance Overrun'
                : 'Remaining Included'}
            </div>
            <div
              className={`mt-1 font-mono text-sm font-semibold ${
                effortSummary.overrunMinutes && effortSummary.overrunMinutes > 0
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-zinc-900 dark:text-zinc-100'
              }`}
            >
              {effortSummary.allowanceState === 'not_configured' ||
              effortSummary.allowanceState === 'not_applicable'
                ? '—'
                : effortSummary.overrunMinutes && effortSummary.overrunMinutes > 0
                  ? `+${formatDurationMinutes(effortSummary.overrunMinutes)}`
                  : formatDurationMinutes(effortSummary.remainingIncludedMinutes, {
                      showZeroAsHours: true,
                    })}
            </div>
          </div>
        </div>

        {/* Commercial & Effective Rate Summary */}
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div>
              <span className="text-zinc-500">
                {effortSummary.isRecurring ? 'Period Fee:' : 'Service Fee:'}
              </span>{' '}
              <strong className="font-mono text-zinc-900 dark:text-zinc-100">
                {formatMoneyMinor(financialSummary.periodFeeMinor, financialSummary.currency)}
              </strong>
              <span className="mx-2 text-zinc-300 dark:text-zinc-700">|</span>
              <span className="text-zinc-500">Effective Fee / Logged Hour:</span>{' '}
              <strong className="font-mono text-indigo-600 dark:text-indigo-400">
                {financialSummary.effectiveFeePerHourMinor !== null
                  ? `${formatMoneyMinor(
                      financialSummary.effectiveFeePerHourMinor,
                      financialSummary.currency
                    )} / hr`
                  : 'Not available'}
              </strong>
            </div>
          </div>

          {isOwner && financialSummary.ownerContribution && (
            <div className="border-t border-zinc-200 dark:border-zinc-800 pt-3 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-amber-700 dark:text-amber-300">
                <Lock className="w-3.5 h-3.5" />
                Owner Contribution:
                <span className="font-mono">
                  {financialSummary.ownerContribution.estimatedContributionMinor !== null
                    ? formatMoneyMinor(
                        financialSummary.ownerContribution.estimatedContributionMinor,
                        financialSummary.currency
                      )
                    : '—'}
                </span>
              </div>
              <div className="text-[11px] text-zinc-500">
                Known Labor:{' '}
                <strong className="font-mono">
                  {formatMoneyMinor(
                    financialSummary.ownerContribution.knownLaborCostMinor,
                    financialSummary.currency
                  )}
                </strong>{' '}
                • Direct Cost:{' '}
                <strong className="font-mono">
                  {formatMoneyMinor(
                    financialSummary.ownerContribution.attributableDirectExpenseMinor,
                    financialSummary.currency
                  )}
                </strong>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 5. Owner-Only Internal Labor Cost Rates Section (Settings)
// ============================================================================

export function OwnerMemberCostRatesSection(props?: {
  isOwner?: boolean;
  workspaceCurrency?: CurrencyCode;
  dateFormat?: DateFormatPreference;
  workspaceMembers?: WorkspaceMember[];
  memberCostRates?: MemberCostRate[];
  onSaveRate?: (params: {
    existingRate?: MemberCostRate | null;
    userId: string;
    userDisplayName: string;
    userEmail: string;
    hourlyCostMinor: number;
    currency: CurrencyCode;
    effectiveFrom: string;
    effectiveTo: string;
    notes: string;
  }) => Promise<void>;
  onDeleteRate?: (rateId: string) => Promise<void>;
}) {
  const wsCtx = useWorkspace();
  const isOwner = props?.isOwner ?? wsCtx.isOwner;
  const workspaceCurrency =
    props?.workspaceCurrency ?? wsCtx.activeWorkspace?.defaultCurrency ?? 'EUR';
  const dateFormat =
    props?.dateFormat ?? wsCtx.activeWorkspace?.dateFormat ?? 'DD/MM/YYYY';
  const workspaceMembers = props?.workspaceMembers ?? wsCtx.workspaceMembers;
  const memberCostRates = props?.memberCostRates ?? wsCtx.memberCostRates;

  const actorUid = wsCtx.user?.uid || '';
  const actorName =
    wsCtx.profile?.displayName || wsCtx.user?.displayName || 'Studio Member';

  const onSaveRate =
    props?.onSaveRate ??
    (async (p) => {
      if (!wsCtx.activeWorkspaceId || !actorUid) return;
      await saveMemberCostRateRecord({
        workspaceId: wsCtx.activeWorkspaceId,
        existingRate: p.existingRate,
        userId: p.userId,
        userDisplayName: p.userDisplayName,
        userEmail: p.userEmail,
        hourlyCostMinor: p.hourlyCostMinor,
        currency: p.currency,
        effectiveFrom: p.effectiveFrom,
        effectiveTo: p.effectiveTo,
        notes: p.notes,
        actorUid,
        actorName,
      });
    });

  const onDeleteRate =
    props?.onDeleteRate ??
    (async (rateId: string) => {
      if (!wsCtx.activeWorkspaceId) return;
      await deleteMemberCostRateRecord({
        workspaceId: wsCtx.activeWorkspaceId,
        rateId,
      });
    });

  const [selectedUserId, setSelectedUserId] = useState(
    workspaceMembers[0]?.userId || ''
  );
  const [hourlyRateInput, setHourlyRateInput] = useState('');
  const [effectiveFromInput, setEffectiveFromInput] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [effectiveToInput, setEffectiveToInput] = useState('');
  const [notesInput, setNotesInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOwner) return null;

  const handleAddRate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const member = workspaceMembers.find((m) => m.userId === selectedUserId);
    if (!member) {
      setError('Select a studio team member.');
      return;
    }
    if (!hourlyRateInput.trim()) {
      setError('Enter an hourly cost rate.');
      return;
    }
    const hourlyCostMinor = parseAmountToMinor(hourlyRateInput);
    if (hourlyCostMinor < 0) {
      setError('Hourly cost rate cannot be negative.');
      return;
    }
    setBusy(true);
    try {
      await onSaveRate({
        userId: member.userId,
        userDisplayName: member.displayName || member.email,
        userEmail: member.email || '',
        hourlyCostMinor,
        currency: workspaceCurrency,
        effectiveFrom: effectiveFromInput,
        effectiveTo: effectiveToInput,
        notes: notesInput,
      });
      setHourlyRateInput('');
      setNotesInput('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save member cost rate.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-amber-500" />
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Internal Team Labor Cost Rates (Owner Only)
            </h3>
          </div>
          <p className="text-xs text-zinc-500 mt-0.5">
            Used strictly for Owner-only project and service contribution estimates. Operational
            team members and clients never have access to these rates.
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-300">
          {error}
        </div>
      )}

      <form
        onSubmit={handleAddRate}
        className="grid grid-cols-1 sm:grid-cols-5 gap-3 items-end rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-950/40 p-3.5"
      >
        <div>
          <label className="block text-[11px] font-medium text-zinc-500 mb-1">
            Team Member
          </label>
          <select
            value={selectedUserId}
            onChange={(e) => setSelectedUserId(e.target.value)}
            className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 py-1.5 text-xs"
          >
            {workspaceMembers.map((m) => (
              <option key={m.userId} value={m.userId}>
                {m.displayName || m.email}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-medium text-zinc-500 mb-1">
            Hourly Cost ({workspaceCurrency})
          </label>
          <input
            type="text"
            value={hourlyRateInput}
            onChange={(e) => setHourlyRateInput(e.target.value)}
            placeholder="e.g. 45.00"
            className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 py-1.5 text-xs"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-zinc-500 mb-1">
            Effective From
          </label>
          <input
            type="date"
            value={effectiveFromInput}
            onChange={(e) => setEffectiveFromInput(e.target.value)}
            className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 py-1.5 text-xs"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-zinc-500 mb-1">
            Notes (optional)
          </label>
          <input
            type="text"
            value={notesInput}
            onChange={(e) => setNotesInput(e.target.value)}
            placeholder="e.g. 2026 rate"
            className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 py-1.5 text-xs"
          />
        </div>
        <div>
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            {busy ? 'Saving...' : 'Add Cost Rate'}
          </button>
        </div>
      </form>

      {memberCostRates.length === 0 ? (
        <div className="text-xs text-zinc-500 py-2">
          No internal labor cost rates configured yet. Time entries without a matching rate are
          reported as unknown cost (never $0).
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-zinc-200 dark:border-zinc-800 text-zinc-500">
                <th className="py-2 pr-3 font-medium">Member</th>
                <th className="py-2 pr-3 font-medium">Hourly Cost Rate</th>
                <th className="py-2 pr-3 font-medium">Effective From</th>
                <th className="py-2 pr-3 font-medium">Notes</th>
                <th className="py-2 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
              {memberCostRates.map((rate) => (
                <tr key={rate.id}>
                  <td className="py-2 pr-3 font-medium text-zinc-900 dark:text-zinc-100">
                    {rate.userDisplayName}
                  </td>
                  <td className="py-2 pr-3 font-mono font-semibold text-zinc-900 dark:text-zinc-100">
                    {formatMoneyMinor(rate.hourlyCostMinor, rate.currency)} / hr
                  </td>
                  <td className="py-2 pr-3 font-mono">
                    {formatDateByPreference(rate.effectiveFrom, dateFormat)}
                  </td>
                  <td className="py-2 pr-3 text-zinc-500">{rate.notes || '—'}</td>
                  <td className="py-2 text-right">
                    <button
                      type="button"
                      onClick={() => onDeleteRate(rate.id)}
                      className="p-1 text-zinc-400 hover:text-rose-600"
                      title="Delete Rate"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
