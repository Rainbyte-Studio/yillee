import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Bell,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  Clock,
  CreditCard,
  FileSpreadsheet,
  FolderKanban,
  GitPullRequest,
  Layers,
  LifeBuoy,
  ListTodo,
  RefreshCw,
  Repeat,
  SlidersHorizontal,
  Users,
} from 'lucide-react';
import {
  ALL_NOTIFICATION_CATEGORIES,
  computeActionRequiredCount,
  computeUnreadNotificationCount,
  DEFAULT_NOTIFICATION_CATEGORY_PREFERENCES,
  evaluateNotificationActionState,
  formatNotificationRelativeTime,
  getActiveActionRequiredNotifications,
  groupNotificationsSmart,
  isNotificationUnreadForUser,
  hasWorkspaceNotificationOverride,
  NotificationActionEvaluationContext,
  NotificationDisplayGroup,
  resolveEffectiveNotificationPreferences,
  resolveNotificationCategory,
  resolveNotificationPriority,
} from '../domain/businessLogic';
import {
  NotificationCategory,
  NotificationCategoryPreferences,
  NotificationPriority,
  PortalNotification,
  UserNotificationPreferences,
} from '../types/domain';
import { Switch } from './Switch';

const CATEGORY_META: Record<
  NotificationCategory | 'all',
  {
    label: string;
    description: string;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  all: { label: 'All Categories', description: 'All notification activity', icon: Bell },
  requests: {
    label: 'Requests',
    description: 'Support tickets, client replies, and status changes',
    icon: LifeBuoy,
  },
  change_requests: {
    label: 'Change Requests',
    description: 'Scope change submissions, proposals, and client decisions',
    icon: GitPullRequest,
  },
  quotes: {
    label: 'Quotes',
    description: 'Commercial proposals awaiting decision and follow-up reminders',
    icon: FileSpreadsheet,
  },
  projects: {
    label: 'Projects',
    description: 'Project assignments, requested client actions, and milestones',
    icon: FolderKanban,
  },
  tasks: {
    label: 'Tasks',
    description: 'Assigned studio tasks and operational queue updates',
    icon: ListTodo,
  },
  services: {
    label: 'Services',
    description: 'Upcoming recurring renewals and service coverage updates',
    icon: Repeat,
  },
  billing: {
    label: 'Billing',
    description: 'Issued charges, recorded payments, and invoice updates',
    icon: CreditCard,
  },
  workspace: {
    label: 'Workspace',
    description: 'Team updates. Essential security & role alerts are always delivered',
    icon: Users,
  },
};

function PriorityIndicator({ priority }: { priority: NotificationPriority }) {
  if (priority === 'important') {
    return (
      <span
        className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400"
        title="Important priority"
      >
        <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
        <span>Important</span>
      </span>
    );
  }
  if (priority === 'informational') {
    return (
      <span
        className="inline-flex items-center gap-1 text-[10px] font-medium uppercase tracking-wider text-zinc-400 dark:text-zinc-500"
        title="Informational priority"
      >
        <span>Info</span>
      </span>
    );
  }
  return null;
}

function getCategoryIcon(notification: PortalNotification) {
  const cat = resolveNotificationCategory(notification);
  const meta = CATEGORY_META[cat] || CATEGORY_META.requests;
  return meta.icon;
}

function getCategoryAccentClasses(
  notification: PortalNotification,
  isUnread: boolean,
  priority: NotificationPriority,
  isActionRequired: boolean
): string {
  if (isActionRequired || priority === 'important') {
    return isUnread
      ? 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/30'
      : 'bg-amber-500/8 text-amber-700/80 dark:text-amber-400/80 border-amber-500/20';
  }
  if (!isUnread) {
    return 'bg-zinc-100 dark:bg-zinc-800/80 text-zinc-500 dark:text-zinc-400 border-zinc-200/70 dark:border-zinc-700/60';
  }
  const cat = resolveNotificationCategory(notification);
  switch (cat) {
    case 'change_requests':
    case 'quotes':
      return 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25';
    case 'billing':
    case 'services':
      return 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25';
    case 'projects':
    case 'tasks':
      return 'bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/25';
    default:
      return 'bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/25';
  }
}

