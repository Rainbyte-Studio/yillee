/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  Check,
  CheckSquare,
  ChevronDown,
  Copy,
  CreditCard,
  ExternalLink,
  FileText,
  FolderKanban,
  Globe,
  HelpCircle,
  Inbox,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  Monitor,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Shield,
  ShieldCheck,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { YilleWordmark } from './components/YilleWordmark';
import {
  ConfirmProjectCompletionServicesModal,
  ClientModal,
  CreateServiceChargeModal,
  ManualChargeModal,
  ProjectModal,
  RecordPaymentModal,
  RenewServiceModal,
  ServiceCatalogItemModal,
  ServiceModal,
  TaskModal,
  WebsiteModal,
} from './components/EntityModals';
import {
  ClientsView,
  LoadingSkeletonGrid,
  OverviewView,
} from './components/OverviewAndClientsView';
import {
  ActiveWorkspaceTimerBanner,
  TimeEntryModal,
} from './components/TimeTrackingComponents';
import {
  APP_ENVIRONMENT_LABEL,
  APP_VERSION,
  OFFICIAL_MARKETING_URL,
  OFFICIAL_SUPPORT_EMAIL,
  buildCopyAppDetailsText,
  buildEarlyAccessMailtoUrl,
} from './config/appMeta';
import { PublicPageRoute } from './config/legalAndSupportContent';
import { WorkspaceProvider, useWorkspace } from './context/WorkspaceContext';
import { lazyNamed } from './lib/lazyNamed';
import { useDismissOnOutside } from './lib/useDismissOnOutside';
import { WorkspaceAvatar } from './components/WorkspaceAvatar';

// Large, section-specific views load on demand to keep the initial bundle small.
const LeadsView = lazyNamed(() => import('./components/LeadsView'), 'LeadsView');
const SupportRequestsView = lazyNamed(() => import('./components/SupportRequestsView'), 'SupportRequestsView');
const ClientPortalView = lazyNamed(() => import('./components/ClientPortalView'), 'ClientPortalView');
const PublicPagesView = lazyNamed(() => import('./components/PublicPagesView'), 'PublicPagesView');
const SettingsView = lazyNamed(() => import('./components/SettingsView'), 'SettingsView');
const StudioAccessAdminModal = lazyNamed(() => import('./components/StudioAccessAdminModal'), 'StudioAccessAdminModal', {
  fallback: 'none',
});
const loadQuotes = () => import('./components/QuotesAndTemplatesView');
const QuotesAndTemplatesView = lazyNamed(loadQuotes, 'QuotesAndTemplatesView');
const QuoteEditorModal = lazyNamed(loadQuotes, 'QuoteEditorModal', { fallback: 'none' });
const QuotePreviewModal = lazyNamed(loadQuotes, 'QuotePreviewModal', { fallback: 'none' });
const loadProjects = () => import('./components/ProjectsWebsitesTasksView');
const ProjectsView = lazyNamed(loadProjects, 'ProjectsView');
const TasksView = lazyNamed(loadProjects, 'TasksView');
const WebsitesView = lazyNamed(loadProjects, 'WebsitesView');
const loadServices = () => import('./components/ServicesAndChargesView');
const ServicesAndRenewalsView = lazyNamed(loadServices, 'ServicesAndRenewalsView');
const ChargesAndPaymentsView = lazyNamed(loadServices, 'ChargesAndPaymentsView');
import {
  AuthenticationCard,
  EmailVerificationPendingScreen,
} from './components/AuthenticationViews';
import { OnboardingView } from './components/OnboardingView';
import {
  NotificationCenterBell,
  NotificationsPageView,
} from './components/NotificationCenter';
import {
  addCalendarInterval,
  classifyEmailActionError,
  parsePortalInvitationTokenFromLocation,
  parseStudioInvitationTokenFromLocation,
  parseWorkspaceMemberInvitationTokenFromLocation,
  resolvePostSignInAccessState,
  validateAndResolveNotificationNavigation,
} from './domain/businessLogic';
import { auth, db } from './lib/firebase';
import { User } from 'firebase/auth';
import {
  addWorkspaceMemberRecord,
  archiveServiceCatalogItemRecord,
  archiveSupplierRecord,
  billRecurringServiceCurrentPeriodRecord,
  clearDemoWorkspaceData,
  createExpenseFromScheduleRecord,
  createInitialProjectChargeRecord,
  createManualChargeRecord,
  createOneTimeServiceChargeRecord,
  createQuoteRevisionRecord,
  createStudioInvitationRecord,
  deleteDraftQuoteRecord,
  duplicateQuoteAsDraftRecord,
  executeQuoteConversionRecord,
  executeServiceRenewalRecord,
  getStudioInvitationOperatorStatus,
  getTodayISO,
  linkExistingChargeToServiceRecord,
  markQuoteAsSentRecord,
  recordPaymentForCharge,
  recordQuoteDecisionRecord,
  recordSupplierPaymentForExpense,
  previewClientInvitationRecord,
  previewStudioInvitationRecord,
  previewWorkspaceMemberInvitationRecord,
  redeemClientInvitationRecord,
  redeemStudioInvitationRecord,
  redeemWorkspaceMemberInvitationRecord,
  removeWorkspaceMemberRecord,
  saveClientRecord,
  saveExpenseRecord,
  savePackageTemplateRecord,
  saveProjectRecord,
  saveQuoteDraftRecord,
  saveRecurringExpenseScheduleRecord,
  saveServiceCatalogItemRecord,
  saveServiceRecord,
  saveSupplierRecord,
  saveTaskRecord,
  saveWebsiteRecord,
  saveWorkspacePortalConfigRecord,
  seedDemoWorkspaceData,
  createOrUpdateQuoteFollowUpTaskRecord,
  recordQuoteCommunicationRecord,
  updateQuoteDeclineReasonRecord,
  updateQuoteFollowUpRecord,
  updateQuoteInternalNotesRecord,
  updateWorkspaceMemberRole,
  updateWorkspaceLogoImage,
  updateWorkspaceSettings,
  voidChargeRecord,
  voidExpenseRecord,
} from './services/workspaceRepository';
import {
  Charge,
  Client,
  ClientMembership,
  CurrencyCode,
  DateFormatPreference,
  NavSection,
  PackageTemplate,
  PortalNotification,
  Project,
  ProjectStatus,
  Quote,
  Service,
  ServiceBillingType,
  ServiceCatalogItem,
  SettingsTab,
  Task,
  TaskStatus,
  ThemePreference,
  TimeEntry,
  Website,
  Workspace,
  WorkspaceMember,
} from './types/domain';

const OPERATIONAL_NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'leads', label: 'Leads', icon: Inbox },
  { id: 'clients', label: 'Clients', icon: Users },
  { id: 'quotes', label: 'Quotes', icon: FileText },
  { id: 'projects', label: 'Projects', icon: FolderKanban },
  { id: 'assets', label: 'Assets', icon: Globe },
  { id: 'services', label: 'Services', icon: RefreshCw },
  { id: 'billing', label: 'Billing', icon: CreditCard },
  { id: 'tasks', label: 'Tasks', icon: CheckSquare },
  { id: 'requests', label: 'Requests', icon: HelpCircle },
];

const SETTINGS_NAV_ITEM: {
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
} = {
  id: 'settings',
  label: 'Settings',
  icon: Settings,
};

const ALL_NAV_ITEMS = [...OPERATIONAL_NAV_ITEMS, SETTINGS_NAV_ITEM];

