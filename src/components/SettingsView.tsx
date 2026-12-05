import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Bell,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Info,
  Key,
  Lock,
  Mail,
  Monitor,
  Moon,
  Plus,
  RefreshCw,
  Shield,
  ShieldCheck,
  Sun,
  Trash2,
  Upload,
  UserPlus,
} from 'lucide-react';
import {
  DISCONNECT_GOOGLE_MODAL_COPY,
  MIN_PASSWORD_LENGTH,
  validateChangeEmailInput,
  validatePasswordChangeInput,
  validatePasswordStrength,
} from '../domain/businessLogic';
import {
  THIRD_PARTY_ACKNOWLEDGEMENTS,
  YILLE_APP_META,
  buildCopyAppDetailsText,
  formatBuildTimestamp,
} from '../config/appMeta';
import { YILLE_CHANGELOG } from '../config/changelog';

/** Releases listed in About → What's new before "Show all". */
const RECENT_RELEASES_SHOWN = 5;
import { PublicPageRoute } from '../config/legalAndSupportContent';
import {
  countWorkspaceNotificationOverrides,
  createDefaultWorkspacePortalConfig,
  exportTimeEntriesToCsv,
  generateWorkspaceCsv,
  getWorkspaceNotificationOverrides,
  hasWorkspaceNotificationOverride,
  resolveAssetType,
  resolveEffectiveNotificationPreferences,
} from '../domain/businessLogic';
import { NotificationPreferenceToast, Switch } from './Switch';
import { useWorkspace } from '../context/WorkspaceContext';
import { OwnerMemberCostRatesSection } from './TimeTrackingComponents';
import {
  ActivityEvent,
  Charge,
  Client,
  CurrencyCode,
  DateFormatPreference,
  Expense,
  NotificationCategory,
  Payment,
  Project,
  RenewalRecord,
  Service,
  SettingsTab,
  Supplier,
  Task,
  ThemePreference,
  Website,
  Workspace,
  WorkspaceEntitlement,
  WorkspaceMember,
  WorkspaceMemberInvitation,
  WorkspacePortalConfig,
  WorkspaceRole,
} from '../types/domain';
import {
  createWorkspaceMemberInvitationRecord,
  revokeWorkspaceMemberInvitationRecord,
  rotateWorkspaceMemberInvitationRecord,
} from '../services/workspaceRepository';
import { YilleWordmark } from './YilleWordmark';
import { WorkspaceAvatar } from './WorkspaceAvatar';
import {
  WORKSPACE_AVATAR_ACCEPT,
  WorkspaceAvatarError,
  createWorkspaceAvatarDataUrl,
} from '../lib/workspaceAvatar';

