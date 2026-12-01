import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  ChevronRight,
  ExternalLink,
  Globe,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Plus,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  CurrencyCode,
  DateFormatPreference,
  ThemePreference,
  Workspace,
} from '../types/domain';
import {
  parseInvitationInput,
  validateWorkspaceName,
} from '../domain/businessLogic';
import { buildEarlyAccessMailtoUrl } from '../config/appMeta';
import {
  fetchWorkspaceCreationEligibility,
  joinStudioWaitlistRecord,
  type WorkspaceCreationEligibilityResult,
  previewClientInvitationRecord,
  previewStudioInvitationRecord,
  previewWorkspaceMemberInvitationRecord,
} from '../services/workspaceRepository';

export interface OnboardingViewProps {
  user: User;
  themePreference: ThemePreference;
  onSetThemePreference: (theme: ThemePreference) => void;
  onLogout: () => Promise<void>;
  onCreateWorkspace: (
    name: string,
    options?: {
      defaultCurrency?: CurrencyCode;
      timezone?: string;
      dateFormat?: DateFormatPreference;
      clientRequestId?: string;
    }
  ) => Promise<Workspace>;
  onTriggerPortalInvite: (params: {
    workspaceId: string;
    invitationId: string;
    rawToken: string;
  }) => void;
  onTriggerMemberInvite?: (params: {
    workspaceId: string;
    invitationId: string;
    rawToken: string;
  }) => void;
  onTriggerStudioInvite: (params: {
    invitationId: string;
    rawToken: string;
  }) => void;
}

type OnboardingStep = 'welcome' | 'create' | 'join';