export function NotificationCenterBell({
  notifications,
  userUid,
  loading = false,
  error = null,
  actionContext,
  onRetry,
  onMarkRead,
  onMarkGroupRead,
  onMarkAllRead,
  onSelectNotification,
  onOpenNotificationsPage,
  onOpenNotificationPreferences,
}: {
  notifications: PortalNotification[];
  userUid: string;
  loading?: boolean;
  error?: string | null;
  actionContext?: NotificationActionEvaluationContext;
  onRetry?: () => void;
  onMarkRead: (notificationId: string) => Promise<void> | void;
  onMarkGroupRead?: (notificationIds: string[]) => Promise<void> | void;
  onMarkAllRead: () => Promise<void> | void;
  onSelectNotification: (notification: PortalNotification) => Promise<void> | void;
  onOpenNotificationsPage: () => void;
  onOpenNotificationPreferences?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'all' | 'unread' | 'action_required'>('all');
  const [expandedGroupIds, setExpandedGroupIds] = useState<Record<string, boolean>>({});
  const [markingAll, setMarkingAll] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Strict separation: top-bar bell badge represents UNREAD count only
  const unreadCount = useMemo(
    () => computeUnreadNotificationCount(notifications, userUid),
    [notifications, userUid]
  );

  // Action Required count is derived from authoritative business state
  const actionRequiredItems = useMemo(
    () => getActiveActionRequiredNotifications(notifications, actionContext),
    [notifications, actionContext]
  );
  const actionRequiredCount = actionRequiredItems.length;

  const groupedDisplayItems = useMemo(() => {
    const baseList =
      tab === 'unread'
        ? notifications.filter((n) => isNotificationUnreadForUser(n, userUid))
        : notifications;
    return groupNotificationsSmart({
      notifications: baseList,
      userUid,
      actionContext,
    }).slice(0, 12);
  }, [notifications, tab, userUid, actionContext]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [open]);

  const handleMarkAll = async () => {
    if (unreadCount === 0 || markingAll) return;
    setMarkingAll(true);
    try {
      await onMarkAllRead();
    } finally {
      setMarkingAll(false);
    }
  };

  const handleItemClick = async (n: PortalNotification) => {
    setOpen(false);
    if (isNotificationUnreadForUser(n, userUid)) {
      await onMarkRead(n.id);
    }
    await onSelectNotification(n);
  };

  const handleMarkGroup = async (group: NotificationDisplayGroup) => {
    const ids = group.notifications
      .filter((n) => isNotificationUnreadForUser(n, userUid))
      .map((n) => n.id);
    if (ids.length === 0) return;
    if (onMarkGroupRead) {
      await onMarkGroupRead(ids);
    } else {
      for (const id of ids) {
        await onMarkRead(id);
      }
    }
  };

  const toggleGroupExpand = (groupId: string) => {
    setExpandedGroupIds((prev) => ({ ...prev, [groupId]: !prev[groupId] }));
  };

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={
          unreadCount > 0
            ? `Notifications (${unreadCount} unread)`
            : 'Notifications (no unread items)'
        }
        aria-expanded={open}
        aria-haspopup="dialog"
        className="relative p-2 rounded-lg text-zinc-600 dark:text-zinc-300 hover:text-[#111114] dark:hover:text-[#F5F5F7] hover:bg-zinc-200/60 dark:hover:bg-zinc-800/70 transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--yille-focus-ring)] cursor-pointer"
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span
            aria-hidden="true"
            className="absolute -top-0.5 -right-0.5 min-w-[17px] h-[17px] px-1 rounded-md bg-[var(--accent-primary)] text-white text-[10px] font-mono font-bold tabular-nums flex items-center justify-center shadow-xs"
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notification Center"
          className="fixed inset-x-3 top-14 sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[440px] max-w-[calc(100vw-1.5rem)] rounded-2xl liquid-glass-popover border border-[var(--border-subtle)] shadow-2xl z-50 overflow-hidden flex flex-col max-h-[min(600px,82dvh)]"
        >
          {/* Header */}
          <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2 bg-[var(--surface-solid)]/90">
            <div className="flex items-center gap-2 min-w-0">
              <h3 className="text-xs font-semibold text-[#111114] dark:text-[#F5F5F7] font-display tracking-tight">
                Notifications
              </h3>
              {unreadCount > 0 && (
                <span className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                  · {unreadCount} unread
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {unreadCount > 0 && (
                <button
                  type="button"
                  disabled={markingAll}
                  onClick={handleMarkAll}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--yille-link)] hover:underline disabled:opacity-50 cursor-pointer"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>{markingAll ? 'Marking...' : 'Mark all as read'}</span>
                </button>
              )}
              {onOpenNotificationPreferences && (
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onOpenNotificationPreferences();
                  }}
                  title="Notification preferences"
                  aria-label="Notification preferences"
                  className="p-1 rounded-md text-zinc-500 hover:text-[#111114] dark:hover:text-[#F5F5F7] hover:bg-zinc-200/60 dark:hover:bg-zinc-800/60 transition-colors cursor-pointer"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Filter Tabs: All | Unread | Action Required */}
          <div className="px-4 py-2 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2 bg-[var(--surface-elevated)]/60">
            <div
              className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-zinc-200/60 dark:bg-zinc-800/70"
              role="tablist"
              aria-label="Notification filter"
            >
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'all'}
                onClick={() => setTab('all')}
                className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer ${
                  tab === 'all'
                    ? 'bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] font-semibold shadow-2xs'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-[#111114] dark:hover:text-[#F5F5F7]'
                }`}
              >
                All
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'unread'}
                onClick={() => setTab('unread')}
                className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer ${
                  tab === 'unread'
                    ? 'bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] font-semibold shadow-2xs'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-[#111114] dark:hover:text-[#F5F5F7]'
                }`}
              >
                Unread ({unreadCount})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'action_required'}
                onClick={() => setTab('action_required')}
                className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer flex items-center gap-1 ${
                  tab === 'action_required'
                    ? 'bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] font-semibold shadow-2xs'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-[#111114] dark:hover:text-[#F5F5F7]'
                }`}
              >
                <span>Action Required</span>
                <span className="font-mono tabular-nums">({actionRequiredCount})</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onOpenNotificationsPage();
              }}
              className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 hover:text-[#111114] dark:hover:text-[#F5F5F7] inline-flex items-center gap-0.5 cursor-pointer shrink-0"
            >
              <span>View all</span>
              <ChevronRight className="w-3 h-3" />
            </button>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto divide-y divide-[var(--border-subtle)] bg-[var(--surface-solid)]">
            {loading ? (
              <div className="p-4 space-y-3" aria-label="Loading notifications">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="flex items-start gap-3 animate-pulse">
                    <div className="w-8 h-8 rounded-lg bg-zinc-200 dark:bg-zinc-800 shrink-0" />
                    <div className="flex-1 space-y-2 py-0.5">
                      <div className="h-3 bg-zinc-200 dark:bg-zinc-800 rounded w-3/4" />
                      <div className="h-2.5 bg-zinc-200 dark:bg-zinc-800 rounded w-full" />
                    </div>
                  </div>
                ))}
              </div>
            ) : error ? (
              <div className="p-6 text-center space-y-2.5">
                <AlertCircle className="w-6 h-6 text-red-500 mx-auto" />
                <div className="text-xs font-medium text-[#111114] dark:text-[#F5F5F7]">
                  Unable to load notifications
                </div>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">{error}</p>
                {onRetry && (
                  <button
                    type="button"
                    onClick={onRetry}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg yille-btn-secondary cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Retry</span>
                  </button>
                )}
              </div>
            ) : tab === 'action_required' ? (
              actionRequiredItems.length === 0 ? (
                <div className="p-8 text-center space-y-1.5">
                  <Check className="w-6 h-6 text-emerald-500 mx-auto" />
                  <div className="text-xs font-semibold text-[#111114] dark:text-[#F5F5F7]">
                    No pending actions
                  </div>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 max-w-xs mx-auto leading-relaxed">
                    Items requiring your response, approval, or completion will appear here until
                    resolved.
                  </p>
                </div>
              ) : (
                actionRequiredItems.slice(0, 10).map(({ notification: n, evaluation, priority }) => {
                  const isUnread = isNotificationUnreadForUser(n, userUid);
                  const Icon = getCategoryIcon(n);
                  const cat = resolveNotificationCategory(n);
                  const catLabel = CATEGORY_META[cat]?.label || 'Notification';
                  return (
                    <div
                      key={n.id}
                      className={`p-3.5 transition-colors flex items-start gap-3 ${
                        isUnread
                          ? 'bg-blue-500/[0.03] dark:bg-blue-400/[0.04] hover:bg-zinc-100/80 dark:hover:bg-zinc-800/50'
                          : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/40'
                      }`}
                    >
                      <div
                        className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 mt-0.5 ${getCategoryAccentClasses(
                          n,
                          isUnread,
                          priority,
                          true
                        )}`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>

                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => handleItemClick(n)}
                            className="text-left text-xs font-semibold text-[#111114] dark:text-[#F5F5F7] hover:text-[var(--yille-link)] transition-colors line-clamp-1 cursor-pointer"
                          >
                            {n.title}
                          </button>
                          <span className="text-[10px] font-mono tabular-nums text-zinc-400 shrink-0">
                            {formatNotificationRelativeTime(n.createdAt)}
                          </span>
                        </div>

                        <p className="text-[11px] text-zinc-600 dark:text-zinc-300 line-clamp-2 leading-relaxed">
                          {n.summary || n.message}
                        </p>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                          <div className="flex items-center gap-2 text-[10px] text-zinc-500 dark:text-zinc-400">
                            <PriorityIndicator priority={priority} />
                            <span className="uppercase tracking-wider">{catLabel}</span>
                            <span>·</span>
                            <span className="font-medium text-amber-700 dark:text-amber-400">
                              Action Required
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            {isUnread && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onMarkRead(n.id);
                                }}
                                className="text-[11px] font-medium text-zinc-500 hover:text-[#111114] dark:hover:text-[#F5F5F7] cursor-pointer"
                              >
                                Mark read
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleItemClick(n)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-md yille-btn-primary cursor-pointer"
                            >
                              <span>{evaluation.actionLabel}</span>
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })
              )
            ) : groupedDisplayItems.length === 0 ? (
              <div className="p-8 text-center space-y-1.5">
                <Bell className="w-6 h-6 text-zinc-400 mx-auto" />
                <div className="text-xs font-semibold text-[#111114] dark:text-[#F5F5F7]">
                  {tab === 'unread' ? 'You are all caught up' : 'No notifications yet'}
                </div>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 max-w-xs mx-auto leading-relaxed">
                  {tab === 'unread'
                    ? 'All notifications in this workspace have been read.'
                    : 'Updates on requests, change proposals, quotes, projects, and billing will appear here.'}
                </p>
              </div>
            ) : (
              groupedDisplayItems.map((group) => {
                const n = group.primaryNotification;
                const isUnread = group.unreadCount > 0;
                const Icon = getCategoryIcon(n);
                const catLabel = CATEGORY_META[group.category]?.label || 'Notification';
                const isExpanded = Boolean(expandedGroupIds[group.id]);

                return (
                  <div
                    key={group.id}
                    className={`transition-colors ${
                      isUnread
                        ? 'bg-blue-500/[0.03] dark:bg-blue-400/[0.04]'
                        : ''
                    }`}
                  >
                    <div className="p-3.5 flex items-start gap-3 hover:bg-zinc-100/70 dark:hover:bg-zinc-800/40 transition-colors">
                      <div
                        className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 mt-0.5 ${getCategoryAccentClasses(
                          n,
                          isUnread,
                          group.priority,
                          group.hasActiveActionRequired
                        )}`}
                      >
                        {group.isGrouped ? (
                          <Layers className="w-4 h-4" />
                        ) : (
                          <Icon className="w-4 h-4" />
                        )}
                      </div>

                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => handleItemClick(n)}
                            className={`text-left text-xs leading-snug hover:text-[var(--yille-link)] transition-colors line-clamp-1 cursor-pointer ${
                              isUnread
                                ? 'font-semibold text-[#111114] dark:text-[#F5F5F7]'
                                : 'font-medium text-zinc-700 dark:text-zinc-300'
                            }`}
                          >
                            {group.title}
                          </button>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="text-[10px] font-mono tabular-nums text-zinc-400 dark:text-zinc-500">
                              {formatNotificationRelativeTime(group.latestCreatedAt)}
                            </span>
                            {isUnread && (
                              <span
                                aria-label="Unread notification"
                                className="w-2 h-2 rounded-full bg-[var(--accent-primary)] shrink-0"
                              />
                            )}
                          </div>
                        </div>

                        <p className="text-[11px] text-zinc-600 dark:text-zinc-400 line-clamp-2 leading-relaxed">
                          {group.summary}
                        </p>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                          <div className="flex items-center gap-2 text-[10px] text-zinc-400 dark:text-zinc-500">
                            <PriorityIndicator priority={group.priority} />
                            <span className="uppercase tracking-wider">{catLabel}</span>
                            {group.hasActiveActionRequired && (
                              <>
                                <span>·</span>
                                <span className="font-semibold text-amber-700 dark:text-amber-400">
                                  Action Required
                                </span>
                              </>
                            )}
                          </div>

                          <div className="flex items-center gap-2">
                            {group.isGrouped && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleGroupExpand(group.id);
                                }}
                                aria-expanded={isExpanded}
                                className="inline-flex items-center gap-0.5 text-[11px] font-medium text-zinc-600 dark:text-zinc-300 hover:text-[var(--yille-link)] cursor-pointer"
                              >
                                {isExpanded ? (
                                  <ChevronDown className="w-3 h-3" />
                                ) : (
                                  <ChevronRight className="w-3 h-3" />
                                )}
                                <span>
                                  {isExpanded ? 'Collapse' : `Expand (${group.count})`}
                                </span>
                              </button>
                            )}
                            {isUnread && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (group.isGrouped) {
                                    handleMarkGroup(group);
                                  } else {
                                    onMarkRead(n.id);
                                  }
                                }}
                                className="text-[10px] font-medium text-[var(--yille-link)] hover:underline cursor-pointer"
                              >
                                {group.isGrouped ? 'Mark group read' : 'Mark read'}
                              </button>
                            )}
                            {group.hasActiveActionRequired && (
                              <button
                                type="button"
                                onClick={() => handleItemClick(n)}
                                className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold rounded bg-[var(--accent-primary)] text-white cursor-pointer"
                              >
                                <span>{group.actionEvaluation.actionLabel}</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Expanded Group Children */}
                    {group.isGrouped && isExpanded && (
                      <div className="pl-11 pr-3.5 pb-3 space-y-1.5 border-t border-dashed border-[var(--border-subtle)] pt-2 bg-zinc-50/60 dark:bg-zinc-900/40">
                        {group.notifications.map((child) => {
                          const childUnread = isNotificationUnreadForUser(child, userUid);
                          return (
                            <div
                              key={child.id}
                              className="p-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] flex items-start justify-between gap-2 text-[11px]"
                            >
                              <button
                                type="button"
                                onClick={() => handleItemClick(child)}
                                className="text-left flex-1 min-w-0 space-y-0.5 cursor-pointer"
                              >
                                <div
                                  className={`truncate ${
                                    childUnread
                                      ? 'font-semibold text-[#111114] dark:text-[#F5F5F7]'
                                      : 'font-medium text-zinc-600 dark:text-zinc-400'
                                  }`}
                                >
                                  {child.title}
                                </div>
                                <div className="text-zinc-500 dark:text-zinc-400 line-clamp-1">
                                  {child.summary || child.message}
                                </div>
                              </button>
                              <div className="flex items-center gap-2 shrink-0">
                                <span className="text-[10px] font-mono tabular-nums text-zinc-400">
                                  {formatNotificationRelativeTime(child.createdAt)}
                                </span>
                                {childUnread && (
                                  <button
                                    type="button"
                                    onClick={() => onMarkRead(child.id)}
                                    className="text-[10px] font-medium text-[var(--yille-link)] hover:underline cursor-pointer"
                                  >
                                    Read
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Footer */}
          <div className="px-4 py-2.5 border-t border-[var(--border-subtle)] bg-[var(--surface-elevated)]/80 flex items-center justify-between">
            <span className="text-[11px] text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
              {actionRequiredCount > 0
                ? `${actionRequiredCount} action required · ${notifications.length} total`
                : `${notifications.length} total`}
            </span>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onOpenNotificationsPage();
              }}
              className="text-xs font-semibold text-[var(--yille-link)] hover:underline cursor-pointer"
            >
              Open Notification Center
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function NotificationsPageView({
  notifications,
  userUid,
  surface,
  loading = false,
  error = null,
  actionContext,
  notificationPreferences,
  userNotificationPreferences,
  onUpdateNotificationPreference,
  onOpenNotificationPreferences,
  onRetry,
  onMarkRead,
  onMarkGroupRead,
  onMarkAllRead,
  onSelectNotification,
}: {
  notifications: PortalNotification[];
  userUid: string;
  surface: 'studio' | 'client_portal';
  loading?: boolean;
  error?: string | null;
  actionContext?: NotificationActionEvaluationContext;
  notificationPreferences?: NotificationCategoryPreferences;
  userNotificationPreferences?: UserNotificationPreferences | null;
  onUpdateNotificationPreference?: (
    category: NotificationCategory,
    enabled: boolean,
    scope?: 'global' | 'workspace',
    targetWorkspaceId?: string
  ) => Promise<void>;
  onOpenNotificationPreferences?: () => void;
  onRetry?: () => void;
  onMarkRead: (notificationId: string) => Promise<void> | void;
  onMarkGroupRead?: (notificationIds: string[]) => Promise<void> | void;
  onMarkAllRead: () => Promise<void> | void;
  onSelectNotification: (notification: PortalNotification) => Promise<void> | void;
}) {
  const [readFilter, setReadFilter] = useState<'all' | 'unread' | 'action_required'>('all');
  const [categoryFilter, setCategoryFilter] = useState<NotificationCategory | 'all'>('all');
  const [priorityFilter, setPriorityFilter] = useState<NotificationPriority | 'all'>('all');
  const [expandedGroupIds, setExpandedGroupIds] = useState<Record<string, boolean>>({});
  const [showPreferencesPanel, setShowPreferencesPanel] = useState(false);
  const [inlinePrefScope, setInlinePrefScope] = useState<'workspace' | 'global'>('workspace');
  const [savingCategory, setSavingCategory] = useState<NotificationCategory | null>(null);
  const [visibleCount, setVisibleCount] = useState(20);
  const [markingAll, setMarkingAll] = useState(false);

  const availableCategories: Array<NotificationCategory | 'all'> = useMemo(() => {
    if (surface === 'client_portal') {
      return [
        'all',
        'requests',
        'change_requests',
        'quotes',
        'projects',
        'services',
        'billing',
      ];
    }
    return [
      'all',
      'requests',
      'change_requests',
      'quotes',
      'projects',
      'tasks',
      'services',
      'billing',
      'workspace',
    ];
  }, [surface]);

  const unreadCount = useMemo(
    () => computeUnreadNotificationCount(notifications, userUid),
    [notifications, userUid]
  );

  const actionRequiredCount = useMemo(
    () => computeActionRequiredCount(notifications, actionContext),
    [notifications, actionContext]
  );

  const filteredActionRequiredItems = useMemo(() => {
    const active = getActiveActionRequiredNotifications(notifications, actionContext);
    return active.filter(({ notification, priority }) => {
      if (categoryFilter !== 'all' && resolveNotificationCategory(notification) !== categoryFilter) {
        return false;
      }
      if (priorityFilter !== 'all' && priority !== priorityFilter) {
        return false;
      }
      return true;
    });
  }, [notifications, actionContext, categoryFilter, priorityFilter]);

  const groupedDisplayItems = useMemo(() => {
    const filtered = notifications.filter((n) => {
      if (readFilter === 'unread' && !isNotificationUnreadForUser(n, userUid)) {
        return false;
      }
      if (categoryFilter !== 'all' && resolveNotificationCategory(n) !== categoryFilter) {
        return false;
      }
      if (priorityFilter !== 'all' && resolveNotificationPriority(n) !== priorityFilter) {
        return false;
      }
      return true;
    });

    return groupNotificationsSmart({
      notifications: filtered,
      userUid,
      actionContext,
    });
  }, [notifications, readFilter, categoryFilter, priorityFilter, userUid, actionContext]);

  const paginatedGroups = useMemo(
    () => groupedDisplayItems.slice(0, visibleCount),
    [groupedDisplayItems, visibleCount]
  );

  const handleMarkAll = async () => {
    if (unreadCount === 0 || markingAll) return;
    setMarkingAll(true);
    try {
      await onMarkAllRead();
    } finally {
      setMarkingAll(false);
    }
  };

  const handleMarkGroup = async (group: NotificationDisplayGroup) => {
    const ids = group.notifications
      .filter((n) => isNotificationUnreadForUser(n, userUid))
      .map((n) => n.id);
    if (ids.length === 0) return;
    if (onMarkGroupRead) {
      await onMarkGroupRead(ids);
    } else {
      for (const id of ids) {
        await onMarkRead(id);
      }
    }
  };

  const effectivePrefs = useMemo(() => {
    if (userNotificationPreferences !== undefined) {
      return inlinePrefScope === 'global'
        ? resolveEffectiveNotificationPreferences({ preferences: userNotificationPreferences })
        : resolveEffectiveNotificationPreferences({
            preferences: userNotificationPreferences,
            workspaceId: actionContext?.workspaceId,
          });
    }
    return notificationPreferences || DEFAULT_NOTIFICATION_CATEGORY_PREFERENCES;
  }, [
    userNotificationPreferences,
    inlinePrefScope,
    actionContext?.workspaceId,
    notificationPreferences,
  ]);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="yille-page-title text-[#111114] dark:text-[#F5F5F7]">
            Notification Center
          </h2>
          <p className="text-xs text-zinc-600 dark:text-zinc-400">
            Real-time operational updates, priorities, and unresolved action items for your{' '}
            {surface === 'client_portal' ? 'Client Portal organization' : 'studio workspace'}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          <div
            className="inline-flex items-center gap-1 p-1 rounded-xl liquid-glass-control max-w-full overflow-x-auto scrollbar-none"
            role="tablist"
            aria-label="Filter notifications by state"
          >
            <button
              type="button"
              role="tab"
              aria-selected={readFilter === 'all'}
              onClick={() => {
                setReadFilter('all');
                setVisibleCount(20);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all cursor-pointer ${
                readFilter === 'all'
                  ? 'bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] font-semibold shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-[#111114] dark:hover:text-[#F5F5F7]'
              }`}
            >
              All ({notifications.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={readFilter === 'unread'}
              onClick={() => {
                setReadFilter('unread');
                setVisibleCount(20);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all cursor-pointer ${
                readFilter === 'unread'
                  ? 'bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] font-semibold shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-[#111114] dark:hover:text-[#F5F5F7]'
              }`}
            >
              Unread ({unreadCount})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={readFilter === 'action_required'}
              onClick={() => {
                setReadFilter('action_required');
                setVisibleCount(20);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
                readFilter === 'action_required'
                  ? 'bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] font-semibold shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-[#111114] dark:hover:text-[#F5F5F7]'
              }`}
            >
              <span>Action Required</span>
              <span className="font-mono tabular-nums">({actionRequiredCount})</span>
            </button>
          </div>

          {(onUpdateNotificationPreference || onOpenNotificationPreferences) && (
            <button
              type="button"
              onClick={() => {
                if (onUpdateNotificationPreference) {
                  setShowPreferencesPanel((prev) => !prev);
                } else if (onOpenNotificationPreferences) {
                  onOpenNotificationPreferences();
                }
              }}
              aria-expanded={showPreferencesPanel}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg yille-btn-secondary whitespace-nowrap shrink-0 cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Preferences</span>
            </button>
          )}

          <button
            type="button"
            disabled={unreadCount === 0 || markingAll}
            onClick={handleMarkAll}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg yille-btn-secondary disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <CheckCheck className="w-3.5 h-3.5" />
            <span>{markingAll ? 'Marking all...' : 'Mark all as read'}</span>
          </button>
        </div>
      </div>

      {/* Collapsible Inline Notification Preferences Panel */}
      {showPreferencesPanel && onUpdateNotificationPreference && (
        <section
          aria-label="Notification Category Preferences"
          className="rounded-xl yille-solid-card p-5 border border-[var(--border-subtle)] space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
                Notification Category Preferences
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Choose which optional categories appear in your Notification Center. Essential
                security, role, and access alerts cannot be disabled.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
              <div
                className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-[var(--surface-elevated)] border border-[var(--border-subtle)]"
                role="group"
                aria-label="Inline notification preference scope"
              >
                <button
                  type="button"
                  onClick={() => setInlinePrefScope('workspace')}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer ${
                    inlinePrefScope === 'workspace'
                      ? 'bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] font-semibold shadow-2xs'
                      : 'text-zinc-500 dark:text-zinc-400 hover:text-[#111114] dark:hover:text-[#F5F5F7]'
                  }`}
                >
                  This Workspace
                </button>
                <button
                  type="button"
                  onClick={() => setInlinePrefScope('global')}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer ${
                    inlinePrefScope === 'global'
                      ? 'bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] font-semibold shadow-2xs'
                      : 'text-zinc-500 dark:text-zinc-400 hover:text-[#111114] dark:hover:text-[#F5F5F7]'
                  }`}
                >
                  All Workspaces
                </button>
              </div>
              {onOpenNotificationPreferences && (
                <button
                  type="button"
                  onClick={onOpenNotificationPreferences}
                  className="text-xs font-medium text-[var(--yille-link)] hover:underline cursor-pointer"
                >
                  Open Account Settings
                </button>
              )}
            </div>
          </div>

          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            {inlinePrefScope === 'global'
              ? 'Default notification settings for all your workspaces. Individual workspace settings can override these defaults.'
              : 'Customize notifications for this workspace without affecting your other workspaces.'}
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {ALL_NOTIFICATION_CATEGORIES.filter((cat) =>
              surface === 'client_portal' ? cat !== 'tasks' && cat !== 'workspace' : true
            ).map((cat) => {
              const meta = CATEGORY_META[cat];
              const enabled = effectivePrefs[cat] !== false;
              const isSaving = savingCategory === cat;
              const hasWsOverride = hasWorkspaceNotificationOverride(
                userNotificationPreferences,
                actionContext?.workspaceId,
                cat
              );
              const switchId = `inline-notif-switch-${cat}`;
              const descId = `inline-notif-desc-${cat}`;
              return (
                <div
                  key={cat}
                  className="p-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] flex items-start justify-between gap-3 text-xs"
                >
                  <div className="min-w-0 space-y-0.5">
                    <label
                      htmlFor={switchId}
                      className="font-semibold text-[#111114] dark:text-[#F5F5F7] cursor-pointer flex flex-wrap items-center gap-1.5"
                    >
                      <span>{meta.label}</span>
                      {inlinePrefScope === 'workspace' && userNotificationPreferences !== undefined && (
                        <span
                          className={`px-1.5 py-0.2 text-[10px] font-medium rounded ${
                            hasWsOverride
                              ? 'bg-[#0066DD]/10 text-[#0066DD] dark:bg-[#0A84FF]/15 dark:text-[#64AAFF]'
                              : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400'
                          }`}
                        >
                          {hasWsOverride ? 'Custom' : 'Inherited'}
                        </span>
                      )}
                    </label>
                    <div
                      id={descId}
                      className="text-[11px] text-zinc-500 dark:text-zinc-400 line-clamp-2"
                    >
                      {meta.description}
                    </div>
                  </div>
                  <Switch
                    id={switchId}
                    aria-label={`Toggle ${meta.label} notifications`}
                    aria-describedby={descId}
                    checked={enabled}
                    disabled={isSaving}
                    loading={isSaving}
                    className="mt-0.5"
                    onCheckedChange={async (nextVal) => {
                      setSavingCategory(cat);
                      try {
                        await onUpdateNotificationPreference(
                          cat,
                          nextVal,
                          inlinePrefScope,
                          actionContext?.workspaceId
                        );
                      } finally {
                        setSavingCategory(null);
                      }
                    }}
                  />
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Category & Priority Filter Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-1">
        <div
          className="flex items-center gap-1.5 overflow-x-auto pb-1"
          role="tablist"
          aria-label="Filter notifications by category"
        >
          {availableCategories.map((cat) => {
            const meta = CATEGORY_META[cat];
            const Icon = meta.icon;
            const active = categoryFilter === cat;
            return (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setCategoryFilter(cat);
                  setVisibleCount(20);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 font-semibold'
                    : 'bg-[var(--surface-solid)] border border-[var(--border-subtle)] text-zinc-600 dark:text-zinc-400 hover:text-[#111114] dark:hover:text-[#F5F5F7]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{meta.label}</span>
              </button>
            );
          })}
        </div>

        <div
          className="inline-flex items-center gap-1 self-start lg:self-auto shrink-0"
          role="group"
          aria-label="Filter notifications by priority"
        >
          {(
            [
              { id: 'all', label: 'All Priorities' },
              { id: 'important', label: 'Important' },
              { id: 'normal', label: 'Normal' },
              { id: 'informational', label: 'Informational' },
            ] as const
          ).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPriorityFilter(p.id)}
              className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer ${
                priorityFilter === p.id
                  ? 'bg-zinc-200 dark:bg-zinc-800 text-[#111114] dark:text-[#F5F5F7] font-semibold'
                  : 'text-zinc-500 dark:text-zinc-400 hover:text-[#111114] dark:hover:text-[#F5F5F7]'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main List Card */}
      <div className="rounded-xl yille-solid-card border border-[var(--border-subtle)] overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-4" aria-label="Loading notifications">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="flex items-start gap-3.5 animate-pulse">
                <div className="w-9 h-9 rounded-lg bg-zinc-200 dark:bg-zinc-800 shrink-0" />
                <div className="flex-1 space-y-2 py-1">
                  <div className="h-3.5 bg-zinc-200 dark:bg-zinc-800 rounded w-1/3" />
                  <div className="h-3 bg-zinc-200 dark:bg-zinc-800 rounded w-2/3" />
                </div>
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="p-10 text-center space-y-3">
            <AlertCircle className="w-8 h-8 text-red-500 mx-auto" />
            <div className="text-sm font-semibold text-[#111114] dark:text-[#F5F5F7]">
              Unable to load notifications
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">{error}</p>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg yille-btn-secondary cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry</span>
              </button>
            )}
          </div>
        ) : readFilter === 'action_required' ? (
          filteredActionRequiredItems.length === 0 ? (
            <div className="p-12 text-center space-y-2">
              <Check className="w-8 h-8 text-emerald-500 mx-auto" />
              <div className="text-sm font-semibold text-[#111114] dark:text-[#F5F5F7]">
                No unresolved actions required
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-md mx-auto leading-relaxed">
                Reading a notification never hides an open action. Items remain here until the
                underlying request, proposal, quote, task, project action, or invoice is resolved.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {filteredActionRequiredItems.map(({ notification: n, evaluation, priority }) => {
                const isUnread = isNotificationUnreadForUser(n, userUid);
                const Icon = getCategoryIcon(n);
                const cat = resolveNotificationCategory(n);
                const catLabel = CATEGORY_META[cat]?.label || 'Notification';

                return (
                  <div
                    key={n.id}
                    className={`p-4 sm:px-6 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                      isUnread
                        ? 'bg-blue-500/[0.03] dark:bg-blue-400/[0.04] hover:bg-zinc-100/70 dark:hover:bg-zinc-800/40'
                        : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/30'
                    }`}
                  >
                    <div className="flex items-start gap-3.5 min-w-0 flex-1">
                      <div
                        className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 mt-0.5 ${getCategoryAccentClasses(
                          n,
                          isUnread,
                          priority,
                          true
                        )}`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <PriorityIndicator priority={priority} />
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                            {catLabel}
                          </span>
                          <span className="text-zinc-300 dark:text-zinc-700">·</span>
                          <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                            {evaluation.status === 'in_progress'
                              ? 'Action In Progress'
                              : 'Action Required'}
                          </span>
                          <span className="text-zinc-300 dark:text-zinc-700">·</span>
                          <span className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400 inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {formatNotificationRelativeTime(n.createdAt)}
                          </span>
                          {isUnread && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--accent-primary)]">
                              <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent-primary)]" />
                              Unread
                            </span>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={async () => {
                            if (isUnread) {
                              await onMarkRead(n.id);
                            }
                            await onSelectNotification(n);
                          }}
                          className="text-left text-sm font-semibold text-[#111114] dark:text-[#F5F5F7] hover:text-[var(--yille-link)] transition-colors block cursor-pointer"
                        >
                          {n.title}
                        </button>

                        <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                          {n.summary || n.message}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 self-end sm:self-center shrink-0">
                      {isUnread && (
                        <button
                          type="button"
                          onClick={() => onMarkRead(n.id)}
                          className="px-3 py-1.5 text-xs font-medium rounded-lg yille-btn-secondary cursor-pointer"
                        >
                          Mark read
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={async () => {
                          if (isUnread) {
                            await onMarkRead(n.id);
                          }
                          await onSelectNotification(n);
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg yille-btn-primary cursor-pointer"
                      >
                        <span>{evaluation.actionLabel}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : groupedDisplayItems.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <Bell className="w-8 h-8 text-zinc-400 mx-auto" />
            <div className="text-sm font-semibold text-[#111114] dark:text-[#F5F5F7]">
              No matching notifications
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">
              {readFilter === 'unread' || categoryFilter !== 'all' || priorityFilter !== 'all'
                ? 'No notifications match your current filter selection.'
                : 'New notifications will appear here automatically as workspace activity occurs.'}
            </p>
            {(readFilter !== 'all' || categoryFilter !== 'all' || priorityFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setReadFilter('all');
                  setCategoryFilter('all');
                  setPriorityFilter('all');
                }}
                className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg yille-btn-secondary cursor-pointer"
              >
                Reset filters
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)]">
            {paginatedGroups.map((group) => {
              const n = group.primaryNotification;
              const isUnread = group.unreadCount > 0;
              const Icon = getCategoryIcon(n);
              const catLabel = CATEGORY_META[group.category]?.label || 'Notification';
              const isExpanded = Boolean(expandedGroupIds[group.id]);

              return (
                <div
                  key={group.id}
                  className={`transition-colors ${
                    isUnread ? 'bg-blue-500/[0.03] dark:bg-blue-400/[0.04]' : ''
                  }`}
                >
                  <div className="p-4 sm:px-6 hover:bg-zinc-50 dark:hover:bg-zinc-800/30 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-start gap-3.5 min-w-0 flex-1">
                      <div
                        className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 mt-0.5 ${getCategoryAccentClasses(
                          n,
                          isUnread,
                          group.priority,
                          group.hasActiveActionRequired
                        )}`}
                      >
                        {group.isGrouped ? (
                          <Layers className="w-4 h-4" />
                        ) : (
                          <Icon className="w-4 h-4" />
                        )}
                      </div>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <PriorityIndicator priority={group.priority} />
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                            {catLabel}
                          </span>
                          {group.isGrouped && (
                            <>
                              <span className="text-zinc-300 dark:text-zinc-700">·</span>
                              <span className="text-[11px] font-mono tabular-nums font-medium text-zinc-600 dark:text-zinc-300">
                                {group.count} grouped updates
                              </span>
                            </>
                          )}
                          {group.hasActiveActionRequired && (
                            <>
                              <span className="text-zinc-300 dark:text-zinc-700">·</span>
                              <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                                Action Required
                              </span>
                            </>
                          )}
                          <span className="text-zinc-300 dark:text-zinc-700">·</span>
                          <span className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400 inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {formatNotificationRelativeTime(group.latestCreatedAt)}
                          </span>
                          {isUnread && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--accent-primary)]">
                              <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent-primary)]" />
                              {group.isGrouped ? `${group.unreadCount} Unread` : 'Unread'}
                            </span>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={async () => {
                            if (isNotificationUnreadForUser(n, userUid)) {
                              await onMarkRead(n.id);
                            }
                            await onSelectNotification(n);
                          }}
                          className={`text-left text-sm hover:text-[var(--yille-link)] transition-colors block cursor-pointer ${
                            isUnread
                              ? 'font-semibold text-[#111114] dark:text-[#F5F5F7]'
                              : 'font-medium text-zinc-700 dark:text-zinc-300'
                          }`}
                        >
                          {group.title}
                        </button>

                        <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                          {group.summary}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                      {group.isGrouped && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedGroupIds((prev) => ({
                              ...prev,
                              [group.id]: !prev[group.id],
                            }))
                          }
                          aria-expanded={isExpanded}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg yille-btn-secondary cursor-pointer"
                        >
                          {isExpanded ? (
                            <ChevronDown className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5" />
                          )}
                          <span>{isExpanded ? 'Collapse' : `Expand (${group.count})`}</span>
                        </button>
                      )}
                      {isUnread && (
                        <button
                          type="button"
                          onClick={() => {
                            if (group.isGrouped) {
                              handleMarkGroup(group);
                            } else {
                              onMarkRead(n.id);
                            }
                          }}
                          className="px-2.5 py-1.5 text-xs font-medium rounded-lg yille-btn-secondary cursor-pointer"
                        >
                          {group.isGrouped ? 'Mark group read' : 'Mark read'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={async () => {
                          if (isNotificationUnreadForUser(n, userUid)) {
                            await onMarkRead(n.id);
                          }
                          await onSelectNotification(n);
                        }}
                        className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer ${
                          group.hasActiveActionRequired
                            ? 'yille-btn-primary font-semibold'
                            : 'yille-btn-secondary'
                        }`}
                      >
                        <span>
                          {group.hasActiveActionRequired
                            ? group.actionEvaluation.actionLabel
                            : 'Open'}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Expanded Group Items */}
                  {group.isGrouped && isExpanded && (
                    <div className="px-4 sm:px-6 pb-4 pt-2 pl-12 sm:pl-16 space-y-2 border-t border-dashed border-[var(--border-subtle)] bg-zinc-50/60 dark:bg-zinc-900/40">
                      {group.notifications.map((child) => {
                        const childUnread = isNotificationUnreadForUser(child, userUid);
                        return (
                          <div
                            key={child.id}
                            className="p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-solid)] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                          >
                            <div className="space-y-0.5 min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <span
                                  className={
                                    childUnread
                                      ? 'font-semibold text-[#111114] dark:text-[#F5F5F7]'
                                      : 'font-medium text-zinc-700 dark:text-zinc-300'
                                  }
                                >
                                  {child.title}
                                </span>
                                <span className="text-[11px] font-mono tabular-nums text-zinc-400">
                                  · {formatNotificationRelativeTime(child.createdAt)}
                                </span>
                              </div>
                              <p className="text-zinc-500 dark:text-zinc-400">
                                {child.summary || child.message}
                              </p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              {childUnread && (
                                <button
                                  type="button"
                                  onClick={() => onMarkRead(child.id)}
                                  className="px-2.5 py-1 text-[11px] font-medium rounded-md yille-btn-secondary cursor-pointer"
                                >
                                  Mark read
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={async () => {
                                  if (childUnread) {
                                    await onMarkRead(child.id);
                                  }
                                  await onSelectNotification(child);
                                }}
                                className="px-2.5 py-1 text-[11px] font-medium rounded-md yille-btn-secondary cursor-pointer"
                              >
                                Open
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Pagination Footer */}
        {readFilter !== 'action_required' && groupedDisplayItems.length > visibleCount && (
          <div className="p-4 border-t border-[var(--border-subtle)] bg-[var(--surface-elevated)]/50 text-center">
            <button
              type="button"
              onClick={() => setVisibleCount((prev) => prev + 20)}
              className="px-4 py-2 text-xs font-medium rounded-lg yille-btn-secondary cursor-pointer"
            >
              Load more ({groupedDisplayItems.length - visibleCount} remaining)
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