export function SettingsView({
  workspace,
  isOwner,
  currentUserId,
  workspaceMembers,
  entitlement,
  themePreference,
  reducedTransparency,
  onSetThemePreference,
  onSetReducedTransparency,
  onUpdateWorkspace,
  onUpdateWorkspaceLogo,
  onAddMember,
  onUpdateMemberRole,
  onRemoveMember,
  onOpenCreateWorkspace,
  operatorStatus = null,
  clients,
  projects,
  websites,
  services,
  renewals,
  charges,
  payments,
  suppliers = [],
  expenses = [],
  tasks,
  activities,
  activeSettingsTab = 'workspace',
  onChangeSettingsTab,
  onNavigatePublic,
  portalConfig,
  onSavePortalConfig,
}: {
  workspace: Workspace;
  isOwner: boolean;
  currentUserId: string;
  workspaceMembers: WorkspaceMember[];
  entitlement: WorkspaceEntitlement | null;
  themePreference: ThemePreference;
  reducedTransparency: boolean;
  onSetThemePreference: (theme: ThemePreference) => Promise<void>;
  onSetReducedTransparency: (enabled: boolean) => Promise<void>;
  /** Sets (data URL) or removes (null) the workspace avatar image. Owner only. */
  onUpdateWorkspaceLogo?: (logoImage: string | null) => Promise<void>;
  onUpdateWorkspace: (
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
    >
  ) => Promise<void>;
  onAddMember: (data: {
    targetUserId: string;
    email: string;
    displayName: string;
    role: WorkspaceRole;
  }) => Promise<void>;
  onUpdateMemberRole: (member: WorkspaceMember, newRole: WorkspaceRole) => Promise<void>;
  onRemoveMember: (member: WorkspaceMember) => Promise<void>;
  onOpenCreateWorkspace: () => void;
  operatorStatus?: { authorized: boolean; operatorAllowlistConfigured: boolean } | null;
  clients: Client[];
  projects: Project[];
  websites: Website[];
  services: Service[];
  renewals: RenewalRecord[];
  charges: Charge[];
  payments: Payment[];
  suppliers?: Supplier[];
  expenses?: Expense[];
  tasks: Task[];
  activities: ActivityEvent[];
  activeSettingsTab?: SettingsTab;
  onChangeSettingsTab?: (tab: SettingsTab) => void;
  onNavigatePublic?: (route: PublicPageRoute) => void;
  portalConfig?: WorkspacePortalConfig | null;
  onSavePortalConfig?: (config: WorkspacePortalConfig) => Promise<void>;
}) {
  const {
    user,
    profile,
    memberships,
    timeEntries,
    supportRequests,
    memberCostRates,
    timeEntryCostSnapshots,
    memberInvitations,
    providerStatus,
    pendingEmailChange,
    clearPendingEmailChange,
    requestEmailChange,
    refreshAndSyncIdentity,
    changePassword,
    verifyPasswordSignInMethod,
    unlinkGoogleAccount,
    linkGoogleAccount,
    linkPasswordAccount,
    sendPasswordReset,
    resendVerificationEmail,
    refreshUserVerification,
    notificationPreferences,
    updateNotificationPreference,
    resetWorkspaceNotificationPreferences,
  } = useWorkspace();
  const [internalTab, setInternalTab] = useState<SettingsTab>(activeSettingsTab);
  const currentTab = onChangeSettingsTab ? activeSettingsTab : internalTab;
  const setTab = (next: SettingsTab) => {
    if (onChangeSettingsTab) {
      onChangeSettingsTab(next);
    } else {
      setInternalTab(next);
    }
  };

  // Account & Security tab state
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmNewPassword, setShowConfirmNewPassword] = useState(false);
  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [linkingGoogle, setLinkingGoogle] = useState(false);
  const [settingPassword, setSettingPassword] = useState(false);
  const [sendingReset, setSendingReset] = useState(false);
  const [resendingEmail, setResendingEmail] = useState(false);
  const [refreshingEmailStatus, setRefreshingEmailStatus] = useState(false);

  // Change Email state
  const [showChangeEmailForm, setShowChangeEmailForm] = useState(false);
  const [nextEmailInput, setNextEmailInput] = useState('');
  const [confirmNextEmailInput, setConfirmNextEmailInput] = useState('');
  const [changeEmailPassword, setChangeEmailPassword] = useState('');
  const [showChangeEmailPassword, setShowChangeEmailPassword] = useState(false);
  const [submittingEmailChange, setSubmittingEmailChange] = useState(false);
  const [syncingIdentity, setSyncingIdentity] = useState(false);

  // Change Password inline state (when password provider is already linked)
  const [showChangePasswordForm, setShowChangePasswordForm] = useState(false);
  const [currentPasswordInput, setCurrentPasswordInput] = useState('');
  const [updatedPasswordInput, setUpdatedPasswordInput] = useState('');
  const [confirmUpdatedPasswordInput, setConfirmUpdatedPasswordInput] = useState('');
  const [showCurrentPasswordInput, setShowCurrentPasswordInput] = useState(false);
  const [showUpdatedPasswordInput, setShowUpdatedPasswordInput] = useState(false);
  const [updatingPassword, setUpdatingPassword] = useState(false);

  // Verify Password Sign-In state (post-conversion or pre-disconnect check)
  const [showVerifyPasswordForm, setShowVerifyPasswordForm] = useState(false);
  const [verifyPasswordInput, setVerifyPasswordInput] = useState('');
  const [verifyingPassword, setVerifyingPassword] = useState(false);

  // Disconnect Google confirmation modal state
  const [showDisconnectGoogleModal, setShowDisconnectGoogleModal] = useState(false);
  const [disconnectGooglePassword, setDisconnectGooglePassword] = useState('');
  const [showDisconnectGooglePassword, setShowDisconnectGooglePassword] = useState(false);
  const [disconnectingGoogle, setDisconnectingGoogle] = useState(false);
  const [disconnectGoogleError, setDisconnectGoogleError] = useState<string | null>(null);

  const [accountFeedback, setAccountFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [notifPrefScope, setNotifPrefScope] = useState<'global' | 'workspace'>('global');
  const [savingNotifCategory, setSavingNotifCategory] = useState<NotificationCategory | null>(null);
  const [resettingWorkspacePrefs, setResettingWorkspacePrefs] = useState(false);
  const [notifPrefToast, setNotifPrefToast] = useState<string | null>(null);
  const [notifPrefError, setNotifPrefError] = useState<{
    message: string;
    category: NotificationCategory;
    title: string;
    nextVal: boolean;
    scope: 'global' | 'workspace';
  } | null>(null);
  const notifPrefToastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const dismissNotifPrefToast = () => {
    if (notifPrefToastTimerRef.current) {
      clearTimeout(notifPrefToastTimerRef.current);
      notifPrefToastTimerRef.current = null;
    }
    setNotifPrefToast(null);
  };

  const showNotifPrefToast = (msg: string) => {
    if (notifPrefToastTimerRef.current) {
      clearTimeout(notifPrefToastTimerRef.current);
    }
    setNotifPrefToast(msg);
    notifPrefToastTimerRef.current = setTimeout(() => {
      setNotifPrefToast(null);
      notifPrefToastTimerRef.current = null;
    }, 3000);
  };

  useEffect(() => {
    return () => {
      if (notifPrefToastTimerRef.current) {
        clearTimeout(notifPrefToastTimerRef.current);
      }
    };
  }, []);

  const handleToggleNotificationPreference = async (
    category: NotificationCategory,
    title: string,
    nextVal: boolean,
    scope: 'global' | 'workspace'
  ) => {
    setSavingNotifCategory(category);
    setNotifPrefError(null);
    try {
      await updateNotificationPreference(category, nextVal, scope, workspace.id);
      showNotifPrefToast('Notification preference saved.');
    } catch (err) {
      dismissNotifPrefToast();
      setNotifPrefError({
        message:
          err instanceof Error
            ? err.message
            : 'Failed to save notification preference. Please try again.',
        category,
        title,
        nextVal,
        scope,
      });
    } finally {
      setSavingNotifCategory(null);
    }
  };

  const handleResetWorkspaceNotificationPreferences = async () => {
    setResettingWorkspacePrefs(true);
    setNotifPrefError(null);
    try {
      await resetWorkspaceNotificationPreferences(workspace.id);
      showNotifPrefToast('Notification preferences reset to global defaults.');
    } catch (err) {
      dismissNotifPrefToast();
      setNotifPrefError({
        message:
          err instanceof Error
            ? err.message
            : 'Failed to reset workspace notification preferences.',
        category: 'requests',
        title: 'Workspace Defaults',
        nextVal: true,
        scope: 'workspace',
      });
    } finally {
      setResettingWorkspacePrefs(false);
    }
  };

  const workspaceOverrideCount = countWorkspaceNotificationOverrides(
    profile?.notificationPreferences,
    workspace.id
  );
  const workspaceOverridesMap = getWorkspaceNotificationOverrides(
    profile?.notificationPreferences,
    workspace.id
  );

  const [name, setName] = useState(workspace.name);
  const [slug, setSlug] = useState(workspace.slug);
  const [logoText, setLogoText] = useState(workspace.logoText);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const [savingAvatar, setSavingAvatar] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);

  const handleAvatarFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !isOwner || !onUpdateWorkspaceLogo) return;
    setAvatarError(null);
    setSavingAvatar(true);
    try {
      const dataUrl = await createWorkspaceAvatarDataUrl(file);
      await onUpdateWorkspaceLogo(dataUrl);
    } catch (err) {
      setAvatarError(
        err instanceof WorkspaceAvatarError ? err.message : 'The avatar could not be saved. Please try again.'
      );
    } finally {
      setSavingAvatar(false);
    }
  };

  const handleRemoveAvatar = async () => {
    if (!isOwner || !onUpdateWorkspaceLogo) return;
    setAvatarError(null);
    setSavingAvatar(true);
    try {
      await onUpdateWorkspaceLogo(null);
    } catch {
      setAvatarError('The avatar could not be removed. Please try again.');
    } finally {
      setSavingAvatar(false);
    }
  };
  const [contactEmail, setContactEmail] = useState(workspace.contactEmail);
  const [contactPhone, setContactPhone] = useState(workspace.contactPhone);
  const [billingAddress, setBillingAddress] = useState(workspace.billingAddress);
  const [taxId, setTaxId] = useState(workspace.taxId);
  const [defaultCurrency, setDefaultCurrency] = useState<CurrencyCode>(workspace.defaultCurrency);
  const [timezone, setTimezone] = useState(workspace.timezone);
  const [dateFormat, setDateFormat] = useState<DateFormatPreference>(workspace.dateFormat);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsSavedMsg, setSettingsSavedMsg] = useState(false);

  // Invite Team Member by Email state
  const [inviteMemberName, setInviteMemberName] = useState('');
  const [inviteMemberEmail, setInviteMemberEmail] = useState('');
  const [inviteMemberRole, setInviteMemberRole] = useState<WorkspaceRole>('member');
  const [creatingMemberInvite, setCreatingMemberInvite] = useState(false);
  const [rotatingInviteId, setRotatingInviteId] = useState<string | null>(null);
  const [revokingInviteId, setRevokingInviteId] = useState<string | null>(null);
  const [memberInviteError, setMemberInviteError] = useState<string | null>(null);
  const [generatedMemberInvite, setGeneratedMemberInvite] = useState<{
    invitationId: string;
    email: string;
    fullName?: string;
    role: WorkspaceRole;
    expiresAt: string;
    url: string;
  } | null>(null);
  const [copiedMemberInviteLink, setCopiedMemberInviteLink] = useState(false);

  // Legacy Administrative Add Member by UID form state
  const [newMemberUid, setNewMemberUid] = useState('');
  const [newMemberName, setNewMemberName] = useState('');
  const [newMemberEmail, setNewMemberEmail] = useState('');
  const [newMemberRole, setNewMemberRole] = useState<WorkspaceRole>('member');
  const [addingMember, setAddingMember] = useState(false);
  const [memberError, setMemberError] = useState<string | null>(null);

  // About Yille states
  const [techDetailsExpanded, setTechDetailsExpanded] = useState(false);
  const [showAllReleases, setShowAllReleases] = useState(false);
  const visibleReleases = showAllReleases
    ? YILLE_CHANGELOG
    : YILLE_CHANGELOG.slice(0, RECENT_RELEASES_SHOWN);
  const [copyFeedback, setCopyFeedback] = useState<'idle' | 'copied' | 'failed'>('idle');

  // Client Portal Settings state
  const [portalEnabled, setPortalEnabled] = useState<boolean>(portalConfig?.portalEnabled ?? true);
  const [portalBrandName, setPortalBrandName] = useState<string>(
    portalConfig?.brandName ?? workspace.name
  );
  const [portalWelcomeMessage, setPortalWelcomeMessage] = useState<string>(
    portalConfig?.welcomeMessage ??
      'Welcome to your client portal. Here you can track active services, submit support requests, review invoices, and monitor project milestones.'
  );
  const [portalSections, setPortalSections] = useState({
    overview: portalConfig?.sections?.overview ?? true,
    services: portalConfig?.sections?.services ?? true,
    requests: portalConfig?.sections?.requests ?? true,
    billing: portalConfig?.sections?.billing ?? true,
    projects: portalConfig?.sections?.projects ?? true,
    quotes: portalConfig?.sections?.quotes ?? true,
  });
  const [portalAllowInvites, setPortalAllowInvites] = useState<boolean>(
    portalConfig?.allowClientAdminInviteMembers ?? true
  );
  const [savingPortal, setSavingPortal] = useState(false);
  const [portalSavedMsg, setPortalSavedMsg] = useState(false);

  useEffect(() => {
    if (portalConfig) {
      setPortalEnabled(portalConfig.portalEnabled);
      setPortalBrandName(portalConfig.brandName ?? workspace.name);
      setPortalWelcomeMessage(portalConfig.welcomeMessage ?? '');
      setPortalSections(portalConfig.sections);
      setPortalAllowInvites(portalConfig.allowClientAdminInviteMembers ?? portalConfig.allowClientAdminInvites ?? true);
    }
  }, [portalConfig, workspace.name]);

  const handleSavePortalConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner || !onSavePortalConfig) return;
    setSavingPortal(true);
    setPortalSavedMsg(false);
    try {
      const nowISO = new Date().toISOString();
      const updated: WorkspacePortalConfig = {
        id: 'settings',
        workspaceId: workspace.id,
        portalEnabled,
        workspaceName: workspace.name,
        brandName: (portalBrandName || workspace.name).trim().slice(0, 80),
        welcomeMessage: portalWelcomeMessage.trim().slice(0, 500),
        logoText: portalConfig?.logoText || workspace.name,
        contactEmail: portalConfig?.contactEmail || '',
        contactPhone: portalConfig?.contactPhone || '',
        defaultCurrency: portalConfig?.defaultCurrency || workspace.defaultCurrency,
        dateFormat: portalConfig?.dateFormat || workspace.dateFormat,
        sections: portalSections,
        allowClientAdminInvites: portalAllowInvites,
        allowClientAdminInviteMembers: portalAllowInvites,
        primaryAccentColor: portalConfig?.primaryAccentColor || '#0A84FF',
        updatedBy: currentUserId,
        updatedAt: nowISO,
      };
      await onSavePortalConfig(updated);
      setPortalSavedMsg(true);
      setTimeout(() => setPortalSavedMsg(false), 3000);
    } finally {
      setSavingPortal(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner) return;
    setSavingSettings(true);
    setSettingsSavedMsg(false);
    try {
      await onUpdateWorkspace({
        name,
        slug,
        logoText,
        contactEmail,
        contactPhone,
        billingAddress,
        taxId,
        defaultCurrency,
        timezone,
        dateFormat,
      });
      setSettingsSavedMsg(true);
      setTimeout(() => setSettingsSavedMsg(false), 3000);
    } finally {
      setSavingSettings(false);
    }
  };

  const resolveShareableMemberInviteUrl = (
    returnedUrl: string,
    invitationId: string,
    rawToken: string
  ): string => {
    if (returnedUrl && returnedUrl.startsWith('http')) {
      return returnedUrl;
    }
    const baseOrigin =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin.replace(/\/+$/, '')
        : '';
    return `${baseOrigin}/?member_invite=${encodeURIComponent(
      `${workspace.id}.${invitationId}.${rawToken}`
    )}`;
  };

  const handleCopyMemberInviteLink = async (urlToCopy: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(urlToCopy);
        setCopiedMemberInviteLink(true);
        setTimeout(() => setCopiedMemberInviteLink(false), 3000);
      }
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handleCreateMemberInvitationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner || !user) return;
    setCreatingMemberInvite(true);
    setMemberInviteError(null);
    setCopiedMemberInviteLink(false);
    try {
      const result = await createWorkspaceMemberInvitationRecord({
        user,
        workspaceId: workspace.id,
        email: inviteMemberEmail.trim(),
        fullName: inviteMemberName.trim(),
        role: inviteMemberRole,
        expiresInDays: 7,
      });
      const fullUrl = resolveShareableMemberInviteUrl(
        result.invitationUrl,
        result.invitation.id,
        result.rawToken
      );
      setGeneratedMemberInvite({
        invitationId: result.invitation.id,
        email: result.invitation.email,
        fullName: result.invitation.fullName,
        role: result.invitation.role,
        expiresAt: result.invitation.expiresAt,
        url: fullUrl,
      });
      setInviteMemberName('');
      setInviteMemberEmail('');
      setInviteMemberRole('member');
      await handleCopyMemberInviteLink(fullUrl);
    } catch (err) {
      setMemberInviteError(
        err instanceof Error ? err.message : 'Failed to generate team invitation link.'
      );
    } finally {
      setCreatingMemberInvite(false);
    }
  };

  const handleRotateMemberInvitation = async (inv: WorkspaceMemberInvitation) => {
    if (!isOwner || !user) return;
    setRotatingInviteId(inv.id);
    setMemberInviteError(null);
    setCopiedMemberInviteLink(false);
    try {
      const result = await rotateWorkspaceMemberInvitationRecord({
        user,
        workspaceId: workspace.id,
        invitationId: inv.id,
        expiresInDays: 7,
      });
      const fullUrl = resolveShareableMemberInviteUrl(
        result.invitationUrl,
        result.invitation.id,
        result.rawToken
      );
      setGeneratedMemberInvite({
        invitationId: result.invitation.id,
        email: result.invitation.email,
        fullName: result.invitation.fullName,
        role: result.invitation.role,
        expiresAt: result.invitation.expiresAt,
        url: fullUrl,
      });
      await handleCopyMemberInviteLink(fullUrl);
    } catch (err) {
      setMemberInviteError(
        err instanceof Error ? err.message : 'Failed to reissue team invitation link.'
      );
    } finally {
      setRotatingInviteId(null);
    }
  };

  const handleRevokeMemberInvitation = async (inv: WorkspaceMemberInvitation) => {
    if (!isOwner || !user) return;
    setRevokingInviteId(inv.id);
    setMemberInviteError(null);
    try {
      await revokeWorkspaceMemberInvitationRecord({
        user,
        workspaceId: workspace.id,
        invitationId: inv.id,
      });
      if (generatedMemberInvite?.invitationId === inv.id) {
        setGeneratedMemberInvite(null);
      }
    } catch (err) {
      setMemberInviteError(
        err instanceof Error ? err.message : 'Failed to revoke team invitation.'
      );
    } finally {
      setRevokingInviteId(null);
    }
  };

  const handleAddMemberSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner) return;
    setAddingMember(true);
    setMemberError(null);
    try {
      await onAddMember({
        targetUserId: newMemberUid,
        email: newMemberEmail,
        displayName: newMemberName,
        role: newMemberRole,
      });
      setNewMemberUid('');
      setNewMemberName('');
      setNewMemberEmail('');
      setNewMemberRole('member');
    } catch (err) {
      setMemberError(err instanceof Error ? err.message : 'Failed to add member.');
    } finally {
      setAddingMember(false);
    }
  };

  const handleCopyAppDetails = async () => {
    const text = buildCopyAppDetailsText();
    try {
      if (!navigator.clipboard || !navigator.clipboard.writeText) {
        throw new Error('Clipboard API unavailable');
      }
      await navigator.clipboard.writeText(text);
      setCopyFeedback('copied');
      setTimeout(() => setCopyFeedback('idle'), 3500);
    } catch {
      setCopyFeedback('failed');
      setTimeout(() => setCopyFeedback('idle'), 4000);
    }
  };

  const triggerCsvDownload = (filename: string, csvContent: string) => {
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `${workspace.slug}-${filename}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const exportClientsCsv = () => {
    const csv = generateWorkspaceCsv(
      ['ID', 'Name', 'Contact Name', 'Email', 'Phone', 'Tax ID', 'Billing Address', 'Status'],
      clients.map((c) => [
        c.id,
        c.name,
        c.contactName,
        c.email,
        c.phone,
        c.taxId,
        c.billingAddress,
        c.status,
      ])
    );
    triggerCsvDownload('clients', csv);
  };

  const exportProjectsCsv = () => {
    const csv = generateWorkspaceCsv(
      ['ID', 'Client ID', 'Name', 'Type', 'Status', 'Agreed Fee', 'Currency', 'Start Date', 'Target Date'],
      projects.map((p) => [
        p.id,
        p.clientId,
        p.name,
        p.projectType,
        p.status,
        (p.agreedFeeMinor / 100).toFixed(2),
        p.currency,
        p.startDate,
        p.targetDate,
      ])
    );
    triggerCsvDownload('projects', csv);
  };

  const exportAssetsCsv = () => {
    const csv = generateWorkspaceCsv(
      ['ID', 'Client ID', 'Name', 'Asset Type', 'URL', 'Platform', 'Hosting', 'Registrar', 'Status'],
      websites.map((w) => [
        w.id,
        w.clientId,
        w.name,
        resolveAssetType(
          w,
          projects.filter((p) => p.websiteId === w.id)
        ),
        w.url,
        w.platform,
        w.hostingProvider,
        w.registrar,
        w.status,
      ])
    );
    triggerCsvDownload('assets', csv);
  };

  const exportServicesCsv = () => {
    const csv = generateWorkspaceCsv(
      [
        'ID',
        'Client ID',
        'Name',
        'Category',
        'Selling Price',
        'Direct Cost Est',
        'Currency',
        'Interval',
        'Next Renewal Date',
        'Status',
      ],
      services.map((s) => [
        s.id,
        s.clientId,
        s.name,
        s.category,
        (s.sellingPriceMinor / 100).toFixed(2),
        s.directCostMinor !== null && s.directCostMinor !== undefined
          ? (s.directCostMinor / 100).toFixed(2)
          : '',
        s.currency,
        s.billingInterval,
        s.nextRenewalDate,
        s.status,
      ])
    );
    triggerCsvDownload('services', csv);
  };

  const exportChargesCsv = () => {
    const csv = generateWorkspaceCsv(
      [
        'ID',
        'Client ID',
        'Source Type',
        'Description',
        'Issue Date',
        'Due Date',
        'Amount',
        'Paid',
        'Remaining',
        'Currency',
        'Void',
        'Invoice Ref',
      ],
      charges.map((c) => [
        c.id,
        c.clientId,
        c.sourceType,
        c.description,
        c.issueDate,
        c.dueDate,
        (c.amountMinor / 100).toFixed(2),
        (c.paidMinor / 100).toFixed(2),
        (c.remainingMinor / 100).toFixed(2),
        c.currency,
        c.isVoid,
        c.externalInvoiceRef,
      ])
    );
    triggerCsvDownload('charges', csv);
  };

  const exportPaymentsCsv = () => {
    const csv = generateWorkspaceCsv(
      ['ID', 'Charge ID', 'Client ID', 'Date', 'Amount', 'Currency', 'Method', 'Reference', 'Correction'],
      payments.map((p) => [
        p.id,
        p.chargeId,
        p.clientId,
        p.paymentDate,
        (p.amountMinor / 100).toFixed(2),
        p.currency,
        p.method,
        p.reference,
        p.isCorrection,
      ])
    );
    triggerCsvDownload('payments', csv);
  };

  const exportSuppliersCsv = () => {
    const csv = generateWorkspaceCsv(
      [
        'ID',
        'Name',
        'Category',
        'Contact Email',
        'Website',
        'Billing Details',
        'Notes',
        'Status',
      ],
      suppliers.map((s) => [
        s.id,
        s.name,
        s.category,
        s.contactEmail,
        s.website,
        s.billingDetails,
        s.notes,
        s.status,
      ])
    );
    triggerCsvDownload('suppliers', csv);
  };

  const exportExpensesCsv = () => {
    const supplierMap = new Map(suppliers.map((s) => [s.id, s.name]));
    const csv = generateWorkspaceCsv(
      [
        'ID',
        'Supplier ID',
        'Supplier Name',
        'Category',
        'Description',
        'Issue Date',
        'Due Date',
        'Amount',
        'Paid',
        'Remaining',
        'Currency',
        'Status',
        'Supplier Invoice Ref',
      ],
      expenses.map((e) => [
        e.id,
        e.supplierId,
        supplierMap.get(e.supplierId) || '',
        e.category,
        e.description,
        e.issueDate,
        e.dueDate,
        (e.amountMinor / 100).toFixed(2),
        (e.paidMinor / 100).toFixed(2),
        (e.remainingMinor / 100).toFixed(2),
        e.currency,
        e.status,
        e.supplierInvoiceRef,
      ])
    );
    triggerCsvDownload('expenses', csv);
  };

  const exportTimeEntriesWorkspaceCsv = () => {
    const csv = exportTimeEntriesToCsv({
      entries: timeEntries,
      clients,
      projects,
      tasks,
      requests: supportRequests,
      services,
      includeOwnerCosts: isOwner,
      costSnapshots: timeEntryCostSnapshots,
      costRates: memberCostRates,
      workspaceCurrency: workspace.defaultCurrency,
    });
    triggerCsvDownload('time-entries', csv);
  };

  const inputClass =
    'w-full px-3.5 py-2 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#141418] text-[#111114] dark:text-[#F5F5F7] disabled:opacity-60';
  const labelClass = 'block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5';

  return (
    <div className="space-y-6">
      {/* Page Heading & Settings Sub-navigation */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="yille-page-title text-[#111114] dark:text-[#F5F5F7]">Settings</h2>
          <p className="text-xs text-zinc-600 dark:text-zinc-400">
            Configure workspace preferences, team access, interface theme, and application details.
          </p>
        </div>

        <div
          className="inline-flex items-center gap-1 p-1 rounded-xl liquid-glass-control self-start sm:self-auto max-w-full overflow-x-auto scrollbar-none"
          role="tablist"
          aria-label="Settings views"
        >
          <button
            type="button"
            role="tab"
            aria-selected={currentTab === 'workspace'}
            onClick={() => setTab('workspace')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap shrink-0 ${
              currentTab === 'workspace'
                ? 'bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] font-semibold shadow-xs'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-[#111114] dark:hover:text-[#F5F5F7]'
            }`}
          >
            Workspace &amp; Access
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={currentTab === 'portal'}
            onClick={() => setTab('portal')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
              currentTab === 'portal'
                ? 'bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] font-semibold shadow-xs'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-[#111114] dark:hover:text-[#F5F5F7]'
            }`}
          >
            <Shield className="w-3.5 h-3.5" />
            <span>Client Portal</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={currentTab === 'account'}
            onClick={() => setTab('account')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
              currentTab === 'account'
                ? 'bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] font-semibold shadow-xs'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-[#111114] dark:hover:text-[#F5F5F7]'
            }`}
          >
            <Key className="w-3.5 h-3.5" />
            <span>Account &amp; Security</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={currentTab === 'about'}
            onClick={() => setTab('about')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
              currentTab === 'about'
                ? 'bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] font-semibold shadow-xs'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-[#111114] dark:hover:text-[#F5F5F7]'
            }`}
          >
            <Info className="w-3.5 h-3.5" />
            <span>About Yillee</span>
          </button>
        </div>
      </div>

      {/* ABOUT YILLEE VIEW — Accessible to all authenticated workspace users */}
      {currentTab === 'about' ? (
        <div className="max-w-4xl space-y-6">
          {/* 1. Product Identity & Version Card */}
          <section className="rounded-xl yille-solid-card p-6 sm:p-8 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="space-y-3">
                <YilleWordmark size="lg" />
                <p className="text-sm text-[#111114] dark:text-[#F5F5F7] font-medium leading-relaxed max-w-xl">
                  {YILLE_APP_META.description}
                </p>
                <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400">
                  <span>{YILLE_APP_META.creatorAttribution}</span>
                  <span aria-hidden="true">·</span>
                  <span>{YILLE_APP_META.country}</span>
                  <span aria-hidden="true">·</span>
                  <a
                    href={`mailto:${YILLE_APP_META.supportEmail}`}
                    className="yille-link font-mono"
                  >
                    {YILLE_APP_META.supportEmail}
                  </a>
                </div>
              </div>

              <div className="flex flex-col sm:items-end gap-2 shrink-0">
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs">
                  <span className="font-mono font-semibold text-[#111114] dark:text-[#F5F5F7]">
                    v{YILLE_APP_META.version}
                  </span>
                  <span className="text-zinc-300 dark:text-zinc-700">·</span>
                  <span className="font-medium text-[var(--yille-link)]">
                    {YILLE_APP_META.releaseChannel}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={handleCopyAppDetails}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg yille-btn-secondary whitespace-nowrap shrink-0"
                >
                  {copyFeedback === 'copied' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>Copied app details</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy app details</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {copyFeedback === 'copied' && (
              <div
                role="status"
                className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900/70 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2"
              >
                <Check className="w-4 h-4 shrink-0" />
                <span>
                  Application diagnostics (version, channel, build ID, timestamp, browser, and OS)
                  copied to clipboard. No workspace or personal data was included.
                </span>
              </div>
            )}

            {copyFeedback === 'failed' && (
              <div
                role="alert"
                className="p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/70 text-xs text-red-700 dark:text-red-300 flex items-center gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>
                  Could not copy automatically in this browser context. Expand Technical details
                  below to view and copy the build diagnostics manually.
                </span>
              </div>
            )}

            {/* Collapsible Technical Details */}
            <div className="pt-4 border-t border-[var(--border-subtle)]">
              <button
                type="button"
                aria-expanded={techDetailsExpanded}
                onClick={() => setTechDetailsExpanded((prev) => !prev)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:text-[#111114] dark:hover:text-[#F5F5F7] transition-colors"
              >
                {techDetailsExpanded ? (
                  <ChevronDown className="w-3.5 h-3.5" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5" />
                )}
                <span>Technical details</span>
              </button>

              {techDetailsExpanded && (
                <div className="mt-3 p-4 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="text-zinc-500 dark:text-zinc-400 block">
                      Application version
                    </span>
                    <span className="font-mono font-medium text-[#111114] dark:text-[#F5F5F7]">
                      {YILLE_APP_META.version}
                    </span>
                  </div>
                  <div>
                    <span className="text-zinc-500 dark:text-zinc-400 block">Release channel</span>
                    <span className="font-mono font-medium text-[#111114] dark:text-[#F5F5F7]">
                      {YILLE_APP_META.releaseChannel}
                    </span>
                  </div>
                  <div>
                    <span className="text-zinc-500 dark:text-zinc-400 block">Build ID</span>
                    <span className="font-mono font-medium text-[#111114] dark:text-[#F5F5F7]">
                      {YILLE_APP_META.buildId}
                    </span>
                  </div>
                  <div>
                    <span className="text-zinc-500 dark:text-zinc-400 block">
                      Build date and time
                    </span>
                    <span className="font-mono font-medium text-[#111114] dark:text-[#F5F5F7]">
                      {formatBuildTimestamp(YILLE_APP_META.buildTimestampISO)}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* 2. What's New (Versioned Changelog) */}
          <section className="rounded-xl yille-solid-card p-6 space-y-5">
            <div>
              <h3 className="text-base font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
                What’s new
              </h3>
              <p className="text-xs text-zinc-600 dark:text-zinc-400">
                Recent product updates and release notes for Yillee.
              </p>
            </div>

            <div className="divide-y divide-[var(--border-subtle)]">
              {visibleReleases.map((release) => (
                <div key={release.version} className="py-4 first:pt-0 last:pb-0 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-[#111114] dark:text-[#F5F5F7]">
                        v{release.version}
                      </span>
                      <span className="text-xs text-zinc-400">·</span>
                      <span className="text-xs font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
                        {release.summary}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                      <span>{release.channel}</span>
                      <span>·</span>
                      <span className="font-mono tabular-nums">{release.date}</span>
                    </div>
                  </div>
                  <ul className="space-y-1.5 pl-4 list-disc text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                    {release.highlights.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            {YILLE_CHANGELOG.length > RECENT_RELEASES_SHOWN && (
              <button
                type="button"
                onClick={() => setShowAllReleases((value) => !value)}
                className="text-xs font-medium yille-link"
              >
                {showAllReleases
                  ? 'Show recent releases only'
                  : `Show all ${YILLE_CHANGELOG.length} releases`}
              </button>
            )}
          </section>

          {/* 3. Support & Feedback */}
          <section className="rounded-xl yille-solid-card p-6 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
                  Support &amp; feedback
                </h3>
                <p className="text-xs text-zinc-600 dark:text-zinc-400">
                  Report issues or suggest product improvements for Yillee via{' '}
                  <a
                    href={`mailto:${YILLE_APP_META.supportEmail}`}
                    className="yille-link font-mono"
                  >
                    {YILLE_APP_META.supportEmail}
                  </a>
                  .
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <a
                  href={YILLE_APP_META.supportPath}
                  onClick={(e) => {
                    if (
                      onNavigatePublic &&
                      e.button === 0 &&
                      !e.metaKey &&
                      !e.ctrlKey &&
                      !e.shiftKey &&
                      !e.altKey
                    ) {
                      e.preventDefault();
                      onNavigatePublic('support');
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg yille-btn-primary whitespace-nowrap shrink-0"
                >
                  <span>Report an issue</span>
                </a>
                <a
                  href={YILLE_APP_META.supportPath}
                  onClick={(e) => {
                    if (
                      onNavigatePublic &&
                      e.button === 0 &&
                      !e.metaKey &&
                      !e.ctrlKey &&
                      !e.shiftKey &&
                      !e.altKey
                    ) {
                      e.preventDefault();
                      onNavigatePublic('support');
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg yille-btn-secondary whitespace-nowrap shrink-0"
                >
                  <span>Suggest a feature</span>
                </a>
              </div>
            </div>
          </section>

          {/* 4. Legal & Third-Party Acknowledgements */}
          <section className="rounded-xl yille-solid-card p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
                  Legal &amp; acknowledgements
                </h3>
                <p className="text-xs text-zinc-600 dark:text-zinc-400">
                  Typography and open-source software powering Yillee.
                </p>
              </div>

              <div className="flex items-center gap-4 text-xs">
                <a
                  href={YILLE_APP_META.privacyPath}
                  onClick={(e) => {
                    if (
                      onNavigatePublic &&
                      e.button === 0 &&
                      !e.metaKey &&
                      !e.ctrlKey &&
                      !e.shiftKey &&
                      !e.altKey
                    ) {
                      e.preventDefault();
                      onNavigatePublic('privacy');
                    }
                  }}
                  className="yille-link font-medium"
                >
                  Privacy Policy
                </a>
                <a
                  href={YILLE_APP_META.termsPath}
                  onClick={(e) => {
                    if (
                      onNavigatePublic &&
                      e.button === 0 &&
                      !e.metaKey &&
                      !e.ctrlKey &&
                      !e.shiftKey &&
                      !e.altKey
                    ) {
                      e.preventDefault();
                      onNavigatePublic('terms');
                    }
                  }}
                  className="yille-link font-medium"
                >
                  Terms of Service
                </a>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {THIRD_PARTY_ACKNOWLEDGEMENTS.map((item) => (
                <div
                  key={item.name}
                  className="p-3.5 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] space-y-1 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#111114] dark:text-[#F5F5F7]">
                      {item.name}
                    </span>
                    <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                      {item.license}
                    </span>
                  </div>
                  <p className="text-zinc-600 dark:text-zinc-400">{item.notes}</p>
                </div>
              ))}
            </div>
          </section>
        </div>
      ) : currentTab === 'portal' ? (
        <div className="max-w-4xl space-y-6">
          {/* Header Callout */}
          <div className="rounded-xl yille-solid-card p-6">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Shield className="w-5 h-5 text-[var(--accent-primary)]" />
                  <h3 className="text-base font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
                    Client Portal &amp; Client Access Configuration
                  </h3>
                </div>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 max-w-2xl leading-relaxed">
                  The Yillee Client Portal provides your clients with a secure, authenticated interface to review active services, submit support requests, track project milestones, and inspect invoices. Client accounts are strictly isolated: client users cannot see internal studio notes, direct supplier costs, or other clients' records.
                </p>
              </div>
              {!isOwner && (
                <span className="inline-flex items-center gap-1 text-xs text-amber-700 dark:text-amber-400 shrink-0">
                  <Lock className="w-3.5 h-3.5" />
                  <span>Owner role required to edit</span>
                </span>
              )}
            </div>
          </div>

          <form onSubmit={handleSavePortalConfig} className="space-y-6">
            {/* Master Enablement */}
            <div className="rounded-xl yille-solid-card p-6 space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <label
                    id="workspace-portal-access-label"
                    htmlFor="workspace-portal-access-switch"
                    className="text-sm font-semibold text-[#111114] dark:text-[#F5F5F7] cursor-pointer block"
                  >
                    Workspace Portal Access
                  </label>
                  <p
                    id="workspace-portal-access-desc"
                    className="text-xs text-zinc-600 dark:text-zinc-400"
                  >
                    When enabled, invited client members can sign in and access the portal for their organization.
                  </p>
                </div>
                <Switch
                  id="workspace-portal-access-switch"
                  aria-label="Toggle Workspace Portal Access"
                  aria-describedby="workspace-portal-access-desc"
                  disabled={!isOwner}
                  checked={portalEnabled}
                  onCheckedChange={(next) => setPortalEnabled(next)}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[var(--border-subtle)]">
                <div>
                  <label className={labelClass}>Portal Brand Display Name</label>
                  <input
                    type="text"
                    disabled={!isOwner}
                    value={portalBrandName}
                    onChange={(e) => setPortalBrandName(e.target.value)}
                    placeholder={workspace.name}
                    className={inputClass}
                  />
                  <p className="text-[11px] text-zinc-500 mt-1">
                    Displayed in the client portal header alongside “Powered by Yillee”.
                  </p>
                </div>
                <div>
                  <label className={labelClass}>Client Welcome Message</label>
                  <textarea
                    rows={2}
                    disabled={!isOwner}
                    value={portalWelcomeMessage}
                    onChange={(e) => setPortalWelcomeMessage(e.target.value)}
                    className={inputClass}
                  />
                  <p className="text-[11px] text-zinc-500 mt-1">
                    Greeting shown on the client portal Overview screen.
                  </p>
                </div>
              </div>
            </div>

            {/* Section Visibility Toggles */}
            <div className="rounded-xl yille-solid-card p-6 space-y-4">
              <div>
                <h4 className="text-sm font-semibold text-[#111114] dark:text-[#F5F5F7]">
                  Exposed Portal Sections
                </h4>
                <p className="text-xs text-zinc-600 dark:text-zinc-400">
                  Control which operational sections are available to authorized clients across this workspace.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                {[
                  {
                    id: 'overview' as const,
                    label: 'Overview Dashboard',
                    desc: 'Summary metrics, greeting, and “Needs your attention” panel',
                  },
                  {
                    id: 'services' as const,
                    label: 'Services & Subscriptions',
                    desc: 'Active services, renewal dates, and change request action',
                  },
                  {
                    id: 'requests' as const,
                    label: 'Support & Change Requests',
                    desc: 'Ticket submission, correspondence history, and status tracking',
                  },
                  {
                    id: 'billing' as const,
                    label: 'Billing & Invoices',
                    desc: 'Commercial history, due dates, payments, and client receipts',
                  },
                  {
                    id: 'projects' as const,
                    label: 'Projects & Milestones',
                    desc: 'Published milestones, updates timeline, and client action items',
                  },
                  {
                    id: 'quotes' as const,
                    label: 'Quotes & Proposals',
                    desc: 'Offers, one-time/recurring breakdown, accept and decline flow',
                  },
                ].map(({ id, label, desc }) => (
                  <label
                    key={id}
                    className={`flex items-start gap-3 p-3 rounded-lg border transition-all cursor-pointer ${
                      portalSections[id]
                        ? 'border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/5'
                        : 'border-[var(--border-subtle)] bg-[var(--surface-solid)] opacity-60'
                    }`}
                  >
                    <input
                      type="checkbox"
                      disabled={!isOwner}
                      checked={portalSections[id]}
                      onChange={(e) =>
                        setPortalSections((prev) => ({ ...prev, [id]: e.target.checked }))
                      }
                      className="mt-0.5 rounded text-[var(--accent-primary)] focus:ring-[var(--accent-primary)]"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#111114] dark:text-[#F5F5F7]">
                        {label}
                      </div>
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400">{desc}</div>
                    </div>
                  </label>
                ))}
              </div>
            </div>

            {/* Delegation Settings */}
            <div className="rounded-xl yille-solid-card p-6 space-y-4">
              <div>
                <h4 className="text-sm font-semibold text-[#111114] dark:text-[#F5F5F7]">
                  Client Administrator Permissions
                </h4>
                <p className="text-xs text-zinc-600 dark:text-zinc-400">
                  Allow client organization administrators to invite additional colleagues to their own client portal account.
                </p>
              </div>

              <label className="flex items-center justify-between p-3.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] cursor-pointer">
                <div>
                  <span className="text-xs font-semibold text-[#111114] dark:text-[#F5F5F7] block">
                    Allow Client Admins to invite team members
                  </span>
                  <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Client Admins can issue single-use invitation links for their organization without studio intervention.
                  </span>
                </div>
                <input
                  type="checkbox"
                  disabled={!isOwner}
                  checked={portalAllowInvites}
                  onChange={(e) => setPortalAllowInvites(e.target.checked)}
                  className="rounded text-[var(--accent-primary)] focus:ring-[var(--accent-primary)] w-4 h-4 ml-4"
                />
              </label>
            </div>

            {/* Save & Feedback */}
            {isOwner && (
              <div className="flex items-center justify-between pt-2">
                <button
                  type="submit"
                  disabled={savingPortal}
                  className="px-4 py-2 text-xs font-semibold rounded-lg yille-btn-primary"
                >
                  {savingPortal ? 'Saving Portal Settings...' : 'Save Portal Settings'}
                </button>
                {portalSavedMsg && (
                  <span className="inline-flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400 font-medium">
                    <Check className="w-4 h-4" />
                    <span>Client Portal settings saved.</span>
                  </span>
                )}
              </div>
            )}
          </form>

          {/* Quick link to client management */}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-solid)] p-5 flex items-center justify-between gap-4">
            <div className="space-y-0.5">
              <h4 className="text-xs font-semibold text-[#111114] dark:text-[#F5F5F7]">
                Manage Individual Client Access
              </h4>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Grant or revoke access, reissue invitation links, and manage active team members per client.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (onChangeSettingsTab) {
                  window.location.hash = '#clients';
                }
              }}
              className="px-3 py-1.5 text-xs font-medium rounded-lg yille-btn-secondary shrink-0"
            >
              Go to Clients
            </button>
          </div>
        </div>
      ) : currentTab === 'account' ? (
        /* ACCOUNT & SECURITY VIEW */
        <div className="max-w-4xl space-y-6">
          {/* 1. Profile & Email Verification Card (Section A) */}
          <section className="rounded-xl yille-solid-card p-6 sm:p-8 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
                  Profile &amp; Email Verification
                </h3>
                <p className="text-xs text-zinc-600 dark:text-zinc-400">
                  Your primary personal identity and sign-in email address on Yillee.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {user?.emailVerified ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
                    <Check className="w-3.5 h-3.5" />
                    <span>Email Verified</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20">
                    <AlertCircle className="w-3.5 h-3.5" />
                    <span>Pending Verification</span>
                  </span>
                )}
                {pendingEmailChange && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-500/20">
                    <Mail className="w-3.5 h-3.5" />
                    <span>Email Change Pending Verification</span>
                  </span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] space-y-1">
                <div className="text-[11px] text-zinc-500 font-medium">Display Name</div>
                <div className="font-semibold text-[#111114] dark:text-[#F5F5F7]">
                  {profile?.displayName || user?.displayName || 'Studio User'}
                </div>
              </div>
              <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] flex items-center justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="text-[11px] text-zinc-500 font-medium">Primary Email Address</div>
                  <div
                    className="font-semibold text-[#111114] dark:text-[#F5F5F7] break-all"
                    data-testid="account-primary-email"
                  >
                    {user?.email || 'No email associated'}
                  </div>
                </div>
                <button
                  type="button"
                  data-testid="toggle-change-email-btn"
                  onClick={() => {
                    setShowChangeEmailForm((prev) => !prev);
                    setAccountFeedback(null);
                  }}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg yille-btn-secondary shrink-0 cursor-pointer"
                >
                  {showChangeEmailForm ? 'Close' : 'Change Email'}
                </button>
              </div>
            </div>

            {/* Provider-Specific Email Distinction Notice */}
            {providerStatus.hasGoogle && providerStatus.googleEmail && (
              <div
                data-testid="provider-email-distinction-banner"
                className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] flex items-start gap-2.5 text-xs text-zinc-600 dark:text-zinc-300"
              >
                <Info className="w-4 h-4 text-[var(--accent-primary)] shrink-0 mt-0.5" />
                <div className="space-y-1 leading-relaxed">
                  <div>
                    <span className="font-semibold text-[#111114] dark:text-[#F5F5F7]">
                      Connected Google Account Email:{' '}
                    </span>
                    <span className="font-mono text-[11px]">{providerStatus.googleEmail}</span>
                  </div>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    {providerStatus.hasProviderEmailMismatch
                      ? `Your primary Yillee email (${user?.email}) differs from your linked Google account (${providerStatus.googleEmail}). Email & Password sign-in uses ${user?.email}, while Google Sign-In uses your connected Google account.`
                      : 'Changing your primary Yillee email updates your Yillee account identity and Email & Password login, but does not modify the email address of your external Google account.'}
                  </p>
                </div>
              </div>
            )}

            {/* Pending Email Change Verification Banner */}
            {pendingEmailChange && (
              <div
                data-testid="pending-email-change-banner"
                className="p-4 rounded-xl border border-blue-500/30 bg-blue-500/5 space-y-3 text-xs"
              >
                <div className="flex items-start gap-2.5">
                  <Mail className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                  <div className="space-y-1 flex-1">
                    <div className="font-semibold text-[#111114] dark:text-[#F5F5F7]">
                      Verify your new email address: {pendingEmailChange.targetEmail}
                    </div>
                    <p className="text-[11px] text-zinc-600 dark:text-zinc-400 leading-relaxed">
                      We sent a confirmation link to{' '}
                      <span className="font-semibold text-[#111114] dark:text-[#F5F5F7]">
                        {pendingEmailChange.targetEmail}
                      </span>
                      . Your current email address (
                      <span className="font-medium">{user?.email}</span>) remains active for sign-in
                      and workspace access until you click the verification link.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    data-testid="check-sync-email-change-btn"
                    onClick={async () => {
                      setSyncingIdentity(true);
                      setAccountFeedback(null);
                      try {
                        const result = await refreshAndSyncIdentity();
                        if (
                          result.email === pendingEmailChange.targetEmail.trim().toLowerCase()
                        ) {
                          setAccountFeedback({
                            type: 'success',
                            text: `Your primary email address has been verified and updated to ${result.email}.`,
                          });
                        } else {
                          setAccountFeedback({
                            type: 'error',
                            text: `Verification for ${pendingEmailChange.targetEmail} is still pending. Please click the verification link sent to that inbox first.`,
                          });
                        }
                      } catch (err) {
                        setAccountFeedback({
                          type: 'error',
                          text:
                            err instanceof Error
                              ? err.message
                              : 'Unable to check email verification status right now.',
                        });
                      } finally {
                        setSyncingIdentity(false);
                      }
                    }}
                    disabled={syncingIdentity}
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg yille-btn-primary flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${syncingIdentity ? 'animate-spin' : ''}`}
                    />
                    <span>
                      {syncingIdentity ? 'Checking...' : "I've Verified My New Email"}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setNextEmailInput(pendingEmailChange.targetEmail);
                      setConfirmNextEmailInput(pendingEmailChange.targetEmail);
                      setShowChangeEmailForm(true);
                    }}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg yille-btn-secondary cursor-pointer"
                  >
                    Resend or Edit Email
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      clearPendingEmailChange();
                    }}
                    className="px-2.5 py-1.5 text-xs text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
                  >
                    Dismiss Notice
                  </button>
                </div>
              </div>
            )}

            {/* Out-of-Sync Profile Email Recovery Banner */}
            {user?.emailVerified &&
              user?.email &&
              profile?.email &&
              user.email.trim().toLowerCase() !== profile.email.trim().toLowerCase() && (
                <div
                  data-testid="profile-sync-recovery-banner"
                  className="p-4 rounded-xl border border-amber-500/30 bg-amber-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-1">
                    <div className="font-semibold text-amber-900 dark:text-amber-300">
                      Profile Email Synchronization Needed
                    </div>
                    <p className="text-[11px] text-amber-800 dark:text-amber-300/90">
                      Your verified sign-in email ({user.email}) has not finished syncing to your
                      Yillee profile record ({profile.email}).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      setSyncingIdentity(true);
                      setAccountFeedback(null);
                      try {
                        await refreshAndSyncIdentity();
                        setAccountFeedback({
                          type: 'success',
                          text: 'Your Yillee profile email is now synchronized with your verified sign-in email.',
                        });
                      } catch (err) {
                        setAccountFeedback({
                          type: 'error',
                          text:
                            err instanceof Error
                              ? err.message
                              : 'Failed to synchronize profile email.',
                        });
                      } finally {
                        setSyncingIdentity(false);
                      }
                    }}
                    disabled={syncingIdentity}
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg yille-btn-primary shrink-0 cursor-pointer"
                  >
                    {syncingIdentity ? 'Syncing...' : 'Retry Profile Sync'}
                  </button>
                </div>
              )}

            {/* Inline Change Email Form */}
            {showChangeEmailForm && (
              <form
                data-testid="change-email-form"
                onSubmit={async (e) => {
                  e.preventDefault();
                  setAccountFeedback(null);
                  const check = validateChangeEmailInput({
                    currentEmail: user?.email,
                    newEmail: nextEmailInput,
                    confirmEmail: confirmNextEmailInput,
                  });
                  if (!check.valid) {
                    setAccountFeedback({
                      type: 'error',
                      text: check.error || 'Please enter a valid new email address.',
                    });
                    return;
                  }
                  setSubmittingEmailChange(true);
                  try {
                    const res = await requestEmailChange({
                      newEmail: check.normalizedNewEmail,
                      confirmEmail: confirmNextEmailInput,
                      currentPassword: changeEmailPassword || undefined,
                    });
                    setShowChangeEmailForm(false);
                    setNextEmailInput('');
                    setConfirmNextEmailInput('');
                    setChangeEmailPassword('');
                    setAccountFeedback({
                      type: 'success',
                      text: `Verification email sent to ${res.targetEmail}. Click the link in that email to complete the change. Your current email (${user?.email}) remains active until verified.`,
                    });
                  } catch (err) {
                    setAccountFeedback({
                      type: 'error',
                      text:
                        err instanceof Error
                          ? err.message
                          : 'Failed to initiate email change.',
                    });
                  } finally {
                    setSubmittingEmailChange(false);
                  }
                }}
                className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-solid)] space-y-3.5 text-xs"
              >
                <div className="space-y-1">
                  <div className="font-semibold text-[#111114] dark:text-[#F5F5F7]">
                    Change Primary Email Address
                  </div>
                  <p className="text-[11px] text-zinc-500 leading-relaxed">
                    We will send a verification link to your new email address using Firebase
                    verify-before-update. Your current email ({user?.email}) and all workspace
                    memberships remain unchanged until you confirm the link.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                      New Email Address
                    </label>
                    <input
                      type="email"
                      required
                      placeholder="name@studio.com"
                      value={nextEmailInput}
                      onChange={(e) => setNextEmailInput(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                      Confirm New Email Address
                    </label>
                    <input
                      type="email"
                      required
                      placeholder="Confirm new email"
                      value={confirmNextEmailInput}
                      onChange={(e) => setConfirmNextEmailInput(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
                    />
                  </div>
                </div>

                {providerStatus.hasPassword && (
                  <div className="space-y-1">
                    <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                      Current Password (verifies recent sign-in)
                    </label>
                    <div className="relative max-w-md">
                      <input
                        type={showChangeEmailPassword ? 'text' : 'password'}
                        placeholder="Enter current password"
                        value={changeEmailPassword}
                        onChange={(e) => setChangeEmailPassword(e.target.value)}
                        className="w-full px-3 py-2 pr-9 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowChangeEmailPassword((v) => !v)}
                        className="absolute inset-y-0 right-0 pr-2.5 flex items-center text-zinc-400 hover:text-zinc-600"
                      >
                        {showChangeEmailPassword ? (
                          <EyeOff className="w-3.5 h-3.5" />
                        ) : (
                          <Eye className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={submittingEmailChange}
                    className="px-3.5 py-1.5 text-xs font-semibold rounded-lg yille-btn-primary cursor-pointer shadow-xs"
                  >
                    {submittingEmailChange
                      ? 'Sending Verification...'
                      : 'Send Verification to New Email'}
                  </button>
                  {providerStatus.hasGoogle && !providerStatus.hasPassword && (
                    <button
                      type="button"
                      disabled={submittingEmailChange}
                      onClick={async () => {
                        setAccountFeedback(null);
                        const check = validateChangeEmailInput({
                          currentEmail: user?.email,
                          newEmail: nextEmailInput,
                          confirmEmail: confirmNextEmailInput,
                        });
                        if (!check.valid) {
                          setAccountFeedback({
                            type: 'error',
                            text: check.error || 'Please enter a valid new email address.',
                          });
                          return;
                        }
                        setSubmittingEmailChange(true);
                        try {
                          const res = await requestEmailChange({
                            newEmail: check.normalizedNewEmail,
                            confirmEmail: confirmNextEmailInput,
                            reauthenticateWithGoogleFirst: true,
                          });
                          setShowChangeEmailForm(false);
                          setNextEmailInput('');
                          setConfirmNextEmailInput('');
                          setAccountFeedback({
                            type: 'success',
                            text: `Verification email sent to ${res.targetEmail}. Click the link in that email to complete the change.`,
                          });
                        } catch (err) {
                          setAccountFeedback({
                            type: 'error',
                            text:
                              err instanceof Error
                                ? err.message
                                : 'Failed to reauthenticate with Google.',
                          });
                        } finally {
                          setSubmittingEmailChange(false);
                        }
                      }}
                      className="px-3 py-1.5 text-xs font-medium rounded-lg yille-btn-secondary cursor-pointer"
                    >
                      Verify with Google &amp; Send
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setShowChangeEmailForm(false);
                      setNextEmailInput('');
                      setConfirmNextEmailInput('');
                      setChangeEmailPassword('');
                    }}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg yille-btn-secondary cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}

            {!user?.emailVerified && (
              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={async () => {
                    setResendingEmail(true);
                    setAccountFeedback(null);
                    try {
                      await resendVerificationEmail();
                      setAccountFeedback({
                        type: 'success',
                        text: 'Verification email sent! Please check your inbox.',
                      });
                    } catch (err) {
                      setAccountFeedback({
                        type: 'error',
                        text: err instanceof Error ? err.message : 'Failed to resend email.',
                      });
                    } finally {
                      setResendingEmail(false);
                    }
                  }}
                  disabled={resendingEmail}
                  className="px-3.5 py-2 text-xs font-medium rounded-lg yille-btn-secondary flex items-center gap-1.5 cursor-pointer"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>{resendingEmail ? 'Sending...' : 'Resend Verification Email'}</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    setRefreshingEmailStatus(true);
                    setAccountFeedback(null);
                    try {
                      const verified = await refreshUserVerification();
                      if (verified) {
                        setAccountFeedback({
                          type: 'success',
                          text: 'Your email address is now verified!',
                        });
                      } else {
                        setAccountFeedback({
                          type: 'error',
                          text: 'Email not verified yet. Please click the link in your email.',
                        });
                      }
                    } finally {
                      setRefreshingEmailStatus(false);
                    }
                  }}
                  disabled={refreshingEmailStatus}
                  className="px-3.5 py-2 text-xs font-semibold rounded-lg yille-btn-primary flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${refreshingEmailStatus ? 'animate-spin' : ''}`}
                  />
                  <span>Check Status</span>
                </button>
              </div>
            )}
          </section>

          {/* Feedback alert */}
          {accountFeedback && (
            <div
              data-testid="account-feedback-alert"
              className={`p-4 rounded-xl border text-xs leading-relaxed flex items-start gap-2.5 ${
                accountFeedback.type === 'success'
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900/60 text-emerald-800 dark:text-emerald-300'
                  : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900/60 text-red-800 dark:text-red-300'
              }`}
            >
              {accountFeedback.type === 'success' ? (
                <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
              )}
              <div className="flex-1">{accountFeedback.text}</div>
            </div>
          )}

          {/* 2. Connected Authentication Methods (Section B) */}
          <section className="rounded-xl yille-solid-card p-6 sm:p-8 space-y-5">
            <div>
              <h3 className="text-base font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
                Connected Authentication Methods
              </h3>
              <p className="text-xs text-zinc-600 dark:text-zinc-400">
                Manage the sign-in methods linked to your Yillee account. Your workspace ownership,
                studio memberships, and Client Portal access remain attached to this account across
                all connected sign-in methods.
              </p>
            </div>

            <div className="space-y-3">
              {/* Google Provider Row */}
              <div
                data-testid="auth-method-google-row"
                className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div className="flex items-start sm:items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-white dark:bg-zinc-800 border border-[var(--border-subtle)] flex items-center justify-center shrink-0">
                    <svg className="w-4 h-4" viewBox="0 0 24 24">
                      <path
                        fill="#4285F4"
                        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                      />
                    </svg>
                  </div>
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-[#111114] dark:text-[#F5F5F7]">
                        Google Account
                      </span>
                      {providerStatus.hasGoogle ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
                          <Check className="w-3 h-3" />
                          <span>Connected</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-zinc-500/10 text-zinc-600 dark:text-zinc-400">
                          Not Connected
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-zinc-500">
                      {providerStatus.hasGoogle ? (
                        <>
                          Connected for one-click sign-in
                          {providerStatus.googleEmail ? (
                            <span className="font-medium text-zinc-700 dark:text-zinc-300">
                              {' '}
                              ({providerStatus.googleEmail})
                            </span>
                          ) : null}
                          .
                        </>
                      ) : (
                        'Not connected. Link a Google account for one-click sign-in.'
                      )}
                    </div>
                    {providerStatus.hasGoogle && !providerStatus.canUnlinkGoogle && (
                      <div className="text-[11px] text-amber-700 dark:text-amber-400 pt-0.5">
                        {providerStatus.unlinkGoogleBlockReason}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {providerStatus.hasGoogle ? (
                    providerStatus.canUnlinkGoogle ? (
                      <button
                        type="button"
                        data-testid="open-disconnect-google-modal-btn"
                        onClick={() => {
                          setDisconnectGooglePassword('');
                          setDisconnectGoogleError(null);
                          setShowDisconnectGoogleModal(true);
                        }}
                        className="px-3 py-1.5 text-xs font-medium text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900/50 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition-colors cursor-pointer"
                      >
                        Disconnect Google
                      </button>
                    ) : null
                  ) : (
                    <button
                      type="button"
                      data-testid="connect-google-btn"
                      onClick={async () => {
                        setLinkingGoogle(true);
                        setAccountFeedback(null);
                        try {
                          await linkGoogleAccount();
                          setAccountFeedback({
                            type: 'success',
                            text: 'Google account linked to your Yillee profile! You can now sign in with either Google or Email & Password.',
                          });
                        } catch (err) {
                          setAccountFeedback({
                            type: 'error',
                            text:
                              err instanceof Error ? err.message : 'Failed to link Google account.',
                          });
                        } finally {
                          setLinkingGoogle(false);
                        }
                      }}
                      disabled={linkingGoogle}
                      className="px-3 py-1.5 text-xs font-semibold rounded-lg yille-btn-primary flex items-center gap-1.5 cursor-pointer shadow-xs"
                    >
                      {linkingGoogle ? 'Connecting...' : 'Connect Google'}
                    </button>
                  )}
                </div>
              </div>

              {/* Email & Password Provider Row */}
              <div
                data-testid="auth-method-password-row"
                className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div className="flex items-start sm:items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-white dark:bg-zinc-800 border border-[var(--border-subtle)] flex items-center justify-center shrink-0 text-zinc-600 dark:text-zinc-300">
                    <Key className="w-4 h-4" />
                  </div>
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-[#111114] dark:text-[#F5F5F7]">
                        Email &amp; Password
                      </span>
                      {providerStatus.hasPassword ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
                          <Check className="w-3 h-3" />
                          <span>Connected</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-zinc-500/10 text-zinc-600 dark:text-zinc-400">
                          Not Connected
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-zinc-500">
                      {providerStatus.hasPassword
                        ? `Active for direct sign-in with ${user?.email || 'your primary email'} and password.`
                        : 'No password set. Set a password to sign in directly with your email address.'}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {providerStatus.hasPassword ? (
                    <>
                      <button
                        type="button"
                        data-testid="toggle-verify-password-btn"
                        onClick={() => {
                          setShowVerifyPasswordForm((v) => !v);
                          setShowChangePasswordForm(false);
                          setVerifyPasswordInput('');
                          setAccountFeedback(null);
                        }}
                        className="px-3 py-1.5 text-xs font-medium rounded-lg yille-btn-secondary cursor-pointer"
                      >
                        {showVerifyPasswordForm ? 'Close Check' : 'Verify Password'}
                      </button>
                      <button
                        type="button"
                        data-testid="toggle-change-password-btn"
                        onClick={() => {
                          setShowChangePasswordForm((v) => !v);
                          setShowVerifyPasswordForm(false);
                          setCurrentPasswordInput('');
                          setUpdatedPasswordInput('');
                          setConfirmUpdatedPasswordInput('');
                          setAccountFeedback(null);
                        }}
                        className="px-3 py-1.5 text-xs font-medium rounded-lg yille-btn-secondary cursor-pointer"
                      >
                        {showChangePasswordForm ? 'Cancel' : 'Change Password'}
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      data-testid="toggle-set-password-btn"
                      onClick={() => {
                        setShowPasswordForm((v) => !v);
                        setAccountFeedback(null);
                      }}
                      className="px-3 py-1.5 text-xs font-semibold rounded-lg yille-btn-primary cursor-pointer shadow-xs"
                    >
                      {showPasswordForm ? 'Cancel' : 'Set Password'}
                    </button>
                  )}
                </div>
              </div>

              {/* Verify Email & Password Sign-In Form */}
              {showVerifyPasswordForm && providerStatus.hasPassword && (
                <form
                  data-testid="verify-password-form"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setAccountFeedback(null);
                    setVerifyingPassword(true);
                    try {
                      await verifyPasswordSignInMethod(verifyPasswordInput);
                      setShowVerifyPasswordForm(false);
                      setVerifyPasswordInput('');
                      setAccountFeedback({
                        type: 'success',
                        text: `Confirmed! Your Email & Password credentials (${user?.email}) are verified and ready for sign-in.`,
                      });
                    } catch (err) {
                      setAccountFeedback({
                        type: 'error',
                        text:
                          err instanceof Error
                            ? err.message
                            : 'Password verification failed. Please check your password.',
                      });
                    } finally {
                      setVerifyingPassword(false);
                    }
                  }}
                  className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-solid)] space-y-3 text-xs"
                >
                  <div className="space-y-1">
                    <div className="font-semibold text-[#111114] dark:text-[#F5F5F7]">
                      Verify Email &amp; Password Sign-In
                    </div>
                    <p className="text-[11px] text-zinc-500">
                      Test your password for <span className="font-medium">{user?.email}</span>{' '}
                      without signing out of your current session.
                    </p>
                  </div>
                  <div className="max-w-md">
                    <input
                      type="password"
                      required
                      placeholder="Enter your account password"
                      value={verifyPasswordInput}
                      onChange={(e) => setVerifyPasswordInput(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="submit"
                      disabled={verifyingPassword}
                      className="px-3.5 py-1.5 text-xs font-semibold rounded-lg yille-btn-primary cursor-pointer"
                    >
                      {verifyingPassword ? 'Verifying...' : 'Confirm Password Works'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowVerifyPasswordForm(false);
                        setVerifyPasswordInput('');
                      }}
                      className="px-3 py-1.5 text-xs font-medium rounded-lg yille-btn-secondary cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              {/* Change Password Form (Inline when Email & Password is already linked) */}
              {showChangePasswordForm && providerStatus.hasPassword && (
                <form
                  data-testid="change-password-form"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setAccountFeedback(null);
                    const validation = validatePasswordChangeInput({
                      currentPassword: currentPasswordInput,
                      newPassword: updatedPasswordInput,
                      confirmNewPassword: confirmUpdatedPasswordInput,
                    });
                    if (!validation.valid) {
                      setAccountFeedback({
                        type: 'error',
                        text: validation.error || 'Please check your password inputs.',
                      });
                      return;
                    }
                    setUpdatingPassword(true);
                    try {
                      await changePassword({
                        currentPassword: currentPasswordInput,
                        newPassword: updatedPasswordInput,
                        confirmNewPassword: confirmUpdatedPasswordInput,
                      });
                      setShowChangePasswordForm(false);
                      setCurrentPasswordInput('');
                      setUpdatedPasswordInput('');
                      setConfirmUpdatedPasswordInput('');
                      setAccountFeedback({
                        type: 'success',
                        text: 'Your account password has been updated.',
                      });
                    } catch (err) {
                      setAccountFeedback({
                        type: 'error',
                        text:
                          err instanceof Error ? err.message : 'Failed to update password.',
                      });
                    } finally {
                      setUpdatingPassword(false);
                    }
                  }}
                  className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-solid)] space-y-3 text-xs"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-[#111114] dark:text-[#F5F5F7]">
                        Change Account Password
                      </div>
                      <p className="text-[11px] text-zinc-500">
                        Enter your current password and choose a new password of at least{' '}
                        {MIN_PASSWORD_LENGTH} characters.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={sendingReset}
                      onClick={async () => {
                        if (!user?.email) return;
                        setSendingReset(true);
                        setAccountFeedback(null);
                        try {
                          await sendPasswordReset(user.email);
                          setAccountFeedback({
                            type: 'success',
                            text: `Password reset email sent to ${user.email}.`,
                          });
                        } catch (err) {
                          setAccountFeedback({
                            type: 'error',
                            text:
                              err instanceof Error
                                ? err.message
                                : 'Failed to send password reset email.',
                          });
                        } finally {
                          setSendingReset(false);
                        }
                      }}
                      className="text-[11px] font-medium text-[var(--accent-primary)] hover:underline self-start sm:self-center cursor-pointer"
                    >
                      {sendingReset ? 'Sending reset link...' : 'Forgot current password? Send reset email'}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="relative">
                      <input
                        type={showCurrentPasswordInput ? 'text' : 'password'}
                        placeholder="Current password"
                        required
                        value={currentPasswordInput}
                        onChange={(e) => setCurrentPasswordInput(e.target.value)}
                        className="w-full px-3 py-2 pr-9 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowCurrentPasswordInput((v) => !v)}
                        className="absolute inset-y-0 right-0 pr-2.5 flex items-center text-zinc-400 hover:text-zinc-600"
                      >
                        {showCurrentPasswordInput ? (
                          <EyeOff className="w-3.5 h-3.5" />
                        ) : (
                          <Eye className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                    <div className="relative">
                      <input
                        type={showUpdatedPasswordInput ? 'text' : 'password'}
                        placeholder={`New password (min ${MIN_PASSWORD_LENGTH} chars)`}
                        required
                        value={updatedPasswordInput}
                        onChange={(e) => setUpdatedPasswordInput(e.target.value)}
                        className="w-full px-3 py-2 pr-9 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowUpdatedPasswordInput((v) => !v)}
                        className="absolute inset-y-0 right-0 pr-2.5 flex items-center text-zinc-400 hover:text-zinc-600"
                      >
                        {showUpdatedPasswordInput ? (
                          <EyeOff className="w-3.5 h-3.5" />
                        ) : (
                          <Eye className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                    <div>
                      <input
                        type={showUpdatedPasswordInput ? 'text' : 'password'}
                        placeholder="Confirm new password"
                        required
                        value={confirmUpdatedPasswordInput}
                        onChange={(e) => setConfirmUpdatedPasswordInput(e.target.value)}
                        className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="submit"
                      disabled={updatingPassword}
                      className="px-3.5 py-1.5 text-xs font-semibold rounded-lg yille-btn-primary cursor-pointer shadow-xs"
                    >
                      {updatingPassword ? 'Updating Password...' : 'Update Password'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowChangePasswordForm(false);
                        setCurrentPasswordInput('');
                        setUpdatedPasswordInput('');
                        setConfirmUpdatedPasswordInput('');
                      }}
                      className="px-3 py-1.5 text-xs font-medium rounded-lg yille-btn-secondary cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              {/* Set Password Form (Google-Only to Email/Password Conversion) */}
              {showPasswordForm && !providerStatus.hasPassword && (
                <form
                  data-testid="set-password-form"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setAccountFeedback(null);
                    const check = validatePasswordStrength(newPassword);
                    if (!check.isValid) {
                      setAccountFeedback({
                        type: 'error',
                        text: check.error || 'Password invalid.',
                      });
                      return;
                    }
                    if (newPassword !== confirmNewPassword) {
                      setAccountFeedback({ type: 'error', text: 'Passwords do not match.' });
                      return;
                    }
                    setSettingPassword(true);
                    try {
                      await linkPasswordAccount(newPassword);
                      setShowPasswordForm(false);
                      setNewPassword('');
                      setConfirmNewPassword('');
                      setAccountFeedback({
                        type: 'success',
                        text: `Email & Password sign-in is now linked to ${user?.email}! Your Google account remains connected until you explicitly choose to disconnect it.`,
                      });
                    } catch (err) {
                      setAccountFeedback({
                        type: 'error',
                        text: err instanceof Error ? err.message : 'Failed to set password.',
                      });
                    } finally {
                      setSettingPassword(false);
                    }
                  }}
                  className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-solid)] space-y-3 text-xs"
                >
                  <div className="font-semibold text-[#111114] dark:text-[#F5F5F7]">
                    Set an Account Password for {user?.email}
                  </div>
                  <p className="text-[11px] text-zinc-500 leading-relaxed">
                    Use at least {MIN_PASSWORD_LENGTH} characters. This links Email &amp; Password
                    credentials directly to your existing Yillee account without changing your UID
                    or disconnecting Google automatically.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="relative">
                      <input
                        type={showNewPassword ? 'text' : 'password'}
                        placeholder={`New password (min ${MIN_PASSWORD_LENGTH} chars)`}
                        required
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        className="w-full px-3 py-2 pr-9 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword(!showNewPassword)}
                        className="absolute inset-y-0 right-0 pr-2.5 flex items-center text-zinc-400 hover:text-zinc-600"
                      >
                        {showNewPassword ? (
                          <EyeOff className="w-3.5 h-3.5" />
                        ) : (
                          <Eye className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                    <div className="relative">
                      <input
                        type={showConfirmNewPassword ? 'text' : 'password'}
                        placeholder="Confirm password"
                        required
                        value={confirmNewPassword}
                        onChange={(e) => setConfirmNewPassword(e.target.value)}
                        className="w-full px-3 py-2 pr-9 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmNewPassword(!showConfirmNewPassword)}
                        className="absolute inset-y-0 right-0 pr-2.5 flex items-center text-zinc-400 hover:text-zinc-600"
                      >
                        {showConfirmNewPassword ? (
                          <EyeOff className="w-3.5 h-3.5" />
                        ) : (
                          <Eye className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="submit"
                      disabled={settingPassword}
                      className="px-3.5 py-1.5 text-xs font-semibold rounded-lg yille-btn-primary cursor-pointer shadow-xs"
                    >
                      {settingPassword ? 'Saving Password...' : 'Save Password'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowPasswordForm(false)}
                      className="px-3 py-1.5 text-xs font-medium rounded-lg yille-btn-secondary cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}
            </div>
          </section>

          {/* Disconnect Google Account Confirmation Modal (Section 7) */}
          {showDisconnectGoogleModal && (
            <div
              className="fixed inset-0 overflow-y-auto overscroll-contain z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
              role="dialog"
              aria-modal="true"
              aria-labelledby="disconnect-google-modal-title"
              data-testid="disconnect-google-modal"
            >
              <div className="w-full my-auto max-w-md rounded-xl yille-solid-card p-6 space-y-4 border border-[var(--border-subtle)] shadow-xl">
                <div className="space-y-1.5">
                  <h4
                    id="disconnect-google-modal-title"
                    className="text-base font-semibold text-[#111114] dark:text-[#F5F5F7] font-display"
                  >
                    {DISCONNECT_GOOGLE_MODAL_COPY.title}
                  </h4>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                    {DISCONNECT_GOOGLE_MODAL_COPY.message}
                  </p>
                </div>

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setDisconnectGoogleError(null);
                    setAccountFeedback(null);
                    if (!disconnectGooglePassword) {
                      setDisconnectGoogleError(
                        'Please enter your password to confirm you can sign in with Email & Password.'
                      );
                      return;
                    }
                    setDisconnectingGoogle(true);
                    try {
                      await unlinkGoogleAccount(disconnectGooglePassword);
                      setShowDisconnectGoogleModal(false);
                      setDisconnectGooglePassword('');
                      setAccountFeedback({
                        type: 'success',
                        text: 'Google account disconnected. Your Yillee account now signs in exclusively with Email & Password.',
                      });
                    } catch (err) {
                      setDisconnectGoogleError(
                        err instanceof Error
                          ? err.message
                          : 'Failed to verify password or disconnect Google.'
                      );
                    } finally {
                      setDisconnectingGoogle(false);
                    }
                  }}
                  className="space-y-4 text-xs"
                >
                  <div className="p-3 rounded-lg bg-[var(--surface-elevated)] border border-[var(--border-subtle)] space-y-1">
                    <div className="text-[11px] text-zinc-500">Email &amp; Password Sign-In</div>
                    <div className="font-semibold text-[#111114] dark:text-[#F5F5F7] break-all">
                      {user?.email}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                        Confirm Your Password to Continue
                      </label>
                      <button
                        type="button"
                        disabled={sendingReset}
                        onClick={async () => {
                          if (!user?.email) return;
                          setSendingReset(true);
                          setDisconnectGoogleError(null);
                          try {
                            await sendPasswordReset(user.email);
                            setAccountFeedback({
                              type: 'success',
                              text: `Password reset instructions sent to ${user.email}.`,
                            });
                            setShowDisconnectGoogleModal(false);
                          } catch (err) {
                            setDisconnectGoogleError(
                              err instanceof Error
                                ? err.message
                                : 'Failed to send password reset email.'
                            );
                          } finally {
                            setSendingReset(false);
                          }
                        }}
                        className="text-[11px] text-[var(--accent-primary)] hover:underline cursor-pointer"
                      >
                        {sendingReset ? 'Sending...' : 'Forgot password?'}
                      </button>
                    </div>
                    <div className="relative">
                      <input
                        type={showDisconnectGooglePassword ? 'text' : 'password'}
                        required
                        placeholder="Enter your Yillee password"
                        value={disconnectGooglePassword}
                        onChange={(e) => setDisconnectGooglePassword(e.target.value)}
                        className="w-full px-3 py-2 pr-9 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowDisconnectGooglePassword((v) => !v)}
                        className="absolute inset-y-0 right-0 pr-2.5 flex items-center text-zinc-400 hover:text-zinc-600"
                      >
                        {showDisconnectGooglePassword ? (
                          <EyeOff className="w-3.5 h-3.5" />
                        ) : (
                          <Eye className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  {disconnectGoogleError && (
                    <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-300 text-[11px] flex items-start gap-2">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>{disconnectGoogleError}</span>
                    </div>
                  )}

                  <div className="flex items-center justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setShowDisconnectGoogleModal(false);
                        setDisconnectGooglePassword('');
                        setDisconnectGoogleError(null);
                      }}
                      disabled={disconnectingGoogle}
                      className="px-3.5 py-1.5 text-xs font-medium rounded-lg yille-btn-secondary cursor-pointer"
                    >
                      {DISCONNECT_GOOGLE_MODAL_COPY.cancelLabel}
                    </button>
                    <button
                      type="submit"
                      data-testid="confirm-disconnect-google-btn"
                      disabled={disconnectingGoogle}
                      className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-red-600 hover:bg-red-700 text-white transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {disconnectingGoogle
                        ? 'Disconnecting...'
                        : DISCONNECT_GOOGLE_MODAL_COPY.confirmLabel}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* 3. Notification Preferences */}
          <section
            id="notification-preferences-section"
            className="rounded-xl yille-solid-card p-6 sm:p-8 space-y-5"
          >
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Bell className="w-4 h-4 text-[var(--accent-primary)]" />
                  <h3 className="text-base font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
                    Notification Preferences
                  </h3>
                </div>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 max-w-2xl leading-relaxed">
                  Configure which optional in-app notification categories you receive. Essential
                  security, workspace membership, and role change alerts are always delivered.
                </p>
              </div>

              <div
                className="inline-flex items-center gap-1 p-1 rounded-lg bg-[var(--surface-elevated)] border border-[var(--border-subtle)] self-start shrink-0"
                role="group"
                aria-label="Notification preference scope"
              >
                <button
                  type="button"
                  aria-pressed={notifPrefScope === 'global'}
                  data-testid="notif-scope-global"
                  onClick={() => setNotifPrefScope('global')}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    notifPrefScope === 'global'
                      ? 'bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] font-semibold shadow-2xs'
                      : 'text-zinc-500 dark:text-zinc-400 hover:text-[#111114] dark:hover:text-[#F5F5F7]'
                  }`}
                >
                  All Workspaces
                </button>
                <button
                  type="button"
                  aria-pressed={notifPrefScope === 'workspace'}
                  data-testid="notif-scope-workspace"
                  onClick={() => setNotifPrefScope('workspace')}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5 ${
                    notifPrefScope === 'workspace'
                      ? 'bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] font-semibold shadow-2xs'
                      : 'text-zinc-500 dark:text-zinc-400 hover:text-[#111114] dark:hover:text-[#F5F5F7]'
                  }`}
                >
                  <span>{workspace.name} Only</span>
                  {workspaceOverrideCount > 0 && (
                    <span className="px-1.5 py-0.2 text-[10px] font-mono rounded bg-[#0066DD]/12 text-[#0066DD] dark:bg-[#0A84FF]/20 dark:text-[#64AAFF]">
                      {workspaceOverrideCount}
                    </span>
                  )}
                </button>
              </div>
            </div>

            {/* Contextual Scope Explanation & Single-Workspace Guidance */}
            <div
              data-testid="notif-scope-explanation"
              className="p-3.5 rounded-lg bg-[var(--surface-elevated)] border border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
            >
              <div className="space-y-1 min-w-0">
                <p className="font-medium text-[#111114] dark:text-[#F5F5F7]">
                  {notifPrefScope === 'global'
                    ? 'Default notification settings for all your workspaces. Individual workspace settings can override these defaults.'
                    : `Customize notifications for ${workspace.name} without affecting your other workspaces.`}
                </p>
                {memberships.length <= 1 ? (
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    {notifPrefScope === 'global'
                      ? `You currently have one workspace (${workspace.name}). Global defaults apply now and to any additional workspaces you create or join later.`
                      : `Overrides saved here apply specifically to ${workspace.name}. Categories without a custom override inherit your All Workspaces defaults.`}
                  </p>
                ) : (
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    {notifPrefScope === 'global'
                      ? `Applies across your ${memberships.length} workspaces unless a workspace has a custom override.`
                      : `Categories without a custom override inherit your All Workspaces defaults.`}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                {notifPrefScope === 'workspace' ? (
                  workspaceOverrideCount > 0 ? (
                    <>
                      <span className="text-[11px] font-medium text-[#0066DD] dark:text-[#64AAFF]">
                        {workspaceOverrideCount} custom override{workspaceOverrideCount === 1 ? '' : 's'}
                      </span>
                      <button
                        type="button"
                        data-testid="reset-workspace-notif-prefs"
                        disabled={resettingWorkspacePrefs || savingNotifCategory !== null}
                        onClick={() => void handleResetWorkspaceNotificationPreferences()}
                        className="px-2.5 py-1 text-[11px] font-medium rounded-md yille-btn-secondary cursor-pointer whitespace-nowrap"
                      >
                        {resettingWorkspacePrefs ? 'Resetting...' : 'Reset to Global Defaults'}
                      </button>
                    </>
                  ) : (
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Inheriting all global defaults
                    </span>
                  )
                ) : (
                  workspaceOverrideCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setNotifPrefScope('workspace')}
                      className="text-[11px] font-medium text-[var(--yille-link)] hover:underline cursor-pointer whitespace-nowrap"
                    >
                      {workspace.name} has {workspaceOverrideCount} custom override
                      {workspaceOverrideCount === 1 ? '' : 's'}
                    </button>
                  )
                )}
              </div>
            </div>

            {notifPrefError && (
              <div
                role="alert"
                className="p-3 rounded-lg border text-xs flex items-center justify-between gap-3 bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-300"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{notifPrefError.message}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={savingNotifCategory !== null}
                    onClick={() =>
                      void handleToggleNotificationPreference(
                        notifPrefError.category,
                        notifPrefError.title,
                        notifPrefError.nextVal,
                        notifPrefError.scope
                      )
                    }
                    className="px-2.5 py-1 rounded-md font-semibold bg-red-100 dark:bg-red-900/50 hover:bg-red-200/80 dark:hover:bg-red-900/80 transition-colors cursor-pointer"
                  >
                    Retry
                  </button>
                  <button
                    type="button"
                    onClick={() => setNotifPrefError(null)}
                    className="font-medium underline opacity-80 hover:opacity-100 cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            )}

            <div className="divide-y divide-[var(--border-subtle)] border-t border-b border-[var(--border-subtle)]">
              {(
                [
                  {
                    category: 'requests' as const,
                    title: 'Support Requests',
                    description:
                      'New client tickets, public replies, status updates, and request assignments.',
                  },
                  {
                    category: 'change_requests' as const,
                    title: 'Change Requests',
                    description:
                      'Project scope change submissions, published change proposals, and client decisions.',
                  },
                  {
                    category: 'quotes' as const,
                    title: 'Quotes & Proposals',
                    description:
                      'Quotes awaiting client decision, acceptance or decline updates, and follow-up reminders.',
                  },
                  {
                    category: 'projects' as const,
                    title: 'Projects & Milestones',
                    description:
                      'Project assignments, requested client actions, milestone updates, and target date changes.',
                  },
                  {
                    category: 'tasks' as const,
                    title: 'Tasks',
                    description:
                      'Task assignments and operational status updates for your studio queue.',
                  },
                  {
                    category: 'billing' as const,
                    title: 'Billing & Payments',
                    description:
                      'Issued charges, recorded payments, and invoice status changes.',
                  },
                  {
                    category: 'services' as const,
                    title: 'Services & Renewals',
                    description:
                      'Upcoming recurring service renewals and subscription coverage updates.',
                  },
                  {
                    category: 'workspace' as const,
                    title: 'Workspace & Access',
                    description:
                      'Team directory updates. Essential security, role, and access changes are always delivered.',
                  },
                ] as const
              ).map(({ category, title, description }) => {
                const scopedPrefs =
                  notifPrefScope === 'global'
                    ? resolveEffectiveNotificationPreferences({ profile })
                    : resolveEffectiveNotificationPreferences({
                        profile,
                        workspaceId: workspace.id,
                      });
                const isEnabled = scopedPrefs[category] !== false;
                const isSavingThis = savingNotifCategory === category;
                const hasWsOverride = hasWorkspaceNotificationOverride(
                  profile?.notificationPreferences,
                  workspace.id,
                  category
                );
                const wsOverrideValue = workspaceOverridesMap[category];
                const labelId = `notif-pref-label-${category}`;
                const descId = `notif-pref-desc-${category}`;
                const switchId = `notif-pref-switch-${category}`;
                return (
                  <div
                    key={category}
                    className="py-3.5 flex items-center justify-between gap-4 text-xs"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <label
                        id={labelId}
                        htmlFor={switchId}
                        className="font-semibold text-[#111114] dark:text-[#F5F5F7] flex flex-wrap items-center gap-2 cursor-pointer"
                      >
                        <span>{title}</span>
                        {notifPrefScope === 'workspace' ? (
                          hasWsOverride ? (
                            <span
                              data-testid={`notif-pref-badge-${category}`}
                              className="px-1.5 py-0.5 text-[10px] font-medium rounded bg-[#0066DD]/10 text-[#0066DD] dark:bg-[#0A84FF]/15 dark:text-[#64AAFF]"
                            >
                              Custom override
                            </span>
                          ) : (
                            <span
                              data-testid={`notif-pref-badge-${category}`}
                              className="px-1.5 py-0.5 text-[10px] font-medium rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400"
                            >
                              Inherited
                            </span>
                          )
                        ) : (
                          hasWsOverride && (
                            <span
                              data-testid={`notif-pref-badge-${category}`}
                              className="px-1.5 py-0.5 text-[10px] font-medium rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300"
                            >
                              Overridden in {workspace.name} ({wsOverrideValue ? 'On' : 'Muted'})
                            </span>
                          )
                        )}
                        {isSavingThis && (
                          <span className="text-[11px] font-normal text-zinc-400">Saving...</span>
                        )}
                      </label>
                      <p
                        id={descId}
                        className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed"
                      >
                        {description}
                      </p>
                    </div>

                    <Switch
                      id={switchId}
                      aria-label={`Toggle ${title} notifications`}
                      aria-describedby={descId}
                      checked={isEnabled}
                      disabled={isSavingThis || resettingWorkspacePrefs}
                      loading={isSavingThis}
                      data-testid={`notif-pref-switch-${category}`}
                      onCheckedChange={(nextVal) =>
                        handleToggleNotificationPreference(category, title, nextVal, notifPrefScope)
                      }
                    />
                  </div>
                );
              })}
            </div>

            <NotificationPreferenceToast
              message={notifPrefToast}
              onDismiss={dismissNotifPrefToast}
            />
          </section>

          {/* 4. Multi-Workspace & Role Security Callout */}
          <section className="rounded-xl yille-solid-card p-6 border border-[var(--border-subtle)] space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
              <ShieldCheck className="w-4 h-4 text-[#0066DD]" />
              <span>Multi-Workspace Access &amp; Authorization Security</span>
            </div>
            <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
              Authentication methods verify your personal identity. Workspace memberships, studio
              roles (Owner, Member), and Client Portal permissions remain strictly governed by
              trusted workspace invitation and membership records. Connecting or disconnecting
              sign-in providers does not affect your workspace permissions or client associations.
            </p>
          </section>
        </div>
      ) : (
        /* WORKSPACE & ACCESS VIEW */
        <div className="space-y-8">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Column 1-2: Workspace Branding & Configuration */}
            <div className="lg:col-span-2 rounded-xl yille-solid-card p-6">
              <div className="flex items-center justify-between mb-5">
                <div>
                  <h3 className="text-base font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
                    Workspace Branding &amp; Regional Defaults
                  </h3>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400">
                    Workspace branding is independent of Yillee product branding.
                  </p>
                </div>
                {!isOwner && (
                  <span className="inline-flex items-center gap-1 text-xs text-amber-700 dark:text-amber-400">
                    <Lock className="w-3.5 h-3.5" />
                    <span>Owner role required to edit</span>
                  </span>
                )}
              </div>

              <div className="flex items-center gap-4 mb-5">
                <WorkspaceAvatar
                  logoImage={workspace.logoImage}
                  logoText={logoText || workspace.logoText}
                  name={workspace.name}
                  className="w-16 h-16 rounded-2xl text-lg"
                />
                <div className="min-w-0 space-y-1.5">
                  <div className="text-xs font-medium text-zinc-700 dark:text-zinc-300">Workspace avatar</div>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    PNG, JPEG or WebP. Cropped to a square. Without an image, the monogram is shown.
                  </p>
                  {isOwner && onUpdateWorkspaceLogo && (
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        ref={avatarInputRef}
                        type="file"
                        accept={WORKSPACE_AVATAR_ACCEPT}
                        className="hidden"
                        onChange={handleAvatarFile}
                        aria-label="Upload workspace avatar"
                      />
                      <button
                        type="button"
                        disabled={savingAvatar}
                        onClick={() => avatarInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg yille-btn-secondary whitespace-nowrap"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>
                          {savingAvatar ? 'Saving…' : workspace.logoImage ? 'Change image' : 'Upload image'}
                        </span>
                      </button>
                      {workspace.logoImage && (
                        <button
                          type="button"
                          disabled={savingAvatar}
                          onClick={handleRemoveAvatar}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg yille-btn-secondary whitespace-nowrap"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remove</span>
                        </button>
                      )}
                    </div>
                  )}
                  {avatarError && (
                    <p role="alert" className="text-[11px] text-[var(--semantic-danger-text)]">
                      {avatarError}
                    </p>
                  )}
                </div>
              </div>

              <form onSubmit={handleSaveSettings} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                  <div className="sm:col-span-2">
                    <label className={labelClass}>Business / Studio Name</label>
                    <input
                      type="text"
                      disabled={!isOwner}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Workspace Slug</label>
                    <input
                      type="text"
                      disabled={!isOwner}
                      value={slug}
                      onChange={(e) => setSlug(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Logo Monogram</label>
                    <input
                      type="text"
                      maxLength={4}
                      disabled={!isOwner}
                      value={logoText}
                      onChange={(e) => setLogoText(e.target.value.toUpperCase())}
                      className={inputClass}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className={labelClass}>Default Currency</label>
                    <select
                      disabled={!isOwner}
                      value={defaultCurrency}
                      onChange={(e) => setDefaultCurrency(e.target.value as CurrencyCode)}
                      className={inputClass}
                    >
                      <option value="EUR">EUR (€)</option>
                      <option value="USD">USD ($)</option>
                      <option value="GBP">GBP (£)</option>
                    </select>
                  </div>
                  <div>
                    <label className={labelClass}>Timezone</label>
                    <input
                      type="text"
                      disabled={!isOwner}
                      value={timezone}
                      onChange={(e) => setTimezone(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Date Format</label>
                    <select
                      disabled={!isOwner}
                      value={dateFormat}
                      onChange={(e) => setDateFormat(e.target.value as DateFormatPreference)}
                      className={inputClass}
                    >
                      <option value="DD/MM/YYYY">DD/MM/YYYY</option>
                      <option value="YYYY-MM-DD">YYYY-MM-DD</option>
                      <option value="MM/DD/YYYY">MM/DD/YYYY</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className={labelClass}>Contact Email</label>
                    <input
                      type="email"
                      disabled={!isOwner}
                      value={contactEmail}
                      onChange={(e) => setContactEmail(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Contact Phone</label>
                    <input
                      type="text"
                      disabled={!isOwner}
                      value={contactPhone}
                      onChange={(e) => setContactPhone(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className={labelClass}>Tax Identification / VAT (ΑΦΜ)</label>
                    <input
                      type="text"
                      disabled={!isOwner}
                      value={taxId}
                      onChange={(e) => setTaxId(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Billing Address</label>
                    <input
                      type="text"
                      disabled={!isOwner}
                      value={billingAddress}
                      onChange={(e) => setBillingAddress(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                </div>

                {isOwner && (
                  <div className="flex items-center justify-between pt-4 border-t border-[var(--border-subtle)]">
                    <div className="text-xs text-emerald-700 dark:text-emerald-400">
                      {settingsSavedMsg && (
                        <span className="inline-flex items-center gap-1">
                          <Check className="w-3.5 h-3.5" />
                          <span>Workspace settings saved to Firestore.</span>
                        </span>
                      )}
                    </div>
                    <button
                      type="submit"
                      disabled={savingSettings}
                      className="px-4 py-2 text-xs font-medium rounded-lg yille-btn-primary disabled:opacity-50"
                    >
                      {savingSettings ? 'Saving...' : 'Save Workspace Settings'}
                    </button>
                  </div>
                )}
              </form>
            </div>

            {/* Column 3: Personal Theme, Accessibility & Yillee Plan */}
            <div className="space-y-6">
              {/* Theme & Liquid Glass Accessibility */}
              <div className="rounded-xl yille-solid-card p-6 space-y-4">
                <div>
                  <h3 className="text-base font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
                    Interface &amp; Liquid Glass
                  </h3>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400">
                    Saved per-user across sessions.
                  </p>
                </div>

                <div>
                  <span className={labelClass}>Theme Mode</span>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: 'light', label: 'Light', icon: Sun },
                      { id: 'dark', label: 'Dark', icon: Moon },
                      { id: 'system', label: 'System', icon: Monitor },
                    ].map(({ id, label, icon: Icon }) => (
                      <button
                        key={id}
                        type="button"
                        aria-pressed={themePreference === id}
                        onClick={() => onSetThemePreference(id as ThemePreference)}
                        className={`flex items-center justify-center gap-1.5 py-2 px-3 text-xs rounded-lg border transition-colors ${
                          themePreference === id
                            ? 'border-[var(--yille-indicator)] bg-[var(--surface-elevated)] font-semibold text-[#111114] dark:text-[#F5F5F7]'
                            : 'border-zinc-200 dark:border-zinc-800 font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pt-2 border-t border-[var(--border-subtle)]">
                  <label className="flex items-start gap-2.5 cursor-pointer text-xs">
                    <input
                      type="checkbox"
                      checked={reducedTransparency}
                      onChange={(e) => onSetReducedTransparency(e.target.checked)}
                      className="mt-0.5 rounded border-zinc-300 accent-[#0066DD] dark:accent-[#0A84FF]"
                    />
                    <div>
                      <span className="font-medium text-[#111114] dark:text-[#F5F5F7] block">
                        Opaque Surface Fallback (Reduce Transparency)
                      </span>
                      <span className="text-zinc-600 dark:text-zinc-400">
                        Replaces translucent Liquid Glass chrome with solid high-contrast surfaces.
                      </span>
                    </div>
                  </label>
                </div>
              </div>

              {/* Isolated Yillee Plan Entitlements (Separate from Client Billing) */}
              <div className="rounded-xl yille-solid-card p-6 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
                    Yillee Plan
                  </h3>
                  <span className="text-xs font-mono text-zinc-500 dark:text-zinc-400">
                    {entitlement?.planCode || 'founding_studio'}
                  </span>
                </div>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  Workspace subscription entitlement for Yillee — kept strictly separate from the
                  client billing and recurring services managed by {workspace.name}.
                </p>
                <div className="grid grid-cols-2 gap-3 pt-2 text-xs tabular-nums">
                  <div className="p-2.5 rounded-lg bg-[var(--surface-elevated)] border border-[var(--border-subtle)]">
                    <span className="text-zinc-500 dark:text-zinc-400 block">Team Seats</span>
                    <span className="font-semibold text-[#111114] dark:text-[#F5F5F7]">
                      {workspaceMembers.length} / {entitlement?.seatLimit ?? 10}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[var(--surface-elevated)] border border-[var(--border-subtle)]">
                    <span className="text-zinc-500 dark:text-zinc-400 block">Client Records</span>
                    <span className="font-semibold text-[#111114] dark:text-[#F5F5F7]">
                      {clients.length} / {entitlement?.clientLimit ?? 500}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Member Access Management & Multi-Workspace Isolation */}
          <div className="rounded-xl yille-solid-card p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
                  Workspace Members &amp; Role Access Control
                </h3>
                <p className="text-xs text-zinc-600 dark:text-zinc-400">
                  Owners have full workspace management. Members have operational access without
                  ownership, membership, or workspace settings controls.
                </p>
              </div>
              {operatorStatus?.authorized ? (
                <button
                  type="button"
                  onClick={onOpenCreateWorkspace}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg yille-btn-secondary whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Issue Early-Access Studio Invitation</span>
                </button>
              ) : (
                <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-[11px] font-medium bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-zinc-500 dark:text-zinc-400">
                  Studio provisioning: Early-access operator only
                </span>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                    <th className="py-2.5 px-3">Member</th>
                    <th className="py-2.5 px-3">Email</th>
                    <th className="py-2.5 px-3">User UID</th>
                    <th className="py-2.5 px-3">Role</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {workspaceMembers.map((m) => (
                    <tr key={m.userId}>
                      <td className="py-3 px-3 font-medium text-[#111114] dark:text-[#F5F5F7]">
                        {m.displayName}
                        {m.userId === currentUserId && (
                          <span className="ml-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                            (You)
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-zinc-600 dark:text-zinc-300">{m.email}</td>
                      <td className="py-3 px-3 font-mono text-[11px] text-zinc-500">{m.userId}</td>
                      <td className="py-3 px-3">
                        {isOwner && m.userId !== currentUserId ? (
                          <select
                            aria-label={`Role for ${m.displayName}`}
                            value={m.role}
                            onChange={(e) =>
                              onUpdateMemberRole(m, e.target.value as WorkspaceRole)
                            }
                            className="px-2.5 py-1 text-xs rounded border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
                          >
                            <option value="member">Member</option>
                            <option value="owner">Owner</option>
                          </select>
                        ) : (
                          <span className="inline-flex items-center gap-1 capitalize font-medium text-zinc-800 dark:text-zinc-200">
                            <Shield className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
                            <span>{m.role}</span>
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right">
                        {isOwner && m.userId !== currentUserId && (
                          <button
                            type="button"
                            onClick={() => onRemoveMember(m)}
                            className="text-red-600 hover:underline text-xs"
                          >
                            Remove
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {isOwner && (
              <div className="pt-5 border-t border-[var(--border-subtle)] space-y-5">
                <form onSubmit={handleCreateMemberInvitationSubmit} className="space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 flex items-center gap-1.5">
                      <UserPlus className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
                      <span>Invite Team Member by Email</span>
                    </div>
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Generating a link does not send an automatic email — copy and share the single-use link directly.
                    </span>
                  </div>

                  {memberInviteError && (
                    <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-xs text-red-600 dark:text-red-400 flex items-center gap-2">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>{memberInviteError}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                    <div className="sm:col-span-4">
                      <label className="sr-only">Full Name (Optional)</label>
                      <input
                        type="text"
                        value={inviteMemberName}
                        onChange={(e) => setInviteMemberName(e.target.value)}
                        placeholder="Full Name (Optional)"
                        className={inputClass}
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <label className="sr-only">Colleague Email Address</label>
                      <input
                        type="email"
                        required
                        value={inviteMemberEmail}
                        onChange={(e) => setInviteMemberEmail(e.target.value)}
                        placeholder="Colleague Email Address *"
                        className={inputClass}
                      />
                    </div>
                    <div className="sm:col-span-4 flex items-center gap-2">
                      <select
                        aria-label="Invited Member Role"
                        value={inviteMemberRole}
                        onChange={(e) => setInviteMemberRole(e.target.value as WorkspaceRole)}
                        className={inputClass}
                      >
                        <option value="member">Role: Member</option>
                        <option value="owner">Role: Owner</option>
                      </select>
                      <button
                        type="submit"
                        disabled={creatingMemberInvite}
                        className="px-4 py-2 text-xs font-medium rounded-lg yille-btn-primary whitespace-nowrap shrink-0 disabled:opacity-50"
                      >
                        {creatingMemberInvite ? 'Generating...' : 'Generate Invitation Link'}
                      </button>
                    </div>
                  </div>
                </form>

                {generatedMemberInvite && (
                  <div className="p-4 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs font-semibold text-[#111114] dark:text-[#F5F5F7] flex items-center gap-2">
                        <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        <span>
                          Single-Use Invitation Link Ready for {generatedMemberInvite.email} (
                          {generatedMemberInvite.role === 'owner' ? 'Owner' : 'Member'})
                        </span>
                      </div>
                      <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 tabular-nums">
                        Expires {generatedMemberInvite.expiresAt.slice(0, 10)}
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-600 dark:text-zinc-400">
                      Share this link manually with{' '}
                      <strong className="font-medium text-[#111114] dark:text-[#F5F5F7]">
                        {generatedMemberInvite.email}
                      </strong>
                      . They can accept it after signing in or registering with Google or Email &amp;
                      Password using that exact email address.
                    </p>
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                      <input
                        type="text"
                        readOnly
                        aria-label="Generated Team Member Invitation Link"
                        value={generatedMemberInvite.url}
                        className="flex-1 px-3 py-2 text-xs font-mono rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
                      />
                      <button
                        type="button"
                        onClick={() => handleCopyMemberInviteLink(generatedMemberInvite.url)}
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg yille-btn-secondary whitespace-nowrap shrink-0"
                      >
                        {copiedMemberInviteLink ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                            <span>Copied Link</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copy Invitation Link</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                )}

                {/* Pending & Recent Team Member Invitations */}
                {memberInvitations.length > 0 && (
                  <div className="space-y-2.5">
                    <div className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                      Team Member Invitations ({memberInvitations.length})
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-[var(--border-subtle)] text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                            <th className="py-2 px-3">Invited Colleague</th>
                            <th className="py-2 px-3">Role</th>
                            <th className="py-2 px-3">Status</th>
                            <th className="py-2 px-3">Expires</th>
                            <th className="py-2 px-3 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--border-subtle)]">
                          {memberInvitations.map((inv) => {
                            const isExpiredByClock =
                              inv.status === 'pending' &&
                              Boolean(inv.expiresAt) &&
                              inv.expiresAt <= new Date().toISOString();
                            const effectiveStatus = isExpiredByClock ? 'expired' : inv.status;
                            return (
                              <tr key={inv.id}>
                                <td className="py-2.5 px-3">
                                  <div className="font-medium text-[#111114] dark:text-[#F5F5F7]">
                                    {inv.email}
                                  </div>
                                  {inv.fullName && (
                                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                                      {inv.fullName}
                                    </div>
                                  )}
                                </td>
                                <td className="py-2.5 px-3 capitalize text-zinc-700 dark:text-zinc-300">
                                  {inv.role}
                                </td>
                                <td className="py-2.5 px-3">
                                  <span
                                    className={`font-mono text-[11px] uppercase tracking-wider ${
                                      effectiveStatus === 'accepted'
                                        ? 'text-emerald-600 dark:text-emerald-400'
                                        : effectiveStatus === 'pending'
                                        ? 'text-[#0066DD] dark:text-[#0A84FF]'
                                        : 'text-zinc-500 dark:text-zinc-400'
                                    }`}
                                  >
                                    {effectiveStatus}
                                  </span>
                                </td>
                                <td className="py-2.5 px-3 font-mono text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                                  {inv.expiresAt ? inv.expiresAt.slice(0, 10) : '—'}
                                </td>
                                <td className="py-2.5 px-3 text-right">
                                  {effectiveStatus !== 'accepted' && (
                                    <div className="inline-flex items-center justify-end gap-3">
                                      <button
                                        type="button"
                                        disabled={rotatingInviteId === inv.id}
                                        onClick={() => handleRotateMemberInvitation(inv)}
                                        className="text-[#0066DD] dark:text-[#0A84FF] hover:underline text-xs font-medium disabled:opacity-50"
                                      >
                                        {rotatingInviteId === inv.id
                                          ? 'Reissuing...'
                                          : 'Reissue & Copy Link'}
                                      </button>
                                      {effectiveStatus === 'pending' && (
                                        <button
                                          type="button"
                                          disabled={revokingInviteId === inv.id}
                                          onClick={() => handleRevokeMemberInvitation(inv)}
                                          className="text-red-600 dark:text-red-400 hover:underline text-xs disabled:opacity-50"
                                        >
                                          {revokingInviteId === inv.id ? 'Revoking...' : 'Revoke'}
                                        </button>
                                      )}
                                    </div>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* Secondary Administrative Fallback: Direct UID Grant */}
                <details className="pt-2 border-t border-[var(--border-subtle)] text-xs">
                  <summary className="cursor-pointer text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 font-medium select-none">
                    Advanced: Direct UID Grant (Administrative Fallback)
                  </summary>
                  <form onSubmit={handleAddMemberSubmit} className="mt-3 space-y-3">
                    {memberError && (
                      <div className="text-xs text-red-600 dark:text-red-400">{memberError}</div>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                      <input
                        type="text"
                        required
                        value={newMemberUid}
                        onChange={(e) => setNewMemberUid(e.target.value)}
                        placeholder="Firebase User UID *"
                        className={inputClass}
                      />
                      <input
                        type="text"
                        required
                        value={newMemberName}
                        onChange={(e) => setNewMemberName(e.target.value)}
                        placeholder="Full Name *"
                        className={inputClass}
                      />
                      <input
                        type="email"
                        required
                        value={newMemberEmail}
                        onChange={(e) => setNewMemberEmail(e.target.value)}
                        placeholder="Email *"
                        className={inputClass}
                      />
                      <div className="flex items-center gap-2">
                        <select
                          value={newMemberRole}
                          onChange={(e) => setNewMemberRole(e.target.value as WorkspaceRole)}
                          className={inputClass}
                        >
                          <option value="member">Member</option>
                          <option value="owner">Owner</option>
                        </select>
                        <button
                          type="submit"
                          disabled={addingMember}
                          className="px-4 py-2 text-xs font-medium rounded-lg yille-btn-secondary whitespace-nowrap shrink-0"
                        >
                          Add
                        </button>
                      </div>
                    </div>
                  </form>
                </details>
              </div>
            )}
          </div>

          {/* Owner-Only Internal Labor Cost Rates */}
          <OwnerMemberCostRatesSection />

          {/* Workspace-Scoped CSV Export */}
          <div className="rounded-xl yille-solid-card p-6 space-y-4">
            <div>
              <h3 className="text-base font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
                Workspace-Scoped CSV Data Export
              </h3>
              <p className="text-xs text-zinc-600 dark:text-zinc-400">
                Export {workspace.name} business records in UTF-8 CSV format (compatible with Greek
                and international character sets).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {[
                { label: `Clients (${clients.length})`, action: exportClientsCsv },
                { label: `Projects (${projects.length})`, action: exportProjectsCsv },
                { label: `Assets (${websites.length})`, action: exportAssetsCsv },
                { label: `Services (${services.length})`, action: exportServicesCsv },
                { label: `Charges (${charges.length})`, action: exportChargesCsv },
                { label: `Payments (${payments.length})`, action: exportPaymentsCsv },
                {
                  label: `Time Entries (${timeEntries.length})`,
                  action: exportTimeEntriesWorkspaceCsv,
                },
              ].map((btn) => (
                <button
                  key={btn.label}
                  type="button"
                  onClick={btn.action}
                  className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg yille-btn-secondary whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
                  <span>Download {btn.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Protected System Audit & Activity Trail */}
          <div className="rounded-xl yille-solid-card overflow-hidden">
            <div className="px-6 py-4 border-b border-[var(--border-subtle)]">
              <h3 className="text-base font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
                Workspace Activity &amp; Integrity Log ({activities.length})
              </h3>
              <p className="text-xs text-zinc-600 dark:text-zinc-400">
                Append-only audit trail protected by Firestore security rules against client-side
                editing.
              </p>
            </div>
            <div className="divide-y divide-[var(--border-subtle)] max-h-80 overflow-y-auto text-xs">
              {activities.length === 0 ? (
                <div className="p-6 text-center text-zinc-600 dark:text-zinc-400">
                  No activity recorded yet.
                </div>
              ) : (
                activities.slice(0, 30).map((act) => (
                  <div
                    key={act.id}
                    className="px-6 py-3 flex flex-wrap items-center justify-between gap-4"
                  >
                    <div>
                      <span className="font-medium text-[#111114] dark:text-[#F5F5F7]">
                        {act.summary}
                      </span>
                      <span className="mx-2 text-zinc-400">·</span>
                      <span className="text-zinc-600 dark:text-zinc-400">
                        Actor: {act.actorName}
                      </span>
                    </div>
                    <div className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                      {act.eventType} · {act.createdAt.replace('T', ' ').slice(0, 19)} UTC
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
