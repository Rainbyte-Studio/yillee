export type CurrencyCode = 'EUR' | 'USD' | 'GBP';
export type ThemePreference = 'light' | 'dark' | 'system';
export type DateFormatPreference = 'DD/MM/YYYY' | 'YYYY-MM-DD' | 'MM/DD/YYYY';
export type WorkspaceRole = 'owner' | 'member';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  themePreference: ThemePreference;
  reducedTransparency: boolean;
  activeWorkspaceId: string;
  dismissedSetupChecklists?: Record<string, boolean>;
  notificationPreferences?: UserNotificationPreferences;
  createdAt: string;
  updatedAt: string;
}

export interface Workspace {
  id: string;
  name: string;
  slug: string;
  logoText: string;
  /** Optional square avatar image (PNG/JPEG/WebP data URL, see src/lib/workspaceAvatar.ts). */
  logoImage?: string;
  contactEmail: string;
  contactPhone: string;
  billingAddress: string;
  taxId: string;
  defaultCurrency: CurrencyCode;
  timezone: string;
  dateFormat: DateFormatPreference;
  ownerId: string;
  hasDemoData: boolean;
  businessDetailsConfirmed?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceMember {
  userId: string;
  workspaceId: string;
  workspaceName: string;
  email: string;
  displayName: string;
  role: WorkspaceRole;
  addedBy: string;
  createdAt: string;
  updatedAt: string;
}

/**
 * Isolated model for Yille's own future SaaS subscription and workspace entitlements.
 * Strictly separate from Services sold by a workspace to its clients.
 */
export interface WorkspaceEntitlement {
  workspaceId: string;
  planCode: 'founding_studio' | 'studio_pro' | 'agency';
  status: 'active' | 'trialing' | 'past_due';
  seatLimit: number;
  clientLimit: number;
  updatedAt: string;
}

export type ClientStatus = 'active' | 'archived';

export interface Client {
  id: string;
  workspaceId: string;
  name: string;
  contactName: string;
  email: string;
  phone: string;
  billingAddress: string;
  taxId: string;
  notes: string;
  status: ClientStatus;
  isDemo: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export type ProjectType = 'website' | 'ecommerce' | 'redesign' | 'custom';
export type ProjectStatus =
  | 'planned'
  | 'in_progress'
  | 'awaiting_client'
  | 'ready_for_review'
  | 'completed'
  | 'cancelled';

export interface ChecklistItem {
  id: string;
  label: string;
  completed: boolean;
}

export interface ProjectBudgetRevisionRecord {
  revisionNumber: number;
  revisedAt?: string;
  revisedByUid?: string;
  revisedByName?: string;
  createdAt?: string;
  actorUid?: string;
  actorName?: string;
  previousEstimatedMinutes: number | null;
  newEstimatedMinutes: number | null;
  deltaMinutes?: number | null;
  baselineDate?: string;
  warningThresholdPercent?: number;
  sourceType?: 'initial_baseline' | 'manual_revision' | 'approved_change_request';
  sourceChangeRequestId?: string;
  sourceChangeRequestNumber?: string;
  reason?: string;
  notes?: string;
}

export interface Project {
  id: string;
  workspaceId: string;
  clientId: string;
  name: string;
  description: string;
  projectType: ProjectType;
  status: ProjectStatus;
  agreedFeeMinor: number;
  currency: CurrencyCode;
  startDate: string;
  targetDate: string;
  websiteId: string;
  initialChargeId: string;
  notes: string;
  checklist: ChecklistItem[];
  estimatedMinutes?: number | null;
  budgetBaselineDate?: string;
  budgetWarningThresholdPercent?: number;
  budgetBaselineMinutes?: number | null;
  budgetRevisionNumber?: number;
  budgetRevisionNotes?: string;
  budgetHistory?: ProjectBudgetRevisionRecord[];
  isDemo: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export type AssetType = 'website' | 'ecommerce_store' | 'web_application' | 'custom';
export type WebsiteStatus = 'launching' | 'live' | 'maintenance' | 'retired';
export type OwnershipBilling = 'studio_managed' | 'client_direct' | 'shared';

export interface Website {
  id: string;
  workspaceId: string;
  clientId: string;
  assetType?: AssetType;
  name: string;
  url: string;
  platform: string;
  hostingProvider: string;
  registrar: string;
  status: WebsiteStatus;
  ownershipBilling: OwnershipBilling;
  credentialRef: string;
  notes: string;
  isDemo: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export type ServiceCategory = 'hosting' | 'support' | 'domain' | 'license' | 'care' | 'custom';
export type BillingInterval = 'monthly' | 'annual' | 'biennial';
export type ServiceBillingType = 'one_time' | 'recurring';
export type ServiceCatalogStatus = 'active' | 'archived';
export type ServiceStatus =
  | 'proposed'
  | 'pending_activation'
  | 'in_progress'
  | 'active'
  | 'completed'
  | 'paused'
  | 'cancelled';
export type DerivedRenewalWindow =
  | 'overdue_unresolved'
  | 'due_7'
  | 'due_15'
  | 'due_30'
  | 'upcoming'
  | 'inactive';
export type DerivedServiceBillingStatus =
  | 'not_billed'
  | 'unpaid'
  | 'partially_paid'
  | 'paid'
  | 'overdue'
  | 'void';

export interface ServiceCatalogItem {
  id: string;
  workspaceId: string;
  name: string;
  description: string;
  category: ServiceCategory;
  billingType: ServiceBillingType;
  defaultPriceMinor: number;
  currency: CurrencyCode;
  billingInterval?: BillingInterval;
  directCostMinor: number | null;
  defaultScope: string;
  status: ServiceCatalogStatus;
  isDemo: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface Service {
  id: string;
  workspaceId: string;
  clientId: string;
  websiteId: string;
  projectId?: string;
  billingType?: ServiceBillingType;
  name: string;
  description?: string;
  category: ServiceCategory;
  sellingPriceMinor: number;
  directCostMinor: number | null;
  currency: CurrencyCode;
  billingInterval: BillingInterval;
  startDate: string;
  performedDate?: string;
  coverageStartDate: string;
  coverageEndDate: string;
  nextRenewalDate: string;
  paymentDueDate: string;
  provider: string;
  providerRenewalDate: string;
  providerAutoRenew: boolean;
  status: ServiceStatus;
  notes: string;
  sourceCatalogItemId?: string;
  sourceQuoteId?: string;
  sourceQuoteLineItemId?: string;
  linkedChargeId?: string;
  includedMinutesPerPeriod?: number | null;
  currentPeriodIncludedMinutesSnapshot?: number | null;
  isDemo: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export type RenewalOutcome = 'renewed' | 'cancelled' | 'adjusted';

export interface RenewalRecord {
  id: string;
  workspaceId: string;
  serviceId: string;
  clientId: string;
  periodKey: string;
  coverageStart: string;
  coverageEnd: string;
  sellingPriceMinor: number;
  directCostMinor: number | null;
  currency: CurrencyCode;
  chargeId: string;
  outcome: RenewalOutcome;
  notes: string;
  includedMinutesSnapshot?: number | null;
  isDemo: boolean;
  createdBy: string;
  createdAt: string;
}

export type ChargeSourceType =
  | 'project'
  | 'service_renewal'
  | 'service_one_time'
  | 'additional_work';
export type DerivedChargeStatus = 'unpaid' | 'partially_paid' | 'paid' | 'overdue' | 'void';

export interface Charge {
  id: string;
  workspaceId: string;
  clientId: string;
  sourceType: ChargeSourceType;
  sourceId: string;
  serviceId?: string;
  projectId?: string;
  quoteId?: string;
  renewalId?: string;
  periodKey?: string;
  coveredServiceIds?: string[];
  description: string;
  issueDate: string;
  dueDate: string;
  currency: CurrencyCode;
  amountMinor: number;
  paidMinor: number;
  remainingMinor: number;
  isVoid: boolean;
  voidReason: string;
  externalInvoiceRef: string;
  isDemo: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export type PaymentMethod = 'bank_transfer' | 'card' | 'cash' | 'other';

export interface Payment {
  id: string;
  workspaceId: string;
  clientId: string;
  chargeId: string;
  amountMinor: number;
  currency: CurrencyCode;
  paymentDate: string;
  method: PaymentMethod;
  reference: string;
  notes: string;
  isCorrection: boolean;
  isDemo: boolean;
  createdBy: string;
  createdAt: string;
}

export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';
export type TaskStatus = 'todo' | 'in_progress' | 'waiting' | 'done';
export type TaskBillingClassification = 'standard' | 'included_in_package' | 'billable_extra';

export interface Task {
  id: string;
  workspaceId: string;
  clientId: string;
  projectId: string;
  websiteId: string;
  serviceId: string;
  title: string;
  description: string;
  dueDate: string;
  priority: TaskPriority;
  assigneeName: string;
  assigneeUid?: string;
  status: TaskStatus;
  billingClassification: TaskBillingClassification;
  timeSpentMinutes: number;
  legacyUnattributedMinutes?: number | null;
  sourceChangeRequestId?: string;
  sourceQuoteId?: string;
  isDemo: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export type QuoteContactChannel = 'email' | 'phone' | 'meeting' | 'other';

export type QuoteDeclineReasonCategory =
  | 'budget'
  | 'timing'
  | 'chose_another_provider'
  | 'scope_mismatch'
  | 'project_postponed'
  | 'no_reason_provided'
  | 'other';

export type QuoteFollowUpNextActionDecision = 'keep' | 'reschedule' | 'clear';

export type QuoteFollowUpDerivedState =
  | 'overdue'
  | 'due_today'
  | 'scheduled'
  | 'awaiting_no_followup'
  | 'closed_or_inactive';

export type QuoteStatus = 'draft' | 'sent' | 'accepted' | 'declined' | 'expired';
export type QuoteLineItemType = 'one_time' | 'recurring';

export interface QuoteLineItem {
  id: string;
  itemType: QuoteLineItemType;
  description: string;
  quantity: number;
  unitPriceMinor: number;
  lineTotalMinor: number;
  billingInterval?: BillingInterval;
  serviceCategory?: ServiceCategory;
  startConditionNote?: string;
  sourceCatalogItemId?: string;
  createClientService?: boolean;
}

export interface QuoteIssuerSnapshot {
  name: string;
  logoText: string;
  contactEmail: string;
  contactPhone: string;
  billingAddress: string;
  taxId: string;
}

export interface QuoteClientSnapshot {
  id: string;
  name: string;
  contactName: string;
  email: string;
  phone: string;
  billingAddress: string;
  taxId: string;
}

export interface QuoteConversionRecord {
  convertedAt: string;
  convertedBy: string;
  convertedByName: string;
  projectId: string;
  projectMode: 'created' | 'linked';
  serviceIds: string[];
  initialChargeId: string;
}

export interface Quote {
  id: string;
  workspaceId: string;
  quoteNumber: string;
  rootQuoteId: string;
  revisionNumber: number;
  isCurrentRevision: boolean;
  previousRevisionQuoteId: string;
  supersededByQuoteId: string;
  clientId: string;
  linkedProjectId?: string;
  linkedChangeRequestId?: string;
  title: string;
  currency: CurrencyCode;
  issueDate: string;
  validUntilDate: string;
  status: QuoteStatus;
  lineItems: QuoteLineItem[];
  oneTimeTotalMinor: number;
  recurringMonthlyMinor: number;
  recurringAnnualMinor: number;
  recurringBiennialMinor: number;
  annualizedRecurringEstimateMinor: number;
  scopeAndDeliverables: string;
  exclusions: string;
  paymentTerms: string;
  recurringStartConditions: string;
  taxHandlingStatement: string;
  clientFacingNotes: string;
  internalNotes: string;
  issuerSnapshot: QuoteIssuerSnapshot | null;
  clientSnapshot: QuoteClientSnapshot | null;
  sentAt: string;
  sentBy: string;
  decisionAt: string;
  decisionDate: string;
  decisionBy: string;
  decisionByName: string;
  decisionReference: string;
  declineReasonCategory?: QuoteDeclineReasonCategory | '';
  declineReasonNotes?: string;
  responsibleMemberUid?: string;
  responsibleMemberName?: string;
  nextFollowUpDate?: string;
  nextActionNote?: string;
  lastContactDate?: string;
  lastContactAt?: string;
  lastContactChannel?: QuoteContactChannel | '';
  lastContactSummary?: string;
  linkedFollowUpTaskId?: string;
  conversion: QuoteConversionRecord | null;
  isDemo: boolean;
  createdBy: string;
  updatedBy: string;
  createdAt: string;
  updatedAt: string;
}

/**
 * Studio-only manually recorded communication interaction on a Quote
 * (`/workspaces/{workspaceId}/quote_communications/{commId}`).
 * Explicitly represents a manual studio log entry (never claims automated email sending,
 * open tracking, or automated phone call completion). Strictly inaccessible to Client Portal users.
 */
export interface QuoteCommunicationLog {
  id: string;
  workspaceId: string;
  quoteId: string;
  rootQuoteId: string;
  quoteNumber: string;
  revisionNumber: number;
  clientId: string;
  contactedAt: string;
  contactDate: string;
  channel: QuoteContactChannel;
  summary: string;
  outcome: string;
  nextFollowUpDecision: QuoteFollowUpNextActionDecision;
  nextFollowUpDateAfter: string;
  nextActionNoteAfter: string;
  actorUid: string;
  actorName: string;
  isManualLog: boolean;
  isDemo: boolean;
  createdAt: string;
}

export type PackageTemplateStatus = 'active' | 'archived';

export interface PackageTemplate {
  id: string;
  workspaceId: string;
  name: string;
  description: string;
  currency: CurrencyCode;
  defaultLineItems: QuoteLineItem[];
  defaultScopeAndDeliverables: string;
  defaultExclusions: string;
  defaultPaymentTerms: string;
  defaultRecurringStartConditions: string;
  defaultTaxHandlingStatement: string;
  defaultValidityDays: number;
  status: PackageTemplateStatus;
  isDemo: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export type SupplierCategory = 'hosting' | 'registrar' | 'software' | 'contractor' | 'other';
export type SupplierStatus = 'active' | 'archived';

export interface Supplier {
  id: string;
  workspaceId: string;
  name: string;
  category: SupplierCategory;
  contactEmail: string;
  website: string;
  billingDetails: string;
  notes: string;
  status: SupplierStatus;
  isDemo: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export type ExpenseStatus = 'active' | 'voided' | 'archived';
export type DerivedExpensePaymentStatus =
  | 'unpaid'
  | 'partially_paid'
  | 'paid'
  | 'overdue'
  | 'voided';

export interface Expense {
  id: string;
  workspaceId: string;
  supplierId: string;
  description: string;
  category: SupplierCategory;
  currency: CurrencyCode;
  amountMinor: number;
  paidMinor: number;
  remainingMinor: number;
  issueDate: string;
  dueDate: string;
  coverageStartDate: string;
  coverageEndDate: string;
  supplierInvoiceRef: string;
  notes: string;
  scheduleId: string;
  schedulePeriodKey: string;
  linkedAssetIds: string[];
  linkedServiceIds: string[];
  status: ExpenseStatus;
  voidReason: string;
  isDemo: boolean;
  createdBy: string;
  updatedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface ExpensePayment {
  id: string;
  workspaceId: string;
  expenseId: string;
  supplierId: string;
  amountMinor: number;
  currency: CurrencyCode;
  paymentDate: string;
  method: PaymentMethod;
  reference: string;
  notes: string;
  isCorrection: boolean;
  isDemo: boolean;
  createdBy: string;
  createdAt: string;
}

export type RecurringExpenseScheduleStatus = 'active' | 'paused' | 'ended';
export type DerivedScheduleRenewalWindow =
  | 'expected_renewal_passed'
  | 'due_soon'
  | 'upcoming'
  | 'inactive';

export interface RecurringExpenseSchedule {
  id: string;
  workspaceId: string;
  supplierId: string;
  description: string;
  category: SupplierCategory;
  currency: CurrencyCode;
  expectedAmountMinor: number;
  billingInterval: BillingInterval;
  nextRenewalDate: string;
  providerAutoRenew: boolean;
  reminderLeadDays: number;
  status: RecurringExpenseScheduleStatus;
  linkedAssetIds: string[];
  linkedServiceIds: string[];
  notes: string;
  isDemo: boolean;
  createdBy: string;
  updatedBy: string;
  createdAt: string;
  updatedAt: string;
}

export type ActivityEntityType =
  | 'workspace'
  | 'member'
  | 'member_invitation'
  | 'client'
  | 'client_invitation'
  | 'client_membership'
  | 'portal_settings'
  | 'support_request'
  | 'quote'
  | 'quote_communication'
  | 'package_template'
  | 'project'
  | 'website'
  | 'service'
  | 'service_catalog'
  | 'renewal'
  | 'charge'
  | 'payment'
  | 'supplier'
  | 'expense'
  | 'expense_payment'
  | 'expense_schedule'
  | 'task'
  | 'time_entry'
  | 'member_cost_rate';

export interface ActivityEvent {
  id: string;
  workspaceId: string;
  actorUid: string;
  actorName: string;
  eventType: string;
  entityType: ActivityEntityType;
  entityId: string;
  clientId: string;
  summary: string;
  isDemo: boolean;
  createdAt: string;
}

export type NavSection =
  | 'overview'
  | 'leads'
  | 'clients'
  | 'quotes'
  | 'projects'
  | 'assets'
  | 'services'
  | 'billing'
  | 'requests'
  | 'tasks'
  | 'notifications'
  | 'settings';

export type SettingsTab = 'workspace' | 'portal' | 'account' | 'about';

// ============================================================================
// Client Portal, Memberships, Invitations & Support Requests Types
// ============================================================================

export type ClientPortalRole = 'client_admin' | 'client_member';
export type ClientMembershipStatus = 'active' | 'revoked';
export type ClientInvitationStatus = 'pending' | 'accepted' | 'revoked' | 'expired';

export type PortalSectionId =
  | 'overview'
  | 'services'
  | 'requests'
  | 'billing'
  | 'projects'
  | 'quotes'
  | 'notifications'
  | 'team';

export type ChargeStatus = DerivedChargeStatus;

export interface PortalSectionsConfig {
  overview: boolean;
  services: boolean;
  requests: boolean;
  billing: boolean;
  projects: boolean;
  quotes: boolean;
  team?: boolean;
}

export interface WorkspacePortalConfig {
  id?: 'settings';
  workspaceId?: string;
  portalEnabled: boolean;
  workspaceName?: string;
  brandName?: string;
  welcomeMessage?: string;
  logoText?: string;
  contactEmail?: string;
  contactPhone?: string;
  defaultCurrency?: CurrencyCode;
  dateFormat?: DateFormatPreference;
  sections: PortalSectionsConfig;
  allowClientAdminInvites?: boolean;
  allowClientAdminInviteMembers?: boolean;
  primaryAccentColor?: string;
  updatedBy: string;
  updatedAt: string;
}

export interface PortalClientProfile {
  id: string;
  workspaceId: string;
  name: string;
  contactName: string;
  email: string;
  phone: string;
  billingAddress: string;
  taxId: string;
  status: ClientStatus;
  portalEnabled: boolean;
  isDemo: boolean;
  updatedBy: string;
  updatedAt: string;
}

export interface ClientMembership {
  id: string;
  workspaceId: string;
  workspaceName: string;
  clientId: string;
  clientName: string;
  userId: string;
  email: string;
  displayName: string;
  role: ClientPortalRole;
  status: ClientMembershipStatus;
  invitationId: string;
  invitedBy?: string;
  invitedByUid?: string;
  revokedAt?: string;
  revokedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ClientInvitation {
  id: string;
  workspaceId: string;
  workspaceName: string;
  clientId: string;
  clientName: string;
  email: string;
  role: ClientPortalRole;
  tokenHash: string;
  redeemedTokenHash?: string;
  status: ClientInvitationStatus;
  expiresAt: string;
  invitedBy?: string;
  invitedByUid?: string;
  invitedByName: string;
  acceptedByUid?: string;
  acceptedAt?: string;
  revokedAt?: string;
  revokedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PortalAssetProjection {
  id: string;
  workspaceId: string;
  clientId: string;
  assetType: AssetType;
  name: string;
  url: string;
  platform: string;
  status: WebsiteStatus;
  isDemo: boolean;
  updatedAt: string;
}

export interface PortalServiceProjection {
  id: string;
  workspaceId: string;
  clientId: string;
  clientName?: string;
  assetId?: string;
  websiteId?: string;
  assetName: string;
  billingType?: ServiceBillingType;
  name: string;
  description?: string;
  category: ServiceCategory;
  clientDescription?: string;
  includedSupportSummary?: string;
  status: ServiceStatus;
  startDate?: string;
  performedDate?: string;
  coverageStartDate: string;
  coverageEndDate: string;
  nextRenewalDate: string;
  billingInterval?: BillingInterval;
  isDemo?: boolean;
  updatedAt: string;
}

/**
 * Separated commercial/pricing projection for a service.
 * Readable ONLY by studio members and active Client Admins when the billing section is enabled.
 * Never includes directCostMinor, margins, or provider details.
 */
export interface PortalServicePricingProjection {
  id: string;
  workspaceId: string;
  clientId: string;
  serviceId: string;
  billingType?: ServiceBillingType;
  sellingPriceMinor?: number;
  priceMinor?: number;
  currency: CurrencyCode;
  billingInterval: BillingInterval;
  paymentDueDate?: string;
  relatedChargeId?: string;
  relatedPaymentStatus?: DerivedChargeStatus | 'none';
  isDemo?: boolean;
  updatedAt: string;
}

export interface PortalChargeProjection {
  id: string;
  workspaceId: string;
  clientId: string;
  sourceType?: ChargeSourceType;
  sourceId?: string;
  description: string;
  issueDate: string;
  dueDate: string;
  currency: CurrencyCode;
  amountMinor: number;
  paidMinor: number;
  remainingMinor: number;
  status?: ChargeStatus | DerivedChargeStatus | string;
  isVoid?: boolean;
  voidReason?: string;
  externalInvoiceRef?: string;
  isDemo?: boolean;
  updatedAt: string;
}

export interface PortalPaymentProjection {
  id: string;
  workspaceId: string;
  clientId: string;
  chargeId: string;
  amountMinor: number;
  currency: CurrencyCode;
  paymentDate: string;
  method: PaymentMethod;
  reference: string;
  isCorrection: boolean;
  isDemo: boolean;
  createdAt: string;
}

export interface PortalProjectMilestone {
  id: string;
  title: string;
  targetDate: string;
  completed?: boolean;
  status?: string;
  completedDate?: string;
}

export interface PortalProjectUpdateItem {
  id: string;
  title: string;
  body: string;
  publishedAt: string;
  authorName: string;
}

export interface PortalProjectClientAction {
  id: string;
  title: string;
  description?: string;
  instructions?: string;
  dueDate?: string;
  status?: 'pending' | 'completed' | string;
  completed?: boolean;
  clientResponse?: string;
  responseNotes?: string;
  completedAt?: string;
  completedByName?: string;
}

export interface PortalProjectProjection {
  id: string;
  workspaceId: string;
  clientId: string;
  websiteId?: string;
  assetName?: string;
  name?: string;
  title?: string;
  clientSummary?: string;
  clientStatusSummary?: string;
  projectType?: ProjectType;
  status?: ProjectStatus;
  startDate?: string;
  targetDate?: string;
  publishedAt?: string;
  isPublished: boolean;
  milestones: PortalProjectMilestone[];
  publishedUpdates?: PortalProjectUpdateItem[];
  updates?: any[];
  requestedActions?: PortalProjectClientAction[];
  clientActions?: PortalProjectClientAction[];
  isDemo?: boolean;
  updatedBy?: string;
  updatedAt: string;
}

/**
 * Client-safe quote projection.
 * Strictly excludes draft quotes and private studio fields (internalNotes, margins, etc.).
 */
export interface PortalQuoteProjection {
  id: string;
  workspaceId: string;
  clientId: string;
  linkedProjectId?: string;
  linkedChangeRequestId?: string;
  quoteNumber: string;
  rootQuoteId: string;
  revisionNumber: number;
  isCurrentRevision: boolean;
  previousRevisionQuoteId: string;
  supersededByQuoteId: string;
  title: string;
  currency: CurrencyCode;
  issueDate: string;
  validUntilDate: string;
  status: QuoteStatus | 'draft' | 'sent' | 'accepted' | 'declined' | 'expired';
  lineItems: QuoteLineItem[];
  oneTimeTotalMinor: number;
  recurringMonthlyMinor: number;
  recurringAnnualMinor: number;
  recurringBiennialMinor: number;
  annualizedRecurringEstimateMinor: number;
  scopeAndDeliverables: string;
  exclusions: string;
  paymentTerms: string;
  recurringStartConditions: string;
  taxHandlingStatement: string;
  clientFacingNotes: string;
  issuerSnapshot: QuoteIssuerSnapshot | null;
  clientSnapshot: QuoteClientSnapshot | null;
  sentAt: string;
  decisionAt: string;
  decisionDate: string;
  decisionBy: string;
  decisionByName: string;
  decisionReference: string;
  isDemo: boolean;
  updatedBy: string;
  updatedAt: string;
}

export type RequestType = 'support' | 'change_request';
export type SupportRequestType = RequestType;

export type SupportRequestCategory =
  | 'support'
  | 'change_request'
  | 'plan_change'
  | 'non_renewal'
  | 'billing'
  | 'service_change'
  | 'technical_issue'
  | 'other';

export type SupportRequestUrgency =
  | 'low'
  | 'normal'
  | 'high'
  | 'critical'
  | 'standard'
  | 'priority'
  | 'urgent';

export type SupportRequestStatus =
  | 'new'
  | 'in_progress'
  | 'awaiting_client'
  | 'waiting_on_client'
  | 'resolved'
  | 'closed';

export type SupportRequestBillingAssessment =
  | 'included'
  | 'additional_billable'
  | 'awaiting_assessment';

export type ChangeRequestWorkflowState =
  | 'submitted'
  | 'under_review'
  | 'awaiting_client_decision'
  | 'approved'
  | 'in_progress'
  | 'completed'
  | 'declined'
  | 'cancelled';

export type ChangeRequestScopeAssessment =
  | 'not_assessed'
  | 'included_in_agreement'
  | 'additional_billable_work';

export type ChangeRequestScheduleImpactType =
  | 'no_change'
  | 'revised_target_date'
  | 'to_be_confirmed';

export type ChangeRequestDecisionSource =
  | 'client_portal'
  | 'manual_email'
  | 'manual_meeting'
  | 'manual_signed_doc'
  | 'manual_other'
  | 'studio';

export interface ChangeRequestProposalSnapshot {
  revisionNumber: number;
  publishedAt: string;
  publishedByUid: string;
  publishedByName: string;
  scopeAssessment: 'included_in_agreement' | 'additional_billable_work';
  assessmentSummary: string;
  proposedScopeAndDeliverables: string;
  proposedExclusions: string;
  deliverablesSummary?: string;
  exclusionsAndAssumptions?: string;
  requestedChangeSummary?: string;
  whatChanges?: string;
  affectedDeliverables?: string;
  proposedAdditionalScope?: string;
  exclusions?: string;
  clientAssessmentSummary?: string;
  scheduleImpactType: ChangeRequestScheduleImpactType;
  baselineProjectTargetDate: string;
  proposedProjectTargetDate: string;
  scheduleImpactNotes: string;
  scheduleImpactNote?: string;
  proposedAdditionalMinutes?: number | null;
  baselineProjectBudgetMinutes?: number | null;
  baselineProjectBudgetRevisionNumber?: number;
  linkedQuoteId: string;
  linkedQuoteNumber: string;
  linkedQuoteRevisionNumber: number;
  linkedQuoteValidUntilDate?: string;
  currency: CurrencyCode;
  oneTimeTotalMinor: number;
  recurringMonthlyMinor: number;
  recurringAnnualMinor: number;
  recurringBiennialMinor: number;
  annualizedRecurringEstimateMinor: number;
  paymentTerms: string;
  validUntilDate: string;
  status: 'published' | 'pending_decision' | 'approved' | 'declined' | 'superseded' | 'invalidated';
  decisionAt?: string;
  decisionByUid?: string;
  decisionByName?: string;
  decisionActorRole?: 'client_admin' | 'studio_manual';
  decisionSource?: ChangeRequestDecisionSource;
  decisionReasonOrReference?: string;
}

export interface ChangeRequestDecisionRecord {
  id: string;
  proposalRevisionNumber: number;
  revisionNumber?: number;
  decision: 'approved' | 'declined' | 'cancelled';
  decidedAt: string;
  decidedDate: string;
  actorUid: string;
  actorName: string;
  actorEmail?: string;
  decidedByUid?: string;
  decidedByName?: string;
  actorRole: 'client_admin' | 'studio_manual' | 'studio';
  source: ChangeRequestDecisionSource;
  reasonOrReference: string;
  linkedQuoteId?: string;
  linkedQuoteNumber?: string;
  linkedQuoteRevisionNumber?: number;
}

export interface ChangeRequestExecutionRecord {
  appliedAt: string;
  appliedByUid: string;
  appliedByName: string;
  linkedTaskIds: string[];
  linkedServiceIds: string[];
  linkedChargeId: string;
  targetDateApplied: boolean;
  appliedProjectTargetDate: string;
  budgetApplied?: boolean;
  budgetMinutesApplied?: boolean;
  appliedAdditionalMinutes?: number | null;
  appliedAdditionalBudgetMinutes?: number | null;
  appliedAtBudgetRevisionNumber?: number | null;
  appliedProjectBudgetRevisionNumber?: number | null;
  notes?: string;
}

/**
 * Client-safe Support Request & Project Change Request record.
 * Does NOT contain internal notes, logged studio time, or private studio cost/margin estimates.
 * Commercial quote totals are never duplicated as editable fields here; they remain authoritative
 * on the linked Quote (`quotes` for studio users, `portal_quotes` for authorized Client Admins).
 */
export interface SupportRequest {
  id: string;
  workspaceId: string;
  clientId: string;
  clientName: string;
  requestNumber: string;
  requestType?: RequestType;
  projectId?: string;
  projectName?: string;
  assetId: string;
  assetName: string;
  serviceId: string;
  serviceName: string;
  subject: string;
  description: string;
  category: SupportRequestCategory;
  clientUrgency: SupportRequestUrgency;
  status: SupportRequestStatus;
  requestSource?:
    | 'client_portal'
    | 'studio'
    | 'reclassified_from_support'
    | 'studio_on_behalf'
    | 'studio_internal'
    | 'reclassified_support';
  reclassifiedAt?: string;
  reclassifiedByUid?: string;
  reclassifiedByName?: string;
  changeWorkflowState?: ChangeRequestWorkflowState;
  scopeAssessment?: ChangeRequestScopeAssessment;
  assessmentSummary?: string;
  proposedScopeAndDeliverables?: string;
  proposedExclusions?: string;
  whatChanges?: string;
  affectedDeliverables?: string;
  proposedAdditionalScope?: string;
  exclusions?: string;
  clientAssessmentSummary?: string;
  scheduleImpactType?: ChangeRequestScheduleImpactType;
  baselineProjectTargetDate?: string;
  proposedProjectTargetDate?: string;
  scheduleImpactNotes?: string;
  scheduleImpactNote?: string;
  proposedAdditionalMinutes?: number | null;
  baselineProjectBudgetMinutes?: number | null;
  baselineProjectBudgetRevisionNumber?: number;
  linkedQuoteId?: string;
  linkedQuoteRootId?: string;
  linkedQuoteNumber?: string;
  linkedQuoteRevisionNumber?: number;
  proposalRevisionNumber?: number;
  currentProposal?: ChangeRequestProposalSnapshot | null;
  approvedProposalSnapshot?: ChangeRequestProposalSnapshot | null;
  proposalHistory?: ChangeRequestProposalSnapshot[];
  decisionHistory?: ChangeRequestDecisionRecord[];
  execution?: ChangeRequestExecutionRecord | null;
  requesterUid?: string;
  requesterName?: string;
  requesterEmail?: string;
  requesterRole?: 'studio' | ClientPortalRole | string;
  createdByRole?: string;
  createdByName?: string;
  replyCount?: number;
  reopenedAt?: string;
  reopenedByUid?: string;
  reopenedByName?: string;
  reopenReason?: string;
  lastReplyAt?: string;
  lastReplyByRole?: 'studio' | 'client';
  isDemo?: boolean;
  createdBy?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface SupportRequestReply {
  id: string;
  workspaceId: string;
  clientId: string;
  requestId: string;
  authorUid: string;
  authorName: string;
  authorRole: 'studio' | 'client';
  authorType?: 'studio' | 'client';
  body: string;
  message?: string;
  createdAt: string;
}

/**
 * Studio-only internal triage, time tracking, and private assessment drafts for a Support/Change Request.
 * Stored in `/workspaces/{workspaceId}/support_request_internal/{requestId}` and protected
 * by Firestore security rules so it is NEVER readable by client users.
 */
export interface SupportRequestInternal {
  id?: string;
  requestId: string;
  workspaceId: string;
  clientId: string;
  priority: TaskPriority;
  internalPriority?: TaskPriority;
  assigneeName: string;
  assigneeUid?: string | null;
  billingAssessment: SupportRequestBillingAssessment;
  timeSpentMinutes: number;
  legacyUnattributedMinutes?: number | null;
  linkedTaskId: string;
  linkedQuoteId: string;
  internalSummary: string;
  estimatedHours?: number | null;
  estimatedDirectCostMinor?: number | null;
  internalAssessmentNotes?: string;
  draftScopeNotes?: string;
  draftScheduleNotes?: string;
  internalEstimateHours?: number | null;
  internalCostEstimateMinor?: number | null;
  whatChangesDraft?: string;
  affectedDeliverablesDraft?: string;
  proposedAdditionalScopeDraft?: string;
  exclusionsDraft?: string;
  clientAssessmentSummaryDraft?: string;
  scheduleImpactTypeDraft?: ChangeRequestScheduleImpactType;
  baselineProjectTargetDateDraft?: string;
  proposedProjectTargetDateDraft?: string;
  scheduleImpactNoteDraft?: string;
  updatedBy?: string;
  updatedAt: string;
}

/**
 * Studio-only internal notes and time log entries on a Support Request.
 * Stored in `/workspaces/{workspaceId}/support_request_notes/{noteId}` and protected
 * by Firestore security rules so it is NEVER readable by client users.
 */
export interface SupportRequestInternalNote {
  id: string;
  workspaceId: string;
  clientId: string;
  requestId: string;
  authorUid: string;
  authorName: string;
  body: string;
  note?: string;
  minutesLogged: number;
  createdAt: string;
}

export type NotificationCategory =
  | 'requests'
  | 'change_requests'
  | 'quotes'
  | 'projects'
  | 'tasks'
  | 'services'
  | 'billing'
  | 'workspace';

export type NotificationPriority = 'important' | 'normal' | 'informational';

export type NotificationActionStatus =
  | 'open'
  | 'in_progress'
  | 'resolved'
  | 'no_longer_applicable';

export type NotificationCategoryPreferences = Record<NotificationCategory, boolean>;

export interface UserNotificationPreferences {
  categories: NotificationCategoryPreferences;
  byWorkspace?: Record<string, Partial<NotificationCategoryPreferences>>;
  updatedAt?: string;
}

export type PortalNotificationEventType =
  | 'request.created'
  | 'request.public_reply'
  | 'request.awaiting_client'
  | 'request.reopened'
  | 'request.assigned'
  | 'request.resolved'
  | 'request.closed'
  | 'change_request.created'
  | 'change_request.proposal_published'
  | 'change_request.client_decision'
  | 'change_request.completed'
  | 'change_request_proposal_published'
  | 'change_request_approved'
  | 'change_request_declined'
  | 'project.action_requested'
  | 'project.action_completed'
  | 'project.assigned'
  | 'project.status_changed'
  | 'project.deadline_changed'
  | 'quote.awaiting_decision'
  | 'quote.client_decision'
  | 'quote.followup_due'
  | 'task.assigned'
  | 'task.updated'
  | 'service.renewal_upcoming'
  | 'billing.payment_recorded'
  | 'billing.charge_issued'
  | 'billing.charge_voided'
  | 'workspace.member_added'
  | 'workspace.member_removed'
  | 'workspace.role_changed'
  | 'client_invitation_accepted'
  | 'client_membership.revoked'
  | 'website_inquiry_received'
  | 'support_request_created'
  | 'support_request_reply'
  | 'support_request_reopened'
  | 'support_request_status_changed'
  | 'project_client_action_completed'
  | 'quote_accepted'
  | 'quote_declined';

export type NotificationEntityType =
  | 'support_request'
  | 'change_request'
  | 'project'
  | 'quote'
  | 'service'
  | 'task'
  | 'charge'
  | 'payment'
  | 'workspace'
  | 'member';

export interface PortalNotification {
  id: string;
  workspaceId: string;
  recipientScope: 'studio' | 'client' | 'user';
  clientId: string;
  targetClientRole?: 'all' | 'client_admin';
  targetUserUid?: string;
  recipientUserId?: string;
  targetRole?: string;
  category?: NotificationCategory;
  priority?: NotificationPriority;
  actionRequired?: boolean;
  actionType?: string;
  actionLabel?: string;
  actionStatus?: NotificationActionStatus;
  actionResolvedAt?: string;
  groupKey?: string;
  isEssentialAlert?: boolean;
  dedupeKey: string;
  sourceEventId?: string;
  eventType: PortalNotificationEventType;
  title: string;
  summary: string;
  message?: string;
  read?: boolean;
  readAt?: string;
  entityType: NotificationEntityType;
  entityId: string;
  relatedEntityId?: string;
  actionUrl?: string;
  actorUid?: string;
  actorName?: string;
  readByUids: string[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export type StudioInvitationStatus = 'pending' | 'accepted' | 'revoked' | 'expired';

export interface StudioInvitation {
  id: string;
  email: string;
  suggestedStudioName: string;
  tokenHash: string;
  redeemedTokenHash?: string;
  status: StudioInvitationStatus;
  expiresAt: string;
  invitedByUid: string;
  invitedByName: string;
  acceptedByUid?: string;
  acceptedWorkspaceId?: string;
  acceptedAt?: string;
  revokedAt?: string;
  revokedByUid?: string;
  createdAt: string;
  updatedAt: string;
}

export type WorkspaceMemberInvitationStatus = 'pending' | 'accepted' | 'revoked' | 'expired';

export interface WorkspaceMemberInvitation {
  id: string;
  workspaceId: string;
  workspaceName: string;
  email: string;
  fullName?: string;
  role: WorkspaceRole;
  tokenHash: string;
  redeemedTokenHash?: string;
  status: WorkspaceMemberInvitationStatus;
  expiresAt: string;
  invitedByUid: string;
  invitedByName: string;
  acceptedByUid?: string;
  acceptedAt?: string;
  revokedAt?: string;
  revokedByUid?: string;
  createdAt: string;
  updatedAt: string;
}

// ============================================================================
// Time Tracking, Project Effort Budgets, Service Coverage & Owner Cost Models
// ============================================================================

export type TimeEntryClassification = 'included' | 'additional_billable' | 'internal';

export interface TimeEntryRevisionRecord {
  revisionNumber: number;
  editedAt?: string;
  editedByUid?: string;
  editedByName?: string;
  updatedAt?: string;
  updatedByUid?: string;
  updatedByName?: string;
  previousWorkDate: string;
  newWorkDate?: string;
  previousDurationMinutes: number;
  newDurationMinutes?: number;
  previousDescription: string;
  newDescription?: string;
  previousClassification: TimeEntryClassification;
  newClassification?: TimeEntryClassification;
  reason: string;
}

/**
 * Shared studio-only TimeEntry record (`/workspaces/{workspaceId}/time_entries/{entryId}`).
 * Stores duration in integer minutes (`durationMinutes`) to avoid floating-point rounding drift.
 * Does NOT contain member hourly cost rates or private margin figures so operational studio members
 * can read/log time entries without receiving confidential labor cost data.
 */
export interface TimeEntry {
  id: string;
  workspaceId: string;
  clientId: string;
  userId: string;
  userDisplayName: string;
  workDate: string;
  durationMinutes: number;
  description: string;
  projectId: string;
  taskId: string;
  requestId: string;
  changeRequestId: string;
  serviceId: string;
  servicePeriodKey: string;
  classification: TimeEntryClassification;
  timerSessionId?: string;
  startedAt?: string;
  stoppedAt?: string;
  isVoid?: boolean;
  voidReason?: string;
  revisionNumber: number;
  revisionHistory: TimeEntryRevisionRecord[];
  isDemo: boolean;
  createdBy: string;
  createdByName?: string;
  updatedBy: string;
  updatedByName?: string;
  createdAt: string;
  updatedAt: string;
}

/**
 * Persisted running timer per user per workspace (`/workspaces/{workspaceId}/active_timers/{userId}`).
 * Document ID is deterministically `{userId}` so Firestore enforces at most one running timer
 * per user per workspace across tabs and devices without writing every second.
 */
export interface ActiveWorkspaceTimer {
  id: string;
  timerSessionId: string;
  workspaceId: string;
  userId: string;
  userDisplayName: string;
  startedAt: string;
  description: string;
  clientId: string;
  projectId: string;
  taskId: string;
  requestId: string;
  changeRequestId: string;
  serviceId: string;
  servicePeriodKey: string;
  classification: TimeEntryClassification;
  updatedAt: string;
}

/**
 * Owner-only internal hourly labor cost rate per person with effective date
 * (`/workspaces/{workspaceId}/member_cost_rates/{rateId}`).
 * Strictly restricted to `isWorkspaceOwner(workspaceId)` in Firestore security rules.
 */
export interface MemberCostRate {
  id: string;
  workspaceId: string;
  userId: string;
  userDisplayName: string;
  userEmail?: string;
  hourlyCostMinor: number;
  currency: CurrencyCode;
  effectiveFrom: string;
  effectiveTo?: string;
  notes: string;
  isDemo?: boolean;
  createdBy: string;
  updatedBy?: string;
  createdAt: string;
  updatedAt: string;
}

/**
 * Owner-only immutable historical labor cost snapshot for a finalized TimeEntry
 * (`/workspaces/{workspaceId}/time_entry_costs/{entryId}`).
 * Strictly restricted to `isWorkspaceOwner(workspaceId)` (and trusted backend) in Firestore rules.
 */
export interface TimeEntryCostSnapshot {
  id: string;
  workspaceId: string;
  timeEntryId: string;
  entryId?: string;
  userId: string;
  workDate: string;
  durationMinutes: number;
  currency: CurrencyCode;
  hourlyCostMinorSnapshot: number | null;
  laborCostMinor: number | null;
  costStatus: 'known' | 'missing_rate';
  memberCostRateId: string;
  snapshottedAt: string;
  snapshottedBy: string;
}

// ============================================================================
// Leads & Rainbyte Studio Incoming Inquiries Types
// ============================================================================

export type LeadStatus = 'new' | 'contacted' | 'qualified' | 'converted' | 'closed';

export type LeadSource = 'rainbyte_inquiry' | 'manual' | 'website' | string;

export type ManualLeadChannel =
  | 'website'
  | 'email'
  | 'phone'
  | 'referral'
  | 'social_media'
  | 'other';

export interface LeadMarketingConsent {
  granted: true;
  consentVersion?: string;
  recordedAt: string;
}

export interface LeadRawMetadata {
  receivedAt: string;
  submittedAt?: string;
  sourcePage?: string;
  projectOrigin?: string;
  referenceProjectId?: string;
  desiredOutcomes?: string;
  inquiryFingerprint?: string;
  /** Opt-in to studio news given on the website form; absent means not given. */
  marketingConsent?: LeadMarketingConsent;
  clientIp?: string;
  userAgent?: string;
  referer?: string;
}

export interface Lead {
  id: string;
  workspaceId: string;
  inquiryId: string;
  idempotencyKey?: string;
  status: LeadStatus;
  source: LeadSource;
  leadChannel?: ManualLeadChannel;
  contactName: string;
  contactEmail: string;
  contactPhone?: string;
  companyName?: string;
  projectTitle?: string;
  projectBrief: string;
  selectedServices: string[];
  budgetRange?: string;
  targetTimeline?: string;
  portfolioReference?: string;
  internalNotes?: string;
  convertedClientId?: string;
  convertedClientName?: string;
  convertedAt?: string;
  convertedByUid?: string;
  convertedByName?: string;
  closedReason?: string;
  createdByUid?: string;
  createdByName?: string;
  updatedByUid?: string;
  updatedByName?: string;
  isDemo?: boolean;
  rawPayloadMetadata?: LeadRawMetadata;
  createdAt: string;
  updatedAt: string;
}

export interface ManualLeadCreateInput {
  contactName: string;
  contactEmail?: string;
  contactPhone?: string;
  companyName?: string;
  projectTitle?: string;
  projectBrief?: string;
  selectedServices?: string[];
  budgetRange?: string;
  targetTimeline?: string;
  portfolioReference?: string;
  leadChannel?: ManualLeadChannel;
  internalNotes?: string;
}

export interface ManualLeadUpdateInput {
  contactName: string;
  contactEmail?: string;
  contactPhone?: string;
  companyName?: string;
  projectTitle?: string;
  projectBrief?: string;
  selectedServices?: string[];
  budgetRange?: string;
  targetTimeline?: string;
  portfolioReference?: string;
  leadChannel?: ManualLeadChannel;
}




