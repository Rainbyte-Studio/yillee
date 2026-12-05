import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpRight,
  Ban,
  Building2,
  Check,
  CheckCircle2,
  ChevronRight,
  DollarSign,
  Edit3,
  ExternalLink,
  Globe,
  Inbox,
  Link2,
  Mail,
  Phone,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  Client,
  Lead,
  LeadStatus,
  ManualLeadChannel,
  ManualLeadCreateInput,
  ManualLeadUpdateInput,
  Workspace,
} from '../types/domain';
import {
  findPotentialDuplicateClientsForLead,
  formatLeadSourceBadge,
  formatLeadStatusLabel,
  formatManualLeadChannelLabel,
  getLeadStatusBadgeStyle,
  MANUAL_LEAD_CHANNELS,
  validateManualLeadInput,
} from '../domain/businessLogic';

const PRESET_LEAD_SERVICES = [
  'Website Design & Development',
  'E-Commerce Store',
  'Website Redesign',
  'Web Application',
  'UI/UX & Brand Identity',
  'Hosting & Care Plan',
  'SEO & Performance',
  'Custom Integration',
];

const BUDGET_PRESETS = [
  '< €2,500',
  '€2,500 – €5,000',
  '€5,000 – €10,000',
  '€10,000 – €25,000',
  '€25,000+',
];

const TIMELINE_PRESETS = ['ASAP', '1–2 Months', '2–3 Months', '3–6 Months', 'Flexible'];

const CLOSED_REASON_PRESETS = [
  'No response after follow-up',
  'Budget mismatch',
  'Timeline mismatch',
  'Selected another provider',
  'Project postponed / cancelled',
  'Duplicate or spam inquiry',
];

interface LeadsViewProps {
  workspace: Workspace;
  leads: Lead[];
  notificationTarget?: { workspaceId: string; leadId: string } | null;
  clients: Client[];
  loading?: boolean;
  loadError?: string | null;
  permissionDenied?: boolean;
  onActivate?: () => void;
  onRetry?: () => void;
  onCreateManualLead?: (input: ManualLeadCreateInput, clientRequestId?: string) => Promise<Lead>;
  onUpdateLeadDetails?: (lead: Lead, input: ManualLeadUpdateInput) => Promise<void>;
  onUpdateLeadStatus: (leadId: string, status: LeadStatus, closedReason?: string) => Promise<void>;
  onUpdateLeadNotes: (leadId: string, internalNotes: string) => Promise<void>;
  onConvertLeadToClient: (params: {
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
  }) => Promise<{ client: Client | null; targetClientId: string; targetClientName: string }>;
  onSelectClient?: (clientId: string) => void;
  onNavigateToQuotes?: (defaultClientId?: string) => void;
}

