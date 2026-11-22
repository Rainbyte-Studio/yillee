import React from 'react';
import {
  AlertTriangle,
  Archive,
  Ban,
  CheckCircle2,
  Clock,
  FileCheck2,
  FileText,
  Globe,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  Send,
  ShieldAlert,
  Sparkles,
  Wrench,
} from 'lucide-react';
import {
  ClientStatus,
  DerivedChargeStatus,
  DerivedRenewalWindow,
  DerivedServiceBillingStatus,
  ProjectStatus,
  QuoteStatus,
  ServiceStatus,
  TaskPriority,
  TaskStatus,
  WebsiteStatus,
} from '../types/domain';

/**
 * Accessible status indicators that always pair an explicit icon with plain text.
 * Uses semantic colors purposefully (Green = paid/active/complete, Amber = warning/due soon, Red = overdue/urgent, Blue = active progress, Neutral = planned/archived/cancelled) and distinguishes overdue states beyond color alone.
 */

export function ChargeStatusLabel({ status }: { status: DerivedChargeStatus }) {
  switch (status) {
    case 'paid':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap shrink-0">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Paid</span>
        </span>
      );
    case 'partially_paid':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0066CC] dark:text-[#409CFF] whitespace-nowrap shrink-0">
          <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Partially paid</span>
        </span>
      );
    case 'overdue':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 dark:text-red-400 underline decoration-red-500/45 underline-offset-4 whitespace-nowrap shrink-0">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Overdue</span>
        </span>
      );
    case 'void':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 dark:text-zinc-500 line-through whitespace-nowrap shrink-0">
          <Ban className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Void</span>
        </span>
      );
    case 'unpaid':
    default:
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400 whitespace-nowrap shrink-0">
          <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Unpaid</span>
        </span>
      );
  }
}

export function ServiceBillingStatusLabel({
  status,
  isSharedCharge = false,
}: {
  status: DerivedServiceBillingStatus;
  isSharedCharge?: boolean;
}) {
  if (status === 'not_billed') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 dark:text-zinc-400 whitespace-nowrap shrink-0">
        <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Not billed</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 flex-wrap">
      <ChargeStatusLabel status={status} />
      {isSharedCharge && (
        <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
          (shared charge)
        </span>
      )}
    </span>
  );
}

export function ProjectStatusLabel({ status }: { status: ProjectStatus }) {
  switch (status) {
    case 'completed':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap shrink-0">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Completed</span>
        </span>
      );
    case 'in_progress':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0066CC] dark:text-[#409CFF] whitespace-nowrap shrink-0">
          <PlayCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>In progress</span>
        </span>
      );
    case 'awaiting_client':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400 whitespace-nowrap shrink-0">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Awaiting client</span>
        </span>
      );
    case 'ready_for_review':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0066CC] dark:text-[#409CFF] whitespace-nowrap shrink-0">
          <FileCheck2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Ready for review</span>
        </span>
      );
    case 'cancelled':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 dark:text-zinc-500 line-through whitespace-nowrap shrink-0">
          <Ban className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Cancelled</span>
        </span>
      );
    case 'planned':
    default:
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-300 whitespace-nowrap shrink-0">
          <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Planned</span>
        </span>
      );
  }
}

export function ServiceStatusLabel({ status }: { status: ServiceStatus }) {
  switch (status) {
    case 'active':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap shrink-0">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Active</span>
        </span>
      );
    case 'completed':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap shrink-0">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Completed</span>
        </span>
      );
    case 'in_progress':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0066CC] dark:text-[#409CFF] whitespace-nowrap shrink-0">
          <PlayCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>In progress</span>
        </span>
      );
    case 'proposed':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0066CC] dark:text-[#409CFF] whitespace-nowrap shrink-0">
          <FileText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Proposed</span>
        </span>
      );
    case 'pending_activation':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400 whitespace-nowrap shrink-0">
          <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Pending activation</span>
        </span>
      );
    case 'paused':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-400 whitespace-nowrap shrink-0">
          <PauseCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Paused</span>
        </span>
      );
    case 'cancelled':
    default:
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 dark:text-zinc-500 line-through whitespace-nowrap shrink-0">
          <Ban className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Cancelled</span>
        </span>
      );
  }
}

export function QuoteStatusLabel({ status }: { status: QuoteStatus }) {
  switch (status) {
    case 'accepted':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap shrink-0">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Accepted</span>
        </span>
      );
    case 'sent':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0066CC] dark:text-[#409CFF] whitespace-nowrap shrink-0">
          <Send className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Sent</span>
        </span>
      );
    case 'expired':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400 whitespace-nowrap shrink-0">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Expired</span>
        </span>
      );
    case 'declined':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 dark:text-zinc-500 line-through whitespace-nowrap shrink-0">
          <Ban className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Declined</span>
        </span>
      );
    case 'draft':
    default:
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-300 whitespace-nowrap shrink-0">
          <FileText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Draft</span>
        </span>
      );
  }
}