export const OnboardingView: React.FC<OnboardingViewProps> = ({
  user,
  themePreference,
  onSetThemePreference,
  onLogout,
  onCreateWorkspace,
  onTriggerPortalInvite,
  onTriggerMemberInvite,
  onTriggerStudioInvite,
}) => {
  const [step, setStep] = useState<OnboardingStep>('welcome');

  // Studio signup is controlled by the backend (invite | waitlist | open); it decides
  // whether this account may create a workspace.
  const [eligibility, setEligibility] = useState<WorkspaceCreationEligibilityResult | null>(null);
  const [eligibilityChecked, setEligibilityChecked] = useState(false);
  const loadEligibility = React.useCallback(() => {
    let cancelled = false;
    fetchWorkspaceCreationEligibility(user)
      .then((result) => {
        if (!cancelled) setEligibility(result);
      })
      .catch(() => {
        // If the check fails, fall back to the invitation path; the server still enforces eligibility.
        if (!cancelled) setEligibility(null);
      })
      .finally(() => {
        if (!cancelled) setEligibilityChecked(true);
      });
    return () => {
      cancelled = true;
    };
  }, [user]);
  useEffect(() => loadEligibility(), [loadEligibility]);
  const creationAccess: 'checking' | 'allowed' | 'limit_reached' | 'waitlist' | 'invitation_required' = !eligibilityChecked
    ? 'checking'
    : eligibility?.eligible
      ? 'allowed'
      : eligibility?.reason === 'owner_limit_reached'
        ? 'limit_reached'
        : eligibility?.signupMode === 'waitlist'
          ? 'waitlist'
          : 'invitation_required';
  const canCreateWorkspace = creationAccess === 'allowed';

  // Waitlist request form
  const [waitlistStudioName, setWaitlistStudioName] = useState('');
  const [waitlistWebsite, setWaitlistWebsite] = useState('');
  const [waitlistMessage, setWaitlistMessage] = useState('');
  const [waitlistSubmitting, setWaitlistSubmitting] = useState(false);
  const [waitlistError, setWaitlistError] = useState<string | null>(null);
  const handleWaitlistSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setWaitlistError(null);
    if (waitlistStudioName.trim().length < 2) {
      setWaitlistError('Please enter your studio or company name.');
      return;
    }
    setWaitlistSubmitting(true);
    try {
      const { entry } = await joinStudioWaitlistRecord(user, {
        studioName: waitlistStudioName.trim(),
        website: waitlistWebsite.trim() || undefined,
        message: waitlistMessage.trim() || undefined,
      });
      setEligibility((prev) => (prev ? { ...prev, waitlistStatus: entry.status } : prev));
    } catch (err: unknown) {
      setWaitlistError(err instanceof Error ? err.message : 'Could not send your request. Please try again.');
    } finally {
      setWaitlistSubmitting(false);
    }
  };

  // Workspace creation state
  const [workspaceName, setWorkspaceName] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>('EUR');
  const [timezone, setTimezone] = useState(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Athens';
    } catch {
      return 'Europe/Athens';
    }
  });
  const [dateFormat, setDateFormat] = useState<DateFormatPreference>('DD/MM/YYYY');
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [clientRequestId] = useState(() => `req_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`);

  // Join invitation state
  const [inviteInput, setInviteInput] = useState('');
  const [isVerifyingInvite, setIsVerifyingInvite] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [verifiedInvite, setVerifiedInvite] = useState<{
    type: 'portal' | 'member' | 'studio';
    title: string;
    subtitle: string;
    invitedBy: string;
    role: string;
    expiresAt: string;
    rawParams:
      | { type: 'portal'; workspaceId: string; invitationId: string; rawToken: string }
      | { type: 'member'; workspaceId: string; invitationId: string; rawToken: string }
      | { type: 'studio'; invitationId: string; rawToken: string };
  } | null>(null);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);

    const validation = validateWorkspaceName(workspaceName);
    if (!validation.valid) {
      setCreateError(validation.error || 'Please provide a valid workspace name.');
      return;
    }

    setIsCreating(true);
    try {
      await onCreateWorkspace(workspaceName.trim(), {
        defaultCurrency: currency,
        timezone,
        dateFormat,
        clientRequestId,
      });
    } catch (err: unknown) {
      setIsCreating(false);
      const msg = err instanceof Error ? err.message : 'Failed to create workspace. Please try again.';
      setCreateError(msg);
    }
  };

  const handleVerifyInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setInviteError(null);
    setVerifiedInvite(null);

    const parsed = parseInvitationInput(inviteInput);
    if (parsed.type === 'invalid') {
      setInviteError(parsed.error);
      return;
    }

    setIsVerifyingInvite(true);
    try {
      if (parsed.type === 'portal') {
        const preview = await previewClientInvitationRecord({
          workspaceId: parsed.workspaceId,
          invitationId: parsed.invitationId,
          rawToken: parsed.rawToken,
        });

        if (preview.status !== 'pending') {
          setInviteError(`This client invitation is no longer active (status: ${preview.status}).`);
          setIsVerifyingInvite(false);
          return;
        }

        setVerifiedInvite({
          type: 'portal',
          title: preview.workspaceName,
          subtitle: `Client Organization: ${preview.clientName}`,
          invitedBy: preview.invitedByName,
          role: preview.role === 'client_admin' ? 'Client Administrator' : 'Client Member',
          expiresAt: preview.expiresAt,
          rawParams: parsed,
        });
      } else if (parsed.type === 'member') {
        const preview = await previewWorkspaceMemberInvitationRecord({
          workspaceId: parsed.workspaceId,
          invitationId: parsed.invitationId,
          rawToken: parsed.rawToken,
        });

        if (preview.status !== 'pending') {
          setInviteError(
            `This studio team invitation is no longer active (status: ${preview.status}).`
          );
          setIsVerifyingInvite(false);
          return;
        }

        setVerifiedInvite({
          type: 'member',
          title: preview.workspaceName,
          subtitle: `Studio Team Invitation (${preview.email})`,
          invitedBy: preview.invitedByName,
          role: preview.role === 'owner' ? 'Studio Owner' : 'Studio Member',
          expiresAt: preview.expiresAt,
          rawParams: parsed,
        });
      } else {
        const preview = await previewStudioInvitationRecord({
          invitationId: parsed.invitationId,
          rawToken: parsed.rawToken,
        });

        if (preview.status !== 'pending') {
          setInviteError(`This studio invitation is no longer active (status: ${preview.status}).`);
          setIsVerifyingInvite(false);
          return;
        }

        setVerifiedInvite({
          type: 'studio',
          title: preview.suggestedStudioName || 'Studio Workspace',
          subtitle: 'Early-Access Studio Invitation',
          invitedBy: preview.invitedByName,
          role: 'Studio Owner',
          expiresAt: preview.expiresAt,
          rawParams: parsed,
        });
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Could not verify invitation. Please check the code and try again.';
      setInviteError(msg);
    } finally {
      setIsVerifyingInvite(false);
    }
  };

  const handleProceedWithVerifiedInvite = () => {
    if (!verifiedInvite) return;
    if (verifiedInvite.rawParams.type === 'portal') {
      onTriggerPortalInvite({
        workspaceId: verifiedInvite.rawParams.workspaceId,
        invitationId: verifiedInvite.rawParams.invitationId,
        rawToken: verifiedInvite.rawParams.rawToken,
      });
    } else if (verifiedInvite.rawParams.type === 'member') {
      onTriggerMemberInvite?.({
        workspaceId: verifiedInvite.rawParams.workspaceId,
        invitationId: verifiedInvite.rawParams.invitationId,
        rawToken: verifiedInvite.rawParams.rawToken,
      });
    } else {
      onTriggerStudioInvite({
        invitationId: verifiedInvite.rawParams.invitationId,
        rawToken: verifiedInvite.rawParams.rawToken,
      });
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-between p-6 md:p-12 bg-[var(--surface-canvas)] text-[var(--text-primary)]">
      {/* Top Navigation Bar */}
      <header className="max-w-4xl w-full mx-auto flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="font-display font-semibold tracking-tight text-xl text-[#111114] dark:text-[#F5F5F7]">
              Yillee
            </span>
            <span className="text-xs text-zinc-500 dark:text-zinc-400">·</span>
            <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Workspace Onboarding
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {/* Theme Switcher */}
          <div className="flex items-center p-0.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)]">
            <button
              type="button"
              onClick={() => onSetThemePreference('light')}
              className={`px-2 py-1 text-[11px] font-medium rounded-md transition-colors ${
                themePreference === 'light'
                  ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-zinc-100 shadow-xs'
                  : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              Light
            </button>
            <button
              type="button"
              onClick={() => onSetThemePreference('dark')}
              className={`px-2 py-1 text-[11px] font-medium rounded-md transition-colors ${
                themePreference === 'dark'
                  ? 'bg-zinc-800 text-zinc-100 shadow-xs'
                  : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              Dark
            </button>
            <button
              type="button"
              onClick={() => onSetThemePreference('system')}
              className={`px-2 py-1 text-[11px] font-medium rounded-md transition-colors ${
                themePreference === 'system'
                  ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-zinc-100 shadow-xs'
                  : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              System
            </button>
          </div>

          <button
            type="button"
            onClick={onLogout}
            className="px-3 py-1.5 text-xs font-medium rounded-lg yille-btn-secondary"
          >
            Sign out
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="max-w-xl w-full mx-auto my-auto py-8">
        {step === 'welcome' && (
          <div className="yille-solid-card rounded-2xl p-8 sm:p-10 space-y-8">
            <div className="space-y-2">
              <div className="text-xs text-zinc-500 dark:text-zinc-400 font-mono">
                Signed in as {user.email}
              </div>
              <h1 className="text-2xl sm:text-3xl font-semibold text-[#111114] dark:text-[#F5F5F7] font-display tracking-tight">
                Welcome to Yillee
              </h1>
              <p className="text-sm text-zinc-600 dark:text-zinc-400 font-sans">
                &ldquo;Let&apos;s set up your workspace.&rdquo;
              </p>
            </div>

            <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
              Yillee gives creative studios and web agencies a unified system for clients, proposals, projects, time budgets, and branded client portals. Choose how you want to begin:
            </p>

            <div className="space-y-3 pt-2">
              {/* Primary Action: Create Your Workspace (only when the backend allows it) */}
              {canCreateWorkspace ? (
              <button
                type="button"
                onClick={() => setStep('create')}
                className="w-full text-left p-5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] hover:border-zinc-400 dark:hover:border-zinc-600 hover:shadow-xs transition-all flex items-start gap-4 group"
              >
                <div className="w-10 h-10 rounded-lg bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 flex items-center justify-center shrink-0">
                  <Building2 className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
                      Create Your Workspace
                    </span>
                    <ChevronRight className="w-4 h-4 text-zinc-400 group-hover:text-zinc-600 dark:group-hover:text-zinc-200 transition-colors" />
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 leading-relaxed">
                    Set up a new workspace for your studio or agency. You will become the workspace Owner with full administrative control.
                  </p>
                </div>
              </button>
              ) : (
                <div
                  className="w-full text-left p-5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] flex items-start gap-4"
                  aria-live="polite"
                >
                  <div className="w-10 h-10 rounded-lg bg-zinc-200 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300 flex items-center justify-center shrink-0">
                    {creationAccess === 'checking' ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : creationAccess === 'waitlist' && eligibility?.waitlistStatus === 'pending' ? (
                      <CheckCircle2 className="w-5 h-5" />
                    ) : (
                      <Lock className="w-5 h-5" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <span className="text-sm font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
                      {creationAccess === 'checking'
                        ? 'Checking studio access…'
                        : creationAccess === 'limit_reached'
                          ? 'Workspace limit reached'
                          : creationAccess === 'waitlist'
                            ? eligibility?.waitlistStatus === 'pending'
                              ? 'Request received'
                              : eligibility?.waitlistStatus === 'declined'
                                ? 'Request not approved'
                                : 'Request early access'
                            : 'Studio sign-up is invitation-only'}
                    </span>
                    {creationAccess === 'limit_reached' && (
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 leading-relaxed">
                        You already own the maximum number of workspaces for your account.
                      </p>
                    )}
                    {creationAccess === 'invitation_required' && (
                      <>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 leading-relaxed">
                          Yillee is in early access. Open the studio invitation link you received, enter it below, or request early access.
                        </p>
                        <a
                          href={buildEarlyAccessMailtoUrl()}
                          className="inline-flex items-center gap-1.5 mt-2 text-xs font-medium text-[#111114] dark:text-[#F5F5F7] underline underline-offset-2"
                        >
                          <Mail className="w-3.5 h-3.5" />
                          <span>Request early access</span>
                        </a>
                      </>
                    )}
                    {creationAccess === 'waitlist' && eligibility?.waitlistStatus === 'pending' && (
                      <div className="mt-1 space-y-2">
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                          Thanks — we review requests in small batches. Once approved, you can create your studio workspace right here.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setEligibilityChecked(false);
                            loadEligibility();
                          }}
                          className="text-xs font-medium text-[#111114] dark:text-[#F5F5F7] underline underline-offset-2"
                        >
                          Check status
                        </button>
                      </div>
                    )}
                    {creationAccess === 'waitlist' && eligibility?.waitlistStatus === 'declined' && (
                      <>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 leading-relaxed">
                          We can&apos;t offer a studio workspace right now. If you think this is a mistake, contact us.
                        </p>
                        <a
                          href={buildEarlyAccessMailtoUrl()}
                          className="inline-flex items-center gap-1.5 mt-2 text-xs font-medium text-[#111114] dark:text-[#F5F5F7] underline underline-offset-2"
                        >
                          <Mail className="w-3.5 h-3.5" />
                          <span>Contact us</span>
                        </a>
                      </>
                    )}
                    {creationAccess === 'waitlist' && (eligibility?.waitlistStatus ?? 'none') === 'none' && (
                      <form onSubmit={handleWaitlistSubmit} className="mt-3 space-y-3">
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                          Tell us a little about your studio. We open access in small batches.
                        </p>
                        {waitlistError && (
                          <div className="p-2.5 text-xs rounded-lg border border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400">
                            {waitlistError}
                          </div>
                        )}
                        <div>
                          <label htmlFor="waitlist-studio" className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                            Studio or company name
                          </label>
                          <input
                            id="waitlist-studio"
                            type="text"
                            required
                            maxLength={120}
                            value={waitlistStudioName}
                            onChange={(e) => setWaitlistStudioName(e.target.value)}
                            className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
                          />
                        </div>
                        <div>
                          <label htmlFor="waitlist-website" className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                            Website (optional)
                          </label>
                          <input
                            id="waitlist-website"
                            type="text"
                            inputMode="url"
                            maxLength={200}
                            placeholder="studio.com"
                            value={waitlistWebsite}
                            onChange={(e) => setWaitlistWebsite(e.target.value)}
                            className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
                          />
                        </div>
                        <div>
                          <label htmlFor="waitlist-message" className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                            What would you use Yillee for? (optional)
                          </label>
                          <textarea
                            id="waitlist-message"
                            rows={3}
                            maxLength={500}
                            value={waitlistMessage}
                            onChange={(e) => setWaitlistMessage(e.target.value)}
                            className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] resize-none"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={waitlistSubmitting}
                          className="w-full py-2 px-3 text-xs font-semibold rounded-lg yille-btn-primary inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
                        >
                          {waitlistSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                          <span>Request access</span>
                        </button>
                      </form>
                    )}
                  </div>
                </div>
              )}

              {/* Secondary Action: Join with Invitation */}
              <button
                type="button"
                onClick={() => setStep('join')}
                className="w-full text-left p-5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] hover:border-zinc-400 dark:hover:border-zinc-600 hover:shadow-xs transition-all flex items-start gap-4 group"
              >
                <div className="w-10 h-10 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 flex items-center justify-center shrink-0">
                  <KeyRound className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
                      Join with Invitation
                    </span>
                    <ChevronRight className="w-4 h-4 text-zinc-400 group-hover:text-zinc-600 dark:group-hover:text-zinc-200 transition-colors" />
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 leading-relaxed">
                    Have an invitation link or code from a studio or client portal? Enter your invite to access your assigned organization or team.
                  </p>
                </div>
              </button>
            </div>

            <div className="pt-2 text-[11px] text-zinc-400 dark:text-zinc-500 border-t border-[var(--border-subtle)] flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-zinc-500" />
              <span>Multi-tenant workspace isolation. You cannot access workspaces without an explicit owner or member grant.</span>
            </div>
          </div>
        )}

        {step === 'create' && canCreateWorkspace && (
          <div className="yille-solid-card rounded-2xl p-8 sm:p-10 space-y-6">
            <button
              type="button"
              onClick={() => {
                setStep('welcome');
                setCreateError(null);
              }}
              className="inline-flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to options</span>
            </button>

            <div className="space-y-1">
              <h2 className="text-xl sm:text-2xl font-semibold text-[#111114] dark:text-[#F5F5F7] font-display tracking-tight">
                Create Your Workspace
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                You will be assigned the workspace Owner role. Workspace isolation guarantees your business records remain strictly private.
              </p>
            </div>

            {createError && (
              <div className="p-3 text-xs rounded-lg border border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400 leading-relaxed">
                {createError}
              </div>
            )}

            <form onSubmit={handleCreateSubmit} className="space-y-5">
              {/* Workspace Name */}
              <div className="space-y-1.5">
                <label
                  htmlFor="onboarding-workspace-name"
                  className="block text-xs font-semibold text-[#111114] dark:text-[#F5F5F7] font-display"
                >
                  Workspace or Studio Name <span className="text-red-500">*</span>
                </label>
                <input
                  id="onboarding-workspace-name"
                  type="text"
                  required
                  autoFocus
                  maxLength={120}
                  value={workspaceName}
                  onChange={(e) => {
                    setWorkspaceName(e.target.value);
                    if (createError) setCreateError(null);
                  }}
                  placeholder="e.g., Vanguard Interactive or Studio Horizon"
                  className="w-full px-3.5 py-2.5 text-xs rounded-lg liquid-glass-control font-sans"
                />
                <div className="text-[11px] text-zinc-400 dark:text-zinc-500 flex items-center justify-between">
                  <span>Between 2 and 120 characters</span>
                  <span>{workspaceName.trim().length}/120</span>
                </div>
              </div>

              {/* Currency & Settings */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div className="space-y-1.5">
                  <label
                    htmlFor="onboarding-currency"
                    className="block text-xs font-semibold text-[#111114] dark:text-[#F5F5F7] font-display"
                  >
                    Default Currency
                  </label>
                  <select
                    id="onboarding-currency"
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                    className="w-full px-3.5 py-2.5 text-xs rounded-lg liquid-glass-control font-sans bg-transparent"
                  >
                    <option value="EUR">EUR (€)</option>
                    <option value="USD">USD ($)</option>
                    <option value="GBP">GBP (£)</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="onboarding-date-format"
                    className="block text-xs font-semibold text-[#111114] dark:text-[#F5F5F7] font-display"
                  >
                    Date Format
                  </label>
                  <select
                    id="onboarding-date-format"
                    value={dateFormat}
                    onChange={(e) => setDateFormat(e.target.value as DateFormatPreference)}
                    className="w-full px-3.5 py-2.5 text-xs rounded-lg liquid-glass-control font-sans bg-transparent"
                  >
                    <option value="DD/MM/YYYY">DD/MM/YYYY (e.g. 31/12/2026)</option>
                    <option value="YYYY-MM-DD">YYYY-MM-DD (e.g. 2026-12-31)</option>
                    <option value="MM/DD/YYYY">MM/DD/YYYY (e.g. 12/31/2026)</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5 pt-1">
                <label
                  htmlFor="onboarding-timezone"
                  className="block text-xs font-semibold text-[#111114] dark:text-[#F5F5F7] font-display"
                >
                  Timezone
                </label>
                <input
                  id="onboarding-timezone"
                  type="text"
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  placeholder="e.g. Europe/Athens, America/New_York"
                  className="w-full px-3.5 py-2.5 text-xs rounded-lg liquid-glass-control font-sans"
                />
              </div>

              <div className="pt-3 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setStep('welcome')}
                  disabled={isCreating}
                  className="px-4 py-2.5 text-xs font-medium rounded-lg yille-btn-secondary"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={isCreating || workspaceName.trim().length < 2}
                  className="px-5 py-2.5 text-xs font-semibold rounded-lg yille-btn-primary inline-flex items-center gap-2 disabled:opacity-50"
                >
                  {isCreating ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Creating workspace...</span>
                    </>
                  ) : (
                    <>
                      <Building2 className="w-3.5 h-3.5" />
                      <span>Create Workspace & Enter</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        )}

        {step === 'join' && (
          <div className="yille-solid-card rounded-2xl p-8 sm:p-10 space-y-6">
            <button
              type="button"
              onClick={() => {
                setStep('welcome');
                setInviteError(null);
                setVerifiedInvite(null);
              }}
              className="inline-flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to options</span>
            </button>

            <div className="space-y-1">
              <h2 className="text-xl sm:text-2xl font-semibold text-[#111114] dark:text-[#F5F5F7] font-display tracking-tight">
                Join with Invitation
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Paste the invitation link or token provided by your studio or client administrator.
              </p>
            </div>

            {inviteError && (
              <div className="p-3 text-xs rounded-lg border border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400 leading-relaxed">
                {inviteError}
              </div>
            )}

            {!verifiedInvite ? (
              <form onSubmit={handleVerifyInvite} className="space-y-5">
                <div className="space-y-1.5">
                  <label
                    htmlFor="onboarding-invite-input"
                    className="block text-xs font-semibold text-[#111114] dark:text-[#F5F5F7] font-display"
                  >
                    Invitation Link or Code <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    id="onboarding-invite-input"
                    rows={3}
                    required
                    autoFocus
                    value={inviteInput}
                    onChange={(e) => {
                      setInviteInput(e.target.value);
                      if (inviteError) setInviteError(null);
                    }}
                    placeholder="e.g. https://app.yillee.com/?portal_invite=ws_123.inv_456.token789 or your invitation token"
                    className="w-full px-3.5 py-2.5 text-xs rounded-lg liquid-glass-control font-mono leading-relaxed"
                  />
                  <div className="text-[11px] text-zinc-400 dark:text-zinc-500">
                    Supports full invitation URLs or direct token strings.
                  </div>
                </div>

                <div className="pt-2 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setStep('welcome')}
                    className="px-4 py-2.5 text-xs font-medium rounded-lg yille-btn-secondary"
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    disabled={isVerifyingInvite || !inviteInput.trim()}
                    className="px-5 py-2.5 text-xs font-semibold rounded-lg yille-btn-primary inline-flex items-center gap-2 disabled:opacity-50"
                  >
                    {isVerifyingInvite ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Verifying invitation...</span>
                      </>
                    ) : (
                      <>
                        <KeyRound className="w-3.5 h-3.5" />
                        <span>Verify Invitation</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-6 pt-2">
                <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] space-y-3">
                  <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 text-xs font-medium">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>Invitation verified by server</span>
                  </div>

                  <div className="space-y-1">
                    <div className="text-base font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
                      {verifiedInvite.title}
                    </div>
                    <div className="text-xs text-zinc-600 dark:text-zinc-400">
                      {verifiedInvite.subtitle}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-[var(--border-subtle)] grid grid-cols-2 gap-2 text-[11px]">
                    <div>
                      <span className="text-zinc-400">Invited By:</span>{' '}
                      <span className="font-medium text-zinc-700 dark:text-zinc-300">
                        {verifiedInvite.invitedBy}
                      </span>
                    </div>
                    <div>
                      <span className="text-zinc-400">Assigned Role:</span>{' '}
                      <span className="font-medium text-zinc-700 dark:text-zinc-300">
                        {verifiedInvite.role}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setVerifiedInvite(null);
                      setInviteInput('');
                    }}
                    className="px-4 py-2.5 text-xs font-medium rounded-lg yille-btn-secondary"
                  >
                    Different code
                  </button>

                  <button
                    type="button"
                    onClick={handleProceedWithVerifiedInvite}
                    className="px-5 py-2.5 text-xs font-semibold rounded-lg yille-btn-primary inline-flex items-center gap-2"
                  >
                    <span>Accept Invitation & Join</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="max-w-4xl w-full mx-auto text-center text-xs text-zinc-400 dark:text-zinc-500 py-4">
        Yillee Business Management &middot; Protected Multi-Workspace Isolation
      </footer>
    </div>
  );
};
