import React, { useMemo, useState } from 'react';
import {
  CheckSquare,
  Clock,
  CreditCard,
  Edit3,
  ExternalLink,
  Globe,
  KeyRound,
  Play,
  Plus,
  Receipt,
  Shield,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import {
  computeProjectBudgetSummary,
  deriveChangeRequestBillingSummary,
  formatAssetTypeLabel,
  formatChangeWorkflowLabel,
  formatDurationMinutes,
  formatMoneyMinor,
  formatScheduleImpactLabel,
  formatScopeAssessmentLabel,
  formatWorkspaceDate,
  getWorkspaceTodayISO,
  isSharedCostRecord,
  resolveAssetType,
  resolveChangeWorkflowState,
  resolveRequestType,
  resolveTaskTimeBreakdown,
} from '../domain/businessLogic';
import { Switch } from './Switch';
import {
  AssetType,
  Charge,
  Client,
  Expense,
  PortalProjectClientAction,
  PortalProjectMilestone,
  PortalProjectProjection,
  Project,
  ProjectStatus,
  RecurringExpenseSchedule,
  Service,
  Task,
  TaskBillingClassification,
  TaskStatus,
  TimeEntry,
  Website,
  Workspace,
} from '../types/domain';
import {
  ProjectStatusLabel,
  TaskPriorityLabel,
  TaskStatusLabel,
  WebsiteStatusLabel,
} from './StatusIndicators';
import { useWorkspace } from '../context/WorkspaceContext';
import {
  savePublishedPortalProjectRecord,
  startWorkspaceTimerRecord,
} from '../services/workspaceRepository';
import { ProjectTimeAndBudgetPanel } from './TimeTrackingComponents';

// 1. Projects View
export function ProjectsView({
  workspace,
  clients,
  projects,
  websites,
  charges,
  services,
  onOpenNewProject,
  onOpenEditProject,
  onToggleChecklistItem,
  onCreateInitialCharge,
  onChangeProjectStatus,
  onSelectClient,
  onCreateChangeRequestForProject,
  onOpenSupportRequest,
  onOpenLogTime,
  onEditTimeEntry,
}: {
  workspace: Workspace;
  clients: Client[];
  projects: Project[];
  websites: Website[];
  charges: Charge[];
  services: Service[];
  onOpenNewProject: () => void;
  onOpenEditProject: (project: Project) => void;
  onToggleChecklistItem: (project: Project, itemId: string) => Promise<void>;
  onCreateInitialCharge: (project: Project) => Promise<void>;
  onChangeProjectStatus: (project: Project, newStatus: ProjectStatus) => Promise<void>;
  onSelectClient: (clientId: string) => void;
  onCreateChangeRequestForProject?: (projectId: string) => void;
  onOpenSupportRequest?: (requestId: string) => void;
  onOpenLogTime?: (prefill: {
    clientId?: string;
    projectId?: string;
    taskId?: string;
    requestId?: string;
    changeRequestId?: string;
    serviceId?: string;
  }) => void;
  onEditTimeEntry?: (entry: TimeEntry) => void;
}) {
  const {
    activeWorkspaceId,
    user,
    profile,
    portalProjects,
    supportRequests,
    supportRequestInternalMap,
    quotes,
    tasks,
    timeEntries,
  } = useWorkspace();
  const [projectsSubView, setProjectsSubView] = useState<'delivery' | 'time_budget'>('delivery');
  const [selectedTimeBudgetProjectId, setSelectedTimeBudgetProjectId] = useState<string | null>(
    null
  );
  const [portalPublishProject, setPortalPublishProject] = useState<Project | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [expandedProjectId, setExpandedProjectId] = useState<string | null>(
    projects[0]?.id || null
  );
  const [expandedChangesProjectId, setExpandedChangesProjectId] = useState<string | null>(
    projects[0]?.id || null
  );
  const [busyProjectId, setBusyProjectId] = useState<string | null>(null);

  const clientMap = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);
  const websiteMap = useMemo(() => new Map(websites.map((w) => [w.id, w])), [websites]);

  const filteredProjects = useMemo(() => {
    if (statusFilter === 'all') return projects;
    return projects.filter((p) => p.status === statusFilter);
  }, [projects, statusFilter]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="yille-page-title text-[#111114] dark:text-[#F5F5F7]">Projects</h2>
          <p className="text-xs text-zinc-600 dark:text-zinc-400">
            Track project delivery, checklists, scope changes, effort budgets, and one-time studio
            fees.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <div
            className="flex items-center gap-1 p-1 rounded-xl liquid-glass-control max-w-full overflow-x-auto scrollbar-none"
            role="tablist"
            aria-label="Projects sub-views"
          >
            <button
              type="button"
              role="tab"
              aria-selected={projectsSubView === 'delivery'}
              onClick={() => setProjectsSubView('delivery')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap shrink-0 ${
                projectsSubView === 'delivery'
                  ? 'bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-[#111114] dark:hover:text-[#F5F5F7]'
              }`}
            >
              Project Delivery ({projects.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={projectsSubView === 'time_budget'}
              onClick={() => setProjectsSubView('time_budget')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap shrink-0 ${
                projectsSubView === 'time_budget'
                  ? 'bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-[#111114] dark:hover:text-[#F5F5F7]'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>Time &amp; Budget</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenNewProject}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg yille-btn-primary whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Project</span>
          </button>
        </div>
      </div>

      {projectsSubView === 'time_budget' ? (
        <ProjectTimeAndBudgetPanel
          initialProjectId={selectedTimeBudgetProjectId}
          onOpenLogTime={(prefill) => onOpenLogTime && onOpenLogTime(prefill)}
          onEditTimeEntry={(entry) => onEditTimeEntry && onEditTimeEntry(entry)}
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl liquid-glass-control">
              {[
                { id: 'all', label: 'All Projects' },
                { id: 'planned', label: 'Planned' },
                { id: 'in_progress', label: 'In Progress' },
                { id: 'awaiting_client', label: 'Awaiting Client' },
                { id: 'ready_for_review', label: 'Ready for Review' },
                { id: 'completed', label: 'Completed' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap shrink-0 ${
                    statusFilter === tab.id
                      ? 'bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] shadow-xs'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-[#111114] dark:hover:text-[#F5F5F7]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

      {projects.length === 0 ? (
        <div className="rounded-xl yille-solid-card p-10 text-center space-y-3">
          <p className="text-sm font-medium text-[#111114] dark:text-[#F5F5F7]">
            No projects yet.
          </p>
          <p className="text-xs text-zinc-600 dark:text-zinc-400">
            Create a project to track one-time studio fees, target delivery dates, and checklists.
          </p>
          <button
            type="button"
            onClick={onOpenNewProject}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg yille-btn-primary"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create project</span>
          </button>
        </div>
      ) : filteredProjects.length === 0 ? (
        <div className="rounded-xl yille-solid-card p-10 text-center space-y-2">
          <p className="text-sm font-medium text-[#111114] dark:text-[#F5F5F7]">
            {statusFilter === 'awaiting_client'
              ? 'No projects awaiting client input.'
              : 'No projects match the current filter.'}
          </p>
          <p className="text-xs text-zinc-600 dark:text-zinc-400">
            Select “All Projects” above to view all studio projects.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredProjects.map((project) => {
            const client = clientMap.get(project.clientId);
            const website = project.websiteId ? websiteMap.get(project.websiteId) : undefined;
            const existingInitialCharge = charges.find(
              (c) =>
                !c.isVoid &&
                (c.id === project.initialChargeId ||
                  c.id === `chg_init_${project.id}` ||
                  (c.sourceType === 'project' && c.sourceId === project.id))
            );
            const completedCount = project.checklist.filter((c) => c.completed).length;
            const isExpanded = expandedProjectId === project.id;
            const isChangesExpanded = expandedChangesProjectId === project.id;
            const projectChangeRequests = (supportRequests || []).filter(
              (r) =>
                resolveRequestType(r) === 'change_request' && r.projectId === project.id
            );
            const projectBudgetSummary = computeProjectBudgetSummary({
              project,
              timeEntries,
              tasks,
              requests: supportRequests,
              internalMap: supportRequestInternalMap,
            });

            return (
              <div
                key={project.id}
                className="rounded-xl yille-solid-card overflow-hidden"
              >
                <div className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h3 className="text-base font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
                        {project.name}
                      </h3>
                      <ProjectStatusLabel status={project.status} />
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedTimeBudgetProjectId(project.id);
                          setProjectsSubView('time_budget');
                        }}
                        className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded font-mono transition-colors ${
                          projectBudgetSummary.status === 'over_budget'
                            ? 'bg-red-50 text-red-700 border border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-900'
                            : projectBudgetSummary.status === 'warning'
                            ? 'bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-900'
                            : 'bg-zinc-100 text-zinc-700 border border-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700'
                        }`}
                        title="Open Project Time & Budget"
                      >
                        <Clock className="w-3 h-3" />
                        <span>
                          {projectBudgetSummary.hasBudget
                            ? `${formatDurationMinutes(
                                projectBudgetSummary.actualTotalMinutes
                              )} / ${formatDurationMinutes(
                                projectBudgetSummary.estimatedMinutes || 0
                              )} (${projectBudgetSummary.percentUsed}%)`
                            : `${formatDurationMinutes(
                                projectBudgetSummary.actualTotalMinutes
                              )} logged · Budget: Not set`}
                        </span>
                      </button>
                      {project.isDemo && (
                        <span className="text-xs font-mono text-zinc-500 dark:text-zinc-400">
                          [DEMO]
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-600 dark:text-zinc-400">
                      <button
                        type="button"
                        onClick={() => client && onSelectClient(client.id)}
                        className="font-medium text-zinc-800 dark:text-zinc-300 hover:underline"
                      >
                        {client?.name || 'Client'}
                      </button>
                      <span>·</span>
                      <span className="capitalize">{project.projectType}</span>
                      <span>·</span>
                      <span className="tabular-nums">
                        Start {formatWorkspaceDate(project.startDate, workspace.dateFormat)} →
                        Target {formatWorkspaceDate(project.targetDate, workspace.dateFormat)}
                      </span>
                      {website && (
                        <>
                          <span>·</span>
                          <span className="text-zinc-500 dark:text-zinc-400">
                            Asset: {website.name}
                          </span>
                        </>
                      )}
                    </div>

                    {project.description && (
                      <p className="text-xs text-zinc-600 dark:text-zinc-300 max-w-3xl">
                        {project.description}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-3 shrink-0">
                    <div className="text-right pr-2">
                      <span className="text-xs text-zinc-600 dark:text-zinc-400 block">
                        Agreed fee
                      </span>
                      <span className="text-base font-semibold font-display tabular-nums text-[#111114] dark:text-[#F5F5F7]">
                        {formatMoneyMinor(project.agreedFeeMinor, project.currency)}
                      </span>
                    </div>

                    {/* Explicit Initial Project Charge Action (Idempotent) */}
                    {existingInitialCharge ? (
                      <span className="text-xs text-emerald-700 dark:text-emerald-400 font-medium px-2.5 py-1.5 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/40 tabular-nums">
                        Charge recorded (
                        {formatMoneyMinor(
                          existingInitialCharge.paidMinor,
                          existingInitialCharge.currency
                        )}{' '}
                        paid)
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={busyProjectId === project.id || project.agreedFeeMinor <= 0}
                        onClick={async () => {
                          setBusyProjectId(project.id);
                          try {
                            await onCreateInitialCharge(project);
                          } finally {
                            setBusyProjectId(null);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg yille-btn-secondary whitespace-nowrap shrink-0"
                      >
                        <CreditCard className="w-3.5 h-3.5" />
                        <span>Create Initial Charge</span>
                      </button>
                    )}

                    {/* Quick Status Selector */}
                    <select
                      aria-label={`Status for ${project.name}`}
                      value={project.status}
                      onChange={(e) =>
                        onChangeProjectStatus(project, e.target.value as ProjectStatus)
                      }
                      className="px-2.5 py-1.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
                    >
                      <option value="planned">Planned</option>
                      <option value="in_progress">In progress</option>
                      <option value="awaiting_client">Awaiting client</option>
                      <option value="ready_for_review">Ready for review</option>
                      <option value="completed">Completed</option>
                      <option value="cancelled">Cancelled</option>
                    </select>

                    <button
                      type="button"
                      onClick={() =>
                        setExpandedProjectId(isExpanded ? null : project.id)
                      }
                      className="px-2.5 py-1.5 text-xs font-medium rounded-lg yille-btn-secondary tabular-nums"
                    >
                      Checklist ({completedCount}/{project.checklist.length})
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setExpandedChangesProjectId(isChangesExpanded ? null : project.id)
                      }
                      className={`px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors tabular-nums ${
                        projectChangeRequests.length > 0
                          ? 'bg-indigo-50/80 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/60'
                          : 'yille-btn-secondary'
                      }`}
                    >
                      Changes ({projectChangeRequests.length})
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setSelectedTimeBudgetProjectId(project.id);
                        setProjectsSubView('time_budget');
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg yille-btn-secondary whitespace-nowrap"
                    >
                      <Clock className="w-3.5 h-3.5" />
                      <span>Time &amp; Budget</span>
                    </button>

                    {onOpenLogTime && (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenLogTime({
                            clientId: project.clientId,
                            projectId: project.id,
                          })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg yille-btn-secondary whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Log Time</span>
                      </button>
                    )}

                    {/* Client Portal Projection Button */}
                    {(() => {
                      const proj = portalProjects?.find((p) => p.id === project.id);
                      return (
                        <button
                          type="button"
                          onClick={() => setPortalPublishProject(project)}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                            proj?.isPublished
                              ? 'bg-[var(--accent-primary)]/10 text-[var(--accent-primary)] border border-[var(--accent-primary)]/30'
                              : 'yille-btn-secondary'
                          }`}
                          title="Manage Client Portal milestones and client action items"
                        >
                          <Globe className="w-3.5 h-3.5" />
                          <span>{proj?.isPublished ? 'Portal Live' : 'Client Portal'}</span>
                        </button>
                      );
                    })()}

                    <button
                      type="button"
                      onClick={() => onOpenEditProject(project)}
                      className="p-1.5 rounded-lg text-zinc-500 hover:text-[#111114] dark:hover:text-[#F5F5F7] hover:bg-zinc-100 dark:hover:bg-zinc-800"
                      aria-label={`Edit ${project.name}`}
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Expandable Delivery Checklist */}
                {isExpanded && (
                  <div className="px-5 py-4 border-t border-[var(--border-subtle)] bg-[var(--surface-elevated)] space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-zinc-700 dark:text-zinc-300">
                        Project Delivery Checklist
                      </span>
                      <span className="text-zinc-600 dark:text-zinc-400 tabular-nums">
                        {completedCount} of {project.checklist.length} completed
                      </span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                      {project.checklist.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => onToggleChecklistItem(project, item.id)}
                          className="flex items-center gap-2.5 text-left px-3 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] hover:border-[var(--border-strong)] transition-colors text-xs"
                        >
                          {item.completed ? (
                            <CheckSquare className="w-4 h-4 text-[var(--yille-link)] shrink-0" />
                          ) : (
                            <Square className="w-4 h-4 text-zinc-400 shrink-0" />
                          )}
                          <span
                            className={
                              item.completed
                                ? 'line-through text-zinc-400 dark:text-zinc-500'
                                : 'text-[#111114] dark:text-[#F5F5F7]'
                            }
                          >
                            {item.label}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Expandable Project Changes Section */}
                {isChangesExpanded && (
                  <div className="px-5 py-4 border-t border-[var(--border-subtle)] bg-[var(--surface-elevated)] space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div>
                        <span className="font-semibold text-zinc-700 dark:text-zinc-300">
                          Project Scope Changes ({projectChangeRequests.length})
                        </span>
                        <span className="text-zinc-500 dark:text-zinc-400 ml-2">
                          Assess scope, link quotes, obtain approval, and track additional work.
                        </span>
                      </div>
                      {onCreateChangeRequestForProject && (
                        <button
                          type="button"
                          onClick={() => onCreateChangeRequestForProject(project.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg yille-btn-primary"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>New change request</span>
                        </button>
                      )}
                    </div>

                    {projectChangeRequests.length === 0 ? (
                      <div className="p-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                        <span>No change requests recorded for {project.name}.</span>
                        {onCreateChangeRequestForProject && (
                          <button
                            type="button"
                            onClick={() => onCreateChangeRequestForProject(project.id)}
                            className="text-[var(--yille-link)] font-medium hover:underline self-start sm:self-auto"
                          >
                            + Record a scope change request
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {projectChangeRequests.map((cr) => {
                          const wfState = resolveChangeWorkflowState(cr);
                          const linkedQuote = cr.linkedQuoteId
                            ? (quotes || []).find((q) => q.id === cr.linkedQuoteId) || null
                            : null;
                          const billingSummary = deriveChangeRequestBillingSummary({
                            request: cr,
                            linkedQuote,
                            existingCharges: charges,
                            existingServices: services,
                            referenceDateISO: getWorkspaceTodayISO(workspace.timezone || 'Europe/Athens'),
                          });

                          return (
                            <div
                              key={cr.id}
                              className="p-3.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs"
                            >
                              <div className="space-y-1 min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-mono font-semibold text-zinc-700 dark:text-zinc-300">
                                    {cr.requestNumber}
                                  </span>
                                  <span className="font-semibold text-[#111114] dark:text-[#F5F5F7]">
                                    {cr.subject}
                                  </span>
                                  <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300">
                                    {formatChangeWorkflowLabel(wfState)}
                                  </span>
                                  <span className="px-2 py-0.5 rounded text-[11px] bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300">
                                    {formatScopeAssessmentLabel(cr.scopeAssessment)}
                                  </span>
                                </div>

                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                                  <span>
                                    Schedule:{' '}
                                    <strong className="text-zinc-700 dark:text-zinc-300 font-medium">
                                      {formatScheduleImpactLabel(
                                        cr.scheduleImpactType,
                                        cr.proposedProjectTargetDate
                                      )}
                                    </strong>
                                  </span>
                                  <span>·</span>
                                  <span>
                                    Quote:{' '}
                                    <strong className="text-zinc-700 dark:text-zinc-300 font-medium">
                                      {linkedQuote
                                        ? `${linkedQuote.quoteNumber} (Rev ${linkedQuote.revisionNumber} · ${linkedQuote.status})`
                                        : cr.linkedQuoteNumber || 'None'}
                                    </strong>
                                  </span>
                                  <span>·</span>
                                  <span>
                                    Billing:{' '}
                                    <strong className="text-zinc-700 dark:text-zinc-300 font-medium">
                                      {billingSummary.statusLabel}
                                      {billingSummary.expectedAmountMinor > 0
                                        ? ` (${formatMoneyMinor(
                                            billingSummary.expectedAmountMinor,
                                            billingSummary.currency
                                          )})`
                                        : ''}
                                    </strong>
                                  </span>
                                </div>
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                {onOpenSupportRequest && (
                                  <button
                                    type="button"
                                    onClick={() => onOpenSupportRequest(cr.id)}
                                    className="px-3 py-1.5 text-xs font-medium rounded-lg yille-btn-secondary"
                                  >
                                    Open change request
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
        </>
      )}
      {portalPublishProject && (
        <PublishProjectToPortalModal
          project={portalPublishProject}
          client={clientMap.get(portalPublishProject.clientId)}
          existingProjection={portalProjects?.find((p) => p.id === portalPublishProject.id)}
          onClose={() => setPortalPublishProject(null)}
          onSave={async (data) => {
            if (!activeWorkspaceId) return;
            await savePublishedPortalProjectRecord({
              workspaceId: activeWorkspaceId,
              projectId: portalPublishProject.id,
              clientId: portalPublishProject.clientId,
              title: portalPublishProject.name,
              clientStatusSummary: data.clientStatusSummary,
              targetDate: portalPublishProject.targetDate,
              isPublished: data.isPublished,
              milestones: data.milestones,
              updates: data.updates || [],
              clientActions: data.clientActions,
              actorUid: user?.uid || '',
              actorName: profile?.displayName || user?.email || 'Studio',
            });
            setPortalPublishProject(null);
          }}
        />
      )}
    </div>
  );
}

function PublishProjectToPortalModal({
  project,
  client,
  existingProjection,
  onClose,
  onSave,
}: {
  project: Project;
  client?: Client;
  existingProjection?: PortalProjectProjection;
  onClose: () => void;
  onSave: (data: {
    isPublished: boolean;
    clientStatusSummary: string;
    milestones: PortalProjectMilestone[];
    updates: PortalProjectProjection['updates'];
    clientActions: PortalProjectClientAction[];
  }) => Promise<void>;
}) {
  const [isPublished, setIsPublished] = useState<boolean>(
    existingProjection?.isPublished ?? true
  );
  const [clientStatusSummary, setClientStatusSummary] = useState<string>(
    existingProjection?.clientStatusSummary ??
      'Project underway. Milestones and updates will appear here.'
  );
  const [milestones, setMilestones] = useState<PortalProjectMilestone[]>(() => {
    if (existingProjection?.milestones && existingProjection.milestones.length > 0) {
      return existingProjection.milestones;
    }
    return project.checklist.map((c, i) => ({
      id: c.id || `ms_${i}`,
      title: c.label,
      targetDate: project.targetDate || '',
      status: c.completed ? 'completed' : 'pending',
      completed: c.completed,
      completedDate: c.completed ? new Date().toISOString().slice(0, 10) : undefined,
    }));
  });
  const [clientActions, setClientActions] = useState<PortalProjectClientAction[]>(
    existingProjection?.clientActions ?? []
  );

  const [newMilestoneTitle, setNewMilestoneTitle] = useState('');
  const [newActionTitle, setNewActionTitle] = useState('');
  const [newActionInstructions, setNewActionInstructions] = useState('');
  const [newActionDueDate, setNewActionDueDate] = useState('');
  const [saving, setSaving] = useState(false);

  const handleAddMilestone = () => {
    if (!newMilestoneTitle.trim()) return;
    setMilestones((prev) => [
      ...prev,
      {
        id: `ms_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title: newMilestoneTitle.trim(),
        targetDate: project.targetDate || '',
        status: 'pending',
        completed: false,
      },
    ]);
    setNewMilestoneTitle('');
  };

  const handleAddAction = () => {
    if (!newActionTitle.trim()) return;
    setClientActions((prev) => [
      ...prev,
      {
        id: `act_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title: newActionTitle.trim(),
        description: newActionInstructions.trim(),
        instructions: newActionInstructions.trim(),
        dueDate: newActionDueDate || '',
        status: 'pending',
        completed: false,
        clientResponse: '',
        completedAt: '',
        completedByName: '',
      },
    ]);
    setNewActionTitle('');
    setNewActionInstructions('');
    setNewActionDueDate('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const nowISO = new Date().toISOString();
      const updates = existingProjection?.updates || [];
      const newUpdate = {
        id: `upd_${Date.now()}`,
        dateISO: nowISO,
        summary: isPublished
          ? `Milestones updated: ${milestones.filter((m) => m.status === 'completed').length} of ${milestones.length} completed.`
          : 'Project publication paused.',
      };
      await onSave({
        isPublished,
        clientStatusSummary,
        milestones,
        updates: [newUpdate, ...updates].slice(0, 20),
        clientActions,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 overflow-y-auto overscroll-contain z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div className="w-full my-auto max-w-2xl max-h-[90dvh] overflow-y-auto rounded-2xl yille-solid-card border border-[var(--border-subtle)] shadow-2xl p-6 space-y-6">
        <div className="flex items-start justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Globe className="w-5 h-5 text-[var(--accent-primary)]" />
              <h3 className="text-base font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
                Client Portal Projection — {project.name}
              </h3>
            </div>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              Client organization:{' '}
              <span className="font-medium text-zinc-900 dark:text-zinc-200">
                {client?.name || 'Selected Client'}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] flex items-center justify-between gap-4">
            <div>
              <label
                htmlFor="publish-project-portal-switch"
                className="text-xs font-semibold text-[#111114] dark:text-[#F5F5F7] block cursor-pointer"
              >
                Publish Project to Client Portal
              </label>
              <span id="publish-project-portal-desc" className="text-[11px] text-zinc-500">
                When enabled, authorized client contacts can view milestones, timelines, and required action items.
              </span>
            </div>
            <Switch
              id="publish-project-portal-switch"
              aria-label="Publish Project to Client Portal"
              aria-describedby="publish-project-portal-desc"
              checked={isPublished}
              onCheckedChange={(next) => setIsPublished(next)}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
              Client Status Summary
            </label>
            <textarea
              rows={2}
              value={clientStatusSummary}
              onChange={(e) => setClientStatusSummary(e.target.value)}
              placeholder="e.g. Design phase completed, currently developing responsive templates."
              className="w-full px-3.5 py-2 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#141418] text-[#111114] dark:text-[#F5F5F7]"
            />
            <p className="text-[11px] text-zinc-500 mt-1">
              Brief client-facing status message shown at the top of their project card.
            </p>
          </div>

          {/* Milestones */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#111114] dark:text-[#F5F5F7]">
                Milestones ({milestones.filter((m) => m.status === 'completed').length}/{milestones.length})
              </span>
              <span className="text-[11px] text-zinc-500">Visible to client</span>
            </div>

            <div className="space-y-2 max-h-48 overflow-y-auto">
              {milestones.map((m, idx) => (
                <div
                  key={m.id}
                  className="p-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] flex items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <select
                      value={m.status}
                      onChange={(e) => {
                        const newStatus = e.target.value as PortalProjectMilestone['status'];
                        setMilestones((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? {
                                  ...item,
                                  status: newStatus,
                                  completed: newStatus === 'completed',
                                  completedDate:
                                    newStatus === 'completed'
                                      ? new Date().toISOString().slice(0, 10)
                                      : undefined,
                                }
                              : item
                          )
                        );
                      }}
                      className="px-2 py-1 text-[11px] rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                    >
                      <option value="pending">Pending</option>
                      <option value="in_progress">In Progress</option>
                      <option value="completed">Completed</option>
                    </select>
                    <span
                      className={
                        m.status === 'completed'
                          ? 'line-through text-zinc-400'
                          : 'text-[#111114] dark:text-[#F5F5F7]'
                      }
                    >
                      {m.title}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMilestones((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-1 text-zinc-400 hover:text-red-500"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Add new client milestone..."
                value={newMilestoneTitle}
                onChange={(e) => setNewMilestoneTitle(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), handleAddMilestone())}
                className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#141418] text-[#111114] dark:text-[#F5F5F7]"
              />
              <button
                type="button"
                onClick={handleAddMilestone}
                className="px-3 py-1.5 text-xs font-medium rounded-lg yille-btn-secondary"
              >
                Add Milestone
              </button>
            </div>
          </div>

          {/* Client Action Items */}
          <div className="space-y-3 pt-3 border-t border-[var(--border-subtle)]">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-semibold text-[#111114] dark:text-[#F5F5F7] block">
                  Action Required from Client ({clientActions.filter((a) => a.completed).length}/
                  {clientActions.length})
                </span>
                <span className="text-[11px] text-zinc-500">
                  Tasks the client must complete (e.g. approve artwork, provide DNS credentials).
                  Clients can mark these complete in their portal.
                </span>
              </div>
            </div>

            <div className="space-y-2 max-h-48 overflow-y-auto">
              {clientActions.map((act, idx) => (
                <div
                  key={act.id}
                  className="p-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] flex items-start justify-between gap-3 text-xs"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={`font-semibold ${
                          act.completed
                            ? 'line-through text-emerald-600 dark:text-emerald-400'
                            : 'text-[#111114] dark:text-[#F5F5F7]'
                        }`}
                      >
                        {act.title}
                      </span>
                      {act.completed && (
                        <span className="px-1.5 py-0.5 text-[10px] rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                          Completed by client
                        </span>
                      )}
                    </div>
                    {act.instructions && (
                      <p className="text-[11px] text-zinc-500">{act.instructions}</p>
                    )}
                    {act.dueDate && (
                      <span className="text-[10px] text-zinc-400">Due: {act.dueDate}</span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setClientActions((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-1 text-zinc-400 hover:text-red-500 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <div className="space-y-2 p-3 rounded-lg bg-[var(--surface-elevated)] border border-[var(--border-subtle)]">
              <input
                type="text"
                placeholder="Action title (e.g. Provide vector logo and brand guide)"
                value={newActionTitle}
                onChange={(e) => setNewActionTitle(e.target.value)}
                className="w-full px-3 py-1.5 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#141418] text-[#111114] dark:text-[#F5F5F7]"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder="Instructions for client (optional)"
                  value={newActionInstructions}
                  onChange={(e) => setNewActionInstructions(e.target.value)}
                  className="px-3 py-1.5 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#141418] text-[#111114] dark:text-[#F5F5F7]"
                />
                <input
                  type="date"
                  placeholder="Due date (optional)"
                  value={newActionDueDate}
                  onChange={(e) => setNewActionDueDate(e.target.value)}
                  className="px-3 py-1.5 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#141418] text-[#111114] dark:text-[#F5F5F7]"
                />
              </div>
              <button
                type="button"
                onClick={handleAddAction}
                disabled={!newActionTitle.trim()}
                className="px-3 py-1.5 text-xs font-medium rounded-lg yille-btn-secondary"
              >
                Add Action Item
              </button>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 text-xs font-medium rounded-lg yille-btn-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-1.5 text-xs font-semibold rounded-lg yille-btn-primary"
            >
              {saving ? 'Saving...' : 'Save Portal Projection'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// 2. Digital Assets View (formerly Websites View)
export function WebsitesView({
  clients,
  websites,
  projects,
  services,
  expenses = [],
  recurringExpenseSchedules = [],
  onOpenNewWebsite,
  onOpenEditWebsite,
  onOpenNewServiceForAsset,
  onSelectClient,
}: {
  clients: Client[];
  websites: Website[];
  projects: Project[];
  services: Service[];
  expenses?: Expense[];
  recurringExpenseSchedules?: RecurringExpenseSchedule[];
  onOpenNewWebsite: () => void;
  onOpenEditWebsite: (website: Website) => void;
  onOpenNewServiceForAsset?: (clientId: string, websiteId: string) => void;
  onSelectClient: (clientId: string) => void;
}) {
  const [typeFilter, setTypeFilter] = useState<'all' | AssetType>('all');
  const clientMap = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);

  const filteredAssets = useMemo(() => {
    if (typeFilter === 'all') return websites;
    return websites.filter((web) => resolveAssetType(web, projects) === typeFilter);
  }, [websites, projects, typeFilter]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="yille-page-title text-[#111114] dark:text-[#F5F5F7]">Digital assets</h2>
          <p className="text-xs text-zinc-600 dark:text-zinc-400">
            Websites, stores, and applications you manage.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenNewWebsite}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg yille-btn-primary whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New Asset</span>
        </button>
      </div>

      {/* Asset Type Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl liquid-glass-control">
          {[
            { id: 'all', label: `All Assets (${websites.length})` },
            { id: 'website', label: 'Websites' },
            { id: 'ecommerce_store', label: 'E-commerce stores' },
            { id: 'web_application', label: 'Web applications' },
            { id: 'custom', label: 'Custom' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setTypeFilter(tab.id as 'all' | AssetType)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap shrink-0 ${
                typeFilter === tab.id
                  ? 'bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-[#111114] dark:hover:text-[#F5F5F7]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-xl yille-solid-card overflow-hidden">
        {websites.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm font-medium text-[#111114] dark:text-[#F5F5F7]">
              No digital assets yet.
            </p>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              Add a website, e-commerce store, web application, or custom property to track
              production URLs, hosting, and linked recurring services.
            </p>
            <button
              type="button"
              onClick={onOpenNewWebsite}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg yille-btn-primary"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add asset</span>
            </button>
          </div>
        ) : filteredAssets.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm font-medium text-[#111114] dark:text-[#F5F5F7]">
              No assets match the selected type filter.
            </p>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              Select “All Assets” above to view all managed digital properties.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-xs font-semibold text-zinc-600 dark:text-zinc-400 bg-[var(--surface-elevated)]">
                  <th className="py-3 px-4">Asset &amp; URL</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Client</th>
                  <th className="py-3 px-4">Platform / Hosting / Registrar</th>
                  <th className="py-3 px-4">Responsibility</th>
                  <th className="py-3 px-4">Linked Projects, Services &amp; Costs</th>
                  <th className="py-3 px-4">Vault Reference</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
                {filteredAssets.map((web) => {
                  const client = clientMap.get(web.clientId);
                  const linkedProjects = projects.filter((p) => p.websiteId === web.id);
                  const linkedServices = services.filter((s) => s.websiteId === web.id);
                  const linkedExpenses = expenses.filter(
                    (e) => e.status === 'active' && (e.linkedAssetIds || []).includes(web.id)
                  );
                  const linkedSchedules = recurringExpenseSchedules.filter(
                    (s) => s.status !== 'ended' && (s.linkedAssetIds || []).includes(web.id)
                  );
                  const hasSharedCosts =
                    linkedExpenses.some((e) => isSharedCostRecord(e, websites, services).isShared) ||
                    linkedSchedules.some((s) => isSharedCostRecord(s, websites, services).isShared);
                  const resolvedType = resolveAssetType(web, projects);

                  return (
                    <tr
                      key={web.id}
                      className="hover:bg-zinc-50/90 dark:hover:bg-zinc-800/40 transition-colors"
                    >
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-[#111114] dark:text-[#F5F5F7] flex items-center gap-1.5">
                          <span>{web.name}</span>
                          {web.isDemo && (
                            <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
                              [DEMO]
                            </span>
                          )}
                        </div>
                        {web.url ? (
                          web.url.startsWith('http://') || web.url.startsWith('https://') ? (
                            <a
                              href={web.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] font-mono yille-link mt-0.5"
                            >
                              <span>{web.url}</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          ) : (
                            <div className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 mt-0.5">
                              {web.url}
                            </div>
                          )
                        ) : (
                          <span className="text-[11px] text-zinc-400">No URL configured</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-zinc-700 dark:text-zinc-300 font-medium whitespace-nowrap">
                        {formatAssetTypeLabel(resolvedType)}
                      </td>
                      <td className="py-3.5 px-4">
                        <button
                          type="button"
                          onClick={() => client && onSelectClient(client.id)}
                          className="font-medium text-zinc-800 dark:text-zinc-300 hover:underline"
                        >
                          {client?.name || '—'}
                        </button>
                      </td>
                      <td className="py-3.5 px-4 text-zinc-600 dark:text-zinc-300">
                        <div>{web.platform || '—'}</div>
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          Host: {web.hostingProvider || '—'}
                          {web.registrar ? ` · Reg: ${web.registrar}` : ''}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-zinc-600 dark:text-zinc-300">
                        {web.ownershipBilling === 'studio_managed'
                          ? 'Studio managed'
                          : web.ownershipBilling === 'client_direct'
                          ? 'Client direct'
                          : 'Shared'}
                      </td>
                      <td className="py-3.5 px-4 text-zinc-600 dark:text-zinc-300 tabular-nums">
                        <div>
                          {linkedProjects.length} project(s) · {linkedServices.length} service(s)
                        </div>
                        {(linkedProjects.length > 0 || linkedServices.length > 0) && (
                          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate max-w-[200px]">
                            {[
                              ...linkedProjects.map((p) => p.name),
                              ...linkedServices.map((s) => s.name),
                            ].join(', ')}
                          </div>
                        )}
                        {(linkedExpenses.length > 0 || linkedSchedules.length > 0) && (
                          <div className="text-[11px] text-zinc-600 dark:text-zinc-400 mt-0.5 flex flex-wrap items-center gap-1">
                            <span>
                              Costs: {linkedExpenses.length} expense(s), {linkedSchedules.length}{' '}
                              schedule(s)
                            </span>
                            {hasSharedCosts && (
                              <span
                                className="font-semibold text-[var(--yille-link)]"
                                title="Shared across multiple linked assets or services. Counted once in studio totals."
                              >
                                (Shared)
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        {web.credentialRef ? (
                          <span className="inline-flex items-center gap-1 font-mono text-[11px] text-zinc-600 dark:text-zinc-400">
                            <KeyRound className="w-3 h-3 text-zinc-400 shrink-0" />
                            <span className="truncate max-w-[160px]" title={web.credentialRef}>
                              {web.credentialRef}
                            </span>
                          </span>
                        ) : (
                          <span className="text-zinc-400">—</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <WebsiteStatusLabel status={web.status} />
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          {onOpenNewServiceForAsset && (
                            <button
                              type="button"
                              onClick={() => onOpenNewServiceForAsset(web.clientId, web.id)}
                              className="px-2.5 py-1 text-xs font-medium rounded yille-btn-secondary whitespace-nowrap"
                              title={`Create recurring service linked to ${web.name}`}
                            >
                              + Service
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onOpenEditWebsite(web)}
                            className="px-2.5 py-1 text-xs font-medium rounded yille-btn-secondary"
                          >
                            Edit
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
    </div>
  );
}

// 3. Tasks View
export function TasksView({
  workspace,
  clients,
  projects,
  websites,
  services,
  tasks,
  onOpenNewTask,
  onOpenEditTask,
  onUpdateTaskStatus,
  onCreateChargeFromBillableTask,
  onOpenLogTime,
}: {
  workspace: Workspace;
  clients: Client[];
  projects: Project[];
  websites: Website[];
  services: Service[];
  tasks: Task[];
  onOpenNewTask: () => void;
  onOpenEditTask: (task: Task) => void;
  onUpdateTaskStatus: (task: Task, status: TaskStatus) => Promise<void>;
  onCreateChargeFromBillableTask: (task: Task) => void;
  onOpenLogTime?: (prefill: {
    clientId?: string;
    projectId?: string;
    taskId?: string;
    requestId?: string;
    changeRequestId?: string;
    serviceId?: string;
  }) => void;
}) {
  const {
    timeEntries,
    currentUserActiveTimer,
    supportRequests,
    renewals,
    user,
    profile,
  } = useWorkspace();
  const [statusFilter, setStatusFilter] = useState<'open' | 'done' | 'all'>('open');
  const [billingFilter, setBillingFilter] = useState<'all' | TaskBillingClassification>('all');
  const [startingTimerTaskId, setStartingTimerTaskId] = useState<string | null>(null);
  const [timerError, setTimerError] = useState<string | null>(null);

  const clientMap = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);
  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const websiteMap = useMemo(() => new Map(websites.map((w) => [w.id, w])), [websites]);
  const serviceMap = useMemo(() => new Map(services.map((s) => [s.id, s])), [services]);

  const handleStartTaskTimer = async (task: Task) => {
    if (!user || !task.clientId) return;
    setTimerError(null);
    setStartingTimerTaskId(task.id);
    try {
      await startWorkspaceTimerRecord({
        workspaceId: workspace.id,
        userId: user.uid,
        userDisplayName: profile?.displayName || user.displayName || 'Studio Member',
        description: task.title,
        classification:
          task.billingClassification === 'billable_extra'
            ? 'additional_billable'
            : 'included',
        projectId: task.projectId || undefined,
        taskId: task.id,
        changeRequestId: task.sourceChangeRequestId || undefined,
        serviceId: task.serviceId || undefined,
        existingTimer: currentUserActiveTimer,
        clients,
        projects,
        tasks,
        requests: supportRequests,
        services,
        renewals,
        todayISO: getWorkspaceTodayISO(workspace.timezone || 'Europe/Athens'),
      });
    } catch (err: any) {
      setTimerError(err?.message || 'Could not start timer for this task.');
    } finally {
      setStartingTimerTaskId(null);
    }
  };

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (statusFilter === 'open' && t.status === 'done') return false;
      if (statusFilter === 'done' && t.status !== 'done') return false;
      if (billingFilter !== 'all' && t.billingClassification !== billingFilter) return false;
      return true;
    });
  }, [tasks, statusFilter, billingFilter]);

  const allTasksComplete = tasks.length > 0 && tasks.every((t) => t.status === 'done');

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="yille-page-title text-[#111114] dark:text-[#F5F5F7]">Tasks</h2>
          <p className="text-xs text-zinc-600 dark:text-zinc-400">
            Track studio deliverables, client requests, and billable support work.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 rounded-xl liquid-glass-control">
            {[
              { id: 'open', label: 'Open Tasks' },
              { id: 'done', label: 'Completed' },
              { id: 'all', label: 'All' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id as 'open' | 'done' | 'all')}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap shrink-0 ${
                  statusFilter === tab.id
                    ? 'bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] shadow-xs'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-[#111114] dark:hover:text-[#F5F5F7]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <select
            aria-label="Filter tasks by support classification"
            value={billingFilter}
            onChange={(e) =>
              setBillingFilter(e.target.value as 'all' | TaskBillingClassification)
            }
            className="px-3 py-1.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
          >
            <option value="all">All work classifications</option>
            <option value="standard">Standard project work</option>
            <option value="included_in_package">Included in support package</option>
            <option value="billable_extra">Additional billable work</option>
          </select>
        </div>

        <button
          type="button"
          onClick={onOpenNewTask}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg yille-btn-primary whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New Task</span>
        </button>
      </div>

      {timerError && (
        <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 flex items-center justify-between">
          <span>{timerError}</span>
          <button
            type="button"
            onClick={() => setTimerError(null)}
            className="underline font-medium"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="rounded-xl yille-solid-card overflow-hidden">
        {tasks.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm font-medium text-[#111114] dark:text-[#F5F5F7]">
              No tasks yet.
            </p>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              Create tasks linked to clients, projects, digital assets, or support packages.
            </p>
            <button
              type="button"
              onClick={onOpenNewTask}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg yille-btn-primary"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create task</span>
            </button>
          </div>
        ) : filteredTasks.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm font-medium text-[#111114] dark:text-[#F5F5F7]">
              {statusFilter === 'open' && billingFilter === 'all' && allTasksComplete
                ? 'All tasks are complete.'
                : 'No tasks match the current filter.'}
            </p>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              {statusFilter === 'open' && billingFilter === 'all' && allTasksComplete
                ? 'Switch to “Completed” or “All” to review finished tasks.'
                : 'Adjust the status or classification filter above.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-xs font-semibold text-zinc-600 dark:text-zinc-400 bg-[var(--surface-elevated)]">
                  <th className="py-3 px-4">Task</th>
                  <th className="py-3 px-4">Linked Context</th>
                  <th className="py-3 px-4">Support &amp; Time</th>
                  <th className="py-3 px-4">Due Date</th>
                  <th className="py-3 px-4">Priority</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
                {filteredTasks.map((task) => {
                  const client = task.clientId ? clientMap.get(task.clientId) : undefined;
                  const project = task.projectId ? projectMap.get(task.projectId) : undefined;
                  const asset = task.websiteId ? websiteMap.get(task.websiteId) : undefined;
                  const service = task.serviceId ? serviceMap.get(task.serviceId) : undefined;
                  const timeBreakdown = resolveTaskTimeBreakdown(task, timeEntries);
                  const isTimerRunningForTask = currentUserActiveTimer?.taskId === task.id;

                  return (
                    <tr
                      key={task.id}
                      className="hover:bg-zinc-50/90 dark:hover:bg-zinc-800/40 transition-colors"
                    >
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-[#111114] dark:text-[#F5F5F7]">
                          {task.title}
                        </div>
                        {task.description && (
                          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 max-w-md truncate">
                            {task.description}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-zinc-600 dark:text-zinc-300">
                        <div>{client?.name || 'Internal studio'}</div>
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          {[
                            project ? `Project: ${project.name}` : null,
                            asset ? `Asset: ${asset.name}` : null,
                            service ? `Service: ${service.name}` : null,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="text-zinc-700 dark:text-zinc-300">
                          {task.billingClassification === 'billable_extra' ? (
                            <span className="font-medium text-amber-700 dark:text-amber-400">
                              Additional billable work
                            </span>
                          ) : task.billingClassification === 'included_in_package' ? (
                            <span>Included in package</span>
                          ) : (
                            <span>Standard task</span>
                          )}
                        </div>
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                          <span className="font-mono font-medium text-zinc-700 dark:text-zinc-300">
                            {formatDurationMinutes(timeBreakdown.totalMinutes)}
                          </span>{' '}
                          logged ({timeBreakdown.entries.length} entries
                          {timeBreakdown.legacyUnattributedMinutes > 0
                            ? ` + ${formatDurationMinutes(
                                timeBreakdown.legacyUnattributedMinutes
                              )} legacy`
                            : ''}
                          ) · {task.assigneeName}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 tabular-nums text-zinc-700 dark:text-zinc-300">
                        {formatWorkspaceDate(task.dueDate, workspace.dateFormat)}
                      </td>
                      <td className="py-3.5 px-4">
                        <TaskPriorityLabel priority={task.priority} />
                      </td>
                      <td className="py-3.5 px-4">
                        <select
                          aria-label={`Status for ${task.title}`}
                          value={task.status}
                          onChange={(e) =>
                            onUpdateTaskStatus(task, e.target.value as TaskStatus)
                          }
                          className="px-2 py-1 text-xs rounded border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
                        >
                          <option value="todo">To do</option>
                          <option value="in_progress">In progress</option>
                          <option value="waiting">Waiting</option>
                          <option value="done">Done</option>
                        </select>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          {task.clientId && onOpenLogTime && (
                            <button
                              type="button"
                              onClick={() =>
                                onOpenLogTime({
                                  clientId: task.clientId,
                                  projectId: task.projectId || undefined,
                                  taskId: task.id,
                                  changeRequestId: task.sourceChangeRequestId || undefined,
                                  serviceId: task.serviceId || undefined,
                                })
                              }
                              className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded yille-btn-secondary whitespace-nowrap shrink-0"
                              title="Log a manual time entry on this task"
                            >
                              <Clock className="w-3 h-3" />
                              <span>Log Time</span>
                            </button>
                          )}
                          {task.clientId && (
                            <button
                              type="button"
                              disabled={
                                Boolean(currentUserActiveTimer) ||
                                startingTimerTaskId === task.id
                              }
                              onClick={() => handleStartTaskTimer(task)}
                              className={`inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded whitespace-nowrap shrink-0 ${
                                isTimerRunningForTask
                                  ? 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-200'
                                  : 'yille-btn-secondary disabled:opacity-50'
                              }`}
                              title={
                                isTimerRunningForTask
                                  ? 'Timer running for this task'
                                  : currentUserActiveTimer
                                  ? 'Stop your active timer before starting another'
                                  : 'Start timer for this task'
                              }
                            >
                              <Play className="w-3 h-3" />
                              <span>{isTimerRunningForTask ? 'Running' : 'Timer'}</span>
                            </button>
                          )}
                          {task.billingClassification === 'billable_extra' && task.clientId && (
                            <button
                              type="button"
                              onClick={() => onCreateChargeFromBillableTask(task)}
                              title="Explicitly create a client charge from this billable task"
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded yille-btn-secondary whitespace-nowrap shrink-0"
                            >
                              <Receipt className="w-3 h-3" />
                              <span>Create Charge</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onOpenEditTask(task)}
                            className="px-2.5 py-1 text-xs text-zinc-600 dark:text-zinc-300 hover:underline"
                          >
                            Edit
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
    </div>
  );
}