export function RenewalWindowLabel({
  window,
  daysUntilRenewal,
}: {
  window: DerivedRenewalWindow;
  daysUntilRenewal: number;
}) {
  if (window === 'inactive') {
    return <span className="text-xs text-zinc-400 dark:text-zinc-500">Not scheduled</span>;
  }
  if (window === 'overdue_unresolved') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 dark:text-red-400 underline decoration-red-500/45 underline-offset-4 whitespace-nowrap shrink-0">
        <ShieldAlert className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Past due ({Math.abs(daysUntilRenewal)}d ago)</span>
      </span>
    );
  }
  if (window === 'due_7' || window === 'due_15') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-400 whitespace-nowrap shrink-0">
        <RefreshCw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>In {daysUntilRenewal}d</span>
      </span>
    );
  }
  if (window === 'due_30') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0066CC] dark:text-[#409CFF] whitespace-nowrap shrink-0">
        <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>In {daysUntilRenewal}d</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-400 whitespace-nowrap shrink-0">
      <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>In {daysUntilRenewal}d</span>
    </span>
  );
}

export function WebsiteStatusLabel({ status }: { status: WebsiteStatus }) {
  switch (status) {
    case 'live':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap shrink-0">
          <Globe className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Live</span>
        </span>
      );
    case 'launching':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0066CC] dark:text-[#409CFF] whitespace-nowrap shrink-0">
          <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Launching</span>
        </span>
      );
    case 'maintenance':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400 whitespace-nowrap shrink-0">
          <Wrench className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Maintenance</span>
        </span>
      );
    case 'retired':
    default:
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 dark:text-zinc-500 whitespace-nowrap shrink-0">
          <Archive className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Retired</span>
        </span>
      );
  }
}

export function ClientStatusLabel({ status }: { status: ClientStatus }) {
  if (status === 'archived') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 dark:text-zinc-400 whitespace-nowrap shrink-0">
        <Archive className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Archived</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap shrink-0">
      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>Active</span>
    </span>
  );
}

export function TaskStatusLabel({ status }: { status: TaskStatus }) {
  switch (status) {
    case 'done':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap shrink-0">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Done</span>
        </span>
      );
    case 'in_progress':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0066CC] dark:text-[#409CFF] whitespace-nowrap shrink-0">
          <PlayCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>In progress</span>
        </span>
      );
    case 'waiting':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400 whitespace-nowrap shrink-0">
          <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Waiting</span>
        </span>
      );
    case 'todo':
    default:
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-300 whitespace-nowrap shrink-0">
          <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>To do</span>
        </span>
      );
  }
}

export function TaskPriorityLabel({ priority }: { priority: TaskPriority }) {
  switch (priority) {
    case 'urgent':
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 dark:text-red-400 underline decoration-red-500/45 underline-offset-4 whitespace-nowrap shrink-0">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Urgent</span>
        </span>
      );
    case 'high':
      return (
        <span className="text-xs font-medium text-amber-700 dark:text-amber-400 whitespace-nowrap shrink-0">
          High
        </span>
      );
    case 'medium':
      return (
        <span className="text-xs text-zinc-600 dark:text-zinc-300 whitespace-nowrap shrink-0">
          Medium
        </span>
      );
    case 'low':
    default:
      return (
        <span className="text-xs text-zinc-400 dark:text-zinc-500 whitespace-nowrap shrink-0">
          Low
        </span>
      );
  }
}

export function DemoRecordTag() {
  return (
    <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 shrink-0">
      [DEMO]
    </span>
  );
}

export function StatusDotLabel({
  tone,
  label,
}: {
  tone: 'emerald' | 'blue' | 'amber' | 'red' | 'slate';
  label: string;
}) {
  switch (tone) {
    case 'emerald':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap shrink-0">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span className="capitalize">{label}</span>
        </span>
      );
    case 'blue':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0066CC] dark:text-[#409CFF] whitespace-nowrap shrink-0">
          <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span className="capitalize">{label}</span>
        </span>
      );
    case 'red':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 dark:text-red-400 underline decoration-red-500/45 underline-offset-4 whitespace-nowrap shrink-0">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span className="capitalize">{label}</span>
        </span>
      );
    case 'amber':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400 whitespace-nowrap shrink-0">
          <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span className="capitalize">{label}</span>
        </span>
      );
    case 'slate':
    default:
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 dark:text-zinc-400 whitespace-nowrap shrink-0">
          <Archive className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span className="capitalize">{label}</span>
        </span>
      );
  }
}