export function resolvePublicRouteFromLocation(
  pathnameInput?: string,
  hashInput?: string
): PublicPageRoute | null {
  if (typeof window === 'undefined' && pathnameInput === undefined && hashInput === undefined) {
    return null;
  }
  const rawPath = (pathnameInput ?? window.location.pathname)
    .replace(/^\/+|\/+$/g, '')
    .trim()
    .toLowerCase();
  const rawHash = (hashInput ?? window.location.hash)
    .replace(/^#\/?/, '')
    .trim()
    .toLowerCase();

  if (rawPath === 'support' || rawHash === 'support') return 'support';
  if (rawPath === 'privacy' || rawPath === 'privacy-policy' || rawHash === 'privacy') {
    return 'privacy';
  }
  if (rawPath === 'terms' || rawPath === 'terms-of-service' || rawHash === 'terms') {
    return 'terms';
  }
  return null;
}

function resolveRouteFromLocation(): {
  section: NavSection;
  settingsTab?: SettingsTab;
  billingTab?: 'charges' | 'payments' | 'expenses';
  shouldReplaceHash?: string;
} | null {
  if (typeof window === 'undefined') return null;
  if (resolvePublicRouteFromLocation()) return null;

  const rawHash = window.location.hash.replace(/^#\/?/, '').trim().toLowerCase();
  const rawPath = window.location.pathname.replace(/^\/+|\/+$/g, '').trim().toLowerCase();
  const token = rawHash || rawPath;
  if (!token) return null;

  if (token === 'websites' || token === 'website') {
    return { section: 'assets', shouldReplaceHash: '#assets' };
  }
  if (token === 'assets' || token === 'digital-assets') {
    return { section: 'assets' };
  }
  if (
    token === 'expenses' ||
    token === 'suppliers' ||
    token === 'billing/expenses' ||
    token === 'billing/suppliers'
  ) {
    return { section: 'billing', billingTab: 'expenses', shouldReplaceHash: '#expenses' };
  }
  if (token === 'payments' || token === 'billing/payments') {
    return { section: 'billing', billingTab: 'payments', shouldReplaceHash: '#billing' };
  }
  if (token === 'charges' || token === 'charges-payments') {
    return { section: 'billing', billingTab: 'charges', shouldReplaceHash: '#billing' };
  }
  if (token === 'billing') {
    return { section: 'billing', billingTab: 'charges' };
  }
  if (token === 'services-renewals' || token === 'renewals') {
    return { section: 'services', shouldReplaceHash: '#services' };
  }
  if (token === 'services') {
    return { section: 'services' };
  }
  if (token === 'portal' || token === 'settings/portal') {
    return { section: 'settings', settingsTab: 'portal', shouldReplaceHash: '#settings/portal' };
  }
  if (token === 'about' || token === 'settings/about') {
    return { section: 'settings', settingsTab: 'about', shouldReplaceHash: '#settings/about' };
  }
  if (token === 'settings') {
    return { section: 'settings', settingsTab: 'workspace' };
  }
  if (
    token === 'quote' ||
    token === 'quotes' ||
    token === 'templates' ||
    token === 'package-templates'
  ) {
    return { section: 'quotes' };
  }
  if (token === 'requests' || token === 'support-requests' || token === 'tickets') {
    return { section: 'requests' };
  }
  if (token === 'notifications' || token === 'notification-center') {
    return { section: 'notifications', shouldReplaceHash: '#notifications' };
  }
  if (token === 'leads' || token === 'inquiries' || token === 'lead') {
    return { section: 'leads', shouldReplaceHash: '#leads' };
  }
  if (
    token === 'overview' ||
    token === 'leads' ||
    token === 'clients' ||
    token === 'projects' ||
    token === 'tasks'
  ) {
    return { section: token as NavSection };
  }
  return null;
}

function ThemeQuickSwitch({
  themePreference,
  onSelect,
}: {
  themePreference: ThemePreference;
  onSelect: (t: ThemePreference) => void;
}) {
  return (
    <div
      className="inline-flex items-center gap-0.5 p-1 rounded-xl liquid-glass-control"
      role="group"
      aria-label="Theme selector"
    >
      {[
        { id: 'light', label: 'Light', icon: Sun },
        { id: 'dark', label: 'Dark', icon: Moon },
        { id: 'system', label: 'System', icon: Monitor },
      ].map(({ id, label, icon: Icon }) => {
        const isSelected = themePreference === id;
        return (
          <button
            key={id}
            type="button"
            aria-pressed={isSelected}
            onClick={() => onSelect(id as ThemePreference)}
            title={`${label} theme`}
            className={`flex items-center gap-1 px-2.5 py-1 text-xs rounded-lg transition-all whitespace-nowrap shrink-0 ${
              isSelected
                ? 'bg-white dark:bg-zinc-900 text-[#111114] dark:text-[#F5F5F7] font-semibold shadow-2xs ring-1 ring-black/5 dark:ring-white/10'
                : 'font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{label}</span>
          </button>
        );
      })}
    </div>
  );
}

function YilleShell() {
  const {
    user,
    profile,
    authLoading,
    workspaceLoading,
    dataLoading,
    overviewDependencies,
    error,
    clearError,
    themePreference,
    reducedTransparency,
    setThemePreference,
    setReducedTransparency,
    signInWithGoogle,
    refreshUserVerification,
    resendVerificationEmail,
    logout,
    memberships,
    activeWorkspaceId,
    activeWorkspace,
    activeRole,
    isOwner,
    selectWorkspace,
    workspaceMembers,
    entitlement,
    clients,
    quotes,
    packageTemplates,
    projects,
    websites,
    createWorkspace,
    services,
    serviceCatalogItems,
    renewals,
    charges,
    payments,
    suppliers,
    expenses,
    expensePayments,
    recurringExpenseSchedules,
    tasks,
    activities,
    activeSurface,
    switchSurface,
    surfaceConfirmed,
    confirmSurface,
    clientMembershipLoading,
    clientMemberships,
    revokedClientMemberships,
    membershipFetchError,
    retryMembershipLoad,
    activeClientMembership,
    selectClientMembership,
    dismissSetupChecklist,
    portalConfig,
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
    quoteCommunications,
    leads,
    leadsLoading,
    leadsError,
    leadsPermissionDenied,
    activateLeadsSubscription,
    retryLeadsSubscription,
    createManualLead,
    updateLeadDetails,
    updateLeadStatus,
    updateLeadNotes,
    convertLeadToClient,
  } = useWorkspace();

  const [pendingInviteParams, setPendingInviteParams] = useState<{
    workspaceId: string;
    invitationId: string;
    rawToken: string;
  } | null>(() => {
    if (typeof window === 'undefined') return null;
    return parsePortalInvitationTokenFromLocation(window.location.search, window.location.hash);
  });

  const [pendingStudioInviteParams, setPendingStudioInviteParams] = useState<{
    invitationId: string;
    rawToken: string;
  } | null>(() => {
    if (typeof window === 'undefined') return null;
    return parseStudioInvitationTokenFromLocation(window.location.search, window.location.hash);
  });

  const [pendingMemberInviteParams, setPendingMemberInviteParams] = useState<{
    workspaceId: string;
    invitationId: string;
    rawToken: string;
  } | null>(() => {
    if (typeof window === 'undefined') return null;
    return parseWorkspaceMemberInvitationTokenFromLocation(window.location.search, window.location.hash);
  });

  const [operatorStatus, setOperatorStatus] = useState<{
    authorized: boolean;
    operatorAllowlistConfigured: boolean;
  } | null>(null);
  const [issueStudioInviteModalOpen, setIssueStudioInviteModalOpen] = useState(false);
  const [studioAccessModalOpen, setStudioAccessModalOpen] = useState(false);
  const [helpMenuOpen, setHelpMenuOpen] = useState(false);
  const [copiedSupportEmail, setCopiedSupportEmail] = useState(false);
  const [copiedAppDetails, setCopiedAppDetails] = useState(false);

  // Handle Firebase email verification and email-change action links (e.g. ?mode=verifyEmail|verifyAndChangeEmail&oobCode=...)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const urlParams = new URLSearchParams(window.location.search);
    const mode = urlParams.get('mode');
    const oobCode = urlParams.get('oobCode');
    if (
      (mode === 'verifyEmail' || mode === 'verifyAndChangeEmail' || mode === 'recoverEmail') &&
      oobCode
    ) {
      const stripFirebaseActionParams = () => {
        const cleanParams = new URLSearchParams(window.location.search);
        cleanParams.delete('mode');
        cleanParams.delete('oobCode');
        cleanParams.delete('apiKey');
        cleanParams.delete('lang');
        cleanParams.delete('continueUrl');
        const nextQuery = cleanParams.toString();
        const nextUrl = `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ''}${window.location.hash}`;
        window.history.replaceState({}, document.title, nextUrl);
      };

      import('firebase/auth').then(({ applyActionCode }) => {
        applyActionCode(auth, oobCode)
          .then(async () => {
            await refreshUserVerification();
            if (mode === 'verifyAndChangeEmail') {
              showToast('Email address verified and updated! Your Yillee profile has been synchronized.');
            } else if (mode === 'recoverEmail') {
              showToast('Previous email address restored.');
            } else {
              showToast('Email verified! Your Yillee account is now active.');
            }
            stripFirebaseActionParams();
          })
          .catch(async (err) => {
            // Even if the code was already consumed on Firebase's hosted page, refresh user state & sync Firestore profile
            await refreshUserVerification();
            showToast(classifyEmailActionError(err));
            stripFirebaseActionParams();
          });
      });
    }
  }, []);

  useEffect(() => {
    if (!user) {
      setOperatorStatus(null);
      return;
    }
    let cancelled = false;
    getStudioInvitationOperatorStatus(user)
      .then((res) => {
        if (!cancelled) {
          setOperatorStatus({
            authorized: res.authorized,
            operatorAllowlistConfigured: res.configured,
          });
        }
      })
      .catch(() => {
        if (!cancelled) setOperatorStatus({ authorized: false, operatorAllowlistConfigured: false });
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  const [publicRoute, setPublicRoute] = useState<PublicPageRoute | null>(() =>
    resolvePublicRouteFromLocation()
  );
  const [activeSection, setActiveSection] = useState<NavSection>(() => {
    const resolved = resolveRouteFromLocation();
    return resolved?.section || 'overview';
  });
  const [settingsTab, setSettingsTab] = useState<SettingsTab>(() => {
    const resolved = resolveRouteFromLocation();
    return resolved?.settingsTab || 'workspace';
  });
  const [billingTab, setBillingTab] = useState<'charges' | 'payments' | 'expenses'>(() => {
    const resolved = resolveRouteFromLocation();
    return resolved?.billingTab || 'charges';
  });
  const [leadNotificationTarget, setLeadNotificationTarget] = useState<{ workspaceId: string; leadId: string } | null>(null);
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [workspaceDropdownOpen, setWorkspaceDropdownOpen] = useState(false);
  const workspaceMenuRef = useRef<HTMLDivElement>(null);
  const helpMenuRef = useRef<HTMLDivElement>(null);
  const closeWorkspaceMenu = useCallback(() => setWorkspaceDropdownOpen(false), []);
  const closeHelpMenu = useCallback(() => setHelpMenuOpen(false), []);
  useDismissOnOutside(workspaceMenuRef, workspaceDropdownOpen, closeWorkspaceMenu);
  useDismissOnOutside(helpMenuRef, helpMenuOpen, closeHelpMenu);

  // Sync public routes (/support, /privacy, /terms) and workspace URLs/bookmarks
  useEffect(() => {
    const syncRoute = () => {
      const pub = resolvePublicRouteFromLocation();
      setPublicRoute(pub);
      if (pub) return;

      const resolved = resolveRouteFromLocation();
      if (!resolved) return;
      setActiveSection(resolved.section);
      if (resolved.settingsTab) {
        setSettingsTab(resolved.settingsTab);
      }
      if (resolved.billingTab) {
        setBillingTab(resolved.billingTab);
      }
      if (resolved.shouldReplaceHash && typeof window !== 'undefined') {
        window.history.replaceState(null, '', resolved.shouldReplaceHash);
      }
    };
    syncRoute();
    window.addEventListener('hashchange', syncRoute);
    window.addEventListener('popstate', syncRoute);
    return () => {
      window.removeEventListener('hashchange', syncRoute);
      window.removeEventListener('popstate', syncRoute);
    };
  }, []);

  const navigateToPublicRoute = (route: PublicPageRoute) => {
    setPublicRoute(route);
    if (typeof window !== 'undefined') {
      window.history.pushState(null, '', `/${route}`);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const returnFromPublicRoute = () => {
    setPublicRoute(null);
    if (typeof window !== 'undefined') {
      const targetUrl =
        activeSection === 'settings'
          ? settingsTab === 'about'
            ? '/#settings/about'
            : '/#settings'
          : activeSection === 'overview'
          ? '/'
          : `/#${activeSection}`;
      window.history.pushState(null, '', user ? targetUrl : '/');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const navigateToSection = (
    section: NavSection,
    tab?: SettingsTab,
    targetBillingTab?: 'charges' | 'payments' | 'expenses'
  ) => {
    setPublicRoute(null);
    setActiveSection(section);
    setLeadNotificationTarget(null);
    if (section !== 'clients') {
      setSelectedClientId(null);
    }
    if (section === 'billing' && targetBillingTab) {
      setBillingTab(targetBillingTab);
    }
    if (section === 'settings') {
      const targetTab = tab || settingsTab;
      setSettingsTab(targetTab);
      if (typeof window !== 'undefined') {
        window.history.replaceState(
          null,
          '',
          targetTab === 'about' ? '/#settings/about' : '/#settings'
        );
      }
    } else if (typeof window !== 'undefined') {
      window.history.replaceState(
        null,
        '',
        section === 'overview'
          ? '/'
          : section === 'billing' && targetBillingTab === 'expenses'
          ? '/#expenses'
          : `/#${section}`
      );
    }
  };

  // Global workspace search state
  const [globalSearchQuery, setGlobalSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);

  // Active modals state
  const [createWorkspaceModal, setCreateWorkspaceModal] = useState<{
    open: boolean;
    presetRainbyte?: boolean;
  }>({ open: false });
  const [clientModalState, setClientModalState] = useState<{
    open: boolean;
    client?: Client;
  }>({ open: false });
  const [quoteModalState, setQuoteModalState] = useState<{
    open: boolean;
    quote?: Quote;
    defaultClientId?: string;
    initialTemplate?: PackageTemplate;
  }>({ open: false });
  const [previewQuote, setPreviewQuote] = useState<Quote | null>(null);
  const [projectModalState, setProjectModalState] = useState<{
    open: boolean;
    project?: Project;
    defaultClientId?: string;
  }>({ open: false });
  const [websiteModalState, setWebsiteModalState] = useState<{
    open: boolean;
    website?: Website;
    defaultClientId?: string;
  }>({ open: false });
  const [serviceModalState, setServiceModalState] = useState<{
    open: boolean;
    sessionKey?: number;
    service?: Service;
    defaultClientId?: string;
    defaultWebsiteId?: string;
    defaultProjectId?: string;
    defaultBillingType?: ServiceBillingType;
    catalogItemPrefill?: ServiceCatalogItem;
  }>({ open: false });
  const [catalogModalState, setCatalogModalState] = useState<{
    open: boolean;
    initialItem?: ServiceCatalogItem;
    defaultBillingType?: ServiceBillingType;
  }>({ open: false });
  const [serviceChargeModalState, setServiceChargeModalState] = useState<{
    service: Service;
    activateOnConfirm?: boolean;
  } | null>(null);
  const [focusedServiceId, setFocusedServiceId] = useState<string | null>(null);
  const [focusedChargeId, setFocusedChargeId] = useState<string | null>(null);
  const [focusedRequestId, setFocusedRequestId] = useState<string | null>(null);
  const [pendingChangeRequestProjectId, setPendingChangeRequestProjectId] = useState<string | null>(
    null
  );
  const [renewModalService, setRenewModalService] = useState<Service | null>(null);
  const [manualChargeModalState, setManualChargeModalState] = useState<{
    open: boolean;
    defaultClientId?: string;
    prefillDescription?: string;
  }>({ open: false });
  const [paymentModalCharge, setPaymentModalCharge] = useState<Charge | null>(null);
  const [taskModalState, setTaskModalState] = useState<{
    open: boolean;
    task?: Task;
    defaultClientId?: string;
  }>({ open: false });
  const [completionConfirmState, setCompletionConfirmState] = useState<{
    project: Project;
    pendingServices: Service[];
  } | null>(null);
  const [timeEntryModalState, setTimeEntryModalState] = useState<{
    open: boolean;
    editingEntry?: TimeEntry | null;
    defaultClientId?: string;
    defaultProjectId?: string;
    defaultTaskId?: string;
    defaultRequestId?: string;
    defaultChangeRequestId?: string;
    defaultServiceId?: string;
    defaultServicePeriodKey?: string;
  }>({ open: false });
  const [actionBanner, setActionBanner] = useState<string | null>(null);

  const actorName =
    profile?.displayName || user?.displayName || user?.email?.split('@')[0] || 'Studio User';

  // Workspace-scoped search results (Clients, Quotes, Projects, Digital Assets)
  const searchResults = useMemo(() => {
    const q = globalSearchQuery.trim().toLowerCase();
    if (!q) return { clients: [], quotes: [], projects: [], websites: [] };
    return {
      clients: clients
        .filter(
          (c) =>
            c.name.toLowerCase().includes(q) ||
            c.contactName.toLowerCase().includes(q) ||
            c.email.toLowerCase().includes(q)
        )
        .slice(0, 4),
      quotes: quotes
        .filter(
          (quo) =>
            quo.isCurrentRevision &&
            (quo.quoteNumber.toLowerCase().includes(q) || quo.title.toLowerCase().includes(q))
        )
        .slice(0, 4),
      projects: projects
        .filter(
          (p) =>
            p.name.toLowerCase().includes(q) || p.description.toLowerCase().includes(q)
        )
        .slice(0, 4),
      websites: websites
        .filter(
          (w) =>
            w.name.toLowerCase().includes(q) ||
            w.url.toLowerCase().includes(q) ||
            w.platform.toLowerCase().includes(q)
        )
        .slice(0, 4),
    };
  }, [globalSearchQuery, clients, quotes, projects, websites]);

  const showToast = (msg: string) => {
    setActionBanner(msg);
    setTimeout(() => setActionBanner(null), 4000);
  };

  // 0. Public Routes (/support, /privacy, /terms) — Accessible without authentication, never exposes workspace data
  if (publicRoute) {
    return (
      <PublicPagesView
        route={publicRoute}
        isAuthenticated={Boolean(user)}
        themePreference={themePreference}
        onSelectTheme={setThemePreference}
        onNavigatePublic={navigateToPublicRoute}
        onReturnToApp={returnFromPublicRoute}
      />
    );
  }

  // 1. Auth Loading Screen
  if (authLoading) {
    return (
      <div className="min-h-dvh flex items-center justify-center p-6">
        <div className="liquid-glass rounded-2xl border p-8 max-w-sm w-full text-center space-y-3">
          <div className="flex justify-center">
            <YilleWordmark size="lg" />
          </div>
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Loading Yillee workspace...
          </p>
        </div>
      </div>
    );
  }

  const copySupportEmailToClipboard = async () => {
    try {
      await navigator.clipboard.writeText(OFFICIAL_SUPPORT_EMAIL);
      setCopiedSupportEmail(true);
      setTimeout(() => setCopiedSupportEmail(false), 2500);
    } catch {
      showToast(`Support email: ${OFFICIAL_SUPPORT_EMAIL}`);
    }
  };

  const copyAppDetailsToClipboard = async () => {
    const summary = buildCopyAppDetailsText();
    try {
      await navigator.clipboard.writeText(summary);
      setCopiedAppDetails(true);
      setTimeout(() => setCopiedAppDetails(false), 2500);
      showToast('Copied app details to clipboard.');
    } catch {
      showToast(summary);
    }
  };

  // 2. Unauthenticated Sign-In Screen (Aligned with yillee.com & early-access onboarding)
  if (!user) {
    return (
      <div className="min-h-dvh flex flex-col justify-between p-6 md:p-12 bg-[var(--surface-canvas)] text-[var(--text-primary)]">
        <header className="max-w-6xl w-full mx-auto flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <YilleWordmark size="lg" />
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-zinc-200/70 dark:bg-zinc-800/80 text-zinc-700 dark:text-zinc-300 border border-[var(--border-subtle)]">
              Beta · Early Access
            </span>
          </div>
          <div className="flex items-center gap-3">
            <a
              href={OFFICIAL_MARKETING_URL}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:text-[#111114] dark:hover:text-[#F5F5F7] hover:bg-zinc-200/50 dark:hover:bg-zinc-800/60 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to website</span>
            </a>
            <ThemeQuickSwitch
              themePreference={themePreference}
              onSelect={setThemePreference}
            />
          </div>
        </header>

        <main className="max-w-md w-full mx-auto my-12 flex flex-col justify-center">
          <AuthenticationCard
            pendingStudioInvite={Boolean(pendingStudioInviteParams)}
            pendingPortalInvite={Boolean(pendingInviteParams)}
            pendingMemberInvite={Boolean(pendingMemberInviteParams)}
          />
        </main>

        <footer className="max-w-6xl w-full mx-auto flex flex-wrap items-center justify-between gap-4 text-xs text-zinc-500 dark:text-zinc-400">
          <div className="flex flex-wrap items-center gap-2">
            <span>Yillee — Built by Rainbyte Studio</span>
            <span>·</span>
            <span>Greece</span>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <a
              href={OFFICIAL_MARKETING_URL}
              className="hover:text-[#111114] dark:hover:text-[#F5F5F7]"
            >
              yillee.com
            </a>
            <a
              href="/support"
              onClick={(e) => {
                if (e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                  e.preventDefault();
                  navigateToPublicRoute('support');
                }
              }}
              className="hover:text-[#111114] dark:hover:text-[#F5F5F7]"
            >
              Support
            </a>
            <a
              href="/privacy"
              onClick={(e) => {
                if (e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                  e.preventDefault();
                  navigateToPublicRoute('privacy');
                }
              }}
              className="hover:text-[#111114] dark:hover:text-[#F5F5F7]"
            >
              Privacy
            </a>
            <a
              href="/terms"
              onClick={(e) => {
                if (e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                  e.preventDefault();
                  navigateToPublicRoute('terms');
                }
              }}
              className="hover:text-[#111114] dark:hover:text-[#F5F5F7]"
            >
              Terms
            </a>
          </div>
        </footer>

        {pendingInviteParams && (
          <AcceptPortalInvitationModal
            workspaceId={pendingInviteParams.workspaceId}
            invitationId={pendingInviteParams.invitationId}
            rawToken={pendingInviteParams.rawToken}
            user={null}
            onSignInWithGoogle={signInWithGoogle}
            onDismiss={() => {
              setPendingInviteParams(null);
              window.history.replaceState({}, document.title, window.location.pathname);
            }}
            onAccepted={() => {}}
          />
        )}

        {pendingStudioInviteParams && (
          <AcceptStudioInvitationModal
            invitationId={pendingStudioInviteParams.invitationId}
            rawToken={pendingStudioInviteParams.rawToken}
            user={null}
            onSignInWithGoogle={signInWithGoogle}
            onDismiss={() => {
              setPendingStudioInviteParams(null);
              window.history.replaceState({}, document.title, window.location.pathname);
            }}
            onAccepted={() => {}}
          />
        )}

        {pendingMemberInviteParams && (
          <AcceptWorkspaceMemberInvitationModal
            workspaceId={pendingMemberInviteParams.workspaceId}
            invitationId={pendingMemberInviteParams.invitationId}
            rawToken={pendingMemberInviteParams.rawToken}
            user={null}
            onSignInWithGoogle={signInWithGoogle}
            onDismiss={() => {
              setPendingMemberInviteParams(null);
              window.history.replaceState({}, document.title, window.location.pathname);
            }}
            onAccepted={() => {}}
          />
        )}
      </div>
    );
  }

  // 2.1. Post-Sign-In State Resolution (Wait for both studio and client membership queries)
  const postSignInState = resolvePostSignInAccessState({
    workspaceLoading,
    clientMembershipLoading,
    membershipFetchError,
    studioMembershipsCount: memberships.length,
    activeClientMembershipsCount: clientMemberships.length,
    revokedClientMembershipsCount: revokedClientMemberships.length,
    hasPendingPortalInvite: Boolean(pendingInviteParams),
    hasPendingStudioInvite: Boolean(pendingStudioInviteParams),
    hasPendingMemberInvite: Boolean(pendingMemberInviteParams),
    preferredSurface: activeSurface === 'client_portal' ? 'portal' : 'studio',
    contextConfirmed: surfaceConfirmed,
    emailVerified: user?.emailVerified,
    requireOnboarding: true,
  });

  if (postSignInState === 'email_verification_required') {
    return (
      <EmailVerificationPendingScreen
        userEmail={user.email || ''}
        onRefreshStatus={refreshUserVerification}
        onResendEmail={resendVerificationEmail}
        onLogout={logout}
        themePreference={themePreference}
        onSetThemePreference={setThemePreference}
      />
    );
  }

  if (postSignInState === 'loading_memberships') {
    return (
      <div className="min-h-dvh flex items-center justify-center p-6 bg-[var(--surface-canvas)] text-[var(--text-primary)]">
        <div className="liquid-glass rounded-2xl border p-8 max-w-sm w-full text-center space-y-3">
          <div className="flex justify-center">
            <YilleWordmark size="lg" />
          </div>
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Verifying your Yillee memberships...
          </p>
        </div>
      </div>
    );
  }

  if (postSignInState === 'membership_fetch_error') {
    return (
      <div className="min-h-dvh flex flex-col justify-between p-6 md:p-12 bg-[var(--surface-canvas)] text-[var(--text-primary)]">
        <header className="max-w-4xl w-full mx-auto flex items-center justify-between">
          <YilleWordmark size="lg" />
          <button
            type="button"
            onClick={logout}
            className="px-3 py-1.5 text-xs font-medium rounded-lg yille-btn-secondary"
          >
            Sign out
          </button>
        </header>
        <main className="max-w-md w-full mx-auto my-auto py-12">
          <div className="yille-solid-card rounded-2xl p-8 space-y-5">
            <div className="flex items-center gap-2.5 text-red-600 dark:text-red-400">
              <AlertCircle className="w-5 h-5 shrink-0" />
              <h1 className="text-base font-semibold font-display">
                Unable to verify your workspace memberships
              </h1>
            </div>
            <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
              {membershipFetchError ||
                'A network or permission error occurred while checking your studio and client portal memberships.'}
            </p>
            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={retryMembershipLoad}
                className="flex-1 py-2.5 px-4 text-xs font-semibold rounded-xl yille-btn-primary"
              >
                Retry
              </button>
              <button
                type="button"
                onClick={logout}
                className="py-2.5 px-4 text-xs font-medium rounded-xl yille-btn-secondary"
              >
                Sign out
              </button>
            </div>
          </div>
        </main>
        <footer className="max-w-4xl w-full mx-auto text-center text-xs text-zinc-500">
          Need help? Contact <a href={`mailto:${OFFICIAL_SUPPORT_EMAIL}`} className="underline">{OFFICIAL_SUPPORT_EMAIL}</a>
        </footer>
      </div>
    );
  }

  // 2.2. Pending Studio Early-Access Invitation Redemption Flow
  if (postSignInState === 'pending_studio_invitation' && pendingStudioInviteParams) {
    return (
      <div className="min-h-dvh flex items-center justify-center p-6 bg-[var(--surface-canvas)] text-[var(--text-primary)]">
        <AcceptStudioInvitationModal
          invitationId={pendingStudioInviteParams.invitationId}
          rawToken={pendingStudioInviteParams.rawToken}
          user={user}
          onSignInWithGoogle={signInWithGoogle}
          onDismiss={() => {
            setPendingStudioInviteParams(null);
            window.history.replaceState({}, document.title, window.location.pathname);
          }}
          onAccepted={async (workspace) => {
            setPendingStudioInviteParams(null);
            window.history.replaceState({}, document.title, window.location.pathname);
            await selectWorkspace(workspace.id);
            confirmSurface('studio');
            showToast(`Welcome to Yillee! Studio workspace "${workspace.name}" is ready.`);
          }}
        />
      </div>
    );
  }

  // 2.2b. Pending Studio Team Member Invitation Redemption Flow
  if (postSignInState === 'pending_member_invitation' && pendingMemberInviteParams) {
    return (
      <div className="min-h-dvh flex items-center justify-center p-6 bg-[var(--surface-canvas)] text-[var(--text-primary)]">
        <AcceptWorkspaceMemberInvitationModal
          workspaceId={pendingMemberInviteParams.workspaceId}
          invitationId={pendingMemberInviteParams.invitationId}
          rawToken={pendingMemberInviteParams.rawToken}
          user={user}
          onSignInWithGoogle={signInWithGoogle}
          onDismiss={() => {
            setPendingMemberInviteParams(null);
            window.history.replaceState({}, document.title, window.location.pathname);
          }}
          onAccepted={async (membership) => {
            setPendingMemberInviteParams(null);
            window.history.replaceState({}, document.title, window.location.pathname);
            retryMembershipLoad();
            await selectWorkspace(membership.workspaceId);
            confirmSurface('studio');
            showToast(`Invitation accepted. Welcome to "${membership.workspaceName}"!`);
          }}
        />
      </div>
    );
  }

  // 2.3. Dual-Access Context Selector (User has both Studio and Client Portal memberships)
  if (postSignInState === 'context_selector_required' && !pendingInviteParams && !pendingMemberInviteParams) {
    return (
      <div className="min-h-dvh flex flex-col justify-between p-6 md:p-12 bg-[var(--surface-canvas)] text-[var(--text-primary)]">
        <header className="max-w-4xl w-full mx-auto flex items-center justify-between">
          <YilleWordmark size="lg" />
          <div className="flex items-center gap-3">
            <ThemeQuickSwitch
              themePreference={themePreference}
              onSelect={setThemePreference}
            />
            <button
              type="button"
              onClick={logout}
              className="px-3 py-1.5 text-xs font-medium rounded-lg yille-btn-secondary"
            >
              Sign out
            </button>
          </div>
        </header>

        <main className="max-w-2xl w-full mx-auto my-auto py-12">
          <div className="yille-solid-card rounded-2xl p-8 space-y-6">
            <div className="space-y-1.5">
              <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Signed in as {user.email}
              </div>
              <h1 className="text-xl sm:text-2xl font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
                Select how you want to continue
              </h1>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                Your account belongs to both a studio workspace and a client portal organization. Data is strictly isolated between contexts.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] flex flex-col justify-between space-y-4">
                <div className="space-y-2">
                  <div className="w-9 h-9 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 font-display font-semibold text-xs flex items-center justify-center">
                    <Building2 className="w-4 h-4" />
                  </div>
                  <h2 className="text-sm font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
                    Studio Workspace ({memberships.length})
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Open {memberships[0]?.workspaceName || 'your studio'} to manage clients, quotes, projects, and renewals.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => confirmSurface('studio')}
                  className="w-full py-2.5 px-4 text-xs font-semibold rounded-lg yille-btn-primary"
                >
                  Open Studio Workspace
                </button>
              </div>

              <div className="p-5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] flex flex-col justify-between space-y-4">
                <div className="space-y-2">
                  <div className="w-9 h-9 rounded-lg bg-blue-600 text-white font-display font-semibold text-xs flex items-center justify-center">
                    <Shield className="w-4 h-4" />
                  </div>
                  <h2 className="text-sm font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
                    Client Portal ({clientMemberships.length})
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Open {clientMemberships[0]?.clientName || 'your organization'} to view services, billing, and support requests.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => confirmSurface('client_portal')}
                  className="w-full py-2.5 px-4 text-xs font-semibold rounded-lg yille-btn-secondary"
                >
                  Open Client Portal
                </button>
              </div>
            </div>
          </div>
        </main>

        <footer className="max-w-4xl w-full mx-auto text-center text-xs text-zinc-500">
          Yillee — Built by Rainbyte Studio
        </footer>
      </div>
    );
  }

  // 2.5. Client Portal Surface or Client-Only User
  if (
    activeSurface === 'client_portal' ||
    postSignInState === 'client_portal'
  ) {
    return (
      <>
        <ClientPortalView />
        {pendingInviteParams && (
          <AcceptPortalInvitationModal
            workspaceId={pendingInviteParams.workspaceId}
            invitationId={pendingInviteParams.invitationId}
            rawToken={pendingInviteParams.rawToken}
            user={user}
            onSignInWithGoogle={signInWithGoogle}
            onDismiss={() => {
              setPendingInviteParams(null);
              window.history.replaceState({}, document.title, window.location.pathname);
            }}
            onAccepted={(m) => {
              setPendingInviteParams(null);
              window.history.replaceState({}, document.title, window.location.pathname);
              selectClientMembership(m.id);
              switchSurface('client_portal');
              showToast('Invitation accepted. Welcome to your Client Portal!');
            }}
          />
        )}
      </>
    );
  }

  // 3. Revoked Client Access or Onboarding Screen when user belongs to 0 workspaces and 0 active client portals
  if (postSignInState === 'revoked_access' || postSignInState === 'onboarding_required' || postSignInState === 'early_access_pending' || memberships.length === 0) {
    const isRevoked = postSignInState === 'revoked_access';
    const revokedRecord = revokedClientMemberships[0];

    if (!isRevoked) {
      return (
        <OnboardingView
          user={user}
          themePreference={themePreference}
          onSetThemePreference={setThemePreference}
          onLogout={logout}
          onCreateWorkspace={async (name, options) => {
            const ws = await createWorkspace(name, options);
            showToast(`Workspace "${ws.name}" created successfully. Welcome to Yillee!`);
            return ws;
          }}
          onTriggerPortalInvite={(params) => setPendingInviteParams(params)}
          onTriggerStudioInvite={(params) => setPendingStudioInviteParams(params)}
          onTriggerMemberInvite={(params) => setPendingMemberInviteParams(params)}
        />
      );
    }

    return (
      <div className="min-h-dvh flex flex-col justify-between p-6 md:p-12 bg-[var(--surface-canvas)] text-[var(--text-primary)]">
        <header className="max-w-4xl w-full mx-auto flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <YilleWordmark size="lg" />
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-zinc-200/70 dark:bg-zinc-800/80 text-zinc-700 dark:text-zinc-300 border border-[var(--border-subtle)]">
              Beta · Early Access
            </span>
          </div>
          <div className="flex items-center gap-3">
            <ThemeQuickSwitch
              themePreference={themePreference}
              onSelect={setThemePreference}
            />
            <button
              type="button"
              onClick={logout}
              className="px-3 py-1.5 text-xs font-medium rounded-lg yille-btn-secondary"
            >
              Sign out
            </button>
          </div>
        </header>

        <main className="max-w-xl w-full mx-auto my-auto py-12">
          {isRevoked ? (
            <div className="yille-solid-card rounded-2xl p-8 space-y-6">
              <div className="space-y-2">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20">
                  <AlertCircle className="w-3.5 h-3.5" />
                  <span>Portal Access Revoked</span>
                </div>
                <h1 className="text-xl sm:text-2xl font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
                  Your client portal access is no longer active.
                </h1>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  Access for <strong>{user.email}</strong> to{' '}
                  <strong>{revokedRecord?.clientName || 'your organization'}</strong> (managed by{' '}
                  <strong>{revokedRecord?.workspaceName || 'your studio'}</strong>) has been revoked. If you need access restored, please contact your studio directly so they can issue a new invitation.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <a
                  href={OFFICIAL_MARKETING_URL}
                  className="py-2.5 px-4 text-xs font-semibold rounded-xl yille-btn-secondary inline-flex items-center gap-1.5"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to website</span>
                </a>
                <button
                  type="button"
                  onClick={logout}
                  className="py-2.5 px-4 text-xs font-medium rounded-xl yille-btn-secondary"
                >
                  Sign out
                </button>
              </div>
            </div>
          ) : (
            <div className="yille-solid-card rounded-2xl p-8 space-y-6">
              <div className="space-y-2">
                <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  Signed in as {user.email}
                </div>
                <h1 className="text-xl sm:text-2xl font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
                  Yillee is currently available through early access.
                </h1>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  Public self-service studio registration is not open yet. New studio workspaces are provisioned in small batches during early access.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] space-y-1">
                  <div className="font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
                    Setting up a studio?
                  </div>
                  <p className="text-zinc-600 dark:text-zinc-400 leading-relaxed">
                    Request an early-access studio invitation below and we&apos;ll send you a personal activation link.
                  </p>
                </div>
                <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] space-y-1">
                  <div className="font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
                    Invited by a studio as a client?
                  </div>
                  <p className="text-zinc-600 dark:text-zinc-400 leading-relaxed">
                    Please open the Client Portal invitation link sent by your studio and sign in with the invited email address.
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <a
                    href={buildEarlyAccessMailtoUrl()}
                    className="py-2.5 px-4 rounded-xl yille-btn-primary text-xs font-semibold inline-flex items-center justify-center gap-2"
                  >
                    <Mail className="w-4 h-4" />
                    <span>Request early access</span>
                  </a>
                  <button
                    type="button"
                    onClick={copySupportEmailToClipboard}
                    className="py-2 px-3 rounded-xl yille-btn-secondary text-xs font-medium inline-flex items-center justify-center gap-1.5"
                  >
                    {copiedSupportEmail ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Copied {OFFICIAL_SUPPORT_EMAIL}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy email address</span>
                      </>
                    )}
                  </button>
                </div>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                  Clicking <strong>Request early access</strong> opens your email app addressed to{' '}
                  <span className="font-mono text-[#111114] dark:text-[#F5F5F7]">
                    {OFFICIAL_SUPPORT_EMAIL}
                  </span>{' '}
                  with a pre-filled template. If your browser does not have a mail handler configured, copy the email address above.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--border-subtle)]">
                <a
                  href={OFFICIAL_MARKETING_URL}
                  className="py-2 px-3 text-xs font-medium rounded-lg yille-btn-secondary inline-flex items-center gap-1.5"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to website</span>
                </a>
                <div className="flex items-center gap-2">
                  {operatorStatus?.authorized && (
                    <button
                      type="button"
                      onClick={() => setIssueStudioInviteModalOpen(true)}
                      className="py-2 px-3 text-xs font-semibold rounded-lg yille-btn-secondary"
                    >
                      Issue Studio Invite (Operator)
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={logout}
                    className="py-2 px-3 text-xs font-medium rounded-lg yille-btn-secondary"
                  >
                    Sign out
                  </button>
                </div>
              </div>
            </div>
          )}
        </main>

        <footer className="max-w-4xl w-full mx-auto flex flex-wrap items-center justify-between gap-4 text-xs text-zinc-500">
          <span>Yillee — Built by Rainbyte Studio</span>
          <div className="flex items-center gap-4">
            <a
              href="/support"
              onClick={(e) => {
                if (e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                  e.preventDefault();
                  navigateToPublicRoute('support');
                }
              }}
              className="hover:text-[#111114] dark:hover:text-[#F5F5F7]"
            >
              Support
            </a>
            <a
              href="/privacy"
              onClick={(e) => {
                if (e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                  e.preventDefault();
                  navigateToPublicRoute('privacy');
                }
              }}
              className="hover:text-[#111114] dark:hover:text-[#F5F5F7]"
            >
              Privacy
            </a>
            <a
              href="/terms"
              onClick={(e) => {
                if (e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                  e.preventDefault();
                  navigateToPublicRoute('terms');
                }
              }}
              className="hover:text-[#111114] dark:hover:text-[#F5F5F7]"
            >
              Terms
            </a>
          </div>
        </footer>

        {pendingInviteParams && (
          <AcceptPortalInvitationModal
            workspaceId={pendingInviteParams.workspaceId}
            invitationId={pendingInviteParams.invitationId}
            rawToken={pendingInviteParams.rawToken}
            user={user}
            onSignInWithGoogle={signInWithGoogle}
            onDismiss={() => {
              setPendingInviteParams(null);
              window.history.replaceState({}, document.title, window.location.pathname);
            }}
            onAccepted={(m) => {
              setPendingInviteParams(null);
              window.history.replaceState({}, document.title, window.location.pathname);
              selectClientMembership(m.id);
              switchSurface('client_portal');
              showToast('Invitation accepted. Welcome to your Client Portal!');
            }}
          />
        )}

        {issueStudioInviteModalOpen && (
          <IssueStudioInvitationModal
            user={user}
            onClose={() => setIssueStudioInviteModalOpen(false)}
          />
        )}
      </div>
    );
  }

  // Handle project status change: if changing to 'completed', check if linked pending_activation or proposed services exist
  const handleProjectStatusChange = async (project: Project, newStatus: ProjectStatus) => {
    if (!activeWorkspace) return;
    if (newStatus === 'completed' && project.status !== 'completed') {
      const pendingServices = services.filter(
        (s) =>
          s.clientId === project.clientId &&
          (s.billingType ?? 'recurring') === 'recurring' &&
          (s.status === 'pending_activation' || s.status === 'proposed') &&
          (!project.websiteId || !s.websiteId || s.websiteId === project.websiteId)
      );
      if (pendingServices.length > 0) {
        setCompletionConfirmState({ project, pendingServices });
        return;
      }
    }
    await saveProjectRecord({
      workspaceId: activeWorkspace.id,
      actorUid: user.uid,
      actorName,
      existingProject: project,
      data: {
        ...project,
        status: newStatus,
      },
    });
    showToast(`Project "${project.name}" marked as ${newStatus.replace(/_/g, ' ')}.`);
  };

  const currentNavMeta =
    activeSection === 'notifications'
      ? { id: 'notifications' as NavSection, label: 'Notifications', icon: HelpCircle }
      : ALL_NAV_ITEMS.find((n) => n.id === activeSection) || ALL_NAV_ITEMS[0];

  const handleSelectStudioNotification = async (notif: PortalNotification) => {
    if (notif.actionType === 'lead_review' || notif.actionUrl === '/#leads') {
      if (!activeWorkspaceId || notif.workspaceId !== activeWorkspaceId || notif.recipientScope !== 'studio') return;
      navigateToSection('leads');
      if (notif.relatedEntityId && /^[a-zA-Z0-9_-]{1,128}$/.test(notif.relatedEntityId)) {
        setLeadNotificationTarget({ workspaceId: activeWorkspaceId, leadId: notif.relatedEntityId });
      }
      return;
    }
    const resolution = validateAndResolveNotificationNavigation({
      notification: notif,
      userUid: user?.uid || null,
      emailVerified: Boolean(user?.emailVerified),
      activeSurface: 'studio',
      activeWorkspaceId,
      studioMemberships: memberships,
      clientMemberships,
      activeClientMembership,
      portalConfig,
      entityExists: (entityType, entityId) => {
        if (!entityId || entityId === 'global' || notif.workspaceId !== activeWorkspaceId) {
          return true;
        }
        switch (entityType) {
          case 'support_request':
          case 'change_request':
            return supportRequests.some((r) => r.id === entityId);
          case 'quote':
            return quotes.some((q) => q.id === entityId);
          case 'project':
            return projects.some((p) => p.id === entityId);
          case 'task':
            return tasks.some((t) => t.id === entityId);
          case 'service':
            return services.some((s) => s.id === entityId);
          case 'charge':
            return charges.some((c) => c.id === entityId);
          case 'payment':
            return payments.some((p) => p.id === entityId);
          default:
            return true;
        }
      },
    });

    if (!resolution.allowed) {
      showToast(resolution.message || 'The linked record is no longer available.');
      return;
    }

    if (resolution.requiresWorkspaceSwitch) {
      await selectWorkspace(resolution.requiresWorkspaceSwitch);
    }
    if (resolution.requiresSurfaceSwitch === 'client_portal') {
      switchSurface('client_portal');
      return;
    }

    const targetSection = (resolution.targetSection as NavSection) || 'overview';
    if (targetSection === 'requests' && resolution.targetEntityId) {
      setFocusedRequestId(resolution.targetEntityId);
      navigateToSection('requests');
    } else if (targetSection === 'quotes' && resolution.targetEntityId) {
      const targetQuote = quotes.find((q) => q.id === resolution.targetEntityId);
      navigateToSection('quotes');
      if (targetQuote) setPreviewQuote(targetQuote);
    } else if (targetSection === 'services' && resolution.targetEntityId) {
      setFocusedServiceId(resolution.targetEntityId);
      navigateToSection('services');
    } else if (targetSection === 'billing') {
      if (resolution.targetEntityType === 'payment') {
        navigateToSection('billing', undefined, 'payments');
      } else {
        if (resolution.targetEntityId) setFocusedChargeId(resolution.targetEntityId);
        navigateToSection('billing', undefined, 'charges');
      }
    } else {
      navigateToSection(targetSection);
    }
  };

  return (
    <div className="min-h-dvh flex bg-[var(--surface-canvas)] text-[var(--text-primary)]">
      {/* Desktop Restrained Liquid Glass Sidebar (Higher Opacity for Legibility) */}
      <aside
        className={`yille-app-shell-chrome hidden lg:flex ${
          sidebarCollapsed ? 'lg:w-[96px]' : 'lg:w-64 xl:w-68'
        } flex-col shrink-0 border-r liquid-glass-sidebar sticky top-0 h-screen z-30 transition-[width] duration-200`}
      >
        {/* 1. Product Wordmark Header (Separated from Workspace Selector) */}
        <div
          className={`px-3.5 py-3 border-b border-[var(--border-subtle)] flex items-center ${
            sidebarCollapsed ? 'flex-col gap-1.5 justify-center' : 'justify-between'
          }`}
        >
          <YilleWordmark
            size="md"
            compact={sidebarCollapsed}
            onClick={() => navigateToSection('overview')}
          />
          <div className="flex items-center gap-1.5">
            {!sidebarCollapsed && (
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400 capitalize">
                {activeRole || 'member'}
              </span>
            )}
            <button
              type="button"
              onClick={() => setSidebarCollapsed((prev) => !prev)}
              title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="p-1.5 rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-200/50 dark:hover:bg-zinc-800/60 transition-colors"
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="w-3.5 h-3.5" />
              ) : (
                <PanelLeftClose className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>

        {/* 2. Workspace Selector Section */}
        <div className="p-3 border-b border-[var(--border-subtle)]">
          <div className="relative" ref={workspaceMenuRef}>
            <button
              type="button"
              onClick={() => setWorkspaceDropdownOpen((prev) => !prev)}
              className={`w-full flex items-center ${
                sidebarCollapsed ? 'justify-center p-2' : 'justify-between gap-2.5 p-2.5'
              } rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-solid)] hover:border-[var(--border-strong)] transition-all text-left`}
              aria-expanded={workspaceDropdownOpen}
              aria-label="Switch workspace"
              title={activeWorkspace?.name || 'Switch workspace'}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <WorkspaceAvatar
                  logoImage={activeWorkspace?.logoImage}
                  logoText={activeWorkspace?.logoText}
                  name={activeWorkspace?.name}
                />
                {!sidebarCollapsed && (
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#111114] dark:text-[#F5F5F7] truncate">
                      {activeWorkspace?.name || 'Loading...'}
                    </div>
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                      {activeWorkspace?.defaultCurrency || 'EUR'} ·{' '}
                      {activeWorkspace?.timezone || 'Europe/Athens'}
                    </div>
                  </div>
                )}
              </div>
              {!sidebarCollapsed && (
                <ChevronDown className="w-4 h-4 text-zinc-400 shrink-0" />
              )}
            </button>

            {workspaceDropdownOpen && (
              <div
                className={`absolute ${
                  sidebarCollapsed ? 'left-0 w-60' : 'left-0 right-0'
                } mt-1.5 rounded-xl liquid-glass-popover py-1.5 z-50`}
              >
                <div className="px-3 py-1 text-[10px] font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
                  Your Workspaces ({memberships.length})
                </div>
                {memberships.map((m) => {
                  const isCurrentWs = m.workspaceId === activeWorkspaceId;
                  return (
                    <button
                      key={m.workspaceId}
                      type="button"
                      onClick={async () => {
                        setWorkspaceDropdownOpen(false);
                        setSelectedClientId(null);
                        await selectWorkspace(m.workspaceId);
                      }}
                      className={`w-full px-3 py-2 text-xs text-left flex items-center justify-between hover:bg-zinc-100/80 dark:hover:bg-zinc-800/80 transition-colors ${
                        isCurrentWs
                          ? 'font-semibold text-[var(--yille-link)]'
                          : 'text-zinc-700 dark:text-zinc-300'
                      }`}
                    >
                      <span className="truncate">{m.workspaceName}</span>
                      <span className="text-[10px] text-zinc-500 dark:text-zinc-400 capitalize">
                        {m.role}
                      </span>
                    </button>
                  );
                })}
                {activeWorkspace && (
                  <div className="border-t border-[var(--border-subtle)] mt-1 pt-1 px-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setWorkspaceDropdownOpen(false);
                        navigateToSection('settings', 'workspace');
                      }}
                      className="w-full px-2.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100/70 dark:hover:bg-zinc-800/60 rounded-lg flex items-center gap-1.5"
                    >
                      <Settings className="w-3.5 h-3.5" />
                      <span>{isOwner ? 'Workspace settings & avatar' : 'Workspace settings'}</span>
                    </button>
                  </div>
                )}
                {clientMemberships.length > 0 && (
                  <div className="border-t border-[var(--border-subtle)] mt-1 pt-1 px-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setWorkspaceDropdownOpen(false);
                        switchSurface('client_portal');
                      }}
                      className="w-full px-2.5 py-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:bg-zinc-100/70 dark:hover:bg-zinc-800/60 rounded-lg flex items-center gap-1.5"
                    >
                      <Shield className="w-3.5 h-3.5" />
                      <span>Switch to Client Portal</span>
                    </button>
                  </div>
                )}
                {operatorStatus?.authorized && (
                  <div className="border-t border-[var(--border-subtle)] mt-1 pt-1 px-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setWorkspaceDropdownOpen(false);
                        setIssueStudioInviteModalOpen(true);
                      }}
                      className="w-full px-2.5 py-1.5 text-xs font-medium yille-link hover:bg-zinc-100/70 dark:hover:bg-zinc-800/60 rounded-lg flex items-center gap-1.5"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Issue Studio Invitation</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setWorkspaceDropdownOpen(false);
                        setStudioAccessModalOpen(true);
                      }}
                      className="w-full px-2.5 py-1.5 text-xs font-medium yille-link hover:bg-zinc-100/70 dark:hover:bg-zinc-800/60 rounded-lg flex items-center gap-1.5"
                    >
                      <Shield className="w-3.5 h-3.5" />
                      <span>Studio Access &amp; Waitlist</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* 3. Operational Navigation Links */}
        <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="Primary navigation">
          {OPERATIONAL_NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const isActive = activeSection === id;
            return (
              <button
                key={id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                title={sidebarCollapsed ? label : undefined}
                onClick={() => navigateToSection(id)}
                className={`w-full flex items-center ${
                  sidebarCollapsed ? 'justify-center px-2 py-2.5' : 'gap-3 pl-4 pr-3 py-2.5'
                } rounded-xl text-xs transition-all whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'liquid-glass-nav-selected'
                    : 'font-medium text-zinc-600 dark:text-zinc-400 hover:text-[#111114] dark:hover:text-[#F5F5F7] hover:bg-zinc-200/50 dark:hover:bg-zinc-800/55'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {!sidebarCollapsed && <span>{label}</span>}
              </button>
            );
          })}
        </nav>

        {/* 4. Settings at bottom of sidebar, above account controls, separated from operational nav */}
        <div className="px-3 pt-2 pb-2 border-t border-[var(--border-subtle)]">
          <button
            type="button"
            aria-current={activeSection === 'settings' ? 'page' : undefined}
            title={sidebarCollapsed ? SETTINGS_NAV_ITEM.label : undefined}
            onClick={() => navigateToSection('settings', 'workspace')}
            className={`w-full flex items-center ${
              sidebarCollapsed ? 'justify-center px-2 py-2.5' : 'gap-3 pl-4 pr-3 py-2.5'
            } rounded-xl text-xs transition-all whitespace-nowrap shrink-0 ${
              activeSection === 'settings'
                ? 'liquid-glass-nav-selected'
                : 'font-medium text-zinc-600 dark:text-zinc-400 hover:text-[#111114] dark:hover:text-[#F5F5F7] hover:bg-zinc-200/50 dark:hover:bg-zinc-800/55'
            }`}
          >
            <SETTINGS_NAV_ITEM.icon className="w-4 h-4 shrink-0" />
            {!sidebarCollapsed && <span>{SETTINGS_NAV_ITEM.label}</span>}
          </button>
        </div>

        {/* 5. Bottom User Menu, Help & Support, & Theme Selector */}
        <div className="p-3.5 border-t border-[var(--border-subtle)] space-y-3 relative" ref={helpMenuRef}>
          {!sidebarCollapsed && (
            <div className="flex items-center justify-between">
              <ThemeQuickSwitch
                themePreference={themePreference}
                onSelect={setThemePreference}
              />
            </div>
          )}
          <div
            className={`flex items-center ${
              sidebarCollapsed ? 'flex-col gap-1.5 justify-center' : 'justify-between gap-2'
            } pt-0.5`}
          >
            {!sidebarCollapsed && (
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#111114] dark:text-[#F5F5F7] truncate">
                  {actorName}
                </div>
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                  {user.email}
                </div>
              </div>
            )}
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setHelpMenuOpen((prev) => !prev)}
                title="Help & Support"
                aria-label="Help & Support"
                aria-expanded={helpMenuOpen}
                className="p-2 rounded-lg text-zinc-500 hover:text-[#111114] dark:hover:text-[#F5F5F7] hover:bg-zinc-200/60 dark:hover:bg-zinc-800 transition-colors"
              >
                <HelpCircle className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={logout}
                title="Sign out"
                aria-label="Sign out"
                className="p-2 rounded-lg text-zinc-500 hover:text-red-600 hover:bg-zinc-200/60 dark:hover:bg-zinc-800 transition-colors"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>

          {helpMenuOpen && (
            <div className="absolute bottom-full left-3 right-3 mb-2 rounded-xl liquid-glass-popover p-2 z-50 text-xs space-y-1 shadow-xl">
              <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                Help &amp; Support
              </div>
              <button
                type="button"
                onClick={() => {
                  setHelpMenuOpen(false);
                  navigateToPublicRoute('support');
                }}
                className="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-between text-zinc-700 dark:text-zinc-200"
              >
                <span>Support page</span>
                <ExternalLink className="w-3.5 h-3.5 text-zinc-400" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setHelpMenuOpen(false);
                  navigateToSection('settings', 'about');
                }}
                className="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-between text-zinc-700 dark:text-zinc-200"
              >
                <span>About Yillee</span>
                <span className="font-mono text-[11px] text-zinc-400 tabular-nums">v{APP_VERSION}</span>
              </button>
              <a
                href={`mailto:${OFFICIAL_SUPPORT_EMAIL}`}
                onClick={() => setHelpMenuOpen(false)}
                className="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-between text-zinc-700 dark:text-zinc-200"
              >
                <span>{OFFICIAL_SUPPORT_EMAIL}</span>
                <Mail className="w-3.5 h-3.5 text-zinc-400" />
              </a>
              <button
                type="button"
                onClick={() => {
                  copyAppDetailsToClipboard();
                  setHelpMenuOpen(false);
                }}
                className="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-between text-zinc-700 dark:text-zinc-200"
              >
                <span>{copiedAppDetails ? 'Copied app details' : 'Copy app details'}</span>
                <Copy className="w-3.5 h-3.5 text-zinc-400" />
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] liquid-glass-sidebar border-r border-[var(--border-subtle)] h-full flex flex-col z-10 p-4 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--border-subtle)]">
              <div className="flex items-center gap-2.5 min-w-0">
                <YilleWordmark
                  size="md"
                  onClick={() => {
                    navigateToSection('overview');
                    setMobileMenuOpen(false);
                  }}
                />
                {activeWorkspace?.name && (
                  <>
                    <span className="text-zinc-300 dark:text-zinc-700">/</span>
                    <span className="text-xs font-medium text-zinc-600 dark:text-zinc-300 truncate">
                      {activeWorkspace.name}
                    </span>
                  </>
                )}
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="p-2 rounded-lg text-zinc-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain space-y-4">
            {memberships.length > 1 && (
              <div className="space-y-1" role="group" aria-label="Switch workspace">
                <div className="px-1 text-[10px] font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
                  Your Workspaces ({memberships.length})
                </div>
                {memberships.map((m) => {
                  const isCurrentWs = m.workspaceId === activeWorkspaceId;
                  return (
                    <button
                      key={m.workspaceId}
                      type="button"
                      aria-current={isCurrentWs ? 'true' : undefined}
                      onClick={async () => {
                        setMobileMenuOpen(false);
                        setSelectedClientId(null);
                        await selectWorkspace(m.workspaceId);
                      }}
                      className={`w-full px-3 py-2.5 rounded-xl text-xs text-left flex items-center justify-between gap-2 hover:bg-zinc-200/50 dark:hover:bg-zinc-800/55 transition-colors ${
                        isCurrentWs
                          ? 'font-semibold text-[var(--yille-link)]'
                          : 'font-medium text-zinc-700 dark:text-zinc-300'
                      }`}
                    >
                      <span className="truncate">{m.workspaceName}</span>
                      <span className="text-[10px] text-zinc-500 dark:text-zinc-400 capitalize shrink-0">
                        {m.role}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
            <nav className="space-y-1" aria-label="Mobile operational navigation">
              {OPERATIONAL_NAV_ITEMS.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  aria-current={activeSection === id ? 'page' : undefined}
                  onClick={() => {
                    navigateToSection(id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 pl-4 pr-3 py-2.5 rounded-xl text-xs transition-all ${
                    activeSection === id
                      ? 'liquid-glass-nav-selected'
                      : 'font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/50 dark:hover:bg-zinc-800/55'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{label}</span>
                </button>
              ))}
            </nav>
            <div className="space-y-1 pt-3 border-t border-[var(--border-subtle)]">
              {clientMemberships.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    switchSurface('client_portal');
                  }}
                  className="w-full flex items-center gap-3 pl-4 pr-3 py-2.5 rounded-xl text-xs font-medium yille-link hover:bg-zinc-200/50 dark:hover:bg-zinc-800/55"
                >
                  <Shield className="w-4 h-4" />
                  <span>Switch to Client Portal</span>
                </button>
              )}
              {operatorStatus?.authorized && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      setIssueStudioInviteModalOpen(true);
                    }}
                    className="w-full flex items-center gap-3 pl-4 pr-3 py-2.5 rounded-xl text-xs font-medium yille-link hover:bg-zinc-200/50 dark:hover:bg-zinc-800/55"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Issue Studio Invitation</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      setStudioAccessModalOpen(true);
                    }}
                    className="w-full flex items-center gap-3 pl-4 pr-3 py-2.5 rounded-xl text-xs font-medium yille-link hover:bg-zinc-200/50 dark:hover:bg-zinc-800/55"
                  >
                    <Shield className="w-4 h-4" />
                    <span>Studio Access &amp; Waitlist</span>
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  navigateToPublicRoute('support');
                }}
                className="w-full flex items-center gap-3 pl-4 pr-3 py-2.5 rounded-xl text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/50 dark:hover:bg-zinc-800/55"
              >
                <HelpCircle className="w-4 h-4" />
                <span>Help &amp; Support</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  navigateToSection('settings', 'about');
                }}
                className="w-full flex items-center justify-between gap-3 pl-4 pr-3 py-2.5 rounded-xl text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/50 dark:hover:bg-zinc-800/55"
              >
                <span>About Yillee</span>
                <span className="font-mono text-[11px] text-zinc-400 tabular-nums">v{APP_VERSION}</span>
              </button>
            </div>
            </div>
            <div className="pt-2 border-t border-[var(--border-subtle)]">
              <button
                type="button"
                aria-current={activeSection === 'settings' ? 'page' : undefined}
                onClick={() => {
                  navigateToSection('settings', 'workspace');
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-3 pl-4 pr-3 py-2.5 rounded-xl text-xs transition-all ${
                  activeSection === 'settings'
                    ? 'liquid-glass-nav-selected'
                    : 'font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/50 dark:hover:bg-zinc-800/55'
                }`}
              >
                <SETTINGS_NAV_ITEM.icon className="w-4 h-4" />
                <span>{SETTINGS_NAV_ITEM.label}</span>
              </button>
            </div>
            <div className="pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between">
              <ThemeQuickSwitch
                themePreference={themePreference}
                onSelect={setThemePreference}
              />
              <button
                type="button"
                onClick={logout}
                className="text-xs text-red-600 font-medium px-2 py-1"
              >
                Sign out
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar Contract: Zone 1 (Breadcrumb) — Zone 2 (Workspace Search) — Zone 3 (1 Primary Action) */}
        <header className="yille-app-shell-chrome liquid-glass sticky top-0 z-20 border-b px-4 sm:px-8 py-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-x-3 gap-y-2.5 sm:gap-8">
          {/* Zone 1: Breadcrumb */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/60 dark:hover:bg-zinc-800"
              aria-label="Open navigation menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-sm whitespace-nowrap truncate">
              <span className="font-medium text-zinc-500 dark:text-zinc-400 hidden sm:inline">
                {activeWorkspace?.name || 'Workspace'}
              </span>
              <span className="text-zinc-300 dark:text-zinc-700 hidden sm:inline">/</span>
              <h1 className="font-semibold text-[#111114] dark:text-[#F5F5F7] font-display tracking-tight">
                {currentNavMeta.label}
              </h1>
            </div>
          </div>

          {/* Zone 2: Workspace-Scoped Search for Clients, Quotes, Projects, and Digital Assets */}
          <div className="relative order-last basis-full sm:order-none sm:basis-auto sm:flex-1 sm:max-w-md">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={globalSearchQuery}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
                onChange={(e) => setGlobalSearchQuery(e.target.value)}
                placeholder="Search clients, quotes, projects, or assets..."
                aria-label="Search workspace records"
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7] placeholder-zinc-400 focus:outline-none focus:border-[var(--yille-focus-ring)]"
              />
            </div>

            {searchFocused && globalSearchQuery.trim().length > 0 && (
              <div className="absolute left-0 right-0 mt-1.5 rounded-xl liquid-glass-popover p-2 z-50 text-xs space-y-2 max-h-80 overflow-y-auto">
                {searchResults.clients.length === 0 &&
                searchResults.quotes.length === 0 &&
                searchResults.projects.length === 0 &&
                searchResults.websites.length === 0 ? (
                  <div className="p-3 text-center text-zinc-500">
                    No matching records in {activeWorkspace?.name}
                  </div>
                ) : (
                  <>
                    {searchResults.clients.length > 0 && (
                      <div>
                        <div className="px-2 py-1 text-[10px] font-semibold text-zinc-400 uppercase">
                          Clients
                        </div>
                        {searchResults.clients.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onMouseDown={() => {
                              navigateToSection('clients');
                              setSelectedClientId(c.id);
                              setGlobalSearchQuery('');
                            }}
                            className="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-between"
                          >
                            <span className="font-medium text-[#111114] dark:text-[#F5F5F7]">
                              {c.name}
                            </span>
                            <span className="text-[11px] text-zinc-400">{c.contactName}</span>
                          </button>
                        ))}
                      </div>
                    )}
                    {searchResults.quotes.length > 0 && (
                      <div>
                        <div className="px-2 py-1 text-[10px] font-semibold text-zinc-400 uppercase">
                          Quotes
                        </div>
                        {searchResults.quotes.map((quo) => (
                          <button
                            key={quo.id}
                            type="button"
                            onMouseDown={() => {
                              navigateToSection('quotes');
                              setPreviewQuote(quo);
                              setGlobalSearchQuery('');
                            }}
                            className="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-between"
                          >
                            <span className="font-medium text-[#111114] dark:text-[#F5F5F7]">
                              {quo.quoteNumber} · {quo.title}
                            </span>
                            <span className="text-[11px] text-zinc-400 capitalize">
                              {quo.status}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                    {searchResults.projects.length > 0 && (
                      <div>
                        <div className="px-2 py-1 text-[10px] font-semibold text-zinc-400 uppercase">
                          Projects
                        </div>
                        {searchResults.projects.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onMouseDown={() => {
                              navigateToSection('projects');
                              setGlobalSearchQuery('');
                            }}
                            className="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-between"
                          >
                            <span className="font-medium text-[#111114] dark:text-[#F5F5F7]">
                              {p.name}
                            </span>
                            <span className="text-[11px] text-zinc-400 capitalize">
                              {p.status.replace(/_/g, ' ')}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                    {searchResults.websites.length > 0 && (
                      <div>
                        <div className="px-2 py-1 text-[10px] font-semibold text-zinc-400 uppercase">
                          Assets
                        </div>
                        {searchResults.websites.map((w) => (
                          <button
                            key={w.id}
                            type="button"
                            onMouseDown={() => {
                              navigateToSection('assets');
                              setGlobalSearchQuery('');
                            }}
                            className="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-between"
                          >
                            <span className="font-medium text-[#111114] dark:text-[#F5F5F7]">
                              {w.name}
                            </span>
                            <span className="text-[11px] font-mono yille-link">
                              {w.url || w.platform}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          {/* Zone 3: Top-right action (kept neutral on Overview so it does not compete with onboarding actions) */}
          <div className="flex items-center gap-2.5 shrink-0">
            <NotificationCenterBell
              notifications={portalNotifications}
              userUid={user.uid}
              loading={notificationsLoading}
              error={notificationsError}
              actionContext={{
                surface: 'studio',
                userUid: user.uid,
                workspaceId: activeWorkspaceId,
                isStudioMember: true,
                supportRequests,
                quotes,
                tasks,
                projects,
                charges,
                services,
              }}
              onRetry={retryNotifications}
              onMarkRead={markNotificationRead}
              onMarkGroupRead={markNotificationGroupRead}
              onMarkAllRead={markAllNotificationsRead}
              onSelectNotification={handleSelectStudioNotification}
              onOpenNotificationsPage={() => navigateToSection('notifications')}
              onOpenNotificationPreferences={() => navigateToSection('settings', 'account')}
            />

            {clientMemberships.length > 0 && (
              <button
                type="button"
                onClick={() => switchSurface('client_portal')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg yille-btn-secondary"
                title="Switch to Client Portal view"
              >
                <Shield className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                <span className="hidden sm:inline">Client Portal</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                if (activeSection === 'quotes') {
                  if (clients.length === 0) {
                    setClientModalState({ open: true });
                  } else {
                    setQuoteModalState({ open: true });
                  }
                } else if (activeSection === 'projects') {
                  setProjectModalState({ open: true });
                } else if (activeSection === 'assets') {
                  setWebsiteModalState({ open: true });
                } else if (activeSection === 'services') {
                  setServiceModalState({ open: true, sessionKey: Date.now() });
                } else if (activeSection === 'billing') {
                  setManualChargeModalState({ open: true });
                } else if (activeSection === 'tasks') {
                  setTaskModalState({ open: true });
                } else {
                  setClientModalState({ open: true });
                }
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 ${
                activeSection === 'overview' &&
                !activeWorkspace?.hasDemoData &&
                (clients.length === 0 || projects.length === 0 || services.length === 0)
                  ? 'yille-btn-secondary'
                  : 'yille-btn-primary'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>
                {activeSection === 'quotes'
                  ? 'New Quote'
                  : activeSection === 'projects'
                  ? 'New Project'
                  : activeSection === 'assets'
                  ? 'New Asset'
                  : activeSection === 'services'
                  ? 'New Service'
                  : activeSection === 'billing'
                  ? 'New Charge'
                  : activeSection === 'tasks'
                  ? 'New Task'
                  : activeSection === 'requests'
                  ? 'New Client'
                  : 'New Client'}
              </span>
            </button>
          </div>
        </header>

        {/* Action Toast & Error Banners */}
        <div className="max-w-7xl w-full mx-auto px-4 sm:px-8 pt-4 space-y-2">
          {error && (
            <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
              <button
                type="button"
                onClick={clearError}
                className="text-xs font-medium underline"
              >
                Dismiss
              </button>
            </div>
          )}

          {actionBanner && (
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-800 dark:text-emerald-200 flex items-center justify-between">
              <span>{actionBanner}</span>
              <button
                type="button"
                onClick={() => setActionBanner(null)}
                className="text-xs opacity-75 hover:opacity-100"
              >
                ×
              </button>
            </div>
          )}

          {/* Persisted Active Timer Banner (at most one active timer per user per workspace) */}
          <ActiveWorkspaceTimerBanner />
        </div>

        {/* Workspace Section Content */}
        <main className="max-w-7xl w-full mx-auto px-4 sm:px-8 py-6 flex-1">
          {!activeWorkspace ? (
            <LoadingSkeletonGrid />
          ) : (
            <>
              {activeSection === 'overview' && (
                <OverviewView
                  workspace={activeWorkspace}
                  isOwner={isOwner}
                  dataLoading={dataLoading}
                  overviewDependencies={overviewDependencies}
                  error={error}
                  clients={clients}
                  quotes={quotes}
                  projects={projects}
                  services={services}
                  charges={charges}
                  payments={payments}
                  suppliers={suppliers}
                  expenses={expenses}
                  expensePayments={expensePayments}
                  recurringExpenseSchedules={recurringExpenseSchedules}
                  tasks={tasks}
                  portalConfig={portalConfig}
                  checklistDismissed={Boolean(
                    profile?.dismissedSetupChecklists?.[activeWorkspace.id]
                  )}
                  onDismissChecklist={() => dismissSetupChecklist(activeWorkspace.id)}
                  onOpenBusinessDetails={() => navigateToSection('settings', 'workspace')}
                  onOpenNewQuote={() => setQuoteModalState({ open: true })}
                  onOpenPortalSettings={() => navigateToSection('settings', 'portal')}
                  onNavigate={(sec) => navigateToSection(sec)}
                  onNavigateToExpenses={() => navigateToSection('billing', undefined, 'expenses')}
                  onSelectClient={(cId) => {
                    navigateToSection('clients');
                    setSelectedClientId(cId);
                  }}
                  onOpenNewClient={() => setClientModalState({ open: true })}
                  onOpenNewProject={() => setProjectModalState({ open: true })}
                  onOpenNewService={() =>
                    setServiceModalState({ open: true, sessionKey: Date.now() })
                  }
                  onOpenNewCharge={() => setManualChargeModalState({ open: true })}
                  onOpenNewTask={() => setTaskModalState({ open: true })}
                  onOpenRenewService={(srv) => setRenewModalService(srv)}
                  onOpenRecordPayment={(chg) => setPaymentModalCharge(chg)}
                  onSeedDemoData={async () => {
                    await seedDemoWorkspaceData({
                      workspace: activeWorkspace,
                      actorUid: user.uid,
                      actorName,
                      existingClientCount: clients.length,
                    });
                    showToast('Loaded labeled Demo Data into workspace.');
                  }}
                  onClearDemoData={async () => {
                    await clearDemoWorkspaceData({
                      workspace: activeWorkspace,
                      actorUid: user.uid,
                      actorName,
                    });
                    showToast('Cleared all labeled demo records.');
                  }}
                />
              )}

              {activeSection === 'leads' && (
                <LeadsView
                  workspace={activeWorkspace}
                  notificationTarget={leadNotificationTarget}
                  leads={leads}
                  clients={clients}
                  loading={leadsLoading}
                  loadError={leadsError}
                  permissionDenied={leadsPermissionDenied}
                  onActivate={activateLeadsSubscription}
                  onRetry={retryLeadsSubscription}
                  onCreateManualLead={async (input, clientRequestId) => {
                    const created = await createManualLead(input, clientRequestId);
                    showToast(`Created manual lead for "${created.contactName}".`);
                    return created;
                  }}
                  onUpdateLeadDetails={async (lead, input) => {
                    await updateLeadDetails(lead, input);
                    showToast(`Updated lead details for "${input.contactName.trim()}".`);
                  }}
                  onUpdateLeadStatus={async (leadId, status, closedReason) => {
                    await updateLeadStatus(leadId, status, closedReason);
                    showToast(`Updated lead status to "${status}".`);
                  }}
                  onUpdateLeadNotes={async (leadId, notes) => {
                    await updateLeadNotes(leadId, notes);
                    showToast('Internal qualification notes saved.');
                  }}
                  onConvertLeadToClient={async (params) => {
                    const res = await convertLeadToClient(params);
                    showToast(`Converted lead to client "${res.targetClientName}".`);
                    return res;
                  }}
                  onSelectClient={(cId) => {
                    navigateToSection('clients');
                    setSelectedClientId(cId);
                  }}
                  onNavigateToQuotes={(cId) => {
                    navigateToSection('quotes');
                    if (cId) {
                      setQuoteModalState({ open: true, defaultClientId: cId });
                    }
                  }}
                />
              )}

              {activeSection === 'clients' && (
                <ClientsView
                  workspace={activeWorkspace}
                  clients={clients}
                  quotes={quotes}
                  projects={projects}
                  websites={websites}
                  services={services}
                  renewals={renewals}
                  charges={charges}
                  payments={payments}
                  tasks={tasks}
                  activities={activities}
                  selectedClientId={selectedClientId}
                  onSelectClient={setSelectedClientId}
                  onOpenNewClient={() => setClientModalState({ open: true })}
                  onOpenEditClient={(client) => setClientModalState({ open: true, client })}
                  onToggleArchiveClient={async (client) => {
                    const nextStatus = client.status === 'active' ? 'archived' : 'active';
                    await saveClientRecord({
                      workspaceId: activeWorkspace.id,
                      actorUid: user.uid,
                      actorName,
                      existingClient: client,
                      data: { ...client, status: nextStatus },
                    });
                    showToast(
                      `Client "${client.name}" ${
                        nextStatus === 'archived' ? 'archived' : 'restored'
                      }.`
                    );
                  }}
                  onOpenNewQuote={(clientId) =>
                    setQuoteModalState({ open: true, defaultClientId: clientId })
                  }
                  onOpenPreviewQuote={(quo) => setPreviewQuote(quo)}
                  onOpenNewProject={(clientId) =>
                    setProjectModalState({ open: true, defaultClientId: clientId })
                  }
                  onOpenNewWebsite={(clientId) =>
                    setWebsiteModalState({ open: true, defaultClientId: clientId })
                  }
                  onOpenNewService={(clientId, websiteId) =>
                    setServiceModalState({
                      open: true,
                      sessionKey: Date.now(),
                      defaultClientId: clientId,
                      defaultWebsiteId: websiteId,
                    })
                  }
                  onOpenEditService={(service) =>
                    setServiceModalState({
                      open: true,
                      sessionKey: Date.now(),
                      service,
                    })
                  }
                  onOpenCreateServiceCharge={(service, activateOnConfirm) =>
                    setServiceChargeModalState({ service, activateOnConfirm })
                  }
                  onOpenNewCharge={(clientId) =>
                    setManualChargeModalState({ open: true, defaultClientId: clientId })
                  }
                  onOpenNewTask={(clientId) =>
                    setTaskModalState({ open: true, defaultClientId: clientId })
                  }
                  onOpenRenewService={(srv) => setRenewModalService(srv)}
                  onOpenRecordPayment={(chg) => setPaymentModalCharge(chg)}
                  onInspectCharge={(chargeId) => {
                    setFocusedChargeId(chargeId);
                    navigateToSection('billing', undefined, 'charges');
                  }}
                  onInspectService={(serviceId) => {
                    setFocusedServiceId(serviceId);
                    navigateToSection('services');
                  }}
                />
              )}

              {activeSection === 'quotes' && (
                <QuotesAndTemplatesView
                  workspace={activeWorkspace}
                  clients={clients}
                  quotes={quotes}
                  packageTemplates={packageTemplates}
                  serviceCatalogItems={serviceCatalogItems}
                  projects={projects}
                  services={services}
                  charges={charges}
                  workspaceMembers={workspaceMembers}
                  quoteCommunications={quoteCommunications}
                  tasks={tasks}
                  currentUserUid={user.uid}
                  onOpenNewClient={() => setClientModalState({ open: true })}
                  onSelectClient={(cId) => {
                    navigateToSection('clients');
                    setSelectedClientId(cId);
                  }}
                  onNavigateToSection={(sec) => navigateToSection(sec)}
                  onOpenChangeRequest={(changeRequestId) => {
                    setFocusedRequestId(changeRequestId);
                    navigateToSection('requests');
                  }}
                  onOpenNewQuote={() => setQuoteModalState({ open: true })}
                  onOpenEditQuote={(quote) => setQuoteModalState({ open: true, quote })}
                  onOpenPreviewQuote={(quote) => setPreviewQuote(quote)}
                  onMarkQuoteSent={async (quote) => {
                    const client = clients.find((c) => c.id === quote.clientId);
                    if (!client) throw new Error('Client record not found');
                    const sent = await markQuoteAsSentRecord({
                      quote,
                      workspace: activeWorkspace,
                      client,
                      actorUid: user.uid,
                      actorName,
                    });
                    showToast(`Marked quote ${sent.quoteNumber} as sent (snapshot frozen).`);
                  }}
                  onRecordQuoteDecision={async (quote, data) => {
                    const updated = await recordQuoteDecisionRecord({
                      quote,
                      decision: data.decision,
                      actorUid: user.uid,
                      actorName,
                      decisionDateISO: data.decisionDateISO,
                      decisionReference: data.decisionReference,
                      declineReasonCategory: data.declineReasonCategory || undefined,
                      declineReasonNotes: data.declineReasonNotes || undefined,
                      workspaceTimezone: activeWorkspace.timezone,
                      existingNotifications: portalNotifications,
                    });
                    showToast(
                      `Recorded ${updated.status} decision for ${updated.quoteNumber}.`
                    );
                  }}
                  onCreateQuoteRevision={async (quote) => {
                    const rev = await createQuoteRevisionRecord({
                      sourceQuote: quote,
                      actorUid: user.uid,
                      actorName,
                    });
                    showToast(
                      `Created ${rev.quoteNumber} (Rev ${rev.revisionNumber}) draft.`
                    );
                    return rev;
                  }}
                  onDuplicateQuote={async (quote) => {
                    const dup = await duplicateQuoteAsDraftRecord({
                      sourceQuote: quote,
                      existingQuotes: quotes,
                      actorUid: user.uid,
                      actorName,
                    });
                    showToast(`Duplicated as new draft ${dup.quoteNumber}.`);
                    return dup;
                  }}
                  onDeleteDraftQuote={async (quote) => {
                    await deleteDraftQuoteRecord({
                      quote,
                      actorUid: user.uid,
                      actorName,
                    });
                    showToast(`Deleted draft quote ${quote.quoteNumber}.`);
                  }}
                  onConvertAcceptedQuote={async (quote, params) => {
                    const client = clients.find((c) => c.id === quote.clientId);
                    if (!client) throw new Error('Client record not found');
                    const result = await executeQuoteConversionRecord({
                      quote,
                      client,
                      actorUid: user.uid,
                      actorName,
                      existingProjects: projects,
                      existingServices: services,
                      existingCharges: charges,
                      ...params,
                    });
                    showToast(
                      `Converted ${quote.quoteNumber} (${result.createdServices.length} service(s)${
                        result.createdProject ? `, project "${result.createdProject.name}"` : ''
                      }).`
                    );
                  }}
                  onUpdateQuoteInternalNotes={async (quote, notes) => {
                    await updateQuoteInternalNotesRecord({
                      quote,
                      internalNotes: notes,
                      actorUid: user.uid,
                    });
                    showToast(`Updated internal notes for ${quote.quoteNumber}.`);
                  }}
                  onUpdateQuoteFollowUp={async (quote, params) => {
                    const client = clients.find((c) => c.id === quote.clientId);
                    await updateQuoteFollowUpRecord({
                      quote,
                      action: params.action,
                      responsibleMemberUid: params.responsibleMemberUid,
                      nextFollowUpDate: params.nextFollowUpDate,
                      nextActionNote: params.nextActionNote,
                      workspaceMembers,
                      workspaceTimezone: activeWorkspace.timezone,
                      clientName:
                        quote.clientSnapshot?.name || client?.name || 'Client',
                      existingTasks: tasks,
                      existingNotifications: portalNotifications,
                      actorUid: user.uid,
                      actorName,
                    });
                    showToast(`Updated follow-up for ${quote.quoteNumber}.`);
                  }}
                  onRecordQuoteCommunication={async (quote, params) => {
                    const client = clients.find((c) => c.id === quote.clientId);
                    await recordQuoteCommunicationRecord({
                      quote,
                      contactedAt: params.contactedAt,
                      channel: params.channel,
                      summary: params.summary,
                      outcome: params.outcome,
                      nextFollowUpDecision: params.nextFollowUpDecision,
                      rescheduledFollowUpDate: params.rescheduledFollowUpDate,
                      nextActionNote: params.nextActionNote,
                      existingLogs: quoteCommunications,
                      clientName:
                        quote.clientSnapshot?.name || client?.name || 'Client',
                      existingTasks: tasks,
                      workspaceTimezone: activeWorkspace.timezone,
                      existingNotifications: portalNotifications,
                      actorUid: user.uid,
                      actorName,
                    });
                    showToast(`Logged manual ${params.channel} contact for ${quote.quoteNumber}.`);
                  }}
                  onCreateOrUpdateFollowUpTask={async (quote) => {
                    const client = clients.find((c) => c.id === quote.clientId);
                    const result = await createOrUpdateQuoteFollowUpTaskRecord({
                      quote,
                      client,
                      existingTasks: tasks,
                      workspaceTimezone: activeWorkspace.timezone,
                      actorUid: user.uid,
                      actorName,
                    });
                    showToast(
                      result.mode === 'update_existing'
                        ? `Updated follow-up task for ${quote.quoteNumber}.`
                        : `Created follow-up task for ${quote.quoteNumber}.`
                    );
                    return result;
                  }}
                  onUpdateQuoteDeclineReason={async (quote, params) => {
                    await updateQuoteDeclineReasonRecord({
                      quote,
                      declineReasonCategory: params.declineReasonCategory,
                      declineReasonNotes: params.declineReasonNotes,
                      actorUid: user.uid,
                      actorName,
                    });
                    showToast(`Updated decline reason for ${quote.quoteNumber}.`);
                  }}
                  onSavePackageTemplate={async (data) => {
                    const saved = await savePackageTemplateRecord({
                      workspaceId: activeWorkspace.id,
                      actorUid: user.uid,
                      actorName,
                      ...data,
                    });
                    showToast(`Saved package template "${saved.name}".`);
                    return saved;
                  }}
                  onUseTemplateInNewQuote={(template) => {
                    setQuoteModalState({
                      open: true,
                      initialTemplate: template,
                    });
                  }}
                />
              )}

              {activeSection === 'projects' && (
                <ProjectsView
                  workspace={activeWorkspace}
                  clients={clients}
                  projects={projects}
                  websites={websites}
                  charges={charges}
                  services={services}
                  onOpenNewProject={() => setProjectModalState({ open: true })}
                  onOpenEditProject={(project) => setProjectModalState({ open: true, project })}
                  onToggleChecklistItem={async (project, itemId) => {
                    const updatedChecklist = project.checklist.map((item) =>
                      item.id === itemId ? { ...item, completed: !item.completed } : item
                    );
                    await saveProjectRecord({
                      workspaceId: activeWorkspace.id,
                      actorUid: user.uid,
                      actorName,
                      existingProject: project,
                      data: { ...project, checklist: updatedChecklist },
                    });
                  }}
                  onCreateInitialCharge={async (project) => {
                    const today = getTodayISO();
                    await createInitialProjectChargeRecord({
                      project,
                      existingCharges: charges,
                      actorUid: user.uid,
                      actorName,
                      issueDateISO: today,
                      dueDateISO: project.targetDate || today,
                    });
                    showToast(`Created initial one-time charge for "${project.name}".`);
                  }}
                  onChangeProjectStatus={handleProjectStatusChange}
                  onSelectClient={(cId) => {
                    navigateToSection('clients');
                    setSelectedClientId(cId);
                  }}
                  onCreateChangeRequestForProject={(projectId) => {
                    setPendingChangeRequestProjectId(projectId);
                    navigateToSection('requests');
                  }}
                  onOpenSupportRequest={(requestId) => {
                    setFocusedRequestId(requestId);
                    navigateToSection('requests');
                  }}
                  onOpenLogTime={(prefill) =>
                    setTimeEntryModalState({
                      open: true,
                      editingEntry: null,
                      defaultClientId: prefill.clientId,
                      defaultProjectId: prefill.projectId,
                      defaultTaskId: prefill.taskId,
                      defaultRequestId: prefill.requestId,
                      defaultChangeRequestId: prefill.changeRequestId,
                      defaultServiceId: prefill.serviceId,
                    })
                  }
                  onEditTimeEntry={(entry) =>
                    setTimeEntryModalState({
                      open: true,
                      editingEntry: entry,
                    })
                  }
                />
              )}

              {activeSection === 'assets' && (
                <WebsitesView
                  clients={clients}
                  websites={websites}
                  projects={projects}
                  services={services}
                  expenses={expenses}
                  recurringExpenseSchedules={recurringExpenseSchedules}
                  onOpenNewWebsite={() => setWebsiteModalState({ open: true })}
                  onOpenEditWebsite={(website) => setWebsiteModalState({ open: true, website })}
                  onOpenNewServiceForAsset={(clientId, websiteId) =>
                    setServiceModalState({
                      open: true,
                      sessionKey: Date.now(),
                      defaultClientId: clientId,
                      defaultWebsiteId: websiteId,
                    })
                  }
                  onSelectClient={(cId) => {
                    navigateToSection('clients');
                    setSelectedClientId(cId);
                  }}
                />
              )}

              {activeSection === 'services' && (
                <ServicesAndRenewalsView
                  workspace={activeWorkspace}
                  clients={clients}
                  websites={websites}
                  projects={projects}
                  services={services}
                  serviceCatalogItems={serviceCatalogItems}
                  renewals={renewals}
                  charges={charges}
                  expenses={expenses}
                  recurringExpenseSchedules={recurringExpenseSchedules}
                  focusedServiceId={focusedServiceId}
                  onClearFocusedService={() => setFocusedServiceId(null)}
                  onOpenNewService={(options) =>
                    setServiceModalState({
                      open: true,
                      sessionKey: Date.now(),
                      defaultBillingType: options?.defaultBillingType,
                      catalogItemPrefill: options?.catalogItem,
                    })
                  }
                  onOpenNewCatalogItem={(defaultBillingType) =>
                    setCatalogModalState({ open: true, defaultBillingType })
                  }
                  onOpenEditCatalogItem={(item) =>
                    setCatalogModalState({ open: true, initialItem: item })
                  }
                  onArchiveCatalogItem={async (item, nextStatus) => {
                    await archiveServiceCatalogItemRecord({
                      item,
                      nextStatus,
                      actorUid: user.uid,
                      actorName,
                    });
                    showToast(
                      `Catalog item "${item.name}" ${
                        nextStatus === 'archived' ? 'archived' : 'restored'
                      }.`
                    );
                  }}
                  onUseCatalogItemForService={(item) =>
                    setServiceModalState({
                      open: true,
                      sessionKey: Date.now(),
                      defaultBillingType: item.billingType,
                      catalogItemPrefill: item,
                    })
                  }
                  onOpenNewClient={() => setClientModalState({ open: true })}
                  onOpenEditService={(service) =>
                    setServiceModalState({ open: true, sessionKey: Date.now(), service })
                  }
                  onOpenRenewService={(service) => setRenewModalService(service)}
                  onOpenCreateServiceCharge={(service, activateOnConfirm) =>
                    setServiceChargeModalState({ service, activateOnConfirm })
                  }
                  onOpenRecordPayment={(chg) => setPaymentModalCharge(chg)}
                  onSelectClient={(cId) => {
                    navigateToSection('clients');
                    setSelectedClientId(cId);
                  }}
                  onInspectCharge={(chargeId) => {
                    setFocusedChargeId(chargeId);
                    navigateToSection('billing', undefined, 'charges');
                  }}
                  onInspectProject={() => navigateToSection('projects')}
                  onOpenLogTime={(prefill) =>
                    setTimeEntryModalState({
                      open: true,
                      editingEntry: null,
                      defaultClientId: prefill.clientId,
                      defaultProjectId: prefill.projectId,
                      defaultTaskId: prefill.taskId,
                      defaultRequestId: prefill.requestId,
                      defaultChangeRequestId: prefill.changeRequestId,
                      defaultServiceId: prefill.serviceId,
                      defaultServicePeriodKey: prefill.servicePeriodKey,
                    })
                  }
                  onEditTimeEntry={(entry) =>
                    setTimeEntryModalState({
                      open: true,
                      editingEntry: entry,
                    })
                  }
                />
              )}

              {activeSection === 'billing' && (
                <ChargesAndPaymentsView
                  workspace={activeWorkspace}
                  clients={clients}
                  websites={websites}
                  projects={projects}
                  quotes={quotes}
                  services={services}
                  charges={charges}
                  payments={payments}
                  suppliers={suppliers}
                  expenses={expenses}
                  expensePayments={expensePayments}
                  recurringExpenseSchedules={recurringExpenseSchedules}
                  initialBillingTab={billingTab}
                  focusedChargeId={focusedChargeId}
                  onClearFocusedCharge={() => setFocusedChargeId(null)}
                  onOpenNewCharge={() => setManualChargeModalState({ open: true })}
                  onOpenRecordPayment={(chg) => setPaymentModalCharge(chg)}
                  onVoidCharge={async (chg, reason) => {
                    await voidChargeRecord({
                      charge: chg,
                      actorUid: user.uid,
                      actorName,
                      voidReason: reason,
                    });
                    showToast(`Voided charge "${chg.description}".`);
                  }}
                  onSelectClient={(cId) => {
                    navigateToSection('clients');
                    setSelectedClientId(cId);
                  }}
                  onInspectService={(serviceId) => {
                    setFocusedServiceId(serviceId);
                    navigateToSection('services');
                  }}
                  onInspectProject={() => navigateToSection('projects')}
                  onInspectQuote={(quoteId) => {
                    const targetQuote = quotes.find((q) => q.id === quoteId);
                    navigateToSection('quotes');
                    if (targetQuote) setPreviewQuote(targetQuote);
                  }}
                  onSaveSupplier={async (data, existingSupplier) => {
                    const saved = await saveSupplierRecord({
                      workspaceId: activeWorkspace.id,
                      actorUid: user.uid,
                      actorName,
                      existingSupplier,
                      data,
                    });
                    showToast(`Saved supplier "${saved.name}".`);
                  }}
                  onArchiveSupplier={async (supplier, nextStatus) => {
                    await archiveSupplierRecord({
                      supplier,
                      nextStatus,
                      actorUid: user.uid,
                      actorName,
                    });
                    showToast(
                      `Supplier "${supplier.name}" ${
                        nextStatus === 'archived' ? 'archived' : 'restored'
                      }.`
                    );
                  }}
                  onSaveExpense={async (data, existingExpense) => {
                    const saved = await saveExpenseRecord({
                      workspaceId: activeWorkspace.id,
                      actorUid: user.uid,
                      actorName,
                      suppliers,
                      websites,
                      services,
                      existingExpense,
                      data,
                    });
                    showToast(`Saved expense "${saved.description}".`);
                  }}
                  onVoidExpense={async (expense, reason) => {
                    await voidExpenseRecord({
                      expense,
                      reason,
                      actorUid: user.uid,
                      actorName,
                    });
                    showToast(`Voided expense "${expense.description}".`);
                  }}
                  onRecordSupplierPayment={async (expense, supplierName, data) => {
                    await recordSupplierPaymentForExpense({
                      expense,
                      supplierName,
                      actorUid: user.uid,
                      actorName,
                      ...data,
                    });
                    showToast(`Recorded supplier payment for "${expense.description}".`);
                  }}
                  onSaveRecurringExpenseSchedule={async (data, existingSchedule) => {
                    const saved = await saveRecurringExpenseScheduleRecord({
                      workspaceId: activeWorkspace.id,
                      actorUid: user.uid,
                      actorName,
                      suppliers,
                      websites,
                      services,
                      existingSchedule,
                      data,
                    });
                    showToast(`Saved recurring schedule "${saved.description}".`);
                  }}
                  onCreateExpenseFromSchedule={async (schedule, supplierName, params) => {
                    const res = await createExpenseFromScheduleRecord({
                      schedule,
                      supplierName,
                      existingExpenses: expenses,
                      actorUid: user.uid,
                      actorName,
                      ...params,
                    });
                    showToast(
                      res.alreadyExists
                        ? `Expense for this period already exists ("${res.expenseRecord.description}").`
                        : `Created expense "${res.expenseRecord.description}" from schedule "${schedule.description}".`
                    );
                  }}
                />
              )}

              {activeSection === 'tasks' && (
                <TasksView
                  workspace={activeWorkspace}
                  clients={clients}
                  projects={projects}
                  websites={websites}
                  services={services}
                  tasks={tasks}
                  onOpenNewTask={() => setTaskModalState({ open: true })}
                  onOpenEditTask={(task) => setTaskModalState({ open: true, task })}
                  onUpdateTaskStatus={async (task, status: TaskStatus) => {
                    await saveTaskRecord({
                      workspaceId: activeWorkspace.id,
                      actorUid: user.uid,
                      actorName,
                      existingTask: task,
                      data: { ...task, status },
                    });
                  }}
                  onCreateChargeFromBillableTask={(task) => {
                    setManualChargeModalState({
                      open: true,
                      defaultClientId: task.clientId,
                      prefillDescription: `${task.title} (${task.timeSpentMinutes} mins billable support)`,
                    });
                  }}
                  onOpenLogTime={(prefill) =>
                    setTimeEntryModalState({
                      open: true,
                      editingEntry: null,
                      defaultClientId: prefill.clientId,
                      defaultProjectId: prefill.projectId,
                      defaultTaskId: prefill.taskId,
                      defaultRequestId: prefill.requestId,
                      defaultChangeRequestId: prefill.changeRequestId,
                      defaultServiceId: prefill.serviceId,
                    })
                  }
                />
              )}

              {activeSection === 'requests' && (
                <SupportRequestsView
                  initialSelectedRequestId={focusedRequestId}
                  initialNewChangeRequestProjectId={pendingChangeRequestProjectId}
                  onClearInitialSelection={() => {
                    setFocusedRequestId(null);
                    setPendingChangeRequestProjectId(null);
                  }}
                  onNavigateToQuotes={() => navigateToSection('quotes')}
                  onNavigateToTasks={() => navigateToSection('tasks')}
                  onNavigateToProjects={() => navigateToSection('projects')}
                  onNavigateToBilling={(chargeId) => {
                    if (chargeId) setFocusedChargeId(chargeId);
                    navigateToSection('billing', undefined, 'charges');
                  }}
                  onOpenLogTime={(prefill) =>
                    setTimeEntryModalState({
                      open: true,
                      editingEntry: null,
                      defaultClientId: prefill.clientId,
                      defaultProjectId: prefill.projectId,
                      defaultTaskId: prefill.taskId,
                      defaultRequestId: prefill.requestId,
                      defaultChangeRequestId: prefill.changeRequestId,
                      defaultServiceId: prefill.serviceId,
                    })
                  }
                  onEditTimeEntry={(entry) =>
                    setTimeEntryModalState({
                      open: true,
                      editingEntry: entry,
                    })
                  }
                />
              )}

              {activeSection === 'notifications' && (
                <NotificationsPageView
                  notifications={portalNotifications}
                  userUid={user.uid}
                  surface="studio"
                  loading={notificationsLoading}
                  error={notificationsError}
                  actionContext={{
                    surface: 'studio',
                    userUid: user.uid,
                    workspaceId: activeWorkspaceId,
                    isStudioMember: true,
                    supportRequests,
                    quotes,
                    tasks,
                    projects,
                    charges,
                    services,
                  }}
                  notificationPreferences={notificationPreferences}
                  userNotificationPreferences={profile?.notificationPreferences || null}
                  onUpdateNotificationPreference={updateNotificationPreference}
                  onOpenNotificationPreferences={() => navigateToSection('settings', 'account')}
                  onRetry={retryNotifications}
                  onMarkRead={markNotificationRead}
                  onMarkGroupRead={markNotificationGroupRead}
                  onMarkAllRead={markAllNotificationsRead}
                  onSelectNotification={handleSelectStudioNotification}
                />
              )}

              {activeSection === 'settings' && (
                <SettingsView
                  workspace={activeWorkspace}
                  isOwner={isOwner}
                  currentUserId={user.uid}
                  workspaceMembers={workspaceMembers}
                  entitlement={entitlement}
                  themePreference={themePreference}
                  reducedTransparency={reducedTransparency}
                  onSetThemePreference={setThemePreference}
                  onSetReducedTransparency={setReducedTransparency}
                  onUpdateWorkspace={async (updates) => {
                    await updateWorkspaceSettings({
                      workspace: activeWorkspace,
                      actorUid: user.uid,
                      actorName,
                      updates,
                    });
                    showToast('Workspace settings updated.');
                  }}
                  onUpdateWorkspaceLogo={async (logoImage) => {
                    await updateWorkspaceLogoImage({
                      workspace: activeWorkspace,
                      actorUid: user.uid,
                      actorName,
                      logoImage,
                    });
                    showToast(logoImage ? 'Workspace avatar updated.' : 'Workspace avatar removed.');
                  }}
                  onAddMember={async (data) => {
                    await addWorkspaceMemberRecord({
                      workspace: activeWorkspace,
                      actorUid: user.uid,
                      actorName,
                      ...data,
                    });
                    showToast(`Added ${data.displayName} to ${activeWorkspace.name}.`);
                  }}
                  onUpdateMemberRole={async (member, newRole) => {
                    await updateWorkspaceMemberRole({
                      workspace: activeWorkspace,
                      actorUid: user.uid,
                      actorName,
                      member,
                      newRole,
                    });
                    showToast(`Updated ${member.displayName} role to ${newRole}.`);
                  }}
                  onRemoveMember={async (member) => {
                    await removeWorkspaceMemberRecord({
                      workspaceId: activeWorkspace.id,
                      actorUid: user.uid,
                      actorName,
                      member,
                    });
                    showToast(`Removed ${member.displayName} from workspace.`);
                  }}
                  onOpenCreateWorkspace={() => setIssueStudioInviteModalOpen(true)}
                  operatorStatus={operatorStatus}
                  clients={clients}
                  projects={projects}
                  websites={websites}
                  services={services}
                  renewals={renewals}
                  charges={charges}
                  payments={payments}
                  suppliers={suppliers}
                  expenses={expenses}
                  tasks={tasks}
                  activities={activities}
                  activeSettingsTab={settingsTab}
                  onChangeSettingsTab={(tab) => navigateToSection('settings', tab)}
                  onNavigatePublic={navigateToPublicRoute}
                  portalConfig={portalConfig}
                  onSavePortalConfig={async (cfg) => {
                    await saveWorkspacePortalConfigRecord(db, activeWorkspace.id, cfg);
                    showToast('Client Portal settings updated.');
                  }}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Modals */}
      <TimeEntryModal
        open={timeEntryModalState.open}
        onClose={() => setTimeEntryModalState({ open: false })}
        editingEntry={timeEntryModalState.editingEntry}
        defaultClientId={timeEntryModalState.defaultClientId}
        defaultProjectId={timeEntryModalState.defaultProjectId}
        defaultTaskId={timeEntryModalState.defaultTaskId}
        defaultRequestId={timeEntryModalState.defaultRequestId}
        defaultChangeRequestId={timeEntryModalState.defaultChangeRequestId}
        defaultServiceId={timeEntryModalState.defaultServiceId}
        defaultServicePeriodKey={timeEntryModalState.defaultServicePeriodKey}
      />

      {issueStudioInviteModalOpen && (
        <IssueStudioInvitationModal
          user={user}
          onClose={() => setIssueStudioInviteModalOpen(false)}
        />
      )}

      {studioAccessModalOpen && operatorStatus?.authorized && (
        <StudioAccessAdminModal user={user} onClose={() => setStudioAccessModalOpen(false)} />
      )}

      {clientModalState.open && activeWorkspace && (
        <ClientModal
          initialClient={clientModalState.client}
          onClose={() => setClientModalState({ open: false })}
          onSubmit={async (data) => {
            const saved = await saveClientRecord({
              workspaceId: activeWorkspace.id,
              actorUid: user.uid,
              actorName,
              existingClient: clientModalState.client,
              data,
            });
            showToast(`Saved client "${saved.name}".`);
          }}
        />
      )}

      {quoteModalState.open && activeWorkspace && (
        <QuoteEditorModal
          workspace={activeWorkspace}
          clients={clients}
          packageTemplates={packageTemplates}
          serviceCatalogItems={serviceCatalogItems}
          initialQuote={quoteModalState.quote}
          defaultClientId={quoteModalState.defaultClientId}
          initialTemplate={quoteModalState.initialTemplate}
          onClose={() => setQuoteModalState({ open: false })}
          onSaveDraft={async (data) => {
            const saved = await saveQuoteDraftRecord({
              workspaceId: activeWorkspace.id,
              actorUid: user.uid,
              actorName,
              existingQuotes: quotes,
              ...data,
            });
            showToast(`Saved quote draft ${saved.quoteNumber}.`);
            return saved;
          }}
        />
      )}

      {previewQuote && activeWorkspace && (
        <QuotePreviewModal
          quote={quotes.find((q) => q.id === previewQuote.id) || previewQuote}
          workspace={activeWorkspace}
          client={clients.find((c) => c.id === previewQuote.clientId)}
          onClose={() => setPreviewQuote(null)}
        />
      )}

      {projectModalState.open && activeWorkspace && (
        <ProjectModal
          initialProject={projectModalState.project}
          clients={clients}
          websites={websites}
          defaultCurrency={activeWorkspace.defaultCurrency}
          defaultClientId={projectModalState.defaultClientId}
          onClose={() => setProjectModalState({ open: false })}
          onSubmit={async (data) => {
            const saved = await saveProjectRecord({
              workspaceId: activeWorkspace.id,
              actorUid: user.uid,
              actorName,
              existingProject: projectModalState.project,
              data,
            });
            showToast(`Saved project "${saved.name}".`);
          }}
        />
      )}

      {websiteModalState.open && activeWorkspace && (
        <WebsiteModal
          initialWebsite={websiteModalState.website}
          clients={clients}
          defaultClientId={websiteModalState.defaultClientId}
          onClose={() => setWebsiteModalState({ open: false })}
          onSubmit={async (data) => {
            const saved = await saveWebsiteRecord({
              workspaceId: activeWorkspace.id,
              actorUid: user.uid,
              actorName,
              existingWebsite: websiteModalState.website,
              data,
            });
            showToast(`Saved digital asset "${saved.name}".`);
          }}
        />
      )}

      {serviceModalState.open && activeWorkspace && (
        <ServiceModal
          key={`${serviceModalState.service?.id || 'new'}_${serviceModalState.defaultClientId || 'none'}_${serviceModalState.defaultWebsiteId || 'none'}_${serviceModalState.defaultBillingType || 'none'}_${serviceModalState.catalogItemPrefill?.id || 'none'}_${serviceModalState.sessionKey || 0}`}
          initialService={serviceModalState.service}
          clients={clients}
          websites={websites}
          projects={projects}
          serviceCatalogItems={serviceCatalogItems}
          quotes={quotes}
          packageTemplates={packageTemplates}
          existingCharges={charges}
          existingRenewals={renewals}
          workspaceId={activeWorkspace.id}
          workspaceTimezone={activeWorkspace.timezone}
          workspaceDateFormat={activeWorkspace.dateFormat}
          defaultCurrency={activeWorkspace.defaultCurrency}
          defaultClientId={serviceModalState.defaultClientId}
          defaultWebsiteId={serviceModalState.defaultWebsiteId}
          defaultProjectId={serviceModalState.defaultProjectId}
          defaultBillingType={serviceModalState.defaultBillingType}
          catalogItemPrefill={serviceModalState.catalogItemPrefill}
          onOpenNewClient={() => setClientModalState({ open: true })}
          onClose={() => setServiceModalState({ open: false })}
          onSubmit={async (data, options) => {
            const saved = await saveServiceRecord({
              workspaceId: activeWorkspace.id,
              actorUid: user.uid,
              actorName,
              existingService: serviceModalState.service,
              idempotencyServiceId: options?.idempotencyServiceId,
              data,
            });
            showToast(`Saved service "${saved.name}".`);
          }}
        />
      )}

      {catalogModalState.open && activeWorkspace && (
        <ServiceCatalogItemModal
          initialItem={catalogModalState.initialItem}
          defaultCurrency={activeWorkspace.defaultCurrency}
          defaultBillingType={catalogModalState.defaultBillingType}
          onClose={() => setCatalogModalState({ open: false })}
          onSubmit={async (data) => {
            const saved = await saveServiceCatalogItemRecord({
              workspaceId: activeWorkspace.id,
              actorUid: user.uid,
              actorName,
              existingItem: catalogModalState.initialItem,
              data,
            });
            showToast(`Saved catalog item "${saved.name}".`);
          }}
        />
      )}

      {serviceChargeModalState && activeWorkspace && (() => {
        const targetService =
          services.find((s) => s.id === serviceChargeModalState.service.id) ||
          serviceChargeModalState.service;
        const targetClient: Client =
          clients.find((c) => c.id === targetService.clientId) || {
            id: targetService.clientId,
            workspaceId: activeWorkspace.id,
            name: 'Client',
            contactName: '',
            email: '',
            phone: '',
            billingAddress: '',
            taxId: '',
            status: 'active',
            notes: '',
            isDemo: false,
            createdBy: user.uid,
            createdAt: '',
            updatedAt: '',
          };
        return (
          <CreateServiceChargeModal
            service={targetService}
            client={targetClient}
            existingCharges={charges}
            existingRenewals={renewals}
            activateRecurringOnConfirm={serviceChargeModalState.activateOnConfirm}
            onClose={() => setServiceChargeModalState(null)}
            onCreateCharge={async ({
              issueDateISO,
              dueDateISO,
              description,
              externalInvoiceRef,
            }) => {
              const isOneTime = (targetService.billingType ?? 'recurring') === 'one_time';
              if (isOneTime) {
                const createdCharge = await createOneTimeServiceChargeRecord({
                  service: targetService,
                  existingCharges: charges,
                  actorUid: user.uid,
                  actorName,
                  issueDateISO,
                  dueDateISO,
                  description,
                  externalInvoiceRef,
                });
                showToast(
                  `Created charge "${createdCharge.description}" for "${targetService.name}".`
                );
              } else {
                const res = await billRecurringServiceCurrentPeriodRecord({
                  service: targetService,
                  existingCharges: charges,
                  existingRenewals: renewals,
                  actorUid: user.uid,
                  actorName,
                  issueDateISO,
                  dueDateISO,
                  description,
                  externalInvoiceRef,
                });
                showToast(
                  `Billed period charge "${res.charge.description}" for "${targetService.name}".`
                );
              }
            }}
            onLinkExistingCharge={async (chargeId) => {
              const existingCharge = charges.find((c) => c.id === chargeId);
              if (!existingCharge) throw new Error('Selected charge not found');
              await linkExistingChargeToServiceRecord({
                service: targetService,
                charge: existingCharge,
                allClientCharges: charges,
                actorUid: user.uid,
                actorName,
              });
              showToast(
                `Linked "${targetService.name}" to existing charge "${existingCharge.description}".`
              );
            }}
            onInspectCharge={(chargeId) => {
              setFocusedChargeId(chargeId);
              navigateToSection('billing', undefined, 'charges');
            }}
          />
        );
      })()}

      {renewModalService && activeWorkspace && (
        <RenewServiceModal
          service={renewModalService}
          clientName={
            clients.find((c) => c.id === renewModalService.clientId)?.name || 'Client'
          }
          existingRenewals={renewals}
          onClose={() => setRenewModalService(null)}
          onConfirm={async ({ paymentTermsDays, notes }) => {
            await executeServiceRenewalRecord({
              service: renewModalService,
              existingRenewals: renewals,
              actorUid: user.uid,
              actorName,
              issueDateISO: getTodayISO(),
              paymentTermsDays,
              notes,
            });
            showToast(`Recorded renewal snapshot and client charge for "${renewModalService.name}".`);
          }}
        />
      )}

      {manualChargeModalState.open && activeWorkspace && (
        <ManualChargeModal
          clients={clients}
          defaultCurrency={activeWorkspace.defaultCurrency}
          defaultClientId={manualChargeModalState.defaultClientId}
          prefillDescription={manualChargeModalState.prefillDescription}
          onClose={() => setManualChargeModalState({ open: false })}
          onSubmit={async (data) => {
            await createManualChargeRecord({
              workspaceId: activeWorkspace.id,
              actorUid: user.uid,
              actorName,
              ...data,
            });
            showToast(`Created charge "${data.description}".`);
          }}
        />
      )}

      {paymentModalCharge && activeWorkspace && (
        <RecordPaymentModal
          charge={paymentModalCharge}
          clientName={
            clients.find((c) => c.id === paymentModalCharge.clientId)?.name || 'Client'
          }
          onClose={() => setPaymentModalCharge(null)}
          onSubmit={async (data) => {
            await recordPaymentForCharge({
              charge: paymentModalCharge,
              actorUid: user.uid,
              actorName,
              ...data,
            });
            showToast(`Recorded payment against "${paymentModalCharge.description}".`);
          }}
        />
      )}

      {taskModalState.open && activeWorkspace && (
        <TaskModal
          initialTask={taskModalState.task}
          clients={clients}
          projects={projects}
          websites={websites}
          services={services}
          defaultAssignee={actorName}
          defaultClientId={taskModalState.defaultClientId}
          onClose={() => setTaskModalState({ open: false })}
          onSubmit={async (data) => {
            const saved = await saveTaskRecord({
              workspaceId: activeWorkspace.id,
              actorUid: user.uid,
              actorName,
              existingTask: taskModalState.task,
              data,
            });
            showToast(`Saved task "${saved.title}".`);
          }}
        />
      )}

      {completionConfirmState && activeWorkspace && (
        <ConfirmProjectCompletionServicesModal
          project={completionConfirmState.project}
          pendingServices={completionConfirmState.pendingServices}
          onClose={() => setCompletionConfirmState(null)}
          onCompleteProjectOnly={async () => {
            await saveProjectRecord({
              workspaceId: activeWorkspace.id,
              actorUid: user.uid,
              actorName,
              existingProject: completionConfirmState.project,
              data: { ...completionConfirmState.project, status: 'completed' },
            });
            showToast(
              `Marked "${completionConfirmState.project.name}" completed. Recurring services kept pending.`
            );
          }}
          onCompleteAndActivateServices={async (activationDateISO) => {
            await saveProjectRecord({
              workspaceId: activeWorkspace.id,
              actorUid: user.uid,
              actorName,
              existingProject: completionConfirmState.project,
              data: { ...completionConfirmState.project, status: 'completed' },
            });
            for (const srv of completionConfirmState.pendingServices) {
              const nextEnd = addCalendarInterval(activationDateISO, srv.billingInterval);
              await saveServiceRecord({
                workspaceId: activeWorkspace.id,
                actorUid: user.uid,
                actorName,
                existingService: srv,
                data: {
                  ...srv,
                  startDate: activationDateISO,
                  coverageStartDate: activationDateISO,
                  coverageEndDate: nextEnd,
                  nextRenewalDate: nextEnd,
                  paymentDueDate: nextEnd,
                  status: 'active',
                },
              });
            }
            showToast(
              `Completed "${completionConfirmState.project.name}" and activated ${completionConfirmState.pendingServices.length} service(s).`
            );
          }}
        />
      )}

      {pendingInviteParams && (
        <AcceptPortalInvitationModal
          workspaceId={pendingInviteParams.workspaceId}
          invitationId={pendingInviteParams.invitationId}
          rawToken={pendingInviteParams.rawToken}
          user={user}
          onSignInWithGoogle={signInWithGoogle}
          onDismiss={() => {
            setPendingInviteParams(null);
            window.history.replaceState({}, document.title, window.location.pathname);
          }}
          onAccepted={(m) => {
            setPendingInviteParams(null);
            window.history.replaceState({}, document.title, window.location.pathname);
            selectClientMembership(m.id);
            switchSurface('client_portal');
            showToast('Invitation accepted. Welcome to your Client Portal!');
          }}
        />
      )}

      {pendingStudioInviteParams && (
        <AcceptStudioInvitationModal
          invitationId={pendingStudioInviteParams.invitationId}
          rawToken={pendingStudioInviteParams.rawToken}
          user={user}
          onSignInWithGoogle={signInWithGoogle}
          onDismiss={() => {
            setPendingStudioInviteParams(null);
            window.history.replaceState({}, document.title, window.location.pathname);
          }}
          onAccepted={async (ws) => {
            setPendingStudioInviteParams(null);
            window.history.replaceState({}, document.title, window.location.pathname);
            await selectWorkspace(ws.id);
            confirmSurface('studio');
            showToast(`Studio workspace "${ws.name}" provisioned.`);
          }}
        />
      )}

      {pendingMemberInviteParams && (
        <AcceptWorkspaceMemberInvitationModal
          workspaceId={pendingMemberInviteParams.workspaceId}
          invitationId={pendingMemberInviteParams.invitationId}
          rawToken={pendingMemberInviteParams.rawToken}
          user={user}
          onSignInWithGoogle={signInWithGoogle}
          onDismiss={() => {
            setPendingMemberInviteParams(null);
            window.history.replaceState({}, document.title, window.location.pathname);
          }}
          onAccepted={async (membership) => {
            setPendingMemberInviteParams(null);
            window.history.replaceState({}, document.title, window.location.pathname);
            retryMembershipLoad();
            await selectWorkspace(membership.workspaceId);
            confirmSurface('studio');
            showToast(`Invitation accepted. Welcome to "${membership.workspaceName}"!`);
          }}
        />
      )}
    </div>
  );
}

function AcceptStudioInvitationModal({
  invitationId,
  rawToken,
  user,
  onSignInWithGoogle,
  onDismiss,
  onAccepted,
}: {
  invitationId: string;
  rawToken: string;
  user: User | null;
  onSignInWithGoogle: () => Promise<void>;
  onDismiss: () => void;
  onAccepted: (workspace: Workspace) => void | Promise<void>;
}) {
  const [invitation, setInvitation] = useState<
    Awaited<ReturnType<typeof previewStudioInvitationRecord>> | null
  >(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [accepting, setAccepting] = useState(false);

  const [studioName, setStudioName] = useState('');
  const [defaultCurrency, setDefaultCurrency] = useState<CurrencyCode>('EUR');
  const [timezone, setTimezone] = useState('Europe/Athens');
  const [dateFormat, setDateFormat] = useState<DateFormatPreference>('DD/MM/YYYY');

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        setLoading(true);
        setError(null);
        const preview = await previewStudioInvitationRecord({ invitationId, rawToken });
        if (cancelled) return;
        if (preview.status !== 'pending') {
          setError(`This studio invitation is no longer active (status: ${preview.status}).`);
          return;
        }
        setInvitation(preview);
        setStudioName(preview.suggestedStudioName || '');
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : 'This studio invitation link could not be verified or has expired.'
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [invitationId, rawToken]);

  const handleAccept = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !invitation) return;
    setAccepting(true);
    setError(null);
    try {
      const res = await redeemStudioInvitationRecord({
        invitationId,
        rawToken,
        user,
        studioName: studioName.trim() || invitation.suggestedStudioName,
        defaultCurrency,
        timezone,
        dateFormat,
      });
      await onAccepted(res.workspace);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to activate studio workspace.');
    } finally {
      setAccepting(false);
    }
  };

  return (
    <div className="fixed inset-0 overflow-y-auto overscroll-contain z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div className="w-full my-auto max-w-md rounded-2xl yille-solid-card border border-[var(--border-subtle)] shadow-2xl p-6 sm:p-8 space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <YilleWordmark size="md" />
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-zinc-200/70 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300">
              Early Access
            </span>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            className="p-1 rounded-lg text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-1.5">
          <h3 className="text-base font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
            Studio Early-Access Invitation
          </h3>
          <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
            Activate your dedicated studio workspace on Yillee.
          </p>
        </div>

        {loading ? (
          <div className="py-8 text-center text-xs text-zinc-500 animate-pulse">
            Verifying studio invitation...
          </div>
        ) : error ? (
          <div className="p-4 rounded-xl border bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900/60 text-red-800 dark:text-red-300 text-xs space-y-2">
            <p className="font-semibold">Unable to activate studio invitation</p>
            <p className="leading-relaxed">{error}</p>
            <div className="pt-2">
              <button
                type="button"
                onClick={onDismiss}
                className="px-3 py-1.5 text-xs font-medium rounded-lg yille-btn-secondary"
              >
                Close
              </button>
            </div>
          </div>
        ) : invitation ? (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-zinc-500">Invited Studio:</span>
                <span className="font-semibold text-[#111114] dark:text-[#F5F5F7]">
                  {invitation.suggestedStudioName || 'New Studio Workspace'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Role:</span>
                <span className="font-semibold text-[#111114] dark:text-[#F5F5F7]">
                  Studio Workspace Owner
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Issued By:</span>
                <span className="text-zinc-700 dark:text-zinc-300">{invitation.invitedByName}</span>
              </div>
            </div>

            {!user ? (
              <div className="space-y-3 pt-2">
                <p className="text-xs text-zinc-600 dark:text-zinc-400">
                  Please sign in with Google or your Yillee account using your invited email address to configure and launch your studio workspace.
                </p>
                <button
                  type="button"
                  onClick={onSignInWithGoogle}
                  className="w-full py-2.5 px-4 rounded-xl yille-btn-primary text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>Sign in with Google to Activate</span>
                </button>
                <div className="text-center pt-1">
                  <button
                    type="button"
                    onClick={onDismiss}
                    className="text-xs text-[#0066DD] hover:underline cursor-pointer"
                  >
                    Or sign in / register with Email on main screen
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleAccept} className="space-y-3 pt-1">
                <div>
                  <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                    Studio or Company Name
                  </label>
                  <input
                    type="text"
                    required
                    value={studioName}
                    onChange={(e) => setStudioName(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                      Currency
                    </label>
                    <select
                      value={defaultCurrency}
                      onChange={(e) => setDefaultCurrency(e.target.value as CurrencyCode)}
                      className="w-full px-2.5 py-2 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
                    >
                      <option value="EUR">EUR (€)</option>
                      <option value="USD">USD ($)</option>
                      <option value="GBP">GBP (£)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                      Timezone
                    </label>
                    <input
                      type="text"
                      value={timezone}
                      onChange={(e) => setTimezone(e.target.value)}
                      className="w-full px-2.5 py-2 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                      Date Format
                    </label>
                    <select
                      value={dateFormat}
                      onChange={(e) => setDateFormat(e.target.value as DateFormatPreference)}
                      className="w-full px-2.5 py-2 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
                    >
                      <option value="DD/MM/YYYY">DD/MM/YYYY</option>
                      <option value="YYYY-MM-DD">YYYY-MM-DD</option>
                      <option value="MM/DD/YYYY">MM/DD/YYYY</option>
                    </select>
                  </div>
                </div>
                <div className="text-[11px] text-zinc-500">
                  Activating as <span className="font-medium text-zinc-700 dark:text-zinc-300">{user.email}</span>
                </div>
                <div className="flex items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={onDismiss}
                    className="flex-1 py-2 px-3 text-xs font-medium rounded-lg yille-btn-secondary"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={accepting}
                    className="flex-1 py-2 px-3 text-xs font-semibold rounded-lg yille-btn-primary"
                  >
                    {accepting ? 'Activating...' : 'Activate Studio'}
                  </button>
                </div>
              </form>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function IssueStudioInvitationModal({
  user,
  onClose,
}: {
  user: User;
  onClose: () => void;
}) {
  const [email, setEmail] = useState('');
  const [studioName, setStudioName] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdInviteUrl, setCreatedInviteUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await createStudioInvitationRecord({
        email,
        suggestedStudioName: studioName.trim() || undefined,
        user,
      });
      setCreatedInviteUrl(res.invitationUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create studio invitation.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 overflow-y-auto overscroll-contain z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div className="w-full my-auto max-w-md rounded-2xl yille-solid-card border border-[var(--border-subtle)] shadow-2xl p-6 sm:p-8 space-y-5">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
            Issue Early-Access Studio Invitation
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {createdInviteUrl ? (
          <div className="space-y-4 text-xs">
            <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 text-emerald-900 dark:text-emerald-200 space-y-1">
              <div className="font-semibold">Single-use studio invitation created</div>
              <p className="text-[11px]">
                Bound to <strong>{email.trim().toLowerCase()}</strong> for studio{' '}
                <strong>{studioName.trim()}</strong>. Expires in 14 days.
              </p>
            </div>
            <div className="p-3 rounded-lg bg-[var(--surface-elevated)] border border-[var(--border-subtle)] font-mono text-[11px] break-all select-all">
              {createdInviteUrl}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(createdInviteUrl);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                }}
                className="flex-1 py-2 px-3 rounded-lg yille-btn-primary font-semibold flex items-center justify-center gap-1.5"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{copied ? 'Copied Invitation Link' : 'Copy Invitation Link'}</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="py-2 px-3 rounded-lg yille-btn-secondary font-medium"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleCreate} className="space-y-4 text-xs">
            <p className="text-zinc-600 dark:text-zinc-400 leading-relaxed">
              Generate a single-use, email-bound studio onboarding link. When redeemed, Yillee provisions an isolated studio workspace with the recipient as Owner.
            </p>
            {error && (
              <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300">
                {error}
              </div>
            )}
            <div>
              <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                Recipient Email Address
              </label>
              <input
                type="email"
                required
                placeholder="founder@agency.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                Proposed Studio / Company Name
              </label>
              <input
                type="text"
                required
                placeholder="Aegean Digital Studio"
                value={studioName}
                onChange={(e) => setStudioName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                Internal Onboarding Notes (Optional)
              </label>
              <input
                type="text"
                placeholder="Early-access batch #1"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-solid)] text-[#111114] dark:text-[#F5F5F7]"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="py-2 px-3 rounded-lg yille-btn-secondary font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="py-2 px-4 rounded-lg yille-btn-primary font-semibold"
              >
                {submitting ? 'Creating...' : 'Create Studio Invite'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

function AcceptPortalInvitationModal({
  workspaceId,
  invitationId,
  rawToken,
  user,
  onSignInWithGoogle,
  onDismiss,
  onAccepted,
}: {
  workspaceId: string;
  invitationId: string;
  rawToken: string;
  user: User | null;
  onSignInWithGoogle: () => Promise<void>;
  onDismiss: () => void;
  onAccepted: (membership: ClientMembership) => void;
}) {
  const [invitation, setInvitation] = useState<Awaited<ReturnType<typeof previewClientInvitationRecord>> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [accepting, setAccepting] = useState(false);

  const isBackendConfigRestricted =
    errorCode === 'PREVIEW_SANDBOX_BACKEND_RESTRICTED' ||
    errorCode === 'BACKEND_IAM_PERMISSION_DENIED' ||
    errorCode === 'BACKEND_ADC_CREDENTIALS_MISSING' ||
    errorCode === 'BACKEND_MISCONFIGURED_TARGET';

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        setLoading(true);
        setError(null);
        setErrorCode(null);
        const preview = await previewClientInvitationRecord({
          workspaceId,
          invitationId,
          rawToken,
        });
        if (cancelled) return;
        if (preview.status !== 'pending') {
          setError(`This invitation is no longer active (status: ${preview.status}).`);
          return;
        }
        setInvitation(preview);
      } catch (err: any) {
        if (!cancelled) {
          setErrorCode(typeof err?.code === 'string' ? err.code : null);
          setError(
            err instanceof Error
              ? err.message
              : 'This invitation link could not be verified or has expired.'
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [workspaceId, invitationId, rawToken]);

  const handleAccept = async () => {
    if (!user || !invitation) return;
    setAccepting(true);
    setError(null);
    setErrorCode(null);
    try {
      const membership = await redeemClientInvitationRecord({
        workspaceId,
        invitationId,
        rawToken,
        user,
      });
      onAccepted(membership);
    } catch (err: any) {
      setErrorCode(typeof err?.code === 'string' ? err.code : null);
      setError(err instanceof Error ? err.message : 'Failed to accept invitation.');
    } finally {
      setAccepting(false);
    }
  };

  return (
    <div className="fixed inset-0 overflow-y-auto overscroll-contain z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div className="w-full my-auto max-w-md rounded-2xl yille-solid-card border border-[var(--border-subtle)] shadow-2xl p-6 sm:p-8 space-y-5">
        <div className="flex items-center justify-between">
          <YilleWordmark size="md" />
          <button
            type="button"
            onClick={onDismiss}
            className="p-1 rounded-lg text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-1.5">
          <h3 className="text-base font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
            Client Portal Invitation
          </h3>
          <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
            You have been invited to collaborate with your studio partners through the secure Yillee Client Portal.
          </p>
        </div>

        {loading ? (
          <div className="py-8 text-center text-xs text-zinc-500 animate-pulse">
            Verifying invitation details...
          </div>
        ) : error ? (
          <div
            className={`p-4 rounded-xl border text-xs space-y-2 ${
              isBackendConfigRestricted
                ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900/60 text-amber-900 dark:text-amber-200'
                : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900/60 text-red-800 dark:text-red-300'
            }`}
          >
            <p className="font-semibold">
              {isBackendConfigRestricted
                ? 'Invitation redemption unavailable in this environment'
                : 'Unable to accept invitation'}
            </p>
            <p className="leading-relaxed">{error}</p>
            {errorCode && (
              <p className="text-[11px] opacity-75 font-mono">Diagnostic code: {errorCode}</p>
            )}
            <div className="pt-2">
              <button
                type="button"
                onClick={onDismiss}
                className="px-3 py-1.5 text-xs font-medium rounded-lg yille-btn-secondary"
              >
                Continue to Yillee
              </button>
            </div>
          </div>
        ) : invitation ? (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] space-y-2.5 text-xs">
              <div className="flex justify-between">
                <span className="text-zinc-500">Studio:</span>
                <span className="font-semibold text-[#111114] dark:text-[#F5F5F7]">
                  {invitation.workspaceName}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Organization:</span>
                <span className="font-semibold text-[#111114] dark:text-[#F5F5F7]">
                  {invitation.clientName}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Assigned Role:</span>
                <span className="font-semibold capitalize text-[#111114] dark:text-[#F5F5F7]">
                  {invitation.role === 'client_admin' ? 'Client Administrator' : 'Client Member'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Invited By:</span>
                <span className="text-zinc-700 dark:text-zinc-300">{invitation.invitedByName}</span>
              </div>
            </div>

            {!user ? (
              <div className="space-y-3 pt-2">
                <p className="text-xs text-zinc-600 dark:text-zinc-400">
                  Please sign in with Google or your Yillee account to review and accept your organization&apos;s portal access.
                </p>
                <button
                  type="button"
                  onClick={onSignInWithGoogle}
                  className="w-full py-2.5 px-4 rounded-xl yille-btn-primary text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>Sign in with Google to Accept</span>
                </button>
                <div className="text-center pt-1">
                  <button
                    type="button"
                    onClick={onDismiss}
                    className="text-xs text-[#0066DD] hover:underline cursor-pointer"
                  >
                    Or sign in / register with Email on main screen
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3 pt-2">
                <div className="text-[11px] text-zinc-500">
                  Signing in as <span className="font-medium text-zinc-700 dark:text-zinc-300">{user.email}</span>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={onDismiss}
                    className="flex-1 py-2 px-3 text-xs font-medium rounded-lg yille-btn-secondary"
                  >
                    Decline
                  </button>
                  <button
                    type="button"
                    disabled={accepting}
                    onClick={handleAccept}
                    className="flex-1 py-2 px-3 text-xs font-semibold rounded-lg yille-btn-primary"
                  >
                    {accepting ? 'Accepting...' : 'Accept Invitation'}
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function AcceptWorkspaceMemberInvitationModal({
  workspaceId,
  invitationId,
  rawToken,
  user,
  onSignInWithGoogle,
  onDismiss,
  onAccepted,
}: {
  workspaceId: string;
  invitationId: string;
  rawToken: string;
  user: User | null;
  onSignInWithGoogle: () => Promise<void>;
  onDismiss: () => void;
  onAccepted: (membership: WorkspaceMember) => void | Promise<void>;
}) {
  const [invitation, setInvitation] = useState<
    Awaited<ReturnType<typeof previewWorkspaceMemberInvitationRecord>> | null
  >(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [accepting, setAccepting] = useState(false);

  const isBackendConfigRestricted =
    errorCode === 'PREVIEW_SANDBOX_BACKEND_RESTRICTED' ||
    errorCode === 'BACKEND_IAM_PERMISSION_DENIED' ||
    errorCode === 'BACKEND_ADC_CREDENTIALS_MISSING' ||
    errorCode === 'BACKEND_MISCONFIGURED_TARGET';

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        setLoading(true);
        setError(null);
        setErrorCode(null);
        const preview = await previewWorkspaceMemberInvitationRecord({
          workspaceId,
          invitationId,
          rawToken,
        });
        if (cancelled) return;
        if (preview.status !== 'pending') {
          setError(`This team invitation is no longer active (status: ${preview.status}).`);
          return;
        }
        setInvitation(preview);
      } catch (err: any) {
        if (!cancelled) {
          setErrorCode(typeof err?.code === 'string' ? err.code : null);
          setError(
            err instanceof Error
              ? err.message
              : 'This studio team invitation link could not be verified or has expired.'
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [workspaceId, invitationId, rawToken]);

  const handleAccept = async () => {
    if (!user || !invitation) return;
    setAccepting(true);
    setError(null);
    setErrorCode(null);
    try {
      const res = await redeemWorkspaceMemberInvitationRecord({
        workspaceId,
        invitationId,
        rawToken,
        user,
      });
      await onAccepted(res.member);
    } catch (err: any) {
      setErrorCode(typeof err?.code === 'string' ? err.code : null);
      setError(err instanceof Error ? err.message : 'Failed to accept studio team invitation.');
    } finally {
      setAccepting(false);
    }
  };

  return (
    <div className="fixed inset-0 overflow-y-auto overscroll-contain z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div className="w-full my-auto max-w-md rounded-2xl yille-solid-card border border-[var(--border-subtle)] shadow-2xl p-6 sm:p-8 space-y-5">
        <div className="flex items-center justify-between">
          <YilleWordmark size="md" />
          <button
            type="button"
            onClick={onDismiss}
            className="p-1 rounded-lg text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-1.5">
          <h3 className="text-base font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
            Studio Team Invitation
          </h3>
          <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
            You have been invited to join a studio workspace on Yillee.
          </p>
        </div>

        {loading ? (
          <div className="py-8 text-center text-xs text-zinc-500 animate-pulse">
            Verifying team invitation details...
          </div>
        ) : error ? (
          <div
            className={`p-4 rounded-xl border text-xs space-y-2 ${
              isBackendConfigRestricted
                ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900/60 text-amber-900 dark:text-amber-200'
                : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900/60 text-red-800 dark:text-red-300'
            }`}
          >
            <p className="font-semibold">
              {isBackendConfigRestricted
                ? 'Invitation redemption unavailable in this environment'
                : 'Unable to accept team invitation'}
            </p>
            <p className="leading-relaxed">{error}</p>
            {errorCode && (
              <p className="text-[11px] opacity-75 font-mono">Diagnostic code: {errorCode}</p>
            )}
            <div className="pt-2">
              <button
                type="button"
                onClick={onDismiss}
                className="px-3 py-1.5 text-xs font-medium rounded-lg yille-btn-secondary"
              >
                Continue to Yillee
              </button>
            </div>
          </div>
        ) : invitation ? (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] space-y-2.5 text-xs">
              <div className="flex justify-between">
                <span className="text-zinc-500">Studio Workspace:</span>
                <span className="font-semibold text-[#111114] dark:text-[#F5F5F7]">
                  {invitation.workspaceName}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Assigned Role:</span>
                <span className="font-semibold capitalize text-[#111114] dark:text-[#F5F5F7]">
                  {invitation.role === 'owner' ? 'Workspace Owner' : 'Studio Team Member'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Invited By:</span>
                <span className="text-zinc-700 dark:text-zinc-300">{invitation.invitedByName}</span>
              </div>
            </div>

            {!user ? (
              <div className="space-y-3 pt-2">
                <p className="text-xs text-zinc-600 dark:text-zinc-400">
                  Please sign in with Google or your Yillee Email &amp; Password account using your invited email address to accept this studio team invitation.
                </p>
                <button
                  type="button"
                  onClick={onSignInWithGoogle}
                  className="w-full py-2.5 px-4 rounded-xl yille-btn-primary text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>Sign in with Google to Join</span>
                </button>
                <div className="text-center pt-1">
                  <button
                    type="button"
                    onClick={onDismiss}
                    className="text-xs text-[#0066DD] hover:underline cursor-pointer"
                  >
                    Or sign in / register with Email on main screen
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3 pt-2">
                <div className="text-[11px] text-zinc-500">
                  Joining as <span className="font-medium text-zinc-700 dark:text-zinc-300">{user.email}</span>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={onDismiss}
                    className="flex-1 py-2 px-3 text-xs font-medium rounded-lg yille-btn-secondary"
                  >
                    Decline
                  </button>
                  <button
                    type="button"
                    disabled={accepting}
                    onClick={handleAccept}
                    className="flex-1 py-2 px-3 text-xs font-semibold rounded-lg yille-btn-primary"
                  >
                    {accepting ? 'Joining Workspace...' : 'Join Studio Workspace'}
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export default function App() {
  return (
    <WorkspaceProvider>
      <YilleShell />
    </WorkspaceProvider>
  );
}

