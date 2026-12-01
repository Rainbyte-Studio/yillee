import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  linkWithCredential,
  linkWithPopup,
  onAuthStateChanged,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  unlink,
  updatePassword,
  updateProfile,
  User,
  verifyBeforeUpdateEmail,
} from 'firebase/auth';
import { collection, doc, limit, onSnapshot, query, where } from 'firebase/firestore';
import {
  auth,
  db,
  getCanonicalPortalOrigin,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import {
  createWorkspaceViaBackend,
  ensureUserProfile,
  markAllPortalNotificationsReadRecord,
  markPortalNotificationReadRecord,
  syncUserProfileIdentity,
  updateUserPreferences,
  createManualLeadViaBackend,
  updateLeadDetailsRecord,
  updateLeadStatusRecord,
  updateLeadInternalNotesRecord,
  convertLeadToClientRecord,
  deleteLeadRecord,
  registerPortalViewerRecord,
} from '../services/workspaceRepository';
import {
  AccountProviderStatus,
  buildSafeActionCodeSettings,
  filterNotificationsForRecipient,
  inspectUserAuthProviders,
  resetWorkspaceNotificationPreferencesState,
  resolveEffectiveNotificationPreferences,
  sanitizeFirebaseAuthErrorMessage,
  updateNotificationPreferenceState,
  validateChangeEmailInput,
  validatePasswordChangeInput,
  validateProviderUnlinkSafety,
} from '../domain/businessLogic';
import {
  CurrencyCode,
  DateFormatPreference,
  ActivityEvent,
  Charge,
  Client,
  ClientInvitation,
  ClientMembership,
  Expense,
  ExpensePayment,
  Lead,
  LeadStatus,
  ManualLeadCreateInput,
  ManualLeadUpdateInput,
  NotificationCategory,
  NotificationCategoryPreferences,
  PackageTemplate,
  Payment,
  PortalAssetProjection,
  PortalChargeProjection,
  PortalClientProfile,
  PortalNotification,
  PortalPaymentProjection,
  PortalProjectProjection,
  PortalQuoteProjection,
  PortalServicePricingProjection,
  PortalServiceProjection,
  Project,
  Quote,
  QuoteCommunicationLog,
  RecurringExpenseSchedule,
  RenewalRecord,
  Service,
  ServiceCatalogItem,
  Supplier,
  SupportRequest,
  SupportRequestInternal,
  TimeEntry,
  ActiveWorkspaceTimer,
  MemberCostRate,
  TimeEntryCostSnapshot,
  Task,
  ThemePreference,
  UserProfile,
  Website,
  Workspace,
  WorkspaceEntitlement,
  WorkspaceMember,
  WorkspaceMemberInvitation,
  WorkspacePortalConfig,
  WorkspaceRole,
} from '../types/domain';
import {
  classifyLeadsSubscriptionError,
  createIdleOverviewDependencyState,
  createInitialOverviewDependencyState,
  isOverviewLoading,
  markOverviewDependencyError,
  markOverviewDependencyReady,
  type OverviewDependencyKey,
  type OverviewDependencyStateMap,
} from '../domain/overviewLoading';

interface WorkspaceContextValue {
  user: User | null;
  profile: UserProfile | null;
  authLoading: boolean;
  workspaceLoading: boolean;
  dataLoading: boolean;
  overviewDependencies: OverviewDependencyStateMap;
  error: string | null;
  clearError: () => void;

  // Theme & Accessibility preferences
  themePreference: ThemePreference;
  resolvedTheme: 'light' | 'dark';
  reducedTransparency: boolean;
  setThemePreference: (theme: ThemePreference) => Promise<void>;
  setReducedTransparency: (enabled: boolean) => Promise<void>;

  // Auth & Account Identity actions
  providerStatus: AccountProviderStatus;
  pendingEmailChange: { targetEmail: string; requestedAt: string } | null;
  clearPendingEmailChange: () => void;
  requestEmailChange: (params: {
    newEmail: string;
    confirmEmail?: string;
    currentPassword?: string;
    reauthenticateWithGoogleFirst?: boolean;
  }) => Promise<{ targetEmail: string }>;
  refreshAndSyncIdentity: () => Promise<{
    email: string;
    emailVerified: boolean;
    profileSynced: boolean;
    emailChanged: boolean;
  }>;
  reauthenticateWithPassword: (password: string) => Promise<void>;
  reauthenticateWithGoogle: () => Promise<void>;
  changePassword: (params: {
    currentPassword: string;
    newPassword: string;
    confirmNewPassword: string;
  }) => Promise<void>;
  verifyPasswordSignInMethod: (password: string) => Promise<boolean>;
  unlinkGoogleAccount: (passwordVerification: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (fullName: string, email: string, password: string) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  refreshUserVerification: () => Promise<boolean>;
  linkGoogleAccount: () => Promise<void>;
  linkPasswordAccount: (password: string) => Promise<void>;
  unlinkProvider: (providerId: string) => Promise<void>;
  logout: () => Promise<void>;

  // Multi-workspace state
  memberships: WorkspaceMember[];
  activeWorkspaceId: string;
  activeWorkspace: Workspace | null;
  activeMembership: WorkspaceMember | null;
  activeRole: WorkspaceRole | null;
  isOwner: boolean;
  selectWorkspace: (workspaceId: string) => Promise<void>;
  createWorkspace: (
    name: string,
    options?: {
      defaultCurrency?: CurrencyCode;
      timezone?: string;
      dateFormat?: DateFormatPreference;
      clientRequestId?: string;
    }
  ) => Promise<Workspace>;

  // Surface & Client Portal state
  activeSurface: 'studio' | 'client_portal';
  switchSurface: (surface: 'studio' | 'client_portal') => void;
  surfaceConfirmed: boolean;
  confirmSurface: (surface: 'studio' | 'client_portal') => void;
  clientMembershipLoading: boolean;
  clientMemberships: ClientMembership[];
  revokedClientMemberships: ClientMembership[];
  membershipFetchError: string | null;
  retryMembershipLoad: () => void;
  activeClientMembershipId: string;
  activeClientMembership: ClientMembership | null;
  selectClientMembership: (membershipId: string) => void;
  dismissSetupChecklist: (workspaceId: string) => Promise<void>;

  // Client portal & shared support collections
  portalConfig: WorkspacePortalConfig | null;
  portalClients: PortalClientProfile[];
  clientInvitations: ClientInvitation[];
  clientMembershipsInWorkspace: ClientMembership[];
  supportRequests: SupportRequest[];
  supportRequestInternalMap: Record<string, SupportRequestInternal>;
  portalProjects: PortalProjectProjection[];
  portalAssets: PortalAssetProjection[];
  portalServices: PortalServiceProjection[];
  portalServicePricing: PortalServicePricingProjection[];
  portalCharges: PortalChargeProjection[];
  portalPayments: PortalPaymentProjection[];
  portalQuotes: PortalQuoteProjection[];
  portalNotifications: PortalNotification[];
  notificationsLoading: boolean;
  notificationsError: string | null;
  retryNotifications: () => void;
  markNotificationRead: (notificationId: string) => Promise<void>;
  markNotificationGroupRead: (notificationIds: string[]) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  notificationPreferences: NotificationCategoryPreferences;
  updateNotificationPreference: (
    category: NotificationCategory,
    enabled: boolean,
    scope?: 'global' | 'workspace',
    targetWorkspaceId?: string
  ) => Promise<void>;
  resetWorkspaceNotificationPreferences: (targetWorkspaceId?: string) => Promise<void>;

  // Workspace-scoped collections
  workspaceMembers: WorkspaceMember[];
  memberInvitations: WorkspaceMemberInvitation[];
  entitlement: WorkspaceEntitlement | null;
  clients: Client[];
  quotes: Quote[];
  quoteCommunications: QuoteCommunicationLog[];
  packageTemplates: PackageTemplate[];
  projects: Project[];
  websites: Website[];
  serviceCatalogItems: ServiceCatalogItem[];
  services: Service[];
  renewals: RenewalRecord[];
  charges: Charge[];
  payments: Payment[];
  suppliers: Supplier[];
  expenses: Expense[];
  expensePayments: ExpensePayment[];
  recurringExpenseSchedules: RecurringExpenseSchedule[];
  tasks: Task[];
  timeEntries: TimeEntry[];
  activeTimers: ActiveWorkspaceTimer[];
  currentUserActiveTimer: ActiveWorkspaceTimer | null;
  memberCostRates: MemberCostRate[];
  timeEntryCostSnapshots: Record<string, TimeEntryCostSnapshot>;
  activities: ActivityEvent[];
  leads: Lead[];
  leadsLoading: boolean;
  leadsError: string | null;
  leadsPermissionDenied: boolean;
  activateLeadsSubscription: () => void;
  retryLeadsSubscription: () => void;
  createManualLead: (input: ManualLeadCreateInput, clientRequestId?: string) => Promise<Lead>;
  updateLeadDetails: (lead: Lead, input: ManualLeadUpdateInput) => Promise<void>;
  updateLeadStatus: (leadId: string, status: LeadStatus, closedReason?: string) => Promise<void>;
  updateLeadNotes: (leadId: string, internalNotes: string) => Promise<void>;
  convertLeadToClient: (params: {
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
  deleteLead: (leadId: string) => Promise<void>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | undefined>(undefined);

const LOCAL_THEME_KEY = 'yille_theme_pref';
const LOCAL_TRANSPARENCY_KEY = 'yille_reduce_transparency';
const LOCAL_PENDING_EMAIL_CHANGE_PREFIX = 'yille_pending_email_change_';

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [pendingEmailChange, setPendingEmailChangeState] = useState<{
    targetEmail: string;
    requestedAt: string;
  } | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [clientMembershipLoading, setClientMembershipLoading] = useState(false);
  const [membershipFetchError, setMembershipFetchError] = useState<string | null>(null);
  const [membershipRetryKey, setMembershipRetryKey] = useState(0);
  const [overviewDependencies, setOverviewDependencies] = useState<OverviewDependencyStateMap>(() =>
    createIdleOverviewDependencyState()
  );
  const [clientPortalDataLoading, setClientPortalDataLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [themePreference, setThemePreferenceState] = useState<ThemePreference>(() => {
    const saved = localStorage.getItem(LOCAL_THEME_KEY);
    if (saved === 'light' || saved === 'dark' || saved === 'system') return saved;
    return 'system';
  });

  const [reducedTransparency, setReducedTransparencyState] = useState<boolean>(() => {
    return localStorage.getItem(LOCAL_TRANSPARENCY_KEY) === 'true';
  });

  const [systemIsDark, setSystemIsDark] = useState<boolean>(() => {
    return typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  const [memberships, setMemberships] = useState<WorkspaceMember[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string>('');
  const [activeWorkspace, setActiveWorkspace] = useState<Workspace | null>(null);

  // Surface & Client Portal state
  const [activeSurface, setActiveSurface] = useState<'studio' | 'client_portal'>('studio');
  const [surfaceConfirmed, setSurfaceConfirmed] = useState<boolean>(false);
  const [clientMemberships, setClientMemberships] = useState<ClientMembership[]>([]);
  const [revokedClientMemberships, setRevokedClientMemberships] = useState<ClientMembership[]>([]);
  const [activeClientMembershipId, setActiveClientMembershipId] = useState<string>('');

  // Portal collections & shared support state
  const [portalConfig, setPortalConfig] = useState<WorkspacePortalConfig | null>(null);
  const [portalClients, setPortalClients] = useState<PortalClientProfile[]>([]);
  const [clientInvitations, setClientInvitations] = useState<ClientInvitation[]>([]);
  const [clientMembershipsInWorkspace, setClientMembershipsInWorkspace] = useState<ClientMembership[]>([]);
  const [supportRequests, setSupportRequests] = useState<SupportRequest[]>([]);
  const [supportRequestInternalMap, setSupportRequestInternalMap] = useState<Record<string, SupportRequestInternal>>({});
  const [portalProjects, setPortalProjects] = useState<PortalProjectProjection[]>([]);
  const [portalAssets, setPortalAssets] = useState<PortalAssetProjection[]>([]);
  const [portalServices, setPortalServices] = useState<PortalServiceProjection[]>([]);
  const [portalServicePricing, setPortalServicePricing] = useState<PortalServicePricingProjection[]>([]);
  const [portalCharges, setPortalCharges] = useState<PortalChargeProjection[]>([]);
  const [portalPayments, setPortalPayments] = useState<PortalPaymentProjection[]>([]);
  const [portalQuotes, setPortalQuotes] = useState<PortalQuoteProjection[]>([]);
  const [portalNotifications, setPortalNotifications] = useState<PortalNotification[]>([]);
  const [notificationsLoading, setNotificationsLoading] = useState<boolean>(false);
  const [notificationsError, setNotificationsError] = useState<string | null>(null);
  const [notificationsRetryKey, setNotificationsRetryKey] = useState<number>(0);

  const [workspaceMembers, setWorkspaceMembers] = useState<WorkspaceMember[]>([]);
  const [memberInvitations, setMemberInvitations] = useState<WorkspaceMemberInvitation[]>([]);
  const [entitlement, setEntitlement] = useState<WorkspaceEntitlement | null>(null);
  const [clients, setClients] = useState<Client[]>([]);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [quoteCommunications, setQuoteCommunications] = useState<QuoteCommunicationLog[]>([]);
  const [packageTemplates, setPackageTemplates] = useState<PackageTemplate[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [websites, setWebsites] = useState<Website[]>([]);
  const [serviceCatalogItems, setServiceCatalogItems] = useState<ServiceCatalogItem[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [renewals, setRenewals] = useState<RenewalRecord[]>([]);
  const [charges, setCharges] = useState<Charge[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [expensePayments, setExpensePayments] = useState<ExpensePayment[]>([]);
  const [recurringExpenseSchedules, setRecurringExpenseSchedules] = useState<
    RecurringExpenseSchedule[]
  >([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [timeEntries, setTimeEntries] = useState<TimeEntry[]>([]);
  const [activeTimers, setActiveTimers] = useState<ActiveWorkspaceTimer[]>([]);
  const [memberCostRates, setMemberCostRates] = useState<MemberCostRate[]>([]);
  const [timeEntryCostSnapshots, setTimeEntryCostSnapshots] = useState<
    Record<string, TimeEntryCostSnapshot>
  >({});
  const [activities, setActivities] = useState<ActivityEvent[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [leadsLoading, setLeadsLoading] = useState<boolean>(false);
  const [leadsError, setLeadsError] = useState<string | null>(null);
  const [leadsPermissionDenied, setLeadsPermissionDenied] = useState<boolean>(false);
  const [leadsSubscriptionActive, setLeadsSubscriptionActive] = useState<boolean>(false);
  const [leadsRetryKey, setLeadsRetryKey] = useState<number>(0);

  const dataLoading =
    activeSurface === 'client_portal'
      ? clientPortalDataLoading
      : isOverviewLoading(overviewDependencies);

  // Listen to OS dark mode changes
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => setSystemIsDark(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const resolvedTheme: 'light' | 'dark' =
    themePreference === 'system' ? (systemIsDark ? 'dark' : 'light') : themePreference;

  // Apply theme & reduced transparency classes to <html>
  useEffect(() => {
    const root = document.documentElement;
    if (resolvedTheme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    if (reducedTransparency) {
      root.classList.add('reduce-transparency');
    } else {
      root.classList.remove('reduce-transparency');
    }
  }, [resolvedTheme, reducedTransparency]);

  // 1. Auth state listener & user profile bootstrap
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (!firebaseUser) {
        setProfile(null);
        setPendingEmailChangeState(null);
        setMemberships([]);
        setClientMemberships([]);
        setRevokedClientMemberships([]);
        setMembershipFetchError(null);
        setWorkspaceLoading(false);
        setClientMembershipLoading(false);
        setActiveWorkspaceId('');
        setActiveWorkspace(null);
        setActiveClientMembershipId('');
        setActiveSurface('studio');
        setSurfaceConfirmed(false);
        setAuthLoading(false);
        return;
      }

      // Restore or reconcile any pending email change state for this UID
      const storageKey = `${LOCAL_PENDING_EMAIL_CHANGE_PREFIX}${firebaseUser.uid}`;
      try {
        const rawPending = localStorage.getItem(storageKey);
        if (rawPending) {
          const parsed = JSON.parse(rawPending) as { targetEmail?: string; requestedAt?: string };
          const currentEmail = (firebaseUser.email || '').trim().toLowerCase();
          if (
            parsed?.targetEmail &&
            parsed.targetEmail.trim().toLowerCase() !== currentEmail
          ) {
            setPendingEmailChangeState({
              targetEmail: parsed.targetEmail.trim().toLowerCase(),
              requestedAt: parsed.requestedAt || new Date().toISOString(),
            });
          } else {
            localStorage.removeItem(storageKey);
            setPendingEmailChangeState(null);
          }
        } else {
          setPendingEmailChangeState(null);
        }
      } catch {
        setPendingEmailChangeState(null);
      }

      setWorkspaceLoading(true);
      setClientMembershipLoading(true);
      setMembershipFetchError(null);

      try {
        const userProf = await ensureUserProfile(firebaseUser);
        setProfile(userProf);
        if (
          firebaseUser.emailVerified &&
          firebaseUser.email &&
          firebaseUser.email.trim().toLowerCase() !== (userProf.email || '').trim().toLowerCase()
        ) {
          try {
            const syncRes = await syncUserProfileIdentity({ user: firebaseUser });
            if (syncRes.profile) {
              setProfile(syncRes.profile);
            }
          } catch (syncErr) {
            console.warn('Auto profile email sync deferred:', syncErr);
          }
        }
        if (userProf.themePreference) {
          setThemePreferenceState(userProf.themePreference);
          localStorage.setItem(LOCAL_THEME_KEY, userProf.themePreference);
        }
        setReducedTransparencyState(Boolean(userProf.reducedTransparency));
        localStorage.setItem(LOCAL_TRANSPARENCY_KEY, String(Boolean(userProf.reducedTransparency)));
        if (userProf.activeWorkspaceId) {
          setActiveWorkspaceId(userProf.activeWorkspaceId);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load user profile');
      } finally {
        setAuthLoading(false);
      }
    });
    return () => unsub();
  }, []);

  // 1b. Real-time listener on user profile document (`users/{uid}`) so notificationPreferences stay synchronized
  useEffect(() => {
    if (!user) return;
    const unsub = onSnapshot(
      doc(db, 'users', user.uid),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as UserProfile;
          setProfile(data);
        }
      },
      (err) => {
        console.warn('User profile subscription warning:', err);
      }
    );
    return () => unsub();
  }, [user]);

  // 2. Subscribe to user's workspace memberships (`user_memberships` where userId == user.uid)
  useEffect(() => {
    if (!user || !user.emailVerified) {
      setWorkspaceLoading(false);
      setMemberships([]);
      return;
    }
    setWorkspaceLoading(true);
    setMembershipFetchError(null);
    const q = query(collection(db, 'user_memberships'), where('userId', '==', user.uid));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as WorkspaceMember)
          .sort((a, b) => a.workspaceName.localeCompare(b.workspaceName));
        setMemberships(list);

        setActiveWorkspaceId((prevId) => {
          if (prevId && list.some((m) => m.workspaceId === prevId)) {
            return prevId;
          }
          return list[0]?.workspaceId || '';
        });
        setWorkspaceLoading(false);
      },
      (err) => {
        setWorkspaceLoading(false);
        setMembershipFetchError(
          err instanceof Error ? err.message : 'Unable to load studio workspace memberships.'
        );
        handleFirestoreError(err, OperationType.LIST, 'user_memberships');
      }
    );
    return () => unsub();
  }, [user, user?.emailVerified, membershipRetryKey]);

  // 2b. Subscribe to user's client portal memberships (`user_client_memberships` where userId == user.uid)
  useEffect(() => {
    if (!user || !user.emailVerified) {
      setClientMembershipLoading(false);
      setClientMemberships([]);
      setRevokedClientMemberships([]);
      return;
    }
    setClientMembershipLoading(true);
    const q = query(collection(db, 'user_client_memberships'), where('userId', '==', user.uid));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const allDocs = snap.docs.map((d) => d.data() as ClientMembership);
        const activeList = allDocs
          .filter((m) => m.status === 'active')
          .sort((a, b) => a.clientName.localeCompare(b.clientName));
        const revokedList = allDocs
          .filter((m) => m.status === 'revoked')
          .sort((a, b) => a.clientName.localeCompare(b.clientName));
        setClientMemberships(activeList);
        setRevokedClientMemberships(revokedList);

        setActiveClientMembershipId((prevId) => {
          if (prevId && activeList.some((m) => m.id === prevId)) return prevId;
          return activeList[0]?.id || '';
        });

        // If user has no studio memberships but has active client memberships, default to client portal
        if (memberships.length === 0 && activeList.length > 0) {
          setActiveSurface('client_portal');
        }
        setClientMembershipLoading(false);
      },
      (err) => {
        console.warn('Error subscribing to user_client_memberships:', err);
        setClientMembershipLoading(false);
        setMembershipFetchError(
          err instanceof Error ? err.message : 'Unable to load client portal memberships.'
        );
      }
    );
    return () => unsub();
  }, [user, user?.emailVerified, memberships.length, membershipRetryKey]);

  // Verify membership before subscribing to any workspaceId
  const verifiedMembership = useMemo(
    () => memberships.find((m) => m.workspaceId === activeWorkspaceId) || null,
    [memberships, activeWorkspaceId]
  );

  // 3. Subscribe to active workspace and core studio subcollections when verifiedMembership exists
  useEffect(() => {
    if (
      !user ||
      !user.emailVerified ||
      !activeWorkspaceId ||
      !verifiedMembership ||
      activeSurface !== 'studio'
    ) {
      setActiveWorkspace(null);
      setWorkspaceMembers([]);
      setMemberInvitations([]);
      setEntitlement(null);
      setClients([]);
      setQuotes([]);
      setPackageTemplates([]);
      setProjects([]);
      setWebsites([]);
      setServiceCatalogItems([]);
      setServices([]);
      setRenewals([]);
      setCharges([]);
      setPayments([]);
      setSuppliers([]);
      setExpenses([]);
      setExpensePayments([]);
      setRecurringExpenseSchedules([]);
      setTasks([]);
      setTimeEntries([]);
      setActiveTimers([]);
      setMemberCostRates([]);
      setTimeEntryCostSnapshots({});
      setQuoteCommunications([]);
      setActivities([]);
      setOverviewDependencies(createIdleOverviewDependencyState());
      return;
    }

    setOverviewDependencies(createInitialOverviewDependencyState());
    const wsId = activeWorkspaceId;

    const reportOverviewDepReady = (key: OverviewDependencyKey) => {
      setOverviewDependencies((prev) => markOverviewDependencyReady(prev, key));
    };

    const reportOverviewDepError = (
      key: OverviewDependencyKey,
      err: unknown,
      op: OperationType,
      path: string
    ) => {
      const msg = err instanceof Error ? err.message : String(err);
      setOverviewDependencies((prev) => markOverviewDependencyError(prev, key, msg));
      if (key === 'workspace') {
        setError(msg);
      }
      try {
        handleFirestoreError(err, op, path);
      } catch {
        // Structured diagnostic already emitted by handleFirestoreError; keep UI responsive
      }
    };

    const handleNonBlockingSubError = (err: unknown, op: OperationType, path: string) => {
      try {
        handleFirestoreError(err, op, path);
      } catch {
        // Non-blocking secondary collection failure isolated from Overview
      }
    };

    const unsubs: Array<() => void> = [];

    // Workspace root document
    unsubs.push(
      onSnapshot(
        doc(db, 'workspaces', wsId),
        (snap) => {
          setActiveWorkspace(snap.exists() ? (snap.data() as Workspace) : null);
          reportOverviewDepReady('workspace');
        },
        (err) => reportOverviewDepError('workspace', err, OperationType.GET, `workspaces/${wsId}`)
      )
    );

    // Members
    unsubs.push(
      onSnapshot(
        collection(db, 'workspaces', wsId, 'members'),
        (snap) => {
          setWorkspaceMembers(snap.docs.map((d) => d.data() as WorkspaceMember));
        },
        (err) => handleNonBlockingSubError(err, OperationType.LIST, `workspaces/${wsId}/members`)
      )
    );

    // Entitlement
    unsubs.push(
      onSnapshot(
        doc(db, 'workspaces', wsId, 'entitlements', 'current'),
        (snap) => {
          setEntitlement(snap.exists() ? (snap.data() as WorkspaceEntitlement) : null);
        },
        (err) =>
          handleNonBlockingSubError(
            err,
            OperationType.GET,
            `workspaces/${wsId}/entitlements/current`
          )
      )
    );

    // Clients
    unsubs.push(
      onSnapshot(
        collection(db, 'workspaces', wsId, 'clients'),
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as Client)
            .sort((a, b) => a.name.localeCompare(b.name));
          setClients(list);
          reportOverviewDepReady('clients');
        },
        (err) =>
          reportOverviewDepError('clients', err, OperationType.LIST, `workspaces/${wsId}/clients`)
      )
    );

    // Quotes
    unsubs.push(
      onSnapshot(
        collection(db, 'workspaces', wsId, 'quotes'),
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as Quote)
            .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
          setQuotes(list);
          reportOverviewDepReady('quotes');
        },
        (err) =>
          reportOverviewDepError('quotes', err, OperationType.LIST, `workspaces/${wsId}/quotes`)
      )
    );

    // Package Templates
    unsubs.push(
      onSnapshot(
        collection(db, 'workspaces', wsId, 'package_templates'),
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as PackageTemplate)
            .sort((a, b) => a.name.localeCompare(b.name));
          setPackageTemplates(list);
        },
        (err) =>
          handleNonBlockingSubError(
            err,
            OperationType.LIST,
            `workspaces/${wsId}/package_templates`
          )
      )
    );

    // Projects
    unsubs.push(
      onSnapshot(
        collection(db, 'workspaces', wsId, 'projects'),
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as Project)
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
          setProjects(list);
          reportOverviewDepReady('projects');
        },
        (err) =>
          reportOverviewDepError('projects', err, OperationType.LIST, `workspaces/${wsId}/projects`)
      )
    );

    // Websites
    unsubs.push(
      onSnapshot(
        collection(db, 'workspaces', wsId, 'websites'),
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as Website)
            .sort((a, b) => a.name.localeCompare(b.name));
          setWebsites(list);
        },
        (err) => handleNonBlockingSubError(err, OperationType.LIST, `workspaces/${wsId}/websites`)
      )
    );

    // Service Catalog
    unsubs.push(
      onSnapshot(
        collection(db, 'workspaces', wsId, 'service_catalog'),
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as ServiceCatalogItem)
            .sort((a, b) => a.name.localeCompare(b.name));
          setServiceCatalogItems(list);
        },
        (err) =>
          handleNonBlockingSubError(err, OperationType.LIST, `workspaces/${wsId}/service_catalog`)
      )
    );

    // Services
    unsubs.push(
      onSnapshot(
        collection(db, 'workspaces', wsId, 'services'),
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as Service)
            .sort((a, b) =>
              (a.nextRenewalDate || a.performedDate || a.startDate || '').localeCompare(
                b.nextRenewalDate || b.performedDate || b.startDate || ''
              )
            );
          setServices(list);
          reportOverviewDepReady('services');
        },
        (err) =>
          reportOverviewDepError('services', err, OperationType.LIST, `workspaces/${wsId}/services`)
      )
    );

    // Renewals
    unsubs.push(
      onSnapshot(
        collection(db, 'workspaces', wsId, 'renewals'),
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as RenewalRecord)
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
          setRenewals(list);
        },
        (err) => handleNonBlockingSubError(err, OperationType.LIST, `workspaces/${wsId}/renewals`)
      )
    );

    // Charges
    unsubs.push(
      onSnapshot(
        collection(db, 'workspaces', wsId, 'charges'),
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as Charge)
            .sort((a, b) => b.issueDate.localeCompare(a.issueDate));
          setCharges(list);
          reportOverviewDepReady('charges');
        },
        (err) =>
          reportOverviewDepError('charges', err, OperationType.LIST, `workspaces/${wsId}/charges`)
      )
    );

    // Payments
    unsubs.push(
      onSnapshot(
        collection(db, 'workspaces', wsId, 'payments'),
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as Payment)
            .sort((a, b) => b.paymentDate.localeCompare(a.paymentDate));
          setPayments(list);
          reportOverviewDepReady('payments');
        },
        (err) =>
          reportOverviewDepError('payments', err, OperationType.LIST, `workspaces/${wsId}/payments`)
      )
    );

    // Suppliers
    unsubs.push(
      onSnapshot(
        collection(db, 'workspaces', wsId, 'suppliers'),
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as Supplier)
            .sort((a, b) => a.name.localeCompare(b.name));
          setSuppliers(list);
          reportOverviewDepReady('suppliers');
        },
        (err) =>
          reportOverviewDepError(
            'suppliers',
            err,
            OperationType.LIST,
            `workspaces/${wsId}/suppliers`
          )
      )
    );

    // Expenses
    unsubs.push(
      onSnapshot(
        collection(db, 'workspaces', wsId, 'expenses'),
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as Expense)
            .sort((a, b) => b.issueDate.localeCompare(a.issueDate));
          setExpenses(list);
          reportOverviewDepReady('expenses');
        },
        (err) =>
          reportOverviewDepError('expenses', err, OperationType.LIST, `workspaces/${wsId}/expenses`)
      )
    );

    // Expense Payments
    unsubs.push(
      onSnapshot(
        collection(db, 'workspaces', wsId, 'expense_payments'),
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as ExpensePayment)
            .sort((a, b) => b.paymentDate.localeCompare(a.paymentDate));
          setExpensePayments(list);
          reportOverviewDepReady('expensePayments');
        },
        (err) =>
          reportOverviewDepError(
            'expensePayments',
            err,
            OperationType.LIST,
            `workspaces/${wsId}/expense_payments`
          )
      )
    );

    // Recurring Expense Schedules
    unsubs.push(
      onSnapshot(
        collection(db, 'workspaces', wsId, 'recurring_expense_schedules'),
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as RecurringExpenseSchedule)
            .sort((a, b) => a.nextRenewalDate.localeCompare(b.nextRenewalDate));
          setRecurringExpenseSchedules(list);
          reportOverviewDepReady('recurringExpenseSchedules');
        },
        (err) =>
          reportOverviewDepError(
            'recurringExpenseSchedules',
            err,
            OperationType.LIST,
            `workspaces/${wsId}/recurring_expense_schedules`
          )
      )
    );

    // Tasks
    unsubs.push(
      onSnapshot(
        collection(db, 'workspaces', wsId, 'tasks'),
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as Task)
            .sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'));
          setTasks(list);
          reportOverviewDepReady('tasks');
        },
        (err) => reportOverviewDepError('tasks', err, OperationType.LIST, `workspaces/${wsId}/tasks`)
      )
    );

    // Activities
    unsubs.push(
      onSnapshot(
        collection(db, 'workspaces', wsId, 'activities'),
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as ActivityEvent)
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
          setActivities(list);
        },
        (err) => handleNonBlockingSubError(err, OperationType.LIST, `workspaces/${wsId}/activities`)
      )
    );

    // Studio Portal Settings
    unsubs.push(
      onSnapshot(
        doc(db, 'workspaces', wsId, 'portal_config', 'settings'),
        (snap) => {
          if (snap.exists()) {
            setPortalConfig(snap.data() as WorkspacePortalConfig);
          } else {
            setPortalConfig(null);
          }
        },
        (err) => console.warn('portal_config sub error:', err)
      )
    );

    // Studio Portal Clients
    unsubs.push(
      onSnapshot(
        collection(db, 'workspaces', wsId, 'portal_clients'),
        (snap) => {
          setPortalClients(snap.docs.map((d) => d.data() as PortalClientProfile));
        },
        (err) => console.warn('portal_clients sub error:', err)
      )
    );

    // Studio Client Invitations
    unsubs.push(
      onSnapshot(
        collection(db, 'workspaces', wsId, 'client_invitations'),
        (snap) => {
          setClientInvitations(snap.docs.map((d) => d.data() as ClientInvitation));
        },
        (err) => console.warn('client_invitations sub error:', err)
      )
    );

    // Studio Team Member Invitations
    unsubs.push(
      onSnapshot(
        collection(db, 'workspaces', wsId, 'member_invitations'),
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as WorkspaceMemberInvitation)
            .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
          setMemberInvitations(list);
        },
        (err) => console.warn('member_invitations sub error:', err)
      )
    );

    // Studio Client Memberships
    unsubs.push(
      onSnapshot(
        collection(db, 'workspaces', wsId, 'client_memberships'),
        (snap) => {
          setClientMembershipsInWorkspace(snap.docs.map((d) => d.data() as ClientMembership));
        },
        (err) => console.warn('client_memberships sub error:', err)
      )
    );

    // Studio Support Requests
    unsubs.push(
      onSnapshot(
        collection(db, 'workspaces', wsId, 'support_requests'),
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as SupportRequest)
            .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
          setSupportRequests(list);
        },
        (err) => console.warn('support_requests sub error:', err)
      )
    );

    // Studio Portal Published Projects
    unsubs.push(
      onSnapshot(
        collection(db, 'workspaces', wsId, 'portal_projects'),
        (snap) => {
          setPortalProjects(snap.docs.map((d) => d.data() as PortalProjectProjection));
        },
        (err) => console.warn('portal_projects sub error:', err)
      )
    );

    // Studio Portal Notifications are managed by the dedicated surface-aware notification effect below.

    // Studio Time Entries
    unsubs.push(
      onSnapshot(
        collection(db, 'workspaces', wsId, 'time_entries'),
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as TimeEntry)
            .sort((a, b) => {
              const dCmp = (b.workDate || '').localeCompare(a.workDate || '');
              if (dCmp !== 0) return dCmp;
              return (b.createdAt || '').localeCompare(a.createdAt || '');
            });
          setTimeEntries(list);
        },
        (err) => console.warn('time_entries sub error:', err)
      )
    );

    // Studio Active Timers — scoped to the signed-in user's own timer so the
    // query satisfies the self-or-owner list rule for every member role.
    unsubs.push(
      onSnapshot(
        query(collection(db, 'workspaces', wsId, 'active_timers'), where('userId', '==', user.uid)),
        (snap) => {
          const list = snap.docs.map((d) => d.data() as ActiveWorkspaceTimer);
          setActiveTimers(list);
        },
        (err) => console.warn('active_timers sub error:', err)
      )
    );

    // Studio Quote Communications (Manually Logged Interactions — Studio-Only)
    unsubs.push(
      onSnapshot(
        collection(db, 'workspaces', wsId, 'quote_communications'),
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as QuoteCommunicationLog)
            .sort((a, b) => {
              const dCmp = (b.contactDate || '').localeCompare(a.contactDate || '');
              if (dCmp !== 0) return dCmp;
              return (b.contactedAt || '').localeCompare(a.contactedAt || '');
            });
          setQuoteCommunications(list);
        },
        (err) => console.warn('quote_communications sub error:', err)
      )
    );

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [user, user?.emailVerified, activeWorkspaceId, verifiedMembership, activeSurface]);

  // 3c. Studio Support Request Internal Triage (Per-Document `get` Subscription)
  // Uses concrete document IDs (`support_request_internal/{requestId}`) matching `supportRequests`
  // so `isValidId(requestId)` succeeds cleanly against both deployed and local security rules.
  const supportRequestIdsKey = useMemo(
    () =>
      supportRequests
        .map((r) => r.id)
        .filter(Boolean)
        .sort()
        .join(','),
    [supportRequests]
  );

  useEffect(() => {
    if (
      !user ||
      !user.emailVerified ||
      !activeWorkspaceId ||
      !verifiedMembership ||
      activeSurface !== 'studio' ||
      !supportRequestIdsKey
    ) {
      setSupportRequestInternalMap({});
      return;
    }

    const wsId = activeWorkspaceId;
    const reqIds = supportRequestIdsKey.split(',').filter(Boolean);
    const unsubs: Array<() => void> = [];

    setSupportRequestInternalMap((prev) => {
      const allowed = new Set(reqIds);
      const next: Record<string, SupportRequestInternal> = {};
      for (const [k, v] of Object.entries(prev)) {
        if (allowed.has(k)) next[k] = v;
      }
      return next;
    });

    for (const reqId of reqIds) {
      unsubs.push(
        onSnapshot(
          doc(db, 'workspaces', wsId, 'support_request_internal', reqId),
          (snap) => {
            setSupportRequestInternalMap((prev) => {
              if (!snap.exists()) {
                if (!(reqId in prev)) return prev;
                const copy = { ...prev };
                delete copy[reqId];
                return copy;
              }
              return {
                ...prev,
                [reqId]: snap.data() as SupportRequestInternal,
              };
            });
          },
          (err) => {
            console.warn(`support_request_internal/${reqId} sub error:`, err);
          }
        )
      );
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [user, user?.emailVerified, activeWorkspaceId, verifiedMembership, activeSurface, supportRequestIdsKey]);

  // 3d. Isolated Studio Leads Subscription (Lazy-activated when Leads module is opened)
  // Completely decoupled from Overview, Clients, Projects, Billing, Services, and Requests.
  useEffect(() => {
    setLeads([]);
    setLeadsError(null);
    setLeadsPermissionDenied(false);
    setLeadsLoading(false);
  }, [user?.uid, activeWorkspaceId, activeSurface]);

  const activateLeadsSubscription = useCallback(() => {
    setLeadsSubscriptionActive(true);
  }, []);

  const retryLeadsSubscription = useCallback(() => {
    setLeadsSubscriptionActive(true);
    setLeadsRetryKey((k) => k + 1);
  }, []);

  useEffect(() => {
    if (
      !leadsSubscriptionActive ||
      !user ||
      !user.emailVerified ||
      !activeWorkspaceId ||
      !verifiedMembership ||
      activeSurface !== 'studio'
    ) {
      setLeadsLoading(false);
      return;
    }

    const wsId = activeWorkspaceId;
    setLeadsLoading(true);
    setLeadsError(null);
    setLeadsPermissionDenied(false);

    const unsub = onSnapshot(
      collection(db, 'workspaces', wsId, 'leads'),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as Lead)
          .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
        setLeads(list);
        setLeadsLoading(false);
        setLeadsError(null);
        setLeadsPermissionDenied(false);
      },
      (err) => {
        const classified = classifyLeadsSubscriptionError(err);
        setLeadsLoading(false);
        setLeadsPermissionDenied(classified.isPermissionDenied);
        setLeadsError(classified.userMessage);
      }
    );

    return () => unsub();
  }, [
    leadsSubscriptionActive,
    leadsRetryKey,
    user,
    user?.emailVerified,
    activeWorkspaceId,
    verifiedMembership,
    activeSurface,
  ]);

  const activeClientMembership = useMemo(
    () => clientMemberships.find((m) => m.id === activeClientMembershipId) || clientMemberships[0] || null,
    [clientMemberships, activeClientMembershipId]
  );

  // 4. Client Portal scoped data subscription when activeSurface === 'client_portal'
  useEffect(() => {
    if (!user || activeSurface !== 'client_portal' || !activeClientMembership) {
      if (activeSurface === 'client_portal') {
        setClientPortalDataLoading(false);
      }
      return;
    }

    const wsId = activeClientMembership.workspaceId;
    const clientId = activeClientMembership.clientId;
    const isClientAdmin = activeClientMembership.role === 'client_admin';
    const unsubs: (() => void)[] = [];
    setClientPortalDataLoading(true);

    // 1. Portal Config — the user first registers as this workspace's active portal
    // viewer; Firestore rules verify the live client membership before allowing the read.
    let portalConfigCancelled = false;
    registerPortalViewerRecord({ userId: user.uid, workspaceId: wsId, clientId })
      .catch((err) => console.warn('portal viewer registration failed:', err))
      .finally(() => {
        if (portalConfigCancelled) return;
        unsubs.push(
          onSnapshot(
            doc(db, 'workspaces', wsId, 'portal_config', 'settings'),
            (snap) => {
              if (snap.exists()) {
                setPortalConfig(snap.data() as WorkspacePortalConfig);
              } else {
                setPortalConfig(null);
              }
            },
            (err) => console.warn('portal_config sub error:', err)
          )
        );
      });

    // 2. Client Profile
    unsubs.push(
      onSnapshot(
        doc(db, 'workspaces', wsId, 'portal_clients', clientId),
        (snap) => {
          if (snap.exists()) {
            setPortalClients([snap.data() as PortalClientProfile]);
          } else {
            setPortalClients([]);
          }
        },
        (err) => console.warn('portal_clients sub error:', err)
      )
    );

    // 3. Portal Assets
    unsubs.push(
      onSnapshot(
        query(collection(db, 'workspaces', wsId, 'portal_assets'), where('clientId', '==', clientId)),
        (snap) => {
          setPortalAssets(snap.docs.map((d) => d.data() as PortalAssetProjection));
        },
        (err) => console.warn('portal_assets sub error:', err)
      )
    );

    // 4. Portal Services
    unsubs.push(
      onSnapshot(
        query(collection(db, 'workspaces', wsId, 'portal_services'), where('clientId', '==', clientId)),
        (snap) => {
          setPortalServices(snap.docs.map((d) => d.data() as PortalServiceProjection));
        },
        (err) => console.warn('portal_services sub error:', err)
      )
    );

    // 5. Portal Financials (Client Admin only)
    if (isClientAdmin) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'workspaces', wsId, 'portal_service_pricing'), where('clientId', '==', clientId)),
          (snap) => {
            setPortalServicePricing(snap.docs.map((d) => d.data() as PortalServicePricingProjection));
          },
          (err) => console.warn('portal_service_pricing sub error:', err)
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'workspaces', wsId, 'portal_charges'), where('clientId', '==', clientId)),
          (snap) => {
            const list = snap.docs
              .map((d) => d.data() as PortalChargeProjection)
              .sort((a, b) => b.dueDate.localeCompare(a.dueDate));
            setPortalCharges(list);
          },
          (err) => console.warn('portal_charges sub error:', err)
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'workspaces', wsId, 'portal_payments'), where('clientId', '==', clientId)),
          (snap) => {
            const list = snap.docs
              .map((d) => d.data() as PortalPaymentProjection)
              .sort((a, b) => b.paymentDate.localeCompare(a.paymentDate));
            setPortalPayments(list);
          },
          (err) => console.warn('portal_payments sub error:', err)
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'workspaces', wsId, 'portal_quotes'), where('clientId', '==', clientId)),
          (snap) => {
            const list = snap.docs
              .map((d) => d.data() as PortalQuoteProjection)
              .sort((a, b) => b.issueDate.localeCompare(a.issueDate));
            setPortalQuotes(list);
          },
          (err) => console.warn('portal_quotes sub error:', err)
        )
      );
    }

    // 6. Portal Projects
    unsubs.push(
      onSnapshot(
        query(
          collection(db, 'workspaces', wsId, 'portal_projects'),
          where('clientId', '==', clientId),
          where('isPublished', '==', true)
        ),
        (snap) => {
          setPortalProjects(snap.docs.map((d) => d.data() as PortalProjectProjection));
        },
        (err) => console.warn('portal_projects sub error:', err)
      )
    );

    // 7. Support Requests
    unsubs.push(
      onSnapshot(
        query(collection(db, 'workspaces', wsId, 'support_requests'), where('clientId', '==', clientId)),
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as SupportRequest)
            .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
          setSupportRequests(list);
        },
        (err) => console.warn('support_requests sub error:', err)
      )
    );

    // Portal Notifications are managed by the dedicated surface-aware notification effect below.
    setClientPortalDataLoading(false);

    return () => {
      portalConfigCancelled = true;
      unsubs.forEach((u) => u());
    };
  }, [user, activeSurface, activeClientMembership]);

  const currentNotificationWorkspaceId =
    activeSurface === 'client_portal'
      ? activeClientMembership?.workspaceId || ''
      : activeWorkspaceId;

  const notificationPreferences = useMemo(
    () =>
      resolveEffectiveNotificationPreferences({
        profile,
        workspaceId: currentNotificationWorkspaceId,
      }),
    [profile, currentNotificationWorkspaceId]
  );

  // 4b. Dedicated Real-Time Notification Center Subscription (Studio + Client Portal, Scoped to Authorized Recipient)
  useEffect(() => {
    setPortalNotifications([]);
    setNotificationsError(null);

    if (!user || !user.emailVerified) {
      setNotificationsLoading(false);
      return;
    }

    if (activeSurface === 'client_portal') {
      if (!activeClientMembership || activeClientMembership.status !== 'active') {
        setNotificationsLoading(false);
        return;
      }

      const wsId = activeClientMembership.workspaceId;
      const clientId = activeClientMembership.clientId;
      setNotificationsLoading(true);

      const notifQuery =
        activeClientMembership.role === 'client_admin'
          ? query(
              collection(db, 'workspaces', wsId, 'portal_notifications'),
              where('recipientScope', '==', 'client'),
              where('clientId', '==', clientId),
              limit(100)
            )
          : query(
              collection(db, 'workspaces', wsId, 'portal_notifications'),
              where('recipientScope', '==', 'client'),
              where('clientId', '==', clientId),
              where('targetClientRole', '==', 'all'),
              limit(100)
            );

      const unsub = onSnapshot(
        notifQuery,
        (snap) => {
          const raw = snap.docs.map((d) => d.data() as PortalNotification);
          const filtered = filterNotificationsForRecipient({
            notifications: raw,
            surface: 'client_portal',
            userUid: user.uid,
            workspaceId: wsId,
            clientMembership: activeClientMembership,
            effectivePreferences: notificationPreferences,
          });
          setPortalNotifications(filtered);
          setNotificationsError(null);
          setNotificationsLoading(false);
        },
        (err) => {
          console.warn('Client portal_notifications sub error:', err);
          setNotificationsError('Unable to sync notifications right now.');
          setNotificationsLoading(false);
        }
      );

      return () => {
        unsub();
      };
    }

    // Studio surface
    if (!activeWorkspaceId || !verifiedMembership) {
      setNotificationsLoading(false);
      return;
    }

    const wsId = activeWorkspaceId;
    setNotificationsLoading(true);

    let studioList: PortalNotification[] = [];
    let personalList: PortalNotification[] = [];
    let studioLoaded = false;
    let personalLoaded = false;

    const syncMerged = () => {
      const merged = filterNotificationsForRecipient({
        notifications: [...studioList, ...personalList],
        surface: 'studio',
        userUid: user.uid,
        workspaceId: wsId,
        isStudioMember: true,
        effectivePreferences: notificationPreferences,
      });
      setPortalNotifications(merged);
      if (studioLoaded && personalLoaded) {
        setNotificationsLoading(false);
      }
    };

    const unsubStudio = onSnapshot(
      query(
        collection(db, 'workspaces', wsId, 'portal_notifications'),
        where('recipientScope', '==', 'studio'),
        limit(100)
      ),
      (snap) => {
        studioList = snap.docs.map((d) => d.data() as PortalNotification);
        studioLoaded = true;
        setNotificationsError(null);
        syncMerged();
      },
      (err) => {
        console.warn('Studio portal_notifications sub error:', err);
        studioLoaded = true;
        setNotificationsError('Unable to sync studio notifications.');
        setNotificationsLoading(false);
      }
    );

    const unsubPersonal = onSnapshot(
      query(
        collection(db, 'workspaces', wsId, 'portal_notifications'),
        where('recipientScope', '==', 'user'),
        where('targetUserUid', '==', user.uid),
        limit(50)
      ),
      (snap) => {
        personalList = snap.docs.map((d) => d.data() as PortalNotification);
        personalLoaded = true;
        setNotificationsError(null);
        syncMerged();
      },
      (err) => {
        console.warn('Personal portal_notifications sub error:', err);
        personalLoaded = true;
        setNotificationsLoading(false);
      }
    );

    return () => {
      unsubStudio();
      unsubPersonal();
    };
  }, [
    user,
    activeSurface,
    activeWorkspaceId,
    verifiedMembership,
    activeClientMembership,
    notificationsRetryKey,
    notificationPreferences,
    profile?.notificationPreferences?.updatedAt,
  ]);

  const retryNotifications = () => {
    setNotificationsRetryKey((k) => k + 1);
  };

  const markNotificationRead = async (notificationId: string) => {
    if (!user) return;
    const wsId =
      activeSurface === 'client_portal'
        ? activeClientMembership?.workspaceId || ''
        : activeWorkspaceId;
    if (!wsId || !notificationId) return;

    const nowISO = new Date().toISOString();
    setPortalNotifications((prev) =>
      prev.map((n) =>
        n.id === notificationId
          ? {
              ...n,
              read: true,
              readAt: nowISO,
              updatedAt: nowISO,
              readByUids: Array.from(new Set([...(n.readByUids || []), user.uid])),
            }
          : n
      )
    );

    try {
      await markPortalNotificationReadRecord(wsId, notificationId, user.uid);
    } catch {
      // Snapshot listener will reconcile authoritative server state
    }
  };

  const markNotificationGroupRead = async (notificationIds: string[]) => {
    if (!user || !Array.isArray(notificationIds) || notificationIds.length === 0) return;
    const wsId =
      activeSurface === 'client_portal'
        ? activeClientMembership?.workspaceId || ''
        : activeWorkspaceId;
    if (!wsId) return;

    const idSet = new Set(notificationIds.filter(Boolean));
    if (idSet.size === 0) return;

    const targetList = portalNotifications.filter((n) => idSet.has(n.id));
    if (targetList.length === 0) return;

    const nowISO = new Date().toISOString();
    setPortalNotifications((prev) =>
      prev.map((n) =>
        idSet.has(n.id)
          ? {
              ...n,
              read: true,
              readAt: n.readAt || nowISO,
              updatedAt: nowISO,
              readByUids: Array.from(new Set([...(n.readByUids || []), user.uid])),
            }
          : n
      )
    );

    try {
      await markAllPortalNotificationsReadRecord({
        workspaceId: wsId,
        notifications: targetList,
        userUid: user.uid,
      });
    } catch {
      // Snapshot listener will reconcile authoritative server state
    }
  };

  const markAllNotificationsRead = async () => {
    if (!user) return;
    const wsId =
      activeSurface === 'client_portal'
        ? activeClientMembership?.workspaceId || ''
        : activeWorkspaceId;
    if (!wsId || portalNotifications.length === 0) return;

    const snapshotCopy = [...portalNotifications];
    const nowISO = new Date().toISOString();
    setPortalNotifications((prev) =>
      prev.map((n) => ({
        ...n,
        read: true,
        readAt: n.readAt || nowISO,
        updatedAt: nowISO,
        readByUids: Array.from(new Set([...(n.readByUids || []), user.uid])),
      }))
    );

    await markAllPortalNotificationsReadRecord({
      workspaceId: wsId,
      notifications: snapshotCopy,
      userUid: user.uid,
    });
  };

  const updateNotificationPreference = async (
    category: NotificationCategory,
    enabled: boolean,
    scope: 'global' | 'workspace' = 'global',
    targetWorkspaceId?: string
  ) => {
    if (!user) {
      throw new Error('Authentication required to save notification preferences.');
    }
    const resolvedWorkspaceId = (targetWorkspaceId || currentNotificationWorkspaceId || '').trim();
    const nowISO = new Date().toISOString();
    const nextNotificationPreferences = updateNotificationPreferenceState({
      current: profile?.notificationPreferences || null,
      category,
      enabled,
      workspaceId: resolvedWorkspaceId,
      scope,
      nowISO,
    });

    const previousProfile = profile;
    setProfile((prev) =>
      prev
        ? {
            ...prev,
            notificationPreferences: nextNotificationPreferences,
            updatedAt: nowISO,
          }
        : prev
    );

    try {
      await updateUserPreferences(user.uid, {
        notificationPreferences: nextNotificationPreferences,
      });
    } catch (err) {
      if (previousProfile) {
        setProfile(previousProfile);
      }
      throw err;
    }
  };

  const resetWorkspaceNotificationPreferences = async (targetWorkspaceId?: string) => {
    if (!user) {
      throw new Error('Authentication required to reset notification preferences.');
    }
    const resolvedWorkspaceId = (targetWorkspaceId || currentNotificationWorkspaceId || '').trim();
    if (!resolvedWorkspaceId) return;

    const nowISO = new Date().toISOString();
    const nextNotificationPreferences = resetWorkspaceNotificationPreferencesState({
      current: profile?.notificationPreferences || null,
      workspaceId: resolvedWorkspaceId,
      nowISO,
    });

    const previousProfile = profile;
    setProfile((prev) =>
      prev
        ? {
            ...prev,
            notificationPreferences: nextNotificationPreferences,
            updatedAt: nowISO,
          }
        : prev
    );

    try {
      await updateUserPreferences(user.uid, {
        notificationPreferences: nextNotificationPreferences,
      });
    } catch (err) {
      if (previousProfile) {
        setProfile(previousProfile);
      }
      throw err;
    }
  };

  const setThemePreference = async (theme: ThemePreference) => {
    setThemePreferenceState(theme);
    localStorage.setItem(LOCAL_THEME_KEY, theme);
    if (user) {
      await updateUserPreferences(user.uid, { themePreference: theme });
    }
  };

  const setReducedTransparency = async (enabled: boolean) => {
    setReducedTransparencyState(enabled);
    localStorage.setItem(LOCAL_TRANSPARENCY_KEY, String(enabled));
    if (user) {
      await updateUserPreferences(user.uid, { reducedTransparency: enabled });
    }
  };

  const selectWorkspace = async (workspaceId: string) => {
    const allowed = memberships.some((m) => m.workspaceId === workspaceId);
    if (!allowed) {
      setError('Access denied: You are not a member of the requested workspace.');
      return;
    };
    setActiveWorkspaceId(workspaceId);
    if (user) {
      await updateUserPreferences(user.uid, { activeWorkspaceId: workspaceId });
    }
  };

  const createWorkspace = async (
    name: string,
    options?: {
      defaultCurrency?: CurrencyCode;
      timezone?: string;
      dateFormat?: DateFormatPreference;
      clientRequestId?: string;
    }
  ): Promise<Workspace> => {
    if (!user) {
      throw new Error('You must be signed in to create a workspace.');
    }
    const result = await createWorkspaceViaBackend({
      user,
      name,
      defaultCurrency: options?.defaultCurrency,
      timezone: options?.timezone,
      dateFormat: options?.dateFormat,
      clientRequestId: options?.clientRequestId,
    });
    setActiveWorkspaceId(result.workspace.id);
    setActiveSurface('studio');
    setSurfaceConfirmed(true);
    return result.workspace;
  };

  const selectClientMembership = (membershipId: string) => {
    setActiveClientMembershipId(membershipId);
  };

  const switchSurface = (surface: 'studio' | 'client_portal') => {
    setActiveSurface(surface);
    setSurfaceConfirmed(true);
  };

  const confirmSurface = (surface: 'studio' | 'client_portal') => {
    setActiveSurface(surface);
    setSurfaceConfirmed(true);
  };

  const retryMembershipLoad = () => {
    setMembershipFetchError(null);
    setMembershipRetryKey((prev) => prev + 1);
  };

  const dismissSetupChecklist = async (workspaceId: string) => {
    if (!user || !workspaceId) return;
    const nextMap = {
      ...(profile?.dismissedSetupChecklists || {}),
      [workspaceId]: true,
    };
    setProfile((prev) => (prev ? { ...prev, dismissedSetupChecklists: nextMap } : prev));
    await updateUserPreferences(user.uid, { dismissedSetupChecklists: nextMap });
  };

  const signInWithGoogle = async () => {
    setError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = sanitizeFirebaseAuthErrorMessage(err);
      setError(msg);
      throw new Error(msg);
    }
  };

  const signInWithEmail = async (email: string, password: string) => {
    setError(null);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err) {
      const msg = sanitizeFirebaseAuthErrorMessage(err);
      setError(msg);
      throw new Error(msg);
    }
  };

  const registerWithEmail = async (fullName: string, email: string, password: string) => {
    setError(null);
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      if (fullName.trim()) {
        try {
          await updateProfile(cred.user, { displayName: fullName.trim() });
        } catch (e) {
          console.warn('Failed to update display name on user credential:', e);
        }
      }
      try {
        const actionCodeSettings = buildSafeActionCodeSettings(getCanonicalPortalOrigin());
        if (actionCodeSettings) {
          try {
            await sendEmailVerification(cred.user, actionCodeSettings);
          } catch (actionErr) {
            const errCode = (actionErr as { code?: string })?.code || '';
            if (
              errCode === 'auth/unauthorized-continue-uri' ||
              errCode === 'auth/invalid-continue-uri' ||
              errCode === 'auth/missing-continue-uri'
            ) {
              await sendEmailVerification(cred.user);
            } else {
              throw actionErr;
            }
          }
        } else {
          await sendEmailVerification(cred.user);
        }
      } catch (e) {
        console.warn('Failed to send initial email verification:', e);
      }
      try {
        const prof = await ensureUserProfile(cred.user);
        setProfile(prof);
      } catch (e) {
        console.warn('Failed to bootstrap initial user profile:', e);
      }
      setUser(cred.user);
    } catch (err) {
      const msg = sanitizeFirebaseAuthErrorMessage(err);
      setError(msg);
      throw new Error(msg);
    }
  };

  const sendPasswordReset = async (email: string) => {
    setError(null);
    try {
      const cleanEmail = email.trim();
      const actionCodeSettings = buildSafeActionCodeSettings(getCanonicalPortalOrigin());
      if (actionCodeSettings) {
        try {
          await sendPasswordResetEmail(auth, cleanEmail, actionCodeSettings);
        } catch (actionErr) {
          const errCode = (actionErr as { code?: string })?.code || '';
          if (
            errCode === 'auth/unauthorized-continue-uri' ||
            errCode === 'auth/invalid-continue-uri' ||
            errCode === 'auth/missing-continue-uri'
          ) {
            await sendPasswordResetEmail(auth, cleanEmail);
          } else {
            throw actionErr;
          }
        }
      } else {
        await sendPasswordResetEmail(auth, cleanEmail);
      }
    } catch (err) {
      const code = (err as { code?: string })?.code;
      // Do not disclose account non-existence for security
      if (code === 'auth/user-not-found') {
        return;
      }
      const msg = sanitizeFirebaseAuthErrorMessage(err);
      setError(msg);
      throw new Error(msg);
    }
  };

  const resendVerificationEmail = async () => {
    setError(null);
    if (!auth.currentUser) {
      throw new Error('No user is currently signed in.');
    }
    try {
      const actionCodeSettings = buildSafeActionCodeSettings(getCanonicalPortalOrigin());
      if (actionCodeSettings) {
        try {
          await sendEmailVerification(auth.currentUser, actionCodeSettings);
        } catch (actionErr) {
          const errCode = (actionErr as { code?: string })?.code || '';
          if (
            errCode === 'auth/unauthorized-continue-uri' ||
            errCode === 'auth/invalid-continue-uri' ||
            errCode === 'auth/missing-continue-uri'
          ) {
            await sendEmailVerification(auth.currentUser);
          } else {
            throw actionErr;
          }
        }
      } else {
        await sendEmailVerification(auth.currentUser);
      }
    } catch (err) {
      const msg = sanitizeFirebaseAuthErrorMessage(err);
      setError(msg);
      throw new Error(msg);
    }
  };

  const providerStatus = useMemo(() => inspectUserAuthProviders(user), [user]);

  const clearPendingEmailChange = () => {
    if (user?.uid) {
      try {
        localStorage.removeItem(`${LOCAL_PENDING_EMAIL_CHANGE_PREFIX}${user.uid}`);
      } catch {
        // Ignore storage errors
      }
    }
    setPendingEmailChangeState(null);
  };

  const refreshAndSyncIdentity = async (): Promise<{
    email: string;
    emailVerified: boolean;
    profileSynced: boolean;
    emailChanged: boolean;
  }> => {
    setError(null);
    if (!auth.currentUser) {
      throw new Error('No user is currently signed in.');
    }

    await auth.currentUser.reload();
    const refreshed = auth.currentUser;
    if (!refreshed) {
      throw new Error('No user is currently signed in.');
    }

    try {
      await refreshed.getIdToken(true);
    } catch (tokenErr) {
      console.warn('Failed to force-refresh ID token during identity sync:', tokenErr);
    }

    setUser(Object.assign(Object.create(Object.getPrototypeOf(refreshed)), refreshed));

    const currentEmail = (refreshed.email || '').trim().toLowerCase();
    const isVerified = Boolean(refreshed.emailVerified);

    // Clear pending email change banner if Firebase Auth has now applied the new email
    if (
      pendingEmailChange &&
      pendingEmailChange.targetEmail.trim().toLowerCase() === currentEmail
    ) {
      clearPendingEmailChange();
    }

    let profileSynced = false;
    let emailChanged = false;

    if (isVerified && currentEmail) {
      try {
        const syncRes = await syncUserProfileIdentity({ user: refreshed });
        if (syncRes.profile) {
          setProfile(syncRes.profile);
          profileSynced = true;
          emailChanged = syncRes.emailChanged;
        }
      } catch (syncErr) {
        console.warn('Firestore profile email sync failed after reload:', syncErr);
        throw new Error(
          'Your Firebase sign-in email is updated, but your profile record could not be synced right now. Please click Retry Profile Sync.'
        );
      }
      setMembershipRetryKey((prev) => prev + 1);
    }

    return {
      email: currentEmail,
      emailVerified: isVerified,
      profileSynced,
      emailChanged,
    };
  };

  const refreshUserVerification = async (): Promise<boolean> => {
    setError(null);
    if (!auth.currentUser) return false;
    try {
      const result = await refreshAndSyncIdentity();
      return result.emailVerified;
    } catch (err) {
      const msg = sanitizeFirebaseAuthErrorMessage(err);
      setError(msg);
      return Boolean(auth.currentUser?.emailVerified);
    }
  };

  const reauthenticateWithPassword = async (password: string): Promise<void> => {
    setError(null);
    if (!auth.currentUser || !auth.currentUser.email) {
      throw new Error('No signed-in account with an email address is available.');
    }
    if (!password) {
      throw new Error('Please enter your current password to verify your identity.');
    }
    try {
      const credential = EmailAuthProvider.credential(auth.currentUser.email, password);
      await reauthenticateWithCredential(auth.currentUser, credential);
    } catch (err) {
      const msg = sanitizeFirebaseAuthErrorMessage(err);
      setError(msg);
      throw new Error(msg);
    }
  };

  const reauthenticateWithGoogle = async (): Promise<void> => {
    setError(null);
    if (!auth.currentUser) {
      throw new Error('No user is currently signed in.');
    }
    try {
      await reauthenticateWithPopup(auth.currentUser, googleProvider);
    } catch (err) {
      const msg = sanitizeFirebaseAuthErrorMessage(err);
      setError(msg);
      throw new Error(msg);
    }
  };

  const requestEmailChange = async (params: {
    newEmail: string;
    confirmEmail?: string;
    currentPassword?: string;
    reauthenticateWithGoogleFirst?: boolean;
  }): Promise<{ targetEmail: string }> => {
    setError(null);
    if (!auth.currentUser) {
      throw new Error('You must be signed in to change your email address.');
    }

    const validation = validateChangeEmailInput({
      currentEmail: auth.currentUser.email,
      newEmail: params.newEmail,
      confirmEmail: params.confirmEmail,
    });
    if (!validation.valid) {
      setError(validation.error || 'Invalid email address.');
      throw new Error(validation.error || 'Invalid email address.');
    }

    const targetEmail = validation.normalizedNewEmail;

    try {
      if (params.currentPassword) {
        if (!auth.currentUser.email) {
          throw new Error('Current account email is missing for password reauthentication.');
        }
        const credential = EmailAuthProvider.credential(
          auth.currentUser.email,
          params.currentPassword
        );
        await reauthenticateWithCredential(auth.currentUser, credential);
      } else if (params.reauthenticateWithGoogleFirst) {
        await reauthenticateWithPopup(auth.currentUser, googleProvider);
      }

      const actionCodeSettings = buildSafeActionCodeSettings(getCanonicalPortalOrigin());
      if (actionCodeSettings) {
        try {
          await verifyBeforeUpdateEmail(auth.currentUser, targetEmail, actionCodeSettings);
        } catch (actionErr) {
          const errCode = (actionErr as { code?: string })?.code || '';
          if (
            errCode === 'auth/unauthorized-continue-uri' ||
            errCode === 'auth/invalid-continue-uri' ||
            errCode === 'auth/missing-continue-uri'
          ) {
            await verifyBeforeUpdateEmail(auth.currentUser, targetEmail);
          } else {
            throw actionErr;
          }
        }
      } else {
        await verifyBeforeUpdateEmail(auth.currentUser, targetEmail);
      }

      const pendingState = {
        targetEmail,
        requestedAt: new Date().toISOString(),
      };
      setPendingEmailChangeState(pendingState);
      try {
        localStorage.setItem(
          `${LOCAL_PENDING_EMAIL_CHANGE_PREFIX}${auth.currentUser.uid}`,
          JSON.stringify(pendingState)
        );
      } catch {
        // Ignore localStorage quota errors
      }

      return { targetEmail };
    } catch (err) {
      const msg = sanitizeFirebaseAuthErrorMessage(err);
      setError(msg);
      throw new Error(msg);
    }
  };

  const changePassword = async (params: {
    currentPassword: string;
    newPassword: string;
    confirmNewPassword: string;
  }): Promise<void> => {
    setError(null);
    if (!auth.currentUser || !auth.currentUser.email) {
      throw new Error('No signed-in user with an email address is available.');
    }

    const validation = validatePasswordChangeInput(params);
    if (!validation.valid) {
      setError(validation.error || 'Invalid password input.');
      throw new Error(validation.error || 'Invalid password input.');
    }

    try {
      const credential = EmailAuthProvider.credential(
        auth.currentUser.email,
        params.currentPassword
      );
      await reauthenticateWithCredential(auth.currentUser, credential);
      await updatePassword(auth.currentUser, params.newPassword);
      await auth.currentUser.reload();
      const refreshed = auth.currentUser;
      if (refreshed) {
        setUser(Object.assign(Object.create(Object.getPrototypeOf(refreshed)), refreshed));
      }
    } catch (err) {
      const msg = sanitizeFirebaseAuthErrorMessage(err);
      setError(msg);
      throw new Error(msg);
    }
  };

  const verifyPasswordSignInMethod = async (password: string): Promise<boolean> => {
    setError(null);
    if (!auth.currentUser || !auth.currentUser.email) {
      throw new Error('No signed-in user with an email address is available.');
    }
    if (!password) {
      throw new Error('Enter your password to verify Email & Password sign-in.');
    }
    try {
      const credential = EmailAuthProvider.credential(auth.currentUser.email, password);
      await reauthenticateWithCredential(auth.currentUser, credential);
      return true;
    } catch (err) {
      const msg = sanitizeFirebaseAuthErrorMessage(err);
      setError(msg);
      throw new Error(msg);
    }
  };

  const linkGoogleAccount = async () => {
    setError(null);
    if (!auth.currentUser) {
      throw new Error('No user is currently signed in.');
    }
    const currentStatus = inspectUserAuthProviders(auth.currentUser);
    if (currentStatus.hasGoogle) {
      const msg = 'This Google authentication method is already linked to your Yillee account.';
      setError(msg);
      throw new Error(msg);
    }
    try {
      await linkWithPopup(auth.currentUser, googleProvider);
      await auth.currentUser.reload();
      const refreshed = auth.currentUser;
      if (refreshed) {
        setUser(Object.assign(Object.create(Object.getPrototypeOf(refreshed)), refreshed));
      }
    } catch (err) {
      const msg = sanitizeFirebaseAuthErrorMessage(err);
      setError(msg);
      throw new Error(msg);
    }
  };

  const linkPasswordAccount = async (password: string) => {
    setError(null);
    if (!auth.currentUser || !auth.currentUser.email) {
      throw new Error('No verified email available to link a password.');
    }
    const currentStatus = inspectUserAuthProviders(auth.currentUser);
    if (currentStatus.hasPassword) {
      const msg = 'Email & Password sign-in is already enabled on your Yillee account.';
      setError(msg);
      throw new Error(msg);
    }
    try {
      const credential = EmailAuthProvider.credential(auth.currentUser.email, password);
      await linkWithCredential(auth.currentUser, credential);
      await auth.currentUser.reload();
      const refreshed = auth.currentUser;
      if (refreshed) {
        setUser(Object.assign(Object.create(Object.getPrototypeOf(refreshed)), refreshed));
      }
    } catch (err) {
      const msg = sanitizeFirebaseAuthErrorMessage(err);
      setError(msg);
      throw new Error(msg);
    }
  };

  const unlinkGoogleAccount = async (passwordVerification: string): Promise<void> => {
    setError(null);
    if (!auth.currentUser) {
      throw new Error('No user is currently signed in.');
    }

    const preCheck = validateProviderUnlinkSafety({
      user: auth.currentUser,
      providerIdToUnlink: 'google.com',
      passwordVerified: Boolean(passwordVerification),
    });
    if (!preCheck.allowed) {
      setError(preCheck.error || 'Cannot disconnect Google account.');
      throw new Error(preCheck.error || 'Cannot disconnect Google account.');
    }

    try {
      const credential = EmailAuthProvider.credential(
        auth.currentUser.email || '',
        passwordVerification
      );
      await reauthenticateWithCredential(auth.currentUser, credential);

      const finalCheck = validateProviderUnlinkSafety({
        user: auth.currentUser,
        providerIdToUnlink: 'google.com',
        passwordVerified: true,
      });
      if (!finalCheck.allowed) {
        throw new Error(finalCheck.error || 'Cannot disconnect Google account.');
      }

      await unlink(auth.currentUser, 'google.com');
      await auth.currentUser.reload();
      const refreshed = auth.currentUser;
      if (refreshed) {
        setUser(Object.assign(Object.create(Object.getPrototypeOf(refreshed)), refreshed));
      }
    } catch (err) {
      const msg = sanitizeFirebaseAuthErrorMessage(err);
      setError(msg);
      throw new Error(msg);
    }
  };

  const unlinkProvider = async (providerId: string) => {
    setError(null);
    if (!auth.currentUser) {
      throw new Error('No user is currently signed in.');
    }
    const safety = validateProviderUnlinkSafety({
      user: auth.currentUser,
      providerIdToUnlink: providerId,
      passwordVerified: false,
    });
    if (!safety.allowed) {
      setError(safety.error || 'Cannot disconnect authentication method.');
      throw new Error(safety.error || 'Cannot disconnect authentication method.');
    }
    try {
      await unlink(auth.currentUser, providerId);
      await auth.currentUser.reload();
      const refreshed = auth.currentUser;
      if (refreshed) {
        setUser(Object.assign(Object.create(Object.getPrototypeOf(refreshed)), refreshed));
      }
    } catch (err) {
      const msg = sanitizeFirebaseAuthErrorMessage(err);
      setError(msg);
      throw new Error(msg);
    }
  };

  const logout = async () => {
    setError(null);
    await signOut(auth);
  };

  const activeMemberFromSubcollection = useMemo(
    () => workspaceMembers.find((m) => m.userId === user?.uid) || verifiedMembership,
    [workspaceMembers, user, verifiedMembership]
  );

  const activeRole: WorkspaceRole | null = activeMemberFromSubcollection?.role || null;
  const isOwner = activeRole === 'owner';

  // 3b. Owner-only subscription to internal labor cost rates & entry cost snapshots
  useEffect(() => {
    if (!user || !activeWorkspaceId || !verifiedMembership || !isOwner) {
      setMemberCostRates([]);
      setTimeEntryCostSnapshots({});
      return;
    }

    const wsId = activeWorkspaceId;
    const unsubs: Array<() => void> = [];

    unsubs.push(
      onSnapshot(
        collection(db, 'workspaces', wsId, 'member_cost_rates'),
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as MemberCostRate)
            .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom));
          setMemberCostRates(list);
        },
        (err) => console.warn('member_cost_rates sub error:', err)
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'workspaces', wsId, 'time_entry_costs'),
        (snap) => {
          const map: Record<string, TimeEntryCostSnapshot> = {};
          snap.docs.forEach((d) => {
            map[d.id] = d.data() as TimeEntryCostSnapshot;
          });
          setTimeEntryCostSnapshots(map);
        },
        (err) => console.warn('time_entry_costs sub error:', err)
      )
    );

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [user, activeWorkspaceId, verifiedMembership, isOwner]);

  const currentUserActiveTimer = useMemo(
    () => (user ? activeTimers.find((t) => t.userId === user.uid) || null : null),
    [activeTimers, user]
  );

  const createManualLead = useCallback(
    async (input: ManualLeadCreateInput, clientRequestId?: string) => {
      if (!activeWorkspace || !user) {
        throw new Error('Workspace not selected or user unauthenticated.');
      }
      return await createManualLeadViaBackend({
        user,
        workspaceId: activeWorkspace.id,
        input,
        clientRequestId,
      });
    },
    [activeWorkspace, user]
  );

  const updateLeadDetails = useCallback(
    async (lead: Lead, input: ManualLeadUpdateInput) => {
      if (!activeWorkspace || !user) {
        throw new Error('Workspace not selected or user unauthenticated.');
      }
      await updateLeadDetailsRecord({
        workspaceId: activeWorkspace.id,
        lead,
        input,
        actorUid: user.uid,
        actorName: profile?.displayName || user.email || 'Studio Member',
      });
    },
    [activeWorkspace, user, profile]
  );

  const updateLeadStatus = useCallback(
    async (leadId: string, status: LeadStatus, closedReason?: string) => {
      if (!activeWorkspace || !user) throw new Error('Workspace not selected or user unauthenticated.');
      await updateLeadStatusRecord({
        workspaceId: activeWorkspace.id,
        leadId,
        status,
        closedReason,
        actorUid: user.uid,
        actorName: profile?.displayName || user.email || 'Studio Member',
      });
    },
    [activeWorkspace, user, profile]
  );

  const updateLeadNotes = useCallback(
    async (leadId: string, internalNotes: string) => {
      if (!activeWorkspace || !user) throw new Error('Workspace not selected or user unauthenticated.');
      await updateLeadInternalNotesRecord({
        workspaceId: activeWorkspace.id,
        leadId,
        internalNotes,
        actorUid: user.uid,
        actorName: profile?.displayName || user.email || 'Studio Member',
      });
    },
    [activeWorkspace, user, profile]
  );

  const convertLeadToClient = useCallback(
    async (params: {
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
    }) => {
      if (!activeWorkspace || !user) throw new Error('Workspace not selected or user unauthenticated.');
      return await convertLeadToClientRecord({
        ...params,
        actorUid: user.uid,
        actorName: profile?.displayName || user.email || 'Studio Member',
      });
    },
    [activeWorkspace, user, profile]
  );

  const deleteLead = useCallback(
    async (leadId: string) => {
      if (!activeWorkspace) throw new Error('Workspace not selected.');
      await deleteLeadRecord({
        workspaceId: activeWorkspace.id,
        leadId,
      });
    },
    [activeWorkspace]
  );

  return (
    <WorkspaceContext.Provider
      value={{
        user,
        profile,
        authLoading,
        workspaceLoading,
        dataLoading,
        overviewDependencies,
        error,
        clearError: () => setError(null),
        themePreference,
        resolvedTheme,
        reducedTransparency,
        setThemePreference,
        setReducedTransparency,
        providerStatus,
        pendingEmailChange,
        clearPendingEmailChange,
        requestEmailChange,
        refreshAndSyncIdentity,
        reauthenticateWithPassword,
        reauthenticateWithGoogle,
        changePassword,
        verifyPasswordSignInMethod,
        unlinkGoogleAccount,
        signInWithGoogle,
        signInWithEmail,
        registerWithEmail,
        sendPasswordReset,
        resendVerificationEmail,
        refreshUserVerification,
        linkGoogleAccount,
        linkPasswordAccount,
        unlinkProvider,
        logout,
        memberships,
        activeWorkspaceId,
        activeWorkspace,
        activeMembership: activeMemberFromSubcollection,
        activeRole,
        isOwner,
        selectWorkspace,
        createWorkspace,
        activeSurface,
        switchSurface,
        surfaceConfirmed,
        confirmSurface,
        clientMembershipLoading,
        clientMemberships,
        revokedClientMemberships,
        membershipFetchError,
        retryMembershipLoad,
        activeClientMembershipId,
        activeClientMembership,
        selectClientMembership,
        dismissSetupChecklist,
        portalConfig,
        portalClients,
        clientInvitations,
        clientMembershipsInWorkspace,
        supportRequests,
        supportRequestInternalMap,
        portalProjects,
        portalAssets,
        portalServices,
        portalServicePricing,
        portalCharges,
        portalPayments,
        portalQuotes,
        portalNotifications,
        notificationsLoading,
        notificationsError,
        retryNotifications,
        markNotificationRead,
        markNotificationGroupRead,
        markAllNotificationsRead,
        notificationPreferences,
        updateNotificationPreference,
        resetWorkspaceNotificationPreferences,
        workspaceMembers,
        memberInvitations,
        entitlement,
        clients,
        quotes,
        quoteCommunications,
        packageTemplates,
        projects,
        websites,
        serviceCatalogItems,
        services,
        renewals,
        charges,
        payments,
        suppliers,
        expenses,
        expensePayments,
        recurringExpenseSchedules,
        tasks,
        timeEntries,
        activeTimers,
        currentUserActiveTimer,
        memberCostRates,
        timeEntryCostSnapshots,
        activities,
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
        deleteLead,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error('useWorkspace must be used within a WorkspaceProvider');
  }
  return ctx;
}
