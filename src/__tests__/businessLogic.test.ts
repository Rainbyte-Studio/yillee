import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { resolvePublicRouteFromLocation } from '../App';
import { NotificationPreferenceToast, Switch } from '../components/Switch';
import {
  buildCopyAppDetailsText,
  buildEarlyAccessMailtoUrl,
  EARLY_ACCESS_EMAIL_SUBJECT,
  OFFICIAL_APP_URL,
  OFFICIAL_MARKETING_URL,
  OFFICIAL_SUPPORT_EMAIL,
  YILLE_APP_META,
} from '../config/appMeta';
import {
  buildSupportMailtoHref,
  YILLE_LEGAL_DOC_META,
  YILLE_PRIVACY_SECTIONS,
  YILLE_SUPPORT_CONFIG,
  YILLE_TERMS_SECTIONS,
} from '../config/legalAndSupportContent';
import {
  addCalendarInterval,
  applyPackageTemplateToDraft,
  assertCrossWorkspaceIntegrity,
  buildClientFacingQuoteDocument,
  calculateAnnualizedDirectCostMinor,
  calculateAnnualizedExpenseScheduleMinor,
  calculateAnnualizedValueMinor,
  calculateLineItemTotalMinor,
  canAccessWorkspace,
  canDeleteSupplier,
  canManageWorkspace,
  computeDashboardMetrics,
  computeExpenseMetricsByCurrency,
  computeOwnerSetupChecklistState,
  computeQuoteTotals,
  createQuoteRevisionDraft,
  createSentQuoteSnapshot,
  deriveChargeStatus,
  deriveExpensePaymentStatus,
  deriveExpenseScheduleRenewalWindow,
  deriveQuoteEffectiveStatus,
  deriveServiceRenewalWindow,
  detectServiceCostOverlap,
  formatAssetTypeLabel,
  formatMoneyMinor,
  formatQuoteRecurringSummary,
  formatSupplierCategoryLabel,
  generateNextQuoteNumber,
  isSharedCostRecord,
  normalizeQuoteLineItem,
  parseAmountToMinor,
  prepareQuoteConversionPlan,
  prepareRecurringExpenseOccurrence,
  prepareServiceRenewalExecution,
  recordQuoteDecisionState,
  resolveAssetType,
  resolvePostSignInAccessState,
  sanitizeSharedApplicationOrigin,
  validateExpensePaymentAllocation,
  validatePaymentAllocation,
  buildClientPortalChargeProjection,
  buildClientPortalProjectProjection,
  buildClientPortalQuoteProjection,
  buildClientPortalServiceProjection,
  buildPortalProjectProjection,
  buildPortalQuoteProjection,
  buildPortalInvitationUrl,
  buildStudioInvitationUrl,
  canAccessClientPortalSection,
  canClientAdminInviteMembers,
  computeClientPortalOverviewMetrics,
  computeDeterministicClientMembershipId,
  createDefaultWorkspacePortalConfig,
  generateNextSupportRequestNumber,
  generateSecureInvitationToken,
  hashInvitationTokenSync,
  parsePortalInvitationTokenFromLocation,
  parseStudioInvitationTokenFromLocation,
  prepareServiceChangeOrNonRenewalRequest,
  validateInvitationRedemption,
  buildPortalServicePricingProjection,
  validateClientPortalQuoteDecision,
  NEW_SERVICE_MODAL_SUBTITLE,
  EDIT_SERVICE_MODAL_SUBTITLE,
  buildInitialServiceFormState,
  applyExplicitServicePrefill,
  handleServiceFormClientChange,
  recalculateServiceFormDates,
  validateAndBuildServicePayload,
  getWorkspaceTodayISO,
  resolveServiceBillingType,
  buildInitialCatalogItemFormState,
  validateAndBuildCatalogItemPayload,
  applyCatalogItemToServiceFormState,
  createQuoteLineItemFromCatalogItem,
  hasServiceBillingHistory,
  deriveServiceBillingSummary,
  prepareOneTimeServiceCharge,
  prepareRecurringServicePeriodCharge,
  resolveRequestType,
  resolveChangeWorkflowState,
  mapChangeWorkflowToSupportStatus,
  formatChangeWorkflowLabel,
  formatScopeAssessmentLabel,
  formatScheduleImpactLabel,
  formatClientPortalChangeStatusLabel,
  validateChangeRequestProjectLink,
  prepareReclassifySupportRequestAsChangeRequest,
  validateChangeRequestAssessmentForProposal,
  prepareChangeProposalPublication,
  evaluateChangeProposalEligibility,
  prepareChangeProposalDecision,
  detectProjectTargetDateConflict,
  prepareChangeRequestExecutionPlan,
  deriveChangeRequestBillingSummary,
  prepareChangeRequestCharge,
  formatDurationMinutes,
  formatHoursDecimal,
  parseDurationInputToMinutes,
  formatTimeEntryClassificationLabel,
  buildServiceCoveragePeriods,
  resolveServicePeriodKeyForWorkDate,
  resolveAndValidateTimeEntryContext,
  validateAndPrepareTimeEntry,
  prepareTimeEntryUpdate,
  prepareStartWorkspaceTimer,
  computeElapsedTimerMinutes,
  prepareStopWorkspaceTimer,
  resolveTaskTimeBreakdown,
  resolveSupportRequestTimeBreakdown,
  computeScopedTimeAggregation,
  computeProjectBudgetSummary,
  prepareProjectEffortBudgetUpdate,
  prepareApplyChangeRequestHoursToProjectBudget,
  prepareServiceAllowanceUpdate,
  computeServiceEffortSummary,
  validateAndPrepareMemberCostRate,
  resolveApplicableMemberCostRate,
  buildTimeEntryCostSnapshot,
  computeProjectFinancialEffortSummary,
  computeServiceFinancialEffortSummary,
  exportTimeEntriesToCsv,
  buildQuoteFollowUpReminderNotification,
  computeQuotesSalesSummary,
  deriveQuoteFollowUpState,
  filterQuotesForStudioView,
  findObsoleteQuoteFollowUpNotificationIds,
  formatQuoteContactChannelLabel,
  formatQuoteDeclineReasonLabel,
  isQuoteEligibleForSalesFollowUp,
  isValidEmail,
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  prepareQuoteCommunicationLog,
  prepareQuoteFollowUpTaskPlan,
  prepareQuoteFollowUpUpdate,
  sanitizeFirebaseAuthErrorMessage,
  validateLoginInput,
  validatePasswordResetInput,
  validatePasswordStrength,
  validateRegistrationInput,
  parseInvitationInput,
  validateWorkspaceName,
  buildPortalNotificationRecord,
  computeDeterministicNotificationId,
  resolveNotificationCategory,
  shouldSuppressSelfNotification,
  isNotificationUnreadForUser,
  filterNotificationsForRecipient,
  computeUnreadNotificationCount,
  formatNotificationRelativeTime,
  validateAndResolveNotificationNavigation,
  buildServiceRenewalUpcomingNotificationHook,
  buildWorkspaceMemberInvitationUrl,
  parseWorkspaceMemberInvitationTokenFromLocation,
  validateWorkspaceMemberInvitationInput,
  classifyEmailActionError,
  buildSafeActionCodeSettings,
  validateClientInvitationRedemption,
  ALL_NOTIFICATION_CATEGORIES,
  DEFAULT_NOTIFICATION_CATEGORY_PREFERENCES,
  createDefaultUserNotificationPreferences,
  resolveEffectiveNotificationPreferences,
  getWorkspaceNotificationOverrides,
  hasWorkspaceNotificationOverride,
  countWorkspaceNotificationOverrides,
  updateNotificationPreferenceState,
  resetWorkspaceNotificationPreferencesState,
  isEssentialNotificationEvent,
  shouldDeliverNotificationForPreferences,
  resolveNotificationPriority,
  resolveNotificationActionMetadata,
  evaluateNotificationActionState,
  getActiveActionRequiredNotifications,
  computeActionRequiredCount,
  resolveNotificationEventFamily,
  computeNotificationGroupKey,
  groupNotificationsSmart,
  DISCONNECT_GOOGLE_MODAL_COPY,
  inspectUserAuthProviders,
  validateChangeEmailInput,
  validateProviderUnlinkSafety,
  validatePasswordChangeInput,
  buildSynchronizedUserProfileUpdate,
} from '../domain/businessLogic';
import {
  computeDeterministicWorkspaceId,
  validateWorkspaceNameString,
} from '../server/workspaceProvisioningService';
import {
  ActiveWorkspaceTimer,
  Charge,
  Client,
  ClientInvitation,
  ClientMembership,
  Expense,
  ExpensePayment,
  MemberCostRate,
  PackageTemplate,
  Payment,
  PortalChargeProjection,
  PortalNotification,
  PortalProjectProjection,
  PortalQuoteProjection,
  PortalServicePricingProjection,
  PortalServiceProjection,
  Project,
  Quote,
  RecurringExpenseSchedule,
  RenewalRecord,
  Service,
  ServiceCatalogItem,
  Supplier,
  SupportRequest,
  SupportRequestInternal,
  Task,
  TimeEntry,
  TimeEntryCostSnapshot,
  Website,
  Workspace,
  WorkspaceMember,
  WorkspacePortalConfig,
} from '../types/domain';

describe('Yillee Core Business Logic & Validation Suite', () => {
  // 1. Workspace Isolation and Role Enforcement
  describe('1. Workspace isolation and role enforcement', () => {
    const rainbyteOwner: WorkspaceMember = {
      userId: 'user_nikos',
      workspaceId: 'ws_rainbyte',
      workspaceName: 'Rainbyte Studio',
      email: 'nikos@rainbyte.gr',
      displayName: 'Nikos',
      role: 'owner',
      addedBy: 'user_nikos',
      createdAt: '2026-11-01T10:00:00Z',
      updatedAt: '2026-11-01T10:00:00Z',
    };

    const rainbyteMember: WorkspaceMember = {
      userId: 'user_maria',
      workspaceId: 'ws_rainbyte',
      workspaceName: 'Rainbyte Studio',
      email: 'maria@rainbyte.gr',
      displayName: 'Maria',
      role: 'member',
      addedBy: 'user_nikos',
      createdAt: '2026-11-01T10:00:00Z',
      updatedAt: '2026-11-01T10:00:00Z',
    };

    const secondWorkspaceOwner: WorkspaceMember = {
      userId: 'user_alex',
      workspaceId: 'ws_aegean',
      workspaceName: 'Aegean Digital',
      email: 'alex@aegean.gr',
      displayName: 'Alex',
      role: 'owner',
      addedBy: 'user_alex',
      createdAt: '2026-11-01T10:00:00Z',
      updatedAt: '2026-11-01T10:00:00Z',
    };

    it('grants full management only to workspace Owner of the matching workspace', () => {
      expect(canAccessWorkspace(rainbyteOwner, 'ws_rainbyte')).toBe(true);
      expect(canManageWorkspace(rainbyteOwner, 'ws_rainbyte')).toBe(true);

      // Member has operational access but NOT management privileges
      expect(canAccessWorkspace(rainbyteMember, 'ws_rainbyte')).toBe(true);
      expect(canManageWorkspace(rainbyteMember, 'ws_rainbyte')).toBe(false);
    });

    it('strictly isolates two workspaces and rejects cross-workspace access', () => {
      expect(canAccessWorkspace(rainbyteOwner, 'ws_aegean')).toBe(false);
      expect(canManageWorkspace(rainbyteOwner, 'ws_aegean')).toBe(false);
      expect(canAccessWorkspace(secondWorkspaceOwner, 'ws_rainbyte')).toBe(false);

      expect(() =>
        assertCrossWorkspaceIntegrity('ws_rainbyte', [
          { workspaceId: 'ws_rainbyte' },
          { workspaceId: 'ws_aegean' },
        ])
      ).toThrow(/Cross-workspace reference rejected/);
    });
  });

  // 2. Partial Payments and Outstanding Balances
  describe('2. Partial payments, integer minor units, and over-allocation prevention', () => {
    const projectCharge: Charge = {
      id: 'chg_1',
      workspaceId: 'ws_rainbyte',
      clientId: 'cli_1',
      sourceType: 'project',
      sourceId: 'prj_1',
      description: 'E-commerce project fee',
      issueDate: '2026-11-01',
      dueDate: '2026-11-15',
      currency: 'EUR',
      amountMinor: 200000, // €2,000.00
      paidMinor: 0,
      remainingMinor: 200000,
      isVoid: false,
      voidReason: '',
      externalInvoiceRef: '',
      isDemo: false,
      createdBy: 'user_nikos',
      createdAt: '2026-11-01T10:00:00Z',
      updatedAt: '2026-11-01T10:00:00Z',
    };

    it('parses and formats minor units without floating-point drift', () => {
      expect(parseAmountToMinor('2000')).toBe(200000);
      expect(parseAmountToMinor('19.99')).toBe(1999);
      expect(parseAmountToMinor('0.10')).toBe(10);
      expect(formatMoneyMinor(200000, 'EUR')).toBe('€2,000.00');
      expect(formatMoneyMinor(2500, 'EUR')).toBe('€25.00');
    });

    it('allocates multiple partial payments accurately and rejects over-allocation', () => {
      // First partial payment: €1,200.00
      const firstAlloc = validatePaymentAllocation(projectCharge, 120000, 'EUR');
      expect(firstAlloc.valid).toBe(true);
      expect(firstAlloc.nextPaidMinor).toBe(120000);
      expect(firstAlloc.nextRemainingMinor).toBe(80000); // €800.00 remaining

      const afterFirst: Charge = {
        ...projectCharge,
        paidMinor: firstAlloc.nextPaidMinor,
        remainingMinor: firstAlloc.nextRemainingMinor,
      };
      expect(deriveChargeStatus(afterFirst, '2026-11-03')).toBe('partially_paid');

      // Over-allocation attempt: €900.00 against €800.00 remaining
      const overAlloc = validatePaymentAllocation(afterFirst, 90000, 'EUR');
      expect(overAlloc.valid).toBe(false);
      expect(overAlloc.error).toMatch(/Over-allocation is not allowed/);

      // Second payment settling the exact €800.00 remaining balance
      const secondAlloc = validatePaymentAllocation(afterFirst, 80000, 'EUR');
      expect(secondAlloc.valid).toBe(true);
      expect(secondAlloc.nextPaidMinor).toBe(200000);
      expect(secondAlloc.nextRemainingMinor).toBe(0);
    });
  });

  // 3. Overdue Calculations
  describe('3. Overdue charge status derivation', () => {
    const baseCharge: Charge = {
      id: 'chg_overdue_test',
      workspaceId: 'ws_rainbyte',
      clientId: 'cli_1',
      sourceType: 'service_renewal',
      sourceId: 'srv_1',
      description: 'Annual Hosting',
      issueDate: '2026-10-01',
      dueDate: '2026-10-15',
      currency: 'EUR',
      amountMinor: 30000,
      paidMinor: 10000,
      remainingMinor: 20000,
      isVoid: false,
      voidReason: '',
      externalInvoiceRef: '',
      isDemo: false,
      createdBy: 'user_nikos',
      createdAt: '2026-10-01T10:00:00Z',
      updatedAt: '2026-10-01T10:00:00Z',
    };

    it('marks charge as partially_paid on or before dueDate, and overdue after dueDate', () => {
      expect(deriveChargeStatus(baseCharge, '2026-10-15')).toBe('partially_paid');
      expect(deriveChargeStatus(baseCharge, '2026-10-16')).toBe('overdue');
      expect(deriveChargeStatus({ ...baseCharge, paidMinor: 30000, remainingMinor: 0 }, '2026-10-20')).toBe('paid');
      expect(deriveChargeStatus({ ...baseCharge, isVoid: true }, '2026-10-20')).toBe('void');
    });
  });

  // 4 & 5. Annual, Two-Year Renewals, Month-End, and Leap-Day Handling
  describe('4 & 5. Calendar-based annual/two-year renewals, month-end, and leap-day handling', () => {
    it('clamps month-end dates safely across short months and leap years', () => {
      // Jan 31 in non-leap year 2025 -> Feb 28, 2025
      expect(addCalendarInterval('2025-01-31', 'monthly')).toBe('2025-02-28');
      // Jan 31 in leap year 2024 -> Feb 29, 2024
      expect(addCalendarInterval('2024-01-31', 'monthly')).toBe('2024-02-29');
      // May 31 + 1 month -> June 30
      expect(addCalendarInterval('2026-05-31', 'monthly')).toBe('2026-06-30');
    });

    it('handles leap day (Feb 29) safely for annual and two-year (biennial) renewals', () => {
      // Leap day 2024 + 1 year (annual) -> 2025-02-28
      expect(addCalendarInterval('2024-02-29', 'annual')).toBe('2025-02-28');
      // Leap day 2024 + 2 years (every two years) -> 2026-02-28
      expect(addCalendarInterval('2024-02-29', 'biennial')).toBe('2026-02-28');
      // Standard annual & biennial progression
      expect(addCalendarInterval('2026-11-03', 'annual')).toBe('2027-11-03');
      expect(addCalendarInterval('2026-11-03', 'biennial')).toBe('2028-11-03');
    });

    it('computes annualized value and direct cost across monthly, annual, and biennial intervals', () => {
      expect(
        calculateAnnualizedValueMinor({
          sellingPriceMinor: 5000, // €50/mo
          billingInterval: 'monthly',
          status: 'active',
        })
      ).toBe(60000); // €600/yr

      expect(
        calculateAnnualizedValueMinor({
          sellingPriceMinor: 30000, // €300/yr
          billingInterval: 'annual',
          status: 'active',
        })
      ).toBe(30000);

      expect(
        calculateAnnualizedValueMinor({
          sellingPriceMinor: 5000, // €50 / 2 years
          billingInterval: 'biennial',
          status: 'active',
        })
      ).toBe(2500); // €25/yr

      expect(
        calculateAnnualizedDirectCostMinor({
          directCostMinor: 2000,
          billingInterval: 'biennial',
          status: 'active',
        })
      ).toBe(1000);
    });
  });

  // 6 & 7. Duplicate Renewal Prevention and Immutable Historical Prices
  describe('6 & 7. Idempotent renewal creation and historical price immutability', () => {
    const baseService: Service = {
      id: 'srv_hosting_1',
      workspaceId: 'ws_rainbyte',
      clientId: 'cli_1',
      websiteId: 'web_1',
      name: 'Managed Hosting & Support',
      category: 'hosting',
      sellingPriceMinor: 30000, // €300.00
      directCostMinor: 7200, // €72.00
      currency: 'EUR',
      billingInterval: 'annual',
      startDate: '2025-11-10',
      coverageStartDate: '2025-11-10',
      coverageEndDate: '2026-11-10',
      nextRenewalDate: '2026-11-10',
      paymentDueDate: '2026-11-10',
      provider: 'Hetzner',
      providerRenewalDate: '2026-11-10',
      providerAutoRenew: true,
      status: 'active',
      notes: '',
      isDemo: false,
      createdBy: 'user_nikos',
      createdAt: '2025-11-10T10:00:00Z',
      updatedAt: '2025-11-10T10:00:00Z',
    };

    it('prevents duplicate renewals when retried for the same period', () => {
      const firstRun = prepareServiceRenewalExecution({
        service: baseService,
        existingRenewals: [],
        actorUid: 'user_nikos',
        nowISO: '2026-11-03T10:00:00Z',
        issueDateISO: '2026-11-03',
      });

      expect(firstRun.alreadyExists).toBe(false);
      expect(firstRun.renewalRecord.coverageStart).toBe('2026-11-10');
      expect(firstRun.renewalRecord.coverageEnd).toBe('2027-11-10');
      expect(firstRun.renewalRecord.sellingPriceMinor).toBe(30000);

      // Retry with the created renewal record in existingRenewals
      const retryRun = prepareServiceRenewalExecution({
        service: baseService,
        existingRenewals: [firstRun.renewalRecord],
        actorUid: 'user_nikos',
        nowISO: '2026-11-03T10:01:00Z',
        issueDateISO: '2026-11-03',
      });
      expect(retryRun.alreadyExists).toBe(true);
      expect(retryRun.renewalRecord.id).toBe(firstRun.renewalRecord.id);
      expect(retryRun.chargeRecord.id).toBe(firstRun.chargeRecord.id);
    });

    it('keeps historical renewal prices unchanged when current service price is edited later', () => {
      const firstRun = prepareServiceRenewalExecution({
        service: baseService,
        existingRenewals: [],
        actorUid: 'user_nikos',
        nowISO: '2026-11-03T10:00:00Z',
        issueDateISO: '2026-11-03',
      });

      const historicalRenewals: RenewalRecord[] = [firstRun.renewalRecord];

      // Studio raises current service price from €300 to €380 for future cycles
      const updatedService: Service = {
        ...baseService,
        ...firstRun.updatedServiceFields,
        sellingPriceMinor: 38000,
        directCostMinor: 8500,
      };

      // Verify past renewal snapshot still holds €300.00 (30000) and €72.00 (7200)
      expect(historicalRenewals[0].sellingPriceMinor).toBe(30000);
      expect(historicalRenewals[0].directCostMinor).toBe(7200);

      // Next cycle uses the new €380.00 price
      const nextCycle = prepareServiceRenewalExecution({
        service: updatedService,
        existingRenewals: historicalRenewals,
        actorUid: 'user_nikos',
        nowISO: '2027-11-03T10:00:00Z',
        issueDateISO: '2027-11-03',
      });
      expect(nextCycle.alreadyExists).toBe(false);
      expect(nextCycle.renewalRecord.sellingPriceMinor).toBe(38000);
      expect(historicalRenewals[0].sellingPriceMinor).toBe(30000);
    });
  });

  // 8. Dashboard Totals Matching Underlying Records
  describe('8. Overview dashboard calculations match underlying records', () => {
    it('accurately computes cash received this month, outstanding, overdue, and annualized recurring value', () => {
      const charges: Charge[] = [
        {
          id: 'c1',
          workspaceId: 'ws_rainbyte',
          clientId: 'cli_1',
          sourceType: 'project',
          sourceId: 'p1',
          description: 'E-commerce project start',
          issueDate: '2026-10-15',
          dueDate: '2026-11-10',
          currency: 'EUR',
          amountMinor: 200000,
          paidMinor: 120000,
          remainingMinor: 80000,
          isVoid: false,
          voidReason: '',
          externalInvoiceRef: '',
          isDemo: false,
          createdBy: 'u1',
          createdAt: '2026-10-15T00:00:00Z',
          updatedAt: '2026-11-01T00:00:00Z',
        },
        {
          id: 'c2',
          workspaceId: 'ws_rainbyte',
          clientId: 'cli_1',
          sourceType: 'service_renewal',
          sourceId: 's1',
          description: 'Overdue hosting charge',
          issueDate: '2026-10-01',
          dueDate: '2026-10-20',
          currency: 'EUR',
          amountMinor: 30000,
          paidMinor: 0,
          remainingMinor: 30000,
          isVoid: false,
          voidReason: '',
          externalInvoiceRef: '',
          isDemo: false,
          createdBy: 'u1',
          createdAt: '2026-10-01T00:00:00Z',
          updatedAt: '2026-10-01T00:00:00Z',
        },
      ];

      const payments: Payment[] = [
        {
          id: 'pay1',
          workspaceId: 'ws_rainbyte',
          clientId: 'cli_1',
          chargeId: 'c1',
          amountMinor: 120000, // €1,200 received in Nov 2026
          currency: 'EUR',
          paymentDate: '2026-11-02',
          method: 'bank_transfer',
          reference: 'SEPA-1',
          notes: '',
          isCorrection: false,
          isDemo: false,
          createdBy: 'u1',
          createdAt: '2026-11-02T00:00:00Z',
        },
      ];

      const services: Service[] = [
        {
          id: 's1',
          workspaceId: 'ws_rainbyte',
          clientId: 'cli_1',
          websiteId: 'w1',
          name: 'Hosting & Support',
          category: 'hosting',
          sellingPriceMinor: 30000, // €300/yr
          directCostMinor: 7200,
          currency: 'EUR',
          billingInterval: 'annual',
          startDate: '2025-11-15',
          coverageStartDate: '2025-11-15',
          coverageEndDate: '2026-11-15',
          nextRenewalDate: '2026-11-15',
          paymentDueDate: '2026-11-15',
          provider: 'Hetzner',
          providerRenewalDate: '2026-11-15',
          providerAutoRenew: true,
          status: 'active',
          notes: '',
          isDemo: false,
          createdBy: 'u1',
          createdAt: '2025-11-15T00:00:00Z',
          updatedAt: '2025-11-15T00:00:00Z',
        },
        {
          id: 's2',
          workspaceId: 'ws_rainbyte',
          clientId: 'cli_1',
          websiteId: 'w1',
          name: 'Domain .gr',
          category: 'domain',
          sellingPriceMinor: 2500, // €25/yr
          directCostMinor: 1350,
          currency: 'EUR',
          billingInterval: 'annual',
          startDate: '2025-11-28',
          coverageStartDate: '2025-11-28',
          coverageEndDate: '2026-11-28',
          nextRenewalDate: '2026-11-28',
          paymentDueDate: '2026-11-28',
          provider: 'Papaki',
          providerRenewalDate: '2026-11-28',
          providerAutoRenew: true,
          status: 'active',
          notes: '',
          isDemo: false,
          createdBy: 'u1',
          createdAt: '2025-11-28T00:00:00Z',
          updatedAt: '2025-11-28T00:00:00Z',
        },
      ];

      const projects: Project[] = [
        {
          id: 'p1',
          workspaceId: 'ws_rainbyte',
          clientId: 'cli_1',
          name: 'Kallisto E-Commerce',
          description: '',
          projectType: 'ecommerce',
          status: 'awaiting_client',
          agreedFeeMinor: 200000,
          currency: 'EUR',
          startDate: '2026-10-15',
          targetDate: '2026-11-20',
          websiteId: 'w1',
          initialChargeId: 'c1',
          notes: '',
          checklist: [],
          isDemo: false,
          createdBy: 'u1',
          createdAt: '2026-10-15T00:00:00Z',
          updatedAt: '2026-10-15T00:00:00Z',
        },
      ];

      const tasks: Task[] = [];

      const summary = computeDashboardMetrics({
        charges,
        payments,
        services,
        projects,
        tasks,
        referenceDateISO: '2026-11-03',
        primaryCurrency: 'EUR',
      });

      expect(summary.primaryTotals.paymentsThisMonthMinor).toBe(120000); // €1,200.00
      expect(summary.primaryTotals.outstandingBalanceMinor).toBe(110000); // €800 + €300 = €1,100.00
      expect(summary.primaryTotals.overdueBalanceMinor).toBe(30000); // €300.00 overdue
      expect(summary.primaryTotals.annualizedRecurringMinor).toBe(32500); // €300 + €25 = €325.00
      expect(summary.primaryTotals.annualizedDirectCostMinor).toBe(8550); // €72 + €13.50 = €85.50
      expect(summary.projectsAwaitingClient).toHaveLength(1);
      expect(summary.upcomingRenewals).toHaveLength(2);
      expect(summary.overdueCharges).toHaveLength(1);
    });
  });

  // 9. Digital Asset Backward-Compatible Type Resolution
  describe('9. Digital asset backward-compatible type resolution', () => {
    const legacyWebsite: Website = {
      id: 'web_legacy_1',
      workspaceId: 'ws_rainbyte',
      clientId: 'cli_1',
      name: 'Studio Portfolio Site',
      url: 'https://example.gr',
      platform: 'Astro / Tailwind',
      hostingProvider: 'Cloudflare Pages',
      registrar: 'Papaki',
      status: 'live',
      ownershipBilling: 'studio_managed',
      credentialRef: '1Password // Vault',
      notes: '',
      isDemo: false,
      createdBy: 'u1',
      createdAt: '2026-06-01T00:00:00Z',
      updatedAt: '2026-06-01T00:00:00Z',
    };

    it('defaults legacy website records without explicit assetType to website', () => {
      expect(resolveAssetType(legacyWebsite)).toBe('website');
      expect(formatAssetTypeLabel(resolveAssetType(legacyWebsite))).toBe('Website');
    });

    it('identifies ecommerce_store from reliable existing platform or linked ecommerce project data', () => {
      const wooCommerceLegacy: Website = {
        ...legacyWebsite,
        platform: 'WooCommerce / WordPress',
      };
      expect(resolveAssetType(wooCommerceLegacy)).toBe('ecommerce_store');
      expect(formatAssetTypeLabel('ecommerce_store')).toBe('E-commerce store');
    });

    it('respects explicit assetType when set on a digital asset record', () => {
      const webAppAsset: Website = {
        ...legacyWebsite,
        assetType: 'web_application',
      };
      expect(resolveAssetType(webAppAsset)).toBe('web_application');
      expect(formatAssetTypeLabel('web_application')).toBe('Web application');
      expect(formatAssetTypeLabel('custom')).toBe('Custom');
    });
  });

  // 10. About Yillee Diagnostics Copy Safety & Internal Routes
  describe('10. About Yillee diagnostics copy safety and metadata integrity', () => {
    it('exports centralized build-time version, internal routes, and formats strictly safe diagnostics', () => {
      expect(YILLE_APP_META.productName).toBe('Yillee');
      const packageVersion = JSON.parse(
        fs.readFileSync(path.join(process.cwd(), 'package.json'), 'utf8')
      ).version;
      expect(YILLE_APP_META.version).toBe(packageVersion);
      expect(YILLE_APP_META.releaseChannel).toBe('Beta');
      expect(YILLE_APP_META.creatorAttribution).toBe('Built by Rainbyte Studio');
      expect(YILLE_APP_META.country).toBe('Greece');
      expect(YILLE_APP_META.supportEmail).toBe('help@rainbyte.studio');
      expect(YILLE_APP_META.supportPath).toBe('/support');
      expect(YILLE_APP_META.privacyPath).toBe('/privacy');
      expect(YILLE_APP_META.termsPath).toBe('/terms');

      const copied = buildCopyAppDetailsText(YILLE_APP_META, {
        browserNameAndVersion: 'Chrome 131',
        osFamily: 'macOS',
      });

      expect(copied).toContain('Product: Yillee');
      expect(copied).toContain(`Version: ${packageVersion}`);
      expect(copied).toContain('Release channel: Beta');
      expect(copied).toContain(`Build: ${YILLE_APP_META.buildId} (${YILLE_APP_META.buildTimestampISO})`);
      expect(copied).toContain('Browser: Chrome 131');
      expect(copied).toContain('OS: macOS');
      // Verify exactly 6 lines of non-sensitive diagnostic fields
      expect(copied.split('\n')).toHaveLength(6);
    });
  });

  // 11. Public Routes (/support, /privacy, /terms), Mailto Encoding & Legal Draft Status
  describe('11. Public routes, mailto URL encoding, and legal draft metadata', () => {
    it('resolves /support, /privacy, and /terms routes directly without matching private workspace paths', () => {
      expect(resolvePublicRouteFromLocation('/support', '')).toBe('support');
      expect(resolvePublicRouteFromLocation('/privacy', '')).toBe('privacy');
      expect(resolvePublicRouteFromLocation('/terms', '')).toBe('terms');
      expect(resolvePublicRouteFromLocation('/', '#support')).toBe('support');
      expect(resolvePublicRouteFromLocation('/', '#clients')).toBeNull();
      expect(resolvePublicRouteFromLocation('/', '')).toBeNull();
    });

    it('builds properly URL-encoded mailto links for issue reports and feature suggestions without sensitive data', () => {
      const issueHref = buildSupportMailtoHref('issue');
      expect(issueHref.startsWith('mailto:help@rainbyte.studio?subject=')).toBe(true);
      expect(issueHref).toContain(encodeURIComponent('Yillee — Issue report'));
      expect(issueHref).toContain(encodeURIComponent('- What were you trying to do?'));
      expect(issueHref).toContain(encodeURIComponent('- Steps to reproduce:'));
      expect(issueHref).toContain(encodeURIComponent('- App version / build, if available:'));

      const featureHref = buildSupportMailtoHref('feature');
      expect(featureHref.startsWith('mailto:help@rainbyte.studio?subject=')).toBe(true);
      expect(featureHref).toContain(encodeURIComponent('Yillee — Feature suggestion'));
      expect(featureHref).toContain(encodeURIComponent('- What would you like to do?'));
      expect(featureHref).toContain(encodeURIComponent('- How do you handle this today?'));
      expect(featureHref).toContain(encodeURIComponent('- How would this help your work?'));

      expect(YILLE_SUPPORT_CONFIG.safetyReminder).toBe(
        'Please do not include passwords, payment details, or confidential client information.'
      );
    });

    it('maintains explicit draft status and static revision metadata on Privacy Policy and Terms of Service', () => {
      expect(YILLE_LEGAL_DOC_META.productName).toBe('Yillee');
      expect(YILLE_LEGAL_DOC_META.draftNotice).toBe(
        'Draft — under review before commercial launch.'
      );
      expect(YILLE_LEGAL_DOC_META.documentVersion).toBe('0.2.0-draft.1');
      expect(YILLE_LEGAL_DOC_META.revisionDateISO).toBe('2026-11-03');
      expect(YILLE_PRIVACY_SECTIONS.length).toBeGreaterThanOrEqual(6);
      expect(YILLE_TERMS_SECTIONS.length).toBeGreaterThanOrEqual(6);
    });
  });

  // 12. Quotes & Reusable Package Templates Verification Suite
  describe('12. Quotes & reusable package templates: calculations, historical snapshots, revisions, and conversion', () => {
    const sampleWorkspace: Workspace = {
      id: 'ws_rainbyte',
      name: 'Rainbyte Studio',
      slug: 'rainbyte-studio',
      ownerId: 'u_owner_1',
      defaultCurrency: 'EUR',
      timezone: 'Europe/Athens',
      dateFormat: 'DD/MM/YYYY',
      contactEmail: 'hello@rainbyte.studio',
      contactPhone: '+30 210 555 0100',
      billingAddress: 'Athens, Greece',
      taxId: 'EL123456789',
      logoText: 'RB',
      hasDemoData: false,
      createdAt: '2026-11-01T10:00:00Z',
      updatedAt: '2026-11-01T10:00:00Z',
    };

    const sampleClient: Client = {
      id: 'cli_kallisto',
      workspaceId: 'ws_rainbyte',
      name: 'Kallisto Ceramics Athens',
      contactName: 'Eleni Papadopoulou',
      email: 'eleni@kallistoceramics.gr',
      phone: '+30 210 555 0192',
      billingAddress: 'Archelaou 18, Pangrati, 116 35 Athens',
      taxId: 'EL099887766',
      status: 'active',
      notes: 'VIP Studio Client',
      isDemo: false,
      createdBy: 'u_owner_1',
      createdAt: '2026-11-01T10:00:00Z',
      updatedAt: '2026-11-01T10:00:00Z',
    };

    const sampleTemplate: PackageTemplate = {
      id: 'tpl_web_care',
      workspaceId: 'ws_rainbyte',
      name: 'Website Design & Annual Care',
      description: 'Custom website build with annual managed hosting and support.',
      currency: 'EUR',
      defaultValidityDays: 30,
      defaultLineItems: [
        normalizeQuoteLineItem({
          id: 'li_1',
          itemType: 'one_time',
          description: 'Website design and development',
          quantity: 1,
          unitPriceMinor: 150000, // €1,500.00
          lineTotalMinor: 150000,
        }),
        normalizeQuoteLineItem({
          id: 'li_2',
          itemType: 'recurring',
          description: 'Annual Care & Managed Hosting',
          quantity: 1,
          unitPriceMinor: 25000, // €250.00 / yr
          lineTotalMinor: 25000,
          billingInterval: 'annual',
          serviceCategory: 'hosting',
          startConditionNote: 'Starts upon website launch',
        }),
      ],
      defaultTaxHandlingStatement: 'Prices exclude applicable VAT (24%).',
      defaultScopeAndDeliverables: 'Custom design, responsive build, CMS setup, and deployment.',
      defaultExclusions: 'Paid font licenses and commercial photography.',
      defaultPaymentTerms: '50% deposit upon acceptance, 50% upon launch.',
      defaultRecurringStartConditions:
        'Annual Care begins upon launch or explicit client activation.',
      status: 'active',
      isDemo: false,
      createdBy: 'u_owner_1',
      createdAt: '2026-11-01T10:00:00Z',
      updatedAt: '2026-11-01T10:00:00Z',
    };

    const baseDraftQuote: Quote = {
      id: 'quo_1',
      workspaceId: 'ws_rainbyte',
      clientId: 'cli_kallisto',
      quoteNumber: 'Q-2026-001',
      revisionNumber: 1,
      rootQuoteId: 'quo_1',
      previousRevisionQuoteId: '',
      supersededByQuoteId: '',
      isCurrentRevision: true,
      title: 'Website Design & Annual Care',
      status: 'draft',
      currency: 'EUR',
      issueDate: '2026-11-03',
      validUntilDate: '2026-12-03',
      lineItems: sampleTemplate.defaultLineItems,
      oneTimeTotalMinor: 150000,
      recurringMonthlyMinor: 0,
      recurringAnnualMinor: 25000,
      recurringBiennialMinor: 0,
      annualizedRecurringEstimateMinor: 25000,
      taxHandlingStatement: sampleTemplate.defaultTaxHandlingStatement,
      scopeAndDeliverables: sampleTemplate.defaultScopeAndDeliverables,
      exclusions: sampleTemplate.defaultExclusions,
      paymentTerms: sampleTemplate.defaultPaymentTerms,
      recurringStartConditions: sampleTemplate.defaultRecurringStartConditions,
      clientFacingNotes: 'Thank you for considering Rainbyte Studio.',
      internalNotes: 'CONFIDENTIAL: Internal margin target is 78%. Provider Hetzner €6/mo.',
      issuerSnapshot: null,
      clientSnapshot: null,
      sentAt: '',
      sentBy: '',
      decisionAt: '',
      decisionDate: '',
      decisionBy: '',
      decisionByName: '',
      decisionReference: '',
      conversion: null,
      isDemo: false,
      createdBy: 'u_owner_1',
      updatedBy: 'u_owner_1',
      createdAt: '2026-11-03T10:00:00Z',
      updatedAt: '2026-11-03T10:00:00Z',
    };

    it('calculates integer minor-unit line items and keeps one-time and recurring totals strictly separated', () => {
      expect(calculateLineItemTotalMinor(2, 75000)).toBe(150000);
      const totals = computeQuoteTotals([
        normalizeQuoteLineItem({
          id: 'item_ot',
          itemType: 'one_time',
          description: 'Website design and development',
          quantity: 1,
          unitPriceMinor: 150000,
          lineTotalMinor: 150000,
        }),
        normalizeQuoteLineItem({
          id: 'item_mo',
          itemType: 'recurring',
          description: 'Monthly Support Retainer',
          quantity: 1,
          unitPriceMinor: 10000, // €100/mo -> €1,200/yr
          lineTotalMinor: 10000,
          billingInterval: 'monthly',
          serviceCategory: 'support',
        }),
        normalizeQuoteLineItem({
          id: 'item_yr',
          itemType: 'recurring',
          description: 'Annual Care',
          quantity: 1,
          unitPriceMinor: 25000, // €250/yr
          lineTotalMinor: 25000,
          billingInterval: 'annual',
          serviceCategory: 'hosting',
        }),
        normalizeQuoteLineItem({
          id: 'item_bi',
          itemType: 'recurring',
          description: 'Biennial Domain Registration',
          quantity: 1,
          unitPriceMinor: 4000, // €40/2yr -> €20/yr
          lineTotalMinor: 4000,
          billingInterval: 'biennial',
          serviceCategory: 'domain',
        }),
      ]);

      expect(totals.oneTimeTotalMinor).toBe(150000);
      expect(totals.recurringMonthlyMinor).toBe(10000);
      expect(totals.recurringAnnualMinor).toBe(25000);
      expect(totals.recurringBiennialMinor).toBe(4000);
      // Annualized recurring estimate: 10000*12 + 25000 + 4000/2 = 120000 + 25000 + 2000 = 147000
      expect(totals.annualizedRecurringEstimateMinor).toBe(147000);
      expect(formatQuoteRecurringSummary(baseDraftQuote)).toBe('€250.00/yr');
    });

    it('generates sequential human-readable quote numbers per workspace year', () => {
      expect(generateNextQuoteNumber([], 2026)).toBe('Q-2026-001');
      expect(generateNextQuoteNumber([baseDraftQuote], 2026)).toBe('Q-2026-002');
    });

    it('freezes sent quote snapshots so later edits to client, workspace, or template never alter the sent quote', () => {
      const sentQuote = createSentQuoteSnapshot({
        quote: baseDraftQuote,
        workspace: sampleWorkspace,
        client: sampleClient,
        actorUid: 'u_owner_1',
        nowISO: '2026-11-03T12:00:00Z',
      });

      expect(sentQuote.status).toBe('sent');
      expect(sentQuote.issuerSnapshot?.name).toBe('Rainbyte Studio');
      expect(sentQuote.clientSnapshot?.name).toBe('Kallisto Ceramics Athens');
      expect(sentQuote.clientSnapshot?.taxId).toBe('EL099887766');

      // Mutate the live client, workspace, and package template after the quote was sent
      const mutatedWorkspace: Workspace = {
        ...sampleWorkspace,
        name: 'Renamed Studio Brand',
        contactEmail: 'new@example.com',
      };
      const mutatedClient: Client = {
        ...sampleClient,
        name: 'Renamed Client Corp',
        email: 'changed@kallistoceramics.gr',
        taxId: 'EL000000000',
      };
      const mutatedTemplate: PackageTemplate = {
        ...sampleTemplate,
        defaultLineItems: [
          normalizeQuoteLineItem({
            id: 'li_1',
            itemType: 'one_time',
            description: 'Website design',
            quantity: 1,
            unitPriceMinor: 999900,
            lineTotalMinor: 999900,
          }),
        ],
      };

      // Verify the sent quote's client-facing document still uses the frozen snapshot and original prices
      const clientFacingDoc = buildClientFacingQuoteDocument({
        quote: sentQuote,
        workspace: mutatedWorkspace,
        client: mutatedClient,
        referenceDateISO: '2026-11-10',
      });

      expect(clientFacingDoc.issuer.name).toBe('Rainbyte Studio');
      expect(clientFacingDoc.issuer.contactEmail).toBe('hello@rainbyte.studio');
      expect(clientFacingDoc.recipient.name).toBe('Kallisto Ceramics Athens');
      expect(clientFacingDoc.recipient.email).toBe('eleni@kallistoceramics.gr');
      expect(clientFacingDoc.recipient.taxId).toBe('EL099887766');
      expect(clientFacingDoc.oneTimeTotalMinor).toBe(150000);
      expect(mutatedTemplate.defaultLineItems[0].unitPriceMinor).toBe(999900);
    });

    it('strictly excludes internalNotes, provider direct costs, and user UIDs from client-facing preview data', () => {
      const sentQuote = createSentQuoteSnapshot({
        quote: baseDraftQuote,
        workspace: sampleWorkspace,
        client: sampleClient,
        actorUid: 'u_secret_uid_999',
        nowISO: '2026-11-03T12:00:00Z',
      });

      const docModel = buildClientFacingQuoteDocument({
        quote: sentQuote,
        workspace: sampleWorkspace,
        client: sampleClient,
        referenceDateISO: '2026-11-04',
      });
      const serialized = JSON.stringify(docModel);

      expect(serialized).not.toContain('CONFIDENTIAL');
      expect(serialized).not.toContain('Hetzner');
      expect(serialized).not.toContain('u_secret_uid_999');
      expect(serialized).not.toContain('u_owner_1');
      expect('internalNotes' in (docModel as unknown as Record<string, unknown>)).toBe(false);
    });

    it('enforces revision lifecycle: creating a revision marks prior revision superseded and blocks acceptance/conversion of obsolete revisions', () => {
      const sentQuote = createSentQuoteSnapshot({
        quote: baseDraftQuote,
        workspace: sampleWorkspace,
        client: sampleClient,
        actorUid: 'u_owner_1',
        nowISO: '2026-11-03T12:00:00Z',
      });

      const { supersededSourceFields, revisionDraft } = createQuoteRevisionDraft({
        sourceQuote: sentQuote,
        newQuoteId: 'quo_1_rev2',
        actorUid: 'u_owner_1',
        issueDateISO: '2026-11-05',
        validUntilDateISO: '2026-12-05',
        nowISO: '2026-11-05T09:00:00Z',
      });

      const supersededQuote: Quote = { ...sentQuote, ...supersededSourceFields };

      expect(supersededQuote.isCurrentRevision).toBe(false);
      expect(supersededQuote.supersededByQuoteId).toBe('quo_1_rev2');
      expect(revisionDraft.revisionNumber).toBe(2);
      expect(revisionDraft.quoteNumber).toBe('Q-2026-001');
      expect(revisionDraft.status).toBe('draft');
      expect(revisionDraft.isCurrentRevision).toBe(true);

      // Obsolete revisions cannot be accepted or converted
      expect(() =>
        recordQuoteDecisionState({
          quote: supersededQuote,
          decision: 'accepted',
          actorUid: 'u_owner_1',
          actorName: 'Nikos',
          decisionDateISO: '2026-11-06',
          decisionReference: 'Trying to accept old revision',
          nowISO: '2026-11-06T10:00:00Z',
        })
      ).toThrow(/superseded/i);

      expect(() =>
        prepareQuoteConversionPlan({
          quote: { ...supersededQuote, status: 'accepted' },
          client: sampleClient,
          actorUid: 'u_owner_1',
          actorName: 'Nikos',
          nowISO: '2026-11-06T10:00:00Z',
          projectMode: 'create',
          serviceInputs: [],
          existingProjects: [],
          existingServices: [],
          existingCharges: [],
        })
      ).toThrow(/Obsolete/i);
    });

    it('derives Expired status only for sent quotes past validUntilDate and never overwrites Accepted or Declined quotes', () => {
      const sentQuote = createSentQuoteSnapshot({
        quote: baseDraftQuote,
        workspace: sampleWorkspace,
        client: sampleClient,
        actorUid: 'u_owner_1',
        nowISO: '2026-11-03T12:00:00Z',
      });

      // Before validUntilDate (2026-12-03) -> 'sent'
      expect(deriveQuoteEffectiveStatus(sentQuote, '2026-11-20')).toBe('sent');
      // After validUntilDate -> 'expired'
      expect(deriveQuoteEffectiveStatus(sentQuote, '2026-12-10')).toBe('expired');

      const acceptedQuote = recordQuoteDecisionState({
        quote: sentQuote,
        decision: 'accepted',
        actorUid: 'u_owner_1',
        actorName: 'Nikos',
        decisionDateISO: '2026-11-10',
        decisionReference: 'Approved by email',
        nowISO: '2026-11-10T10:00:00Z',
      });

      // Even far past validUntilDate, accepted quote stays 'accepted'
      expect(deriveQuoteEffectiveStatus(acceptedQuote, '2027-05-01')).toBe('accepted');

      // Accepted quote is immutable and cannot be re-decided
      expect(() =>
        recordQuoteDecisionState({
          quote: acceptedQuote,
          decision: 'declined',
          actorUid: 'u_owner_1',
          actorName: 'Nikos',
          decisionDateISO: '2026-11-12',
          decisionReference: 'Changed mind',
          nowISO: '2026-11-12T10:00:00Z',
        })
      ).toThrow(/immutable/i);
    });

    it('prepares accepted quote conversion with proposed services that are excluded from active recurring revenue and renewal queues', () => {
      const sentQuote = createSentQuoteSnapshot({
        quote: baseDraftQuote,
        workspace: sampleWorkspace,
        client: sampleClient,
        actorUid: 'u_owner_1',
        nowISO: '2026-11-03T12:00:00Z',
      });
      const acceptedQuote = recordQuoteDecisionState({
        quote: sentQuote,
        decision: 'accepted',
        actorUid: 'u_owner_1',
        actorName: 'Nikos',
        decisionDateISO: '2026-11-10',
        decisionReference: 'Approved via email',
        nowISO: '2026-11-10T10:00:00Z',
      });

      const plan = prepareQuoteConversionPlan({
        quote: acceptedQuote,
        client: sampleClient,
        actorUid: 'u_owner_1',
        actorName: 'Nikos',
        nowISO: '2026-11-10T10:00:00Z',
        projectMode: 'create',
        newProjectInput: {
          name: 'Website Design & Annual Care',
          projectType: 'website',
          description: 'Custom design and development',
          startDate: '2026-11-10',
          targetDate: '2026-12-20',
          agreedFeeMinor: 150000,
        },
        serviceInputs: [
          {
            lineItemId: 'li_2',
            include: true,
            name: 'Annual Care & Managed Hosting',
            category: 'hosting',
            sellingPriceMinor: 25000,
            billingInterval: 'annual',
            startConditionNote: 'Starts upon website launch',
          },
        ],
        initialChargeInput: {
          create: true,
          description: 'Initial deposit — Website Design & Annual Care',
          amountMinor: 150000,
          issueDate: '2026-11-10',
          dueDate: '2026-11-24',
        },
        existingProjects: [],
        existingServices: [],
        existingCharges: [],
      });

      expect(plan.projectToCreate?.agreedFeeMinor).toBe(150000);
      expect(plan.servicesToCreate).toHaveLength(1);
      expect(plan.servicesToCreate[0].name).toBe('Annual Care & Managed Hosting');
      expect(plan.servicesToCreate[0].sellingPriceMinor).toBe(25000);
      expect(plan.servicesToCreate[0].status).toBe('proposed');
      expect(plan.chargeToCreate?.amountMinor).toBe(150000);

      // Verify a 'proposed' service created from a quote has 0 active recurring value and 'inactive' renewal window
      const proposedService = plan.servicesToCreate[0];

      expect(calculateAnnualizedValueMinor(proposedService)).toBe(0);
      expect(calculateAnnualizedDirectCostMinor(proposedService)).toBe(0);
      expect(deriveServiceRenewalWindow(proposedService, '2026-11-10').window).toBe('inactive');

      const appliedDraft = applyPackageTemplateToDraft({
        draft: baseDraftQuote,
        template: sampleTemplate,
        issueDateISO: '2026-11-10',
      });
      expect(appliedDraft.lineItems).toHaveLength(2);
      expect(appliedDraft.validUntilDate).toBe('2026-12-10');
    });
  });

  // 13. Expenses & Suppliers Module Verification Suite
  describe('13. Expenses & Suppliers: minor-unit payments, recurring schedules, shared costs, and client revenue separation', () => {
    const hetznerSupplier: Supplier = {
      id: 'sup_hetzner',
      workspaceId: 'ws_rainbyte',
      name: 'Hetzner Online GmbH',
      category: 'hosting',
      contactEmail: 'support@hetzner.com',
      website: 'https://www.hetzner.com',
      billingDetails: 'CUST-HZ-442910',
      notes: 'Primary EU cloud cluster',
      status: 'active',
      isDemo: false,
      createdBy: 'u_owner_1',
      createdAt: '2026-11-01T10:00:00Z',
      updatedAt: '2026-11-01T10:00:00Z',
    };

    const baseSchedule: RecurringExpenseSchedule = {
      id: 'res_hetzner_node',
      workspaceId: 'ws_rainbyte',
      supplierId: hetznerSupplier.id,
      description: 'Hetzner Cloud CX32 Production Node',
      category: 'hosting',
      expectedAmountMinor: 8400, // €84.00/yr
      currency: 'EUR',
      billingInterval: 'annual',
      nextRenewalDate: '2026-11-15',
      providerAutoRenew: true,
      reminderLeadDays: 30,
      status: 'active',
      linkedAssetIds: ['asset_1', 'asset_2'],
      linkedServiceIds: ['srv_1'],
      notes: 'Shared cloud node hosting 2 client assets',
      isDemo: false,
      createdBy: 'u_owner_1',
      updatedBy: 'u_owner_1',
      createdAt: '2025-11-15T10:00:00Z',
      updatedAt: '2025-11-15T10:00:00Z',
    };

    it('blocks deleting a supplier referenced by any expense or recurring expense schedule', () => {
      expect(formatSupplierCategoryLabel('hosting')).toBe('Hosting');
      expect(canDeleteSupplier('sup_unused', [], [])).toBe(true);
      expect(canDeleteSupplier(hetznerSupplier.id, [], [baseSchedule])).toBe(false);
    });

    it('executes end-to-end flow: create supplier -> recurring schedule -> link multiple assets -> create expense occurrence -> partial payment -> remaining payment -> inspect balances', () => {
      // Step 1: Verify schedule is marked as shared across multiple assets/services
      expect(isSharedCostRecord(baseSchedule).isShared).toBe(true);
      expect(isSharedCostRecord(baseSchedule).totalLinks).toBe(3);
      expect(calculateAnnualizedExpenseScheduleMinor(baseSchedule)).toBe(8400);

      // Step 2: Explicitly create an expense occurrence for the current period
      const firstOccurrence = prepareRecurringExpenseOccurrence({
        schedule: baseSchedule,
        existingExpenses: [],
        actorUid: 'u_owner_1',
        nowISO: '2026-11-03T10:00:00Z',
        issueDateISO: '2026-11-03',
        dueDateISO: '2026-11-15',
        supplierInvoiceRef: 'HZ-2026-11-8891',
      });

      expect(firstOccurrence.alreadyExists).toBe(false);
      expect(firstOccurrence.expenseRecord.amountMinor).toBe(8400);
      expect(firstOccurrence.expenseRecord.paidMinor).toBe(0);
      expect(firstOccurrence.expenseRecord.remainingMinor).toBe(8400);
      expect(firstOccurrence.expenseRecord.coverageStartDate).toBe('2026-11-15');
      expect(firstOccurrence.expenseRecord.coverageEndDate).toBe('2027-11-15');
      expect(firstOccurrence.expenseRecord.linkedAssetIds).toEqual(['asset_1', 'asset_2']);
      expect(firstOccurrence.updatedScheduleFields.nextRenewalDate).toBe('2027-11-15');
      expect(deriveExpensePaymentStatus(firstOccurrence.expenseRecord, '2026-11-03')).toBe('unpaid');

      // Step 3: Verify idempotency — retrying the same schedule period returns the existing expense without duplicating
      const duplicateAttempt = prepareRecurringExpenseOccurrence({
        schedule: baseSchedule,
        existingExpenses: [firstOccurrence.expenseRecord],
        actorUid: 'u_owner_1',
        nowISO: '2026-11-03T10:05:00Z',
        issueDateISO: '2026-11-03',
        dueDateISO: '2026-11-15',
      });
      expect(duplicateAttempt.alreadyExists).toBe(true);
      expect(duplicateAttempt.expenseRecord.id).toBe(firstOccurrence.expenseRecord.id);

      // Step 4: Verify historical immutability — editing the schedule later does not alter the already created expense
      const editedSchedule: RecurringExpenseSchedule = {
        ...baseSchedule,
        ...firstOccurrence.updatedScheduleFields,
        expectedAmountMinor: 10800, // Raised to €108.00 for future cycles
      };
      expect(firstOccurrence.expenseRecord.amountMinor).toBe(8400);
      expect(editedSchedule.expectedAmountMinor).toBe(10800);

      // Step 5: Record a partial supplier payment (€34.00 = 3400 minor units)
      const partialAlloc = validateExpensePaymentAllocation(
        firstOccurrence.expenseRecord,
        3400,
        'EUR'
      );
      expect(partialAlloc.valid).toBe(true);
      expect(partialAlloc.nextPaidMinor).toBe(3400);
      expect(partialAlloc.nextRemainingMinor).toBe(5000);

      const afterPartialExpense: Expense = {
        ...firstOccurrence.expenseRecord,
        paidMinor: partialAlloc.nextPaidMinor,
        remainingMinor: partialAlloc.nextRemainingMinor,
      };
      expect(deriveExpensePaymentStatus(afterPartialExpense, '2026-11-10')).toBe('partially_paid');
      expect(deriveExpensePaymentStatus(afterPartialExpense, '2026-11-20')).toBe('overdue');

      // Step 6: Reject overpayment (€60.00 against €50.00 remaining)
      const overAlloc = validateExpensePaymentAllocation(afterPartialExpense, 6000, 'EUR');
      expect(overAlloc.valid).toBe(false);
      expect(overAlloc.error).toMatch(/Overpayment is not allowed/i);

      // Step 7: Record remaining supplier payment (€50.00 = 5000 minor units)
      const finalAlloc = validateExpensePaymentAllocation(afterPartialExpense, 5000, 'EUR');
      expect(finalAlloc.valid).toBe(true);
      expect(finalAlloc.nextPaidMinor).toBe(8400);
      expect(finalAlloc.nextRemainingMinor).toBe(0);

      const settledExpense: Expense = {
        ...afterPartialExpense,
        paidMinor: finalAlloc.nextPaidMinor,
        remainingMinor: finalAlloc.nextRemainingMinor,
      };
      expect(deriveExpensePaymentStatus(settledExpense, '2026-11-20')).toBe('paid');

      // Step 8: Support explicit negative correction entry when isCorrection = true
      const reversalAlloc = validateExpensePaymentAllocation(
        settledExpense,
        -2000,
        'EUR',
        true
      );
      expect(reversalAlloc.valid).toBe(true);
      expect(reversalAlloc.nextPaidMinor).toBe(6400);
      expect(reversalAlloc.nextRemainingMinor).toBe(2000);
    });

    it('distinguishes expected_renewal_passed on a recurring schedule from overdue on an unpaid expense, and counts shared expenses once in studio totals', () => {
      // Schedule whose expected renewal date (2026-10-25) has passed without creating an expense yet
      const pastSchedule: RecurringExpenseSchedule = {
        ...baseSchedule,
        nextRenewalDate: '2026-10-25',
      };
      const scheduleWindow = deriveExpenseScheduleRenewalWindow(pastSchedule, [], '2026-11-03');
      expect(scheduleWindow.window).toBe('expected_renewal_passed');
      expect(scheduleWindow.daysUntilRenewal).toBe(-9);

      // Shared expense linked to 3 assets and 2 services — must be counted ONCE in studio totals
      const sharedExpense: Expense = {
        id: 'exp_shared_1',
        workspaceId: 'ws_rainbyte',
        supplierId: hetznerSupplier.id,
        category: 'hosting',
        description: 'Shared Production Cluster',
        issueDate: '2026-10-01',
        dueDate: '2026-10-20',
        currency: 'EUR',
        amountMinor: 10000, // €100.00
        paidMinor: 4000, // €40.00 paid
        remainingMinor: 6000, // €60.00 unpaid & overdue
        supplierInvoiceRef: 'HZ-100',
        status: 'active',
        voidReason: '',
        scheduleId: baseSchedule.id,
        schedulePeriodKey: 'res_hetzner_node_2026-10-01',
        coverageStartDate: '2026-10-01',
        coverageEndDate: '2027-10-01',
        linkedAssetIds: ['asset_1', 'asset_2', 'asset_3'],
        linkedServiceIds: ['srv_1', 'srv_2'],
        notes: '',
        isDemo: false,
        createdBy: 'u_owner_1',
        updatedBy: 'u_owner_1',
        createdAt: '2026-10-01T10:00:00Z',
        updatedAt: '2026-10-01T10:00:00Z',
      };

      const supplierPayments: ExpensePayment[] = [
        {
          id: 'epay_1',
          workspaceId: 'ws_rainbyte',
          expenseId: sharedExpense.id,
          supplierId: hetznerSupplier.id,
          paymentDate: '2026-11-02',
          amountMinor: 4000,
          currency: 'EUR',
          method: 'card',
          reference: 'VISA-4000',
          notes: 'Partial payment',
          isCorrection: false,
          isDemo: false,
          createdBy: 'u_owner_1',
          createdAt: '2026-11-02T10:00:00Z',
        },
      ];

      const summary = computeExpenseMetricsByCurrency({
        expenses: [sharedExpense],
        expensePayments: supplierPayments,
        schedules: [pastSchedule],
        referenceDateISO: '2026-11-03',
        primaryCurrency: 'EUR',
      });

      // Counted exactly once despite 3 linked assets and 2 linked services
      expect(summary.byCurrency.EUR.supplierPaymentsThisMonthMinor).toBe(4000);
      expect(summary.byCurrency.EUR.outstandingExpenseMinor).toBe(6000);
      expect(summary.byCurrency.EUR.overdueExpenseMinor).toBe(6000);
      expect(summary.byCurrency.EUR.expectedAnnualizedRecurringCostMinor).toBe(8400);
      expect(summary.overdueExpenses).toHaveLength(1);
      expect(summary.expectedRenewalPassedSchedules).toHaveLength(1);

      // Verify service directCostMinor overlap detection keeps planning estimates separate from actual expenses
      const serviceWithDirectCost: Service = {
        id: 'srv_1',
        workspaceId: 'ws_rainbyte',
        clientId: 'cli_kallisto',
        websiteId: 'asset_1',
        name: 'Managed Hosting',
        category: 'hosting',
        sellingPriceMinor: 30000,
        directCostMinor: 7200,
        currency: 'EUR',
        billingInterval: 'annual',
        startDate: '2025-11-15',
        coverageStartDate: '2025-11-15',
        coverageEndDate: '2026-11-15',
        nextRenewalDate: '2026-11-15',
        paymentDueDate: '2026-11-15',
        provider: 'Hetzner',
        providerRenewalDate: '2026-11-15',
        providerAutoRenew: true,
        status: 'active',
        notes: '',
        isDemo: false,
        createdBy: 'u_owner_1',
        createdAt: '2025-11-15T10:00:00Z',
        updatedAt: '2025-11-15T10:00:00Z',
      };

      const overlap = detectServiceCostOverlap(
        serviceWithDirectCost,
        [sharedExpense],
        [pastSchedule]
      );
      expect(overlap.hasOverlap).toBe(true);
      expect(overlap.linkedActiveExpensesCount).toBe(1);
      expect(overlap.linkedActiveSchedulesCount).toBe(1);
    });
  });

  // 13. Client Portal, Single-Use Invitations & Support Requests Logic
  describe('13. Client Portal, Single-Use Invitations & Support Requests Logic', () => {
    it('computes FIPS 180-4 compliant SHA-256 hex digests synchronously', () => {
      // Test vector 1: empty string
      expect(hashInvitationTokenSync('')).toBe(
        'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
      );
      // Test vector 2: "abc"
      expect(hashInvitationTokenSync('abc')).toBe(
        'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
      );
      // Test vector 3: high-entropy token
      const token = '4a6b2c8d1e3f5a7b9c0d2e4f6a8b0c2d4e6f8a0b2c4d6e8f0a2b4c6d8e0f2a4b';
      const hash = hashInvitationTokenSync(token);
      expect(hash).toMatch(/^[0-9a-f]{64}$/);
      expect(hash).toBe(hashInvitationTokenSync(token));
    });

    it('generates 64-character high-entropy lowercase hex tokens', () => {
      const t1 = generateSecureInvitationToken();
      const t2 = generateSecureInvitationToken();
      expect(t1).toMatch(/^[0-9a-f]{64}$/);
      expect(t2).toMatch(/^[0-9a-f]{64}$/);
      expect(t1).not.toBe(t2);
    });

    it('builds and parses portal invitation URLs safely without logging tokens', () => {
      const url = buildPortalInvitationUrl(
        'https://yillee.app',
        'ws_rainbyte',
        'inv_12345',
        'abcdef0123456789abcdef0123456789'
      );
      expect(url).toContain('portal_invite=');
      const parsed = parsePortalInvitationTokenFromLocation(
        '?portal_invite=ws_rainbyte.inv_12345.abcdef0123456789abcdef0123456789'
      );
      expect(parsed).toEqual({
        workspaceId: 'ws_rainbyte',
        invitationId: 'inv_12345',
        rawToken: 'abcdef0123456789abcdef0123456789',
      });
      // Malformed returns null
      expect(parsePortalInvitationTokenFromLocation('?portal_invite=invalid')).toBeNull();
    });

    it('computes deterministic workspace-qualified client membership IDs that ensure O(1) rules verification', () => {
      const id = computeDeterministicClientMembershipId('ws_rainbyte', 'cli_kallisto', 'user_client_1');
      expect(id).toBe('ws_rainbyte_cli_kallisto_user_client_1');
    });

    it('validates single-use invitation redemption and enforces token matching', () => {
      const rawToken = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
      const tokenHash = hashInvitationTokenSync(rawToken);

      const validInvitation: ClientInvitation = {
        id: 'inv_1',
        workspaceId: 'ws_rainbyte',
        workspaceName: 'Rainbyte Studio',
        clientId: 'cli_kallisto',
        clientName: 'Kallisto Gallery',
        email: 'alex@kallisto.gr',
        role: 'client_admin',
        tokenHash,
        status: 'pending',
        expiresAt: '2026-11-20T00:00:00Z',
        invitedByUid: 'user_nikos',
        invitedByName: 'Nikos',
        createdAt: '2026-11-04T00:00:00Z',
        updatedAt: '2026-11-04T00:00:00Z',
      };

      // 1. Success matching token
      const res = validateInvitationRedemption(validInvitation, rawToken, '2026-11-05T00:00:00Z');
      expect(res.valid).toBe(true);

      // 2. Mismatched token
      const resWrongToken = validateInvitationRedemption(
        validInvitation,
        'wrongtokenwrongtokenwrongtokenwrongtoken',
        '2026-11-05T00:00:00Z'
      );
      expect(resWrongToken.valid).toBe(false);
      expect(resWrongToken.error).toContain('Invalid or expired invitation token');

      // 3. Expired
      const resExpired = validateInvitationRedemption(
        validInvitation,
        rawToken,
        '2026-11-25T00:00:00Z'
      );
      expect(resExpired.valid).toBe(false);
      expect(resExpired.error).toContain('invitation has expired');

      // 4. Revoked
      const resRevoked = validateInvitationRedemption(
        { ...validInvitation, status: 'revoked' },
        rawToken,
        '2026-11-05T00:00:00Z'
      );
      expect(resRevoked.valid).toBe(false);
      expect(resRevoked.error).toContain('already been revoked');
    });

    it('generates formatted sequential support request numbers', () => {
      expect(generateNextSupportRequestNumber('2026', 0)).toBe('REQ-2026-0001');
      expect(generateNextSupportRequestNumber('2026', 14)).toBe('REQ-2026-0015');
    });

    it('enforces portal section access control based on config and client roles', () => {
      const config: WorkspacePortalConfig = {
        portalEnabled: true,
        brandName: 'Rainbyte',
        welcomeMessage: 'Welcome',
        sections: {
          overview: true,
          services: true,
          requests: true,
          billing: false, // Billing disabled workspace-wide
          projects: true,
          quotes: true,
        },
        allowClientAdminInviteMembers: true,
        primaryAccentColor: '#0A84FF',
        updatedBy: 'u1',
        updatedAt: '2026-11-04T00:00:00Z',
      };

      // Overview is enabled
      expect(canAccessClientPortalSection('overview', config, 'client_member')).toBe(true);
      // Billing is disabled workspace-wide
      expect(canAccessClientPortalSection('billing', config, 'client_admin')).toBe(false);

      // When billing is enabled, only client_admin can access
      const configWithBilling: WorkspacePortalConfig = {
        ...config,
        sections: { ...config.sections, billing: true },
      };
      expect(canAccessClientPortalSection('billing', configWithBilling, 'client_admin')).toBe(true);
      expect(canAccessClientPortalSection('billing', configWithBilling, 'client_member')).toBe(
        false
      );

      // Whole portal disabled
      expect(
        canAccessClientPortalSection('overview', { ...config, portalEnabled: false }, 'client_admin')
      ).toBe(false);

      // Client admin invitation permissions
      expect(canClientAdminInviteMembers(config, 'client_admin')).toBe(true);
      expect(canClientAdminInviteMembers(config, 'client_member')).toBe(false);
      expect(
        canClientAdminInviteMembers(
          { ...config, allowClientAdminInviteMembers: false },
          'client_admin'
        )
      ).toBe(false);
    });

    it('sanitizes studio records when building client-safe projections', () => {
      const privateService: Service = {
        id: 'srv_hosting_1',
        workspaceId: 'ws_rainbyte',
        clientId: 'cli_kallisto',
        websiteId: 'asset_1',
        name: 'Managed EU Hosting',
        category: 'hosting',
        sellingPriceMinor: 30000,
        directCostMinor: 7200, // PRIVATE TO STUDIO
        currency: 'EUR',
        billingInterval: 'annual',
        startDate: '2026-01-01',
        coverageStartDate: '2026-01-01',
        coverageEndDate: '2027-01-01',
        nextRenewalDate: '2027-01-01',
        paymentDueDate: '2027-01-01',
        provider: 'Hetzner Private DC', // PRIVATE
        providerRenewalDate: '2026-12-30',
        providerAutoRenew: true,
        status: 'active',
        notes: 'Private internal notes about server root passwords', // PRIVATE
        isDemo: false,
        createdBy: 'u1',
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      };

      const projection = buildClientPortalServiceProjection(
        privateService,
        'Kallisto Gallery',
        'kallisto.gr'
      );
      // Must NOT contain directCostMinor or notes
      expect((projection as any).directCostMinor).toBeUndefined();
      expect((projection as any).notes).toBeUndefined();
      expect((projection as any).provider).toBeUndefined();
      expect(projection.name).toBe('Managed EU Hosting');
      expect(projection.clientName).toBe('Kallisto Gallery');
      expect(projection.assetName).toBe('kallisto.gr');
    });

    it('formats plan change and non-renewal support requests without mutating active service', () => {
      const req = prepareServiceChangeOrNonRenewalRequest(
        'srv_1',
        'Managed Hosting Plan',
        'non_renewal',
        'We are consolidating our operations and would like to let this plan expire at the end of the term.'
      );
      expect(req.subject).toBe('Cancellation / Non-Renewal Request: Managed Hosting Plan');
      expect(req.category).toBe('service_change');
      expect(req.description).toContain('Requested Action: Cancel / Non-renewal');
      expect(req.description).toContain('consolidating our operations');
    });

    it('computes accurate Client Portal overview metrics and attention flags', () => {
      const mockServices: PortalServiceProjection[] = [
        {
          id: 'srv_1',
          workspaceId: 'ws_1',
          clientId: 'cli_1',
          clientName: 'Client 1',
          assetId: 'ast_1',
          assetName: 'Storefront',
          name: 'Annual Care',
          category: 'care',
          status: 'active',
          coverageStartDate: '2026-01-01',
          coverageEndDate: '2026-11-20',
          nextRenewalDate: '2026-11-20', // Expiring in 16 days
          billingInterval: 'annual',
          updatedAt: '2026-11-04T00:00:00Z',
        },
      ];

      const mockPricing: PortalServicePricingProjection[] = [
        {
          id: 'srv_1',
          serviceId: 'srv_1',
          workspaceId: 'ws_1',
          clientId: 'cli_1',
          priceMinor: 25000,
          currency: 'EUR',
          billingInterval: 'annual',
          updatedAt: '2026-11-04T00:00:00Z',
        },
      ];

      const mockCharges: PortalChargeProjection[] = [
        {
          id: 'chg_1',
          workspaceId: 'ws_1',
          clientId: 'cli_1',
          description: 'Q4 Support',
          issueDate: '2026-10-01',
          dueDate: '2026-10-25', // Overdue
          amountMinor: 50000,
          paidMinor: 0,
          remainingMinor: 50000,
          currency: 'EUR',
          status: 'overdue',
          updatedAt: '2026-11-04T00:00:00Z',
        },
      ];

      const mockProjects: PortalProjectProjection[] = [
        {
          id: 'prj_1',
          workspaceId: 'ws_1',
          clientId: 'cli_1',
          title: 'Store Redesign',
          clientStatusSummary: 'Awaiting feedback',
          targetDate: '2026-12-01',
          isPublished: true,
          milestones: [],
          updates: [],
          clientActions: [
            { id: 'act_1', title: 'Approve Mockups', completed: false },
          ],
          publishedAt: '2026-11-04T00:00:00Z',
          updatedAt: '2026-11-04T00:00:00Z',
        },
      ];

      const mockRequests: SupportRequest[] = [
        {
          id: 'req_1',
          workspaceId: 'ws_1',
          clientId: 'cli_1',
          clientName: 'Client 1',
          requestNumber: 'REQ-2026-0001',
          category: 'technical_issue',
          subject: 'Broken button',
          description: 'Details',
          assetId: 'ast_1',
          assetName: 'Storefront',
          serviceId: '',
          serviceName: '',
          clientUrgency: 'urgent',
          status: 'waiting_on_client',
          createdBy: 'u1',
          createdByName: 'User 1',
          createdByRole: 'client',
          lastReplyAt: '2026-11-04T00:00:00Z',
          replyCount: 1,
          createdAt: '2026-11-04T00:00:00Z',
          updatedAt: '2026-11-04T00:00:00Z',
        },
      ];

      // Admin overview calculation
      const adminMetrics = computeClientPortalOverviewMetrics({
        services: mockServices,
        servicePricing: mockPricing,
        charges: mockCharges,
        projects: mockProjects,
        quotes: [],
        requests: mockRequests,
        role: 'client_admin',
        portalConfig: null,
      });

      expect(adminMetrics.activeServicesCount).toBe(1);
      expect(adminMetrics.renewalsWithin30Days).toBe(1);
      expect(adminMetrics.pendingRequestsCount).toBe(1);
      expect(adminMetrics.openBalanceMinor).toBe(50000);
      expect(adminMetrics.awaitingClientActionCount).toBe(2);
      expect(adminMetrics.attentionItems.length).toBeGreaterThanOrEqual(3);

      // Non-admin member overview calculation (billing suppressed)
      const memberMetrics = computeClientPortalOverviewMetrics({
        services: mockServices,
        servicePricing: mockPricing,
        charges: mockCharges,
        projects: mockProjects,
        quotes: [],
        requests: mockRequests,
        role: 'client_member',
        portalConfig: null,
      });

      expect(memberMetrics.openBalanceMinor).toBeNull();
      expect(memberMetrics.attentionItems.some((item) => item.type === 'overdue_charge')).toBe(
        false
      );
    });

    it('keeps service status and payment status strictly distinct and validates client quote decisions without side effects', () => {
      const activeService: Service = {
        id: 'srv_care_1',
        workspaceId: 'ws_rainbyte',
        clientId: 'cli_kallisto',
        websiteId: 'ast_1',
        name: 'Annual Website Care',
        category: 'support',
        sellingPriceMinor: 25000,
        directCostMinor: 4000,
        currency: 'EUR',
        billingInterval: 'annual',
        startDate: '2026-01-01',
        coverageStartDate: '2026-01-01',
        coverageEndDate: '2027-01-01',
        nextRenewalDate: '2027-01-01',
        paymentDueDate: '2026-10-01',
        provider: 'Internal',
        providerRenewalDate: '',
        providerAutoRenew: false,
        status: 'active',
        notes: 'Confidential studio note',
        isDemo: false,
        createdBy: 'u_studio',
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      };

      const overdueRenewalCharge: Charge = {
        id: 'chg_ren_1',
        workspaceId: 'ws_rainbyte',
        clientId: 'cli_kallisto',
        sourceType: 'service_renewal',
        sourceId: 'srv_care_1',
        description: 'Annual Website Care Renewal',
        issueDate: '2026-09-15',
        dueDate: '2026-10-01',
        currency: 'EUR',
        amountMinor: 25000,
        paidMinor: 0,
        remainingMinor: 25000,
        isVoid: false,
        voidReason: '',
        externalInvoiceRef: '',
        isDemo: false,
        createdBy: 'u_studio',
        createdAt: '2026-09-15T00:00:00Z',
        updatedAt: '2026-09-15T00:00:00Z',
      };

      const serviceProj = buildClientPortalServiceProjection(
        activeService,
        'Kallisto Gallery',
        'kallisto.gr'
      );
      const pricingProj = buildPortalServicePricingProjection({
        service: activeService,
        charges: [overdueRenewalCharge],
        referenceDateISO: '2026-11-05',
        nowISO: '2026-11-05T00:00:00Z',
      });

      // Service status remains 'active' while payment status is 'overdue'
      expect(serviceProj.status).toBe('active');
      expect(pricingProj.relatedPaymentStatus).toBe('overdue');

      // Quote decision validation: only active Client Admin can accept a sent current-revision quote
      const sentQuote: Quote = {
        id: 'qt_101',
        workspaceId: 'ws_rainbyte',
        quoteNumber: 'Q-2026-001',
        rootQuoteId: 'qt_101',
        revisionNumber: 1,
        isCurrentRevision: true,
        previousRevisionQuoteId: '',
        supersededByQuoteId: '',
        clientId: 'cli_kallisto',
        title: 'E-Commerce Expansion',
        currency: 'EUR',
        issueDate: '2026-11-01',
        validUntilDate: '2026-12-01',
        status: 'sent',
        lineItems: [],
        oneTimeTotalMinor: 150000,
        recurringMonthlyMinor: 0,
        recurringAnnualMinor: 25000,
        recurringBiennialMinor: 0,
        annualizedRecurringEstimateMinor: 25000,
        scopeAndDeliverables: 'Full store build',
        exclusions: 'Content writing',
        paymentTerms: '50% upfront',
        recurringStartConditions: 'Upon launch',
        taxHandlingStatement: 'Subject to 24% VAT',
        clientFacingNotes: 'Thank you for your business',
        internalNotes: 'Private studio margin calculation',
        issuerSnapshot: null,
        clientSnapshot: null,
        sentAt: '2026-11-01T10:00:00Z',
        sentBy: 'u_studio',
        decisionAt: '',
        decisionDate: '',
        decisionBy: '',
        decisionByName: '',
        decisionReference: '',
        conversion: null,
        isDemo: false,
        createdBy: 'u_studio',
        updatedBy: 'u_studio',
        createdAt: '2026-11-01T09:00:00Z',
        updatedAt: '2026-11-01T10:00:00Z',
      };

      const portalQuote = buildClientPortalQuoteProjection(
        sentQuote,
        '2026-11-05',
        '2026-11-05T10:00:00Z'
      )!;
      expect(portalQuote).not.toBeNull();
      expect((portalQuote as any).internalNotes).toBeUndefined();

      const config = createDefaultWorkspacePortalConfig(
        {
          id: 'ws_rainbyte',
          name: 'Rainbyte Studio',
          logoText: 'RB',
          contactEmail: 'help@rainbyte.studio',
          contactPhone: '',
          defaultCurrency: 'EUR',
          dateFormat: 'DD/MM/YYYY',
        },
        'u_studio',
        '2026-11-05T10:00:00Z'
      );

      const clientMember: ClientMembership = {
        id: 'cli_kallisto_u_member',
        workspaceId: 'ws_rainbyte',
        workspaceName: 'Rainbyte Studio',
        clientId: 'cli_kallisto',
        clientName: 'Kallisto Gallery',
        userId: 'u_member',
        email: 'member@kallisto.gr',
        displayName: 'Member User',
        role: 'client_member',
        status: 'active',
        invitationId: 'cinv_1',
        createdAt: '2026-11-01T00:00:00Z',
        updatedAt: '2026-11-01T00:00:00Z',
      };

      const memberDecision = validateClientPortalQuoteDecision({
        quote: portalQuote,
        membership: clientMember,
        portalConfig: config,
        clientProfile: null,
        decision: 'accepted',
        actorName: 'Member User',
        referenceDateISO: '2026-11-05',
        nowISO: '2026-11-05T12:00:00Z',
      });
      expect(memberDecision.valid).toBe(false);

      const clientAdmin: ClientMembership = {
        ...clientMember,
        id: 'cli_kallisto_u_admin',
        userId: 'u_admin',
        email: 'admin@kallisto.gr',
        displayName: 'Elena Papadopoulou',
        role: 'client_admin',
      };

      const adminDecision = validateClientPortalQuoteDecision({
        quote: portalQuote,
        membership: clientAdmin,
        portalConfig: config,
        clientProfile: null,
        decision: 'accepted',
        actorName: 'Elena Papadopoulou',
        decisionNote: 'Approved for Q4 start',
        referenceDateISO: '2026-11-05',
        nowISO: '2026-11-05T12:00:00Z',
      });
      expect(adminDecision.valid).toBe(true);
      expect(adminDecision.studioQuoteDecisionFields?.status).toBe('accepted');
      expect(adminDecision.studioQuoteDecisionFields?.decisionBy).toBe('u_admin');
      // Does NOT automatically set conversion or activate services
      expect((adminDecision.studioQuoteDecisionFields as any).conversion).toBeUndefined();
    });

    it('synchronizes payment allocations, service pricing status, and client balance projections while stripping all private studio fields', () => {
      const studioService: Service = {
        id: 'srv_sync_1',
        workspaceId: 'ws_rainbyte',
        clientId: 'cli_kallisto',
        websiteId: 'web_1',
        name: 'Managed WooCommerce Hosting',
        category: 'hosting',
        sellingPriceMinor: 48000,
        directCostMinor: 12000,
        currency: 'EUR',
        billingInterval: 'annual',
        startDate: '2026-01-01',
        coverageStartDate: '2026-01-01',
        coverageEndDate: '2026-12-31',
        nextRenewalDate: '2026-12-31',
        paymentDueDate: '2026-11-15',
        provider: 'Hetzner Cloud',
        providerRenewalDate: '2026-12-30',
        providerAutoRenew: true,
        status: 'active',
        notes: 'Private internal root SSH notes',
        isDemo: false,
        createdBy: 'u_studio',
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-11-01T00:00:00Z',
      };

      const renewalCharge: Charge = {
        id: 'chg_sync_1',
        workspaceId: 'ws_rainbyte',
        clientId: 'cli_kallisto',
        sourceType: 'service_renewal',
        sourceId: 'srv_sync_1',
        description: 'Managed WooCommerce Hosting — Annual Renewal',
        issueDate: '2026-11-01',
        dueDate: '2026-11-15',
        currency: 'EUR',
        amountMinor: 48000,
        paidMinor: 0,
        remainingMinor: 48000,
        isVoid: false,
        voidReason: '',
        externalInvoiceRef: 'INV-2026-101',
        isDemo: false,
        createdBy: 'u_studio',
        createdAt: '2026-11-01T00:00:00Z',
        updatedAt: '2026-11-01T00:00:00Z',
      };

      // Before payment: charge projection is open, service pricing is open, overview balance is €480.00
      const chargeProjBefore = buildClientPortalChargeProjection(
        renewalCharge,
        '2026-11-05T10:00:00Z'
      );
      const pricingProjBefore = buildPortalServicePricingProjection({
        service: studioService,
        charges: [renewalCharge],
        referenceDateISO: '2026-11-05',
        nowISO: '2026-11-05T10:00:00Z',
      });
      expect(chargeProjBefore.remainingMinor).toBe(48000);
      expect(pricingProjBefore.relatedPaymentStatus).toBe('unpaid');
      expect((pricingProjBefore as any).directCostMinor).toBeUndefined();
      expect((pricingProjBefore as any).provider).toBeUndefined();

      // Studio records full payment of €480.00
      const allocation = validatePaymentAllocation(renewalCharge, 48000, 'EUR', false);
      expect(allocation.valid).toBe(true);
      const updatedCharge: Charge = {
        ...renewalCharge,
        paidMinor: allocation.nextPaidMinor,
        remainingMinor: allocation.nextRemainingMinor,
        updatedAt: '2026-11-05T11:00:00Z',
      };

      const chargeProjAfter = buildClientPortalChargeProjection(
        updatedCharge,
        '2026-11-05T11:00:00Z'
      );
      const pricingProjAfter = buildPortalServicePricingProjection({
        service: studioService,
        charges: [updatedCharge],
        referenceDateISO: '2026-11-05',
        nowISO: '2026-11-05T11:00:00Z',
      });

      expect(chargeProjAfter.remainingMinor).toBe(0);
      expect(
        deriveChargeStatus({ ...chargeProjAfter, isVoid: Boolean(chargeProjAfter.isVoid) }, '2026-11-05')
      ).toBe('paid');
      expect(pricingProjAfter.relatedPaymentStatus).toBe('paid');

      const overviewAfter = computeClientPortalOverviewMetrics({
        role: 'client_admin',
        services: [buildClientPortalServiceProjection(studioService, 'Kallisto Main Store')],
        servicePricing: [pricingProjAfter],
        charges: [chargeProjAfter],
        requests: [],
        projects: [],
        quotes: [],
        referenceDateISO: '2026-11-05',
        defaultCurrency: 'EUR',
      });
      expect(overviewAfter.openBalanceMinor).toBe(0);

      // Verify partial payment, negative correction, and charge voiding on projections
      const partialAlloc = validatePaymentAllocation(renewalCharge, 20000, 'EUR', false);
      expect(partialAlloc.valid).toBe(true);
      const partiallyPaidCharge: Charge = {
        ...renewalCharge,
        paidMinor: partialAlloc.nextPaidMinor,
        remainingMinor: partialAlloc.nextRemainingMinor,
        updatedAt: '2026-11-05T11:30:00Z',
      };
      const partialChargeProj = buildClientPortalChargeProjection(
        partiallyPaidCharge,
        '2026-11-05T11:30:00Z',
        '2026-11-05'
      );
      expect(partialChargeProj.status).toBe('partially_paid');
      expect(partialChargeProj.remainingMinor).toBe(28000);

      const partialPricingProj = buildPortalServicePricingProjection({
        service: studioService,
        charges: [partiallyPaidCharge],
        referenceDateISO: '2026-11-05',
        nowISO: '2026-11-05T11:30:00Z',
      });
      expect(partialPricingProj.relatedPaymentStatus).toBe('partially_paid');

      // Negative payment correction after full payment restores open remaining balance & partially_paid status
      const correctionAlloc = validatePaymentAllocation(updatedCharge, -18000, 'EUR', true);
      expect(correctionAlloc.valid).toBe(true);
      const correctedCharge: Charge = {
        ...updatedCharge,
        paidMinor: correctionAlloc.nextPaidMinor,
        remainingMinor: correctionAlloc.nextRemainingMinor,
        updatedAt: '2026-11-05T12:00:00Z',
      };
      const correctedPricingProj = buildPortalServicePricingProjection({
        service: studioService,
        charges: [correctedCharge],
        referenceDateISO: '2026-11-05',
        nowISO: '2026-11-05T12:00:00Z',
      });
      expect(correctedPricingProj.relatedPaymentStatus).toBe('partially_paid');

      // Voiding the renewal charge zeroes remaining balance on charge projection and clears relatedPaymentStatus
      const voidedCharge: Charge = {
        ...partiallyPaidCharge,
        isVoid: true,
        voidReason: 'Billing adjustment',
        updatedAt: '2026-11-05T12:30:00Z',
      };
      const voidedChargeProj = buildClientPortalChargeProjection(
        voidedCharge,
        '2026-11-05T12:30:00Z',
        '2026-11-05'
      );
      expect(voidedChargeProj.status).toBe('void');
      expect(voidedChargeProj.remainingMinor).toBe(0);

      const voidedPricingProj = buildPortalServicePricingProjection({
        service: studioService,
        charges: [voidedCharge],
        referenceDateISO: '2026-11-05',
        nowISO: '2026-11-05T12:30:00Z',
      });
      expect(voidedPricingProj.relatedPaymentStatus).toBe('none');

      // Verify workspace-qualified deterministic client membership ID prevents cross-workspace collisions
      const ws1MembershipId = computeDeterministicClientMembershipId(
        'ws_rainbyte_1',
        'demo_cli_kallisto',
        'u_client_shared'
      );
      const ws2MembershipId = computeDeterministicClientMembershipId(
        'ws_rainbyte_2',
        'demo_cli_kallisto',
        'u_client_shared'
      );
      expect(ws1MembershipId).toBe('ws_rainbyte_1_demo_cli_kallisto_u_client_shared');
      expect(ws2MembershipId).toBe('ws_rainbyte_2_demo_cli_kallisto_u_client_shared');
      expect(ws1MembershipId).not.toBe(ws2MembershipId);
    });

    it('prevents obsolete quote revisions from being accepted in the portal and blocks conflicting studio/client decision overwrites', () => {
      const config = createDefaultWorkspacePortalConfig(
        {
          id: 'ws_rainbyte',
          name: 'Rainbyte Studio',
          logoText: 'RB',
          contactEmail: 'help@rainbyte.studio',
          contactPhone: '',
          defaultCurrency: 'EUR',
          dateFormat: 'DD/MM/YYYY',
        },
        'u_studio',
        '2026-11-05T10:00:00Z'
      );

      const rev1Quote: Quote = {
        id: 'quo_rev_1',
        workspaceId: 'ws_rainbyte',
        quoteNumber: 'Q-2026-050',
        rootQuoteId: 'quo_rev_1',
        revisionNumber: 1,
        isCurrentRevision: true,
        previousRevisionQuoteId: '',
        supersededByQuoteId: '',
        clientId: 'cli_kallisto',
        title: 'Storefront Redesign',
        currency: 'EUR',
        issueDate: '2026-11-01',
        validUntilDate: '2026-12-01',
        status: 'sent',
        lineItems: [],
        oneTimeTotalMinor: 200000,
        recurringMonthlyMinor: 0,
        recurringAnnualMinor: 0,
        recurringBiennialMinor: 0,
        annualizedRecurringEstimateMinor: 0,
        scopeAndDeliverables: 'Design & build',
        exclusions: '',
        paymentTerms: '50% deposit',
        recurringStartConditions: '',
        taxHandlingStatement: 'Excludes VAT',
        clientFacingNotes: '',
        internalNotes: 'Confidential studio note',
        issuerSnapshot: null,
        clientSnapshot: null,
        sentAt: '2026-11-01T10:00:00Z',
        sentBy: 'u_studio',
        decisionAt: '',
        decisionDate: '',
        decisionBy: '',
        decisionByName: '',
        decisionReference: '',
        conversion: null,
        isDemo: false,
        createdBy: 'u_studio',
        updatedBy: 'u_studio',
        createdAt: '2026-11-01T09:00:00Z',
        updatedAt: '2026-11-01T10:00:00Z',
      };

      // Studio creates Rev 2 draft, superseding Rev 1
      const { revisionDraft, supersededSourceFields } = createQuoteRevisionDraft({
        sourceQuote: rev1Quote,
        newQuoteId: 'quo_rev_2',
        actorUid: 'u_studio',
        nowISO: '2026-11-05T10:00:00Z',
        issueDateISO: '2026-11-05',
        validUntilDateISO: '2026-12-05',
      });

      const supersededRev1: Quote = { ...rev1Quote, ...supersededSourceFields };
      const supersededPortalProj = buildClientPortalQuoteProjection(
        supersededRev1,
        '2026-11-05',
        '2026-11-05T10:00:00Z'
      )!;
      expect(supersededPortalProj.isCurrentRevision).toBe(false);
      // Draft Rev 2 is not projected to clients until marked as sent
      expect(buildClientPortalQuoteProjection(revisionDraft, '2026-11-05', '2026-11-05T10:00:00Z')).toBeNull();

      const clientAdmin: ClientMembership = {
        id: 'cli_kallisto_u_admin',
        workspaceId: 'ws_rainbyte',
        workspaceName: 'Rainbyte Studio',
        clientId: 'cli_kallisto',
        clientName: 'Kallisto Gallery',
        userId: 'u_admin',
        email: 'admin@kallisto.gr',
        displayName: 'Elena Papadopoulou',
        role: 'client_admin',
        status: 'active',
        invitationId: 'cinv_1',
        createdAt: '2026-11-01T00:00:00Z',
        updatedAt: '2026-11-01T00:00:00Z',
      };

      const obsoleteAttempt = validateClientPortalQuoteDecision({
        quote: supersededPortalProj,
        membership: clientAdmin,
        portalConfig: config,
        clientProfile: null,
        decision: 'accepted',
        actorName: 'Elena Papadopoulou',
        referenceDateISO: '2026-11-05',
        nowISO: '2026-11-05T11:00:00Z',
      });
      expect(obsoleteAttempt.valid).toBe(false);
      expect(obsoleteAttempt.error).toMatch(/superseded/i);

      // Once a quote is declined by client, neither client nor studio can overwrite it to accepted
      const activePortalProj = buildClientPortalQuoteProjection(
        rev1Quote,
        '2026-11-05',
        '2026-11-05T10:00:00Z'
      )!;
      const clientDecline = validateClientPortalQuoteDecision({
        quote: activePortalProj,
        membership: clientAdmin,
        portalConfig: config,
        clientProfile: null,
        decision: 'declined',
        actorName: 'Elena Papadopoulou',
        referenceDateISO: '2026-11-05',
        nowISO: '2026-11-05T11:00:00Z',
      });
      expect(clientDecline.valid).toBe(true);

      const declinedStudioQuote: Quote = {
        ...rev1Quote,
        ...clientDecline.studioQuoteDecisionFields!,
      };
      expect(() =>
        recordQuoteDecisionState({
          quote: declinedStudioQuote,
          decision: 'accepted',
          actorUid: 'u_studio',
          actorName: 'Studio Owner',
          decisionDateISO: '2026-11-05',
          nowISO: '2026-11-05T12:00:00Z',
        })
      ).toThrow(/locked|revision/i);
    });
  });

  // 14. App Alignment with Marketing Website & Early-Access Onboarding
  describe('14. Marketing Website Alignment, Post-Sign-In Routing, Studio Invitations & Owner Setup Checklist', () => {
    it('centralizes official URLs and sanitizes shared application origins (rejecting AI Studio preview hosts)', () => {
      expect(OFFICIAL_MARKETING_URL).toBe('https://yillee.com');
      expect(OFFICIAL_APP_URL).toBe('https://app.yillee.com');
      expect(OFFICIAL_SUPPORT_EMAIL).toBe('help@rainbyte.studio');

      // Official app URL is preserved
      expect(sanitizeSharedApplicationOrigin('https://app.yillee.com')).toBe(
        'https://app.yillee.com'
      );
      expect(sanitizeSharedApplicationOrigin('https://app.yillee.com/')).toBe(
        'https://app.yillee.com'
      );

      // AI Studio preview hosts (ais-dev-* and ais-pre-*) are rejected (returns '')
      expect(
        sanitizeSharedApplicationOrigin(
          'https://ais-dev-abc123-863803713738.europe-west1.run.app'
        )
      ).toBe('');
      expect(
        sanitizeSharedApplicationOrigin(
          'https://ais-pre-abc123-863803713738.europe-west1.run.app'
        )
      ).toBe('');

      // Malformed or non-HTTP/HTTPS origins return ''
      expect(sanitizeSharedApplicationOrigin('javascript:alert(1)')).toBe('');
      expect(sanitizeSharedApplicationOrigin('')).toBe('');
    });

    it('builds early-access mailto links with subject and body prompts', () => {
      const mailto = buildEarlyAccessMailtoUrl();
      expect(mailto.startsWith('mailto:help@rainbyte.studio?')).toBe(true);
      expect(decodeURIComponent(mailto)).toContain(EARLY_ACCESS_EMAIL_SUBJECT);
      expect(decodeURIComponent(mailto)).toContain('Name:');
      expect(decodeURIComponent(mailto)).toContain('Studio or company:');
      expect(decodeURIComponent(mailto)).toContain('What kind of work do you do?');
      expect(decodeURIComponent(mailto)).toContain(
        'What would you like Yillee to help you manage?'
      );
    });

    it('builds and parses studio early-access invitation links distinctly from client portal invitations', () => {
      const token = 'aabbccddeeff00112233445566778899aabbccddeeff00112233445566778899';
      const url = buildStudioInvitationUrl('https://app.yillee.com', 'sinv_101', token);
      expect(url).toContain('https://app.yillee.com/');
      expect(url).toContain('studio_invite=');

      const parsed = parseStudioInvitationTokenFromLocation(
        `?studio_invite=sinv_101.${token}`
      );
      expect(parsed).toEqual({
        invitationId: 'sinv_101',
        rawToken: token,
      });

      // Does not confuse studio_invite with portal_invite
      expect(parsePortalInvitationTokenFromLocation(`?studio_invite=sinv_101.${token}`)).toBeNull();
      expect(
        parseStudioInvitationTokenFromLocation(`?portal_invite=ws_1.cinv_1.${token}`)
      ).toBeNull();
    });

    it('waits for both studio and client membership queries before resolving post-sign-in routing and handles errors', () => {
      // 1. Waiting for studio membership query
      expect(
        resolvePostSignInAccessState({
          workspaceLoading: true,
          clientMembershipLoading: false,
          membershipFetchError: null,
          studioMembershipsCount: 0,
          activeClientMembershipsCount: 0,
          revokedClientMembershipsCount: 0,
          hasPendingPortalInvite: false,
          hasPendingStudioInvite: false,
          contextConfirmed: false,
        })
      ).toBe('loading_memberships');

      // 2. Waiting for client membership query
      expect(
        resolvePostSignInAccessState({
          workspaceLoading: false,
          clientMembershipLoading: true,
          membershipFetchError: null,
          studioMembershipsCount: 0,
          activeClientMembershipsCount: 0,
          revokedClientMembershipsCount: 0,
          hasPendingPortalInvite: false,
          hasPendingStudioInvite: false,
          contextConfirmed: false,
        })
      ).toBe('loading_memberships');

      // 3. Membership query failure returns retryable error (never early_access_pending)
      expect(
        resolvePostSignInAccessState({
          workspaceLoading: false,
          clientMembershipLoading: false,
          membershipFetchError: 'Firestore permission or network error',
          studioMembershipsCount: 0,
          activeClientMembershipsCount: 0,
          revokedClientMembershipsCount: 0,
          hasPendingPortalInvite: false,
          hasPendingStudioInvite: false,
          contextConfirmed: false,
        })
      ).toBe('membership_fetch_error');

      // 4. Invited studio user -> pending_studio_invitation
      expect(
        resolvePostSignInAccessState({
          workspaceLoading: false,
          clientMembershipLoading: false,
          membershipFetchError: null,
          studioMembershipsCount: 0,
          activeClientMembershipsCount: 0,
          revokedClientMembershipsCount: 0,
          hasPendingPortalInvite: false,
          hasPendingStudioInvite: true,
          contextConfirmed: false,
        })
      ).toBe('pending_studio_invitation');

      // 5. Invited client user -> pending_portal_invitation
      expect(
        resolvePostSignInAccessState({
          workspaceLoading: false,
          clientMembershipLoading: false,
          membershipFetchError: null,
          studioMembershipsCount: 0,
          activeClientMembershipsCount: 0,
          revokedClientMembershipsCount: 0,
          hasPendingPortalInvite: true,
          hasPendingStudioInvite: false,
          contextConfirmed: false,
        })
      ).toBe('pending_portal_invitation');

      // 6. Dual-access user (studio + client) -> context_selector_required until confirmed
      expect(
        resolvePostSignInAccessState({
          workspaceLoading: false,
          clientMembershipLoading: false,
          membershipFetchError: null,
          studioMembershipsCount: 1,
          activeClientMembershipsCount: 1,
          revokedClientMembershipsCount: 0,
          hasPendingPortalInvite: false,
          hasPendingStudioInvite: false,
          contextConfirmed: false,
        })
      ).toBe('context_selector_required');

      // 7. Existing studio user -> studio_workspace
      expect(
        resolvePostSignInAccessState({
          workspaceLoading: false,
          clientMembershipLoading: false,
          membershipFetchError: null,
          studioMembershipsCount: 1,
          activeClientMembershipsCount: 0,
          revokedClientMembershipsCount: 0,
          hasPendingPortalInvite: false,
          hasPendingStudioInvite: false,
          contextConfirmed: false,
        })
      ).toBe('studio_workspace');

      // 8. Existing client portal user -> client_portal
      expect(
        resolvePostSignInAccessState({
          workspaceLoading: false,
          clientMembershipLoading: false,
          membershipFetchError: null,
          studioMembershipsCount: 0,
          activeClientMembershipsCount: 1,
          revokedClientMembershipsCount: 0,
          hasPendingPortalInvite: false,
          hasPendingStudioInvite: false,
          contextConfirmed: false,
        })
      ).toBe('client_portal');

      // 9. Revoked client user -> revoked_access
      expect(
        resolvePostSignInAccessState({
          workspaceLoading: false,
          clientMembershipLoading: false,
          membershipFetchError: null,
          studioMembershipsCount: 0,
          activeClientMembershipsCount: 0,
          revokedClientMembershipsCount: 1,
          hasPendingPortalInvite: false,
          hasPendingStudioInvite: false,
          contextConfirmed: false,
        })
      ).toBe('revoked_access');

      // 10. Uninvited user with no memberships -> early_access_pending
      expect(
        resolvePostSignInAccessState({
          workspaceLoading: false,
          clientMembershipLoading: false,
          membershipFetchError: null,
          studioMembershipsCount: 0,
          activeClientMembershipsCount: 0,
          revokedClientMembershipsCount: 0,
          hasPendingPortalInvite: false,
          hasPendingStudioInvite: false,
          contextConfirmed: false,
        })
      ).toBe('early_access_pending');
    });

    it('computes Owner Setup Checklist state without treating initial default workspace values as confirmed business details', () => {
      const freshlyProvisionedWorkspace: Workspace = {
        id: 'ws_new_studio',
        name: 'Aegean Digital',
        slug: 'aegean-digital',
        ownerId: 'u_owner_new',
        defaultCurrency: 'EUR',
        timezone: 'Europe/Athens',
        dateFormat: 'DD/MM/YYYY',
        logoText: 'AD',
        contactEmail: 'founder@aegean.gr',
        contactPhone: '',
        billingAddress: '',
        taxId: '',
        hasDemoData: false,
        businessDetailsConfirmed: false,
        createdAt: '2026-11-05T10:00:00Z',
        updatedAt: '2026-11-05T10:00:00Z',
      };

      const initialChecklist = computeOwnerSetupChecklistState({
        workspace: freshlyProvisionedWorkspace,
        isOwner: true,
        clientsCount: 0,
        quotesCount: 0,
        servicesCount: 0,
        portalConfig: null,
        dismissed: false,
      });

      expect(initialChecklist.steps).toHaveLength(4);
      // Step 1 is NOT completed until owner saves workspace settings (businessDetailsConfirmed === true)
      expect(initialChecklist.steps[0].id).toBe('business_details');
      expect(initialChecklist.steps[0].completed).toBe(false);
      expect(initialChecklist.steps[1].id).toBe('first_client');
      expect(initialChecklist.steps[1].completed).toBe(false);
      expect(initialChecklist.steps[2].id).toBe('first_quote_or_service');
      expect(initialChecklist.steps[2].completed).toBe(false);
      expect(initialChecklist.steps[3].id).toBe('client_portal');
      expect(initialChecklist.steps[3].optional).toBe(true);
      expect(initialChecklist.steps[3].completed).toBe(false);
      expect(initialChecklist.requiredStepsCompletedCount).toBe(0);
      expect(initialChecklist.totalRequiredStepsCount).toBe(3);

      // After owner saves business details, adds 1 client, and creates 1 quote
      const confirmedChecklist = computeOwnerSetupChecklistState({
        workspace: { ...freshlyProvisionedWorkspace, businessDetailsConfirmed: true },
        isOwner: true,
        clientsCount: 1,
        quotesCount: 1,
        servicesCount: 0,
        portalConfig: null,
        dismissed: false,
      });
      expect(confirmedChecklist.steps[0].completed).toBe(true);
      expect(confirmedChecklist.steps[1].completed).toBe(true);
      expect(confirmedChecklist.steps[2].completed).toBe(true);
      expect(confirmedChecklist.allRequiredStepsComplete).toBe(true);
      expect(confirmedChecklist.requiredStepsCompletedCount).toBe(3);
    });
  });

  // 16. New Service Creation Defaults, Contextual Prefill, Validation & State Isolation
  describe('16. New Service Form Defaults, Context Prefill, Validation & State Isolation', () => {
    const wsId = 'ws_rainbyte';
    const clientAlpha: Client = {
      id: 'cli_alpha',
      workspaceId: wsId,
      name: 'Alpha Studio Client',
      contactName: 'Maria Alpha',
      email: 'maria@alpha.example',
      phone: '',
      billingAddress: '',
      taxId: '',
      notes: '',
      status: 'active',
      isDemo: false,
      createdBy: 'u_owner_1',
      createdAt: '2026-11-01T10:00:00Z',
      updatedAt: '2026-11-01T10:00:00Z',
    };
    const clientBeta: Client = {
      id: 'cli_beta',
      workspaceId: wsId,
      name: 'Beta Retail Group',
      contactName: 'Nikos Beta',
      email: 'nikos@beta.example',
      phone: '',
      billingAddress: '',
      taxId: '',
      notes: '',
      status: 'active',
      isDemo: false,
      createdBy: 'u_owner_1',
      createdAt: '2026-11-01T10:00:00Z',
      updatedAt: '2026-11-01T10:00:00Z',
    };
    const foreignClient: Client = {
      ...clientAlpha,
      id: 'cli_foreign',
      workspaceId: 'ws_other_studio',
      name: 'Foreign Workspace Client',
    };

    const assetAlpha1: Website = {
      id: 'web_alpha_1',
      workspaceId: wsId,
      clientId: clientAlpha.id,
      name: 'alpha.example.com',
      assetType: 'website',
      url: 'https://alpha.example.com',
      platform: 'Next.js',
      hostingProvider: 'Vercel',
      registrar: 'Cloudflare',
      ownershipBilling: 'studio_managed',
      credentialRef: '',
      notes: '',
      status: 'live',
      isDemo: false,
      createdBy: 'u_owner_1',
      createdAt: '2026-11-01T10:00:00Z',
      updatedAt: '2026-11-01T10:00:00Z',
    };
    const assetBeta1: Website = {
      ...assetAlpha1,
      id: 'web_beta_1',
      clientId: clientBeta.id,
      name: 'beta-shop.example.com',
    };
    const foreignAsset: Website = {
      ...assetAlpha1,
      id: 'web_foreign_1',
      workspaceId: 'ws_other_studio',
      clientId: clientAlpha.id,
      name: 'foreign.example.com',
    };

    it('16.1 starts with clean creation defaults and never injects 300.00, 60.00, Hetzner Cloud EU, auto-renew true, or active status', () => {
      const state = buildInitialServiceFormState({
        clients: [clientAlpha, clientBeta],
        websites: [assetAlpha1, assetBeta1],
        workspaceId: wsId,
        defaultCurrency: 'EUR',
        todayISO: '2026-11-07',
      });

      expect(state.name).toBe('');
      expect(state.sellingPriceInput).toBe('');
      expect(state.directCostInput).toBe('');
      expect(state.provider).toBe('');
      expect(state.providerRenewalDate).toBe('');
      expect(state.providerAutoRenew).toBe(false);
      expect(state.notes).toBe('');
      expect(state.currency).toBe('EUR');
      expect(state.billingInterval).toBe('annual');
      expect(state.status).toBe('proposed');
      // Opened from general Services page without client context -> requires explicit client selection
      expect(state.clientId).toBe('');
      expect(state.websiteId).toBe('');
      expect(state.startDate).toBe('2026-11-07');
      expect(state.coverageStartDate).toBe('2026-11-07');
      expect(state.coverageEndDate).toBe('2027-11-07');
      expect(state.nextRenewalDate).toBe('2027-11-07');
      expect(state.paymentDueDate).toBe('2027-11-07');
      expect(state.prefillAttribution).toBeNull();

      // Subtitle wording separation between creation and edit mode
      expect(NEW_SERVICE_MODAL_SUBTITLE).toBe(
        'Create a recurring service for a client and set its coverage and renewal details.'
      );
      expect(EDIT_SERVICE_MODAL_SUBTITLE).toContain(
        'Editing current service prices updates future renewals only'
      );
    });

    it('16.2 prevents state leakage from editing an existing service and never injects fictional defaults into empty optional fields when editing', () => {
      const existingServiceWithPopulatedFields: Service = {
        id: 'srv_existing_1',
        workspaceId: wsId,
        clientId: clientAlpha.id,
        websiteId: assetAlpha1.id,
        name: 'Managed Production Hosting',
        category: 'hosting',
        sellingPriceMinor: 48000,
        directCostMinor: 9600,
        currency: 'USD',
        billingInterval: 'annual',
        startDate: '2026-01-15',
        coverageStartDate: '2026-01-15',
        coverageEndDate: '2027-01-15',
        nextRenewalDate: '2027-01-15',
        paymentDueDate: '2027-01-15',
        provider: 'AWS Frankfurt',
        providerRenewalDate: '2027-01-10',
        providerAutoRenew: true,
        status: 'active',
        notes: 'Custom SLA notes',
        isDemo: false,
        createdBy: 'u_owner_1',
        createdAt: '2026-01-15T10:00:00Z',
        updatedAt: '2026-01-15T10:00:00Z',
      };

      const editState = buildInitialServiceFormState({
        initialService: existingServiceWithPopulatedFields,
        clients: [clientAlpha, clientBeta],
        websites: [assetAlpha1, assetBeta1],
        workspaceId: wsId,
        defaultCurrency: 'EUR',
        todayISO: '2026-11-07',
      });

      expect(editState.name).toBe('Managed Production Hosting');
      expect(editState.sellingPriceInput).toBe('480.00');
      expect(editState.directCostInput).toBe('96.00');
      expect(editState.provider).toBe('AWS Frankfurt');
      expect(editState.providerRenewalDate).toBe('2027-01-10');
      expect(editState.providerAutoRenew).toBe(true);
      expect(editState.status).toBe('active');
      expect(editState.currency).toBe('USD');

      // Editing a service whose optional fields (directCostMinor, provider, providerRenewalDate) are empty/null
      const existingServiceWithBlankOptionals: Service = {
        ...existingServiceWithPopulatedFields,
        id: 'srv_existing_2',
        directCostMinor: null,
        provider: '',
        providerRenewalDate: '',
        providerAutoRenew: false,
      };
      const editBlankState = buildInitialServiceFormState({
        initialService: existingServiceWithBlankOptionals,
        clients: [clientAlpha, clientBeta],
        websites: [assetAlpha1, assetBeta1],
        workspaceId: wsId,
        defaultCurrency: 'EUR',
        todayISO: '2026-11-07',
      });

      expect(editBlankState.directCostInput).toBe('');
      expect(editBlankState.provider).toBe('');
      expect(editBlankState.providerRenewalDate).toBe('');
      expect(editBlankState.providerAutoRenew).toBe(false);

      // Opening a fresh creation state immediately after editing must not retain any values from the edited service
      const subsequentCreateState = buildInitialServiceFormState({
        clients: [clientAlpha, clientBeta],
        websites: [assetAlpha1, assetBeta1],
        workspaceId: wsId,
        defaultCurrency: 'EUR',
        todayISO: '2026-11-07',
      });

      expect(subsequentCreateState.name).toBe('');
      expect(subsequentCreateState.sellingPriceInput).toBe('');
      expect(subsequentCreateState.directCostInput).toBe('');
      expect(subsequentCreateState.provider).toBe('');
      expect(subsequentCreateState.providerRenewalDate).toBe('');
      expect(subsequentCreateState.providerAutoRenew).toBe(false);
      expect(subsequentCreateState.status).toBe('proposed');
      expect(subsequentCreateState.clientId).toBe('');
      expect(subsequentCreateState.websiteId).toBe('');
    });

    it('16.3 prefills authorized client and asset context and enforces strict client/workspace asset filtering', () => {
      // Opened from Client Alpha 360° or Asset Alpha row
      const contextState = buildInitialServiceFormState({
        clients: [clientAlpha, clientBeta, foreignClient],
        websites: [assetAlpha1, assetBeta1, foreignAsset],
        workspaceId: wsId,
        defaultCurrency: 'EUR',
        defaultClientId: clientAlpha.id,
        defaultWebsiteId: assetAlpha1.id,
        todayISO: '2026-11-07',
      });

      expect(contextState.clientId).toBe(clientAlpha.id);
      expect(contextState.websiteId).toBe(assetAlpha1.id);

      // Cross-client asset prefill is rejected
      const mismatchedAssetState = buildInitialServiceFormState({
        clients: [clientAlpha, clientBeta],
        websites: [assetAlpha1, assetBeta1],
        workspaceId: wsId,
        defaultCurrency: 'EUR',
        defaultClientId: clientAlpha.id,
        defaultWebsiteId: assetBeta1.id,
        todayISO: '2026-11-07',
      });
      expect(mismatchedAssetState.clientId).toBe(clientAlpha.id);
      expect(mismatchedAssetState.websiteId).toBe('');

      // Cross-workspace client or asset prefill is rejected
      const crossWorkspaceState = buildInitialServiceFormState({
        clients: [clientAlpha, foreignClient],
        websites: [assetAlpha1, foreignAsset],
        workspaceId: wsId,
        defaultCurrency: 'EUR',
        defaultClientId: foreignClient.id,
        defaultWebsiteId: foreignAsset.id,
        todayISO: '2026-11-07',
      });
      expect(crossWorkspaceState.clientId).toBe('');
      expect(crossWorkspaceState.websiteId).toBe('');

      // Changing the selected client clears any previously selected asset from another client
      const afterClientSwitch = handleServiceFormClientChange(
        contextState,
        clientBeta.id,
        [assetAlpha1, assetBeta1]
      );
      expect(afterClientSwitch.clientId).toBe(clientBeta.id);
      expect(afterClientSwitch.websiteId).toBe('');
    });

    it('16.4 validates required selling price and preserves null for unknown direct cost vs 0 for explicit zero cost', () => {
      const baseState = buildInitialServiceFormState({
        clients: [clientAlpha],
        websites: [assetAlpha1],
        workspaceId: wsId,
        defaultCurrency: 'EUR',
        defaultClientId: clientAlpha.id,
        todayISO: '2026-11-07',
      });

      // Missing service name
      expect(
        validateAndBuildServicePayload({
          state: { ...baseState, name: '   ', sellingPriceInput: '240.00' },
          authorizedClients: [clientAlpha],
          authorizedWebsites: [assetAlpha1],
        }).valid
      ).toBe(false);

      // Missing client selection
      expect(
        validateAndBuildServicePayload({
          state: { ...baseState, clientId: '', name: 'Annual Hosting', sellingPriceInput: '240.00' },
          authorizedClients: [clientAlpha],
          authorizedWebsites: [assetAlpha1],
        }).valid
      ).toBe(false);

      // Empty, zero, negative, or non-numeric selling price rejected
      for (const invalidPrice of ['', '   ', '0', '0.00', '-50', 'abc']) {
        const res = validateAndBuildServicePayload({
          state: {
            ...baseState,
            name: 'Annual Hosting',
            sellingPriceInput: invalidPrice,
          },
          authorizedClients: [clientAlpha],
          authorizedWebsites: [assetAlpha1],
        });
        expect(res.valid).toBe(false);
      }

      // Blank direct cost is saved as null (unknown cost must not silently become 0)
      const validWithUnknownCost = validateAndBuildServicePayload({
        state: {
          ...baseState,
          name: 'Annual Hosting',
          sellingPriceInput: '240.00',
          directCostInput: '',
        },
        authorizedClients: [clientAlpha],
        authorizedWebsites: [assetAlpha1],
      });
      expect(validWithUnknownCost.valid).toBe(true);
      if (validWithUnknownCost.valid) {
        expect(validWithUnknownCost.payload.sellingPriceMinor).toBe(24000);
        expect(validWithUnknownCost.payload.directCostMinor).toBeNull();
        expect(validWithUnknownCost.payload.provider).toBe('');
        expect(validWithUnknownCost.payload.providerRenewalDate).toBe('');
        expect(validWithUnknownCost.payload.providerAutoRenew).toBe(false);
        expect(validWithUnknownCost.payload.status).toBe('proposed');
      }

      // Explicit '0' or '0.00' direct cost is saved as integer 0
      const validWithZeroCost = validateAndBuildServicePayload({
        state: {
          ...baseState,
          name: 'Included Domain Renewal',
          sellingPriceInput: '35.00',
          directCostInput: '0.00',
        },
        authorizedClients: [clientAlpha],
        authorizedWebsites: [assetAlpha1],
      });
      expect(validWithZeroCost.valid).toBe(true);
      if (validWithZeroCost.valid) {
        expect(validWithZeroCost.payload.directCostMinor).toBe(0);
      }

      // Explicit positive direct cost is saved in minor units
      const validWithPositiveCost = validateAndBuildServicePayload({
        state: {
          ...baseState,
          name: 'Managed Cloud Server',
          sellingPriceInput: '360.00',
          directCostInput: '72.50',
        },
        authorizedClients: [clientAlpha],
        authorizedWebsites: [assetAlpha1],
      });
      expect(validWithPositiveCost.valid).toBe(true);
      if (validWithPositiveCost.valid) {
        expect(validWithPositiveCost.payload.sellingPriceMinor).toBe(36000);
        expect(validWithPositiveCost.payload.directCostMinor).toBe(7250);
      }
    });

    it('16.5 supports explicit quote/template prefilling and calculates renewal dates without overwriting user-edited dates or provider renewal dates', () => {
      const initialState = buildInitialServiceFormState({
        clients: [clientAlpha, clientBeta],
        websites: [assetAlpha1, assetBeta1],
        workspaceId: wsId,
        defaultCurrency: 'EUR',
        todayISO: '2026-11-07',
      });

      // Explicit prefill from an accepted/sent quote recurring item
      const quotePrefilled = applyExplicitServicePrefill(
        initialState,
        {
          sourceType: 'quote',
          sourceId: 'quo_2026_009',
          sourceLabel: 'Quote Q-2026-009 · Beta Retail Group',
          currency: 'EUR',
          clientId: clientBeta.id,
          recurringStartConditions: 'Starts after store launch',
          lineItem: {
            id: 'li_rec_1',
            itemType: 'recurring',
            description: 'Annual Care Plan',
            quantity: 1,
            unitPriceMinor: 42000,
            lineTotalMinor: 42000,
            billingInterval: 'annual',
            serviceCategory: 'care',
            startConditionNote: 'Starts after store launch',
          },
        },
        [clientAlpha, clientBeta]
      );

      expect(quotePrefilled.clientId).toBe(clientBeta.id);
      expect(quotePrefilled.name).toBe('Annual Care Plan');
      expect(quotePrefilled.category).toBe('care');
      expect(quotePrefilled.sellingPriceInput).toBe('420.00');
      // Direct cost and provider remain clean/empty when prefilled from a client quote
      expect(quotePrefilled.directCostInput).toBe('');
      expect(quotePrefilled.provider).toBe('');
      expect(quotePrefilled.providerAutoRenew).toBe(false);
      expect(quotePrefilled.prefillAttribution?.sourceLabel).toBe(
        'Quote Q-2026-009 · Beta Retail Group'
      );

      // Changing start date recalculates coverageEndDate, nextRenewalDate, and paymentDueDate when not manually edited, and NEVER overwrites providerRenewalDate
      const withStartChanged = recalculateServiceFormDates(quotePrefilled, {
        field: 'startDate',
        value: '2026-12-01',
      });
      expect(withStartChanged.startDate).toBe('2026-12-01');
      expect(withStartChanged.coverageStartDate).toBe('2026-12-01');
      expect(withStartChanged.coverageEndDate).toBe('2027-12-01');
      expect(withStartChanged.nextRenewalDate).toBe('2027-12-01');
      expect(withStartChanged.paymentDueDate).toBe('2027-12-01');
      expect(withStartChanged.providerRenewalDate).toBe('');

      // If user explicitly edits paymentDueDate, changing billingInterval respects the user edit and keeps providerRenewalDate independent
      const withEditedDue = recalculateServiceFormDates(withStartChanged, {
        field: 'paymentDueDate',
        value: '2027-11-20',
      });
      const withProviderRen = recalculateServiceFormDates(withEditedDue, {
        field: 'providerRenewalDate',
        value: '2027-11-15',
      });
      const afterIntervalChange = recalculateServiceFormDates(withProviderRen, {
        field: 'billingInterval',
        value: 'monthly',
      });
      expect(afterIntervalChange.coverageEndDate).toBe('2027-01-01');
      expect(afterIntervalChange.nextRenewalDate).toBe('2027-01-01');
      // Preserved user-edited paymentDueDate and independent providerRenewalDate
      expect(afterIntervalChange.paymentDueDate).toBe('2027-11-20');
      expect(afterIntervalChange.providerRenewalDate).toBe('2027-11-15');

      // Workspace timezone date helper returns valid YYYY-MM-DD
      const athensToday = getWorkspaceTodayISO(
        'Europe/Athens',
        new Date('2026-11-07T23:30:00.000Z')
      );
      expect(athensToday).toBe('2026-11-08');
    });
  });

  // 17. Service Catalog, One-Time & Recurring Client Services, and Billing Integration
  describe('17. Service Catalog, One-Time & Recurring Client Services, and Billing Integration', () => {
    const wsId = 'ws_rainbyte';
    const clientAlpha: Client = {
      id: 'cli_alpha',
      workspaceId: wsId,
      name: 'Alpha Studio Client',
      contactName: 'Maria Alpha',
      email: 'maria@alpha.example',
      phone: '',
      billingAddress: '',
      taxId: '',
      notes: '',
      status: 'active',
      isDemo: false,
      createdBy: 'u_owner_1',
      createdAt: '2026-11-01T10:00:00Z',
      updatedAt: '2026-11-01T10:00:00Z',
    };
    const assetAlpha: Website = {
      id: 'web_alpha_1',
      workspaceId: wsId,
      clientId: clientAlpha.id,
      name: 'alpha.example.com',
      assetType: 'website',
      url: 'https://alpha.example.com',
      platform: 'Next.js',
      hostingProvider: 'Vercel',
      registrar: 'Cloudflare',
      ownershipBilling: 'studio_managed',
      credentialRef: '',
      notes: '',
      status: 'live',
      isDemo: false,
      createdBy: 'u_owner_1',
      createdAt: '2026-11-01T10:00:00Z',
      updatedAt: '2026-11-01T10:00:00Z',
    };

    it('17.1 creates and validates reusable catalog items without a client, with clean defaults and zero financial obligations', () => {
      const initialCatalogForm = buildInitialCatalogItemFormState({
        defaultCurrency: 'EUR',
      });
      expect(initialCatalogForm.mode).toBe('create');
      expect(initialCatalogForm.name).toBe('');
      expect(initialCatalogForm.defaultPriceInput).toBe('');
      expect(initialCatalogForm.directCostInput).toBe('');
      expect(initialCatalogForm.currency).toBe('EUR');
      expect(initialCatalogForm.billingType).toBe('recurring');
      expect(initialCatalogForm.billingInterval).toBe('annual');
      expect(initialCatalogForm.status).toBe('active');

      // Missing name or price rejected
      expect(validateAndBuildCatalogItemPayload(initialCatalogForm).valid).toBe(false);
      expect(
        validateAndBuildCatalogItemPayload({
          ...initialCatalogForm,
          name: 'Technical SEO Audit',
          defaultPriceInput: '0',
        }).valid
      ).toBe(false);

      // Valid one-time catalog item with unknown direct cost (saved as null, never silently 0)
      const oneTimeCatalogValidation = validateAndBuildCatalogItemPayload({
        ...initialCatalogForm,
        name: 'Technical SEO Audit',
        description: 'Comprehensive Core Web Vitals & indexing audit',
        category: 'custom',
        billingType: 'one_time',
        defaultPriceInput: '450.00',
        directCostInput: '',
        defaultScope: 'Audit report + 60m walkthrough',
      });
      expect(oneTimeCatalogValidation.valid).toBe(true);
      if (oneTimeCatalogValidation.valid) {
        expect(oneTimeCatalogValidation.payload.billingType).toBe('one_time');
        expect(oneTimeCatalogValidation.payload.defaultPriceMinor).toBe(45000);
        expect(oneTimeCatalogValidation.payload.directCostMinor).toBeNull();
        expect(oneTimeCatalogValidation.payload.billingInterval).toBeUndefined();
      }
    });

    it('17.2 copies catalog item snapshots into client services and quotes so later catalog edits never mutate existing records', () => {
      const catalogItem: ServiceCatalogItem = {
        id: 'cat_seo_audit',
        workspaceId: wsId,
        name: 'Technical SEO Audit',
        description: 'Comprehensive technical SEO & CWV audit',
        category: 'custom',
        billingType: 'one_time',
        defaultPriceMinor: 45000,
        currency: 'EUR',
        directCostMinor: 5000,
        defaultScope: 'Includes crawl analysis and action plan',
        status: 'active',
        isDemo: false,
        createdBy: 'u_owner_1',
        createdAt: '2026-11-01T10:00:00Z',
        updatedAt: '2026-11-01T10:00:00Z',
      };

      const formFromCatalog = buildInitialServiceFormState({
        workspaceId: wsId,
        defaultCurrency: 'EUR',
        todayISO: '2026-11-07',
        clients: [clientAlpha],
        websites: [assetAlpha],
        defaultClientId: clientAlpha.id,
        catalogItemPrefill: catalogItem,
      });

      expect(formFromCatalog.billingType).toBe('one_time');
      expect(formFromCatalog.name).toBe('Technical SEO Audit');
      expect(formFromCatalog.sellingPriceInput).toBe('450.00');
      expect(formFromCatalog.directCostInput).toBe('50.00');
      expect(formFromCatalog.sourceCatalogItemId).toBe(catalogItem.id);

      const builtService = validateAndBuildServicePayload({
        state: { ...formFromCatalog, performedDate: '2026-11-15', status: 'in_progress' },
        authorizedClients: [clientAlpha],
        authorizedWebsites: [assetAlpha],
      });
      expect(builtService.valid).toBe(true);

      const quoteLineItem = createQuoteLineItemFromCatalogItem(catalogItem, 'li_cat_1');
      expect(quoteLineItem.itemType).toBe('one_time');
      expect(quoteLineItem.unitPriceMinor).toBe(45000);
      expect(quoteLineItem.sourceCatalogItemId).toBe(catalogItem.id);

      // Mutating or archiving the catalog item later does not alter the built service snapshot or quote line item
      const editedCatalogItem: ServiceCatalogItem = {
        ...catalogItem,
        name: 'Enterprise SEO Audit v2',
        defaultPriceMinor: 90000,
        status: 'archived',
      };
      expect(editedCatalogItem.defaultPriceMinor).toBe(90000);
      if (builtService.valid) {
        expect(builtService.payload.name).toBe('Technical SEO Audit');
        expect(builtService.payload.sellingPriceMinor).toBe(45000);
      }
      expect(quoteLineItem.unitPriceMinor).toBe(45000);
    });

    it('17.3 excludes one-time services from recurring revenue calculations and renewal queues, while defaulting legacy services without billingType to recurring', () => {
      const legacyRecurringService: Service = {
        id: 'srv_legacy_rec',
        workspaceId: wsId,
        clientId: clientAlpha.id,
        websiteId: assetAlpha.id,
        name: 'Annual Managed Hosting',
        category: 'hosting',
        // billingType intentionally omitted to simulate legacy record
        sellingPriceMinor: 36000,
        directCostMinor: 6000,
        currency: 'EUR',
        billingInterval: 'annual',
        startDate: '2026-01-01',
        coverageStartDate: '2026-01-01',
        coverageEndDate: '2026-11-15',
        nextRenewalDate: '2026-11-15',
        paymentDueDate: '2026-11-15',
        provider: 'Hetzner',
        providerRenewalDate: '2026-11-15',
        providerAutoRenew: true,
        status: 'active',
        notes: '',
        isDemo: false,
        createdBy: 'u_owner_1',
        createdAt: '2026-01-01T10:00:00Z',
        updatedAt: '2026-01-01T10:00:00Z',
      };

      const oneTimeService: Service = {
        id: 'srv_one_time_1',
        workspaceId: wsId,
        clientId: clientAlpha.id,
        websiteId: assetAlpha.id,
        name: 'Emergency Malware Cleanup',
        description: 'One-time incident response and hardening',
        category: 'custom',
        billingType: 'one_time',
        sellingPriceMinor: 50000,
        directCostMinor: 10000,
        currency: 'EUR',
        billingInterval: 'annual',
        startDate: '2026-11-07',
        performedDate: '2026-11-07',
        coverageStartDate: '',
        coverageEndDate: '',
        nextRenewalDate: '',
        paymentDueDate: '',
        provider: '',
        providerRenewalDate: '',
        providerAutoRenew: false,
        status: 'completed',
        notes: '',
        isDemo: false,
        createdBy: 'u_owner_1',
        createdAt: '2026-11-07T10:00:00Z',
        updatedAt: '2026-11-07T10:00:00Z',
      };

      expect(resolveServiceBillingType(legacyRecurringService)).toBe('recurring');
      expect(resolveServiceBillingType(oneTimeService)).toBe('one_time');

      // One-time service contributes 0 to annualized recurring value and direct cost
      expect(calculateAnnualizedValueMinor(legacyRecurringService)).toBe(36000);
      expect(calculateAnnualizedDirectCostMinor(legacyRecurringService)).toBe(6000);
      expect(calculateAnnualizedValueMinor(oneTimeService)).toBe(0);
      expect(calculateAnnualizedDirectCostMinor(oneTimeService)).toBe(0);

      // One-time service never enters renewal windows
      expect(deriveServiceRenewalWindow(oneTimeService, '2026-11-07').window).toBe('inactive');
      expect(deriveServiceRenewalWindow(legacyRecurringService, '2026-11-07').window).toBe('due_15');

      // Dashboard metrics include only recurring services in annualizedRecurringMinor and renewal queues
      const dash = computeDashboardMetrics({
        projects: [],
        services: [legacyRecurringService, oneTimeService],
        charges: [],
        payments: [],
        tasks: [],
        referenceDateISO: '2026-11-07',
        primaryCurrency: 'EUR',
      });
      expect(dash.primaryTotals.annualizedRecurringMinor).toBe(36000);
      expect(dash.upcomingRenewals.map((r) => r.service.id)).toEqual(['srv_legacy_rec']);
    });

    it('17.4 blocks converting an existing service between one_time and recurring once billing history exists', () => {
      const existingOneTime: Service = {
        id: 'srv_ot_locked',
        workspaceId: wsId,
        clientId: clientAlpha.id,
        websiteId: '',
        name: 'Database Migration',
        category: 'custom',
        billingType: 'one_time',
        sellingPriceMinor: 60000,
        directCostMinor: null,
        currency: 'EUR',
        billingInterval: 'annual',
        startDate: '2026-11-07',
        performedDate: '2026-11-07',
        coverageStartDate: '',
        coverageEndDate: '',
        nextRenewalDate: '',
        paymentDueDate: '',
        provider: '',
        providerRenewalDate: '',
        providerAutoRenew: false,
        status: 'in_progress',
        linkedChargeId: 'chg_srv_srv_ot_locked',
        notes: '',
        isDemo: false,
        createdBy: 'u_owner_1',
        createdAt: '2026-11-07T10:00:00Z',
        updatedAt: '2026-11-07T10:00:00Z',
      };

      const existingCharge: Charge = {
        id: 'chg_srv_srv_ot_locked',
        workspaceId: wsId,
        clientId: clientAlpha.id,
        sourceType: 'service_one_time',
        sourceId: existingOneTime.id,
        serviceId: existingOneTime.id,
        description: 'Database Migration',
        issueDate: '2026-11-07',
        dueDate: '2026-11-21',
        currency: 'EUR',
        amountMinor: 60000,
        paidMinor: 0,
        remainingMinor: 60000,
        isVoid: false,
        voidReason: '',
        externalInvoiceRef: '',
        isDemo: false,
        createdBy: 'u_owner_1',
        createdAt: '2026-11-07T10:00:00Z',
        updatedAt: '2026-11-07T10:00:00Z',
      };

      expect(hasServiceBillingHistory(existingOneTime, [existingCharge], [])).toBe(true);

      const editState = buildInitialServiceFormState({
        workspaceId: wsId,
        defaultCurrency: 'EUR',
        todayISO: '2026-11-07',
        clients: [clientAlpha],
        websites: [assetAlpha],
        initialService: existingOneTime,
      });

      const attemptConversion = validateAndBuildServicePayload({
        state: { ...editState, billingType: 'recurring' },
        authorizedClients: [clientAlpha],
        authorizedWebsites: [assetAlpha],
        existingService: existingOneTime,
        existingCharges: [existingCharge],
        existingRenewals: [],
      });

      expect(attemptConversion.valid).toBe(false);
      if (!attemptConversion.valid) {
        expect(attemptConversion.error).toMatch(/cannot convert/i);
      }
    });

    it('17.5 End-to-End Flow 1: Catalog item → one-time client service → explicit charge → partial payment → final payment (keeping operational and financial states separate)', () => {
      // 1. Create catalog item
      const catValidation = validateAndBuildCatalogItemPayload({
        mode: 'create',
        editingCatalogItemId: null,
        name: 'Performance Optimization Sprint',
        description: 'Frontend bundle & database query optimization',
        category: 'custom',
        billingType: 'one_time',
        defaultPriceInput: '800.00',
        directCostInput: '120.00',
        currency: 'EUR',
        billingInterval: 'annual',
        defaultScope: 'Lighthouse 90+ target',
        status: 'active',
      });
      expect(catValidation.valid).toBe(true);
      if (!catValidation.valid) return;

      const catalogItem: ServiceCatalogItem = {
        id: 'cat_perf_sprint',
        workspaceId: wsId,
        ...catValidation.payload,
        isDemo: false,
        createdBy: 'u_owner_1',
        createdAt: '2026-11-07T09:00:00Z',
        updatedAt: '2026-11-07T09:00:00Z',
      };

      // 2. Create one-time client service from catalog item (no charge created automatically)
      const srvForm = buildInitialServiceFormState({
        workspaceId: wsId,
        defaultCurrency: 'EUR',
        todayISO: '2026-11-07',
        clients: [clientAlpha],
        websites: [assetAlpha],
        defaultClientId: clientAlpha.id,
        defaultWebsiteId: assetAlpha.id,
        catalogItemPrefill: catalogItem,
      });
      const srvValidation = validateAndBuildServicePayload({
        state: { ...srvForm, status: 'in_progress', performedDate: '2026-11-10' },
        authorizedClients: [clientAlpha],
        authorizedWebsites: [assetAlpha],
      });
      expect(srvValidation.valid).toBe(true);
      if (!srvValidation.valid) return;

      let clientService: Service = {
        id: 'srv_perf_alpha',
        workspaceId: wsId,
        ...srvValidation.payload,
        isDemo: false,
        createdBy: 'u_owner_1',
        createdAt: '2026-11-07T09:15:00Z',
        updatedAt: '2026-11-07T09:15:00Z',
      };

      // Verify initial billing summary is 'not_billed' and operational status is 'in_progress'
      const summaryBeforeCharge = deriveServiceBillingSummary({
        service: clientService,
        charges: [],
        referenceDateISO: '2026-11-07',
      });
      expect(summaryBeforeCharge.status).toBe('not_billed');
      expect(summaryBeforeCharge.canCreateCharge).toBe(true);
      expect(clientService.status).toBe('in_progress');

      // 3. Explicit charge creation + duplicate-charge prevention
      const firstChargePrep = prepareOneTimeServiceCharge({
        service: clientService,
        existingCharges: [],
        actorUid: 'u_owner_1',
        nowISO: '2026-11-07T10:00:00Z',
        issueDateISO: '2026-11-07',
        dueDateISO: '2026-11-21',
      });
      expect(firstChargePrep.alreadyExists).toBe(false);
      expect(firstChargePrep.chargeRecord.id).toBe('chg_srv_srv_perf_alpha');
      expect(firstChargePrep.chargeRecord.sourceType).toBe('service_one_time');
      expect(firstChargePrep.chargeRecord.amountMinor).toBe(80000);

      clientService = {
        ...clientService,
        ...firstChargePrep.updatedServiceFields,
      };
      let charge = firstChargePrep.chargeRecord;

      // Repeated attempt to create a charge for the same one-time service detects the existing charge
      const duplicateChargePrep = prepareOneTimeServiceCharge({
        service: clientService,
        existingCharges: [charge],
        actorUid: 'u_owner_1',
        nowISO: '2026-11-07T10:05:00Z',
        issueDateISO: '2026-11-07',
        dueDateISO: '2026-11-21',
      });
      expect(duplicateChargePrep.alreadyExists).toBe(true);
      expect(duplicateChargePrep.chargeRecord.id).toBe(charge.id);

      // 4. Partial payment (300.00 EUR) -> charge is 'partially_paid', operational status remains 'in_progress'
      const partialAlloc = validatePaymentAllocation(charge, 30000, 'EUR');
      expect(partialAlloc.valid).toBe(true);
      charge = {
        ...charge,
        paidMinor: partialAlloc.nextPaidMinor,
        remainingMinor: partialAlloc.nextRemainingMinor,
      };
      const summaryAfterPartial = deriveServiceBillingSummary({
        service: clientService,
        charges: [charge],
        referenceDateISO: '2026-11-10',
      });
      expect(summaryAfterPartial.status).toBe('partially_paid');
      expect(summaryAfterPartial.totalPaidMinor).toBe(30000);
      expect(summaryAfterPartial.totalRemainingMinor).toBe(50000);
      expect(clientService.status).toBe('in_progress');

      // 5. Final payment (500.00 EUR) -> charge is 'paid', operational status is still 'in_progress' until marked 'completed'
      const finalAlloc = validatePaymentAllocation(charge, 50000, 'EUR');
      expect(finalAlloc.valid).toBe(true);
      charge = {
        ...charge,
        paidMinor: finalAlloc.nextPaidMinor,
        remainingMinor: finalAlloc.nextRemainingMinor,
      };
      const summaryAfterPaid = deriveServiceBillingSummary({
        service: clientService,
        charges: [charge],
        referenceDateISO: '2026-11-12',
      });
      expect(summaryAfterPaid.status).toBe('paid');
      expect(summaryAfterPaid.totalRemainingMinor).toBe(0);
      expect(clientService.status).toBe('in_progress');
    });

    it('17.6 End-to-End Flow 2: Recurring catalog item → proposed client service → explicit activation & first-period billing → renewal → distinct period charge', () => {
      const recCatalogItem: ServiceCatalogItem = {
        id: 'cat_managed_hosting',
        workspaceId: wsId,
        name: 'Managed Cloud Hosting Pro',
        description: 'Daily backups, WAF & 24/7 monitoring',
        category: 'hosting',
        billingType: 'recurring',
        defaultPriceMinor: 36000,
        currency: 'EUR',
        billingInterval: 'annual',
        directCostMinor: 7200,
        defaultScope: 'Up to 100k monthly visits',
        status: 'active',
        isDemo: false,
        createdBy: 'u_owner_1',
        createdAt: '2026-11-01T09:00:00Z',
        updatedAt: '2026-11-01T09:00:00Z',
      };

      const srvForm = buildInitialServiceFormState({
        workspaceId: wsId,
        defaultCurrency: 'EUR',
        todayISO: '2026-11-07',
        clients: [clientAlpha],
        websites: [assetAlpha],
        defaultClientId: clientAlpha.id,
        defaultWebsiteId: assetAlpha.id,
        catalogItemPrefill: recCatalogItem,
      });
      const srvValidation = validateAndBuildServicePayload({
        state: srvForm, // starts as 'proposed'
        authorizedClients: [clientAlpha],
        authorizedWebsites: [assetAlpha],
      });
      expect(srvValidation.valid).toBe(true);
      if (!srvValidation.valid) return;

      let recurringService: Service = {
        id: 'srv_rec_alpha',
        workspaceId: wsId,
        ...srvValidation.payload,
        isDemo: false,
        createdBy: 'u_owner_1',
        createdAt: '2026-11-07T09:00:00Z',
        updatedAt: '2026-11-07T09:00:00Z',
      };
      expect(recurringService.status).toBe('proposed');

      // Explicit activation and first-period billing (2026-11-07 -> 2027-11-07)
      const firstPeriodPrep = prepareRecurringServicePeriodCharge({
        service: recurringService,
        existingRenewals: [],
        existingCharges: [],
        actorUid: 'u_owner_1',
        nowISO: '2026-11-07T10:00:00Z',
        coverageStartDateISO: '2026-11-07',
        issueDateISO: '2026-11-07',
        dueDateISO: '2026-11-21',
      });
      expect(firstPeriodPrep.alreadyExists).toBe(false);
      expect(firstPeriodPrep.updatedServiceFields.status).toBe('active');
      expect(firstPeriodPrep.updatedServiceFields.coverageStartDate).toBe('2026-11-07');
      expect(firstPeriodPrep.updatedServiceFields.coverageEndDate).toBe('2027-11-07');
      expect(firstPeriodPrep.chargeRecord.amountMinor).toBe(36000);

      recurringService = {
        ...recurringService,
        ...firstPeriodPrep.updatedServiceFields,
      };
      const period1Renewal = firstPeriodPrep.renewalRecord;
      const period1Charge = firstPeriodPrep.chargeRecord;

      // Duplicate first-period billing attempt is blocked / idempotent
      const dupFirstPeriod = prepareRecurringServicePeriodCharge({
        service: recurringService,
        existingRenewals: [period1Renewal],
        existingCharges: [period1Charge],
        actorUid: 'u_owner_1',
        nowISO: '2026-11-07T10:05:00Z',
        coverageStartDateISO: '2026-11-07',
        issueDateISO: '2026-11-07',
        dueDateISO: '2026-11-21',
      });
      expect(dupFirstPeriod.alreadyExists).toBe(true);
      expect(dupFirstPeriod.chargeRecord.id).toBe(period1Charge.id);

      // Next year renewal (2027-11-07 -> 2028-11-07) creates a distinct period charge
      const nextRenewalPrep = prepareServiceRenewalExecution({
        service: recurringService,
        existingRenewals: [period1Renewal],
        actorUid: 'u_owner_1',
        nowISO: '2027-11-01T10:00:00Z',
        issueDateISO: '2027-11-01',
        paymentTermsDays: 14,
      });
      expect(nextRenewalPrep.alreadyExists).toBe(false);
      expect(nextRenewalPrep.renewalRecord.coverageStart).toBe('2027-11-07');
      expect(nextRenewalPrep.renewalRecord.coverageEnd).toBe('2028-11-07');
      expect(nextRenewalPrep.chargeRecord.id).not.toBe(period1Charge.id);
      expect(nextRenewalPrep.updatedServiceFields.nextRenewalDate).toBe('2028-11-07');
    });

    it('17.7 converts accepted quotes with catalog-backed one-time and recurring items and links the shared conversion charge to avoid double billing', () => {
      const acceptedQuote: Quote = {
        id: 'quo_conv_cat_1',
        workspaceId: wsId,
        quoteNumber: 'Q-2026-077',
        rootQuoteId: 'quo_conv_cat_1',
        revisionNumber: 1,
        isCurrentRevision: true,
        previousRevisionQuoteId: '',
        supersededByQuoteId: '',
        clientId: clientAlpha.id,
        title: 'Storefront Audit + Annual Hosting',
        currency: 'EUR',
        issueDate: '2026-11-05',
        validUntilDate: '2026-12-05',
        status: 'accepted',
        lineItems: [
          {
            id: 'li_ot_audit',
            itemType: 'one_time',
            description: 'Technical SEO Audit',
            quantity: 1,
            unitPriceMinor: 45000,
            lineTotalMinor: 45000,
            serviceCategory: 'custom',
            sourceCatalogItemId: 'cat_seo_audit',
            createClientService: true,
          },
          {
            id: 'li_rec_host',
            itemType: 'recurring',
            description: 'Managed Cloud Hosting',
            quantity: 1,
            unitPriceMinor: 36000,
            lineTotalMinor: 36000,
            billingInterval: 'annual',
            serviceCategory: 'hosting',
            sourceCatalogItemId: 'cat_managed_hosting',
          },
        ],
        oneTimeTotalMinor: 45000,
        recurringMonthlyMinor: 0,
        recurringAnnualMinor: 36000,
        recurringBiennialMinor: 0,
        annualizedRecurringEstimateMinor: 36000,
        scopeAndDeliverables: 'SEO Audit + Annual Hosting',
        exclusions: '',
        paymentTerms: '100% upon acceptance for audit',
        recurringStartConditions: 'Hosting starts on launch',
        taxHandlingStatement: 'Excludes VAT',
        clientFacingNotes: '',
        internalNotes: '',
        issuerSnapshot: null,
        clientSnapshot: null,
        sentAt: '2026-11-05T10:00:00Z',
        sentBy: 'u_owner_1',
        decisionAt: '2026-11-06T10:00:00Z',
        decisionDate: '2026-11-06',
        decisionBy: 'u_owner_1',
        decisionByName: 'Studio Owner',
        decisionReference: 'Signed PDF',
        conversion: null,
        isDemo: false,
        createdBy: 'u_owner_1',
        updatedBy: 'u_owner_1',
        createdAt: '2026-11-05T09:00:00Z',
        updatedAt: '2026-11-06T10:00:00Z',
      };

      const plan = prepareQuoteConversionPlan({
        quote: acceptedQuote,
        client: clientAlpha,
        actorUid: 'u_owner_1',
        actorName: 'Studio Owner',
        nowISO: '2026-11-07T10:00:00Z',
        projectMode: 'none',
        serviceInputs: [
          {
            lineItemId: 'li_ot_audit',
            include: true,
            name: 'Technical SEO Audit',
            description: 'Technical SEO Audit',
            category: 'custom',
            billingType: 'one_time',
            sellingPriceMinor: 45000,
            billingInterval: 'annual',
            startConditionNote: '',
            sourceCatalogItemId: 'cat_seo_audit',
            linkToInitialCharge: true,
          },
          {
            lineItemId: 'li_rec_host',
            include: true,
            name: 'Managed Cloud Hosting',
            description: 'Managed Cloud Hosting',
            category: 'hosting',
            billingType: 'recurring',
            sellingPriceMinor: 36000,
            billingInterval: 'annual',
            startConditionNote: 'Hosting starts on launch',
            sourceCatalogItemId: 'cat_managed_hosting',
          },
        ],
        initialChargeInput: {
          create: true,
          description: 'Initial deposit / one-time work for Q-2026-077',
          amountMinor: 45000,
          issueDate: '2026-11-07',
          dueDate: '2026-11-21',
        },
        existingProjects: [],
        existingServices: [],
        existingCharges: [],
      });

      expect(plan.servicesToCreate).toHaveLength(2);
      const createdOneTime = plan.servicesToCreate.find((s) => s.billingType === 'one_time')!;
      const createdRecurring = plan.servicesToCreate.find((s) => s.billingType === 'recurring')!;
      expect(createdOneTime).toBeDefined();
      expect(createdRecurring).toBeDefined();
      expect(createdOneTime.sourceCatalogItemId).toBe('cat_seo_audit');
      expect(createdRecurring.sourceCatalogItemId).toBe('cat_managed_hosting');

      // Because initialChargeInput.create was true and linkToInitialCharge was true, the one-time service is automatically linked to the conversion charge so the client is not billed twice!
      expect(plan.chargeToCreate).not.toBeNull();
      expect(createdOneTime.linkedChargeId).toBe(plan.chargeToCreate!.id);
      expect(plan.chargeToCreate!.coveredServiceIds).toContain(createdOneTime.id);

      const oneTimeSummary = deriveServiceBillingSummary({
        service: createdOneTime,
        charges: [plan.chargeToCreate!],
        referenceDateISO: '2026-11-07',
      });
      expect(oneTimeSummary.status).toBe('unpaid');
      expect(oneTimeSummary.canCreateCharge).toBe(false);
    });
  });

  // 18. Project Change Requests & Additional-Work Approval
  describe('18. Project Change Requests & Additional-Work Approval', () => {
    const baseProject: Project = {
      id: 'prj_kallisto_web',
      workspaceId: 'ws_rainbyte',
      clientId: 'cli_kallisto',
      websiteId: 'web_kallisto',
      name: 'Kallisto Five-Page Website',
      projectType: 'website',
      status: 'in_progress',
      startDate: '2026-10-01',
      targetDate: '2026-12-01',
      agreedFeeMinor: 250000,
      currency: 'EUR',
      description: '5-page corporate website with contact form',
      initialChargeId: '',
      checklist: [],
      notes: 'Internal delivery notes',
      isDemo: false,
      createdBy: 'uid_nikos',
      createdAt: '2026-10-01T10:00:00Z',
      updatedAt: '2026-10-01T10:00:00Z',
    };

    const publishedPortalProject: PortalProjectProjection = buildPortalProjectProjection(
      baseProject,
      '2026-10-02T10:00:00Z'
    );

    const unpublishedPortalProject: PortalProjectProjection = {
      ...publishedPortalProject,
      id: 'prj_kallisto_unpub',
      isPublished: false,
    };

    const baseSupportRequest: SupportRequest = {
      id: 'req_support_101',
      workspaceId: 'ws_rainbyte',
      clientId: 'cli_kallisto',
      clientName: 'Kallisto Architecture',
      requestNumber: 'SR-2026-015',
      assetId: 'web_kallisto',
      assetName: 'kallisto.gr',
      serviceId: '',
      serviceName: '',
      subject: 'Can we add an online booking calendar?',
      description: 'We need clients to book 30-minute consultations directly on the website.',
      category: 'support',
      clientUrgency: 'normal',
      status: 'new',
      requesterUid: 'uid_client_admin',
      requesterName: 'Elena Papadopoulou',
      requesterEmail: 'elena@kallisto.gr',
      requesterRole: 'client_admin',
      lastReplyAt: '2026-11-05T09:00:00Z',
      lastReplyByRole: 'client',
      isDemo: false,
      createdBy: 'uid_client_admin',
      createdAt: '2026-11-05T09:00:00Z',
      updatedAt: '2026-11-05T09:00:00Z',
    };

    const activeClientAdminMembership: ClientMembership = {
      id: 'cm_ws_rainbyte_cli_kallisto_uid_client_admin',
      workspaceId: 'ws_rainbyte',
      workspaceName: 'Rainbyte Studio',
      clientId: 'cli_kallisto',
      clientName: 'Kallisto Architecture',
      userId: 'uid_client_admin',
      email: 'elena@kallisto.gr',
      displayName: 'Elena Papadopoulou',
      role: 'client_admin',
      status: 'active',
      invitationId: 'inv_1',
      invitedBy: 'uid_nikos',
      revokedAt: '',
      revokedBy: '',
      createdAt: '2026-10-01T10:00:00Z',
      updatedAt: '2026-10-01T10:00:00Z',
    };

    const activeClientMemberMembership: ClientMembership = {
      ...activeClientAdminMembership,
      id: 'cm_ws_rainbyte_cli_kallisto_uid_client_member',
      userId: 'uid_client_member',
      email: 'staff@kallisto.gr',
      displayName: 'Petros Staff',
      role: 'client_member',
    };

    const activePortalConfig: WorkspacePortalConfig = createDefaultWorkspacePortalConfig(
      {
        id: 'ws_rainbyte',
        name: 'Rainbyte Studio',
        logoText: 'RB',
        contactEmail: 'hello@rainbyte.gr',
        contactPhone: '+30 210 0000000',
        defaultCurrency: 'EUR',
        dateFormat: 'YYYY-MM-DD',
      },
      'uid_nikos',
      '2026-10-01T10:00:00Z'
    );

    const baseBillableQuote: Quote = {
      id: 'qt_booking_rev1',
      workspaceId: 'ws_rainbyte',
      clientId: 'cli_kallisto',
      linkedProjectId: 'prj_kallisto_web',
      linkedChangeRequestId: 'req_support_101',
      quoteNumber: 'Q-2026-042',
      rootQuoteId: 'qt_booking_rev1',
      revisionNumber: 1,
      isCurrentRevision: true,
      previousRevisionQuoteId: '',
      supersededByQuoteId: '',
      title: 'Online Consultation Booking System Add-On',
      currency: 'EUR',
      issueDate: '2026-11-06',
      validUntilDate: '2026-12-06',
      status: 'sent',
      lineItems: [
        normalizeQuoteLineItem({
          id: 'li_booking_dev',
          itemType: 'one_time',
          description: 'Booking System Integration & Calendar Sync',
          quantity: 1,
          unitPriceMinor: 85000,
          lineTotalMinor: 85000,
        }),
        normalizeQuoteLineItem({
          id: 'li_booking_maint',
          itemType: 'recurring',
          description: 'Booking API Maintenance Add-On',
          quantity: 1,
          unitPriceMinor: 18000,
          lineTotalMinor: 18000,
          billingInterval: 'annual',
        }),
      ],
      oneTimeTotalMinor: 85000,
      recurringMonthlyMinor: 0,
      recurringAnnualMinor: 18000,
      recurringBiennialMinor: 0,
      annualizedRecurringEstimateMinor: 18000,
      scopeAndDeliverables: 'Integration of 30-minute consultation booking calendar with email notifications.',
      exclusions: 'Paid SMS gateway credits and third-party SaaS subscription fees.',
      paymentTerms: '100% upon approval of change request.',
      recurringStartConditions: 'Starts upon booking module launch.',
      taxHandlingStatement: 'Amounts exclude 24% VAT.',
      clientFacingNotes: '',
      internalNotes: 'Estimated 14h dev, 220 EUR internal cost.',
      issuerSnapshot: null,
      clientSnapshot: null,
      sentAt: '2026-11-06T12:00:00Z',
      sentBy: 'uid_nikos',
      decisionAt: '',
      decisionDate: '',
      decisionBy: '',
      decisionByName: '',
      decisionReference: '',
      conversion: null,
      isDemo: false,
      createdBy: 'uid_nikos',
      updatedBy: 'uid_nikos',
      createdAt: '2026-11-06T11:00:00Z',
      updatedAt: '2026-11-06T12:00:00Z',
    };

    it('validates change-request project links and prevents clients from linking unpublished or cross-client projects', () => {
      // Missing project link is rejected
      const missingLink = validateChangeRequestProjectLink({
        workspaceId: 'ws_rainbyte',
        clientId: 'cli_kallisto',
        projectId: '',
        projects: [baseProject],
        portalProjects: [publishedPortalProject],
        actorType: 'studio',
      });
      expect(missingLink.valid).toBe(false);

      // Studio can link any workspace project belonging to the client (even if not published to portal)
      const studioLink = validateChangeRequestProjectLink({
        workspaceId: 'ws_rainbyte',
        clientId: 'cli_kallisto',
        projectId: baseProject.id,
        projects: [baseProject],
        portalProjects: [],
        actorType: 'studio',
      });
      expect(studioLink.valid).toBe(true);
      expect(studioLink.projectName).toBe('Kallisto Five-Page Website');
      expect(studioLink.baselineTargetDate).toBe('2026-12-01');

      // Client can link a published project for their own client
      const clientPublishedLink = validateChangeRequestProjectLink({
        workspaceId: 'ws_rainbyte',
        clientId: 'cli_kallisto',
        projectId: publishedPortalProject.id,
        projects: [baseProject],
        portalProjects: [publishedPortalProject],
        actorType: 'client',
      });
      expect(clientPublishedLink.valid).toBe(true);

      // Client is blocked from linking an unpublished project
      const clientUnpubLink = validateChangeRequestProjectLink({
        workspaceId: 'ws_rainbyte',
        clientId: 'cli_kallisto',
        projectId: unpublishedPortalProject.id,
        projects: [{ ...baseProject, id: unpublishedPortalProject.id }],
        portalProjects: [unpublishedPortalProject],
        actorType: 'client',
      });
      expect(clientUnpubLink.valid).toBe(false);
      expect(clientUnpubLink.error).toContain('published');

      // Cross-client project link is rejected for both studio and client
      const crossClientLink = validateChangeRequestProjectLink({
        workspaceId: 'ws_rainbyte',
        clientId: 'cli_other',
        projectId: baseProject.id,
        projects: [baseProject],
        portalProjects: [publishedPortalProject],
        actorType: 'studio',
      });
      expect(crossClientLink.valid).toBe(false);
    });

    it('reclassifies an existing support request as a change request while preserving requestNumber and history', () => {
      // Legacy support requests without requestType resolve to 'support'
      expect(resolveRequestType(baseSupportRequest)).toBe('support');

      const reclassified = prepareReclassifySupportRequestAsChangeRequest({
        request: baseSupportRequest,
        project: baseProject,
        actorUid: 'uid_nikos',
        actorName: 'Nikos Owner',
        nowISO: '2026-11-06T10:00:00Z',
      });

      expect(resolveRequestType(reclassified)).toBe('change_request');
      expect(reclassified.id).toBe(baseSupportRequest.id);
      expect(reclassified.requestNumber).toBe('SR-2026-015');
      expect(reclassified.subject).toBe(baseSupportRequest.subject);
      expect(reclassified.description).toBe(baseSupportRequest.description);
      expect(reclassified.projectId).toBe(baseProject.id);
      expect(reclassified.projectName).toBe(baseProject.name);
      expect(reclassified.requestSource).toBe('reclassified_from_support');
      expect(reclassified.changeWorkflowState).toBe('under_review');
      expect(reclassified.status).toBe('in_progress');
      expect(reclassified.baselineProjectTargetDate).toBe('2026-12-01');
      expect(reclassified.proposedProjectTargetDate).toBe('');
    });

    it('enforces scope and schedule assessment before publishing a proposal, and never invents dates or zero-value quotes', () => {
      const unassessedCr = prepareReclassifySupportRequestAsChangeRequest({
        request: baseSupportRequest,
        project: baseProject,
        actorUid: 'uid_nikos',
        actorName: 'Nikos Owner',
        nowISO: '2026-11-06T10:00:00Z',
      });

      // 1. Incomplete assessment cannot publish a proposal
      const invalidCheck = validateChangeRequestAssessmentForProposal({
        request: unassessedCr,
        linkedQuote: null,
        referenceDateISO: '2026-11-07',
      });
      expect(invalidCheck.valid).toBe(false);
      expect(invalidCheck.errors.some((e) => e.includes('scope assessment'))).toBe(true);

      // 2. Included in existing agreement: does NOT require a quote, never creates a zero-value quote, and preserves 'no_change' target date
      const includedCr: SupportRequest = {
        ...unassessedCr,
        scopeAssessment: 'included_in_agreement',
        assessmentSummary: 'Covered within the agreed 5-page scope by embedding Calendly on the contact page.',
        proposedScopeAndDeliverables: 'Embed Calendly widget on Contact page with brand styling.',
        scheduleImpactType: 'no_change',
        proposedProjectTargetDate: '2026-12-29', // should be ignored/cleared when scheduleImpactType is 'no_change'
      };
      const includedPub = prepareChangeProposalPublication({
        request: includedCr,
        project: baseProject,
        linkedQuote: null,
        actorUid: 'uid_nikos',
        actorName: 'Nikos Owner',
        referenceDateISO: '2026-11-07',
        nowISO: '2026-11-07T09:00:00Z',
      });

      expect(includedPub.updatedRequest.changeWorkflowState).toBe('awaiting_client_decision');
      expect(includedPub.proposalSnapshot.revisionNumber).toBe(1);
      expect(includedPub.proposalSnapshot.scopeAssessment).toBe('included_in_agreement');
      expect(includedPub.proposalSnapshot.linkedQuoteId).toBe('');
      expect(includedPub.proposalSnapshot.oneTimeTotalMinor).toBe(0);
      expect(includedPub.proposalSnapshot.scheduleImpactType).toBe('no_change');
      expect(includedPub.proposalSnapshot.proposedProjectTargetDate).toBe('');
      expect(includedPub.quoteNeedsSend).toBe(false);

      // 3. Schedule impact 'to_be_confirmed' never invents a target date
      const tbcCr: SupportRequest = {
        ...includedCr,
        scheduleImpactType: 'to_be_confirmed',
        proposedProjectTargetDate: '',
      };
      const tbcPub = prepareChangeProposalPublication({
        request: tbcCr,
        project: baseProject,
        linkedQuote: null,
        actorUid: 'uid_nikos',
        actorName: 'Nikos Owner',
        referenceDateISO: '2026-11-07',
        nowISO: '2026-11-07T09:05:00Z',
      });
      expect(tbcPub.proposalSnapshot.scheduleImpactType).toBe('to_be_confirmed');
      expect(tbcPub.proposalSnapshot.proposedProjectTargetDate).toBe('');

      // 4. Additional billable work without a linked quote is rejected
      const billableWithoutQuote: SupportRequest = {
        ...unassessedCr,
        scopeAssessment: 'additional_billable_work',
        assessmentSummary: 'Requires custom booking backend and calendar sync.',
        proposedScopeAndDeliverables: 'Custom booking module + calendar sync.',
        scheduleImpactType: 'revised_target_date',
        proposedProjectTargetDate: '2026-12-18',
      };
      const noQuoteCheck = validateChangeRequestAssessmentForProposal({
        request: billableWithoutQuote,
        linkedQuote: null,
        referenceDateISO: '2026-11-07',
      });
      expect(noQuoteCheck.valid).toBe(false);
      expect(noQuoteCheck.errors.some((e) => e.includes('linked quote'))).toBe(true);
    });

    it('derives commercial summary from linked quote, invalidates pending proposals when quote changes, and blocks standalone quote decisions', () => {
      const billableCr: SupportRequest = {
        ...prepareReclassifySupportRequestAsChangeRequest({
          request: baseSupportRequest,
          project: baseProject,
          actorUid: 'uid_nikos',
          actorName: 'Nikos Owner',
          nowISO: '2026-11-06T10:00:00Z',
        }),
        scopeAssessment: 'additional_billable_work',
        assessmentSummary: 'Additional scope outside original 5-page agreement.',
        proposedScopeAndDeliverables: 'Custom booking module + calendar sync.',
        proposedExclusions: 'SMS gateway credits.',
        scheduleImpactType: 'revised_target_date',
        proposedProjectTargetDate: '2026-12-18',
        scheduleImpactNotes: 'Adds 2.5 weeks to delivery schedule.',
        linkedQuoteId: baseBillableQuote.id,
        linkedQuoteNumber: baseBillableQuote.quoteNumber,
        linkedQuoteRevisionNumber: baseBillableQuote.revisionNumber,
      };

      const pub = prepareChangeProposalPublication({
        request: billableCr,
        project: baseProject,
        linkedQuote: baseBillableQuote,
        actorUid: 'uid_nikos',
        actorName: 'Nikos Owner',
        referenceDateISO: '2026-11-07',
        nowISO: '2026-11-07T10:00:00Z',
      });

      expect(pub.proposalSnapshot.linkedQuoteId).toBe('qt_booking_rev1');
      expect(pub.proposalSnapshot.linkedQuoteRevisionNumber).toBe(1);
      expect(pub.proposalSnapshot.oneTimeTotalMinor).toBe(85000);
      expect(pub.proposalSnapshot.recurringAnnualMinor).toBe(18000);
      expect(pub.proposalSnapshot.baselineProjectTargetDate).toBe('2026-12-01');
      expect(pub.proposalSnapshot.proposedProjectTargetDate).toBe('2026-12-18');

      // Eligible when quote matches exact revision and amounts
      const eligibleCheck = evaluateChangeProposalEligibility({
        request: pub.updatedRequest,
        linkedQuote: baseBillableQuote,
        referenceDateISO: '2026-11-07',
      });
      expect(eligibleCheck.eligible).toBe(true);

      // If quote commercial amount is modified or superseded, pending proposal is invalidated!
      const modifiedQuote: Quote = {
        ...baseBillableQuote,
        oneTimeTotalMinor: 95000,
      };
      const modifiedCheck = evaluateChangeProposalEligibility({
        request: pub.updatedRequest,
        linkedQuote: modifiedQuote,
        referenceDateISO: '2026-11-07',
      });
      expect(modifiedCheck.eligible).toBe(false);
      expect(modifiedCheck.quoteInvalidated).toBe(true);

      const supersededQuote: Quote = {
        ...baseBillableQuote,
        isCurrentRevision: false,
        supersededByQuoteId: 'qt_booking_rev2',
      };
      const supersededCheck = evaluateChangeProposalEligibility({
        request: pub.updatedRequest,
        linkedQuote: supersededQuote,
        referenceDateISO: '2026-11-07',
      });
      expect(supersededCheck.eligible).toBe(false);
      expect(supersededCheck.quoteInvalidated).toBe(true);

      // Standalone quote acceptance in the Quotes view is blocked when quote is bound to a Change Request
      const portalQuote = buildPortalQuoteProjection(
        baseBillableQuote,
        '2026-11-07',
        '2026-11-07T10:00:00Z'
      )!;
      expect(portalQuote.linkedChangeRequestId).toBe('req_support_101');

      const standaloneQuoteDecision = validateClientPortalQuoteDecision({
        quote: portalQuote,
        membership: activeClientAdminMembership,
        portalConfig: activePortalConfig,
        clientProfile: null,
        decision: 'accepted',
        actorName: 'Elena Papadopoulou',
        referenceDateISO: '2026-11-07',
        nowISO: '2026-11-07T11:00:00Z',
      });
      expect(standaloneQuoteDecision.valid).toBe(false);
      expect(standaloneQuoteDecision.error).toContain('Project Change Request');
    });

    it('enforces Client Admin approval vs Client Member denial, atomic quote acceptance, and truthful manual studio decisions', () => {
      const billableCr: SupportRequest = {
        ...prepareReclassifySupportRequestAsChangeRequest({
          request: baseSupportRequest,
          project: baseProject,
          actorUid: 'uid_nikos',
          actorName: 'Nikos Owner',
          nowISO: '2026-11-06T10:00:00Z',
        }),
        scopeAssessment: 'additional_billable_work',
        assessmentSummary: 'Additional scope outside original 5-page agreement.',
        proposedScopeAndDeliverables: 'Custom booking module + calendar sync.',
        scheduleImpactType: 'revised_target_date',
        proposedProjectTargetDate: '2026-12-18',
        linkedQuoteId: baseBillableQuote.id,
        linkedQuoteNumber: baseBillableQuote.quoteNumber,
        linkedQuoteRevisionNumber: baseBillableQuote.revisionNumber,
      };

      const { updatedRequest: publishedCr } = prepareChangeProposalPublication({
        request: billableCr,
        project: baseProject,
        linkedQuote: baseBillableQuote,
        actorUid: 'uid_nikos',
        actorName: 'Nikos Owner',
        referenceDateISO: '2026-11-07',
        nowISO: '2026-11-07T10:00:00Z',
      });

      const portalQuote = buildPortalQuoteProjection(
        baseBillableQuote,
        '2026-11-07',
        '2026-11-07T10:00:00Z'
      )!;

      // 1. Client Member is strictly denied from approving or declining a change proposal
      const memberAttempt = prepareChangeProposalDecision({
        request: publishedCr,
        linkedQuote: baseBillableQuote,
        portalQuote,
        decision: 'approved',
        expectedProposalRevisionNumber: 1,
        expectedQuoteId: baseBillableQuote.id,
        expectedQuoteRevisionNumber: 1,
        actorType: 'client',
        clientMembership: activeClientMemberMembership,
        portalConfig: activePortalConfig,
        actorUid: activeClientMemberMembership.userId,
        actorName: activeClientMemberMembership.displayName,
        actorEmail: activeClientMemberMembership.email,
        referenceDateISO: '2026-11-07',
        nowISO: '2026-11-07T11:00:00Z',
      });
      expect(memberAttempt.valid).toBe(false);
      expect(memberAttempt.error).toContain('Only Client Admins');

      // 2. Overview metrics show awaiting decision prompt to Client Admin, but NOT to Client Member
      const adminOverview = computeClientPortalOverviewMetrics({
        role: 'client_admin',
        portalConfig: activePortalConfig,
        requests: [publishedCr],
        referenceDateISO: '2026-11-07',
      });
      const memberOverview = computeClientPortalOverviewMetrics({
        role: 'client_member',
        portalConfig: activePortalConfig,
        requests: [publishedCr],
        referenceDateISO: '2026-11-07',
      });
      expect(adminOverview.attentionItems.some((i) => i.entityId === publishedCr.id)).toBe(true);
      expect(memberOverview.attentionItems.some((i) => i.entityId === publishedCr.id)).toBe(false);

      // 3. Client Admin approval succeeds and atomically produces accepted Quote fields
      const adminApproval = prepareChangeProposalDecision({
        request: publishedCr,
        linkedQuote: baseBillableQuote,
        portalQuote,
        decision: 'approved',
        expectedProposalRevisionNumber: 1,
        expectedQuoteId: baseBillableQuote.id,
        expectedQuoteRevisionNumber: 1,
        actorType: 'client',
        clientMembership: activeClientAdminMembership,
        portalConfig: activePortalConfig,
        actorUid: activeClientAdminMembership.userId,
        actorName: activeClientAdminMembership.displayName,
        actorEmail: activeClientAdminMembership.email,
        reasonOrReference: 'Approved for Q4 launch schedule.',
        referenceDateISO: '2026-11-07',
        nowISO: '2026-11-07T11:30:00Z',
      });
      expect(adminApproval.valid).toBe(true);
      expect(adminApproval.updatedRequest?.changeWorkflowState).toBe('approved');
      expect(adminApproval.updatedRequest?.approvedProposalSnapshot?.revisionNumber).toBe(1);
      expect(adminApproval.decisionRecord?.actorRole).toBe('client_admin');
      expect(adminApproval.decisionRecord?.source).toBe('client_portal');
      expect(adminApproval.updatedQuoteFields?.status).toBe('accepted');
      expect(adminApproval.updatedPortalQuote?.status).toBe('accepted');
      // Approval does NOT automatically alter project targetDate or create tasks/services/charges
      expect(adminApproval.updatedRequest?.execution).toBeUndefined();

      // 4. Manual studio decision requires explicit external source & reference, and records actorRole = 'studio_manual'
      const manualMissingRef = prepareChangeProposalDecision({
        request: publishedCr,
        linkedQuote: baseBillableQuote,
        portalQuote,
        decision: 'approved',
        expectedProposalRevisionNumber: 1,
        actorType: 'studio_manual',
        actorUid: 'uid_nikos',
        actorName: 'Nikos Owner',
        decisionSource: 'manual_email',
        reasonOrReference: '   ',
        referenceDateISO: '2026-11-07',
        nowISO: '2026-11-07T11:45:00Z',
      });
      expect(manualMissingRef.valid).toBe(false);

      const manualValid = prepareChangeProposalDecision({
        request: publishedCr,
        linkedQuote: baseBillableQuote,
        portalQuote,
        decision: 'approved',
        expectedProposalRevisionNumber: 1,
        actorType: 'studio_manual',
        actorUid: 'uid_nikos',
        actorName: 'Nikos Owner',
        actorEmail: 'nikos@rainbyte.gr',
        decisionSource: 'manual_signed_doc',
        reasonOrReference: 'Signed addendum PDF received via email on 2026-11-07',
        referenceDateISO: '2026-11-07',
        nowISO: '2026-11-07T11:50:00Z',
      });
      expect(manualValid.valid).toBe(true);
      expect(manualValid.decisionRecord?.actorRole).toBe('studio_manual');
      expect(manualValid.decisionRecord?.source).toBe('manual_signed_doc');
      expect(manualValid.updatedQuoteFields?.decisionReference).toContain('recorded by studio (manual_signed_doc)');
    });

    it('explicitly executes approved changes ("Apply approved change") with target-date conflict detection and service deduplication', () => {
      const billableCr: SupportRequest = {
        ...prepareReclassifySupportRequestAsChangeRequest({
          request: baseSupportRequest,
          project: baseProject,
          actorUid: 'uid_nikos',
          actorName: 'Nikos Owner',
          nowISO: '2026-11-06T10:00:00Z',
        }),
        scopeAssessment: 'additional_billable_work',
        assessmentSummary: 'Additional scope outside original 5-page agreement.',
        proposedScopeAndDeliverables: 'Custom booking module + calendar sync.',
        scheduleImpactType: 'revised_target_date',
        proposedProjectTargetDate: '2026-12-18',
        linkedQuoteId: baseBillableQuote.id,
        linkedQuoteNumber: baseBillableQuote.quoteNumber,
        linkedQuoteRevisionNumber: baseBillableQuote.revisionNumber,
      };

      const { updatedRequest: publishedCr } = prepareChangeProposalPublication({
        request: billableCr,
        project: baseProject,
        linkedQuote: baseBillableQuote,
        actorUid: 'uid_nikos',
        actorName: 'Nikos Owner',
        referenceDateISO: '2026-11-07',
        nowISO: '2026-11-07T10:00:00Z',
      });

      const approval = prepareChangeProposalDecision({
        request: publishedCr,
        linkedQuote: baseBillableQuote,
        decision: 'approved',
        expectedProposalRevisionNumber: 1,
        actorType: 'client',
        clientMembership: activeClientAdminMembership,
        portalConfig: activePortalConfig,
        actorUid: activeClientAdminMembership.userId,
        actorName: activeClientAdminMembership.displayName,
        actorEmail: activeClientAdminMembership.email,
        referenceDateISO: '2026-11-07',
        nowISO: '2026-11-07T11:30:00Z',
      });
      const approvedCr = approval.updatedRequest!;
      const acceptedQuote: Quote = {
        ...baseBillableQuote,
        ...approval.updatedQuoteFields!,
      };

      // 1. If project.targetDate changed since baselineProjectTargetDate ('2026-12-01'), conflict is detected
      const modifiedProject: Project = {
        ...baseProject,
        targetDate: '2026-12-10', // changed by another change request or manual edit
      };
      const conflictInfo = detectProjectTargetDateConflict({
        project: modifiedProject,
        proposal: approvedCr.approvedProposalSnapshot!,
      });
      expect(conflictInfo.hasConflict).toBe(true);

      // Attempting to apply targetDate change without confirmTargetDateOverwrite throws
      expect(() =>
        prepareChangeRequestExecutionPlan({
          request: approvedCr,
          project: modifiedProject,
          linkedQuote: acceptedQuote,
          existingTasks: [],
          existingServices: [],
          taskInputs: [
            {
              key: 'li_booking_dev',
              include: true,
              title: 'Build Booking Module',
              dueDate: '2026-12-18',
            },
          ],
          serviceInputs: [],
          applyTargetDateChange: true,
          confirmTargetDateOverwrite: false,
          actorUid: 'uid_nikos',
          actorName: 'Nikos Owner',
          nowISO: '2026-11-07T12:00:00Z',
        })
      ).toThrow(/target date changed/i);

      // 2. Applying with confirmation creates deterministic tasks, proposed services, and updates project targetDate
      const execPlan = prepareChangeRequestExecutionPlan({
        request: approvedCr,
        project: modifiedProject,
        linkedQuote: acceptedQuote,
        existingTasks: [],
        existingServices: [],
        taskInputs: [
          {
            key: 'li_booking_dev',
            include: true,
            title: 'Build Booking Module',
            dueDate: '2026-12-18',
          },
        ],
        serviceInputs: [
          {
            key: 'li_booking_dev',
            include: true,
            name: 'Booking System Integration & Calendar Sync',
            category: 'custom',
            billingType: 'one_time',
            sellingPriceMinor: 85000,
            sourceQuoteLineItemId: 'li_booking_dev',
          },
          {
            key: 'li_booking_maint',
            include: true,
            name: 'Booking API Maintenance Add-On',
            category: 'support',
            billingType: 'recurring',
            sellingPriceMinor: 18000,
            billingInterval: 'annual',
            sourceQuoteLineItemId: 'li_booking_maint',
          },
        ],
        applyTargetDateChange: true,
        confirmTargetDateOverwrite: true,
        actorUid: 'uid_nikos',
        actorName: 'Nikos Owner',
        nowISO: '2026-11-07T12:05:00Z',
      });

      expect(execPlan.tasksToCreate).toHaveLength(1);
      expect(execPlan.tasksToCreate[0].billingClassification).toBe('billable_extra');
      expect(execPlan.servicesToCreate).toHaveLength(2);
      // Recurring service is created in 'proposed' status — never auto-activated with fabricated renewal dates
      const recService = execPlan.servicesToCreate.find((s) => s.billingType === 'recurring')!;
      expect(recService.status).toBe('proposed');
      expect(recService.nextRenewalDate).toBe('');
      expect(execPlan.updatedProjectFields?.targetDate).toBe('2026-12-18');
      expect(execPlan.updatedRequest.changeWorkflowState).toBe('in_progress');

      // 3. Re-running execution idempotently does not duplicate tasks or services
      const secondPlan = prepareChangeRequestExecutionPlan({
        request: execPlan.updatedRequest,
        project: { ...modifiedProject, ...execPlan.updatedProjectFields! },
        linkedQuote: acceptedQuote,
        existingTasks: execPlan.tasksToCreate,
        existingServices: execPlan.servicesToCreate,
        taskInputs: [
          {
            key: 'li_booking_dev',
            include: true,
            title: 'Build Booking Module',
            dueDate: '2026-12-18',
          },
        ],
        serviceInputs: [
          {
            key: 'li_booking_dev',
            include: true,
            name: 'Booking System Integration & Calendar Sync',
            category: 'custom',
            billingType: 'one_time',
            sellingPriceMinor: 85000,
            sourceQuoteLineItemId: 'li_booking_dev',
          },
        ],
        applyTargetDateChange: true,
        confirmTargetDateOverwrite: true,
        actorUid: 'uid_nikos',
        actorName: 'Nikos Owner',
        nowISO: '2026-11-07T12:10:00Z',
      });
      expect(secondPlan.alreadyApplied).toBe(true);
      expect(secondPlan.tasksToCreate).toHaveLength(0);
      expect(secondPlan.servicesToCreate).toHaveLength(0);
    });

    it('prevents duplicate billing across quote conversion, one-time service billing, and change-request billing', () => {
      // 1. Included work displays "Included in existing agreement" and cannot create a charge
      const includedCr: SupportRequest = {
        ...prepareReclassifySupportRequestAsChangeRequest({
          request: baseSupportRequest,
          project: baseProject,
          actorUid: 'uid_nikos',
          actorName: 'Nikos Owner',
          nowISO: '2026-11-06T10:00:00Z',
        }),
        changeWorkflowState: 'approved',
        scopeAssessment: 'included_in_agreement',
        assessmentSummary: 'Included in base scope.',
        proposedScopeAndDeliverables: 'Minor layout tweak.',
      };

      const includedBilling = deriveChangeRequestBillingSummary({
        request: includedCr,
        existingCharges: [],
        referenceDateISO: '2026-11-07',
      });
      expect(includedBilling.isIncludedInAgreement).toBe(true);
      expect(includedBilling.statusLabel).toBe('Included in existing agreement');
      expect(includedBilling.canCreateOrLinkCharge).toBe(false);

      expect(() =>
        prepareChangeRequestCharge({
          request: includedCr,
          project: baseProject,
          existingCharges: [],
          actorUid: 'uid_nikos',
          nowISO: '2026-11-07T12:00:00Z',
          issueDateISO: '2026-11-07',
          dueDateISO: '2026-11-21',
        })
      ).toThrow(/Included in existing agreement/);

      // 2. Approved billable Change Request creates a charge and links one-time services
      const billableCr: SupportRequest = {
        ...includedCr,
        scopeAssessment: 'additional_billable_work',
        linkedQuoteId: baseBillableQuote.id,
        linkedQuoteNumber: baseBillableQuote.quoteNumber,
        linkedQuoteRevisionNumber: 1,
        approvedProposalSnapshot: {
          revisionNumber: 1,
          publishedAt: '2026-11-07T10:00:00Z',
          publishedByUid: 'uid_nikos',
          publishedByName: 'Nikos Owner',
          scopeAssessment: 'additional_billable_work',
          assessmentSummary: 'Booking module',
          proposedScopeAndDeliverables: 'Booking module',
          proposedExclusions: '',
          scheduleImpactType: 'no_change',
          baselineProjectTargetDate: '2026-12-01',
          proposedProjectTargetDate: '',
          scheduleImpactNotes: '',
          linkedQuoteId: baseBillableQuote.id,
          linkedQuoteNumber: baseBillableQuote.quoteNumber,
          linkedQuoteRevisionNumber: 1,
          currency: 'EUR',
          oneTimeTotalMinor: 85000,
          recurringMonthlyMinor: 0,
          recurringAnnualMinor: 18000,
          recurringBiennialMinor: 0,
          annualizedRecurringEstimateMinor: 18000,
          paymentTerms: '100% upon approval',
          validUntilDate: '2026-12-06',
          status: 'approved',
        },
        execution: {
          appliedAt: '2026-11-07T12:00:00Z',
          appliedByUid: 'uid_nikos',
          appliedByName: 'Nikos Owner',
          linkedTaskIds: ['tsk_cr_req_support_101_li_booking_dev'],
          linkedServiceIds: ['srv_qconv_qt_booking_rev1_li_booking_dev'],
          linkedChargeId: '',
          targetDateApplied: false,
          appliedProjectTargetDate: '',
          notes: '',
        },
      };

      const oneTimeService: Service = {
        id: 'srv_qconv_qt_booking_rev1_li_booking_dev',
        workspaceId: 'ws_rainbyte',
        clientId: 'cli_kallisto',
        websiteId: 'web_kallisto',
        projectId: baseProject.id,
        name: 'Booking System Integration & Calendar Sync',
        description: 'Booking module',
        category: 'custom',
        billingType: 'one_time',
        sellingPriceMinor: 85000,
        directCostMinor: null,
        currency: 'EUR',
        billingInterval: 'annual',
        startDate: '2026-11-07',
        performedDate: '',
        coverageStartDate: '',
        coverageEndDate: '',
        nextRenewalDate: '',
        paymentDueDate: '',
        provider: '',
        providerRenewalDate: '',
        providerAutoRenew: false,
        status: 'proposed',
        sourceCatalogItemId: '',
        sourceQuoteId: baseBillableQuote.id,
        sourceQuoteLineItemId: 'li_booking_dev',
        linkedChargeId: '',
        notes: '',
        isDemo: false,
        createdBy: 'uid_nikos',
        createdAt: '2026-11-07T12:00:00Z',
        updatedAt: '2026-11-07T12:00:00Z',
      };

      const createdChargeRes = prepareChangeRequestCharge({
        request: billableCr,
        project: baseProject,
        linkedQuote: { ...baseBillableQuote, status: 'accepted' },
        existingCharges: [],
        existingServices: [oneTimeService],
        actorUid: 'uid_nikos',
        actorName: 'Nikos Owner',
        nowISO: '2026-11-07T12:30:00Z',
        issueDateISO: '2026-11-07',
        dueDateISO: '2026-11-21',
      });

      expect(createdChargeRes.alreadyExists).toBe(false);
      expect(createdChargeRes.chargeRecord.id).toBe('chg_cr_req_support_101');
      expect(createdChargeRes.chargeRecord.amountMinor).toBe(85000);
      expect(createdChargeRes.chargeRecord.sourceType).toBe('additional_work');
      expect(createdChargeRes.chargeRecord.coveredServiceIds).toContain(oneTimeService.id);
      expect(createdChargeRes.servicesToLinkChargeId).toContain(oneTimeService.id);

      // 3. If a quote conversion charge (`chg_qconv_*`) already exists for the linked quote,
      // `prepareChangeRequestCharge` links to that existing charge instead of creating a duplicate!
      const qconvCharge: Charge = {
        ...createdChargeRes.chargeRecord,
        id: `chg_qconv_${baseBillableQuote.id}`,
        sourceType: 'project',
        sourceId: baseProject.id,
        quoteId: baseBillableQuote.id,
      };
      const dedupedRes = prepareChangeRequestCharge({
        request: billableCr,
        project: baseProject,
        linkedQuote: { ...baseBillableQuote, status: 'accepted' },
        existingCharges: [qconvCharge],
        existingServices: [oneTimeService],
        actorUid: 'uid_nikos',
        actorName: 'Nikos Owner',
        nowISO: '2026-11-07T12:35:00Z',
        issueDateISO: '2026-11-07',
        dueDateISO: '2026-11-21',
      });
      expect(dedupedRes.alreadyExists).toBe(true);
      expect(dedupedRes.chargeRecord.id).toBe(qconvCharge.id);
      expect(dedupedRes.updatedRequest.execution?.linkedChargeId).toBe(qconvCharge.id);
    });
  });

  // 19. Time Tracking, Project Budgets, Service Effort & Owner Labor Costs
  describe('19. Time Tracking, Project Budgets, Service Effort & Owner Labor Costs', () => {
    const wsId = 'ws_rainbyte';
    const clientA: Client = {
      id: 'cli_kallisto',
      workspaceId: wsId,
      name: 'Kallisto Olive Co.',
      contactName: 'Eleni',
      email: 'eleni@kallisto.gr',
      phone: '',
      billingAddress: 'Athens, Greece',
      taxId: '',
      status: 'active',
      notes: '',
      isDemo: false,
      createdBy: 'uid_nikos',
      createdAt: '2026-01-01T10:00:00Z',
      updatedAt: '2026-01-01T10:00:00Z',
    };
    const clientB: Client = {
      ...clientA,
      id: 'cli_other',
      name: 'Other Client',
    };

    const projectA: Project = {
      id: 'prj_kallisto_web',
      workspaceId: wsId,
      clientId: clientA.id,
      websiteId: 'web_kallisto',
      initialChargeId: '',
      name: 'Kallisto E-Commerce',
      description: 'Online shop',
      projectType: 'ecommerce',
      status: 'in_progress',
      agreedFeeMinor: 600000, // 6,000.00 EUR
      currency: 'EUR',
      startDate: '2026-01-10',
      targetDate: '2026-06-30',
      notes: '',
      checklist: [],
      estimatedMinutes: 3600, // 60h
      budgetBaselineDate: '2026-01-10',
      budgetWarningThresholdPercent: 80,
      budgetBaselineMinutes: 3600,
      budgetRevisionNumber: 1,
      budgetRevisionNotes: 'Initial baseline',
      budgetHistory: [],
      isDemo: false,
      createdBy: 'uid_nikos',
      createdAt: '2026-01-10T10:00:00Z',
      updatedAt: '2026-01-10T10:00:00Z',
    };

    const recurringServiceA: Service = {
      id: 'srv_kallisto_care',
      workspaceId: wsId,
      clientId: clientA.id,
      websiteId: 'web_kallisto',
      projectId: projectA.id,
      name: 'Managed Care & Support Plan',
      description: 'Monthly support',
      category: 'care',
      billingType: 'recurring',
      sellingPriceMinor: 30000, // 300.00 EUR
      directCostMinor: 4000, // 40.00 EUR
      currency: 'EUR',
      billingInterval: 'monthly',
      startDate: '2026-01-01',
      performedDate: '',
      coverageStartDate: '2026-02-01',
      coverageEndDate: '2026-03-01',
      nextRenewalDate: '2026-03-01',
      paymentDueDate: '2026-02-01',
      provider: 'Hetzner',
      providerRenewalDate: '2026-03-01',
      providerAutoRenew: true,
      status: 'active',
      includedMinutesPerPeriod: 300, // 5h per period
      currentPeriodIncludedMinutesSnapshot: 300,
      notes: '',
      isDemo: false,
      createdBy: 'uid_nikos',
      createdAt: '2026-01-01T10:00:00Z',
      updatedAt: '2026-02-01T10:00:00Z',
    };

    const janRenewal: RenewalRecord = {
      id: 'ren_jan_2026',
      workspaceId: wsId,
      serviceId: recurringServiceA.id,
      clientId: clientA.id,
      coverageStart: '2026-01-01',
      coverageEnd: '2026-02-01',
      sellingPriceMinor: 30000,
      directCostMinor: 4000,
      currency: 'EUR',
      periodKey: 'srv_kallisto_care_2026-01-01_2026-02-01',
      outcome: 'renewed',
      chargeId: 'chg_jan_2026',
      includedMinutesSnapshot: 240, // Historical Jan period had 4h (240m) included!
      createdAt: '2026-02-01T09:00:00Z',
      createdBy: 'uid_nikos',
      notes: 'Jan renewal',
      isDemo: false,
    };

    const taskA: Task = {
      id: 'tsk_checkout',
      workspaceId: wsId,
      clientId: clientA.id,
      projectId: projectA.id,
      websiteId: 'web_kallisto',
      serviceId: '',
      title: 'Implement checkout flow',
      description: 'Stripe checkout',
      status: 'in_progress',
      priority: 'high',
      dueDate: '2026-02-20',
      assigneeName: 'Maria Dev',
      billingClassification: 'included_in_package',
      timeSpentMinutes: 90, // Pre-existing legacy minutes before TimeEntry existed
      isDemo: false,
      createdBy: 'uid_nikos',
      createdAt: '2026-01-15T10:00:00Z',
      updatedAt: '2026-01-20T10:00:00Z',
    };

    const supportReqA: SupportRequest = {
      id: 'req_support_201',
      workspaceId: wsId,
      requestNumber: 'REQ-2026-201',
      requestType: 'support',
      clientId: clientA.id,
      clientName: clientA.name,
      projectId: projectA.id,
      assetId: 'web_kallisto',
      assetName: 'kallisto.gr',
      serviceId: recurringServiceA.id,
      serviceName: 'Kallisto Care',
      subject: 'Update shipping rates table',
      description: 'Adjust courier zones',
      category: 'support',
      clientUrgency: 'normal',
      status: 'in_progress',
      requesterUid: 'uid_client',
      requesterName: 'Eleni',
      requesterEmail: 'eleni@kallisto.gr',
      requesterRole: 'client_admin',
      lastReplyAt: '2026-02-05T10:00:00Z',
      lastReplyByRole: 'studio',
      isDemo: false,
      createdBy: 'uid_client',
      createdAt: '2026-02-05T09:00:00Z',
      updatedAt: '2026-02-05T10:00:00Z',
    };

    const approvedChangeReq: SupportRequest = {
      id: 'req_cr_301',
      workspaceId: wsId,
      requestNumber: 'REQ-2026-301',
      requestType: 'change_request',
      clientId: clientA.id,
      clientName: clientA.name,
      projectId: projectA.id,
      assetId: 'web_kallisto',
      assetName: 'kallisto.gr',
      serviceId: '',
      serviceName: '',
      subject: 'Add wholesale B2B tier portal',
      description: 'Wholesale login and tiered pricing',
      category: 'change_request',
      clientUrgency: 'high',
      status: 'in_progress',
      changeWorkflowState: 'approved',
      scopeAssessment: 'additional_billable_work',
      proposedAdditionalMinutes: 900, // 15h proposed additional effort
      baselineProjectBudgetMinutes: 3600,
      baselineProjectBudgetRevisionNumber: 1,
      approvedProposalSnapshot: {
        revisionNumber: 1,
        publishedAt: '2026-02-01T10:00:00Z',
        publishedByUid: 'uid_nikos',
        publishedByName: 'Nikos Owner',
        scopeAssessment: 'additional_billable_work',
        assessmentSummary: 'B2B portal scope',
        proposedScopeAndDeliverables: 'Wholesale login',
        proposedExclusions: '',
        scheduleImpactType: 'revised_target_date',
        baselineProjectTargetDate: '2026-06-30',
        proposedProjectTargetDate: '2026-07-15',
        scheduleImpactNotes: '',
        proposedAdditionalMinutes: 900,
        linkedQuoteId: 'qt_b2b',
        linkedQuoteNumber: 'Q-2026-010',
        linkedQuoteRevisionNumber: 1,
        currency: 'EUR',
        oneTimeTotalMinor: 150000,
        recurringMonthlyMinor: 0,
        recurringAnnualMinor: 0,
        recurringBiennialMinor: 0,
        annualizedRecurringEstimateMinor: 0,
        paymentTerms: '50% upfront',
        validUntilDate: '2026-03-01',
        status: 'approved',
      },
      requesterUid: 'uid_nikos',
      requesterName: 'Nikos Owner',
      requesterEmail: 'nikos@rainbyte.gr',
      requesterRole: 'studio',
      lastReplyAt: '2026-02-02T10:00:00Z',
      lastReplyByRole: 'client',
      isDemo: false,
      createdBy: 'uid_nikos',
      createdAt: '2026-02-01T09:00:00Z',
      updatedAt: '2026-02-02T10:00:00Z',
    };

    it('1) validates manual time entries: requires work context, positive integer minutes, and matching workspace/client', () => {
      expect(parseDurationInputToMinutes('1:30')).toEqual({ valid: true, minutes: 90 });
      expect(parseDurationInputToMinutes('1.5h')).toEqual({ valid: true, minutes: 90 });
      expect(parseDurationInputToMinutes('45m')).toEqual({ valid: true, minutes: 45 });
      expect(parseDurationInputToMinutes('0').valid).toBe(false);
      expect(parseDurationInputToMinutes('-15').valid).toBe(false);

      // Rejects entry with no linked work context
      const noContextRes = validateAndPrepareTimeEntry({
        workspaceId: wsId,
        actorUid: 'uid_maria',
        userId: 'uid_maria',
        userDisplayName: 'Maria Dev',
        workDate: '2026-02-10',
        durationMinutes: 60,
        description: 'Orphaned work',
        classification: 'included',
        nowISO: '2026-02-10T12:00:00Z',
        projects: [projectA],
        tasks: [taskA],
        requests: [supportReqA],
        services: [recurringServiceA],
        renewals: [janRenewal],
      });
      expect(noContextRes.valid).toBe(false);
      expect(noContextRes.error).toMatch(/requires at least one work context/i);

      // Rejects cross-client links
      const otherClientService: Service = {
        ...recurringServiceA,
        id: 'srv_other_client',
        clientId: clientB.id,
        projectId: '',
      };
      const crossClientRes = validateAndPrepareTimeEntry({
        workspaceId: wsId,
        actorUid: 'uid_maria',
        userId: 'uid_maria',
        userDisplayName: 'Maria Dev',
        workDate: '2026-02-10',
        durationMinutes: 60,
        description: 'Cross client mismatch',
        classification: 'included',
        projectId: projectA.id,
        serviceId: otherClientService.id,
        nowISO: '2026-02-10T12:00:00Z',
        projects: [projectA],
        tasks: [taskA],
        requests: [supportReqA],
        services: [recurringServiceA, otherClientService],
        renewals: [janRenewal],
      });
      expect(crossClientRes.valid).toBe(false);
      expect(crossClientRes.error).toMatch(/different client|same client/i);

      // Valid entry linked to supportReqA automatically resolves clientId, projectId, serviceId, and coverage period key
      const validEntryRes = validateAndPrepareTimeEntry({
        id: 'te_1',
        workspaceId: wsId,
        actorUid: 'uid_maria',
        userId: 'uid_maria',
        userDisplayName: 'Maria Dev',
        workDate: '2026-02-10',
        durationMinutes: 75,
        description: 'Updated shipping rates table for Feb',
        classification: 'included',
        requestId: supportReqA.id,
        projects: [projectA],
        tasks: [taskA],
        requests: [supportReqA],
        services: [recurringServiceA],
        renewals: [janRenewal],
        nowISO: '2026-02-10T12:00:00Z',
      });
      expect(validEntryRes.valid).toBe(true);
      const validEntry = validEntryRes.timeEntry!;

      expect(validEntry.clientId).toBe(clientA.id);
      expect(validEntry.projectId).toBe(projectA.id);
      expect(validEntry.serviceId).toBe(recurringServiceA.id);
      expect(validEntry.servicePeriodKey).toBe('srv_kallisto_care_2026-02-01_2026-03-01');
      expect(validEntry.revisionNumber).toBe(1);

      // Updating a time entry records revision history
      const updatedEntryRes = prepareTimeEntryUpdate({
        existingEntry: validEntry,
        actorUid: 'uid_nikos',
        actorName: 'Nikos Owner',
        workDate: '2026-02-10',
        durationMinutes: 90,
        description: 'Updated shipping rates + tested checkout',
        classification: 'included',
        reason: 'Forgot 15m testing',
        projects: [projectA],
        tasks: [taskA],
        requests: [supportReqA],
        services: [recurringServiceA],
        renewals: [janRenewal],
        nowISO: '2026-02-10T14:00:00Z',
      });

      expect(updatedEntryRes.valid).toBe(true);
      const updatedEntry = updatedEntryRes.updatedEntry!;
      expect(updatedEntry.durationMinutes).toBe(90);
      expect(updatedEntry.revisionNumber).toBe(2);
      expect(updatedEntry.revisionHistory).toHaveLength(1);
      expect(updatedEntry.revisionHistory[0].previousDurationMinutes).toBe(75);
      expect(updatedEntry.revisionHistory[0].newDurationMinutes).toBe(90);
    });

    it('2) enforces single active timer per user per workspace, flags long-running timers, and stops deterministically', () => {
      const startRes = prepareStartWorkspaceTimer({
        workspaceId: wsId,
        userId: 'uid_maria',
        userDisplayName: 'Maria Dev',
        existingTimer: null,
        description: 'Working on checkout',
        classification: 'included',
        taskId: taskA.id,
        startedAtISO: '2026-02-12T09:00:00.000Z',
        projects: [projectA],
        tasks: [taskA],
        requests: [supportReqA],
        services: [recurringServiceA],
        renewals: [janRenewal],
      });
      expect(startRes.valid).toBe(true);
      const startedTimer = startRes.activeTimer!;

      expect(startedTimer.id).toBe('uid_maria');
      expect(startedTimer.projectId).toBe(projectA.id);

      // Cannot start a second running timer for the same user in the same workspace
      const duplicateTimerRes = prepareStartWorkspaceTimer({
        workspaceId: wsId,
        userId: 'uid_maria',
        userDisplayName: 'Maria Dev',
        existingTimer: startedTimer,
        description: 'Second timer attempt',
        classification: 'included',
        projectId: projectA.id,
        startedAtISO: '2026-02-12T09:05:00.000Z',
        projects: [projectA],
        tasks: [taskA],
        requests: [supportReqA],
        services: [recurringServiceA],
        renewals: [janRenewal],
      });
      expect(duplicateTimerRes.valid).toBe(false);
      expect(duplicateTimerRes.error).toMatch(/already have a running timer/i);

      // Elapsed calculation: 9.5 hours (570 minutes) flags isLongRunning (> 480m)
      const elapsedLong = computeElapsedTimerMinutes(
        startedTimer.startedAt,
        '2026-02-12T18:30:00.000Z'
      );
      expect(elapsedLong.measuredMinutes).toBe(570);
      expect(elapsedLong.isLongRunning).toBe(true);

      // Stopping a > 8h timer without confirmation or adjustment prompts for confirmation
      const unconfirmedLongStop = prepareStopWorkspaceTimer({
        activeTimer: startedTimer,
        stoppedAtISO: '2026-02-12T18:30:00.000Z',
        projects: [projectA],
        tasks: [taskA],
        requests: [supportReqA],
        services: [recurringServiceA],
        renewals: [janRenewal],
      });
      expect(unconfirmedLongStop.valid).toBe(false);
      expect(unconfirmedLongStop.requiresLongRunningConfirmation).toBe(true);

      // Stopping the timer with confirmedDurationMinutes produces a deterministic entry ID `te_timer_${timerSessionId}`
      const stopRes = prepareStopWorkspaceTimer({
        activeTimer: startedTimer,
        stoppedAtISO: '2026-02-12T11:00:00.000Z',
        confirmedDurationMinutes: 120,
        description: 'Completed checkout implementation',
        projects: [projectA],
        tasks: [taskA],
        requests: [supportReqA],
        services: [recurringServiceA],
        renewals: [janRenewal],
      });

      expect(stopRes.valid).toBe(true);
      expect(stopRes.timeEntry!.id).toBe(`te_timer_${startedTimer.timerSessionId}`);
      expect(stopRes.timeEntry!.durationMinutes).toBe(120);
      expect(stopRes.timeEntry!.timerSessionId).toBe(startedTimer.timerSessionId);
    });

    it('3 & 4) prevents double-counting across overlapping scopes and preserves legacy request/task time without duplication', () => {
      // Entry 1: linked to projectA + taskA (60m)
      const entryTask = validateAndPrepareTimeEntry({
        id: 'te_task_1',
        workspaceId: wsId,
        actorUid: 'uid_maria',
        userId: 'uid_maria',
        userDisplayName: 'Maria Dev',
        workDate: '2026-02-11',
        durationMinutes: 60,
        description: 'Task work',
        classification: 'included',
        taskId: taskA.id,
        nowISO: '2026-02-11T12:00:00Z',
        projects: [projectA],
        tasks: [taskA],
        requests: [supportReqA],
        services: [recurringServiceA],
        renewals: [janRenewal],
      }).timeEntry!;

      // Entry 2: linked to supportReqA (which links to projectA AND recurringServiceA) (45m)
      const entryReqService = validateAndPrepareTimeEntry({
        id: 'te_req_1',
        workspaceId: wsId,
        actorUid: 'uid_maria',
        userId: 'uid_maria',
        userDisplayName: 'Maria Dev',
        workDate: '2026-02-12',
        durationMinutes: 45,
        description: 'Support request under care plan',
        classification: 'included',
        requestId: supportReqA.id,
        nowISO: '2026-02-12T12:00:00Z',
        projects: [projectA],
        tasks: [taskA],
        requests: [supportReqA],
        services: [recurringServiceA],
        renewals: [janRenewal],
      }).timeEntry!;

      const allEntries = [entryTask, entryReqService];

      // Workspace total counts each entry once: 60 + 45 = 105m
      const wsTotals = computeScopedTimeAggregation({
        scopeType: 'workspace',
        timeEntries: allEntries,
      });
      expect(wsTotals.totalMinutes).toBe(105);

      // Project scope includes both (since both belong to projectA): 105m
      const projectTotals = computeScopedTimeAggregation({
        scopeType: 'project',
        scopeId: projectA.id,
        timeEntries: allEntries,
      });
      expect(projectTotals.totalMinutes).toBe(105);

      // Service scope ONLY includes entryReqService (45m) — it does NOT infer that project task work belongs to recurringServiceA!
      const serviceTotals = computeScopedTimeAggregation({
        scopeType: 'service',
        scopeId: recurringServiceA.id,
        timeEntries: allEntries,
      });
      expect(serviceTotals.totalMinutes).toBe(45);

      // Legacy Task Breakdown: taskA had timeSpentMinutes = 90 before entryTask (60m).
      // When legacyUnattributedMinutes is explicitly stored (90m), total is 60m + 90m = 150m without double counting.
      const taskWithPreservedLegacy: Task = {
        ...taskA,
        legacyUnattributedMinutes: 90,
        timeSpentMinutes: 150,
      };
      const taskBreakdown = resolveTaskTimeBreakdown(taskWithPreservedLegacy, allEntries);
      expect(taskBreakdown.loggedEntryMinutes).toBe(60);
      expect(taskBreakdown.legacyUnattributedMinutes).toBe(90);
      expect(taskBreakdown.totalMinutes).toBe(150);

      // Linked Request + Task deduplication in project budget:
      const linkedTask: Task = {
        ...taskA,
        id: 'tsk_linked_req',
        legacyUnattributedMinutes: 30,
        timeSpentMinutes: 30,
      };
      const reqInternalLinked: SupportRequestInternal = {
        workspaceId: wsId,
        requestId: supportReqA.id,
        clientId: clientA.id,
        priority: 'medium',
        assigneeUid: 'uid_maria',
        assigneeName: 'Maria Dev',
        linkedTaskId: linkedTask.id,
        linkedQuoteId: '',
        internalSummary: 'Shipping rate update',
        billingAssessment: 'included',
        timeSpentMinutes: 30,
        legacyUnattributedMinutes: 30,
        updatedBy: 'uid_maria',
        updatedAt: '2026-02-05T10:00:00Z',
      };

      const budgetWithLinkedLegacy = computeProjectBudgetSummary({
        project: projectA,
        timeEntries: allEntries,
        tasks: [linkedTask],
        requests: [supportReqA],
        requestInternals: { [supportReqA.id]: reqInternalLinked },
      });
      // Legacy 30m on both linkedTask and reqInternalLinked is counted ONCE (30m), not 60m!
      expect(budgetWithLinkedLegacy.legacyUnattributedMinutes).toBe(30);
      expect(budgetWithLinkedLegacy.actualTotalMinutes).toBe(105 + 30);
    });

    it('5 & 6) computes project budget status, original vs CR hours, and applies approved CR hours idempotently with conflict protection', () => {
      // Unconfigured budget shows budgetStatus 'not_set', never 0
      const unconfiguredProject: Project = {
        ...projectA,
        estimatedMinutes: null,
      };
      const notSetSummary = computeProjectBudgetSummary({
        project: unconfiguredProject,
        timeEntries: [],
      });
      expect(notSetSummary.budgetStatus).toBe('not_set');
      expect(notSetSummary.estimatedMinutes).toBeNull();

      // Log 2,400m original scope + 600m approved Change Request = 3,000m (50h) out of 3,600m (60h) = 83.3% (>= 80% warning)
      const origEntry = validateAndPrepareTimeEntry({
        id: 'te_orig',
        workspaceId: wsId,
        actorUid: 'uid_maria',
        userId: 'uid_maria',
        userDisplayName: 'Maria Dev',
        workDate: '2026-02-10',
        durationMinutes: 2400,
        description: 'Core build',
        classification: 'included',
        projectId: projectA.id,
        maxMinutes: 10080,
        nowISO: '2026-02-10T12:00:00Z',
        projects: [projectA],
        tasks: [],
        requests: [approvedChangeReq],
        services: [],
        renewals: [],
      }).timeEntry!;
      const crEntry = validateAndPrepareTimeEntry({
        id: 'te_cr',
        workspaceId: wsId,
        actorUid: 'uid_maria',
        userId: 'uid_maria',
        userDisplayName: 'Maria Dev',
        workDate: '2026-02-11',
        durationMinutes: 600,
        description: 'B2B portal work',
        classification: 'additional_billable',
        changeRequestId: approvedChangeReq.id,
        maxMinutes: 10080,
        nowISO: '2026-02-11T12:00:00Z',
        projects: [projectA],
        tasks: [],
        requests: [approvedChangeReq],
        services: [],
        renewals: [],
      }).timeEntry!;

      const warnSummary = computeProjectBudgetSummary({
        project: projectA,
        timeEntries: [origEntry, crEntry],
        requests: [approvedChangeReq],
      });
      expect(warnSummary.budgetStatus).toBe('warning');
      expect(warnSummary.originalScopeMinutes).toBe(2400);
      expect(warnSummary.changeRequestMinutes).toBe(600);
      expect(warnSummary.actualTotalMinutes).toBe(3000);
      expect(warnSummary.remainingMinutes).toBe(600);
      expect(warnSummary.overrunMinutes).toBe(0);

      // Explicitly apply approved Change Request hours (+900m / +15h) to projectA budget (3600m -> 4500m)
      const applyRes = prepareApplyChangeRequestHoursToProjectBudget({
        request: approvedChangeReq,
        project: projectA,
        actorUid: 'uid_nikos',
        actorName: 'Nikos Owner',
        nowISO: '2026-02-12T10:00:00Z',
      });
      expect(applyRes.valid).toBe(true);
      expect(applyRes.alreadyApplied).toBe(false);
      expect(applyRes.updatedProjectFields!.estimatedMinutes).toBe(4500);
      expect(applyRes.updatedProjectFields!.budgetRevisionNumber).toBe(2);
      expect(applyRes.updatedRequest!.execution?.budgetMinutesApplied).toBe(true);
      expect(applyRes.updatedRequest!.execution?.appliedAdditionalBudgetMinutes).toBe(900);

      const updatedProjectAfterApply: Project = {
        ...projectA,
        ...applyRes.updatedProjectFields!,
      };

      // Re-running on the updated request/project is strictly idempotent
      const repeatApplyRes = prepareApplyChangeRequestHoursToProjectBudget({
        request: applyRes.updatedRequest!,
        project: updatedProjectAfterApply,
        actorUid: 'uid_nikos',
        actorName: 'Nikos Owner',
        nowISO: '2026-02-12T10:05:00Z',
      });
      expect(repeatApplyRes.valid).toBe(true);
      expect(repeatApplyRes.alreadyApplied).toBe(true);
      expect(repeatApplyRes.additionalMinutesApplied).toBe(900);

      // Conflict detection: if project budget was manually revised to revision 2 before applying CR (which had baseline 1), require confirmation
      const manualBudgetPrep = prepareProjectEffortBudgetUpdate({
        project: projectA,
        estimatedMinutes: 4000,
        budgetBaselineDate: '2026-02-01',
        warningThresholdPercent: 80,
        reason: 'Manual adjustment',
        actorUid: 'uid_nikos',
        actorName: 'Nikos Owner',
        nowISO: '2026-02-01T12:00:00Z',
      });
      const manuallyRevisedProject: Project = {
        ...projectA,
        ...manualBudgetPrep.updatedProjectFields!,
      };
      const conflictRes = prepareApplyChangeRequestHoursToProjectBudget({
        request: approvedChangeReq,
        project: manuallyRevisedProject,
        actorUid: 'uid_nikos',
        actorName: 'Nikos Owner',
        confirmOverwrite: false,
        nowISO: '2026-02-12T10:00:00Z',
      });
      expect(conflictRes.valid).toBe(false);
      expect(conflictRes.hasConflict).toBe(true);
    });

    it('7) tracks recurring service effort by coverage period with historical allowance snapshots', () => {
      const periods = buildServiceCoveragePeriods(recurringServiceA, [janRenewal]);
      expect(periods).toHaveLength(2);
      // Period 0 is current (2026-02-01..2026-03-01, 300m allowance), Period 1 is Jan renewal (2026-01-01..2026-02-01, 240m snapshot)
      expect(periods[0].periodKey).toBe('srv_kallisto_care_2026-02-01_2026-03-01');
      expect(periods[0].allowanceMinutes).toBe(300);
      expect(periods[1].periodKey).toBe('srv_kallisto_care_2026-01-01_2026-02-01');
      expect(periods[1].allowanceMinutes).toBe(240);

      const janEntry = validateAndPrepareTimeEntry({
        id: 'te_jan_care',
        workspaceId: wsId,
        actorUid: 'uid_maria',
        userId: 'uid_maria',
        userDisplayName: 'Maria Dev',
        workDate: '2026-01-15',
        durationMinutes: 260, // 20m over Jan's 240m allowance!
        description: 'Jan maintenance',
        classification: 'included',
        serviceId: recurringServiceA.id,
        nowISO: '2026-01-15T12:00:00Z',
        projects: [projectA],
        tasks: [],
        requests: [],
        services: [recurringServiceA],
        renewals: [janRenewal],
      }).timeEntry!;

      const janSummary = computeServiceEffortSummary({
        service: recurringServiceA,
        renewals: [janRenewal],
        timeEntries: [janEntry],
        requests: [supportReqA],
        selectedPeriodKey: 'srv_kallisto_care_2026-01-01_2026-02-01',
      });

      expect(janSummary.allowanceState).toBe('configured');
      expect(janSummary.allowanceMinutes).toBe(240);
      expect(janSummary.includedLoggedMinutes).toBe(260);
      expect(janSummary.overrunMinutes).toBe(20);
      expect(janSummary.remainingIncludedMinutes).toBe(0);

      // Distinguish null ('not_configured') vs 0 ('zero_included')
      const zeroAllowanceService: Service = {
        ...recurringServiceA,
        includedMinutesPerPeriod: 0,
        currentPeriodIncludedMinutesSnapshot: 0,
      };
      const zeroSummary = computeServiceEffortSummary({
        service: zeroAllowanceService,
        renewals: [],
        timeEntries: [],
        requests: [],
      });
      expect(zeroSummary.allowanceState).toBe('zero_included');

      const nullAllowanceService: Service = {
        ...recurringServiceA,
        includedMinutesPerPeriod: null,
        currentPeriodIncludedMinutesSnapshot: null,
      };
      const nullSummary = computeServiceEffortSummary({
        service: nullAllowanceService,
        renewals: [],
        timeEntries: [],
        requests: [],
      });
      expect(nullSummary.allowanceState).toBe('not_configured');
    });

    it('8, 9, 10 & 11) enforces owner-only labor cost rates, effective date resolution, missing-rate handling, financial contribution disclosures, and role-safe CSV export', () => {
      // Create two cost rates for Maria with different effectiveFrom dates
      const rateJan = validateAndPrepareMemberCostRate({
        id: 'mcr_maria_jan',
        workspaceId: wsId,
        userId: 'uid_maria',
        userDisplayName: 'Maria Dev',
        hourlyCostMinor: 3000, // 30.00 EUR/h
        currency: 'EUR',
        effectiveFrom: '2026-01-01',
        actorUid: 'uid_nikos',
        nowISO: '2026-01-01T10:00:00Z',
      }).costRate!;
      const rateFeb = validateAndPrepareMemberCostRate({
        id: 'mcr_maria_feb',
        workspaceId: wsId,
        userId: 'uid_maria',
        userDisplayName: 'Maria Dev',
        hourlyCostMinor: 4000, // 40.00 EUR/h effective Feb 1
        currency: 'EUR',
        effectiveFrom: '2026-02-01',
        actorUid: 'uid_nikos',
        nowISO: '2026-02-01T10:00:00Z',
      }).costRate!;

      const rates: MemberCostRate[] = [rateJan, rateFeb];

      // Entry on 2026-01-20 uses Jan rate (30 EUR/h); Entry on 2026-02-10 uses Feb rate (40 EUR/h)
      const entryJan = validateAndPrepareTimeEntry({
        id: 'te_cost_jan',
        workspaceId: wsId,
        actorUid: 'uid_maria',
        userId: 'uid_maria',
        userDisplayName: 'Maria Dev',
        workDate: '2026-01-20',
        durationMinutes: 120, // 2h -> 60.00 EUR
        description: 'Jan dev',
        classification: 'included',
        projectId: projectA.id,
        nowISO: '2026-01-20T12:00:00Z',
        projects: [projectA],
        tasks: [],
        requests: [],
        services: [],
        renewals: [],
      }).timeEntry!;
      const entryFeb = validateAndPrepareTimeEntry({
        id: 'te_cost_feb',
        workspaceId: wsId,
        actorUid: 'uid_maria',
        userId: 'uid_maria',
        userDisplayName: 'Maria Dev',
        workDate: '2026-02-10',
        durationMinutes: 180, // 3h -> 120.00 EUR
        description: 'Feb dev',
        classification: 'included',
        projectId: projectA.id,
        nowISO: '2026-02-10T12:00:00Z',
        projects: [projectA],
        tasks: [],
        requests: [],
        services: [],
        renewals: [],
      }).timeEntry!;
      // Entry by user without a configured cost rate -> missing_rate (null, never 0!)
      const entryUnrated = validateAndPrepareTimeEntry({
        id: 'te_cost_unrated',
        workspaceId: wsId,
        actorUid: 'uid_guest',
        userId: 'uid_guest',
        userDisplayName: 'Alex Designer',
        workDate: '2026-02-11',
        durationMinutes: 60, // 1h unrated
        description: 'Design review',
        classification: 'included',
        projectId: projectA.id,
        nowISO: '2026-02-11T12:00:00Z',
        projects: [projectA],
        tasks: [],
        requests: [],
        services: [],
        renewals: [],
      }).timeEntry!;

      const snapJan = buildTimeEntryCostSnapshot({
        entry: entryJan,
        currency: 'EUR',
        costRates: rates,
        actorUid: 'uid_nikos',
        nowISO: '2026-01-20T12:00:00Z',
      });
      const snapFeb = buildTimeEntryCostSnapshot({
        entry: entryFeb,
        currency: 'EUR',
        costRates: rates,
        actorUid: 'uid_nikos',
        nowISO: '2026-02-10T12:00:00Z',
      });
      const snapUnrated = buildTimeEntryCostSnapshot({
        entry: entryUnrated,
        currency: 'EUR',
        costRates: rates,
        actorUid: 'uid_nikos',
        nowISO: '2026-02-11T12:00:00Z',
      });

      expect(snapJan.laborCostMinor).toBe(6000);
      expect(snapFeb.laborCostMinor).toBe(12000);
      expect(snapUnrated.costStatus).toBe('missing_rate');
      expect(snapUnrated.laborCostMinor).toBeNull();

      // Direct project expense (100.00 EUR linked to project's asset) vs shared studio expense (500.00 EUR linked to 2 assets - must be excluded)
      const directExpense: Expense = {
        id: 'exp_font_license',
        workspaceId: wsId,
        supplierId: 'sup_1',
        category: 'software',
        description: 'Project font license',
        amountMinor: 10000,
        paidMinor: 10000,
        remainingMinor: 0,
        currency: 'EUR',
        issueDate: '2026-02-01',
        dueDate: '2026-02-01',
        coverageStartDate: '',
        coverageEndDate: '',
        supplierInvoiceRef: '',
        notes: '',
        scheduleId: '',
        schedulePeriodKey: '',
        linkedAssetIds: ['web_kallisto'],
        linkedServiceIds: [],
        status: 'active',
        voidReason: '',
        isDemo: false,
        createdBy: 'uid_nikos',
        updatedBy: 'uid_nikos',
        createdAt: '2026-02-01T10:00:00Z',
        updatedAt: '2026-02-01T10:00:00Z',
      };
      const sharedExpense: Expense = {
        ...directExpense,
        id: 'exp_shared_figma',
        description: 'Shared multi-site license',
        amountMinor: 50000,
        paidMinor: 50000,
        linkedAssetIds: ['web_kallisto', 'web_other_site'],
      };

      // Non-owner financial summary hides ownerContribution completely
      const memberFinSummary = computeProjectFinancialEffortSummary({
        project: projectA,
        timeEntries: [entryJan, entryFeb, entryUnrated],
        tasks: [],
        requests: [],
        expenses: [directExpense, sharedExpense],
        costRates: rates,
        costSnapshots: {
          [entryJan.id]: snapJan,
          [entryFeb.id]: snapFeb,
          [entryUnrated.id]: snapUnrated,
        },
        includeOwnerCosts: false,
      });
      expect(memberFinSummary.ownerContribution).toBeNull();
      // Total hours = 6h (360m). Agreed fee = 6,000.00 EUR (600,000 minor) -> Effective fee/hr = 1,000.00 EUR (100,000 minor)
      expect(memberFinSummary.effectiveFeePerHourMinor).toBe(100000);

      // Owner financial summary computes known labor cost (60 + 120 = 180 EUR), direct expense (100 EUR),
      // excludes sharedExpense, and flags missing labor cost for entryUnrated (60m)
      const ownerFinSummary = computeProjectFinancialEffortSummary({
        project: projectA,
        timeEntries: [entryJan, entryFeb, entryUnrated],
        tasks: [],
        requests: [],
        expenses: [directExpense, sharedExpense],
        costRates: rates,
        costSnapshots: {
          [entryJan.id]: snapJan,
          [entryFeb.id]: snapFeb,
          [entryUnrated.id]: snapUnrated,
        },
        includeOwnerCosts: true,
      });
      expect(ownerFinSummary.ownerContribution).not.toBeNull();
      expect(ownerFinSummary.ownerContribution?.knownLaborCostMinor).toBe(18000);
      expect(ownerFinSummary.ownerContribution?.attributableDirectExpenseMinor).toBe(10000);
      expect(ownerFinSummary.ownerContribution?.excludedSharedExpensesCount).toBe(1);
      expect(ownerFinSummary.ownerContribution?.estimatedContributionMinor).toBe(
        600000 - 18000 - 10000
      );
      expect(ownerFinSummary.ownerContribution?.isIncompleteCost).toBe(true);
      expect(ownerFinSummary.ownerContribution?.totalMissingCostMinutes).toBe(60);

      // CSV export omits cost columns for non-owners and includes them for owners
      const memberCsv = exportTimeEntriesToCsv({
        entries: [entryJan, entryUnrated],
        clients: [clientA],
        projects: [projectA],
        tasks: [],
        requests: [],
        services: [],
        includeOwnerCosts: false,
      });
      expect(memberCsv).not.toContain('Hourly Cost Rate');
      expect(memberCsv).not.toContain('30.00');

      const ownerCsv = exportTimeEntriesToCsv({
        entries: [entryJan, entryUnrated],
        clients: [clientA],
        projects: [projectA],
        tasks: [],
        requests: [],
        services: [],
        includeOwnerCosts: true,
        costSnapshots: {
          [entryJan.id]: snapJan,
          [entryUnrated.id]: snapUnrated,
        },
        costRates: rates,
      });
      expect(ownerCsv).toContain('Hourly Cost Rate');
      expect(ownerCsv).toContain('30.00');
      expect(ownerCsv).toContain('60.00');
      expect(ownerCsv).toContain('Missing rate');
    });
  });

  // 20. Quote Follow-Ups, Communication History, Decline Reasons & Sales Visibility
  describe('20. Quote Follow-Ups, Manual Communication History, Decline Reasons & Sales Visibility', () => {
    const baseSentQuote: Quote = {
      id: 'qt_sales_1',
      workspaceId: 'ws_1',
      clientId: 'cli_1',
      quoteNumber: 'Q-2026-0042',
      rootQuoteId: 'qt_sales_1',
      revisionNumber: 1,
      isCurrentRevision: true,
      previousRevisionQuoteId: '',
      supersededByQuoteId: '',
      title: 'Kallisto E-Commerce Build + Care',
      status: 'sent',
      currency: 'EUR',
      issueDate: '2026-05-01',
      validUntilDate: '2026-05-31',
      lineItems: [
        {
          id: 'li_1',
          itemType: 'one_time',
          description: 'E-Commerce Storefront Build',
          quantity: 1,
          unitPriceMinor: 450000,
          lineTotalMinor: 450000,
        },
        {
          id: 'li_2',
          itemType: 'recurring',
          description: 'Managed Hosting & Care',
          quantity: 1,
          unitPriceMinor: 12000,
          lineTotalMinor: 12000,
          billingInterval: 'monthly',
          serviceCategory: 'hosting',
        },
      ],
      oneTimeTotalMinor: 450000,
      recurringMonthlyMinor: 12000,
      recurringAnnualMinor: 0,
      recurringBiennialMinor: 0,
      annualizedRecurringEstimateMinor: 144000,
      taxHandlingStatement: 'Prices exclude applicable VAT (24%).',
      scopeAndDeliverables: 'Storefront + checkout integration',
      exclusions: 'Copywriting',
      paymentTerms: '50% deposit, 50% on launch',
      recurringStartConditions: 'Starts upon launch',
      clientFacingNotes: '',
      internalNotes: 'Key prospect for Q2',
      sentAt: '2026-05-01T10:00:00.000Z',
      sentBy: 'uid_owner',
      decisionAt: '',
      decisionDate: '',
      decisionBy: '',
      decisionByName: '',
      decisionReference: '',
      conversion: null,
      issuerSnapshot: {
        name: 'Rainbyte Studio',
        logoText: 'RB',
        contactEmail: 'hello@rainbyte.studio',
        contactPhone: '+30 210 0000000',
        billingAddress: 'Athens, Greece',
        taxId: 'EL123456789',
      },
      clientSnapshot: {
        id: 'cli_kallisto',
        name: 'Kallisto Gallery',
        contactName: 'Elena Papadopoulou',
        email: 'elena@kallisto.gr',
        phone: '+30 210 1111111',
        billingAddress: 'Athens, Greece',
        taxId: 'EL999888777',
      },
      isDemo: false,
      createdBy: 'uid_owner',
      updatedBy: 'uid_owner',
      createdAt: '2026-05-01T09:00:00.000Z',
      updatedAt: '2026-05-01T10:00:00.000Z',
    };

    const studioMembers = [
      {
        userId: 'uid_owner',
        workspaceId: 'ws_1',
        workspaceName: 'Rainbyte Studio',
        email: 'owner@rainbyte.studio',
        displayName: 'Nikos Owner',
        role: 'owner' as const,
        addedBy: 'uid_owner',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
      {
        userId: 'uid_member',
        workspaceId: 'ws_1',
        workspaceName: 'Rainbyte Studio',
        email: 'maria@rainbyte.studio',
        displayName: 'Maria Account Lead',
        role: 'member' as const,
        addedBy: 'uid_owner',
        createdAt: '2026-01-02T00:00:00.000Z',
        updatedAt: '2026-01-02T00:00:00.000Z',
      },
    ];

    it('1. updates quote follow-up fields without changing commercial quote terms, snapshots, or revision number, and keeps them out of Client Portal projections', () => {
      const { updatedQuote: updated } = prepareQuoteFollowUpUpdate({
        quote: baseSentQuote,
        action: 'schedule',
        responsibleMemberUid: 'uid_member',
        nextFollowUpDate: '2026-05-10',
        nextActionNote: 'Follow up with Elena regarding payment milestone schedule',
        workspaceMembers: studioMembers,
        actorUid: 'uid_owner',
        nowISO: '2026-05-05T14:00:00.000Z',
      });

      expect(updated.responsibleMemberUid).toBe('uid_member');
      expect(updated.responsibleMemberName).toBe('Maria Account Lead');
      expect(updated.nextFollowUpDate).toBe('2026-05-10');
      expect(updated.nextActionNote).toBe(
        'Follow up with Elena regarding payment milestone schedule'
      );

      // Commercial snapshot & revision are completely untouched
      expect(updated.revisionNumber).toBe(baseSentQuote.revisionNumber);
      expect(updated.isCurrentRevision).toBe(true);
      expect(updated.status).toBe('sent');
      expect(updated.oneTimeTotalMinor).toBe(baseSentQuote.oneTimeTotalMinor);
      expect(updated.recurringMonthlyMinor).toBe(baseSentQuote.recurringMonthlyMinor);
      expect(updated.lineItems).toEqual(baseSentQuote.lineItems);
      expect(updated.issuerSnapshot).toEqual(baseSentQuote.issuerSnapshot);
      expect(updated.clientSnapshot).toEqual(baseSentQuote.clientSnapshot);
      // Does not invent previous contact activity
      expect(updated.lastContactDate).toBeUndefined();

      // Client Portal projection & client-facing document never leak internal follow-up fields
      const portalProj = buildPortalQuoteProjection(
        updated,
        '2026-05-05T14:00:00.000Z',
        'uid_owner'
      );
      expect(portalProj).not.toBeNull();
      expect('responsibleMemberUid' in portalProj!).toBe(false);
      expect('nextFollowUpDate' in portalProj!).toBe(false);
      expect('nextActionNote' in portalProj!).toBe(false);
      expect('lastContactDate' in portalProj!).toBe(false);
      expect('declineReasonCategory' in portalProj!).toBe(false);

      const clientDoc = buildClientFacingQuoteDocument({
        quote: updated,
        referenceDateISO: '2026-05-05',
        workspace: {
          id: 'ws_1',
          name: 'Rainbyte Studio',
          slug: 'rainbyte',
          logoText: 'RB',
          contactEmail: 'hello@rainbyte.studio',
          contactPhone: '+30 210 0000000',
          billingAddress: 'Athens, Greece',
          taxId: 'EL123456789',
          ownerId: 'uid_owner',
          defaultCurrency: 'EUR',
          dateFormat: 'DD/MM/YYYY',
          timezone: 'Europe/Athens',
          hasDemoData: false,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      });
      expect(JSON.stringify(clientDoc)).not.toContain('Maria Account Lead');
      expect(JSON.stringify(clientDoc)).not.toContain(
        'Follow up with Elena regarding payment milestone schedule'
      );
    });

    it('2. records manual communication history, derives last contact date, and honors explicit keep / reschedule / clear follow-up disposition', () => {
      const { updatedQuote: scheduledQuote } = prepareQuoteFollowUpUpdate({
        quote: baseSentQuote,
        action: 'schedule',
        responsibleMemberUid: 'uid_member',
        nextFollowUpDate: '2026-05-08',
        nextActionNote: 'Initial check-in',
        workspaceMembers: studioMembers,
        actorUid: 'uid_member',
        nowISO: '2026-05-05T10:00:00.000Z',
      });

      // Case A: Keep existing follow-up date (never silently discards it)
      const commKeep = prepareQuoteCommunicationLog({
        id: 'qcomm_1',
        quote: scheduledQuote,
        contactedAt: '2026-05-06T11:30:00.000Z',
        channel: 'phone',
        summary: 'Spoke with Elena on project timeline',
        outcome: 'Reviewing internally with board; keep Friday follow-up',
        nextFollowUpDecision: 'keep',
        workspaceTimezone: 'Europe/Athens',
        actorUid: 'uid_member',
        actorName: 'Maria Account Lead',
        nowISO: '2026-05-06T11:35:00.000Z',
      });

      expect(commKeep.communicationLog.isManualLog).toBe(true);
      expect(commKeep.communicationLog.channel).toBe('phone');
      expect(commKeep.communicationLog.contactDate).toBe('2026-05-06');
      expect(commKeep.updatedQuote.lastContactDate).toBe('2026-05-06');
      expect(commKeep.updatedQuote.lastContactChannel).toBe('phone');
      expect(commKeep.updatedQuote.nextFollowUpDate).toBe('2026-05-08');
      expect(commKeep.updatedQuote.nextActionNote).toBe('Initial check-in');

      // Case B: Reschedule follow-up date
      const commReschedule = prepareQuoteCommunicationLog({
        id: 'qcomm_2',
        quote: commKeep.updatedQuote,
        contactedAt: '2026-05-08T15:00:00.000Z',
        channel: 'email',
        summary: 'Sent answers to technical hosting questions',
        outcome: 'Client requested follow-up next Tuesday',
        nextFollowUpDecision: 'reschedule',
        rescheduledFollowUpDate: '2026-05-12',
        nextActionNote: 'Confirm final sign-off on Tuesday',
        workspaceTimezone: 'Europe/Athens',
        actorUid: 'uid_member',
        actorName: 'Maria Account Lead',
        nowISO: '2026-05-08T15:05:00.000Z',
      });

      expect(commReschedule.updatedQuote.lastContactDate).toBe('2026-05-08');
      expect(commReschedule.updatedQuote.nextFollowUpDate).toBe('2026-05-12');
      expect(commReschedule.updatedQuote.nextActionNote).toBe(
        'Confirm final sign-off on Tuesday'
      );

      // Case C: Clear follow-up date explicitly
      const commClear = prepareQuoteCommunicationLog({
        id: 'qcomm_3',
        quote: commReschedule.updatedQuote,
        contactedAt: '2026-05-12T09:15:00.000Z',
        channel: 'meeting',
        summary: 'Walkthrough call completed',
        outcome: 'Awaiting legal sign-off, no follow-up needed',
        nextFollowUpDecision: 'clear',
        workspaceTimezone: 'Europe/Athens',
        actorUid: 'uid_member',
        actorName: 'Maria Account Lead',
        nowISO: '2026-05-12T09:30:00.000Z',
      });

      expect(commClear.updatedQuote.lastContactDate).toBe('2026-05-12');
      expect(commClear.updatedQuote.nextFollowUpDate).toBe('');
      expect(commClear.updatedQuote.nextActionNote).toBe('');
    });

    it('3 & 4. calculates due-today and overdue follow-up states in workspace timezone, never changes commercial status when follow-up passes, and excludes closed/superseded quotes from reminders', () => {
      const quoteFollowUpMay10: Quote = {
        ...baseSentQuote,
        nextFollowUpDate: '2026-05-10',
        nextActionNote: 'Check in on proposal',
      };

      // Before follow-up date -> scheduled
      expect(deriveQuoteFollowUpState(quoteFollowUpMay10, '2026-05-09').state).toBe('scheduled');
      // On follow-up date -> due_today
      expect(deriveQuoteFollowUpState(quoteFollowUpMay10, '2026-05-10').state).toBe('due_today');
      // After follow-up date -> overdue, while commercial status remains 'sent'
      expect(deriveQuoteFollowUpState(quoteFollowUpMay10, '2026-05-14').state).toBe('overdue');
      expect(deriveQuoteEffectiveStatus(quoteFollowUpMay10, '2026-05-14')).toBe('sent');

      // Reminder notification generated when due today or overdue
      const dueNotif = buildQuoteFollowUpReminderNotification({
        quote: quoteFollowUpMay10,
        clientName: 'Kallisto Gallery',
        workspaceTodayISO: '2026-05-10',
        actorUid: 'uid_owner',
        nowISO: '2026-05-10T08:00:00.000Z',
      });
      expect(dueNotif).not.toBeNull();
      expect(dueNotif?.id).toBe('notif_qfu_qt_sales_1_20260510');
      expect(dueNotif?.recipientScope).toBe('studio');

      // Accepted, declined, expired, and superseded quotes are excluded from active follow-up queues & reminders
      const acceptedQuote: Quote = { ...quoteFollowUpMay10, status: 'accepted' };
      const declinedQuote: Quote = { ...quoteFollowUpMay10, status: 'declined' };
      const supersededQuote: Quote = { ...quoteFollowUpMay10, isCurrentRevision: false };

      expect(isQuoteEligibleForSalesFollowUp(acceptedQuote, '2026-05-10')).toBe(false);
      expect(isQuoteEligibleForSalesFollowUp(declinedQuote, '2026-05-10')).toBe(false);
      expect(isQuoteEligibleForSalesFollowUp(supersededQuote, '2026-05-10')).toBe(false);
      // Expired quote (validUntilDate = 2026-05-31, referenceDate = 2026-06-05)
      expect(isQuoteEligibleForSalesFollowUp(quoteFollowUpMay10, '2026-06-05')).toBe(false);
      expect(deriveQuoteFollowUpState(acceptedQuote, '2026-05-10').state).toBe(
        'closed_or_inactive'
      );

      expect(
        buildQuoteFollowUpReminderNotification({
          quote: acceptedQuote,
          clientName: 'Kallisto Gallery',
          workspaceTodayISO: '2026-05-10',
          actorUid: 'uid_owner',
          nowISO: '2026-05-10T09:00:00.000Z',
        })
      ).toBeNull();

      // Obsolete notifications are identified when quote is rescheduled or closed
      const obsoleteIds = findObsoleteQuoteFollowUpNotificationIds({
        quote: acceptedQuote,
        existingNotifications: [dueNotif!],
        workspaceTodayISO: '2026-05-10',
      });
      expect(obsoleteIds).toEqual(['notif_qfu_qt_sales_1_20260510']);
    });

    it('5. records optional decline reasons while preserving client-supplied wording separately and without inventing reasons for historical declined quotes', () => {
      // Declining without a reason still works (never blocks existing workflows)
      const declinedNoReason = recordQuoteDecisionState({
        quote: baseSentQuote,
        decision: 'declined',
        actorUid: 'uid_owner',
        actorName: 'Nikos Owner',
        decisionDateISO: '2026-05-12',
        decisionReference: 'Client email: We need to pause until autumn.',
        referenceDateISO: '2026-05-12',
        nowISO: '2026-05-12T10:00:00.000Z',
      });
      expect(declinedNoReason.status).toBe('declined');
      expect(declinedNoReason.decisionReference).toBe(
        'Client email: We need to pause until autumn.'
      );
      expect(declinedNoReason.declineReasonCategory).toBeUndefined();

      // Declining with structured studio category + notes preserves client decisionReference separately
      const declinedWithReason = recordQuoteDecisionState({
        quote: baseSentQuote,
        decision: 'declined',
        actorUid: 'uid_owner',
        actorName: 'Nikos Owner',
        decisionDateISO: '2026-05-12',
        decisionReference: 'Client email: We need to pause until autumn.',
        declineReasonCategory: 'timing',
        declineReasonNotes: 'Re-engage in September for Q4 budget cycle',
        referenceDateISO: '2026-05-12',
        nowISO: '2026-05-12T10:00:00.000Z',
      });
      expect(declinedWithReason.decisionReference).toBe(
        'Client email: We need to pause until autumn.'
      );
      expect(declinedWithReason.declineReasonCategory).toBe('timing');
      expect(formatQuoteDeclineReasonLabel(declinedWithReason.declineReasonCategory)).toBe(
        'Timing'
      );
      expect(declinedWithReason.declineReasonNotes).toBe(
        'Re-engage in September for Q4 budget cycle'
      );
    });

    it('6 & 7. filters quotes by follow-up status, responsible member, and My quotes, and enforces Kanban/list decision guards (expired & Change Request routing)', () => {
      const qDueToday: Quote = {
        ...baseSentQuote,
        id: 'q_due_today',
        quoteNumber: 'Q-2026-0043',
        responsibleMemberUid: 'uid_member',
        nextFollowUpDate: '2026-05-10',
      };
      const qOverdue: Quote = {
        ...baseSentQuote,
        id: 'q_overdue',
        quoteNumber: 'Q-2026-0044',
        responsibleMemberUid: 'uid_owner',
        nextFollowUpDate: '2026-05-05',
      };
      const qUnscheduled: Quote = {
        ...baseSentQuote,
        id: 'q_unscheduled',
        quoteNumber: 'Q-2026-0045',
      };
      const qSuperseded: Quote = {
        ...baseSentQuote,
        id: 'q_superseded',
        quoteNumber: 'Q-2026-0042',
        isCurrentRevision: false,
        nextFollowUpDate: '2026-05-05',
      };

      const allQuotes = [qDueToday, qOverdue, qUnscheduled, qSuperseded];

      expect(
        filterQuotesForStudioView(allQuotes, {
          workspaceTodayISO: '2026-05-10',
          followUpFilter: 'due_today',
        }).map((q) => q.id)
      ).toEqual(['q_due_today']);

      expect(
        filterQuotesForStudioView(allQuotes, {
          workspaceTodayISO: '2026-05-10',
          followUpFilter: 'overdue',
        }).map((q) => q.id)
      ).toEqual(['q_overdue']);

      expect(
        filterQuotesForStudioView(allQuotes, {
          workspaceTodayISO: '2026-05-10',
          followUpFilter: 'awaiting_no_followup',
        }).map((q) => q.id)
      ).toEqual(['q_unscheduled']);

      expect(
        filterQuotesForStudioView(allQuotes, {
          workspaceTodayISO: '2026-05-10',
          responsibleFilter: 'my_quotes',
          currentUserUid: 'uid_member',
        }).map((q) => q.id)
      ).toEqual(['q_due_today']);

      // Kanban / list guard: cannot accept an expired quote directly
      expect(() =>
        recordQuoteDecisionState({
          quote: baseSentQuote,
          decision: 'accepted',
          actorUid: 'uid_owner',
          actorName: 'Nikos Owner',
          decisionDateISO: '2026-06-15',
          referenceDateISO: '2026-06-15', // after validUntilDate 2026-05-31
          nowISO: '2026-06-15T10:00:00.000Z',
        })
      ).toThrow(/expired/i);

      // Kanban / list guard: Change Request-linked quote must be decided through Change Request workflow
      const crLinkedQuote: Quote = {
        ...baseSentQuote,
        linkedChangeRequestId: 'req_cr_100',
      };
      expect(() =>
        recordQuoteDecisionState({
          quote: crLinkedQuote,
          decision: 'accepted',
          actorUid: 'uid_owner',
          actorName: 'Nikos Owner',
          decisionDateISO: '2026-05-10',
          referenceDateISO: '2026-05-10',
          nowISO: '2026-05-10T10:00:00.000Z',
        })
      ).toThrow(/Change Request/i);
    });

    it('8. prevents duplicate linked follow-up tasks and updates existing open task in place', () => {
      const quoteWithFollowUp: Quote = {
        ...baseSentQuote,
        responsibleMemberUid: 'uid_member',
        responsibleMemberName: 'Maria Account Lead',
        nextFollowUpDate: '2026-05-10',
        nextActionNote: 'Call Elena to confirm deposit schedule',
      };

      // First sync creates deterministic task tsk_qfu_qt_sales_1
      const firstPlan = prepareQuoteFollowUpTaskPlan({
        quote: quoteWithFollowUp,
        workspaceTodayISO: '2026-05-08',
        existingTasks: [],
        actorUid: 'uid_member',
        nowISO: '2026-05-08T10:00:00.000Z',
      });
      expect(firstPlan.mode).toBe('create');
      expect(firstPlan.task.id).toBe('tsk_qfu_qt_sales_1');
      expect(firstPlan.task.sourceQuoteId).toBe('qt_sales_1');
      expect(firstPlan.task.dueDate).toBe('2026-05-10');

      // Rescheduling quote and syncing again updates the existing open task instead of duplicating
      const rescheduledQuote: Quote = {
        ...quoteWithFollowUp,
        linkedFollowUpTaskId: firstPlan.quoteLinkedTaskId,
        nextFollowUpDate: '2026-05-15',
        nextActionNote: 'Follow up after board meeting',
      };
      const secondPlan = prepareQuoteFollowUpTaskPlan({
        quote: rescheduledQuote,
        workspaceTodayISO: '2026-05-10',
        existingTasks: [firstPlan.task],
        actorUid: 'uid_member',
        nowISO: '2026-05-10T11:00:00.000Z',
      });
      expect(secondPlan.mode).toBe('update_existing');
      expect(secondPlan.task.id).toBe(firstPlan.task.id);
      expect(secondPlan.task.dueDate).toBe('2026-05-15');
      expect(secondPlan.task.description).toContain('Follow up after board meeting');
    });

    it('9. computes lightweight sales summaries with one-time vs. recurring intervals and currencies strictly separated', () => {
      const eurQuoteDueToday: Quote = {
        ...baseSentQuote,
        id: 'q_eur_1',
        currency: 'EUR',
        oneTimeTotalMinor: 450000,
        recurringMonthlyMinor: 12000,
        recurringAnnualMinor: 100000,
        nextFollowUpDate: '2026-05-10',
      };
      const usdQuoteOverdue: Quote = {
        ...baseSentQuote,
        id: 'q_usd_1',
        currency: 'USD',
        oneTimeTotalMinor: 300000,
        recurringMonthlyMinor: 0,
        recurringAnnualMinor: 240000,
        nextFollowUpDate: '2026-05-04',
      };
      const eurQuoteUnscheduled: Quote = {
        ...baseSentQuote,
        id: 'q_eur_2',
        currency: 'EUR',
        oneTimeTotalMinor: 150000,
        recurringMonthlyMinor: 5000,
        recurringAnnualMinor: 0,
        nextFollowUpDate: undefined,
      };
      const supersededEurQuote: Quote = {
        ...baseSentQuote,
        id: 'q_eur_superseded',
        currency: 'EUR',
        isCurrentRevision: false,
        oneTimeTotalMinor: 999999,
      };

      const summary = computeQuotesSalesSummary(
        [eurQuoteDueToday, usdQuoteOverdue, eurQuoteUnscheduled, supersededEurQuote],
        '2026-05-10'
      );

      expect(summary.currentSentQuotesCount).toBe(3);
      expect(summary.followUpsDueTodayCount).toBe(1);
      expect(summary.overdueFollowUpsCount).toBe(1);
      expect(summary.awaitingResponseNoFollowUpCount).toBe(1);

      // Currencies are strictly separated (EUR and USD buckets) and superseded revision is excluded
      expect(summary.pipelineByCurrency).toHaveLength(2);
      const eurBucket = summary.pipelineByCurrency.find((b) => b.currency === 'EUR')!;
      const usdBucket = summary.pipelineByCurrency.find((b) => b.currency === 'USD')!;

      expect(eurBucket.sentQuotesCount).toBe(2);
      expect(eurBucket.oneTimeTotalMinor).toBe(450000 + 150000);
      expect(eurBucket.recurringMonthlyMinor).toBe(12000 + 5000);
      expect(eurBucket.recurringAnnualMinor).toBe(100000);

      expect(usdBucket.sentQuotesCount).toBe(1);
      expect(usdBucket.oneTimeTotalMinor).toBe(300000);
      expect(usdBucket.recurringMonthlyMinor).toBe(0);
      expect(usdBucket.recurringAnnualMinor).toBe(240000);
    });
  });

  describe('Email & Password Authentication and Policy Validation', () => {
    it('validates email addresses according to standards', () => {
      expect(isValidEmail('test@studio.com')).toBe(true);
      expect(isValidEmail('elena.rostova+dev@kallisto.gr')).toBe(true);
      expect(isValidEmail('user123@sub.domain.co.uk')).toBe(true);

      // Rejections
      expect(isValidEmail('')).toBe(false);
      expect(isValidEmail('plainaddress')).toBe(false);
      expect(isValidEmail('missing-at-sign.com')).toBe(false);
      expect(isValidEmail('@missing-username.com')).toBe(false);
      expect(isValidEmail('user@.missing-host.com')).toBe(false);
      expect(isValidEmail('user@domain')).toBe(false);
      expect(isValidEmail('   ')).toBe(false);
    });

    it('enforces Yillee password policy (minimum 12 characters, non-empty, max 256)', () => {
      // Valid passwords
      expect(validatePasswordStrength('correct-horse-battery-staple').isValid).toBe(true);
      expect(validatePasswordStrength('123456789012').isValid).toBe(true);
      expect(validatePasswordStrength('SuperSecurePass2026!').isValid).toBe(true);

      // Reject too short (< 12 characters)
      const shortRes = validatePasswordStrength('short1234');
      expect(shortRes.isValid).toBe(false);
      expect(shortRes.error).toContain(`at least ${MIN_PASSWORD_LENGTH} characters`);

      // Reject empty or whitespace-only
      expect(validatePasswordStrength('').isValid).toBe(false);
      expect(validatePasswordStrength('            ').isValid).toBe(false);

      // Reject exceeds max length
      const tooLongRes = validatePasswordStrength('a'.repeat(MAX_PASSWORD_LENGTH + 1));
      expect(tooLongRes.isValid).toBe(false);
      expect(tooLongRes.error).toContain('cannot exceed');
    });

    it('validates registration input fields correctly', () => {
      // Complete valid registration
      const valid = validateRegistrationInput({
        fullName: 'Elena Rostova',
        email: 'elena@rainbyte.studio',
        password: 'ValidPassword123!',
        confirmPassword: 'ValidPassword123!',
      });
      expect(valid.isValid).toBe(true);
      expect(Object.keys(valid.errors)).toHaveLength(0);

      // Mismatched passwords
      const mismatch = validateRegistrationInput({
        fullName: 'Elena Rostova',
        email: 'elena@rainbyte.studio',
        password: 'ValidPassword123!',
        confirmPassword: 'DifferentPassword123!',
      });
      expect(mismatch.isValid).toBe(false);
      expect(mismatch.errors.confirmPassword).toBe('Passwords do not match.');

      // Short password (< 12 chars)
      const shortPwd = validateRegistrationInput({
        fullName: 'Elena Rostova',
        email: 'elena@rainbyte.studio',
        password: 'tooShort',
        confirmPassword: 'tooShort',
      });
      expect(shortPwd.isValid).toBe(false);
      expect(shortPwd.errors.password).toContain('at least 12 characters');

      // Empty full name
      const emptyName = validateRegistrationInput({
        fullName: '   ',
        email: 'elena@rainbyte.studio',
        password: 'ValidPassword123!',
        confirmPassword: 'ValidPassword123!',
      });
      expect(emptyName.isValid).toBe(false);
      expect(emptyName.errors.fullName).toBe('Please enter your full name.');

      // Invalid email
      const invalidEmail = validateRegistrationInput({
        fullName: 'Elena Rostova',
        email: 'invalid-email-address',
        password: 'ValidPassword123!',
        confirmPassword: 'ValidPassword123!',
      });
      expect(invalidEmail.isValid).toBe(false);
      expect(invalidEmail.errors.email).toBe('Please enter a valid email address.');
    });

    it('validates login input fields correctly', () => {
      const valid = validateLoginInput({
        email: 'elena@rainbyte.studio',
        password: 'AnyPassword123',
      });
      expect(valid.isValid).toBe(true);

      const missingPwd = validateLoginInput({
        email: 'elena@rainbyte.studio',
        password: '',
      });
      expect(missingPwd.isValid).toBe(false);
      expect(missingPwd.errors.password).toBe('Please enter your password.');

      const invalidEmail = validateLoginInput({
        email: 'bad-email',
        password: 'SomePassword123',
      });
      expect(invalidEmail.isValid).toBe(false);
      expect(invalidEmail.errors.email).toBe('Please enter a valid email address.');
    });

    it('validates password reset input fields correctly', () => {
      expect(validatePasswordResetInput('valid@studio.com').isValid).toBe(true);
      expect(validatePasswordResetInput('').isValid).toBe(false);
      expect(validatePasswordResetInput('invalid-email').isValid).toBe(false);
    });

    it('sanitizes Firebase Authentication errors securely without leaks', () => {
      expect(
        sanitizeFirebaseAuthErrorMessage({ code: 'auth/email-already-in-use' })
      ).toContain('already exists');

      // Invalid credentials, wrong password, or user not found must map to same generic message to prevent email enumeration
      const invalidCredMsg = sanitizeFirebaseAuthErrorMessage({ code: 'auth/invalid-credential' });
      const userNotFoundMsg = sanitizeFirebaseAuthErrorMessage({ code: 'auth/user-not-found' });
      const wrongPasswordMsg = sanitizeFirebaseAuthErrorMessage({ code: 'auth/wrong-password' });

      expect(invalidCredMsg).toBe('Invalid email address or password. Please check your credentials and try again.');
      expect(userNotFoundMsg).toBe(invalidCredMsg);
      expect(wrongPasswordMsg).toBe(invalidCredMsg);

      expect(
        sanitizeFirebaseAuthErrorMessage({ code: 'auth/too-many-requests' })
      ).toContain('temporarily disabled due to many failed login attempts');

      expect(
        sanitizeFirebaseAuthErrorMessage({ code: 'auth/user-disabled' })
      ).toContain('This account has been disabled');

      expect(
        sanitizeFirebaseAuthErrorMessage({ code: 'auth/credential-already-in-use' })
      ).toContain('already linked with another Yillee account');

      expect(
        sanitizeFirebaseAuthErrorMessage({ code: 'auth/account-exists-with-different-credential' })
      ).toContain('An account already exists with this email using a different sign-in method');

      expect(
        sanitizeFirebaseAuthErrorMessage({ code: 'auth/popup-closed-by-user' })
      ).toBe('Sign-in was cancelled before completion.');
    });

    it('enforces email_verification_required in resolvePostSignInAccessState', () => {
      // When emailVerified is explicitly false, routing MUST halt at email_verification_required
      const unverifiedOutcome = resolvePostSignInAccessState({
        workspaceLoading: false,
        clientMembershipLoading: false,
        studioMembershipsCount: 1,
        activeClientMembershipsCount: 0,
        emailVerified: false,
      });
      expect(unverifiedOutcome).toBe('email_verification_required');

      // When emailVerified is true, verified studio users advance to studio workspace
      const verifiedStudioOutcome = resolvePostSignInAccessState({
        workspaceLoading: false,
        clientMembershipLoading: false,
        studioMembershipsCount: 1,
        activeClientMembershipsCount: 0,
        emailVerified: true,
      });
      expect(verifiedStudioOutcome).toBe('studio_workspace');

      // When emailVerified is true, verified client portal users advance to client portal
      const verifiedClientOutcome = resolvePostSignInAccessState({
        workspaceLoading: false,
        clientMembershipLoading: false,
        studioMembershipsCount: 0,
        activeClientMembershipsCount: 1,
        emailVerified: true,
      });
      expect(verifiedClientOutcome).toBe('client_portal');

      // When verified but 0 memberships and no invite, advances to early access pending
      const earlyAccessOutcome = resolvePostSignInAccessState({
        workspaceLoading: false,
        clientMembershipLoading: false,
        studioMembershipsCount: 0,
        activeClientMembershipsCount: 0,
        emailVerified: true,
      });
      expect(earlyAccessOutcome).toBe('early_access_pending');
    });

    it('directs verified users with 0 memberships to onboarding_required when requireOnboarding is true', () => {
      const outcome = resolvePostSignInAccessState({
        workspaceLoading: false,
        clientMembershipLoading: false,
        studioMembershipsCount: 0,
        activeClientMembershipsCount: 0,
        emailVerified: true,
        requireOnboarding: true,
      });
      expect(outcome).toBe('onboarding_required');

      // Still enforces email_verification_required first if unverified
      const unverifiedOutcome = resolvePostSignInAccessState({
        workspaceLoading: false,
        clientMembershipLoading: false,
        studioMembershipsCount: 0,
        activeClientMembershipsCount: 0,
        emailVerified: false,
        requireOnboarding: true,
      });
      expect(unverifiedOutcome).toBe('email_verification_required');
    });
  });

  describe('Workspace Name Validation & Idempotency', () => {
    it('validates workspace names correctly (client and server)', () => {
      // Empty or non-string
      expect(validateWorkspaceName('').valid).toBe(false);
      expect(validateWorkspaceName('   ').valid).toBe(false);
      expect(validateWorkspaceName(null).valid).toBe(false);
      expect(validateWorkspaceName('A').valid).toBe(false); // min 2 chars

      // Valid names
      expect(validateWorkspaceName('Acme Studio').valid).toBe(true);
      expect(validateWorkspaceName('Vanguard Interactive Ltd.').valid).toBe(true);

      // Exceeding 120 chars
      const longName = 'A'.repeat(121);
      expect(validateWorkspaceName(longName).valid).toBe(false);

      // Server validation helper
      expect(validateWorkspaceNameString(' Studio Alpha ').valid).toBe(true);
      expect(validateWorkspaceNameString(' Studio Alpha ').cleanName).toBe('Studio Alpha');
      expect(validateWorkspaceNameString('').valid).toBe(false);
    });

    it('computes deterministic workspace IDs for duplicate prevention', () => {
      const callerUid = 'user_abc_123';
      const requestId = 'client_req_001';

      const wsId1 = computeDeterministicWorkspaceId(callerUid, requestId);
      const wsId2 = computeDeterministicWorkspaceId(callerUid, requestId);
      expect(wsId1).toBe(wsId2);
      expect(wsId1.startsWith('ws_')).toBe(true);

      // Different request ID yields different workspace ID
      const wsId3 = computeDeterministicWorkspaceId(callerUid, 'client_req_002');
      expect(wsId1).not.toBe(wsId3);

      // Different user with same request ID yields different workspace ID
      const wsId4 = computeDeterministicWorkspaceId('other_user_456', requestId);
      expect(wsId1).not.toBe(wsId4);
    });
  });

  describe('Invitation Input Parsing', () => {
    it('parses Client Portal URLs and tokens correctly', () => {
      const token = 'a'.repeat(64);
      const url = `https://app.yillee.com/?portal_invite=ws_test.inv_123.${token}`;
      const parsedUrl = parseInvitationInput(url);
      expect(parsedUrl.type).toBe('portal');
      if (parsedUrl.type === 'portal') {
        expect(parsedUrl.workspaceId).toBe('ws_test');
        expect(parsedUrl.invitationId).toBe('inv_123');
        expect(parsedUrl.rawToken).toBe(token);
      }

      // Dot notation directly
      const parsedDirect = parseInvitationInput(`ws_test.inv_123.${token}`);
      expect(parsedDirect.type).toBe('portal');
    });

    it('parses Studio Invitation URLs and tokens correctly', () => {
      const token = 'b'.repeat(64);
      const url = `https://app.yillee.com/?studio_invite=inv_studio_999.${token}`;
      const parsedUrl = parseInvitationInput(url);
      expect(parsedUrl.type).toBe('studio');
      if (parsedUrl.type === 'studio') {
        expect(parsedUrl.invitationId).toBe('inv_studio_999');
        expect(parsedUrl.rawToken).toBe(token);
      }

      // Dot notation directly
      const parsedDirect = parseInvitationInput(`inv_studio_999.${token}`);
      expect(parsedDirect.type).toBe('studio');
    });

    it('rejects invalid or empty inputs with user-facing error messages', () => {
      expect(parseInvitationInput('').type).toBe('invalid');
      expect(parseInvitationInput('not-a-token').type).toBe('invalid');
      expect(parseInvitationInput('short.token').type).toBe('invalid');
    });
  });

  describe('20. Notification Center v1.0 — Domain Logic, Deduplication, Recipient Isolation & Safe Navigation', () => {
    const nowISO = '2026-11-09T10:00:00.000Z';

    it('20.1 creates deterministic idempotent notifications and maps categories accurately', () => {
      const n1 = buildPortalNotificationRecord({
        workspaceId: 'ws_alpha',
        recipientScope: 'studio',
        clientId: 'cli_1',
        dedupeKey: 'support_request:req_100:created',
        eventType: 'request.created',
        title: 'New Support Request · SR-001',
        summary: 'Client submitted SR-001.',
        entityType: 'support_request',
        entityId: 'req_100',
        actorUid: 'u_client_1',
        actorName: 'Elena Client',
        nowISO,
      });

      const n2 = buildPortalNotificationRecord({
        workspaceId: 'ws_alpha',
        recipientScope: 'studio',
        clientId: 'cli_1',
        dedupeKey: 'support_request:req_100:created',
        eventType: 'request.created',
        title: 'New Support Request · SR-001',
        summary: 'Client submitted SR-001.',
        entityType: 'support_request',
        entityId: 'req_100',
        actorUid: 'u_client_1',
        actorName: 'Elena Client',
        nowISO,
      });

      // Deterministic ID prevents duplicate creation on retry
      expect(n1.id).toBe(n2.id);
      expect(n1.id).toBe(
        computeDeterministicNotificationId('ws_alpha', 'support_request:req_100:created')
      );
      expect(n1.category).toBe('requests');
      expect(n1.sourceEventId).toBe('support_request:req_100:created');
      expect(n1.read).toBe(false);
      expect(n1.actionUrl).toBe('#requests');

      // Different workspace with same dedupeKey produces a distinct notification ID
      const nOtherWs = buildPortalNotificationRecord({
        workspaceId: 'ws_beta',
        recipientScope: 'studio',
        clientId: 'cli_1',
        dedupeKey: 'support_request:req_100:created',
        eventType: 'request.created',
        title: 'New Support Request · SR-001',
        nowISO,
      });
      expect(nOtherWs.id).not.toBe(n1.id);

      // Category inference across all module event types
      expect(
        resolveNotificationCategory({
          eventType: 'change_request.proposal_published',
          entityType: 'change_request',
        })
      ).toBe('change_requests');
      expect(
        resolveNotificationCategory({
          eventType: 'quote.awaiting_decision',
          entityType: 'quote',
        })
      ).toBe('quotes');
      expect(
        resolveNotificationCategory({
          eventType: 'project.status_changed',
          entityType: 'project',
        })
      ).toBe('projects');
      expect(
        resolveNotificationCategory({
          eventType: 'task.assigned',
          entityType: 'task',
        })
      ).toBe('tasks');
      expect(
        resolveNotificationCategory({
          eventType: 'service.renewal_upcoming',
          entityType: 'service',
        })
      ).toBe('services');
      expect(
        resolveNotificationCategory({
          eventType: 'billing.payment_recorded',
          entityType: 'payment',
        })
      ).toBe('billing');
      expect(
        resolveNotificationCategory({
          eventType: 'workspace.role_changed',
          entityType: 'member',
        })
      ).toBe('workspace');
    });

    it('20.2 suppresses self-notifications for personal user-targeted events', () => {
      expect(
        shouldSuppressSelfNotification({
          recipientScope: 'user',
          targetUserUid: 'u_member_1',
          actorUid: 'u_member_1',
        })
      ).toBe(true);

      expect(
        shouldSuppressSelfNotification({
          recipientScope: 'user',
          targetUserUid: 'u_member_2',
          actorUid: 'u_member_1',
        })
      ).toBe(false);

      expect(
        shouldSuppressSelfNotification({
          recipientScope: 'studio',
          actorUid: 'u_member_1',
        })
      ).toBe(false);
    });

    it('20.3 strictly isolates notifications by workspace, surface, recipient user, and Client Portal role', () => {
      const studioBroadcast = buildPortalNotificationRecord({
        workspaceId: 'ws_1',
        recipientScope: 'studio',
        clientId: 'cli_1',
        dedupeKey: 'studio_broadcast_1',
        eventType: 'request.created',
        title: 'Studio Broadcast',
        nowISO: '2026-11-09T10:01:00.000Z',
      });

      const personalForMemberA = buildPortalNotificationRecord({
        workspaceId: 'ws_1',
        recipientScope: 'user',
        targetUserUid: 'u_member_a',
        clientId: 'cli_1',
        dedupeKey: 'task_assign_a',
        eventType: 'task.assigned',
        title: 'Task for Member A',
        nowISO: '2026-11-09T10:02:00.000Z',
      });

      const personalForMemberB = buildPortalNotificationRecord({
        workspaceId: 'ws_1',
        recipientScope: 'user',
        targetUserUid: 'u_member_b',
        clientId: 'cli_1',
        dedupeKey: 'task_assign_b',
        eventType: 'task.assigned',
        title: 'Task for Member B',
        nowISO: '2026-11-09T10:03:00.000Z',
      });

      const clientAllNotif = buildPortalNotificationRecord({
        workspaceId: 'ws_1',
        recipientScope: 'client',
        clientId: 'cli_1',
        targetClientRole: 'all',
        dedupeKey: 'client_req_reply_1',
        eventType: 'request.public_reply',
        title: 'Reply on SR-001',
        nowISO: '2026-11-09T10:04:00.000Z',
      });

      const clientAdminOnlyNotif = buildPortalNotificationRecord({
        workspaceId: 'ws_1',
        recipientScope: 'client',
        clientId: 'cli_1',
        targetClientRole: 'client_admin',
        dedupeKey: 'client_quote_sent_1',
        eventType: 'quote.awaiting_decision',
        title: 'Quote Q-2026-001 Ready',
        nowISO: '2026-11-09T10:05:00.000Z',
      });

      const otherClientNotif = buildPortalNotificationRecord({
        workspaceId: 'ws_1',
        recipientScope: 'client',
        clientId: 'cli_2',
        targetClientRole: 'all',
        dedupeKey: 'other_client_1',
        eventType: 'request.public_reply',
        title: 'Other Client Reply',
        nowISO: '2026-11-09T10:06:00.000Z',
      });

      const crossWorkspaceNotif = buildPortalNotificationRecord({
        workspaceId: 'ws_2',
        recipientScope: 'studio',
        clientId: 'cli_9',
        dedupeKey: 'ws_2_studio',
        eventType: 'request.created',
        title: 'Foreign Workspace Alert',
        nowISO: '2026-11-09T10:07:00.000Z',
      });

      const pool = [
        studioBroadcast,
        personalForMemberA,
        personalForMemberB,
        clientAllNotif,
        clientAdminOnlyNotif,
        otherClientNotif,
        crossWorkspaceNotif,
      ];

      // 1. Studio Member A sees studioBroadcast + personalForMemberA ONLY (newest first)
      const memberAView = filterNotificationsForRecipient({
        notifications: pool,
        surface: 'studio',
        userUid: 'u_member_a',
        workspaceId: 'ws_1',
        isStudioMember: true,
      });
      expect(memberAView.map((n) => n.id)).toEqual([personalForMemberA.id, studioBroadcast.id]);

      // 2. Studio Member B sees studioBroadcast + personalForMemberB ONLY
      const memberBView = filterNotificationsForRecipient({
        notifications: pool,
        surface: 'studio',
        userUid: 'u_member_b',
        workspaceId: 'ws_1',
        isStudioMember: true,
      });
      expect(memberBView.map((n) => n.id)).toEqual([personalForMemberB.id, studioBroadcast.id]);

      // 3. Client Admin for cli_1 sees clientAdminOnlyNotif + clientAllNotif ONLY (never studio, personal, or cli_2)
      const clientAdminView = filterNotificationsForRecipient({
        notifications: pool,
        surface: 'client_portal',
        userUid: 'u_client_admin_1',
        workspaceId: 'ws_1',
        clientMembership: {
          clientId: 'cli_1',
          role: 'client_admin',
          status: 'active',
        },
      });
      expect(clientAdminView.map((n) => n.id)).toEqual([
        clientAdminOnlyNotif.id,
        clientAllNotif.id,
      ]);

      // 4. Client Member for cli_1 sees clientAllNotif ONLY (commercial/billing client_admin notifications hidden)
      const clientMemberView = filterNotificationsForRecipient({
        notifications: pool,
        surface: 'client_portal',
        userUid: 'u_client_member_1',
        workspaceId: 'ws_1',
        clientMembership: {
          clientId: 'cli_1',
          role: 'client_member',
          status: 'active',
        },
      });
      expect(clientMemberView.map((n) => n.id)).toEqual([clientAllNotif.id]);

      // 5. Revoked client membership sees 0 notifications
      const revokedClientView = filterNotificationsForRecipient({
        notifications: pool,
        surface: 'client_portal',
        userUid: 'u_client_admin_1',
        workspaceId: 'ws_1',
        clientMembership: {
          clientId: 'cli_1',
          role: 'client_admin',
          status: 'revoked',
        },
      });
      expect(revokedClientView).toHaveLength(0);
    });

    it('20.4 computes unread counts and tracks per-user read state accurately', () => {
      const n1 = buildPortalNotificationRecord({
        workspaceId: 'ws_1',
        recipientScope: 'studio',
        clientId: 'cli_1',
        dedupeKey: 'n1',
        eventType: 'request.created',
        title: 'Alert 1',
        nowISO,
      });
      const n2 = buildPortalNotificationRecord({
        workspaceId: 'ws_1',
        recipientScope: 'user',
        targetUserUid: 'u_1',
        clientId: 'cli_1',
        dedupeKey: 'n2',
        eventType: 'task.assigned',
        title: 'Alert 2',
        nowISO,
      });

      expect(computeUnreadNotificationCount([n1, n2], 'u_1')).toBe(2);

      // Mark n1 read by u_1 via readByUids
      const n1ReadByU1 = { ...n1, read: true, readByUids: ['u_1'] };
      expect(isNotificationUnreadForUser(n1ReadByU1, 'u_1')).toBe(false);
      // Another studio member u_2 has not added their UID to readByUids on broadcast n1
      expect(isNotificationUnreadForUser(n1ReadByU1, 'u_2')).toBe(true);
      expect(computeUnreadNotificationCount([n1ReadByU1, n2], 'u_1')).toBe(1);

      // Relative time formatting
      const baseMs = Date.parse('2026-11-09T12:00:00.000Z');
      expect(formatNotificationRelativeTime('2026-11-09T11:59:40.000Z', baseMs)).toBe('Just now');
      expect(formatNotificationRelativeTime('2026-11-09T11:45:00.000Z', baseMs)).toBe('15m ago');
      expect(formatNotificationRelativeTime('2026-11-09T09:00:00.000Z', baseMs)).toBe('3h ago');
      expect(formatNotificationRelativeTime('2026-11-08T10:00:00.000Z', baseMs)).toBe('Yesterday');
    });

    it('20.5 validates notification navigation, workspace switching, role permissions, and deleted records', () => {
      const studioMemberships = [
        {
          userId: 'u_studio_1',
          workspaceId: 'ws_1',
          workspaceName: 'Workspace 1',
          email: 'studio@example.com',
          displayName: 'Studio User',
          role: 'owner' as const,
          addedBy: 'u_studio_1',
          createdAt: nowISO,
          updatedAt: nowISO,
        },
        {
          userId: 'u_studio_1',
          workspaceId: 'ws_2',
          workspaceName: 'Workspace 2',
          email: 'studio@example.com',
          displayName: 'Studio User',
          role: 'member' as const,
          addedBy: 'u_studio_1',
          createdAt: nowISO,
          updatedAt: nowISO,
        },
      ];

      const ws2QuoteNotif = buildPortalNotificationRecord({
        workspaceId: 'ws_2',
        recipientScope: 'studio',
        clientId: 'cli_2',
        dedupeKey: 'q_decision_ws2',
        eventType: 'quote.client_decision',
        title: 'Quote Accepted in WS 2',
        entityType: 'quote',
        entityId: 'quo_200',
        nowISO,
      });

      // 1. Authorized studio navigation across workspaces triggers workspace switch
      const crossWsRes = validateAndResolveNotificationNavigation({
        notification: ws2QuoteNotif,
        userUid: 'u_studio_1',
        emailVerified: true,
        activeSurface: 'studio',
        activeWorkspaceId: 'ws_1',
        studioMemberships,
        clientMemberships: [],
      });
      expect(crossWsRes.allowed).toBe(true);
      expect(crossWsRes.requiresWorkspaceSwitch).toBe('ws_2');
      expect(crossWsRes.targetSection).toBe('quotes');
      expect(crossWsRes.targetEntityId).toBe('quo_200');

      // 2. Deleted target record returns graceful entity_not_found resolution
      const ws1DeletedTaskNotif = buildPortalNotificationRecord({
        workspaceId: 'ws_1',
        recipientScope: 'user',
        targetUserUid: 'u_studio_1',
        clientId: 'cli_1',
        dedupeKey: 'task_del_1',
        eventType: 'task.assigned',
        title: 'Deleted Task',
        entityType: 'task',
        entityId: 'tsk_deleted_999',
        nowISO,
      });
      const deletedRes = validateAndResolveNotificationNavigation({
        notification: ws1DeletedTaskNotif,
        userUid: 'u_studio_1',
        emailVerified: true,
        activeSurface: 'studio',
        activeWorkspaceId: 'ws_1',
        studioMemberships,
        clientMemberships: [],
        entityExists: () => false,
      });
      expect(deletedRes.allowed).toBe(false);
      expect(deletedRes.errorReason).toBe('entity_not_found');

      // 3. Unauthorized workspace rejected
      const foreignWsNotif = buildPortalNotificationRecord({
        workspaceId: 'ws_999',
        recipientScope: 'studio',
        clientId: 'cli_999',
        dedupeKey: 'foreign_1',
        eventType: 'request.created',
        title: 'Foreign Request',
        nowISO,
      });
      const unauthorizedWsRes = validateAndResolveNotificationNavigation({
        notification: foreignWsNotif,
        userUid: 'u_studio_1',
        emailVerified: true,
        activeSurface: 'studio',
        activeWorkspaceId: 'ws_1',
        studioMemberships,
        clientMemberships: [],
      });
      expect(unauthorizedWsRes.allowed).toBe(false);
      expect(unauthorizedWsRes.errorReason).toBe('unauthorized_workspace');

      // 4. Client Member blocked from navigating to Client Admin billing notification
      const billingNotif = buildPortalNotificationRecord({
        workspaceId: 'ws_1',
        recipientScope: 'client',
        clientId: 'cli_1',
        targetClientRole: 'client_admin',
        dedupeKey: 'charge_1',
        eventType: 'billing.charge_issued',
        title: 'New Charge',
        entityType: 'charge',
        entityId: 'chg_1',
        nowISO,
      });
      const clientMemberBillingRes = validateAndResolveNotificationNavigation({
        notification: billingNotif,
        userUid: 'u_client_member',
        emailVerified: true,
        activeSurface: 'client_portal',
        activeWorkspaceId: 'ws_1',
        studioMemberships: [],
        clientMemberships: [
          {
            id: 'ws_1_cli_1_u_client_member',
            workspaceId: 'ws_1',
            workspaceName: 'Workspace 1',
            clientId: 'cli_1',
            clientName: 'Client 1',
            userId: 'u_client_member',
            email: 'member@client.com',
            displayName: 'Client Member',
            role: 'client_member',
            status: 'active',
            invitationId: 'inv_1',
            invitedBy: 'u_studio_1',
            createdAt: nowISO,
            updatedAt: nowISO,
          },
        ],
      });
      expect(clientMemberBillingRes.allowed).toBe(false);
      expect(clientMemberBillingRes.errorReason).toBe('unauthorized_role');
    });

    it('20.6 builds deterministic service renewal upcoming hook notifications', () => {
      const mockService: Service = {
        id: 'srv_hosting_1',
        workspaceId: 'ws_1',
        clientId: 'cli_1',
        websiteId: 'web_1',
        name: 'Managed Cloud Hosting',
        category: 'hosting',
        billingType: 'recurring',
        billingInterval: 'annual',
        sellingPriceMinor: 36000,
        directCostMinor: 12000,
        currency: 'EUR',
        startDate: '2025-11-20',
        coverageStartDate: '2025-11-20',
        coverageEndDate: '2026-11-20',
        nextRenewalDate: '2026-11-20',
        paymentDueDate: '2026-11-20',
        provider: 'AWS',
        providerRenewalDate: '2026-11-20',
        providerAutoRenew: true,
        status: 'active',
        notes: '',
        isDemo: false,
        createdBy: 'u_1',
        createdAt: nowISO,
        updatedAt: nowISO,
      };

      const hookNotif1 = buildServiceRenewalUpcomingNotificationHook({
        service: mockService,
        clientName: 'Kallisto Studio',
        daysUntilRenewal: 11,
        recipientScope: 'studio',
        nowISO,
      });
      const hookNotif2 = buildServiceRenewalUpcomingNotificationHook({
        service: mockService,
        clientName: 'Kallisto Studio',
        daysUntilRenewal: 10,
        recipientScope: 'studio',
        nowISO,
      });

      expect(hookNotif1.id).toBe(hookNotif2.id);
      expect(hookNotif1.category).toBe('services');
      expect(hookNotif1.eventType).toBe('service.renewal_upcoming');
    });
  });

  // 21. Authentication & Studio Team Member Invitation System Finalization
  describe('21. Authentication & Studio Team Member Invitation System Finalization', () => {
    const rawToken = 'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90';

    it('21.1 builds and parses Studio Team Member invitation URLs and raw codes without colliding with portal or studio-owner invites', () => {
      const url = buildWorkspaceMemberInvitationUrl(
        'https://app.yillee.com',
        'ws_rainbyte',
        'minv_1001',
        rawToken
      );
      expect(url).toBe(
        `https://app.yillee.com/?member_invite=${encodeURIComponent(`ws_rainbyte.minv_1001.${rawToken}`)}`
      );

      // Parse from query string
      const parsedFromSearch = parseWorkspaceMemberInvitationTokenFromLocation(
        `?member_invite=ws_rainbyte.minv_1001.${rawToken}`,
        ''
      );
      expect(parsedFromSearch).toEqual({
        workspaceId: 'ws_rainbyte',
        invitationId: 'minv_1001',
        rawToken,
      });

      // Parse from hash
      const parsedFromHash = parseWorkspaceMemberInvitationTokenFromLocation(
        '',
        `#/?member_invite=ws_rainbyte.minv_1001.${rawToken}`
      );
      expect(parsedFromHash).toEqual({
        workspaceId: 'ws_rainbyte',
        invitationId: 'minv_1001',
        rawToken,
      });

      // Unified parseInvitationInput distinguishes member vs portal vs studio
      expect(parseInvitationInput(url)).toEqual({
        type: 'member',
        workspaceId: 'ws_rainbyte',
        invitationId: 'minv_1001',
        rawToken,
      });
      expect(parseInvitationInput(`ws_rainbyte.minv_1001.${rawToken}`)).toEqual({
        type: 'member',
        workspaceId: 'ws_rainbyte',
        invitationId: 'minv_1001',
        rawToken,
      });
      expect(parseInvitationInput(`ws_rainbyte.cinv_2002.${rawToken}`).type).toBe('portal');
      expect(parseInvitationInput(`sinv_3003.${rawToken}`).type).toBe('studio');
      expect(parseInvitationInput('not-a-valid-invite').type).toBe('invalid');
    });

    it('21.2 validates Studio Team Member invitation input (email, role, optional fullName)', () => {
      const validMember = validateWorkspaceMemberInvitationInput({
        email: '  Colleague@Rainbyte.Studio ',
        role: 'member',
        fullName: '  Eleni Papadopoulou ',
      });
      expect(validMember).toEqual({
        valid: true,
        normalizedEmail: 'colleague@rainbyte.studio',
        normalizedFullName: 'Eleni Papadopoulou',
        role: 'member',
      });

      const validOwner = validateWorkspaceMemberInvitationInput({
        email: 'partner@rainbyte.studio',
        role: 'owner',
      });
      expect(validOwner.valid).toBe(true);
      expect(validOwner.role).toBe('owner');

      const invalidEmail = validateWorkspaceMemberInvitationInput({
        email: 'invalid-email',
        role: 'member',
      });
      expect(invalidEmail.valid).toBe(false);

      const invalidRole = validateWorkspaceMemberInvitationInput({
        email: 'colleague@rainbyte.studio',
        role: 'superadmin' as any,
      });
      expect(invalidRole.valid).toBe(false);
    });

    it('21.3 routes authenticated verified users with a pending member invitation to pending_member_invitation', () => {
      // Unverified user with pending member invite is still gated by email_verification_required first
      expect(
        resolvePostSignInAccessState({
          workspaceLoading: false,
          clientMembershipLoading: false,
          studioMembershipsCount: 0,
          activeClientMembershipsCount: 0,
          revokedClientMembershipsCount: 0,
          hasPendingMemberInvite: true,
          emailVerified: false,
          requireOnboarding: true,
        })
      ).toBe('email_verification_required');

      // Verified user with pending member invite routes to pending_member_invitation before onboarding
      expect(
        resolvePostSignInAccessState({
          workspaceLoading: false,
          clientMembershipLoading: false,
          studioMembershipsCount: 0,
          activeClientMembershipsCount: 0,
          revokedClientMembershipsCount: 0,
          hasPendingMemberInvite: true,
          emailVerified: true,
          requireOnboarding: true,
        })
      ).toBe('pending_member_invitation');
    });

    it('21.4 classifies Firebase email verification action errors and builds safe ActionCodeSettings', () => {
      expect(classifyEmailActionError({ code: 'auth/expired-action-code' })).toContain('expired');
      expect(classifyEmailActionError({ code: 'auth/invalid-action-code' })).toContain(
        'invalid or has already been used'
      );
      expect(classifyEmailActionError({ code: 'auth/user-disabled' })).toContain('disabled');

      expect(buildSafeActionCodeSettings('https://app.yillee.com')).toEqual({
        url: 'https://app.yillee.com',
        handleCodeInApp: false,
      });
      expect(buildSafeActionCodeSettings('javascript:alert(1)')).toBeUndefined();
    });

    it('21.5 uses auth-provider-neutral sign-in wording across client invitation redemption validation', () => {
      const sampleInv: ClientInvitation = {
        id: 'cinv_1',
        workspaceId: 'ws_1',
        workspaceName: 'Rainbyte Studio',
        clientId: 'cli_1',
        clientName: 'Kallisto',
        email: 'client@kallisto.gr',
        role: 'client_admin',
        tokenHash: hashInvitationTokenSync(rawToken),
        status: 'pending',
        expiresAt: '2026-12-01T00:00:00.000Z',
        invitedByUid: 'u_1',
        invitedByName: 'Nikos',
        createdAt: '2026-11-01T00:00:00.000Z',
        updatedAt: '2026-11-01T00:00:00.000Z',
      };
      const unauthCheck = validateClientInvitationRedemption({
        invitation: sampleInv,
        rawToken,
        authenticatedUid: '',
        authenticatedEmail: '',
        authenticatedDisplayName: '',
        emailVerified: false,
        referenceDateISO: '2026-11-09',
        nowISO: '2026-11-09T12:00:00.000Z',
      });
      expect(unauthCheck.valid).toBe(false);
      expect(unauthCheck.error).toBe(
        'Sign in to your Yillee account before accepting this invitation.'
      );
      expect(unauthCheck.error).not.toContain('Google');
    });
  });

  // 22. Notification Center v2.0 — Preferences, Priority Levels, Action Required & Smart Grouping
  describe('22. Notification Center v2.0 — Preferences, Priority Levels, Action Required & Smart Grouping', () => {
    const nowISO = '2026-11-09T12:00:00.000Z';

    it('22.1 Notification Preferences (Scenarios 1–7): default preferences, workspace scoping, category suppression/restoration, historical preservation, and essential alert protection', () => {
      // Scenario 1: Default preferences apply when no saved preferences exist
      const resolvedDefault = resolveEffectiveNotificationPreferences({
        preferences: null,
        workspaceId: 'ws_1',
      });
      expect(resolvedDefault).toEqual(DEFAULT_NOTIFICATION_CATEGORY_PREFERENCES);
      for (const cat of ALL_NOTIFICATION_CATEGORIES) {
        expect(resolvedDefault[cat]).toBe(true);
      }

      // Scenario 2 & 5: Saving and loading user preferences with strict workspace isolation
      const initialPrefs = createDefaultUserNotificationPreferences('2026-11-09T10:00:00.000Z');
      const ws1DisabledBilling = updateNotificationPreferenceState({
        current: initialPrefs,
        category: 'billing',
        enabled: false,
        workspaceId: 'ws_1',
        scope: 'workspace',
        nowISO: '2026-11-09T11:00:00.000Z',
      });

      const effectiveWs1 = resolveEffectiveNotificationPreferences({
        preferences: ws1DisabledBilling,
        workspaceId: 'ws_1',
      });
      const effectiveWs2 = resolveEffectiveNotificationPreferences({
        preferences: ws1DisabledBilling,
        workspaceId: 'ws_2',
      });
      expect(effectiveWs1.billing).toBe(false);
      expect(effectiveWs1.requests).toBe(true);
      // Workspace 2 remains unaffected by Workspace 1 override
      expect(effectiveWs2.billing).toBe(true);

      // Updating a global preference operates independently and never overwrites explicit workspace overrides
      const globalMutedTasksWithWs1BillingOverride = updateNotificationPreferenceState({
        current: ws1DisabledBilling,
        category: 'tasks',
        enabled: false,
        workspaceId: 'ws_1',
        scope: 'global',
        nowISO: '2026-11-09T11:05:00.000Z',
      });
      const globalOnlyView = resolveEffectiveNotificationPreferences({
        preferences: globalMutedTasksWithWs1BillingOverride,
      });
      const ws1EffectiveView = resolveEffectiveNotificationPreferences({
        preferences: globalMutedTasksWithWs1BillingOverride,
        workspaceId: 'ws_1',
      });
      expect(globalOnlyView.billing).toBe(true);
      expect(globalOnlyView.tasks).toBe(false);
      expect(ws1EffectiveView.billing).toBe(false);
      expect(ws1EffectiveView.tasks).toBe(false);

      // Scenario 3 & 4: Disabling a category suppresses optional notifications; enabling restores delivery
      expect(
        shouldDeliverNotificationForPreferences({
          notification: {
            category: 'billing',
            eventType: 'billing.charge_issued',
            entityType: 'charge',
            createdAt: '2026-11-09T11:15:00.000Z',
          },
          effectivePreferences: effectiveWs1,
        })
      ).toBe(false);

      const ws1ReEnabledBilling = updateNotificationPreferenceState({
        current: ws1DisabledBilling,
        category: 'billing',
        enabled: true,
        workspaceId: 'ws_1',
        scope: 'workspace',
        nowISO: '2026-11-09T11:30:00.000Z',
      });
      expect(
        shouldDeliverNotificationForPreferences({
          notification: {
            category: 'billing',
            eventType: 'billing.charge_issued',
            entityType: 'charge',
            createdAt: '2026-11-09T11:45:00.000Z',
          },
          effectivePreferences: resolveEffectiveNotificationPreferences({
            preferences: ws1ReEnabledBilling,
            workspaceId: 'ws_1',
          }),
        })
      ).toBe(true);

      // Scenario 6: Historical notifications created before preferenceUpdatedAt remain intact when preferences change
      const historicalBillingNotif = buildPortalNotificationRecord({
        workspaceId: 'ws_1',
        recipientScope: 'studio',
        clientId: 'cli_1',
        eventType: 'billing.charge_issued',
        title: 'Historical Charge',
        entityType: 'charge',
        entityId: 'chg_hist_1',
        dedupeKey: 'notif_hist_billing',
        nowISO: '2026-11-09T09:00:00.000Z', // Before 11:00:00Z preference update
      });
      const futureBillingNotif = buildPortalNotificationRecord({
        workspaceId: 'ws_1',
        recipientScope: 'studio',
        clientId: 'cli_1',
        eventType: 'billing.charge_issued',
        title: 'New Charge After Opt-Out',
        entityType: 'charge',
        entityId: 'chg_future_1',
        dedupeKey: 'notif_future_billing',
        nowISO: '2026-11-09T11:15:00.000Z', // After 11:00:00Z preference update
      });

      const filteredWithHistory = filterNotificationsForRecipient({
        notifications: [historicalBillingNotif, futureBillingNotif],
        surface: 'studio',
        userUid: 'u_studio_1',
        workspaceId: 'ws_1',
        isStudioMember: true,
        effectivePreferences: effectiveWs1,
        preferenceUpdatedAt: ws1DisabledBilling.updatedAt,
      });
      expect(filteredWithHistory.map((n) => n.id)).toEqual([historicalBillingNotif.id]);

      // Scenario 7: Security/essential notifications cannot be suppressed even if workspace category is disabled
      const ws1DisabledWorkspaceCat = updateNotificationPreferenceState({
        current: initialPrefs,
        category: 'workspace',
        enabled: false,
        workspaceId: 'ws_1',
        scope: 'workspace',
        nowISO: '2026-11-09T11:00:00.000Z',
      });
      const effectiveWs1NoWorkspace = resolveEffectiveNotificationPreferences({
        preferences: ws1DisabledWorkspaceCat,
        workspaceId: 'ws_1',
      });
      expect(effectiveWs1NoWorkspace.workspace).toBe(false);
      expect(isEssentialNotificationEvent('workspace.role_changed')).toBe(true);
      expect(isEssentialNotificationEvent('workspace.member_removed')).toBe(true);
      expect(isEssentialNotificationEvent('client_membership.revoked')).toBe(true);
      expect(
        shouldDeliverNotificationForPreferences({
          notification: {
            category: 'workspace',
            eventType: 'workspace.role_changed',
            entityType: 'workspace',
            createdAt: '2026-11-09T11:30:00.000Z',
          },
          effectivePreferences: effectiveWs1NoWorkspace,
        })
      ).toBe(true);
    });

    it('22.2 Priority Levels (Scenarios 8–12): Important, Normal, and Informational classification, legacy fallback, and independence from Action Required', () => {
      // Scenario 8, 9, 10: Important, Normal, and Informational events receive expected priorities
      expect(resolveNotificationPriority({ eventType: 'request.awaiting_client' })).toBe('important');
      expect(resolveNotificationPriority({ eventType: 'change_request.proposal_published' })).toBe('important');
      expect(resolveNotificationPriority({ eventType: 'quote.awaiting_decision' })).toBe('important');
      expect(resolveNotificationPriority({ eventType: 'quote.client_decision' })).toBe('important');
      expect(resolveNotificationPriority({ eventType: 'billing.charge_issued' })).toBe('important');
      expect(resolveNotificationPriority({ eventType: 'workspace.role_changed' })).toBe('important');

      expect(resolveNotificationPriority({ eventType: 'request.created' })).toBe('normal');
      expect(resolveNotificationPriority({ eventType: 'request.public_reply' })).toBe('normal');
      expect(resolveNotificationPriority({ eventType: 'task.assigned' })).toBe('normal');
      expect(resolveNotificationPriority({ eventType: 'service.renewal_upcoming' })).toBe('normal');

      expect(resolveNotificationPriority({ eventType: 'request.resolved' })).toBe('informational');
      expect(resolveNotificationPriority({ eventType: 'request.closed' })).toBe('informational');
      expect(resolveNotificationPriority({ eventType: 'change_request.completed' })).toBe('informational');
      expect(resolveNotificationPriority({ eventType: 'project.status_changed' })).toBe('informational');
      expect(resolveNotificationPriority({ eventType: 'workspace.member_added' })).toBe('informational');

      // Scenario 11: Unknown or legacy event types fall back safely to 'normal'
      expect(
        resolveNotificationPriority({
          eventType: 'legacy.unknown_event_v1' as any,
        })
      ).toBe('normal');

      // Scenario 12: Priority and Action Required work independently
      // Example A: Important notification that does NOT require action (e.g., workspace.role_changed)
      const roleChangedNotif = buildPortalNotificationRecord({
        workspaceId: 'ws_1',
        recipientScope: 'user',
        clientId: '',
        targetUserUid: 'u_studio_1',
        eventType: 'workspace.role_changed',
        title: 'Workspace Role Updated',
        entityType: 'workspace',
        entityId: 'ws_1',
        nowISO,
      });
      expect(roleChangedNotif.priority).toBe('important');
      expect(roleChangedNotif.actionRequired).toBe(false);

      // Example B: Normal priority notification that DOES require action (e.g., task.assigned)
      const taskAssignedNotif = buildPortalNotificationRecord({
        workspaceId: 'ws_1',
        recipientScope: 'user',
        clientId: '',
        targetUserUid: 'u_studio_1',
        eventType: 'task.assigned',
        title: 'Task Assigned: Prepare wireframe',
        entityType: 'task',
        entityId: 'tsk_1',
        nowISO,
      });
      expect(taskAssignedNotif.priority).toBe('normal');
      expect(taskAssignedNotif.actionRequired).toBe(true);
      expect(taskAssignedNotif.actionLabel).toBe('Open Task');
    });

    it('22.3 Action Required Lifecycle (Scenarios 13–24): live business state synchronization and proof that reading a notification NEVER resolves Action Required', () => {
      const openRequest: SupportRequest = {
        id: 'req_action_1',
        workspaceId: 'ws_1',
        clientId: 'cli_1',
        clientName: 'Kallisto',
        requestNumber: 'REQ-2026-0100',
        category: 'support',
        requestType: 'support',
        subject: 'DNS Configuration Help',
        description: 'Need help updating SPF record',
        assetId: '',
        assetName: '',
        serviceId: '',
        serviceName: '',
        clientUrgency: 'urgent',
        status: 'new',
        createdBy: 'u_client_1',
        createdByName: 'Elena',
        createdByRole: 'client',
        lastReplyAt: '2026-11-09T11:00:00.000Z',
        lastReplyByRole: 'client',
        replyCount: 0,
        createdAt: nowISO,
        updatedAt: nowISO,
      };

      const reqCreatedNotif = buildPortalNotificationRecord({
        workspaceId: 'ws_1',
        recipientScope: 'studio',
        clientId: 'cli_1',
        eventType: 'request.created',
        title: 'New Support Request · DNS Configuration Help',
        entityType: 'support_request',
        entityId: 'req_action_1',
        dedupeKey: 'notif_req_1',
        nowISO,
      });

      const infoCompletedNotif = buildPortalNotificationRecord({
        workspaceId: 'ws_1',
        recipientScope: 'studio',
        clientId: 'cli_1',
        eventType: 'change_request.completed',
        title: 'Change Request Completed',
        entityType: 'change_request',
        entityId: 'cr_done',
        dedupeKey: 'notif_cr_done',
        nowISO,
      });

      // Scenario 13 & 14: Actionable notifications appear in Action Required; non-actionable do not
      expect(reqCreatedNotif.actionRequired).toBe(true);
      expect(infoCompletedNotif.actionRequired).toBe(false);

      // Scenario 15: Reading a notification does NOT resolve Action Required
      const readReqNotif: PortalNotification = {
        ...reqCreatedNotif,
        read: true,
        readAt: nowISO,
        readByUids: ['u_studio_1'],
      };
      const evalWhileReadButOpen = evaluateNotificationActionState(readReqNotif, {
        surface: 'studio',
        supportRequests: [openRequest],
      });
      expect(evalWhileReadButOpen.isActionRequired).toBe(true);
      expect(evalWhileReadButOpen.status).toBe('open');
      expect(evalWhileReadButOpen.actionLabel).toBe('Review Request');

      // Scenario 16: Resolving or closing a request resolves its Action Required state
      const resolvedRequest: SupportRequest = { ...openRequest, status: 'resolved' };
      const evalAfterResolved = evaluateNotificationActionState(readReqNotif, {
        surface: 'studio',
        supportRequests: [resolvedRequest],
      });
      expect(evalAfterResolved.isActionRequired).toBe(false);
      expect(evalAfterResolved.status).toBe('resolved');

      // Scenario 17: Approving or declining a Change Request proposal resolves its Action Required state
      const sentProposalCr: SupportRequest = {
        ...openRequest,
        id: 'cr_1',
        requestType: 'change_request',
        changeWorkflowState: 'awaiting_client_decision',
        status: 'waiting_on_client',
      };
      const crProposalNotif = buildPortalNotificationRecord({
        workspaceId: 'ws_1',
        recipientScope: 'client',
        clientId: 'cli_1',
        targetClientRole: 'client_admin',
        eventType: 'change_request.proposal_published',
        title: 'Change Proposal Ready',
        entityType: 'change_request',
        entityId: 'cr_1',
        dedupeKey: 'notif_cr_prop',
        nowISO,
      });
      const activeClientAdminMembership = {
        clientId: 'cli_1',
        role: 'client_admin' as const,
        status: 'active' as const,
      };
      expect(
        evaluateNotificationActionState(crProposalNotif, {
          surface: 'client_portal',
          clientMembership: activeClientAdminMembership,
          supportRequests: [sentProposalCr],
        }).isActionRequired
      ).toBe(true);

      const approvedCr: SupportRequest = {
        ...sentProposalCr,
        changeWorkflowState: 'approved',
        status: 'in_progress',
      };
      expect(
        evaluateNotificationActionState(crProposalNotif, {
          surface: 'client_portal',
          clientMembership: activeClientAdminMembership,
          supportRequests: [approvedCr],
        })
      ).toMatchObject({ isActionRequired: false, status: 'resolved' });

      // Scenario 18: Accepting, declining, or superseding a quote resolves its Action Required state
      const sentPortalQuote: PortalQuoteProjection = {
        id: 'quo_1',
        workspaceId: 'ws_1',
        clientId: 'cli_1',
        quoteNumber: 'Q-2026-009',
        rootQuoteId: 'quo_1',
        revisionNumber: 1,
        isCurrentRevision: true,
        previousRevisionQuoteId: '',
        supersededByQuoteId: '',
        title: 'Brand Redesign',
        currency: 'EUR',
        issueDate: '2026-11-01',
        validUntilDate: '2026-12-01',
        status: 'sent',
        lineItems: [],
        oneTimeTotalMinor: 100000,
        recurringMonthlyMinor: 0,
        recurringAnnualMinor: 0,
        recurringBiennialMinor: 0,
        annualizedRecurringEstimateMinor: 0,
        scopeAndDeliverables: 'Design',
        exclusions: '',
        paymentTerms: '',
        recurringStartConditions: '',
        taxHandlingStatement: '',
        clientFacingNotes: '',
        issuerSnapshot: null,
        clientSnapshot: null,
        sentAt: nowISO,
        decisionAt: '',
        decisionDate: '',
        decisionBy: '',
        decisionByName: '',
        decisionReference: '',
        isDemo: false,
        updatedBy: 'u_studio_1',
        updatedAt: nowISO,
      };
      const quoteSentNotif = buildPortalNotificationRecord({
        workspaceId: 'ws_1',
        recipientScope: 'client',
        clientId: 'cli_1',
        targetClientRole: 'client_admin',
        eventType: 'quote.awaiting_decision',
        title: 'Quote Sent',
        entityType: 'quote',
        entityId: 'quo_1',
        dedupeKey: 'notif_quo_1',
        nowISO,
      });
      expect(
        evaluateNotificationActionState(quoteSentNotif, {
          surface: 'client_portal',
          clientMembership: activeClientAdminMembership,
          portalQuotes: [sentPortalQuote],
        }).isActionRequired
      ).toBe(true);

      // Accepted quote resolves action
      expect(
        evaluateNotificationActionState(quoteSentNotif, {
          surface: 'client_portal',
          clientMembership: activeClientAdminMembership,
          portalQuotes: [{ ...sentPortalQuote, status: 'accepted' }],
        })
      ).toMatchObject({ isActionRequired: false, status: 'resolved' });

      // Superseded quote resolves action
      expect(
        evaluateNotificationActionState(quoteSentNotif, {
          surface: 'client_portal',
          clientMembership: activeClientAdminMembership,
          portalQuotes: [{ ...sentPortalQuote, isCurrentRevision: false }],
        })
      ).toMatchObject({ isActionRequired: false, status: 'resolved' });

      // Scenario 19: Completing a task resolves its Action Required state
      const openTask: Task = {
        id: 'tsk_1',
        workspaceId: 'ws_1',
        title: 'Launch checklist',
        description: '',
        status: 'todo',
        priority: 'high',
        dueDate: '2026-11-15',
        clientId: 'cli_1',
        projectId: 'prj_1',
        websiteId: '',
        serviceId: '',
        assigneeUid: 'u_studio_1',
        assigneeName: 'Studio User',
        billingClassification: 'standard',
        timeSpentMinutes: 0,
        isDemo: false,
        createdBy: 'u_studio_1',
        createdAt: nowISO,
        updatedAt: nowISO,
      };
      const taskNotif = buildPortalNotificationRecord({
        workspaceId: 'ws_1',
        recipientScope: 'user',
        clientId: 'cli_1',
        targetUserUid: 'u_studio_1',
        eventType: 'task.assigned',
        title: 'Task Assigned',
        entityType: 'task',
        entityId: 'tsk_1',
        dedupeKey: 'notif_tsk_1',
        nowISO,
      });
      expect(
        evaluateNotificationActionState(taskNotif, {
          surface: 'studio',
          tasks: [openTask],
        }).isActionRequired
      ).toBe(true);
      expect(
        evaluateNotificationActionState(taskNotif, {
          surface: 'studio',
          tasks: [{ ...openTask, status: 'done' }],
        })
      ).toMatchObject({ isActionRequired: false, status: 'resolved' });

      // Scenario 20: Completing a project client action resolves its Action Required state
      const portalProjWithOpenAction: PortalProjectProjection = {
        id: 'prj_1',
        workspaceId: 'ws_1',
        clientId: 'cli_1',
        title: 'New Website',
        clientStatusSummary: 'In review',
        targetDate: '2026-12-01',
        isPublished: true,
        milestones: [],
        updates: [],
        clientActions: [{ id: 'act_1', title: 'Approve homepage', status: 'pending' } as any],
        publishedAt: nowISO,
        updatedAt: nowISO,
      };
      const canonicalProjActionNotif = buildPortalNotificationRecord({
        workspaceId: 'ws_1',
        recipientScope: 'client',
        clientId: 'cli_1',
        eventType: 'project.action_requested',
        title: 'Client Action Added',
        entityType: 'project',
        entityId: 'prj_1',
        dedupeKey: 'notif_prj_act_2',
        nowISO,
      });
      expect(
        evaluateNotificationActionState(canonicalProjActionNotif, {
          surface: 'client_portal',
          clientMembership: activeClientAdminMembership,
          portalProjects: [portalProjWithOpenAction],
        }).isActionRequired
      ).toBe(true);
      expect(
        evaluateNotificationActionState(canonicalProjActionNotif, {
          surface: 'client_portal',
          clientMembership: activeClientAdminMembership,
          portalProjects: [
            {
              ...portalProjWithOpenAction,
              clientActions: [{ id: 'act_1', title: 'Approve homepage', status: 'completed' } as any],
            },
          ],
        })
      ).toMatchObject({ isActionRequired: false, status: 'resolved' });

      // Scenario 21: Paying or voiding a charge resolves its Action Required state
      const openCharge: PortalChargeProjection = {
        id: 'chg_1',
        workspaceId: 'ws_1',
        clientId: 'cli_1',
        description: 'Hosting Invoice',
        issueDate: '2026-11-01',
        dueDate: '2026-11-15',
        amountMinor: 30000,
        paidMinor: 0,
        remainingMinor: 30000,
        currency: 'EUR',
        status: 'unpaid',
        updatedAt: nowISO,
      };
      const chargeIssuedNotif = buildPortalNotificationRecord({
        workspaceId: 'ws_1',
        recipientScope: 'client',
        clientId: 'cli_1',
        targetClientRole: 'client_admin',
        eventType: 'billing.charge_issued',
        title: 'Invoice Issued',
        entityType: 'charge',
        entityId: 'chg_1',
        dedupeKey: 'notif_chg_1',
        nowISO,
      });
      expect(
        evaluateNotificationActionState(chargeIssuedNotif, {
          surface: 'client_portal',
          clientMembership: activeClientAdminMembership,
          portalCharges: [openCharge],
        }).isActionRequired
      ).toBe(true);
      expect(
        evaluateNotificationActionState(chargeIssuedNotif, {
          surface: 'client_portal',
          clientMembership: activeClientAdminMembership,
          portalCharges: [{ ...openCharge, remainingMinor: 0, status: 'paid' }],
        })
      ).toMatchObject({ isActionRequired: false, status: 'resolved' });
      expect(
        evaluateNotificationActionState(chargeIssuedNotif, {
          surface: 'client_portal',
          clientMembership: activeClientAdminMembership,
          portalCharges: [{ ...openCharge, status: 'void' }],
        })
      ).toMatchObject({ isActionRequired: false, status: 'resolved' });

      // Scenario 22 & 23: Deleting an entity or revoking user access removes/resolves Action Required
      expect(
        evaluateNotificationActionState(taskNotif, {
          surface: 'studio',
          tasks: [], // Task was deleted
        })
      ).toMatchObject({ isActionRequired: false, status: 'no_longer_applicable' });

      expect(
        evaluateNotificationActionState(taskNotif, {
          surface: 'studio',
          isStudioMember: false, // Access revoked
          tasks: [openTask],
        })
      ).toMatchObject({ isActionRequired: false, status: 'no_longer_applicable' });

      // Scenario 24: Duplicate notifications for the same entity do not create duplicate active Action Required entries
      const dupReqNotifOlder = buildPortalNotificationRecord({
        workspaceId: 'ws_1',
        recipientScope: 'studio',
        clientId: 'cli_1',
        eventType: 'request.created',
        title: 'New Support Request',
        entityType: 'support_request',
        entityId: 'req_action_1',
        dedupeKey: 'notif_req_older',
        nowISO: '2026-11-09T10:00:00.000Z',
      });
      const dupReqNotifNewer = buildPortalNotificationRecord({
        workspaceId: 'ws_1',
        recipientScope: 'studio',
        clientId: 'cli_1',
        eventType: 'request.public_reply',
        title: 'Client Replied on Support Request',
        entityType: 'support_request',
        entityId: 'req_action_1',
        dedupeKey: 'notif_req_newer',
        nowISO: '2026-11-09T12:00:00.000Z',
      });

      const activeActionList = getActiveActionRequiredNotifications(
        [dupReqNotifOlder, dupReqNotifNewer],
        {
          surface: 'studio',
          supportRequests: [openRequest],
        }
      );
      expect(activeActionList).toHaveLength(1);
      expect(activeActionList[0].notification.id).toBe(dupReqNotifNewer.id);
      expect(
        computeActionRequiredCount([dupReqNotifOlder, dupReqNotifNewer], {
          surface: 'studio',
          supportRequests: [openRequest],
        })
      ).toBe(1);
    });

    it('22.4 Smart Grouping (Scenarios 25–31): combines compatible updates within 6h window while isolating entities/workspaces and keeping security & Action Required items visible', () => {
      // Scenario 25: Related informational/reply notifications for the same entity within 6 hours group cleanly
      const reply1 = buildPortalNotificationRecord({
        workspaceId: 'ws_1',
        recipientScope: 'studio',
        clientId: 'cli_1',
        eventType: 'request.public_reply',
        title: 'New Reply · Website Redesign',
        message: 'First message',
        entityType: 'support_request',
        entityId: 'req_resolved_1',
        dedupeKey: 'n_rep_1',
        nowISO: '2026-11-09T10:00:00.000Z',
      });
      const reply2 = buildPortalNotificationRecord({
        workspaceId: 'ws_1',
        recipientScope: 'studio',
        clientId: 'cli_1',
        eventType: 'request.public_reply',
        title: 'New Reply · Website Redesign',
        message: 'Second message',
        entityType: 'support_request',
        entityId: 'req_resolved_1',
        dedupeKey: 'n_rep_2',
        nowISO: '2026-11-09T11:00:00.000Z',
      });
      const reply3 = buildPortalNotificationRecord({
        workspaceId: 'ws_1',
        recipientScope: 'studio',
        clientId: 'cli_1',
        eventType: 'request.public_reply',
        title: 'New Reply · Website Redesign',
        message: 'Third message',
        entityType: 'support_request',
        entityId: 'req_resolved_1',
        dedupeKey: 'n_rep_3',
        nowISO: '2026-11-09T12:00:00.000Z',
      });

      // When the request is already resolved, these replies do not have active Action Required, so they group cleanly
      const resolvedReqRecord: SupportRequest = {
        id: 'req_resolved_1',
        workspaceId: 'ws_1',
        clientId: 'cli_1',
        clientName: 'Client 1',
        requestNumber: 'REQ-2026-0009',
        category: 'support',
        subject: 'Website Redesign',
        description: '',
        assetId: '',
        assetName: '',
        serviceId: '',
        serviceName: '',
        clientUrgency: 'normal',
        status: 'resolved',
        createdBy: 'u_1',
        createdByName: 'User',
        createdByRole: 'client',
        lastReplyAt: '2026-11-09T12:00:00.000Z',
        replyCount: 3,
        createdAt: '2026-11-09T09:00:00.000Z',
        updatedAt: '2026-11-09T12:00:00.000Z',
      };

      const groupedSameEntity = groupNotificationsSmart({
        notifications: [reply3, reply2, reply1],
        userUid: 'u_studio_1',
        actionContext: {
          surface: 'studio',
          supportRequests: [resolvedReqRecord],
        },
      });
      expect(groupedSameEntity).toHaveLength(1);
      expect(groupedSameEntity[0].isGrouped).toBe(true);
      expect(groupedSameEntity[0].count).toBe(3);
      expect(groupedSameEntity[0].unreadCount).toBe(3);
      expect(groupedSameEntity[0].title).toBe('3 new replies on Website Redesign');

      // Scenario 26 & 27: Notifications for different entities or different workspaces NEVER group together
      const replyDifferentEntity = buildPortalNotificationRecord({
        workspaceId: 'ws_1',
        recipientScope: 'studio',
        clientId: 'cli_1',
        eventType: 'request.public_reply',
        title: 'New Reply · SEO Audit',
        entityType: 'support_request',
        entityId: 'req_resolved_2',
        dedupeKey: 'n_rep_other_entity',
        nowISO: '2026-11-09T11:30:00.000Z',
      });
      const replyDifferentWorkspace = buildPortalNotificationRecord({
        workspaceId: 'ws_2',
        recipientScope: 'studio',
        clientId: 'cli_1',
        eventType: 'request.public_reply',
        title: 'New Reply · Website Redesign',
        entityType: 'support_request',
        entityId: 'req_resolved_1',
        dedupeKey: 'n_rep_other_ws',
        nowISO: '2026-11-09T11:45:00.000Z',
      });

      const groupedMixed = groupNotificationsSmart({
        notifications: [reply3, reply2, replyDifferentEntity, replyDifferentWorkspace],
        userUid: 'u_studio_1',
        actionContext: {
          surface: 'studio',
          supportRequests: [
            resolvedReqRecord,
            { ...resolvedReqRecord, id: 'req_resolved_2', subject: 'SEO Audit' },
          ],
        },
      });
      expect(groupedMixed).toHaveLength(3);

      // Scenario 28: Security/essential notifications are NEVER grouped or hidden
      const sec1 = buildPortalNotificationRecord({
        workspaceId: 'ws_1',
        recipientScope: 'user',
        clientId: '',
        targetUserUid: 'u_studio_1',
        eventType: 'workspace.role_changed',
        title: 'Role changed to Owner',
        entityType: 'workspace',
        entityId: 'ws_1',
        dedupeKey: 'n_sec_1',
        nowISO: '2026-11-09T11:00:00.000Z',
      });
      const sec2 = buildPortalNotificationRecord({
        workspaceId: 'ws_1',
        recipientScope: 'user',
        clientId: '',
        targetUserUid: 'u_studio_1',
        eventType: 'workspace.role_changed',
        title: 'Role changed to Member',
        entityType: 'workspace',
        entityId: 'ws_1',
        dedupeKey: 'n_sec_2',
        nowISO: '2026-11-09T11:05:00.000Z',
      });
      const groupedSecurity = groupNotificationsSmart({
        notifications: [sec2, sec1],
        userUid: 'u_studio_1',
        actionContext: { surface: 'studio' },
      });
      expect(groupedSecurity).toHaveLength(2);
      expect(groupedSecurity[0].isGrouped).toBe(false);
      expect(groupedSecurity[1].isGrouped).toBe(false);

      // Scenario 29: Unresolved Action Required items are NEVER hidden inside collapsed groups
      const openReqRecord: SupportRequest = { ...resolvedReqRecord, status: 'new' };
      const groupedWithOpenAction = groupNotificationsSmart({
        notifications: [reply3, reply2, reply1],
        userUid: 'u_studio_1',
        actionContext: {
          surface: 'studio',
          supportRequests: [openReqRecord],
        },
      });
      expect(groupedWithOpenAction.every((g) => !g.isGrouped)).toBe(true);

      // Scenario 30 & 31: Expanding a group preserves underlying items without mutating read state, and marking a group read scopes strictly to the group's notifications
      expect(groupedSameEntity[0].notifications.map((n) => n.id)).toEqual([
        reply3.id,
        reply2.id,
        reply1.id,
      ]);
      expect(groupedSameEntity[0].notifications.every((n) => !n.read)).toBe(true);
    });

    it('22.5 Regression (Scenarios 32–36): Notification Center v1.0 unread count badge, read state, deep-link navigation, and client_admin vs client_member restrictions remain intact', () => {
      const studioUnread = buildPortalNotificationRecord({
        workspaceId: 'ws_1',
        recipientScope: 'studio',
        clientId: 'cli_1',
        eventType: 'request.created',
        title: 'New Request',
        entityType: 'support_request',
        entityId: 'req_1',
        dedupeKey: 'n_v1_reg_1',
        nowISO,
      });
      const clientAdminBilling = buildPortalNotificationRecord({
        workspaceId: 'ws_1',
        recipientScope: 'client',
        clientId: 'cli_1',
        targetClientRole: 'client_admin',
        eventType: 'billing.charge_issued',
        title: 'Invoice Issued',
        entityType: 'charge',
        entityId: 'chg_1',
        dedupeKey: 'n_v1_reg_2',
        nowISO,
      });

      // Top-bar bell unread count only counts unread notifications for the active recipient
      expect(computeUnreadNotificationCount([studioUnread], 'u_studio_1')).toBe(1);
      expect(
        computeUnreadNotificationCount(
          [{ ...studioUnread, readByUids: ['u_studio_1'] }],
          'u_studio_1'
        )
      ).toBe(0);

      // Client member never sees client_admin billing notifications
      const memberFiltered = filterNotificationsForRecipient({
        notifications: [clientAdminBilling],
        surface: 'client_portal',
        userUid: 'u_client_member',
        workspaceId: 'ws_1',
        clientMembership: {
          clientId: 'cli_1',
          role: 'client_member',
          status: 'active',
        },
      });
      expect(memberFiltered).toHaveLength(0);

      const adminFiltered = filterNotificationsForRecipient({
        notifications: [clientAdminBilling],
        surface: 'client_portal',
        userUid: 'u_client_admin',
        workspaceId: 'ws_1',
        clientMembership: {
          clientId: 'cli_1',
          role: 'client_admin',
          status: 'active',
        },
      });
      expect(adminFiltered).toHaveLength(1);
    });
  });

  describe('Yillee Switch Component UI, Accessibility & Stylesheet Tokens', () => {
    it('renders ON state with #0066DD track, 42x24px track, 18x18px white thumb on right, and 44x44px hit target', () => {
      const html = renderToStaticMarkup(
        React.createElement(Switch, {
          id: 'notif-pref-switch-requests',
          checked: true,
          onCheckedChange: () => {},
          'aria-label': 'Toggle Support Requests notifications',
          'aria-describedby': 'notif-pref-desc-requests',
        })
      );

      expect(html).toContain('role="switch"');
      expect(html).toContain('aria-checked="true"');
      expect(html).toContain('data-state="checked"');
      expect(html).toContain('aria-label="Toggle Support Requests notifications"');
      expect(html).toContain('aria-describedby="notif-pref-desc-requests"');
      expect(html).toContain('w-[42px]');
      expect(html).toContain('h-[24px]');
      expect(html).toContain('p-[3px]');
      expect(html).toContain('bg-[#0066DD]');
      expect(html).not.toContain('bg-emerald');
      expect(html).not.toContain('bg-green');
      expect(html).toContain('before:w-[44px]');
      expect(html).toContain('before:h-[44px]');
      expect(html).toContain('w-[18px]');
      expect(html).toContain('h-[18px]');
      expect(html).toContain('bg-white');
      expect(html).toContain('translate-x-[18px]');
      expect(html).toContain('motion-reduce:transition-none');
    });

    it('renders OFF state with high-contrast Light/Dark neutral track and white thumb on left', () => {
      const html = renderToStaticMarkup(
        React.createElement(Switch, {
          id: 'notif-pref-switch-tasks',
          checked: false,
          onCheckedChange: () => {},
          'aria-label': 'Toggle Tasks notifications',
        })
      );

      expect(html).toContain('role="switch"');
      expect(html).toContain('aria-checked="false"');
      expect(html).toContain('data-state="unchecked"');
      expect(html).toContain('bg-zinc-300');
      expect(html).toContain('dark:bg-zinc-700');
      expect(html).toContain('translate-x-0');
      expect(html).not.toContain('translate-x-[18px]');
    });

    it('supports disabled and saving/loading states and prevents interaction when disabled', () => {
      const onToggle = vi.fn();
      const loadingHtml = renderToStaticMarkup(
        React.createElement(Switch, {
          checked: true,
          loading: true,
          onCheckedChange: onToggle,
          'aria-label': 'Toggle Billing & Payments notifications',
        })
      );

      expect(loadingHtml).toContain('disabled=""');
      expect(loadingHtml).toContain('aria-busy="true"');
    });

    it('defines --accent-primary in src/index.css and avoids duplicate .yille-switch-thumb transform overrides that would double-shift the thumb', () => {
      const cssPath = path.resolve(__dirname, '../index.css');
      const cssContent = fs.readFileSync(cssPath, 'utf-8');

      expect(cssContent).toContain('--accent-primary: #0066dd;');
      expect(cssContent).toContain('--yille-switch-on-bg: #0066dd;');
      expect(cssContent).toContain('--yille-switch-off-bg: #d4d4d8;');
      expect(cssContent).toContain('--yille-switch-off-bg: #3f3f46;');
      expect(cssContent).not.toContain('.yille-switch-thumb');
      expect(cssContent).not.toContain('transform: translateX(18px);');
    });

    it('renders compact non-intrusive NotificationPreferenceToast with role="status", aria-live="polite", and manual dismiss without oversized green banner', () => {
      const emptyHtml = renderToStaticMarkup(
        React.createElement(NotificationPreferenceToast, {
          message: null,
          onDismiss: () => {},
        })
      );
      expect(emptyHtml).toBe('');

      const activeHtml = renderToStaticMarkup(
        React.createElement(NotificationPreferenceToast, {
          message: 'Notification preference saved.',
          onDismiss: () => {},
        })
      );

      expect(activeHtml).toContain('role="status"');
      expect(activeHtml).toContain('aria-live="polite"');
      expect(activeHtml).toContain('Notification preference saved.');
      expect(activeHtml).toContain('aria-label="Dismiss notification"');
      expect(activeHtml).toContain('fixed bottom-4');
      expect(activeHtml).toContain('sm:right-6');
      expect(activeHtml).not.toContain('bg-emerald-50');
    });
  });

  describe('23. Notification Preferences Workspace Scope Functional Audit & Fix', () => {
    it('executes the 12-step forward & reverse scope switching sequence without cross-scope overwrite or unintended writes', () => {
      // Initial state: user has no saved overrides (all categories default to true)
      let userPrefs = createDefaultUserNotificationPreferences('2026-11-09T10:00:00.000Z');

      // Step 1 & 2: Select All Workspaces -> Disable Support Requests (requests = false)
      userPrefs = updateNotificationPreferenceState({
        current: userPrefs,
        category: 'requests',
        enabled: false,
        workspaceId: 'ws_rainbyte',
        scope: 'global',
        nowISO: '2026-11-09T10:01:00.000Z',
      });

      // Step 3: Confirm Support Requests is OFF in All Workspaces
      const allWsAfterGlobalMute = resolveEffectiveNotificationPreferences({
        preferences: userPrefs,
      });
      expect(allWsAfterGlobalMute.requests).toBe(false);
      expect(userPrefs.categories.requests).toBe(false);
      expect(countWorkspaceNotificationOverrides(userPrefs, 'ws_rainbyte')).toBe(0);

      // Step 4 & 5: Switch to [Current Workspace Name] Only -> Confirm Support Requests is OFF (inherited) unless overridden
      const wsRainbyteInherited = resolveEffectiveNotificationPreferences({
        preferences: userPrefs,
        workspaceId: 'ws_rainbyte',
      });
      expect(wsRainbyteInherited.requests).toBe(false);
      expect(hasWorkspaceNotificationOverride(userPrefs, 'ws_rainbyte', 'requests')).toBe(false);

      // Step 6 & 7: Enable Support Requests in [Current Workspace Name] Only -> Confirm ON in [Current Workspace Name] Only
      userPrefs = updateNotificationPreferenceState({
        current: userPrefs,
        category: 'requests',
        enabled: true,
        workspaceId: 'ws_rainbyte',
        scope: 'workspace',
        nowISO: '2026-11-09T10:02:00.000Z',
      });

      const wsRainbyteAfterOverride = resolveEffectiveNotificationPreferences({
        preferences: userPrefs,
        workspaceId: 'ws_rainbyte',
      });
      expect(wsRainbyteAfterOverride.requests).toBe(true);
      expect(hasWorkspaceNotificationOverride(userPrefs, 'ws_rainbyte', 'requests')).toBe(true);
      expect(countWorkspaceNotificationOverrides(userPrefs, 'ws_rainbyte')).toBe(1);
      expect(getWorkspaceNotificationOverrides(userPrefs, 'ws_rainbyte')).toEqual({
        requests: true,
      });

      // Step 8 & 9: Switch back to All Workspaces -> Confirm Support Requests is still OFF in All Workspaces
      const allWsAfterWsOverride = resolveEffectiveNotificationPreferences({
        preferences: userPrefs,
      });
      expect(allWsAfterWsOverride.requests).toBe(false);
      expect(userPrefs.categories.requests).toBe(false);

      // Step 10 & 11: Switch back to [Current Workspace Name] Only -> Confirm Support Requests is still ON
      const wsRainbyteRevisited = resolveEffectiveNotificationPreferences({
        preferences: userPrefs,
        workspaceId: 'ws_rainbyte',
      });
      expect(wsRainbyteRevisited.requests).toBe(true);

      // Other workspaces (e.g., ws_other) inherit the global OFF default and are unaffected by ws_rainbyte's override
      const wsOtherEffective = resolveEffectiveNotificationPreferences({
        preferences: userPrefs,
        workspaceId: 'ws_other',
      });
      expect(wsOtherEffective.requests).toBe(false);
      expect(countWorkspaceNotificationOverrides(userPrefs, 'ws_other')).toBe(0);

      // Step 12: Simulated page refresh / re-login (JSON round-trip from Firestore document) preserves both states
      const reloadedFromFirestore = JSON.parse(JSON.stringify(userPrefs));
      expect(
        resolveEffectiveNotificationPreferences({
          preferences: reloadedFromFirestore,
        }).requests
      ).toBe(false);
      expect(
        resolveEffectiveNotificationPreferences({
          preferences: reloadedFromFirestore,
          workspaceId: 'ws_rainbyte',
        }).requests
      ).toBe(true);

      // Reverse sequence: updating another global default in All Workspaces does NOT wipe out ws_rainbyte's explicit override
      userPrefs = updateNotificationPreferenceState({
        current: reloadedFromFirestore,
        category: 'quotes',
        enabled: false,
        workspaceId: 'ws_rainbyte',
        scope: 'global',
        nowISO: '2026-11-09T10:05:00.000Z',
      });
      expect(
        resolveEffectiveNotificationPreferences({
          preferences: userPrefs,
          workspaceId: 'ws_rainbyte',
        }).requests
      ).toBe(true);
      expect(
        resolveEffectiveNotificationPreferences({
          preferences: userPrefs,
          workspaceId: 'ws_rainbyte',
        }).quotes
      ).toBe(false);
    });

    it('resets workspace-specific overrides to global defaults without altering global preferences or other workspaces', () => {
      let prefs = createDefaultUserNotificationPreferences('2026-11-09T10:00:00.000Z');
      // Global: mute tasks
      prefs = updateNotificationPreferenceState({
        current: prefs,
        category: 'tasks',
        enabled: false,
        scope: 'global',
        nowISO: '2026-11-09T10:01:00.000Z',
      });
      // Workspace 1: override tasks = true, billing = false
      prefs = updateNotificationPreferenceState({
        current: prefs,
        category: 'tasks',
        enabled: true,
        workspaceId: 'ws_1',
        scope: 'workspace',
        nowISO: '2026-11-09T10:02:00.000Z',
      });
      prefs = updateNotificationPreferenceState({
        current: prefs,
        category: 'billing',
        enabled: false,
        workspaceId: 'ws_1',
        scope: 'workspace',
        nowISO: '2026-11-09T10:03:00.000Z',
      });
      // Workspace 2: override projects = false
      prefs = updateNotificationPreferenceState({
        current: prefs,
        category: 'projects',
        enabled: false,
        workspaceId: 'ws_2',
        scope: 'workspace',
        nowISO: '2026-11-09T10:04:00.000Z',
      });

      expect(countWorkspaceNotificationOverrides(prefs, 'ws_1')).toBe(2);
      expect(countWorkspaceNotificationOverrides(prefs, 'ws_2')).toBe(1);

      // Reset Workspace 1 to global defaults
      const afterResetWs1 = resetWorkspaceNotificationPreferencesState({
        current: prefs,
        workspaceId: 'ws_1',
        nowISO: '2026-11-09T10:05:00.000Z',
      });

      expect(countWorkspaceNotificationOverrides(afterResetWs1, 'ws_1')).toBe(0);
      expect(afterResetWs1.byWorkspace?.['ws_1']).toBeUndefined();
      // Workspace 1 now inherits global defaults (tasks = false, billing = true)
      const ws1Effective = resolveEffectiveNotificationPreferences({
        preferences: afterResetWs1,
        workspaceId: 'ws_1',
      });
      expect(ws1Effective.tasks).toBe(false);
      expect(ws1Effective.billing).toBe(true);

      // Global defaults and Workspace 2 overrides are completely untouched
      expect(afterResetWs1.categories.tasks).toBe(false);
      expect(countWorkspaceNotificationOverrides(afterResetWs1, 'ws_2')).toBe(1);
      expect(
        resolveEffectiveNotificationPreferences({
          preferences: afterResetWs1,
          workspaceId: 'ws_2',
        }).projects
      ).toBe(false);
    });

    it('filters live notifications accurately: suppresses unread optional notifications in disabled categories, preserves already-read history, and keeps essential alerts visible', () => {
      // Unread support request notification created at 09:00
      const unreadRequestNotif = buildPortalNotificationRecord({
        workspaceId: 'ws_1',
        recipientScope: 'studio',
        clientId: 'cli_1',
        eventType: 'request.created',
        title: 'Unread Support Request',
        entityType: 'support_request',
        entityId: 'req_unread_1',
        dedupeKey: 'notif_req_unread_1',
        nowISO: '2026-11-09T09:00:00.000Z',
      });

      // Read support request notification created at 08:00 (already read by u_studio_1)
      const readRequestNotif: PortalNotification = {
        ...buildPortalNotificationRecord({
          workspaceId: 'ws_1',
          recipientScope: 'studio',
          clientId: 'cli_1',
          eventType: 'request.created',
          title: 'Read Support Request History',
          entityType: 'support_request',
          entityId: 'req_read_1',
          dedupeKey: 'notif_req_read_1',
          nowISO: '2026-11-09T08:00:00.000Z',
        }),
        read: true,
        readByUids: ['u_studio_1'],
      };

      // Unread essential security alert in workspace category
      const unreadEssentialAlert = buildPortalNotificationRecord({
        workspaceId: 'ws_1',
        recipientScope: 'user',
        clientId: '',
        targetUserUid: 'u_studio_1',
        eventType: 'workspace.role_changed',
        title: 'Role changed to Owner',
        entityType: 'workspace',
        entityId: 'ws_1',
        dedupeKey: 'notif_essential_1',
        nowISO: '2026-11-09T09:30:00.000Z',
      });

      // User disables 'requests' and 'workspace' at 11:00 (AFTER the 09:00 unread notification was created)
      let prefs = createDefaultUserNotificationPreferences('2026-11-09T10:00:00.000Z');
      prefs = updateNotificationPreferenceState({
        current: prefs,
        category: 'requests',
        enabled: false,
        scope: 'global',
        nowISO: '2026-11-09T11:00:00.000Z',
      });
      prefs = updateNotificationPreferenceState({
        current: prefs,
        category: 'workspace',
        enabled: false,
        scope: 'global',
        nowISO: '2026-11-09T11:00:00.000Z',
      });

      const effectiveWs1 = resolveEffectiveNotificationPreferences({
        preferences: prefs,
        workspaceId: 'ws_1',
      });

      // Live filtering (without preferenceUpdatedAt cutoff):
      // 1. Unread request notification is suppressed immediately
      // 2. Read request notification is preserved in history
      // 3. Essential security alert remains visible even though 'workspace' category is disabled
      const filteredWhileMuted = filterNotificationsForRecipient({
        notifications: [unreadRequestNotif, readRequestNotif, unreadEssentialAlert],
        surface: 'studio',
        userUid: 'u_studio_1',
        workspaceId: 'ws_1',
        isStudioMember: true,
        effectivePreferences: effectiveWs1,
      });

      expect(filteredWhileMuted.map((n) => n.id)).toEqual([
        unreadEssentialAlert.id,
        readRequestNotif.id,
      ]);
      expect(computeUnreadNotificationCount(filteredWhileMuted, 'u_studio_1')).toBe(1);

      // Now user overrides 'requests' = true specifically for Workspace 1
      prefs = updateNotificationPreferenceState({
        current: prefs,
        category: 'requests',
        enabled: true,
        workspaceId: 'ws_1',
        scope: 'workspace',
        nowISO: '2026-11-09T11:05:00.000Z',
      });

      const filteredWithWs1Override = filterNotificationsForRecipient({
        notifications: [unreadRequestNotif, readRequestNotif, unreadEssentialAlert],
        surface: 'studio',
        userUid: 'u_studio_1',
        workspaceId: 'ws_1',
        isStudioMember: true,
        effectivePreferences: resolveEffectiveNotificationPreferences({
          preferences: prefs,
          workspaceId: 'ws_1',
        }),
      });

      // Unread request notification is now delivered in Workspace 1, while Workspace 2 still suppresses it
      expect(filteredWithWs1Override.map((n) => n.id)).toEqual([
        unreadEssentialAlert.id,
        unreadRequestNotif.id,
        readRequestNotif.id,
      ]);
      expect(
        shouldDeliverNotificationForPreferences({
          notification: unreadRequestNotif,
          userUid: 'u_studio_1',
          effectivePreferences: resolveEffectiveNotificationPreferences({
            preferences: prefs,
            workspaceId: 'ws_2',
          }),
        })
      ).toBe(false);
    });
  });

  describe('24. Account Identity & Authentication Management v1.0 (Change Email, Provider Linking & Google-to-Password Conversion)', () => {
    it('validates Change Email input: rejects invalid, unchanged, and mismatched emails, and normalizes valid new email', () => {
      // 1. Invalid email rejected
      expect(
        validateChangeEmailInput({
          currentEmail: 'owner@rainbyte.studio',
          newEmail: 'not-an-email',
          confirmEmail: 'not-an-email',
        })
      ).toEqual({
        valid: false,
        normalizedNewEmail: 'not-an-email',
        normalizedCurrentEmail: 'owner@rainbyte.studio',
        error: 'Please enter a valid email address.',
      });

      // 2. Unchanged email rejected (case-insensitive & trimmed)
      expect(
        validateChangeEmailInput({
          currentEmail: 'Owner@Rainbyte.Studio',
          newEmail: '  owner@rainbyte.studio ',
          confirmEmail: 'owner@rainbyte.studio',
        })
      ).toEqual({
        valid: false,
        normalizedNewEmail: 'owner@rainbyte.studio',
        normalizedCurrentEmail: 'owner@rainbyte.studio',
        error: 'The new email address must be different from your current email address.',
      });

      // 3. Mismatched confirmation email rejected
      expect(
        validateChangeEmailInput({
          currentEmail: 'owner@rainbyte.studio',
          newEmail: 'new-owner@rainbyte.studio',
          confirmEmail: 'typo-owner@rainbyte.studio',
        })
      ).toEqual({
        valid: false,
        normalizedNewEmail: 'new-owner@rainbyte.studio',
        normalizedCurrentEmail: 'owner@rainbyte.studio',
        error: 'New email address and confirmation email do not match.',
      });

      // 4. Valid new email accepted and normalized
      expect(
        validateChangeEmailInput({
          currentEmail: 'owner@rainbyte.studio',
          newEmail: '  NewIdentity@Rainbyte.Studio ',
          confirmEmail: 'newidentity@rainbyte.studio',
        })
      ).toEqual({
        valid: true,
        normalizedNewEmail: 'newidentity@rainbyte.studio',
        normalizedCurrentEmail: 'owner@rainbyte.studio',
      });
    });

    it('inspects user authentication providers and enforces Google-to-Email/Password conversion & Disconnect Google safety invariants', () => {
      // Case 1: Google-only user (cannot disconnect Google yet, can set password)
      const googleOnlyUser = {
        uid: 'u_google_only_1',
        email: 'founder@rainbyte.studio',
        emailVerified: true,
        providerData: [
          {
            providerId: 'google.com',
            email: 'founder@rainbyte.studio',
          },
        ],
      };
      const googleOnlyStatus = inspectUserAuthProviders(googleOnlyUser);
      expect(googleOnlyStatus.uid).toBe('u_google_only_1');
      expect(googleOnlyStatus.hasGoogle).toBe(true);
      expect(googleOnlyStatus.hasPassword).toBe(false);
      expect(googleOnlyStatus.providerCount).toBe(1);
      expect(googleOnlyStatus.canSetPassword).toBe(true);
      expect(googleOnlyStatus.canChangePassword).toBe(false);
      expect(googleOnlyStatus.canLinkGoogle).toBe(false);
      expect(googleOnlyStatus.canUnlinkGoogle).toBe(false);
      expect(googleOnlyStatus.unlinkGoogleBlockReason).toMatch(/only active sign-in method/i);

      // Attempting to unlink Google when Google is the only provider is blocked
      expect(
        validateProviderUnlinkSafety({
          user: googleOnlyUser,
          providerIdToUnlink: 'google.com',
          passwordVerified: true,
        })
      ).toEqual({
        allowed: false,
        error:
          'You cannot disconnect your only sign-in method. Link another authentication method first so you are not locked out of your account.',
      });

      // Case 2: User links Email/Password (`Set Password`) -> both providers active on same UID
      const dualProviderUser = {
        uid: 'u_google_only_1', // Original UID strictly preserved
        email: 'founder@rainbyte.studio',
        emailVerified: true,
        providerData: [
          {
            providerId: 'google.com',
            email: 'founder@rainbyte.studio',
          },
          {
            providerId: 'password',
            email: 'founder@rainbyte.studio',
          },
        ],
      };
      const dualStatus = inspectUserAuthProviders(dualProviderUser);
      expect(dualStatus.uid).toBe('u_google_only_1');
      expect(dualStatus.hasGoogle).toBe(true);
      expect(dualStatus.hasPassword).toBe(true);
      expect(dualStatus.providerCount).toBe(2);
      expect(dualStatus.canSetPassword).toBe(false);
      expect(dualStatus.canChangePassword).toBe(true);
      expect(dualStatus.canUnlinkGoogle).toBe(true);

      // Unlinking Google still requires password verification in the confirmation dialog
      expect(
        validateProviderUnlinkSafety({
          user: dualProviderUser,
          providerIdToUnlink: 'google.com',
          passwordVerified: false,
        })
      ).toEqual({
        allowed: false,
        error:
          'Please confirm your account password to verify you can sign in with Email & Password before disconnecting Google.',
      });

      // Once password is verified, unlinking Google is permitted
      expect(
        validateProviderUnlinkSafety({
          user: dualProviderUser,
          providerIdToUnlink: 'google.com',
          passwordVerified: true,
        })
      ).toEqual({ allowed: true });

      // Directly unlinking 'password' provider is blocked to prevent accidental password removal
      expect(
        validateProviderUnlinkSafety({
          user: dualProviderUser,
          providerIdToUnlink: 'password',
          passwordVerified: true,
        })
      ).toEqual({
        allowed: false,
        error:
          'Email & Password sign-in cannot be disconnected directly. You can change your password at any time.',
      });

      // Case 3: After unlinking Google -> Email/Password-only user on the same UID
      const passwordOnlyUser = {
        uid: 'u_google_only_1',
        email: 'founder@rainbyte.studio',
        emailVerified: true,
        providerData: [
          {
            providerId: 'password',
            email: 'founder@rainbyte.studio',
          },
        ],
      };
      const passwordOnlyStatus = inspectUserAuthProviders(passwordOnlyUser);
      expect(passwordOnlyStatus.uid).toBe('u_google_only_1');
      expect(passwordOnlyStatus.hasGoogle).toBe(false);
      expect(passwordOnlyStatus.hasPassword).toBe(true);
      expect(passwordOnlyStatus.providerCount).toBe(1);
      expect(passwordOnlyStatus.canLinkGoogle).toBe(true);
      expect(passwordOnlyStatus.canUnlinkGoogle).toBe(false);

      // Exact Disconnect Google confirmation dialog copy matches specification
      expect(DISCONNECT_GOOGLE_MODAL_COPY).toEqual({
        title: 'Disconnect Google Account?',
        message:
          'You will no longer be able to sign in to this Yillee account using this Google account. Make sure you can sign in using your email address and password before continuing.',
        cancelLabel: 'Cancel',
        confirmLabel: 'Disconnect Google',
      });
    });

    it('detects provider-specific email differences when primary Yillee email differs from connected Google email', () => {
      const mismatchedUser = {
        uid: 'u_studio_1',
        email: 'updated-primary@rainbyte.studio',
        emailVerified: true,
        providerData: [
          {
            providerId: 'google.com',
            email: 'original-google@gmail.com',
          },
          {
            providerId: 'password',
            email: 'updated-primary@rainbyte.studio',
          },
        ],
      };
      const status = inspectUserAuthProviders(mismatchedUser);
      expect(status.primaryEmail).toBe('updated-primary@rainbyte.studio');
      expect(status.googleEmail).toBe('original-google@gmail.com');
      expect(status.passwordEmail).toBe('updated-primary@rainbyte.studio');
      expect(status.hasProviderEmailMismatch).toBe(true);
    });

    it('synchronizes /users/{uid} profile email only after Firebase Auth confirms verification while preserving UID, notificationPreferences, and workspace settings', () => {
      const existingPrefs = createDefaultUserNotificationPreferences('2026-11-09T10:00:00.000Z');
      existingPrefs.categories.billing = false;
      existingPrefs.byWorkspace = { ws_alpha: { requests: false } };

      const existingProfile = {
        uid: 'u_owner_1',
        email: 'old@rainbyte.studio',
        displayName: 'Alpha Founder',
        themePreference: 'dark' as const,
        reducedTransparency: true,
        activeWorkspaceId: 'ws_alpha',
        dismissedSetupChecklists: { ws_alpha: true },
        notificationPreferences: existingPrefs,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-11-01T00:00:00.000Z',
      };

      // 1. Before email verification is confirmed (`emailVerified: false`), Firestore profile email is NOT prematurely overwritten
      const unverifiedSync = buildSynchronizedUserProfileUpdate({
        authUser: {
          uid: 'u_owner_1',
          email: 'pending@rainbyte.studio',
          emailVerified: false,
        },
        existingProfile,
        nowISO: '2026-11-09T14:00:00.000Z',
      });
      expect(unverifiedSync.shouldUpdate).toBe(false);
      expect(unverifiedSync.emailChanged).toBe(false);
      expect(unverifiedSync.mergedProfile.email).toBe('old@rainbyte.studio');

      // 2. After Firebase Auth confirms the new email (`emailVerified: true`), profile email updates while preserving all preferences
      const verifiedSync = buildSynchronizedUserProfileUpdate({
        authUser: {
          uid: 'u_owner_1',
          email: 'verified-new@rainbyte.studio',
          emailVerified: true,
        },
        existingProfile,
        nowISO: '2026-11-09T15:00:00.000Z',
      });
      expect(verifiedSync.shouldUpdate).toBe(true);
      expect(verifiedSync.emailChanged).toBe(true);
      expect(verifiedSync.patch).toEqual({
        email: 'verified-new@rainbyte.studio',
        displayName: 'Alpha Founder',
        updatedAt: '2026-11-09T15:00:00.000Z',
      });
      expect(verifiedSync.mergedProfile).toEqual({
        ...existingProfile,
        email: 'verified-new@rainbyte.studio',
        updatedAt: '2026-11-09T15:00:00.000Z',
      });

      // 3. Rejects mismatched UID
      expect(() =>
        buildSynchronizedUserProfileUpdate({
          authUser: {
            uid: 'u_other_user',
            email: 'spoof@rainbyte.studio',
            emailVerified: true,
          },
          existingProfile,
        })
      ).toThrow(/UID does not match/i);
    });

    it('sanitizes all Firebase Auth and email action error codes safely', () => {
      expect(sanitizeFirebaseAuthErrorMessage({ code: 'auth/requires-recent-login' })).toMatch(
        /requires recent authentication/i
      );
      expect(sanitizeFirebaseAuthErrorMessage({ code: 'auth/email-already-in-use' })).toMatch(
        /already exists/i
      );
      expect(sanitizeFirebaseAuthErrorMessage({ code: 'auth/credential-already-in-use' })).toMatch(
        /already linked with another Yillee account/i
      );
      expect(sanitizeFirebaseAuthErrorMessage({ code: 'auth/provider-already-linked' })).toMatch(
        /already linked/i
      );
      expect(sanitizeFirebaseAuthErrorMessage({ code: 'auth/no-such-provider' })).toMatch(
        /not currently linked/i
      );
      expect(sanitizeFirebaseAuthErrorMessage({ code: 'auth/weak-password' })).toMatch(
        /at least 12 characters/i
      );
      expect(sanitizeFirebaseAuthErrorMessage({ code: 'auth/popup-blocked' })).toMatch(
        /popup was blocked/i
      );
      expect(sanitizeFirebaseAuthErrorMessage({ code: 'auth/popup-closed-by-user' })).toMatch(
        /cancelled before completion/i
      );
      expect(classifyEmailActionError({ code: 'auth/expired-action-code' })).toMatch(/expired/i);
      expect(classifyEmailActionError({ code: 'auth/invalid-action-code' })).toMatch(
        /invalid or has already been used/i
      );
      expect(classifyEmailActionError({ code: 'auth/email-already-in-use' })).toMatch(
        /already associated/i
      );
    });
  });
});