export function LeadsView({
  workspace,
  notificationTarget,
  leads,
  clients,
  loading = false,
  loadError = null,
  permissionDenied = false,
  onActivate,
  onRetry,
  onCreateManualLead,
  onUpdateLeadDetails,
  onUpdateLeadStatus,
  onUpdateLeadNotes,
  onConvertLeadToClient,
  onSelectClient,
  onNavigateToQuotes,
}: LeadsViewProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | LeadStatus>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'manual' | 'webhook'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [editingLead, setEditingLead] = useState<Lead | null>(null);
  const [closingLead, setClosingLead] = useState<Lead | null>(null);
  const [convertModalLead, setConvertModalLead] = useState<Lead | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    onActivate?.();
  }, [onActivate, workspace.id]);

  // Status counts
  const counts = useMemo(() => {
    const res = {
      all: leads.length,
      new: 0,
      contacted: 0,
      qualified: 0,
      converted: 0,
      closed: 0,
    };
    for (const lead of leads) {
      if (lead.status in res) {
        res[lead.status]++;
      }
    }
    return res;
  }, [leads]);

  // Filtered and searched leads
  const filteredLeads = useMemo(() => {
    return leads.filter((lead) => {
      if (statusFilter !== 'all' && lead.status !== statusFilter) {
        return false;
      }
      if (sourceFilter === 'manual' && lead.source !== 'manual') {
        return false;
      }
      if (sourceFilter === 'webhook' && lead.source === 'manual') {
        return false;
      }
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      const channelLabel = lead.leadChannel
        ? formatManualLeadChannelLabel(lead.leadChannel).toLowerCase()
        : '';
      return (
        lead.contactName.toLowerCase().includes(q) ||
        (lead.companyName && lead.companyName.toLowerCase().includes(q)) ||
        lead.contactEmail.toLowerCase().includes(q) ||
        (lead.contactPhone && lead.contactPhone.toLowerCase().includes(q)) ||
        lead.inquiryId.toLowerCase().includes(q) ||
        lead.source.toLowerCase().includes(q) ||
        channelLabel.includes(q) ||
        (lead.projectTitle && lead.projectTitle.toLowerCase().includes(q)) ||
        lead.projectBrief.toLowerCase().includes(q) ||
        lead.selectedServices.some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [leads, statusFilter, sourceFilter, searchQuery]);

  useEffect(() => {
    setSelectedLeadId(notificationTarget?.workspaceId === workspace.id ? notificationTarget.leadId : null);
  }, [notificationTarget, workspace.id]);

  const activeLead = useMemo(() => {
    return leads.find((l) => l.id === selectedLeadId) || null;
  }, [leads, selectedLeadId]);

  const handleStatusChange = async (lead: Lead, nextStatus: LeadStatus) => {
    if (nextStatus === 'converted') {
      setConvertModalLead(lead);
      return;
    }
    if (nextStatus === 'closed') {
      setClosingLead(lead);
      return;
    }
    try {
      setActionError(null);
      await onUpdateLeadStatus(lead.id, nextStatus);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to update status');
    }
  };

  return (
    <div className="space-y-6 pb-16">
      {/* 1. Header & Prominent + New Lead Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-2xl font-bold font-display tracking-tight text-[#111114] dark:text-[#F5F5F7]">
              Inquiries & Leads
            </h1>
            <span className="text-xs px-2 py-0.5 rounded-md font-mono bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-500/20">
              Rainbyte Studio Connected
            </span>
          </div>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1">
            Capture studio leads manually or receive prospective briefs automatically via authenticated website webhook.
          </p>
        </div>

        {onCreateManualLead && (
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => {
                setActionError(null);
                setIsCreateModalOpen(true);
              }}
              className="py-2 px-4 rounded-xl yille-btn-primary text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs"
            >
              <Plus className="w-4 h-4" />
              <span>New Lead</span>
            </button>
          </div>
        )}
      </div>

      {loadError && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm text-amber-900 dark:text-amber-200"
        >
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            <div className="space-y-0.5">
              <div className="font-semibold text-xs">
                {permissionDenied
                  ? 'Leads Firestore Permissions Pending Deployment'
                  : 'Unable to Load Workspace Leads'}
              </div>
              <p className="text-xs text-amber-800/90 dark:text-amber-200/90 leading-relaxed">
                {loadError}
              </p>
            </div>
          </div>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-zinc-900 border border-amber-500/30 text-amber-900 dark:text-amber-200 hover:bg-amber-50 dark:hover:bg-zinc-800 transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
          )}
        </div>
      )}

      {actionError && (
        <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-between text-sm text-rose-700 dark:text-rose-300">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{actionError}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="text-xs font-semibold hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* KPI Metric Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] space-y-1">
          <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Total Leads</div>
          <div className="text-2xl font-bold font-display tabular-nums text-[#111114] dark:text-[#F5F5F7]">
            {counts.all}
          </div>
          <div className="text-[11px] text-zinc-500">Manual & webhook inquiries</div>
        </div>

        <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] space-y-1">
          <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Action Required</div>
          <div className="text-2xl font-bold font-display tabular-nums text-blue-600 dark:text-blue-400">
            {counts.new}
          </div>
          <div className="text-[11px] text-zinc-500">Uncontacted new leads</div>
        </div>

        <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] space-y-1">
          <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Qualified Pipeline</div>
          <div className="text-2xl font-bold font-display tabular-nums text-purple-600 dark:text-purple-400">
            {counts.qualified}
          </div>
          <div className="text-[11px] text-zinc-500">Ready for scoping & proposal</div>
        </div>

        <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] space-y-1">
          <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Converted Clients</div>
          <div className="text-2xl font-bold font-display tabular-nums text-emerald-600 dark:text-emerald-400">
            {counts.converted}
          </div>
          <div className="text-[11px] text-zinc-500">Transferred into studio roster</div>
        </div>
      </div>

      {/* 2. Filter Tabs, Source Filter & Search Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        {/* Interactive Segmented Filter Tabs */}
        <div className="flex items-center gap-1 p-1 bg-zinc-100 dark:bg-zinc-800/60 rounded-xl overflow-x-auto max-w-full">
          {(
            [
              { id: 'all', label: 'All', count: counts.all },
              { id: 'new', label: 'New', count: counts.new },
              { id: 'contacted', label: 'Contacted', count: counts.contacted },
              { id: 'qualified', label: 'Qualified', count: counts.qualified },
              { id: 'converted', label: 'Converted', count: counts.converted },
              { id: 'closed', label: 'Closed', count: counts.closed },
            ] as const
          ).map((tab) => {
            const isActive = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap flex items-center gap-1.5 ${
                  isActive
                    ? 'bg-white dark:bg-zinc-900 text-[#111114] dark:text-[#F5F5F7] shadow-xs'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full tabular-nums ${
                    isActive
                      ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200'
                      : 'bg-zinc-200/60 dark:bg-zinc-700/60 text-zinc-500 dark:text-zinc-400'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
          {/* Origin Filter */}
          <select
            aria-label="Filter by lead origin"
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value as 'all' | 'manual' | 'webhook')}
            className="px-3 py-1.5 text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-primary)] focus:outline-none focus:ring-1 focus:ring-blue-500"
          >
            <option value="all">All Origins</option>
            <option value="manual">Manual Leads</option>
            <option value="webhook">Website Webhook</option>
          </select>

          {/* Live Search Input */}
          <div className="relative min-w-[240px] sm:w-64">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, email, phone, brief..."
              className="w-full pl-9 pr-7 py-1.5 text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-primary)] placeholder-zinc-400 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 text-xs"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 3. Leads List & Detail Split View */}
      {loading && leads.length === 0 ? (
        <div
          className="space-y-3"
          aria-busy="true"
          aria-label="Loading incoming workspace leads"
        >
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] animate-pulse space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className="h-4 w-44 rounded bg-zinc-200 dark:bg-zinc-800" />
                <div className="h-5 w-20 rounded-full bg-zinc-200 dark:bg-zinc-800" />
              </div>
              <div className="h-3 w-3/4 rounded bg-zinc-100 dark:bg-zinc-800/70" />
              <div className="h-3 w-1/2 rounded bg-zinc-100 dark:bg-zinc-800/70" />
            </div>
          ))}
        </div>
      ) : loadError && leads.length === 0 ? null : filteredLeads.length === 0 ? (
        <div className="p-12 text-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] space-y-4">
          <div className="w-12 h-12 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400 mx-auto flex items-center justify-center">
            <Inbox className="w-6 h-6" />
          </div>
          <div className="max-w-md mx-auto space-y-1.5">
            <h3 className="text-base font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
              {leads.length === 0 ? 'No Leads Yet' : 'No Matching Leads'}
            </h3>
            <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
              {leads.length === 0
                ? 'Add your first lead manually or receive inquiries automatically from your connected website.'
                : 'No leads match your current filter or search criteria. Try selecting another status or clearing search.'}
            </p>
          </div>

          {leads.length === 0 && onCreateManualLead && (
            <div className="pt-1">
              <button
                type="button"
                onClick={() => {
                  setActionError(null);
                  setIsCreateModalOpen(true);
                }}
                className="py-2 px-4 rounded-xl yille-btn-primary text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs"
              >
                <Plus className="w-4 h-4" />
                <span>New Lead</span>
              </button>
            </div>
          )}

          {leads.length === 0 && (
            <div className="mt-4 pt-4 border-t border-[var(--border-subtle)] max-w-lg mx-auto text-left bg-zinc-50 dark:bg-zinc-900/40 p-4 rounded-xl text-xs space-y-2">
              <div className="font-semibold text-zinc-800 dark:text-zinc-200">
                Webhook Integration Endpoint:
              </div>
              <div className="font-mono text-[11px] bg-white dark:bg-zinc-950 p-2 rounded border border-[var(--border-subtle)] select-all break-all text-blue-600 dark:text-blue-400">
                POST /api/v1/webhooks/rainbyte-inquiries
              </div>
              <p className="text-[11px] text-zinc-500">
                Configured with HMAC-SHA256 signature verification, idempotency checking, and automatic workspace isolation.
              </p>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Column: Lead Cards List */}
          <div className={`${activeLead ? 'lg:col-span-6' : 'lg:col-span-12'} space-y-3`}>
            {filteredLeads.map((lead) => {
              const badge = getLeadStatusBadgeStyle(lead.status);
              const sourceInfo = formatLeadSourceBadge(lead);
              const isSelected = activeLead?.id === lead.id;
              const dateFormatted = new Date(lead.createdAt).toLocaleDateString(undefined, {
                month: 'short',
                day: 'numeric',
                year: 'numeric',
              });

              return (
                <div
                  key={lead.id}
                  onClick={() => setSelectedLeadId(lead.id)}
                  className={`p-4 rounded-xl border transition-all cursor-pointer ${
                    isSelected
                      ? 'border-blue-500 ring-1 ring-blue-500 bg-blue-500/5'
                      : 'border-[var(--border-subtle)] bg-[var(--surface-elevated)] hover:border-zinc-300 dark:hover:border-zinc-700'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-sm text-[#111114] dark:text-[#F5F5F7] truncate">
                          {lead.contactName}
                        </span>
                        {lead.companyName && (
                          <span className="text-xs text-zinc-500 flex items-center gap-1 truncate">
                            <Building2 className="w-3 h-3 shrink-0" />
                            {lead.companyName}
                          </span>
                        )}
                        <span
                          className={`text-[10px] font-medium px-1.5 py-0.5 rounded border ${
                            sourceInfo.isManual
                              ? 'bg-zinc-100 dark:bg-zinc-800/80 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
                              : 'bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/20'
                          }`}
                        >
                          {sourceInfo.fullLabel}
                        </span>
                      </div>

                      {lead.projectTitle && (
                        <div className="text-xs font-medium text-zinc-700 dark:text-zinc-300 mt-1">
                          {lead.projectTitle}
                        </div>
                      )}

                      {lead.projectBrief ? (
                        <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1 line-clamp-2 leading-relaxed">
                          {lead.projectBrief}
                        </p>
                      ) : (
                        <p className="text-xs text-zinc-400 dark:text-zinc-500 mt-1 italic">
                          No project description recorded yet.
                        </p>
                      )}
                    </div>

                    {/* Status Badge */}
                    <div className="shrink-0 flex flex-col items-end gap-1.5">
                      <span
                        className={`text-[11px] font-medium px-2 py-0.5 rounded-full border flex items-center gap-1.5 ${badge.bg} ${badge.text} ${badge.border}`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${badge.dot}`} />
                        {formatLeadStatusLabel(lead.status)}
                      </span>
                      <span className="text-[10px] text-zinc-400 font-mono tabular-nums">
                        {dateFormatted}
                      </span>
                    </div>
                  </div>

                  {/* Metadata Row: Services, Budget, Contact */}
                  <div className="mt-3 pt-3 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {lead.selectedServices && lead.selectedServices.length > 0 ? (
                        lead.selectedServices.slice(0, 3).map((srv, idx) => (
                          <span
                            key={idx}
                            className="text-[10px] px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400"
                          >
                            {srv}
                          </span>
                        ))
                      ) : (
                        <span className="text-[10px] text-zinc-400">General Lead</span>
                      )}
                      {lead.selectedServices && lead.selectedServices.length > 3 && (
                        <span className="text-[10px] text-zinc-400">
                          +{lead.selectedServices.length - 3} more
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-3 text-[11px]">
                      {lead.budgetRange && (
                        <span className="flex items-center gap-0.5 text-zinc-700 dark:text-zinc-300 font-medium">
                          <DollarSign className="w-3 h-3 text-zinc-400" />
                          {lead.budgetRange}
                        </span>
                      )}
                      <span className="text-blue-600 dark:text-blue-400 font-medium flex items-center gap-0.5 hover:underline">
                        Details <ChevronRight className="w-3 h-3" />
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Right Column: Lead Detail Drawer / Inspector */}
          {activeLead && (
            <div className="lg:col-span-6 sticky top-20 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-5 space-y-5 shadow-xs">
              {/* Detail Header */}
              <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-lg font-bold font-display text-[#111114] dark:text-[#F5F5F7]">
                      {activeLead.contactName}
                    </h2>
                    {activeLead.companyName && (
                      <span className="text-xs px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 font-medium">
                        {activeLead.companyName}
                      </span>
                    )}
                    <span
                      className={`text-[10px] font-medium px-2 py-0.5 rounded border ${
                        activeLead.source === 'manual'
                          ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
                          : 'bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/20'
                      }`}
                    >
                      {formatLeadSourceBadge(activeLead).fullLabel}
                    </span>
                  </div>
                  <div className="text-xs text-zinc-500 mt-1 flex items-center gap-2 flex-wrap">
                    <span>
                      Created{' '}
                      <span className="font-mono tabular-nums">
                        {new Date(activeLead.createdAt).toLocaleString(undefined, {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })}
                      </span>
                    </span>
                    {activeLead.createdByName && activeLead.source === 'manual' && (
                      <>
                        <span>·</span>
                        <span>by {activeLead.createdByName}</span>
                      </>
                    )}
                    <span>·</span>
                    <span className="font-mono text-[10px] text-zinc-400">
                      ID: {activeLead.inquiryId}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {onUpdateLeadDetails && (
                    <button
                      type="button"
                      onClick={() => {
                        setActionError(null);
                        setEditingLead(activeLead);
                      }}
                      className="py-1 px-2.5 rounded-lg yille-btn-secondary text-xs font-medium inline-flex items-center gap-1"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setSelectedLeadId(null)}
                    className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
                    aria-label="Close details"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Status & Quick Action Ribbon */}
              <div className="flex items-center justify-between gap-2 flex-wrap p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900/60 border border-[var(--border-subtle)]">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-zinc-500">Status:</span>
                  <select
                    aria-label="Lead status"
                    value={activeLead.status}
                    onChange={(e) => handleStatusChange(activeLead, e.target.value as LeadStatus)}
                    className="text-xs font-semibold py-1 px-2.5 rounded-lg border border-[var(--border-subtle)] bg-white dark:bg-zinc-950 text-[#111114] dark:text-[#F5F5F7]"
                  >
                    <option value="new">New (Uncontacted)</option>
                    <option value="contacted">Contacted</option>
                    <option value="qualified">Qualified</option>
                    <option value="converted">Converted</option>
                    <option value="closed">Closed</option>
                  </select>
                </div>

                {activeLead.status !== 'converted' ? (
                  <div className="flex items-center gap-2">
                    {activeLead.status !== 'closed' && (
                      <button
                        type="button"
                        onClick={() => setClosingLead(activeLead)}
                        className="py-1.5 px-2.5 rounded-lg yille-btn-secondary text-xs font-medium inline-flex items-center gap-1 text-zinc-600 dark:text-zinc-300"
                      >
                        <Ban className="w-3.5 h-3.5" />
                        <span>Close</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setConvertModalLead(activeLead)}
                      className="py-1.5 px-3 rounded-lg yille-btn-primary text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>Convert to Client</span>
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Converted{activeLead.convertedClientName ? `: ${activeLead.convertedClientName}` : ''}
                    </span>
                    {activeLead.convertedClientId && onSelectClient && (
                      <button
                        type="button"
                        onClick={() => onSelectClient(activeLead.convertedClientId!)}
                        className="py-1 px-2 text-xs font-medium rounded yille-btn-secondary inline-flex items-center gap-1"
                      >
                        <span>View Client</span>
                        <ArrowUpRight className="w-3 h-3" />
                      </button>
                    )}
                    {activeLead.convertedClientId && onNavigateToQuotes && (
                      <button
                        type="button"
                        onClick={() => onNavigateToQuotes(activeLead.convertedClientId!)}
                        className="py-1 px-2 text-xs font-medium rounded yille-btn-secondary inline-flex items-center gap-1"
                      >
                        <span>Draft Quote</span>
                        <ArrowUpRight className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                )}
              </div>

              {activeLead.status === 'closed' && activeLead.closedReason && (
                <div className="p-3 rounded-xl bg-zinc-100/80 dark:bg-zinc-900/70 border border-[var(--border-subtle)] text-xs text-zinc-700 dark:text-zinc-300">
                  <span className="font-semibold">Closed Reason: </span>
                  <span>{activeLead.closedReason}</span>
                </div>
              )}

              {/* Contact Information Card */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 font-display">
                  Contact Information
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  {activeLead.contactEmail ? (
                    <a
                      href={`mailto:${activeLead.contactEmail}`}
                      className="p-2.5 rounded-lg border border-[var(--border-subtle)] bg-zinc-50 dark:bg-zinc-900/40 hover:border-blue-400 flex items-center gap-2 text-blue-600 dark:text-blue-400 truncate"
                    >
                      <Mail className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{activeLead.contactEmail}</span>
                    </a>
                  ) : (
                    <div className="p-2.5 rounded-lg border border-[var(--border-subtle)] bg-zinc-50 dark:bg-zinc-900/40 text-zinc-400 flex items-center gap-2">
                      <Mail className="w-3.5 h-3.5 shrink-0 opacity-50" />
                      <span>No email provided</span>
                    </div>
                  )}

                  {activeLead.contactPhone ? (
                    <a
                      href={`tel:${activeLead.contactPhone}`}
                      className="p-2.5 rounded-lg border border-[var(--border-subtle)] bg-zinc-50 dark:bg-zinc-900/40 hover:border-blue-400 flex items-center gap-2 text-zinc-700 dark:text-zinc-300 truncate"
                    >
                      <Phone className="w-3.5 h-3.5 shrink-0 text-zinc-400" />
                      <span className="truncate">{activeLead.contactPhone}</span>
                    </a>
                  ) : (
                    <div className="p-2.5 rounded-lg border border-[var(--border-subtle)] bg-zinc-50 dark:bg-zinc-900/40 text-zinc-400 flex items-center gap-2">
                      <Phone className="w-3.5 h-3.5 shrink-0 opacity-50" />
                      <span>No phone provided</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Project Brief & Requirements */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 font-display">
                    {activeLead.projectTitle
                      ? `Project Brief — ${activeLead.projectTitle}`
                      : 'Project Description & Requirements'}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-zinc-50/50 dark:bg-zinc-900/30 text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed whitespace-pre-wrap">
                  {activeLead.projectBrief ? (
                    activeLead.projectBrief
                  ) : (
                    <span className="text-zinc-400 italic">
                      No project description provided yet. Click Edit above to add scope details.
                    </span>
                  )}
                </div>
                {activeLead.source === 'rainbyte_inquiry' && (
                  <div className="text-[11px] text-zinc-500">
                    {activeLead.rawPayloadMetadata?.marketingConsent?.granted
                      ? `Opted in to studio news on ${new Date(activeLead.rawPayloadMetadata.marketingConsent.recordedAt).toLocaleDateString()}${activeLead.rawPayloadMetadata.marketingConsent.consentVersion ? ` (consent ${activeLead.rawPayloadMetadata.marketingConsent.consentVersion})` : ''}`
                      : 'No opt-in to studio news recorded'}
                  </div>
                )}
                {activeLead.rawPayloadMetadata?.desiredOutcomes && (
                  <div className="text-xs text-zinc-700 dark:text-zinc-300 whitespace-pre-wrap">
                    <div className="font-semibold">Desired outcomes</div>
                    {activeLead.rawPayloadMetadata.desiredOutcomes}
                  </div>
                )}
              </div>

              {/* Scope, Budget & Timeline Details */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-xl border border-[var(--border-subtle)] space-y-1">
                  <div className="text-[11px] text-zinc-500">Interested Services</div>
                  <div className="flex flex-wrap gap-1 mt-1">
                    {activeLead.selectedServices && activeLead.selectedServices.length > 0 ? (
                      activeLead.selectedServices.map((s, idx) => (
                        <span
                          key={idx}
                          className="px-2 py-0.5 rounded text-[11px] bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300"
                        >
                          {s}
                        </span>
                      ))
                    ) : (
                      <span className="text-zinc-400">None specified</span>
                    )}
                  </div>
                </div>

                <div className="p-3 rounded-xl border border-[var(--border-subtle)] space-y-2">
                  <div>
                    <span className="text-[11px] text-zinc-500">Budget Range: </span>
                    <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                      {activeLead.budgetRange || 'Not disclosed'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-zinc-500">Expected Timeline: </span>
                    <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                      {activeLead.targetTimeline || 'Flexible'}
                    </span>
                  </div>
                  {activeLead.portfolioReference && (
                    <div className="pt-1 border-t border-[var(--border-subtle)] truncate">
                      <a
                        href={
                          activeLead.portfolioReference.startsWith('http')
                            ? activeLead.portfolioReference
                            : `https://${activeLead.portfolioReference}`
                        }
                        target="_blank"
                        rel="noreferrer noopener"
                        className="text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1 truncate text-[11px]"
                      >
                        <ExternalLink className="w-3 h-3 shrink-0" />
                        <span className="truncate">{activeLead.portfolioReference}</span>
                      </a>
                    </div>
                  )}
                </div>
              </div>

              {/* Internal Notes Editor */}
              <LeadInternalNotesEditor
                key={activeLead.id}
                lead={activeLead}
                onSaveNotes={async (notes) => {
                  try {
                    await onUpdateLeadNotes(activeLead.id, notes);
                  } catch (err) {
                    setActionError(err instanceof Error ? err.message : 'Failed to save notes');
                  }
                }}
              />
            </div>
          )}
        </div>
      )}

      {/* Manual Lead Creation Modal */}
      {isCreateModalOpen && onCreateManualLead && (
        <LeadFormModal
          mode="create"
          onClose={() => setIsCreateModalOpen(false)}
          onSubmitCreate={async (input, clientRequestId) => {
            const created = await onCreateManualLead(input, clientRequestId);
            setSelectedLeadId(created.id);
            setIsCreateModalOpen(false);
          }}
        />
      )}

      {/* Edit Lead Details Modal */}
      {editingLead && onUpdateLeadDetails && (
        <LeadFormModal
          mode="edit"
          initialLead={editingLead}
          onClose={() => setEditingLead(null)}
          onSubmitEdit={async (input) => {
            await onUpdateLeadDetails(editingLead, input);
            setEditingLead(null);
          }}
        />
      )}

      {/* Close Lead Modal */}
      {closingLead && (
        <CloseLeadModal
          lead={closingLead}
          onClose={() => setClosingLead(null)}
          onConfirmClose={async (closedReason) => {
            await onUpdateLeadStatus(closingLead.id, 'closed', closedReason);
            setClosingLead(null);
          }}
        />
      )}

      {/* Controlled Convert to Client Modal */}
      {convertModalLead && (
        <ConvertLeadModal
          lead={convertModalLead}
          clients={clients}
          onClose={() => setConvertModalLead(null)}
          onConvert={async (params) => {
            const result = await onConvertLeadToClient(params);
            setConvertModalLead(null);
            if (result.targetClientId && onSelectClient) {
              onSelectClient(result.targetClientId);
            }
          }}
        />
      )}
    </div>
  );
}

interface LeadFormModalProps {
  mode: 'create' | 'edit';
  initialLead?: Lead;
  onClose: () => void;
  onSubmitCreate?: (input: ManualLeadCreateInput, clientRequestId: string) => Promise<void>;
  onSubmitEdit?: (input: ManualLeadUpdateInput) => Promise<void>;
}

function LeadFormModal({
  mode,
  initialLead,
  onClose,
  onSubmitCreate,
  onSubmitEdit,
}: LeadFormModalProps) {
  const [clientRequestId] = useState(
    () => `req_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
  );

  const [contactName, setContactName] = useState(initialLead?.contactName || '');
  const [companyName, setCompanyName] = useState(initialLead?.companyName || '');
  const [contactEmail, setContactEmail] = useState(initialLead?.contactEmail || '');
  const [contactPhone, setContactPhone] = useState(initialLead?.contactPhone || '');
  const [leadChannel, setLeadChannel] = useState<ManualLeadChannel>(
    initialLead?.leadChannel || 'email'
  );
  const [projectTitle, setProjectTitle] = useState(initialLead?.projectTitle || '');
  const [projectBrief, setProjectBrief] = useState(initialLead?.projectBrief || '');
  const [selectedServices, setSelectedServices] = useState<string[]>(
    initialLead?.selectedServices || []
  );
  const [customServiceDraft, setCustomServiceDraft] = useState('');
  const [budgetRange, setBudgetRange] = useState(initialLead?.budgetRange || '');
  const [targetTimeline, setTargetTimeline] = useState(initialLead?.targetTimeline || '');
  const [portfolioReference, setPortfolioReference] = useState(
    initialLead?.portfolioReference || ''
  );
  const [internalNotes, setInternalNotes] = useState(initialLead?.internalNotes || '');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);

  const isWebhookLead = mode === 'edit' && initialLead && initialLead.source !== 'manual';

  const toggleService = (label: string) => {
    setSelectedServices((prev) =>
      prev.includes(label) ? prev.filter((item) => item !== label) : [...prev, label]
    );
  };

  const handleAddCustomService = () => {
    const clean = customServiceDraft.trim();
    if (!clean) return;
    if (!selectedServices.some((s) => s.toLowerCase() === clean.toLowerCase())) {
      setSelectedServices((prev) => [...prev, clean.slice(0, 100)]);
    }
    setCustomServiceDraft('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setErrorCode(null);

    const candidatePayload: ManualLeadCreateInput = {
      contactName,
      contactEmail,
      contactPhone,
      companyName,
      projectTitle,
      projectBrief,
      selectedServices,
      budgetRange,
      targetTimeline,
      portfolioReference,
      ...(isWebhookLead ? {} : { leadChannel }),
      ...(mode === 'create' ? { internalNotes } : {}),
    };

    const validation = validateManualLeadInput(candidatePayload);
    if (!validation.valid) {
      setError(validation.errors.join(' '));
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'create' && onSubmitCreate) {
        await onSubmitCreate(candidatePayload, clientRequestId);
      } else if (mode === 'edit' && onSubmitEdit) {
        await onSubmitEdit(candidatePayload);
      }
    } catch (err: unknown) {
      const anyErr = err as { message?: string; code?: string };
      setErrorCode(typeof anyErr?.code === 'string' ? anyErr.code : null);
      setError(
        err instanceof Error
          ? err.message
          : mode === 'create'
            ? 'Failed to create manual lead.'
            : 'Failed to update lead details.'
      );
      setSubmitting(false);
    }
  };

  const isSandboxRestricted =
    errorCode === 'PREVIEW_SANDBOX_BACKEND_RESTRICTED' ||
    errorCode === 'BACKEND_ADC_CREDENTIALS_MISSING' ||
    errorCode === 'BACKEND_IAM_PERMISSION_DENIED';

  return (
    <div
      className="fixed inset-0 overflow-y-auto overscroll-contain z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="lead-form-modal-title"
    >
      <div className="w-full my-auto max-w-2xl rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-6 space-y-5 shadow-xl max-h-[92dvh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
          <div>
            <h3
              id="lead-form-modal-title"
              className="text-lg font-bold font-display text-[#111114] dark:text-[#F5F5F7]"
            >
              {mode === 'create' ? 'New Manual Lead' : 'Edit Lead Details'}
            </h3>
            <p className="text-xs text-zinc-500 mt-0.5">
              {mode === 'create'
                ? 'Record a prospective client inquiry directly inside this studio workspace. Default status is set to New.'
                : `Update contact and project scope details for ${initialLead?.inquiryId || 'this lead'}.`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 p-1 rounded-lg"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className={`p-3.5 rounded-xl border text-xs flex items-start gap-2.5 ${
              isSandboxRestricted
                ? 'bg-amber-500/10 border-amber-500/30 text-amber-900 dark:text-amber-200'
                : 'bg-rose-500/10 border-rose-500/20 text-rose-700 dark:text-rose-300'
            }`}
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-semibold">
                {isSandboxRestricted
                  ? 'Server-Side Lead Creation Restricted in Preview Sandbox'
                  : 'Validation or Save Error'}
              </div>
              <p className="leading-relaxed">{error}</p>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Contact & Attribution */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Contact Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                maxLength={160}
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder="e.g. Elena Papadopoulou"
                className="w-full mt-1 p-2 text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-primary)] focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Company / Organization
              </label>
              <input
                type="text"
                maxLength={160}
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="e.g. Aegean Hospitality Group"
                className="w-full mt-1 p-2 text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-primary)] focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900/50 border border-[var(--border-subtle)] space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-1">
              <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Direct Contact Channels
              </span>
              <span className="text-[11px] text-zinc-500">
                Provide at least an email address or a phone number
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Email Address {!contactPhone.trim() && <span className="text-rose-500">*</span>}
                </label>
                <input
                  type="email"
                  maxLength={254}
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder="elena@company.com"
                  className="w-full mt-1 p-2 text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-primary)] focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Phone Number {!contactEmail.trim() && <span className="text-rose-500">*</span>}
                </label>
                <input
                  type="tel"
                  maxLength={50}
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="+30 694 000 0000"
                  className="w-full mt-1 p-2 text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-primary)] focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
            </div>
          </div>

          {/* Lead Source & Project Title */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Lead Source
              </label>
              {isWebhookLead ? (
                <div className="mt-1 p-2 text-xs rounded-xl border border-[var(--border-subtle)] bg-zinc-100/70 dark:bg-zinc-900/60 text-zinc-600 dark:text-zinc-300 flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-blue-500" />
                  <span>Rainbyte Studio Webhook (Immutable)</span>
                </div>
              ) : (
                <select
                  value={leadChannel}
                  onChange={(e) => setLeadChannel(e.target.value as ManualLeadChannel)}
                  className="w-full mt-1 p-2 text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-primary)] focus:outline-none focus:ring-1 focus:ring-blue-500"
                >
                  {MANUAL_LEAD_CHANNELS.map((ch) => (
                    <option key={ch} value={ch}>
                      {formatManualLeadChannelLabel(ch)}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div>
              <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Project Title (Optional)
              </label>
              <input
                type="text"
                maxLength={200}
                value={projectTitle}
                onChange={(e) => setProjectTitle(e.target.value)}
                placeholder="e.g. Boutique Hotel Booking Website"
                className="w-full mt-1 p-2 text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-primary)] focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>
          </div>

          {/* Interested Services */}
          <div className="space-y-2">
            <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">
              Interested Services (Optional)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {PRESET_LEAD_SERVICES.map((srv) => {
                const active = selectedServices.includes(srv);
                return (
                  <button
                    key={srv}
                    type="button"
                    onClick={() => toggleService(srv)}
                    aria-pressed={active}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors ${
                      active
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-zinc-50 dark:bg-zinc-900/60 text-zinc-700 dark:text-zinc-300 border-[var(--border-subtle)] hover:border-zinc-400'
                    }`}
                  >
                    {srv}
                  </button>
                );
              })}
              {selectedServices
                .filter((s) => !PRESET_LEAD_SERVICES.includes(s))
                .map((customSrv) => (
                  <button
                    key={customSrv}
                    type="button"
                    onClick={() => toggleService(customSrv)}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-medium border bg-blue-600 text-white border-blue-600 inline-flex items-center gap-1"
                  >
                    <span>{customSrv}</span>
                    <X className="w-3 h-3" />
                  </button>
                ))}
            </div>
            <div className="flex items-center gap-2 pt-1">
              <input
                type="text"
                maxLength={100}
                value={customServiceDraft}
                onChange={(e) => setCustomServiceDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddCustomService();
                  }
                }}
                placeholder="Add custom service tag..."
                className="flex-1 p-1.5 px-2.5 text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-primary)]"
              />
              <button
                type="button"
                onClick={handleAddCustomService}
                className="py-1.5 px-3 rounded-xl yille-btn-secondary text-xs font-medium"
              >
                Add Tag
              </button>
            </div>
          </div>

          {/* Budget & Expected Timeline */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">
                Budget Range (Optional)
              </label>
              <input
                type="text"
                maxLength={80}
                value={budgetRange}
                onChange={(e) => setBudgetRange(e.target.value)}
                placeholder="e.g. €5,000 – €10,000"
                className="w-full p-2 text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-primary)]"
              />
              <div className="flex flex-wrap gap-1">
                {BUDGET_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setBudgetRange(preset)}
                    className="text-[10px] px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">
                Expected Timeline (Optional)
              </label>
              <input
                type="text"
                maxLength={80}
                value={targetTimeline}
                onChange={(e) => setTargetTimeline(e.target.value)}
                placeholder="e.g. 2–3 Months"
                className="w-full p-2 text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-primary)]"
              />
              <div className="flex flex-wrap gap-1">
                {TIMELINE_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setTargetTimeline(preset)}
                    className="text-[10px] px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Project Description & Reference URL */}
          <div>
            <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Project Description (Optional)
            </label>
            <textarea
              rows={3}
              maxLength={5000}
              value={projectBrief}
              onChange={(e) => setProjectBrief(e.target.value)}
              placeholder="Summarize client goals, deliverables discussed, or current website pain points..."
              className="w-full mt-1 p-2.5 text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-primary)] focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Current Website / Reference URL (Optional)
            </label>
            <input
              type="text"
              maxLength={500}
              value={portfolioReference}
              onChange={(e) => setPortfolioReference(e.target.value)}
              placeholder="https://example.com"
              className="w-full mt-1 p-2 text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-primary)]"
            />
          </div>

          {mode === 'create' && (
            <div>
              <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Internal Notes (Studio Only, Optional)
              </label>
              <textarea
                rows={2}
                maxLength={5000}
                value={internalNotes}
                onChange={(e) => setInternalNotes(e.target.value)}
                placeholder="Private triage notes, referral context, or next follow-up steps..."
                className="w-full mt-1 p-2.5 text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-primary)]"
              />
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={onClose}
              className="py-2 px-3.5 text-xs font-medium rounded-xl yille-btn-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="py-2 px-4 text-xs font-semibold rounded-xl yille-btn-primary inline-flex items-center gap-1.5"
            >
              {mode === 'create' ? <Plus className="w-3.5 h-3.5" /> : <Check className="w-3.5 h-3.5" />}
              <span>
                {submitting
                  ? mode === 'create'
                    ? 'Creating Lead...'
                    : 'Saving Changes...'
                  : mode === 'create'
                    ? 'Create Lead'
                    : 'Save Lead Details'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function CloseLeadModal({
  lead,
  onClose,
  onConfirmClose,
}: {
  lead: Lead;
  onClose: () => void;
  onConfirmClose: (closedReason: string) => Promise<void>;
}) {
  const [reason, setReason] = useState(lead.closedReason || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await onConfirmClose(reason.trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to close lead.');
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 overflow-y-auto overscroll-contain z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full my-auto max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-6 space-y-4 shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
          <div>
            <h3 className="text-base font-bold font-display text-[#111114] dark:text-[#F5F5F7]">
              Close Lead
            </h3>
            <p className="text-xs text-zinc-500 mt-0.5">
              Archive &quot;{lead.contactName}&quot; as closed while preserving its full inquiry history.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-zinc-400 hover:text-zinc-600 p-1 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">
              Reason for Closing (Optional)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {CLOSED_REASON_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setReason(preset)}
                  className={`text-[11px] px-2 py-1 rounded-lg border transition-colors ${
                    reason === preset
                      ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 border-transparent'
                      : 'bg-zinc-50 dark:bg-zinc-900/50 text-zinc-600 dark:text-zinc-300 border-[var(--border-subtle)]'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
            <textarea
              rows={2}
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Optional note on why this lead was closed..."
              className="w-full mt-2 p-2.5 text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-primary)]"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={onClose}
              className="py-1.5 px-3 text-xs font-medium rounded-xl yille-btn-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="py-1.5 px-3.5 text-xs font-semibold rounded-xl yille-btn-primary"
            >
              {saving ? 'Closing...' : 'Mark as Closed'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function LeadInternalNotesEditor({
  lead,
  onSaveNotes,
}: {
  lead: Lead;
  onSaveNotes: (notes: string) => Promise<void>;
}) {
  const [notes, setNotes] = useState(lead.internalNotes || '');
  const [saving, setSaving] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);

  const hasChanged = notes !== (lead.internalNotes || '');

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSaveNotes(notes);
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 2000);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
      <div className="flex items-center justify-between">
        <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 font-display">
          Internal Qualification Notes (Studio Only)
        </label>
        {savedSuccess && (
          <span className="text-[11px] text-emerald-600 font-medium flex items-center gap-1">
            <Check className="w-3 h-3" /> Saved
          </span>
        )}
      </div>
      <textarea
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        placeholder="Add private notes on client background, initial call notes, or follow-up plans..."
        rows={3}
        className="w-full p-2.5 text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-primary)] placeholder-zinc-400 focus:outline-none focus:ring-1 focus:ring-blue-500"
      />
      {hasChanged && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="py-1 px-3 rounded-lg yille-btn-primary text-xs font-semibold"
          >
            {saving ? 'Saving...' : 'Save Notes'}
          </button>
        </div>
      )}
    </div>
  );
}

interface ConvertLeadModalProps {
  lead: Lead;
  clients: Client[];
  onClose: () => void;
  onConvert: (params: {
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
  }) => Promise<void>;
}

function ConvertLeadModal({ lead, clients, onClose, onConvert }: ConvertLeadModalProps) {
  const duplicateMatches = useMemo(
    () => findPotentialDuplicateClientsForLead(lead, clients),
    [lead, clients]
  );

  const [mode, setMode] = useState<'create_new' | 'link_existing'>(() =>
    duplicateMatches.length > 0 ? 'link_existing' : 'create_new'
  );
  const [selectedExistingClientId, setSelectedExistingClientId] = useState<string>(
    () => duplicateMatches[0]?.client.id || clients[0]?.id || ''
  );
  const [confirmDuplicateOverride, setConfirmDuplicateOverride] = useState(false);

  const [newName, setNewName] = useState(lead.companyName || lead.contactName);
  const [newContactName, setNewContactName] = useState(lead.contactName);
  const [newEmail, setNewEmail] = useState(lead.contactEmail || '');
  const [newPhone, setNewPhone] = useState(lead.contactPhone || '');
  const [newBillingAddress, setNewBillingAddress] = useState('');
  const [newTaxId, setNewTaxId] = useState('');

  const defaultConversionNotes = useMemo(() => {
    const header =
      lead.source === 'manual'
        ? `Converted from Manual Lead (${lead.inquiryId}${
            lead.leadChannel ? ` · ${formatManualLeadChannelLabel(lead.leadChannel)}` : ''
          }).`
        : `Converted from Rainbyte Inquiry (${lead.inquiryId}).`;
    const lines = [header];
    if (lead.projectBrief?.trim()) {
      lines.push(`Initial brief: ${lead.projectBrief.trim()}`);
    }
    if (lead.budgetRange?.trim()) {
      lines.push(`Budget: ${lead.budgetRange.trim()}`);
    }
    if (lead.targetTimeline?.trim()) {
      lines.push(`Timeline: ${lead.targetTimeline.trim()}`);
    }
    return lines.join('\n');
  }, [lead]);

  const [newNotes, setNewNotes] = useState(defaultConversionNotes);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedExistingClient = useMemo(
    () => clients.find((c) => c.id === selectedExistingClientId) || null,
    [clients, selectedExistingClientId]
  );

  const formatMatchReason = (reasons: Array<'email' | 'phone' | 'company_or_contact'>) => {
    return reasons
      .map((r) =>
        r === 'email' ? 'Email match' : r === 'phone' ? 'Phone match' : 'Name / Company match'
      )
      .join(', ');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'create_new' && duplicateMatches.length > 0 && !confirmDuplicateOverride) {
      setError(
        'Matching client record(s) already exist. Link to the existing client or check the confirmation box to create a separate client.'
      );
      return;
    }

    setLoading(true);
    try {
      if (mode === 'link_existing') {
        const existing = clients.find((c) => c.id === selectedExistingClientId);
        if (!existing) {
          throw new Error('Please select an existing client.');
        }
        await onConvert({
          lead,
          mode: 'link_existing',
          existingClientId: existing.id,
          existingClientName: existing.name,
        });
      } else {
        if (!newName.trim()) {
          throw new Error('Client business or individual name is required.');
        }
        if (!newEmail.trim() && !newPhone.trim()) {
          throw new Error('Provide at least an email address or a phone number for the client.');
        }
        await onConvert({
          lead,
          mode: 'create_new',
          newClientData: {
            name: newName.trim(),
            contactName: newContactName.trim(),
            email: newEmail.trim().toLowerCase(),
            phone: newPhone.trim(),
            billingAddress: newBillingAddress.trim(),
            taxId: newTaxId.trim(),
            notes: newNotes.trim(),
          },
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to convert lead');
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 overflow-y-auto overscroll-contain z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="convert-lead-modal-title"
    >
      <div className="w-full my-auto max-w-lg rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-6 space-y-5 shadow-xl max-h-[92dvh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
          <div>
            <h3
              id="convert-lead-modal-title"
              className="text-lg font-bold font-display text-[#111114] dark:text-[#F5F5F7]"
            >
              Convert Lead to Client
            </h3>
            <p className="text-xs text-zinc-500 mt-0.5">
              Review details and confirm how &quot;{lead.contactName}&quot; should be added to your studio Clients directory.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-zinc-400 hover:text-zinc-600 p-1 rounded-lg"
            aria-label="Close conversion modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Automatic Duplicate Client Detection Callout */}
        {duplicateMatches.length > 0 && (
          <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2 text-xs text-amber-900 dark:text-amber-200">
            <div className="flex items-center gap-2 font-semibold">
              <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>
                {duplicateMatches.length === 1
                  ? 'Existing Matching Client Detected'
                  : `${duplicateMatches.length} Potential Matching Clients Detected`}
              </span>
            </div>
            <p className="text-[11px] text-amber-800/90 dark:text-amber-200/90 leading-relaxed">
              To avoid duplicate client records, we recommend linking this lead to the matching client below:
            </p>
            <div className="space-y-1.5 pt-0.5">
              {duplicateMatches.slice(0, 3).map((match) => (
                <div
                  key={match.client.id}
                  className="p-2 rounded-lg bg-white/80 dark:bg-zinc-900/70 border border-amber-500/20 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-[#111114] dark:text-[#F5F5F7] truncate">
                      {match.client.name}
                    </div>
                    <div className="text-[11px] text-zinc-500 truncate">
                      {formatMatchReason(match.matchedOn)}
                      {match.client.email ? ` · ${match.client.email}` : ''}
                      {match.client.phone ? ` · ${match.client.phone}` : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('link_existing');
                      setSelectedExistingClientId(match.client.id);
                      setError(null);
                    }}
                    className="shrink-0 py-1 px-2.5 rounded-lg text-[11px] font-semibold bg-amber-600 text-white hover:bg-amber-700 transition-colors"
                  >
                    {mode === 'link_existing' && selectedExistingClientId === match.client.id
                      ? 'Selected'
                      : 'Select'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {error && (
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Mode Selector */}
        <div className="flex rounded-xl bg-zinc-100 dark:bg-zinc-800/80 p-1 gap-1">
          <button
            type="button"
            onClick={() => setMode('create_new')}
            className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-colors inline-flex items-center justify-center gap-1.5 ${
              mode === 'create_new'
                ? 'bg-white dark:bg-zinc-900 text-[#111114] dark:text-[#F5F5F7] shadow-xs'
                : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Create New Client</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('link_existing')}
            className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-colors inline-flex items-center justify-center gap-1.5 ${
              mode === 'link_existing'
                ? 'bg-white dark:bg-zinc-900 text-[#111114] dark:text-[#F5F5F7] shadow-xs'
                : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
            }`}
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>Link to Existing Client</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'link_existing' ? (
            <div className="space-y-2.5">
              <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">
                Target Workspace Client:
              </label>
              {clients.length === 0 ? (
                <p className="text-xs text-zinc-500 italic">
                  No existing clients in this workspace. Please choose &quot;Create New Client&quot;.
                </p>
              ) : (
                <>
                  <select
                    value={selectedExistingClientId}
                    onChange={(e) => setSelectedExistingClientId(e.target.value)}
                    className="w-full p-2.5 text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-primary)]"
                  >
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.contactName || 'No contact'}
                        {c.email ? ` · ${c.email}` : c.phone ? ` · ${c.phone}` : ''})
                      </option>
                    ))}
                  </select>
                  {selectedExistingClient && (
                    <div className="p-3 rounded-xl border border-[var(--border-subtle)] bg-zinc-50 dark:bg-zinc-900/40 text-xs space-y-1">
                      <div className="font-semibold text-[#111114] dark:text-[#F5F5F7]">
                        {selectedExistingClient.name}
                      </div>
                      <div className="text-[11px] text-zinc-500">
                        Contact: {selectedExistingClient.contactName || '—'} · Email:{' '}
                        {selectedExistingClient.email || '—'} · Phone:{' '}
                        {selectedExistingClient.phone || '—'}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Client Business or Individual Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  maxLength={160}
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="w-full mt-1 p-2 text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-primary)]"
                  placeholder="e.g. Acme Corp or Jane Doe"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Primary Contact Name
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={newContactName}
                    onChange={(e) => setNewContactName(e.target.value)}
                    className="w-full mt-1 p-2 text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-primary)]"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Contact Email {!newPhone.trim() && <span className="text-rose-500">*</span>}
                  </label>
                  <input
                    type="email"
                    maxLength={254}
                    required={!newPhone.trim()}
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    className="w-full mt-1 p-2 text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-primary)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Phone Number {!newEmail.trim() && <span className="text-rose-500">*</span>}
                  </label>
                  <input
                    type="tel"
                    maxLength={50}
                    required={!newEmail.trim()}
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                    className="w-full mt-1 p-2 text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-primary)]"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Tax / VAT ID (Optional)
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={newTaxId}
                    onChange={(e) => setNewTaxId(e.target.value)}
                    className="w-full mt-1 p-2 text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-primary)]"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Billing Address
                </label>
                <input
                  type="text"
                  maxLength={500}
                  value={newBillingAddress}
                  onChange={(e) => setNewBillingAddress(e.target.value)}
                  className="w-full mt-1 p-2 text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-primary)]"
                  placeholder="Street, City, Postal Code, Country"
                />
              </div>

              <div>
                <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Client Notes & Brief Archive
                </label>
                <textarea
                  rows={3}
                  maxLength={2000}
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  className="w-full mt-1 p-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-primary)] font-mono text-[11px]"
                />
              </div>

              {duplicateMatches.length > 0 && (
                <label className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-900 dark:text-amber-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={confirmDuplicateOverride}
                    onChange={(e) => setConfirmDuplicateOverride(e.target.checked)}
                    className="mt-0.5 rounded border-amber-500"
                  />
                  <span>
                    I understand a matching client already exists and explicitly confirm creating a separate Client record.
                  </span>
                </label>
              )}
            </div>
          )}

          {/* Confirmation & Review Summary */}
          <div className="p-3.5 rounded-xl bg-blue-500/5 border border-blue-500/15 space-y-1.5 text-[11px] text-zinc-600 dark:text-zinc-400">
            <div className="font-semibold text-zinc-800 dark:text-zinc-200">
              Conversion Review Summary
            </div>
            <ul className="list-disc pl-4 space-y-0.5">
              <li>
                {mode === 'link_existing'
                  ? `Links lead "${lead.contactName}" to existing client "${selectedExistingClient?.name || '—'}".`
                  : `Creates active client "${newName.trim() || lead.contactName}" in this workspace.`}
              </li>
              <li>
                Preserves the original Lead record, inquiry metadata, and internal notes, and marks it{' '}
                <strong>Converted</strong> only after the Client action succeeds.
              </li>
              <li>
                Does <strong>not</strong> automatically create Projects, Quotes, Services, or Billing charges.
              </li>
            </ul>
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={onClose}
              className="py-2 px-3 text-xs font-medium rounded-xl yille-btn-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading || (mode === 'link_existing' && clients.length === 0)}
              className="py-2 px-4 text-xs font-semibold rounded-xl yille-btn-primary flex items-center gap-1.5"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>{loading ? 'Converting...' : 'Confirm Conversion'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
