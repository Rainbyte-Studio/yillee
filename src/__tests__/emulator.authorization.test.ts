import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import express from 'express';
import { initializeApp, deleteApp, App as AdminApp } from 'firebase-admin/app';
import { getFirestore as getAdminFirestore, Firestore as AdminFirestore } from 'firebase-admin/firestore';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createInvitationApiRouter,
  loadFirebaseAppletConfig,
} from '../../server';
import {
  buildPortalInvitationUrl,
  prepareLeadClientConversion,
  computeDeterministicClientMembershipId,
  hashInvitationTokenSync,
} from '../domain/businessLogic';
import { resolveCanonicalPortalOrigin } from '../lib/firebase';
import type { UserProfile } from '../types/domain';
import {
  InvitationRedemptionError,
  previewClientInvitationOnServer,
  redeemClientInvitationOnServer,
} from '../server/invitationRedemptionService';
import {
  createStudioInvitationOnServer,
  isPlatformOperatorAuthorized,
  parsePlatformOperatorUids,
  previewStudioInvitationOnServer,
  redeemStudioInvitationOnServer,
} from '../server/studioInvitationService';
import { decideChangeRequestProposalOnServer } from '../server/changeRequestService';
import {
  decideStudioWaitlistEntry,
  getStudioSignupMode,
  joinStudioWaitlist,
  listStudioWaitlist,
  setStudioSignupMode,
} from '../server/studioSignupService';
import {
  MAX_OWNED_WORKSPACES,
  computeDeterministicWorkspaceId,
  createWorkspaceOnServer,
  resolveWorkspaceCreationEligibility,
} from '../server/workspaceProvisioningService';
import {
  createWorkspaceMemberInvitationOnServer,
  previewWorkspaceMemberInvitationOnServer,
  redeemWorkspaceMemberInvitationOnServer,
  revokeWorkspaceMemberInvitationOnServer,
  rotateWorkspaceMemberInvitationOnServer,
} from '../server/workspaceMemberInvitationService';
import { syncUserProfileIdentityOnServer } from '../server/accountIdentityService';
import { createManualLeadOnServer } from '../server/manualLeadService';
import { computeRainbyteWebhookSignature } from '../server/rainbyteInquiryWebhookService';

/**
 * Isolated demo project ID that strictly connects to the local Firestore Emulator
 * and can NEVER fall back to production (`gen-lang-client-0745142337`).
 */
const ISOLATED_TEST_PROJECT_ID = 'demo-yillee-test';

const EMULATOR_HOST_ENV = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8088';
const [EMULATOR_HOST, EMULATOR_PORT_STR] = EMULATOR_HOST_ENV.split(':');
const EMULATOR_PORT = Number(EMULATOR_PORT_STR || 8088);

const describeIfEmulator = process.env.FIRESTORE_EMULATOR_HOST ? describe : describe.skip;

describeIfEmulator(
  'Runtime Firestore Emulator Authorization & Trusted Backend Invitation Redemption Suite',
  () => {
    let testEnv: RulesTestEnvironment;
    let adminApp: AdminApp;
    let adminDb: AdminFirestore;

    const WS_1 = 'ws_studio_alpha';
    const WS_2 = 'ws_studio_beta';
    const CLIENT_A = 'demo_cli_kallisto';
    const CLIENT_B = 'cli_other_org';

    const UID_OWNER_1 = 'uid_studio_owner_1';
    const UID_MEMBER_1 = 'uid_studio_member_1';
    const UID_OWNER_2 = 'uid_studio_owner_2';
    const UID_CLIENT_ADMIN = 'uid_client_admin_a';
    const UID_CLIENT_MEMBER = 'uid_client_member_a';
    const UID_CLIENT_OTHER = 'uid_client_admin_b';
    const UID_PROSPECT = 'uid_prospect_invitee';

    function authedDb(uid: string, email: string, emailVerified = true) {
      return testEnv
        .authenticatedContext(uid, {
          email,
          email_verified: emailVerified,
        })
        .firestore();
    }

    beforeAll(async () => {
      process.env.FIRESTORE_EMULATOR_HOST = `${EMULATOR_HOST}:${EMULATOR_PORT}`;
      const rules = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
      testEnv = await initializeTestEnvironment({
        projectId: ISOLATED_TEST_PROJECT_ID,
        firestore: {
          host: EMULATOR_HOST,
          port: EMULATOR_PORT,
          rules,
        },
      });

      adminApp = initializeApp(
        { projectId: ISOLATED_TEST_PROJECT_ID },
        `admin-emulator-${Date.now()}`
      );
      adminDb = getAdminFirestore(adminApp);
    }, 30000);

    afterAll(async () => {
      if (testEnv) {
        await testEnv.cleanup();
      }
      if (adminApp) {
        await deleteApp(adminApp);
      }
    }, 30000);

    beforeEach(async () => {
      await testEnv.clearFirestore();

      // Seed isolated test fixtures using Admin SDK (bypasses security rules)
      const nowISO = '2026-11-05T10:00:00.000Z';

      // Workspace 1 (Alpha) & Workspace 2 (Beta)
      await adminDb.doc(`workspaces/${WS_1}`).set({
        id: WS_1,
        name: 'Alpha Studio',
        slug: 'alpha-studio',
        logoText: 'AS',
        contactEmail: 'help@rainbyte.studio',
        contactPhone: '',
        billingAddress: 'Athens, Greece',
        taxId: '',
        defaultCurrency: 'EUR',
        timezone: 'Europe/Athens',
        dateFormat: 'DD/MM/YYYY',
        ownerId: UID_OWNER_1,
        hasDemoData: false,
        createdAt: nowISO,
        updatedAt: nowISO,
      });

      await adminDb.doc(`workspaces/${WS_1}/members/${UID_OWNER_1}`).set({
        userId: UID_OWNER_1,
        workspaceId: WS_1,
        workspaceName: 'Alpha Studio',
        email: 'owner1@rainbyte.studio',
        displayName: 'Alpha Owner',
        role: 'owner',
        addedBy: UID_OWNER_1,
        createdAt: nowISO,
        updatedAt: nowISO,
      });

      await adminDb.doc(`workspaces/${WS_1}/members/${UID_MEMBER_1}`).set({
        userId: UID_MEMBER_1,
        workspaceId: WS_1,
        workspaceName: 'Alpha Studio',
        email: 'member1@rainbyte.studio',
        displayName: 'Alpha Member',
        role: 'member',
        addedBy: UID_OWNER_1,
        createdAt: nowISO,
        updatedAt: nowISO,
      });

      await adminDb.doc(`workspaces/${WS_2}`).set({
        id: WS_2,
        name: 'Beta Studio',
        slug: 'beta-studio',
        logoText: 'BS',
        contactEmail: 'beta@rainbyte.studio',
        contactPhone: '',
        billingAddress: 'Athens, Greece',
        taxId: '',
        defaultCurrency: 'EUR',
        timezone: 'Europe/Athens',
        dateFormat: 'DD/MM/YYYY',
        ownerId: UID_OWNER_2,
        hasDemoData: false,
        createdAt: nowISO,
        updatedAt: nowISO,
      });

      await adminDb.doc(`workspaces/${WS_2}/members/${UID_OWNER_2}`).set({
        userId: UID_OWNER_2,
        workspaceId: WS_2,
        workspaceName: 'Beta Studio',
        email: 'owner2@rainbyte.studio',
        displayName: 'Beta Owner',
        role: 'owner',
        addedBy: UID_OWNER_2,
        createdAt: nowISO,
        updatedAt: nowISO,
      });

      // Portal configuration in WS_1 (all sections enabled by default)
      await adminDb.doc(`workspaces/${WS_1}/portal_config/settings`).set({
        workspaceId: WS_1,
        portalEnabled: true,
        allowClientAdminInviteMembers: true,
        sections: {
          services: true,
          requests: true,
          billing: true,
          projects: true,
          quotes: true,
        },
        branding: {
          studioDisplayName: 'Alpha Studio',
          logoText: 'AS',
          supportEmail: 'help@rainbyte.studio',
          supportPhone: '',
          welcomeMessage: 'Welcome to Alpha Studio Portal',
          defaultCurrency: 'EUR',
          dateFormat: 'DD/MM/YYYY',
        },
        updatedBy: UID_OWNER_1,
        updatedAt: nowISO,
      });

      // Portal Client Profiles for CLIENT_A and CLIENT_B in WS_1
      await adminDb.doc(`workspaces/${WS_1}/portal_clients/${CLIENT_A}`).set({
        clientId: CLIENT_A,
        workspaceId: WS_1,
        name: 'Kallisto Gallery',
        contactName: 'Elena Papadopoulou',
        email: 'admin@kallisto.gr',
        status: 'active',
        portalEnabled: true,
        updatedAt: nowISO,
      });

      await adminDb.doc(`workspaces/${WS_1}/portal_clients/${CLIENT_B}`).set({
        clientId: CLIENT_B,
        workspaceId: WS_1,
        name: 'Other Client Org',
        contactName: 'Other Admin',
        email: 'admin@other.gr',
        status: 'active',
        portalEnabled: true,
        updatedAt: nowISO,
      });

      // Active Client Admin and Client Member memberships for CLIENT_A in WS_1 (workspace-qualified IDs)
      const adminMemId = computeDeterministicClientMembershipId(WS_1, CLIENT_A, UID_CLIENT_ADMIN);
      const adminMemDoc = {
        id: adminMemId,
        workspaceId: WS_1,
        workspaceName: 'Alpha Studio',
        clientId: CLIENT_A,
        clientName: 'Kallisto Gallery',
        userId: UID_CLIENT_ADMIN,
        email: 'admin@kallisto.gr',
        displayName: 'Elena Papadopoulou',
        role: 'client_admin',
        status: 'active',
        createdAt: nowISO,
        updatedAt: nowISO,
      };
      await adminDb.doc(`workspaces/${WS_1}/client_memberships/${adminMemId}`).set(adminMemDoc);
      await adminDb.doc(`user_client_memberships/${adminMemId}`).set(adminMemDoc);

      const memberMemId = computeDeterministicClientMembershipId(WS_1, CLIENT_A, UID_CLIENT_MEMBER);
      const memberMemDoc = {
        id: memberMemId,
        workspaceId: WS_1,
        workspaceName: 'Alpha Studio',
        clientId: CLIENT_A,
        clientName: 'Kallisto Gallery',
        userId: UID_CLIENT_MEMBER,
        email: 'member@kallisto.gr',
        displayName: 'Nikos Member',
        role: 'client_member',
        status: 'active',
        createdAt: nowISO,
        updatedAt: nowISO,
      };
      await adminDb.doc(`workspaces/${WS_1}/client_memberships/${memberMemId}`).set(memberMemDoc);
      await adminDb.doc(`user_client_memberships/${memberMemId}`).set(memberMemDoc);

      // Active Client Admin for CLIENT_B in WS_1
      const otherMemId = computeDeterministicClientMembershipId(WS_1, CLIENT_B, UID_CLIENT_OTHER);
      const otherMemDoc = {
        id: otherMemId,
        workspaceId: WS_1,
        workspaceName: 'Alpha Studio',
        clientId: CLIENT_B,
        clientName: 'Other Client Org',
        userId: UID_CLIENT_OTHER,
        email: 'admin@other.gr',
        displayName: 'Other Admin',
        role: 'client_admin',
        status: 'active',
        createdAt: nowISO,
        updatedAt: nowISO,
      };
      await adminDb.doc(`workspaces/${WS_1}/client_memberships/${otherMemId}`).set(otherMemDoc);
      await adminDb.doc(`user_client_memberships/${otherMemId}`).set(otherMemDoc);

      // Seed Studio Private Records & Client Portal Projections in WS_1
      await adminDb.doc(`workspaces/${WS_1}/clients/${CLIENT_A}`).set({
        id: CLIENT_A,
        workspaceId: WS_1,
        name: 'Kallisto Gallery',
        contactName: 'Elena',
        email: 'admin@kallisto.gr',
        phone: '',
        billingAddress: '',
        taxId: '',
        notes: 'PRIVATE STUDIO CLIENT NOTES',
        status: 'active',
        isDemo: false,
        createdBy: UID_OWNER_1,
        createdAt: nowISO,
        updatedAt: nowISO,
      });

      await adminDb.doc(`workspaces/${WS_1}/portal_services/srv_1`).set({
        id: 'srv_1',
        workspaceId: WS_1,
        clientId: CLIENT_A,
        websiteId: 'web_1',
        websiteName: 'kallisto.gr',
        name: 'Managed Hosting',
        category: 'hosting',
        billingInterval: 'annual',
        status: 'active',
        startDate: '2026-01-01',
        coverageStartDate: '2026-01-01',
        coverageEndDate: '2026-12-31',
        nextRenewalDate: '2026-12-31',
        updatedAt: nowISO,
      });

      await adminDb.doc(`workspaces/${WS_1}/portal_service_pricing/srv_1`).set({
        id: 'srv_1',
        serviceId: 'srv_1',
        workspaceId: WS_1,
        clientId: CLIENT_A,
        sellingPriceMinor: 30000,
        priceMinor: 30000,
        currency: 'EUR',
        billingInterval: 'annual',
        paymentDueDate: '2026-12-15',
        relatedPaymentStatus: 'unpaid',
        updatedAt: nowISO,
      });

      await adminDb.doc(`workspaces/${WS_1}/portal_charges/chg_1`).set({
        id: 'chg_1',
        workspaceId: WS_1,
        clientId: CLIENT_A,
        sourceType: 'service_renewal',
        sourceId: 'srv_1',
        description: 'Annual Managed Hosting',
        issueDate: '2026-11-01',
        dueDate: '2026-12-15',
        currency: 'EUR',
        amountMinor: 30000,
        paidMinor: 10000,
        remainingMinor: 20000,
        status: 'partially_paid',
        isVoid: false,
        externalInvoiceRef: 'INV-100',
        updatedAt: nowISO,
      });

      await adminDb.doc(`workspaces/${WS_1}/portal_payments/pay_1`).set({
        id: 'pay_1',
        workspaceId: WS_1,
        clientId: CLIENT_A,
        chargeId: 'chg_1',
        amountMinor: 10000,
        currency: 'EUR',
        paymentDate: '2026-11-02',
        method: 'bank_transfer',
        reference: 'REF-1',
        isCorrection: false,
        createdAt: nowISO,
      });

      // Published vs Unpublished Portal Projects
      await adminDb.doc(`workspaces/${WS_1}/portal_projects/prj_pub`).set({
        id: 'prj_pub',
        workspaceId: WS_1,
        clientId: CLIENT_A,
        name: 'Published Redesign',
        projectType: 'website',
        status: 'in_progress',
        startDate: '2026-11-01',
        targetDate: '2026-12-20',
        isPublished: true,
        publicSummary: 'Client-visible summary',
        milestones: [],
        requestedActions: [],
        updatedAt: nowISO,
      });

      await adminDb.doc(`workspaces/${WS_1}/portal_projects/prj_unpub`).set({
        id: 'prj_unpub',
        workspaceId: WS_1,
        clientId: CLIENT_A,
        name: 'Draft Internal Project',
        projectType: 'custom',
        status: 'planned',
        startDate: '2026-11-01',
        targetDate: '2026-12-20',
        isPublished: false,
        publicSummary: 'Hidden from client',
        milestones: [],
        requestedActions: [],
        updatedAt: nowISO,
      });

      // Support Request + Private Internal Triage + Private Internal Note
      await adminDb.doc(`workspaces/${WS_1}/support_requests/req_1`).set({
        id: 'req_1',
        workspaceId: WS_1,
        clientId: CLIENT_A,
        clientName: 'Kallisto Gallery',
        requestNumber: 'REQ-2026-0001',
        category: 'support',
        subject: 'SSL question',
        description: 'Need help verifying certificate',
        clientUrgency: 'normal',
        status: 'new',
        createdBy: UID_CLIENT_MEMBER,
        createdAt: nowISO,
        updatedAt: nowISO,
      });

      await adminDb.doc(`workspaces/${WS_1}/support_request_internal/req_1`).set({
        id: 'req_1',
        requestId: 'req_1',
        workspaceId: WS_1,
        clientId: CLIENT_A,
        priority: 'high',
        assigneeName: 'Alpha Owner',
        timeSpentMinutes: 45,
        billingAssessment: 'included',
        linkedTaskId: '',
        linkedQuoteId: '',
        internalSummary: 'CONFIDENTIAL STUDIO TRIAGE',
        updatedAt: nowISO,
      });

      await adminDb.doc(`workspaces/${WS_1}/support_request_notes/note_1`).set({
        id: 'note_1',
        requestId: 'req_1',
        workspaceId: WS_1,
        clientId: CLIENT_A,
        authorUid: UID_OWNER_1,
        authorName: 'Alpha Owner',
        note: 'CONFIDENTIAL INTERNAL NOTE',
        createdAt: nowISO,
      });
    });

    it('1. Studio owner & member access vs. cross-workspace and cross-client denial', async () => {
      const owner1Db = authedDb(UID_OWNER_1, 'owner1@rainbyte.studio');
      const member1Db = authedDb(UID_MEMBER_1, 'member1@rainbyte.studio');
      const owner2Db = authedDb(UID_OWNER_2, 'owner2@rainbyte.studio');
      const clientAdminADb = authedDb(UID_CLIENT_ADMIN, 'admin@kallisto.gr');
      const clientAdminBDb = authedDb(UID_CLIENT_OTHER, 'admin@other.gr');

      // Studio owner & studio member in WS_1 can read studio records & internal triage
      await assertSucceeds(getDoc(doc(owner1Db, 'workspaces', WS_1, 'clients', CLIENT_A)));
      await assertSucceeds(getDoc(doc(member1Db, 'workspaces', WS_1, 'clients', CLIENT_A)));
      await assertSucceeds(
        getDoc(doc(member1Db, 'workspaces', WS_1, 'support_request_internal', 'req_1'))
      );

      // Studio owner of WS_2 is denied access to WS_1
      await assertFails(getDoc(doc(owner2Db, 'workspaces', WS_1, 'clients', CLIENT_A)));
      await assertFails(getDoc(doc(owner2Db, 'workspaces', WS_1, 'portal_services', 'srv_1')));

      // Client Admin of CLIENT_A can read CLIENT_A projections in WS_1
      await assertSucceeds(getDoc(doc(clientAdminADb, 'workspaces', WS_1, 'portal_services', 'srv_1')));

      // Client Admin of CLIENT_B in the SAME workspace WS_1 is denied access to CLIENT_A records
      await assertFails(getDoc(doc(clientAdminBDb, 'workspaces', WS_1, 'portal_services', 'srv_1')));
      await assertFails(getDoc(doc(clientAdminBDb, 'workspaces', WS_1, 'portal_charges', 'chg_1')));
      await assertFails(getDoc(doc(clientAdminBDb, 'workspaces', WS_1, 'support_requests', 'req_1')));
    });

    it('2. Client Admin vs. Client Member billing & quote restrictions', async () => {
      const clientAdminDb = authedDb(UID_CLIENT_ADMIN, 'admin@kallisto.gr');
      const clientMemberDb = authedDb(UID_CLIENT_MEMBER, 'member@kallisto.gr');

      // Both Client Admin and Client Member can read non-financial service projection and support requests
      await assertSucceeds(getDoc(doc(clientAdminDb, 'workspaces', WS_1, 'portal_services', 'srv_1')));
      await assertSucceeds(getDoc(doc(clientMemberDb, 'workspaces', WS_1, 'portal_services', 'srv_1')));
      await assertSucceeds(getDoc(doc(clientMemberDb, 'workspaces', WS_1, 'support_requests', 'req_1')));

      // Client Admin CAN read service pricing, charges, and payments
      await assertSucceeds(
        getDoc(doc(clientAdminDb, 'workspaces', WS_1, 'portal_service_pricing', 'srv_1'))
      );
      await assertSucceeds(getDoc(doc(clientAdminDb, 'workspaces', WS_1, 'portal_charges', 'chg_1')));
      await assertSucceeds(getDoc(doc(clientAdminDb, 'workspaces', WS_1, 'portal_payments', 'pay_1')));

      // Client Member is STRICTLY DENIED service pricing, charges, payments, and quotes
      await assertFails(
        getDoc(doc(clientMemberDb, 'workspaces', WS_1, 'portal_service_pricing', 'srv_1'))
      );
      await assertFails(getDoc(doc(clientMemberDb, 'workspaces', WS_1, 'portal_charges', 'chg_1')));
      await assertFails(getDoc(doc(clientMemberDb, 'workspaces', WS_1, 'portal_payments', 'pay_1')));
      await assertFails(
        getDocs(
          query(
            collection(clientMemberDb, 'workspaces', WS_1, 'portal_charges'),
            where('clientId', '==', CLIENT_A)
          )
        )
      );
    });

    it('3. Private internal notes, studio records, and unpublished projects are inaccessible to client users', async () => {
      const clientAdminDb = authedDb(UID_CLIENT_ADMIN, 'admin@kallisto.gr');

      // Client Admin cannot read internal support triage or internal notes
      await assertFails(
        getDoc(doc(clientAdminDb, 'workspaces', WS_1, 'support_request_internal', 'req_1'))
      );
      await assertFails(
        getDoc(doc(clientAdminDb, 'workspaces', WS_1, 'support_request_notes', 'note_1'))
      );

      // Client Admin cannot read studio clients, studio services, or studio expenses
      await assertFails(getDoc(doc(clientAdminDb, 'workspaces', WS_1, 'clients', CLIENT_A)));
      await assertFails(getDocs(collection(clientAdminDb, 'workspaces', WS_1, 'expenses')));

      // Client Admin can read published project, but is DENIED unpublished project
      await assertSucceeds(
        getDoc(doc(clientAdminDb, 'workspaces', WS_1, 'portal_projects', 'prj_pub'))
      );
      await assertFails(
        getDoc(doc(clientAdminDb, 'workspaces', WS_1, 'portal_projects', 'prj_unpub'))
      );
    });

    it('4. Disabled workspace portal, disabled client portal, and disabled section restrictions', async () => {
      const clientAdminDb = authedDb(UID_CLIENT_ADMIN, 'admin@kallisto.gr');

      // Disable 'billing' section only
      await adminDb.doc(`workspaces/${WS_1}/portal_config/settings`).update({
        'sections.billing': false,
      });
      await assertFails(getDoc(doc(clientAdminDb, 'workspaces', WS_1, 'portal_charges', 'chg_1')));
      // 'services' section still works
      await assertSucceeds(getDoc(doc(clientAdminDb, 'workspaces', WS_1, 'portal_services', 'srv_1')));

      // Disable client portal for CLIENT_A
      await adminDb.doc(`workspaces/${WS_1}/portal_clients/${CLIENT_A}`).update({
        portalEnabled: false,
      });
      await assertFails(getDoc(doc(clientAdminDb, 'workspaces', WS_1, 'portal_services', 'srv_1')));

      // Re-enable client portal, but disable workspace portal globally
      await adminDb.doc(`workspaces/${WS_1}/portal_clients/${CLIENT_A}`).update({
        portalEnabled: true,
      });
      await adminDb.doc(`workspaces/${WS_1}/portal_config/settings`).update({
        portalEnabled: false,
      });
      await assertFails(getDoc(doc(clientAdminDb, 'workspaces', WS_1, 'portal_services', 'srv_1')));
    });

    it('5. Revoked membership immediate denial and rejection of non-workspace-qualified membership IDs', async () => {
      const clientAdminDb = authedDb(UID_CLIENT_ADMIN, 'admin@kallisto.gr');
      const adminMemId = computeDeterministicClientMembershipId(WS_1, CLIENT_A, UID_CLIENT_ADMIN);

      // Active initially
      await assertSucceeds(getDoc(doc(clientAdminDb, 'workspaces', WS_1, 'portal_services', 'srv_1')));

      // Revoke workspace-qualified membership
      await adminDb.doc(`workspaces/${WS_1}/client_memberships/${adminMemId}`).update({
        status: 'revoked',
      });
      await assertFails(getDoc(doc(clientAdminDb, 'workspaces', WS_1, 'portal_services', 'srv_1')));
      await assertFails(getDoc(doc(clientAdminDb, 'workspaces', WS_1, 'portal_charges', 'chg_1')));

      // Non-workspace-qualified membership ID (`${clientId}_${userId}`) is NOT recognized by rules
      const nonCanonicalUid = 'uid_non_canonical_client';
      const nonCanonicalMemId = `${CLIENT_A}_${nonCanonicalUid}`;
      const nonCanonicalDb = authedDb(nonCanonicalUid, 'noncanonical@kallisto.gr');

      await adminDb.doc(`workspaces/${WS_1}/client_memberships/${nonCanonicalMemId}`).set({
        id: nonCanonicalMemId,
        workspaceId: WS_1,
        workspaceName: 'Alpha Studio',
        clientId: CLIENT_A,
        clientName: 'Kallisto Gallery',
        userId: nonCanonicalUid,
        email: 'noncanonical@kallisto.gr',
        displayName: 'Non-Canonical User',
        role: 'client_member',
        status: 'active',
        createdAt: '2026-10-01T00:00:00.000Z',
        updatedAt: '2026-10-01T00:00:00.000Z',
      });

      await assertFails(getDoc(doc(nonCanonicalDb, 'workspaces', WS_1, 'portal_services', 'srv_1')));
    });

    it('6. Direct unauthorized membership writes & client_invitations reads/lists are blocked by Firestore rules', async () => {
      const prospectDb = authedDb(UID_PROSPECT, 'prospect@kallisto.gr');
      const clientMemberDb = authedDb(UID_CLIENT_MEMBER, 'member@kallisto.gr');
      const nowISO = '2026-11-05T10:00:00.000Z';

      // Seed a pending invitation in WS_1
      const rawToken = 'secret-raw-token-for-prospect-12345';
      const tokenHash = hashInvitationTokenSync(rawToken);
      await adminDb.doc(`workspaces/${WS_1}/client_invitations/cinv_test_1`).set({
        id: 'cinv_test_1',
        workspaceId: WS_1,
        clientId: CLIENT_A,
        clientName: 'Kallisto Gallery',
        workspaceName: 'Alpha Studio',
        email: 'prospect@kallisto.gr',
        role: 'client_member',
        tokenHash,
        status: 'pending',
        expiresAt: '2026-11-12T23:59:59.000Z',
        invitedByUid: UID_OWNER_1,
        invitedByName: 'Alpha Owner',
        createdAt: nowISO,
        updatedAt: nowISO,
      });

      // Prospective client user CANNOT read or list client_invitations (tokenHash is never exposed)
      await assertFails(
        getDoc(doc(prospectDb, 'workspaces', WS_1, 'client_invitations', 'cinv_test_1'))
      );
      await assertFails(
        getDocs(
          query(
            collection(prospectDb, 'workspaces', WS_1, 'client_invitations'),
            where('email', '==', 'prospect@kallisto.gr')
          )
        )
      );

      // Prospective client user CANNOT bypass backend endpoint to create membership directly in Firestore
      const targetMemId = computeDeterministicClientMembershipId(WS_1, CLIENT_A, UID_PROSPECT);
      const forgedMembership = {
        id: targetMemId,
        workspaceId: WS_1,
        workspaceName: 'Alpha Studio',
        clientId: CLIENT_A,
        clientName: 'Kallisto Gallery',
        userId: UID_PROSPECT,
        email: 'prospect@kallisto.gr',
        displayName: 'Prospect User',
        role: 'client_admin',
        status: 'active',
        invitationId: 'cinv_test_1',
        createdAt: nowISO,
        updatedAt: nowISO,
      };

      const bypassBatch = writeBatch(prospectDb);
      bypassBatch.set(
        doc(prospectDb, 'workspaces', WS_1, 'client_memberships', targetMemId),
        forgedMembership
      );
      bypassBatch.set(doc(prospectDb, 'user_client_memberships', targetMemId), forgedMembership);
      await assertFails(bypassBatch.commit());

      // Existing Client Member CANNOT elevate their own role to client_admin
      const memberMemId = computeDeterministicClientMembershipId(WS_1, CLIENT_A, UID_CLIENT_MEMBER);
      const elevateBatch = writeBatch(clientMemberDb);
      elevateBatch.update(
        doc(clientMemberDb, 'workspaces', WS_1, 'client_memberships', memberMemId),
        { role: 'client_admin', updatedAt: nowISO }
      );
      elevateBatch.update(doc(clientMemberDb, 'user_client_memberships', memberMemId), {
        role: 'client_admin',
        updatedAt: nowISO,
      });
      await assertFails(elevateBatch.commit());
    });

    it('7. Trusted backend invitation redemption: token verification, server-time expiration, replay, revoked user rejection, cross-workspace same-clientId isolation, and concurrent redemption', async () => {
      const nowMs = Date.parse('2026-11-05T12:00:00.000Z');
      const rawToken = 'valid-single-use-token-alpha-999-secure-64-chars-minimum-length';
      const tokenHash = hashInvitationTokenSync(rawToken);

      await adminDb.doc(`workspaces/${WS_1}/client_invitations/cinv_valid`).set({
        id: 'cinv_valid',
        workspaceId: WS_1,
        clientId: CLIENT_A,
        clientName: 'Kallisto Gallery',
        workspaceName: 'Alpha Studio',
        email: 'invitee@kallisto.gr',
        role: 'client_admin',
        tokenHash,
        status: 'pending',
        expiresAt: '2026-11-12T23:59:59.000Z',
        invitedByUid: UID_OWNER_1,
        invitedByName: 'Alpha Owner',
        createdAt: '2026-11-05T10:00:00.000Z',
        updatedAt: '2026-11-05T10:00:00.000Z',
      });

      // 7a. Preview rejects wrong token and strips tokenHash on valid token
      await expect(
        previewClientInvitationOnServer({
          db: adminDb,
          workspaceId: WS_1,
          invitationId: 'cinv_valid',
          rawToken: 'wrong-token-value-with-valid-length-000000000000',
          serverNowMs: nowMs,
        })
      ).rejects.toMatchObject({ code: 'INVALID_TOKEN' });

      const preview = await previewClientInvitationOnServer({
        db: adminDb,
        workspaceId: WS_1,
        invitationId: 'cinv_valid',
        rawToken,
        serverNowMs: nowMs,
      });
      expect(preview.clientName).toBe('Kallisto Gallery');
      expect((preview as any).tokenHash).toBeUndefined();

      // 7b. Reject unverified email, email mismatch, and wrong token on redemption
      await expect(
        redeemClientInvitationOnServer({
          db: adminDb,
          workspaceId: WS_1,
          invitationId: 'cinv_valid',
          rawToken,
          caller: {
            uid: UID_PROSPECT,
            email: 'invitee@kallisto.gr',
            emailVerified: false,
            displayName: 'Invitee',
          },
          serverNowMs: nowMs,
        })
      ).rejects.toMatchObject({ code: 'EMAIL_NOT_VERIFIED' });

      await expect(
        redeemClientInvitationOnServer({
          db: adminDb,
          workspaceId: WS_1,
          invitationId: 'cinv_valid',
          rawToken,
          caller: {
            uid: UID_PROSPECT,
            email: 'someone-else@kallisto.gr',
            emailVerified: true,
            displayName: 'Wrong Email',
          },
          serverNowMs: nowMs,
        })
      ).rejects.toMatchObject({ code: 'EMAIL_MISMATCH' });

      await expect(
        redeemClientInvitationOnServer({
          db: adminDb,
          workspaceId: WS_1,
          invitationId: 'cinv_valid',
          rawToken: 'forged-token-value-with-32-plus-characters-123456',
          caller: {
            uid: UID_PROSPECT,
            email: 'invitee@kallisto.gr',
            emailVerified: true,
            displayName: 'Invitee',
          },
          serverNowMs: nowMs,
        })
      ).rejects.toMatchObject({ code: 'INVALID_TOKEN' });

      // 7c. Reject server-time expired invitation (even if status is still 'pending')
      const expiredServerMs = Date.parse('2026-11-20T00:00:00.000Z');
      await expect(
        redeemClientInvitationOnServer({
          db: adminDb,
          workspaceId: WS_1,
          invitationId: 'cinv_valid',
          rawToken,
          caller: {
            uid: UID_PROSPECT,
            email: 'invitee@kallisto.gr',
            emailVerified: true,
            displayName: 'Invitee',
          },
          serverNowMs: expiredServerMs,
        })
      ).rejects.toMatchObject({ code: 'INVITATION_EXPIRED' });

      // 7d. Concurrent redemption safety (5 simultaneous calls with Promise.all)
      const concurrentResults = await Promise.all(
        Array.from({ length: 5 }, () =>
          redeemClientInvitationOnServer({
            db: adminDb,
            workspaceId: WS_1,
            invitationId: 'cinv_valid',
            rawToken,
            caller: {
              uid: UID_PROSPECT,
              email: 'invitee@kallisto.gr',
              emailVerified: true,
              displayName: 'Invitee User',
            },
            serverNowMs: nowMs,
          })
        )
      );

      const expectedMemId = computeDeterministicClientMembershipId(WS_1, CLIENT_A, UID_PROSPECT);
      for (const res of concurrentResults) {
        expect(res.membership.id).toBe(expectedMemId);
        expect(res.membership.status).toBe('active');
        expect(res.membership.role).toBe('client_admin');
      }

      // Verify invitation is marked accepted and both workspace & user_client_memberships exist
      const invAfter = (
        await adminDb.doc(`workspaces/${WS_1}/client_invitations/cinv_valid`).get()
      ).data();
      expect(invAfter?.status).toBe('accepted');
      expect(invAfter?.acceptedByUid).toBe(UID_PROSPECT);

      // Replay with another user account (even with the same email & valid token) after acceptance is rejected
      await expect(
        redeemClientInvitationOnServer({
          db: adminDb,
          workspaceId: WS_1,
          invitationId: 'cinv_valid',
          rawToken,
          caller: {
            uid: 'uid_different_attacker_account',
            email: 'invitee@kallisto.gr',
            emailVerified: true,
            displayName: 'Attacker Replay',
          },
          serverNowMs: nowMs,
        })
      ).rejects.toMatchObject({ code: 'INVITATION_ALREADY_USED' });

      // 7e. Cross-workspace same-clientId (`demo_cli_kallisto`) isolation test:
      // Redeeming an invitation for `demo_cli_kallisto` in WS_2 creates a distinct membership
      // and NEVER overwrites the user's membership in WS_1.
      const ws2Token = 'valid-token-beta-workspace-777-secure-32-plus-chars';
      await adminDb.doc(`workspaces/${WS_2}/client_invitations/cinv_ws2`).set({
        id: 'cinv_ws2',
        workspaceId: WS_2,
        clientId: CLIENT_A, // Same clientId `demo_cli_kallisto` in a second workspace!
        clientName: 'Kallisto Gallery (Beta)',
        workspaceName: 'Beta Studio',
        email: 'invitee@kallisto.gr',
        role: 'client_member',
        tokenHash: hashInvitationTokenSync(ws2Token),
        status: 'pending',
        expiresAt: '2026-11-12T23:59:59.000Z',
        invitedByUid: UID_OWNER_2,
        invitedByName: 'Beta Owner',
        createdAt: '2026-11-05T10:00:00.000Z',
        updatedAt: '2026-11-05T10:00:00.000Z',
      });

      const ws2Redemption = await redeemClientInvitationOnServer({
        db: adminDb,
        workspaceId: WS_2,
        invitationId: 'cinv_ws2',
        rawToken: ws2Token,
        caller: {
          uid: UID_PROSPECT,
          email: 'invitee@kallisto.gr',
          emailVerified: true,
          displayName: 'Invitee User',
        },
        serverNowMs: nowMs,
      });

      const ws2MemId = computeDeterministicClientMembershipId(WS_2, CLIENT_A, UID_PROSPECT);
      expect(ws2Redemption.membership.id).toBe(ws2MemId);
      expect(ws2MemId).not.toBe(expectedMemId);

      // Both user_client_memberships exist independently with their respective roles
      const ws1UserMem = (await adminDb.doc(`user_client_memberships/${expectedMemId}`).get()).data();
      const ws2UserMem = (await adminDb.doc(`user_client_memberships/${ws2MemId}`).get()).data();
      expect(ws1UserMem?.workspaceId).toBe(WS_1);
      expect(ws1UserMem?.role).toBe('client_admin');
      expect(ws2UserMem?.workspaceId).toBe(WS_2);
      expect(ws2UserMem?.role).toBe('client_member');

      // 7f. Revoked user CANNOT restore access using an old or new invitation
      await adminDb.doc(`workspaces/${WS_1}/client_memberships/${expectedMemId}`).update({
        status: 'revoked',
      });
      await adminDb.doc(`user_client_memberships/${expectedMemId}`).update({
        status: 'revoked',
      });

      const newInviteToken = 'fresh-invite-for-revoked-user-with-32-plus-characters';
      await adminDb.doc(`workspaces/${WS_1}/client_invitations/cinv_for_revoked`).set({
        id: 'cinv_for_revoked',
        workspaceId: WS_1,
        clientId: CLIENT_A,
        clientName: 'Kallisto Gallery',
        workspaceName: 'Alpha Studio',
        email: 'invitee@kallisto.gr',
        role: 'client_member',
        tokenHash: hashInvitationTokenSync(newInviteToken),
        status: 'pending',
        expiresAt: '2026-11-12T23:59:59.000Z',
        invitedByUid: UID_OWNER_1,
        invitedByName: 'Alpha Owner',
        createdAt: '2026-11-05T11:00:00.000Z',
        updatedAt: '2026-11-05T11:00:00.000Z',
      });

      await expect(
        redeemClientInvitationOnServer({
          db: adminDb,
          workspaceId: WS_1,
          invitationId: 'cinv_for_revoked',
          rawToken: newInviteToken,
          caller: {
            uid: UID_PROSPECT,
            email: 'invitee@kallisto.gr',
            emailVerified: true,
            displayName: 'Invitee User',
          },
          serverNowMs: nowMs,
        })
      ).rejects.toMatchObject({ code: 'MEMBERSHIP_REVOKED' });
    });

    it('8. Quote decision authorization, projection consistency, and protection against tampering with unrelated quote fields', async () => {
      const nowISO = '2026-11-05T10:00:00.000Z';
      const quoteId = 'quo_live_1';

      const baseStudioQuote = {
        id: quoteId,
        workspaceId: WS_1,
        quoteNumber: 'Q-2026-001',
        rootQuoteId: quoteId,
        revisionNumber: 1,
        isCurrentRevision: true,
        previousRevisionQuoteId: '',
        supersededByQuoteId: '',
        clientId: CLIENT_A,
        title: 'Website Rebuild',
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
        scopeAndDeliverables: 'Full build',
        exclusions: 'Copywriting',
        paymentTerms: '50% deposit',
        recurringStartConditions: 'On launch',
        taxHandlingStatement: 'Excludes VAT',
        clientFacingNotes: 'Thank you',
        internalNotes: 'CONFIDENTIAL MARGIN NOTE',
        issuerSnapshot: null,
        clientSnapshot: null,
        sentAt: nowISO,
        sentBy: UID_OWNER_1,
        decisionAt: '',
        decisionDate: '',
        decisionBy: '',
        decisionByName: '',
        decisionReference: '',
        conversion: null,
        isDemo: false,
        createdBy: UID_OWNER_1,
        updatedBy: UID_OWNER_1,
        createdAt: nowISO,
        updatedAt: nowISO,
      };

      const basePortalQuote = {
        id: quoteId,
        workspaceId: WS_1,
        clientId: CLIENT_A,
        quoteNumber: 'Q-2026-001',
        rootQuoteId: quoteId,
        revisionNumber: 1,
        isCurrentRevision: true,
        supersededByQuoteId: '',
        title: 'Website Rebuild',
        currency: 'EUR',
        issueDate: '2026-11-01',
        validUntilDate: '2026-12-01',
        status: 'sent',
        lineItems: [],
        oneTimeTotalMinor: 150000,
        recurringMonthlyMinor: 0,
        recurringAnnualMinor: 25000,
        recurringBiennialMinor: 0,
        scopeAndDeliverables: 'Full build',
        exclusions: 'Copywriting',
        paymentTerms: '50% deposit',
        recurringStartConditions: 'On launch',
        taxHandlingStatement: 'Excludes VAT',
        clientFacingNotes: 'Thank you',
        issuerSnapshot: null,
        clientSnapshot: null,
        sentAt: nowISO,
        decisionAt: '',
        decisionDate: '',
        decisionBy: '',
        decisionByName: '',
        decisionReference: '',
        updatedBy: UID_OWNER_1,
        updatedAt: nowISO,
      };

      await adminDb.doc(`workspaces/${WS_1}/quotes/${quoteId}`).set(baseStudioQuote);
      await adminDb.doc(`workspaces/${WS_1}/portal_quotes/${quoteId}`).set(basePortalQuote);

      const clientAdminDb = authedDb(UID_CLIENT_ADMIN, 'admin@kallisto.gr');
      const clientMemberDb = authedDb(UID_CLIENT_MEMBER, 'member@kallisto.gr');
      const owner1Db = authedDb(UID_OWNER_1, 'owner1@rainbyte.studio');

      // 8a. Client Member CANNOT accept or decline quotes
      const memberBatch = writeBatch(clientMemberDb);
      memberBatch.update(doc(clientMemberDb, 'workspaces', WS_1, 'quotes', quoteId), {
        status: 'accepted',
        decisionAt: nowISO,
        decisionDate: '2026-11-05',
        decisionBy: UID_CLIENT_MEMBER,
        decisionByName: 'Nikos Member',
        decisionReference: 'Approved',
        updatedBy: UID_CLIENT_MEMBER,
        updatedAt: nowISO,
      });
      memberBatch.update(doc(clientMemberDb, 'workspaces', WS_1, 'portal_quotes', quoteId), {
        status: 'accepted',
        decisionAt: nowISO,
        decisionDate: '2026-11-05',
        decisionBy: UID_CLIENT_MEMBER,
        decisionByName: 'Nikos Member',
        decisionReference: 'Approved',
        updatedBy: UID_CLIENT_MEMBER,
        updatedAt: nowISO,
      });
      await assertFails(memberBatch.commit());

      // 8b. Client Admin CANNOT modify unrelated authoritative quote fields (e.g., oneTimeTotalMinor or internalNotes)
      const tamperBatch = writeBatch(clientAdminDb);
      tamperBatch.update(doc(clientAdminDb, 'workspaces', WS_1, 'quotes', quoteId), {
        status: 'accepted',
        oneTimeTotalMinor: 100, // Tampering with price!
        decisionAt: nowISO,
        decisionDate: '2026-11-05',
        decisionBy: UID_CLIENT_ADMIN,
        decisionByName: 'Elena Papadopoulou',
        decisionReference: 'Approved',
        updatedBy: UID_CLIENT_ADMIN,
        updatedAt: nowISO,
      });
      tamperBatch.update(doc(clientAdminDb, 'workspaces', WS_1, 'portal_quotes', quoteId), {
        status: 'accepted',
        decisionAt: nowISO,
        decisionDate: '2026-11-05',
        decisionBy: UID_CLIENT_ADMIN,
        decisionByName: 'Elena Papadopoulou',
        decisionReference: 'Approved',
        updatedBy: UID_CLIENT_ADMIN,
        updatedAt: nowISO,
      });
      await assertFails(tamperBatch.commit());

      // 8c. Studio member CANNOT update quotes/{quoteId} status without synchronizing portal_quotes/{quoteId}
      await assertFails(
        updateDoc(doc(owner1Db, 'workspaces', WS_1, 'quotes', quoteId), {
          status: 'declined',
          decisionAt: nowISO,
          decisionDate: '2026-11-05',
          decisionBy: UID_OWNER_1,
          decisionByName: 'Alpha Owner',
          decisionReference: 'Declined',
          updatedBy: UID_OWNER_1,
          updatedAt: nowISO,
        })
      );

      // 8d. Client Admin CAN atomically accept the current sent quote across both documents
      const acceptBatch = writeBatch(clientAdminDb);
      acceptBatch.update(doc(clientAdminDb, 'workspaces', WS_1, 'quotes', quoteId), {
        status: 'accepted',
        decisionAt: nowISO,
        decisionDate: '2026-11-05',
        decisionBy: UID_CLIENT_ADMIN,
        decisionByName: 'Elena Papadopoulou',
        decisionReference: 'Approved in portal',
        updatedBy: UID_CLIENT_ADMIN,
        updatedAt: nowISO,
      });
      acceptBatch.update(doc(clientAdminDb, 'workspaces', WS_1, 'portal_quotes', quoteId), {
        status: 'accepted',
        decisionAt: nowISO,
        decisionDate: '2026-11-05',
        decisionBy: UID_CLIENT_ADMIN,
        decisionByName: 'Elena Papadopoulou',
        decisionReference: 'Approved in portal',
        updatedBy: UID_CLIENT_ADMIN,
        updatedAt: nowISO,
      });
      await assertSucceeds(acceptBatch.commit());

      // 8e. Conflicting subsequent decision attempt (e.g., trying to change accepted -> declined) is denied
      const flipBatch = writeBatch(clientAdminDb);
      flipBatch.update(doc(clientAdminDb, 'workspaces', WS_1, 'quotes', quoteId), {
        status: 'declined',
        updatedBy: UID_CLIENT_ADMIN,
        updatedAt: '2026-11-05T11:00:00.000Z',
      });
      flipBatch.update(doc(clientAdminDb, 'workspaces', WS_1, 'portal_quotes', quoteId), {
        status: 'declined',
        updatedBy: UID_CLIENT_ADMIN,
        updatedAt: '2026-11-05T11:00:00.000Z',
      });
      await assertFails(flipBatch.commit());
    });

    it('9. Backend Express HTTP handler integration (/api/portal/invitations/preview & /redeem) and published URL resolution', async () => {
      // 9a. Single normal environment target & published invitation URL guards (never point to AI Studio preview)
      const normalBackendCfg = loadFirebaseAppletConfig({} as unknown as NodeJS.ProcessEnv);
      expect(normalBackendCfg).toEqual({
        projectId: 'gen-lang-client-0745142337',
        firestoreDatabaseId: 'ai-studio-cc5e9d77-8fc2-4d44-9d66-6d8be37ccead',
      });

      // Preview hosts (ais-dev-* and ais-pre-*) are never used as the invitation origin
      expect(
        resolveCanonicalPortalOrigin({
          appUrl: 'https://ais-dev-tkej3bdrtlsk4wdsdddurm-618018389009.europe-west2.run.app',
          windowOrigin: 'https://ais-pre-tkej3bdrtlsk4wdsdddurm-618018389009.europe-west2.run.app',
        })
      ).toBe('');

      const publishedOrigin = resolveCanonicalPortalOrigin({
        appUrl: 'https://yillee-863803713738.europe-west2.run.app/',
        windowOrigin: 'https://ais-dev-tkej3bdrtlsk4wdsdddurm-618018389009.europe-west2.run.app',
      });
      expect(publishedOrigin).toBe('https://yillee-863803713738.europe-west2.run.app');
      const generatedPublishedInviteUrl = buildPortalInvitationUrl(
        publishedOrigin,
        WS_1,
        'cinv_http_valid',
        'raw_token_123'
      );
      expect(generatedPublishedInviteUrl).toBe(
        `https://yillee-863803713738.europe-west2.run.app/?portal_invite=${WS_1}.cinv_http_valid.raw_token_123`
      );
      expect(
        buildPortalInvitationUrl(
          'https://ais-pre-tkej3bdrtlsk4wdsdddurm-618018389009.europe-west2.run.app',
          WS_1,
          'cinv_http_valid',
          'raw_token_123'
        )
      ).toBe(`/?portal_invite=${WS_1}.cinv_http_valid.raw_token_123`);

      // 9b. Mount the actual Express invitation API router on an ephemeral HTTP server
      const tokenDirectory: Record<
        string,
        { uid: string; email?: string; email_verified?: boolean; name?: string }
      > = {
        'valid-prospect-jwt': {
          uid: UID_PROSPECT,
          email: 'http-invitee@kallisto.gr',
          email_verified: true,
          name: 'HTTP Invitee User',
        },
        'unverified-email-jwt': {
          uid: UID_PROSPECT,
          email: 'http-invitee@kallisto.gr',
          email_verified: false,
          name: 'Unverified User',
        },
        'wrong-email-jwt': {
          uid: 'uid_wrong_email',
          email: 'intruder@other.org',
          email_verified: true,
          name: 'Wrong Email User',
        },
        'replay-attacker-jwt': {
          uid: 'uid_replay_attacker',
          email: 'http-invitee@kallisto.gr',
          email_verified: true,
          name: 'Replay Attacker',
        },
      };

      const app = express();
      app.use(
        '/api',
        createInvitationApiRouter(adminDb, adminApp, async (idToken: string) => {
          const entry = tokenDirectory[idToken];
          if (!entry) {
            throw new Error('Firebase ID token verification failed');
          }
          return entry;
        })
      );

      const server = http.createServer(app);
      await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
      const { port } = server.address() as AddressInfo;
      const baseUrl = `http://127.0.0.1:${port}/api/portal/invitations`;

      try {
        const rawValidToken = 'http-valid-token-secret-99999999999999999999';
        const rawExpiredToken = 'http-expired-token-secret-888888888888888888';
        const rawRevokedToken = 'http-revoked-token-secret-777777777777777777';

        const futureISO = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
        const pastISO = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
        const createdISO = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();

        await adminDb.doc(`workspaces/${WS_1}/client_invitations/cinv_http_valid`).set({
          id: 'cinv_http_valid',
          workspaceId: WS_1,
          clientId: CLIENT_A,
          clientName: 'Kallisto Gallery',
          workspaceName: 'Alpha Studio',
          email: 'http-invitee@kallisto.gr',
          role: 'client_admin',
          tokenHash: hashInvitationTokenSync(rawValidToken),
          status: 'pending',
          expiresAt: futureISO,
          invitedByUid: UID_OWNER_1,
          invitedByName: 'Alpha Owner',
          createdAt: createdISO,
          updatedAt: createdISO,
        });

        await adminDb.doc(`workspaces/${WS_1}/client_invitations/cinv_http_expired`).set({
          id: 'cinv_http_expired',
          workspaceId: WS_1,
          clientId: CLIENT_A,
          clientName: 'Kallisto Gallery',
          workspaceName: 'Alpha Studio',
          email: 'http-invitee@kallisto.gr',
          role: 'client_member',
          tokenHash: hashInvitationTokenSync(rawExpiredToken),
          status: 'pending',
          expiresAt: pastISO,
          invitedByUid: UID_OWNER_1,
          invitedByName: 'Alpha Owner',
          createdAt: createdISO,
          updatedAt: createdISO,
        });

        await adminDb.doc(`workspaces/${WS_1}/client_invitations/cinv_http_revoked`).set({
          id: 'cinv_http_revoked',
          workspaceId: WS_1,
          clientId: CLIENT_A,
          clientName: 'Kallisto Gallery',
          workspaceName: 'Alpha Studio',
          email: 'http-invitee@kallisto.gr',
          role: 'client_member',
          tokenHash: hashInvitationTokenSync(rawRevokedToken),
          status: 'revoked',
          expiresAt: futureISO,
          revokedAt: createdISO,
          revokedByUid: UID_OWNER_1,
          invitedByUid: UID_OWNER_1,
          invitedByName: 'Alpha Owner',
          createdAt: createdISO,
          updatedAt: createdISO,
        });

        // 1. Valid HTTP preview returns 200 OK without exposing tokenHash or invitee email to unauthenticated callers
        const previewOkRes = await fetch(`${baseUrl}/preview`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            workspaceId: WS_1,
            invitationId: 'cinv_http_valid',
            rawToken: rawValidToken,
          }),
        });
        expect(previewOkRes.status).toBe(200);
        const previewOkBody = await previewOkRes.json();
        expect(previewOkBody.preview.clientName).toBe('Kallisto Gallery');
        expect(previewOkBody.preview.role).toBe('client_admin');
        expect('tokenHash' in previewOkBody.preview).toBe(false);
        expect('email' in previewOkBody.preview).toBe(false);

        // 2. Incorrect token rejected on HTTP preview (403 INVALID_TOKEN) and HTTP redeem (403 INVALID_TOKEN)
        const previewBadTokenRes = await fetch(`${baseUrl}/preview`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            workspaceId: WS_1,
            invitationId: 'cinv_http_valid',
            rawToken: 'forged-wrong-token',
          }),
        });
        expect(previewBadTokenRes.status).toBe(403);
        expect((await previewBadTokenRes.json()).code).toBe('INVALID_TOKEN');

        const redeemBadTokenRes = await fetch(`${baseUrl}/redeem`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer valid-prospect-jwt',
          },
          body: JSON.stringify({
            workspaceId: WS_1,
            invitationId: 'cinv_http_valid',
            rawToken: 'forged-wrong-token',
          }),
        });
        expect(redeemBadTokenRes.status).toBe(403);
        expect((await redeemBadTokenRes.json()).code).toBe('INVALID_TOKEN');

        // 3. Missing or invalid Authorization Bearer token rejected (401)
        const noAuthRes = await fetch(`${baseUrl}/redeem`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            workspaceId: WS_1,
            invitationId: 'cinv_http_valid',
            rawToken: rawValidToken,
          }),
        });
        expect(noAuthRes.status).toBe(401);
        expect((await noAuthRes.json()).code).toBe('MISSING_AUTH_TOKEN');

        const badJwtRes = await fetch(`${baseUrl}/redeem`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer forged-jwt-token',
          },
          body: JSON.stringify({
            workspaceId: WS_1,
            invitationId: 'cinv_http_valid',
            rawToken: rawValidToken,
          }),
        });
        expect(badJwtRes.status).toBe(401);
        expect((await badJwtRes.json()).code).toBe('INVALID_AUTH_TOKEN');

        // 4. Expired invitation rejected on HTTP redeem (410 INVITATION_EXPIRED)
        const expiredRes = await fetch(`${baseUrl}/redeem`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer valid-prospect-jwt',
          },
          body: JSON.stringify({
            workspaceId: WS_1,
            invitationId: 'cinv_http_expired',
            rawToken: rawExpiredToken,
          }),
        });
        expect(expiredRes.status).toBe(410);
        expect((await expiredRes.json()).code).toBe('INVITATION_EXPIRED');

        // 5. Wrong email (403 EMAIL_MISMATCH) and unverified email (403 EMAIL_NOT_VERIFIED) rejected on HTTP redeem
        const unverifiedRes = await fetch(`${baseUrl}/redeem`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer unverified-email-jwt',
          },
          body: JSON.stringify({
            workspaceId: WS_1,
            invitationId: 'cinv_http_valid',
            rawToken: rawValidToken,
          }),
        });
        expect(unverifiedRes.status).toBe(403);
        expect((await unverifiedRes.json()).code).toBe('EMAIL_NOT_VERIFIED');

        const wrongEmailRes = await fetch(`${baseUrl}/redeem`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer wrong-email-jwt',
          },
          body: JSON.stringify({
            workspaceId: WS_1,
            invitationId: 'cinv_http_valid',
            rawToken: rawValidToken,
          }),
        });
        expect(wrongEmailRes.status).toBe(403);
        expect((await wrongEmailRes.json()).code).toBe('EMAIL_MISMATCH');

        // 6. Revoked invitation rejected on HTTP redeem (410 INVITATION_REVOKED)
        const revokedInvRes = await fetch(`${baseUrl}/redeem`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer valid-prospect-jwt',
          },
          body: JSON.stringify({
            workspaceId: WS_1,
            invitationId: 'cinv_http_revoked',
            rawToken: rawRevokedToken,
          }),
        });
        expect(revokedInvRes.status).toBe(410);
        expect((await revokedInvRes.json()).code).toBe('INVITATION_REVOKED');

        // 7. Concurrent HTTP redemption requests + retry idempotency + consistent membership creation
        const concurrentHttpResponses = await Promise.all(
          Array.from({ length: 5 }, () =>
            fetch(`${baseUrl}/redeem`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: 'Bearer valid-prospect-jwt',
              },
              body: JSON.stringify({
                workspaceId: WS_1,
                invitationId: 'cinv_http_valid',
                rawToken: rawValidToken,
              }),
            })
          )
        );

        const expectedMemId = computeDeterministicClientMembershipId(WS_1, CLIENT_A, UID_PROSPECT);
        for (const resp of concurrentHttpResponses) {
          expect(resp.status).toBe(200);
          const payload = await resp.json();
          expect(payload.membership.id).toBe(expectedMemId);
          expect(payload.membership.workspaceId).toBe(WS_1);
          expect(payload.membership.clientId).toBe(CLIENT_A);
          expect(payload.membership.role).toBe('client_admin');
          expect(payload.membership.status).toBe('active');
        }

        // Subsequent HTTP retry by the same user returns 200 OK with alreadyAccepted: true
        const retryRes = await fetch(`${baseUrl}/redeem`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer valid-prospect-jwt',
          },
          body: JSON.stringify({
            workspaceId: WS_1,
            invitationId: 'cinv_http_valid',
            rawToken: rawValidToken,
          }),
        });
        expect(retryRes.status).toBe(200);
        const retryPayload = await retryRes.json();
        expect(retryPayload.alreadyAccepted).toBe(true);
        expect(retryPayload.membership.id).toBe(expectedMemId);

        // Verify consistent records in both /workspaces/{ws}/client_memberships and /user_client_memberships
        const wsMemDoc = await adminDb
          .doc(`workspaces/${WS_1}/client_memberships/${expectedMemId}`)
          .get();
        const userMemDoc = await adminDb.doc(`user_client_memberships/${expectedMemId}`).get();
        expect(wsMemDoc.exists).toBe(true);
        expect(userMemDoc.exists).toBe(true);
        expect(wsMemDoc.data()?.role).toBe('client_admin');
        expect(userMemDoc.data()?.role).toBe('client_admin');
        expect(wsMemDoc.data()?.status).toBe('active');
        expect(userMemDoc.data()?.status).toBe('active');

        // Replay by a different authenticated UID over HTTP is rejected (409 INVITATION_ALREADY_USED)
        const attackerReplayRes = await fetch(`${baseUrl}/redeem`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer replay-attacker-jwt',
          },
          body: JSON.stringify({
            workspaceId: WS_1,
            invitationId: 'cinv_http_valid',
            rawToken: rawValidToken,
          }),
        });
        expect(attackerReplayRes.status).toBe(409);
        expect((await attackerReplayRes.json()).code).toBe('INVITATION_ALREADY_USED');

        // Revoked membership cannot restore access via HTTP redeem (403 MEMBERSHIP_REVOKED)
        await adminDb.doc(`workspaces/${WS_1}/client_memberships/${expectedMemId}`).update({
          status: 'revoked',
        });
        await adminDb.doc(`user_client_memberships/${expectedMemId}`).update({
          status: 'revoked',
        });

        const revokedMemReplayRes = await fetch(`${baseUrl}/redeem`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer valid-prospect-jwt',
          },
          body: JSON.stringify({
            workspaceId: WS_1,
            invitationId: 'cinv_http_valid',
            rawToken: rawValidToken,
          }),
        });
        expect(revokedMemReplayRes.status).toBe(403);
        expect((await revokedMemReplayRes.json()).code).toBe('MEMBERSHIP_REVOKED');

        // Verify client invitation redemption NEVER creates a studio workspace membership
        const prospectStudioMemberships = await adminDb
          .collection('user_memberships')
          .where('userId', '==', 'u_prospect')
          .get();
        expect(prospectStudioMemberships.empty).toBe(true);
      } finally {
        await new Promise<void>((resolve) => server.close(() => resolve()));
      }
    }, 15000);

    it('14. Denies uninvited users from creating studio workspaces or reading/writing studio_invitations from the client SDK', async () => {
      const uninvitedCtx = testEnv.authenticatedContext('u_uninvited_visitor', {
        email: 'visitor@example.com',
      });
      const uninvitedDb = uninvitedCtx.firestore();

      // Uninvited user cannot create a workspace document directly
      await assertFails(
        setDoc(doc(uninvitedDb, 'workspaces/ws_self_service'), {
          id: 'ws_self_service',
          name: 'Unauthorized Self-Service Studio',
          slug: 'unauthorized-studio',
          ownerId: 'u_uninvited_visitor',
          defaultCurrency: 'EUR',
          timezone: 'Europe/Athens',
          dateFormat: 'DD/MM/YYYY',
          logoText: 'US',
          contactEmail: 'visitor@example.com',
          contactPhone: '',
          billingAddress: '',
          taxId: '',
          hasDemoData: false,
          createdAt: '2026-11-05T10:00:00Z',
          updatedAt: '2026-11-05T10:00:00Z',
        })
      );

      // Uninvited user cannot self-grant membership to Rainbyte Studio (WS_1)
      await assertFails(
        setDoc(doc(uninvitedDb, `user_memberships/${WS_1}_u_uninvited_visitor`), {
          id: `${WS_1}_u_uninvited_visitor`,
          workspaceId: WS_1,
          workspaceName: 'Rainbyte Studio',
          userId: 'u_uninvited_visitor',
          email: 'visitor@example.com',
          displayName: 'Visitor',
          role: 'owner',
          joinedAt: '2026-11-05T10:00:00Z',
        })
      );

      // Even an existing workspace owner cannot directly read or write `/studio_invitations` from the client SDK
      const ownerDb = authedDb(UID_OWNER_1, 'owner1@alpha.studio');
      await assertFails(getDoc(doc(ownerDb, 'studio_invitations/sinv_any')));
      await assertFails(
        setDoc(doc(ownerDb, 'studio_invitations/sinv_any'), {
          id: 'sinv_any',
          email: 'founder@newstudio.gr',
          suggestedStudioName: 'New Studio',
          tokenHash: 'a'.repeat(64),
          status: 'pending',
          expiresAt: '2026-11-20T00:00:00Z',
          invitedByUid: UID_OWNER_1,
          invitedByName: 'Nikos',
          createdAt: '2026-11-05T00:00:00Z',
          updatedAt: '2026-11-05T00:00:00Z',
        })
      );
    });

    it('15. Enforces platform operator allowlist and single-use, email-bound studio early-access invitations on the backend', async () => {
      const OPERATOR_UID = 'u_platform_operator_1';
      const operatorEnv: NodeJS.ProcessEnv = {
        PLATFORM_OPERATOR_UIDS: `${OPERATOR_UID}, u_platform_operator_2`,
      };
      const allowlist = parsePlatformOperatorUids(operatorEnv);
      expect(allowlist).toEqual([OPERATOR_UID, 'u_platform_operator_2']);

      expect(
        isPlatformOperatorAuthorized(
          {
            uid: OPERATOR_UID,
            email: 'help@rainbyte.studio',
            emailVerified: true,
          },
          operatorEnv
        )
      ).toEqual({ configured: true, authorized: true });

      // Ordinary workspace owner (UID_OWNER_1) is NOT a platform operator unless explicitly listed
      expect(
        isPlatformOperatorAuthorized(
          {
            uid: UID_OWNER_1,
            email: 'owner1@alpha.studio',
            emailVerified: true,
          },
          operatorEnv
        )
      ).toEqual({ configured: true, authorized: false });

      // 1. Ordinary workspace owner cannot issue a studio invitation
      await expect(
        createStudioInvitationOnServer({
          db: adminDb,
          caller: {
            uid: UID_OWNER_1,
            email: 'owner1@alpha.studio',
            emailVerified: true,
            displayName: 'Alpha Owner',
          },
          email: 'founder@aegean.gr',
          suggestedStudioName: 'Aegean Creative Studio',
          serverNowMs: new Date('2026-11-05T10:00:00Z').getTime(),
          env: operatorEnv,
        })
      ).rejects.toMatchObject({
        code: 'FORBIDDEN_NOT_PLATFORM_OPERATOR',
        statusCode: 403,
      });

      // 2. Authorized platform operator creates a single-use studio invitation
      const created = await createStudioInvitationOnServer({
        db: adminDb,
        caller: {
          uid: OPERATOR_UID,
          email: 'help@rainbyte.studio',
          emailVerified: true,
          displayName: 'Rainbyte Platform Operator',
        },
        email: 'founder@aegean.gr',
        suggestedStudioName: 'Aegean Creative Studio',
        serverNowMs: new Date('2026-11-05T10:00:00Z').getTime(),
        env: operatorEnv,
      });

      expect(created.invitation.email).toBe('founder@aegean.gr');
      expect(created.invitation.suggestedStudioName).toBe('Aegean Creative Studio');
      expect(created.invitationUrl).toContain('https://app.yillee.com/?studio_invite=');

      const urlMatch = created.invitationUrl.match(/studio_invite=([^.]+)\.([0-9a-f]{64})/);
      expect(urlMatch).not.toBeNull();
      const invitationId = urlMatch![1];
      const rawToken = urlMatch![2];

      // 3. Preview works with valid token and rejects wrong token
      const preview = await previewStudioInvitationOnServer({
        db: adminDb,
        invitationId,
        rawToken,
        serverNowMs: new Date('2026-11-05T12:00:00Z').getTime(),
      });
      expect(preview.suggestedStudioName).toBe('Aegean Creative Studio');
      expect(preview.status).toBe('pending');

      await expect(
        previewStudioInvitationOnServer({
          db: adminDb,
          invitationId,
          rawToken: 'f'.repeat(64),
          serverNowMs: new Date('2026-11-05T12:00:00Z').getTime(),
        })
      ).rejects.toMatchObject({
        code: 'INVALID_TOKEN',
        statusCode: 403,
      });

      // 4. Rejects redemption by a different email address
      await expect(
        redeemStudioInvitationOnServer({
          db: adminDb,
          caller: {
            uid: 'u_wrong_founder',
            email: 'someone-else@aegean.gr',
            emailVerified: true,
            displayName: 'Wrong Person',
          },
          invitationId,
          rawToken,
          studioName: 'Aegean Creative Studio',
          serverNowMs: new Date('2026-11-05T12:05:00Z').getTime(),
        })
      ).rejects.toMatchObject({
        code: 'EMAIL_MISMATCH',
        statusCode: 403,
      });

      // 5. Rejects redemption if expired
      await expect(
        redeemStudioInvitationOnServer({
          db: adminDb,
          caller: {
            uid: 'u_aegean_founder',
            email: 'founder@aegean.gr',
            emailVerified: true,
            displayName: 'Maria Founder',
          },
          invitationId,
          rawToken,
          studioName: 'Aegean Creative Studio',
          serverNowMs: new Date('2026-12-01T00:00:00Z').getTime(),
        })
      ).rejects.toMatchObject({
        code: 'INVITATION_EXPIRED',
        statusCode: 410,
      });

      // 6. Valid redemption provisions an isolated studio workspace with businessDetailsConfirmed: false
      const redeemed = await redeemStudioInvitationOnServer({
        db: adminDb,
        caller: {
          uid: 'u_aegean_founder',
          email: 'founder@aegean.gr',
          emailVerified: true,
          displayName: 'Maria Founder',
        },
        invitationId,
        rawToken,
        studioName: 'Aegean Creative Studio',
        defaultCurrency: 'EUR',
        timezone: 'Europe/Athens',
        dateFormat: 'DD/MM/YYYY',
        serverNowMs: new Date('2026-11-05T12:10:00Z').getTime(),
      });

      expect(redeemed.alreadyAccepted).toBe(false);
      expect(redeemed.workspace.name).toBe('Aegean Creative Studio');
      expect(redeemed.workspace.ownerId).toBe('u_aegean_founder');
      expect(redeemed.workspace.businessDetailsConfirmed).toBe(false);
      expect(redeemed.membership.role).toBe('owner');

      // Verify the new studio owner can read their provisioned workspace via client Firestore rules
      const founderDb = authedDb('u_aegean_founder', 'founder@aegean.gr');
      const wsSnap = await assertSucceeds(getDoc(doc(founderDb, `workspaces/${redeemed.workspace.id}`)));
      expect(wsSnap.exists()).toBe(true);
      expect(wsSnap.data()?.name).toBe('Aegean Creative Studio');

      // And cannot read Alpha Studio (WS_1)
      await assertFails(getDoc(doc(founderDb, `workspaces/${WS_1}`)));

      // 7. Single-use enforcement: another user cannot replay the used studio invitation
      await expect(
        redeemStudioInvitationOnServer({
          db: adminDb,
          caller: {
            uid: 'u_second_user',
            email: 'founder@aegean.gr',
            emailVerified: true,
            displayName: 'Second User',
          },
          invitationId,
          rawToken,
          studioName: 'Aegean Creative Studio',
          serverNowMs: new Date('2026-11-05T12:15:00Z').getTime(),
        })
      ).rejects.toMatchObject({
        code: 'INVITATION_ALREADY_USED',
        statusCode: 409,
      });
    });

    it('16. Enforces studio-only access to service_catalog, blocks client portal users from catalog/cost data, and validates one-time services and service_one_time charges', async () => {
      const owner1Db = authedDb(UID_OWNER_1, 'owner1@rainbyte.studio');
      const member1Db = authedDb(UID_MEMBER_1, 'member1@rainbyte.studio');
      const owner2Db = authedDb(UID_OWNER_2, 'owner2@rainbyte.studio');
      const clientAdminDb = authedDb(UID_CLIENT_ADMIN, 'admin@kallisto.gr');
      const clientMemberDb = authedDb(UID_CLIENT_MEMBER, 'member@kallisto.gr');
      const nowISO = '2026-11-07T10:00:00.000Z';

      const catalogDocRef = doc(owner1Db, 'workspaces', WS_1, 'service_catalog', 'cat_seo_1');
      await assertSucceeds(
        setDoc(catalogDocRef, {
          id: 'cat_seo_1',
          workspaceId: WS_1,
          name: 'Technical SEO Audit',
          description: 'Comprehensive Core Web Vitals & indexing audit',
          category: 'custom',
          billingType: 'one_time',
          defaultPriceMinor: 45000,
          currency: 'EUR',
          directCostMinor: 5000,
          defaultScope: 'Audit report + 60m walkthrough',
          status: 'active',
          isDemo: false,
          createdBy: UID_OWNER_1,
          createdAt: nowISO,
          updatedAt: nowISO,
        })
      );

      // Studio member in WS_1 can read and update catalog items in WS_1
      await assertSucceeds(getDoc(doc(member1Db, 'workspaces', WS_1, 'service_catalog', 'cat_seo_1')));

      // Cross-workspace studio owner (WS_2) is denied access to WS_1 catalog
      await assertFails(getDoc(doc(owner2Db, 'workspaces', WS_1, 'service_catalog', 'cat_seo_1')));

      // Client Admin and Client Member are strictly denied access to studio service_catalog
      await assertFails(getDoc(doc(clientAdminDb, 'workspaces', WS_1, 'service_catalog', 'cat_seo_1')));
      await assertFails(getDoc(doc(clientMemberDb, 'workspaces', WS_1, 'service_catalog', 'cat_seo_1')));

      // Studio member can create a one-time client service with status 'in_progress' and performedDate
      const oneTimeServiceRef = doc(member1Db, 'workspaces', WS_1, 'services', 'srv_onetime_1');
      await assertSucceeds(
        setDoc(oneTimeServiceRef, {
          id: 'srv_onetime_1',
          workspaceId: WS_1,
          clientId: CLIENT_A,
          websiteId: '',
          projectId: '',
          name: 'Technical SEO Audit',
          description: 'Comprehensive Core Web Vitals & indexing audit',
          category: 'custom',
          billingType: 'one_time',
          sellingPriceMinor: 45000,
          directCostMinor: 5000,
          currency: 'EUR',
          billingInterval: 'annual',
          startDate: '2026-11-10',
          performedDate: '2026-11-10',
          coverageStartDate: '',
          coverageEndDate: '',
          nextRenewalDate: '',
          paymentDueDate: '',
          provider: '',
          providerRenewalDate: '',
          providerAutoRenew: false,
          status: 'in_progress',
          sourceCatalogItemId: 'cat_seo_1',
          sourceQuoteId: '',
          sourceQuoteLineItemId: '',
          linkedChargeId: '',
          notes: 'Internal delivery note',
          isDemo: false,
          createdBy: UID_MEMBER_1,
          createdAt: nowISO,
          updatedAt: nowISO,
        })
      );

      // Studio member can create a 'service_one_time' charge linked to the one-time service
      const oneTimeChargeRef = doc(member1Db, 'workspaces', WS_1, 'charges', 'chg_srv_srv_onetime_1');
      await assertSucceeds(
        setDoc(oneTimeChargeRef, {
          id: 'chg_srv_srv_onetime_1',
          workspaceId: WS_1,
          clientId: CLIENT_A,
          sourceType: 'service_one_time',
          sourceId: 'srv_onetime_1',
          serviceId: 'srv_onetime_1',
          coveredServiceIds: ['srv_onetime_1'],
          description: 'Technical SEO Audit (One-time service)',
          issueDate: '2026-11-07',
          dueDate: '2026-11-21',
          currency: 'EUR',
          amountMinor: 45000,
          paidMinor: 0,
          remainingMinor: 45000,
          isVoid: false,
          voidReason: '',
          externalInvoiceRef: '',
          isDemo: false,
          createdBy: UID_MEMBER_1,
          createdAt: nowISO,
          updatedAt: nowISO,
        })
      );
    });

    it('17. Enforces Change Request project-link rules, studio-only internal estimate isolation, Client Member approval denial, and atomic Client Admin proposal + quote approval', async () => {
      const member1Db = authedDb(UID_MEMBER_1, 'member1@alpha.test');
      const clientAdminDb = authedDb(UID_CLIENT_ADMIN, 'admin@kallisto.test');
      const clientMemberDb = authedDb(UID_CLIENT_MEMBER, 'member@kallisto.test');
      const nowISO = '2026-11-07T14:00:00.000Z';

      // 1. Client Member CAN create a Change Request linked to a published project of their own client (`prj_pub`)
      const validClientCrRef = doc(
        clientMemberDb,
        'workspaces',
        WS_1,
        'support_requests',
        'cr_client_valid_1'
      );
      await assertSucceeds(
        setDoc(validClientCrRef, {
          id: 'cr_client_valid_1',
          workspaceId: WS_1,
          clientId: CLIENT_A,
          clientName: 'Kallisto Gallery',
          requestNumber: 'SR-2026-091',
          requestType: 'change_request',
          projectId: 'prj_pub',
          projectName: 'Published Redesign',
          assetId: 'web_1',
          assetName: 'kallisto.gr',
          serviceId: '',
          serviceName: '',
          subject: 'Add online appointment booking module',
          description: 'We would like patients to book appointments directly on our portal.',
          category: 'change_request',
          clientUrgency: 'normal',
          status: 'new',
          changeWorkflowState: 'submitted',
          scopeAssessment: 'not_assessed',
          requesterUid: UID_CLIENT_MEMBER,
          requesterName: 'Client Member A',
          requesterEmail: 'member@kallisto.test',
          requesterRole: 'client_member',
          requestSource: 'client_portal',
          lastReplyAt: nowISO,
          lastReplyByRole: 'client',
          isDemo: false,
          createdBy: UID_CLIENT_MEMBER,
          createdAt: nowISO,
          updatedAt: nowISO,
        })
      );

      // 2. Client is DENIED when creating a Change Request linked to an unpublished project (`prj_unpub`)
      const unpubClientCrRef = doc(
        clientAdminDb,
        'workspaces',
        WS_1,
        'support_requests',
        'cr_client_unpub_1'
      );
      await assertFails(
        setDoc(unpubClientCrRef, {
          id: 'cr_client_unpub_1',
          workspaceId: WS_1,
          clientId: CLIENT_A,
          clientName: 'Kallisto Gallery',
          requestNumber: 'SR-2026-092',
          requestType: 'change_request',
          projectId: 'prj_unpub',
          projectName: 'Draft Internal Project',
          assetId: 'web_1',
          assetName: 'kallisto.gr',
          serviceId: '',
          serviceName: '',
          subject: 'Change on unpublished project',
          description: 'Should be rejected by rules.',
          category: 'change_request',
          clientUrgency: 'normal',
          status: 'new',
          changeWorkflowState: 'submitted',
          scopeAssessment: 'not_assessed',
          requesterUid: UID_CLIENT_ADMIN,
          requesterName: 'Client Admin A',
          requesterEmail: 'admin@kallisto.test',
          requesterRole: 'client_admin',
          requestSource: 'client_portal',
          lastReplyAt: nowISO,
          lastReplyByRole: 'client',
          isDemo: false,
          createdBy: UID_CLIENT_ADMIN,
          createdAt: nowISO,
          updatedAt: nowISO,
        })
      );

      // 3. Studio member saves internal effort/cost estimate in `support_request_internal`; clients are DENIED read/write
      const internalMetaRef = doc(
        member1Db,
        'workspaces',
        WS_1,
        'support_request_internal',
        'cr_client_valid_1'
      );
      await assertSucceeds(
        setDoc(internalMetaRef, {
          id: 'cr_client_valid_1',
          workspaceId: WS_1,
          clientId: CLIENT_A,
          requestId: 'cr_client_valid_1',
          internalPriority: 'high',
          assigneeUid: UID_MEMBER_1,
          assigneeName: 'Studio Member 1',
          linkedTaskId: '',
          linkedProjectId: 'prj_1',
          internalSummary: 'Internal margin analysis: 16h dev',
          estimatedHours: 16,
          estimatedDirectCostMinor: 32000,
          internalAssessmentNotes: 'Confidential studio cost breakdown',
          updatedBy: UID_MEMBER_1,
          updatedAt: nowISO,
        })
      );

      await assertFails(
        getDoc(doc(clientAdminDb, 'workspaces', WS_1, 'support_request_internal', 'cr_client_valid_1'))
      );
      await assertFails(
        getDoc(doc(clientMemberDb, 'workspaces', WS_1, 'support_request_internal', 'cr_client_valid_1'))
      );

      // 4. Studio publishes a billable Change Request proposal linked to a sent Quote (`qt_cr_billable_1`)
      await adminDb.doc(`workspaces/${WS_1}/quotes/qt_cr_billable_1`).set({
        id: 'qt_cr_billable_1',
        workspaceId: WS_1,
        clientId: CLIENT_A,
        linkedProjectId: 'prj_1',
        linkedChangeRequestId: 'cr_client_valid_1',
        quoteNumber: 'Q-2026-091',
        rootQuoteId: 'qt_cr_billable_1',
        revisionNumber: 1,
        isCurrentRevision: true,
        previousRevisionQuoteId: '',
        supersededByQuoteId: '',
        title: 'Online Appointment Booking Module',
        currency: 'EUR',
        issueDate: '2026-11-07',
        validUntilDate: '2026-12-07',
        status: 'sent',
        lineItems: [],
        oneTimeTotalMinor: 120000,
        recurringMonthlyMinor: 0,
        recurringAnnualMinor: 0,
        recurringBiennialMinor: 0,
        annualizedRecurringEstimateMinor: 0,
        scopeAndDeliverables: 'Appointment booking calendar and patient email confirmations',
        exclusions: 'SMS gateway fees',
        paymentTerms: '50% upfront, 50% on delivery',
        recurringStartConditions: '',
        taxHandlingStatement: 'Excludes VAT',
        clientFacingNotes: '',
        internalNotes: 'Private studio note',
        issuerSnapshot: null,
        clientSnapshot: null,
        sentAt: nowISO,
        decisionAt: '',
        decisionDate: '',
        decisionBy: '',
        decisionByName: '',
        decisionReference: '',
        conversion: null,
        isDemo: false,
        createdBy: UID_MEMBER_1,
        updatedBy: UID_MEMBER_1,
        createdAt: nowISO,
        updatedAt: nowISO,
      });

      await adminDb.doc(`workspaces/${WS_1}/portal_quotes/qt_cr_billable_1`).set({
        id: 'qt_cr_billable_1',
        workspaceId: WS_1,
        clientId: CLIENT_A,
        linkedProjectId: 'prj_1',
        linkedChangeRequestId: 'cr_client_valid_1',
        quoteNumber: 'Q-2026-091',
        rootQuoteId: 'qt_cr_billable_1',
        revisionNumber: 1,
        isCurrentRevision: true,
        previousRevisionQuoteId: '',
        supersededByQuoteId: '',
        title: 'Online Appointment Booking Module',
        currency: 'EUR',
        issueDate: '2026-11-07',
        validUntilDate: '2026-12-07',
        status: 'sent',
        lineItems: [],
        oneTimeTotalMinor: 120000,
        recurringMonthlyMinor: 0,
        recurringAnnualMinor: 0,
        recurringBiennialMinor: 0,
        annualizedRecurringEstimateMinor: 0,
        scopeAndDeliverables: 'Appointment booking calendar and patient email confirmations',
        exclusions: 'SMS gateway fees',
        paymentTerms: '50% upfront, 50% on delivery',
        recurringStartConditions: '',
        taxHandlingStatement: 'Excludes VAT',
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
        updatedBy: UID_MEMBER_1,
        updatedAt: nowISO,
      });

      const publishedProposal = {
        revisionNumber: 1,
        publishedAt: nowISO,
        publishedByUid: UID_MEMBER_1,
        publishedByName: 'Studio Member 1',
        scopeAssessment: 'additional_billable_work',
        assessmentSummary: 'Requires custom booking integration outside initial portal scope.',
        proposedScopeAndDeliverables: 'Appointment booking calendar and patient email confirmations',
        proposedExclusions: 'SMS gateway fees',
        scheduleImpactType: 'revised_target_date',
        baselineProjectTargetDate: '2026-12-01',
        proposedProjectTargetDate: '2026-12-20',
        scheduleImpactNotes: 'Adds 19 days to target delivery.',
        linkedQuoteId: 'qt_cr_billable_1',
        linkedQuoteNumber: 'Q-2026-091',
        linkedQuoteRevisionNumber: 1,
        currency: 'EUR',
        oneTimeTotalMinor: 120000,
        recurringMonthlyMinor: 0,
        recurringAnnualMinor: 0,
        recurringBiennialMinor: 0,
        annualizedRecurringEstimateMinor: 0,
        paymentTerms: '50% upfront, 50% on delivery',
        validUntilDate: '2026-12-07',
        status: 'published',
      };

      await adminDb.doc(`workspaces/${WS_1}/support_requests/cr_client_valid_1`).set(
        {
          changeWorkflowState: 'awaiting_client_decision',
          status: 'awaiting_client',
          scopeAssessment: 'additional_billable_work',
          assessmentSummary: publishedProposal.assessmentSummary,
          proposedScopeAndDeliverables: publishedProposal.proposedScopeAndDeliverables,
          proposedExclusions: publishedProposal.proposedExclusions,
          scheduleImpactType: 'revised_target_date',
          baselineProjectTargetDate: '2026-12-01',
          proposedProjectTargetDate: '2026-12-20',
          scheduleImpactNotes: publishedProposal.scheduleImpactNotes,
          linkedQuoteId: 'qt_cr_billable_1',
          linkedQuoteNumber: 'Q-2026-091',
          linkedQuoteRevisionNumber: 1,
          currentProposal: publishedProposal,
          proposalHistory: [publishedProposal],
          decisionHistory: [],
          updatedAt: nowISO,
        },
        { merge: true }
      );

      // 5. Direct browser updates to approve the Change Request or accept its linked Quote are DENIED for both client_member and client_admin
      await assertFails(
        updateDoc(
          doc(clientMemberDb, 'workspaces', WS_1, 'support_requests', 'cr_client_valid_1'),
          {
            changeWorkflowState: 'approved',
            status: 'in_progress',
            updatedAt: '2026-11-07T14:10:00.000Z',
          }
        )
      );

      await assertFails(
        updateDoc(
          doc(clientAdminDb, 'workspaces', WS_1, 'support_requests', 'cr_client_valid_1'),
          {
            changeWorkflowState: 'approved',
            status: 'in_progress',
            updatedAt: '2026-11-07T14:10:00.000Z',
          }
        )
      );

      await assertFails(
        updateDoc(
          doc(clientAdminDb, 'workspaces', WS_1, 'portal_quotes', 'qt_cr_billable_1'),
          {
            status: 'accepted',
            decisionAt: '2026-11-07T14:10:00.000Z',
            decisionDate: '2026-11-07',
            decisionBy: UID_CLIENT_ADMIN,
            decisionByName: 'Client Admin A',
            decisionReference: 'Direct bypass attempt',
            updatedBy: UID_CLIENT_ADMIN,
            updatedAt: '2026-11-07T14:10:00.000Z',
          }
        )
      );

      await expect(
        decideChangeRequestProposalOnServer({
          db: adminDb,
          caller: {
            uid: UID_CLIENT_MEMBER,
            email: 'member@kallisto.test',
            emailVerified: true,
            displayName: 'Client Member A',
          },
          workspaceId: WS_1,
          requestId: 'cr_client_valid_1',
          decision: 'approved',
          expectedProposalRevisionNumber: 1,
          expectedQuoteId: 'qt_cr_billable_1',
          expectedQuoteRevisionNumber: 1,
          actorType: 'client',
          now: new Date('2026-11-07T14:12:00.000Z'),
        })
      ).rejects.toThrow(/Only Client Admins/i);

      // 6. Client Admin approval via trusted backend atomically updates the Change Request AND accepts the linked Quote + portal_quotes projection
      const adminDecisionRes = await decideChangeRequestProposalOnServer({
        db: adminDb,
        caller: {
          uid: UID_CLIENT_ADMIN,
          email: 'admin@kallisto.test',
          emailVerified: true,
          displayName: 'Client Admin A',
        },
        workspaceId: WS_1,
        requestId: 'cr_client_valid_1',
        decision: 'approved',
        expectedProposalRevisionNumber: 1,
        expectedQuoteId: 'qt_cr_billable_1',
        expectedQuoteRevisionNumber: 1,
        actorType: 'client',
        reasonOrReference: 'Approved in portal by Client Admin',
        now: new Date('2026-11-07T14:15:00.000Z'),
      });

      expect(adminDecisionRes.idempotent).toBe(false);
      expect(adminDecisionRes.request.changeWorkflowState).toBe('approved');
      expect(adminDecisionRes.request.approvedProposalSnapshot?.revisionNumber).toBe(1);
      expect(adminDecisionRes.decisionRecord.actorRole).toBe('client_admin');
      expect(adminDecisionRes.decisionRecord.source).toBe('client_portal');
      expect(adminDecisionRes.updatedQuoteStatus).toBe('accepted');

      // 7. Repeated / concurrent approval call on the same revision is idempotent and does not duplicate decisionHistory
      const repeatDecisionRes = await decideChangeRequestProposalOnServer({
        db: adminDb,
        caller: {
          uid: UID_CLIENT_ADMIN,
          email: 'admin@kallisto.test',
          emailVerified: true,
          displayName: 'Client Admin A',
        },
        workspaceId: WS_1,
        requestId: 'cr_client_valid_1',
        decision: 'approved',
        expectedProposalRevisionNumber: 1,
        expectedQuoteId: 'qt_cr_billable_1',
        expectedQuoteRevisionNumber: 1,
        actorType: 'client',
        reasonOrReference: 'Approved in portal by Client Admin',
        now: new Date('2026-11-07T14:16:00.000Z'),
      });

      expect(repeatDecisionRes.idempotent).toBe(true);
      expect(repeatDecisionRes.request.decisionHistory?.length).toBe(1);

      // Verify persisted Firestore documents
      const updatedCrSnap = await adminDb.doc(`workspaces/${WS_1}/support_requests/cr_client_valid_1`).get();
      const updatedQuoteSnap = await adminDb.doc(`workspaces/${WS_1}/quotes/qt_cr_billable_1`).get();
      const updatedPortalQuoteSnap = await adminDb
        .doc(`workspaces/${WS_1}/portal_quotes/qt_cr_billable_1`)
        .get();
      expect(updatedCrSnap.data()?.decisionHistory?.length).toBe(1);
      expect(updatedQuoteSnap.data()?.status).toBe('accepted');
      expect(updatedPortalQuoteSnap.data()?.status).toBe('accepted');
    });

    it('18) enforces studio-only time entries & active timers, and strictly restricts member_cost_rates and time_entry_costs to workspace owners', async () => {
      const ownerDb = authedDb(UID_OWNER_1, 'owner1@alpha.test');
      const memberDb = authedDb(UID_MEMBER_1, 'member1@alpha.test');
      const clientAdminDb = authedDb(UID_CLIENT_ADMIN, 'admin@kallisto.test');
      const clientMemberDb = authedDb(UID_CLIENT_MEMBER, 'member@kallisto.test');

      // Seed a project in WS_1 for context validation
      await adminDb.doc(`workspaces/${WS_1}/projects/prj_time_1`).set({
        id: 'prj_time_1',
        workspaceId: WS_1,
        clientId: CLIENT_A,
        websiteId: '',
        name: 'Kallisto Store Redesign',
        type: 'website_build',
        status: 'in_progress',
        agreedFeeMinor: 450000,
        currency: 'EUR',
        startDate: '2026-02-01',
        targetLaunchDate: '2026-05-01',
        completedDate: '',
        notes: '',
        isPublished: true,
        estimatedMinutes: 2400,
        budgetBaselineDate: '2026-02-01',
        budgetWarningThresholdPercent: 80,
        budgetBaselineMinutes: 2400,
        budgetRevisionNumber: 1,
        budgetRevisionNotes: 'Initial budget',
        budgetHistory: [],
        isDemo: false,
        createdBy: UID_OWNER_1,
        createdAt: '2026-02-01T10:00:00.000Z',
        updatedAt: '2026-02-01T10:00:00.000Z',
      });

      const validTimeEntry = {
        id: 'te_studio_1',
        workspaceId: WS_1,
        clientId: CLIENT_A,
        userId: UID_MEMBER_1,
        userDisplayName: 'Studio Member 1',
        workDate: '2026-02-15',
        durationMinutes: 90,
        description: 'Implemented product filters',
        projectId: 'prj_time_1',
        taskId: '',
        requestId: '',
        changeRequestId: '',
        serviceId: '',
        servicePeriodKey: '',
        classification: 'included',
        revisionNumber: 1,
        revisionHistory: [],
        isDemo: false,
        createdBy: UID_MEMBER_1,
        createdAt: '2026-02-15T12:00:00.000Z',
        updatedBy: UID_MEMBER_1,
        updatedAt: '2026-02-15T12:00:00.000Z',
      };

      // 1. Studio member can create and read time_entries
      await assertSucceeds(
        setDoc(doc(memberDb, `workspaces/${WS_1}/time_entries/te_studio_1`), validTimeEntry)
      );
      await assertSucceeds(getDoc(doc(memberDb, `workspaces/${WS_1}/time_entries/te_studio_1`)));

      // 2. Client Admin & Client Member are strictly denied reading or writing time_entries
      await assertFails(getDoc(doc(clientAdminDb, `workspaces/${WS_1}/time_entries/te_studio_1`)));
      await assertFails(getDoc(doc(clientMemberDb, `workspaces/${WS_1}/time_entries/te_studio_1`)));
      await assertFails(
        setDoc(doc(clientAdminDb, `workspaces/${WS_1}/time_entries/te_client_spoof`), {
          ...validTimeEntry,
          id: 'te_client_spoof',
          createdBy: UID_CLIENT_ADMIN,
          updatedBy: UID_CLIENT_ADMIN,
        })
      );

      // 3. Studio member can start their own active timer (docId == UID_MEMBER_1), but cannot start a timer under another user's UID
      const memberTimer = {
        id: UID_MEMBER_1,
        workspaceId: WS_1,
        userId: UID_MEMBER_1,
        userDisplayName: 'Studio Member 1',
        startedAt: '2026-02-15T13:00:00.000Z',
        description: 'Debugging checkout',
        classification: 'included',
        clientId: CLIENT_A,
        projectId: 'prj_time_1',
        taskId: '',
        requestId: '',
        changeRequestId: '',
        serviceId: '',
        servicePeriodKey: '',
        timerSessionId: 'sess_member_1',
        updatedAt: '2026-02-15T13:00:00.000Z',
      };
      await assertSucceeds(
        setDoc(doc(memberDb, `workspaces/${WS_1}/active_timers/${UID_MEMBER_1}`), memberTimer)
      );
      await assertFails(
        setDoc(doc(memberDb, `workspaces/${WS_1}/active_timers/${UID_OWNER_1}`), {
          ...memberTimer,
          id: UID_OWNER_1,
          userId: UID_OWNER_1,
        })
      );
      await assertFails(
        getDoc(doc(clientAdminDb, `workspaces/${WS_1}/active_timers/${UID_MEMBER_1}`))
      );

      // 3b. Listing active timers: members may only list their own timer; owners may list all.
      await assertSucceeds(
        getDocs(
          query(
            collection(memberDb, `workspaces/${WS_1}/active_timers`),
            where('userId', '==', UID_MEMBER_1)
          )
        )
      );
      await assertFails(getDocs(collection(memberDb, `workspaces/${WS_1}/active_timers`)));
      await assertSucceeds(getDocs(collection(ownerDb, `workspaces/${WS_1}/active_timers`)));

      // 4. Owner-only member_cost_rates and time_entry_costs:
      // Studio Owner can create & read; Studio Member and Client users are strictly denied!
      const costRate = {
        id: 'mcr_member_1',
        workspaceId: WS_1,
        userId: UID_MEMBER_1,
        userDisplayName: 'Studio Member 1',
        hourlyCostMinor: 3500,
        currency: 'EUR',
        effectiveFrom: '2026-01-01',
        notes: 'Standard rate',
        isDemo: false,
        createdBy: UID_OWNER_1,
        createdAt: '2026-01-01T10:00:00.000Z',
        updatedBy: UID_OWNER_1,
        updatedAt: '2026-01-01T10:00:00.000Z',
      };
      const costSnapshot = {
        id: 'te_studio_1',
        workspaceId: WS_1,
        timeEntryId: 'te_studio_1',
        userId: UID_MEMBER_1,
        workDate: '2026-02-15',
        durationMinutes: 90,
        hourlyCostMinorSnapshot: 3500,
        laborCostMinor: 5250,
        currency: 'EUR',
        memberCostRateId: 'mcr_member_1',
        costStatus: 'known',
        snapshottedBy: UID_OWNER_1,
        snapshottedAt: '2026-02-15T12:05:00.000Z',
      };

      await assertSucceeds(
        setDoc(doc(ownerDb, `workspaces/${WS_1}/member_cost_rates/mcr_member_1`), costRate)
      );
      await assertSucceeds(
        setDoc(doc(ownerDb, `workspaces/${WS_1}/time_entry_costs/te_studio_1`), costSnapshot)
      );
      await assertSucceeds(
        getDoc(doc(ownerDb, `workspaces/${WS_1}/member_cost_rates/mcr_member_1`))
      );
      await assertSucceeds(
        getDoc(doc(ownerDb, `workspaces/${WS_1}/time_entry_costs/te_studio_1`))
      );

      // Studio Member (non-owner) is strictly denied reading or writing member_cost_rates and time_entry_costs
      await assertFails(
        getDoc(doc(memberDb, `workspaces/${WS_1}/member_cost_rates/mcr_member_1`))
      );
      await assertFails(
        getDocs(collection(memberDb, `workspaces/${WS_1}/member_cost_rates`))
      );
      await assertFails(
        getDoc(doc(memberDb, `workspaces/${WS_1}/time_entry_costs/te_studio_1`))
      );
      await assertFails(
        getDocs(collection(memberDb, `workspaces/${WS_1}/time_entry_costs`))
      );
      await assertFails(
        setDoc(doc(memberDb, `workspaces/${WS_1}/member_cost_rates/mcr_spoof`), {
          ...costRate,
          id: 'mcr_spoof',
          createdBy: UID_MEMBER_1,
          updatedBy: UID_MEMBER_1,
        })
      );

      // Client Admin is also strictly denied reading or writing member_cost_rates and time_entry_costs
      await assertFails(
        getDoc(doc(clientAdminDb, `workspaces/${WS_1}/member_cost_rates/mcr_member_1`))
      );
      await assertFails(
        getDoc(doc(clientAdminDb, `workspaces/${WS_1}/time_entry_costs/te_studio_1`))
      );
    });

    it('20. Quote communication history (quote_communications) is accessible to studio members and strictly inaccessible to Client Portal users', async () => {
      const ownerDb = authedDb(UID_OWNER_1, 'owner1@rainbyte.studio');
      const memberDb = authedDb(UID_MEMBER_1, 'member1@rainbyte.studio');
      const clientAdminDb = authedDb(UID_CLIENT_ADMIN, 'admin@kallisto.gr');
      const clientMemberDb = authedDb(UID_CLIENT_MEMBER, 'member@kallisto.gr');
      const nowISO = '2026-05-10T10:00:00.000Z';

      await adminDb.doc(`workspaces/${WS_1}/quotes/qt_1`).set({
        id: 'qt_1',
        workspaceId: WS_1,
        quoteNumber: 'Q-2026-0001',
        rootQuoteId: 'qt_1',
        revisionNumber: 1,
        isCurrentRevision: true,
        previousRevisionQuoteId: '',
        supersededByQuoteId: '',
        clientId: CLIENT_A,
        title: 'Phase 1 Website Scope',
        currency: 'EUR',
        issueDate: '2026-05-01',
        validUntilDate: '2026-06-01',
        status: 'sent',
        lineItems: [],
        oneTimeTotalMinor: 250000,
        recurringMonthlyMinor: 0,
        recurringAnnualMinor: 0,
        recurringBiennialMinor: 0,
        annualizedRecurringEstimateMinor: 0,
        scopeAndDeliverables: 'Website design and build',
        exclusions: 'Copywriting',
        paymentTerms: '50% deposit',
        recurringStartConditions: '',
        taxHandlingStatement: 'Excludes VAT',
        clientFacingNotes: '',
        internalNotes: '',
        issuerSnapshot: null,
        clientSnapshot: null,
        sentAt: nowISO,
        sentBy: UID_OWNER_1,
        decisionAt: '',
        decisionDate: '',
        decisionBy: '',
        decisionByName: '',
        decisionReference: '',
        conversion: null,
        isDemo: false,
        createdBy: UID_OWNER_1,
        updatedBy: UID_OWNER_1,
        createdAt: nowISO,
        updatedAt: nowISO,
      });

      const commEntry = {
        id: 'qcomm_1',
        workspaceId: WS_1,
        clientId: CLIENT_A,
        quoteId: 'qt_1',
        rootQuoteId: 'qt_1',
        quoteNumber: 'Q-2026-0001',
        revisionNumber: 1,
        contactedAt: '2026-05-10T10:30:00.000Z',
        contactDate: '2026-05-10',
        channel: 'phone',
        summary: 'Discussed phase 1 scope and deposit schedule',
        outcome: 'Client reviewing with board on Friday',
        nextFollowUpDecision: 'reschedule',
        nextFollowUpDateAfter: '2026-05-15',
        nextActionNoteAfter: 'Follow up after board review',
        isManualLog: true,
        isDemo: false,
        actorUid: UID_MEMBER_1,
        actorName: 'Studio Member 1',
        createdAt: '2026-05-10T10:35:00.000Z',
      };

      // Studio member can create and read manual quote communication logs and update quote follow-up fields without creating a commercial revision
      await assertSucceeds(
        setDoc(doc(memberDb, `workspaces/${WS_1}/quote_communications/qcomm_1`), commEntry)
      );
      await assertSucceeds(
        updateDoc(doc(memberDb, `workspaces/${WS_1}/quotes/qt_1`), {
          responsibleMemberUid: UID_MEMBER_1,
          responsibleMemberName: 'Alpha Member',
          nextFollowUpDate: '2026-05-15',
          nextActionNote: 'Follow up after board review',
          lastContactDate: '2026-05-10',
          lastContactAt: '2026-05-10T10:30:00.000Z',
          lastContactChannel: 'phone',
          lastContactSummary: 'Discussed phase 1 scope and deposit schedule',
          updatedBy: UID_MEMBER_1,
          updatedAt: '2026-05-10T10:35:00.000Z',
        })
      );
      await assertSucceeds(
        getDoc(doc(ownerDb, `workspaces/${WS_1}/quote_communications/qcomm_1`))
      );
      await assertSucceeds(
        getDoc(doc(memberDb, `workspaces/${WS_1}/quote_communications/qcomm_1`))
      );

      // Client Admin and Client Member are strictly denied reading, listing, or writing quote_communications
      await assertFails(
        getDoc(doc(clientAdminDb, `workspaces/${WS_1}/quote_communications/qcomm_1`))
      );
      await assertFails(
        getDocs(collection(clientAdminDb, `workspaces/${WS_1}/quote_communications`))
      );
      await assertFails(
        getDoc(doc(clientMemberDb, `workspaces/${WS_1}/quote_communications/qcomm_1`))
      );
      await assertFails(
        setDoc(doc(clientAdminDb, `workspaces/${WS_1}/quote_communications/qcomm_spoof`), {
          ...commEntry,
          id: 'qcomm_spoof',
          actorUid: UID_CLIENT_ADMIN,
        })
      );
    });

    it('21. Email & Password authentication: unverified accounts can only access own profile; strictly denied workspace and client access until email_verified == true', async () => {
      const UID_UNVERIFIED = 'uid_unverified_auth_user';
      const UNVERIFIED_EMAIL = 'unverified.register@studio.com';

      // 1. Unverified caller: authed with email_verified: false
      const unverifiedDb = authedDb(UID_UNVERIFIED, UNVERIFIED_EMAIL, false);

      // 2. Unverified caller CAN create and read their own user profile document
      const userProfilePayload: UserProfile = {
        uid: UID_UNVERIFIED,
        email: UNVERIFIED_EMAIL,
        displayName: 'Registered Unverified User',
        themePreference: 'system',
        reducedTransparency: false,
        activeWorkspaceId: '',
        createdAt: '2026-11-09T10:00:00Z',
        updatedAt: '2026-11-09T10:00:00Z',
      };

      await assertSucceeds(
        setDoc(doc(unverifiedDb, `users/${UID_UNVERIFIED}`), userProfilePayload)
      );
      await assertSucceeds(
        getDoc(doc(unverifiedDb, `users/${UID_UNVERIFIED}`))
      );

      // 3. Unverified caller CANNOT read another user's profile
      await assertFails(
        getDoc(doc(unverifiedDb, `users/${UID_OWNER_1}`))
      );

      // 4. Unverified caller CANNOT list /users collection (PII isolation)
      await assertFails(
        getDocs(collection(unverifiedDb, 'users'))
      );

      // 5. Unverified caller is strictly DENIED listing or reading user_memberships
      await assertFails(
        getDocs(collection(unverifiedDb, 'user_memberships'))
      );

      // 6. Unverified caller is strictly DENIED accessing any workspace or subcollection
      await assertFails(
        getDoc(doc(unverifiedDb, `workspaces/${WS_1}`))
      );
      await assertFails(
        getDocs(collection(unverifiedDb, `workspaces/${WS_1}/clients`))
      );
      await assertFails(
        getDocs(collection(unverifiedDb, `workspaces/${WS_1}/quotes`))
      );

      // 7. Verified caller (email_verified: true) can access verified operations
      const verifiedDb = authedDb(UID_UNVERIFIED, UNVERIFIED_EMAIL, true);
      await assertSucceeds(
        getDoc(doc(verifiedDb, `users/${UID_UNVERIFIED}`))
      );
    });

    it('22. Public registration & onboarding isolation: verified new user creates workspace atomically on backend, receives exclusive Owner role, duplicate prevention is enforced, and client SDK direct writes are denied', async () => {
      const UID_NEW_PUBLIC = 'uid_public_user_99';
      const EMAIL_NEW_PUBLIC = 'newuser@example.com';

      // 1. Unverified new user cannot create workspace via backend (throws EMAIL_NOT_VERIFIED)
      await expect(
        createWorkspaceOnServer({
          db: adminDb,
          caller: {
            uid: UID_NEW_PUBLIC,
            email: EMAIL_NEW_PUBLIC,
            emailVerified: false,
          },
          workspaceName: 'Acme Test Studio',
        })
      ).rejects.toThrow('Your email address must be verified before you can create a workspace.');

      // 2. Verified new user with 0 memberships CANNOT read existing workspaces (WS_1, WS_2)
      const newVerifiedDb = authedDb(UID_NEW_PUBLIC, EMAIL_NEW_PUBLIC, true);
      await assertFails(getDoc(doc(newVerifiedDb, `workspaces/${WS_1}`)));
      await assertFails(getDoc(doc(newVerifiedDb, `workspaces/${WS_2}`)));
      await assertFails(getDocs(collection(newVerifiedDb, `workspaces/${WS_1}/clients`)));

      // 3. User CANNOT create workspace directly from client SDK (Firestore rules allow create: if false)
      await assertFails(
        setDoc(doc(newVerifiedDb, `workspaces/ws_illegal_direct`), {
          id: 'ws_illegal_direct',
          name: 'Illegal Direct Workspace',
          slug: 'illegal',
          logoText: 'IL',
          contactEmail: EMAIL_NEW_PUBLIC,
          contactPhone: '',
          billingAddress: '',
          taxId: '',
          defaultCurrency: 'EUR',
          timezone: 'Europe/Athens',
          dateFormat: 'DD/MM/YYYY',
          ownerId: UID_NEW_PUBLIC,
          hasDemoData: false,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        })
      );

      // 4. User CANNOT assign themselves membership in existing workspace WS_1 directly
      await assertFails(
        setDoc(doc(newVerifiedDb, `workspaces/${WS_1}/members/${UID_NEW_PUBLIC}`), {
          userId: UID_NEW_PUBLIC,
          workspaceId: WS_1,
          workspaceName: 'Workspace 1',
          email: EMAIL_NEW_PUBLIC,
          displayName: 'Hacker',
          role: 'owner',
          addedBy: UID_NEW_PUBLIC,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        })
      );

      // 5a. Closed self-service signup: a verified user with no owned workspace and no
      // operator authority is rejected and must redeem a studio invitation instead.
      await expect(
        createWorkspaceOnServer({
          db: adminDb,
          env: {},
          caller: {
            uid: UID_NEW_PUBLIC,
            email: EMAIL_NEW_PUBLIC,
            emailVerified: true,
          },
          workspaceName: 'Self Service Attempt',
          clientRequestId: 'req_self_service_attempt',
        })
      ).rejects.toMatchObject({ code: 'STUDIO_INVITATION_REQUIRED', statusCode: 403 });
      expect((await adminDb.doc(`workspaces/${computeDeterministicWorkspaceId(UID_NEW_PUBLIC, 'req_self_service_attempt')}`).get()).exists).toBe(false);
      await expect(
        resolveWorkspaceCreationEligibility({
          db: adminDb,
          env: {},
          caller: { uid: UID_NEW_PUBLIC, email: EMAIL_NEW_PUBLIC, emailVerified: true },
        })
      ).resolves.toMatchObject({ eligible: false, reason: 'invitation_required' });

      // 5b. An authorized platform operator creates the workspace through the backend operation
      const clientReqId = 'req_idempotent_test_001';
      const creationResult = await createWorkspaceOnServer({
        db: adminDb,
        env: {},
        caller: {
          uid: UID_NEW_PUBLIC,
          email: EMAIL_NEW_PUBLIC,
          emailVerified: true,
          displayName: 'New Public Studio Creator',
          platformOperatorClaim: true,
        },
        workspaceName: 'Acme Design Agency',
        defaultCurrency: 'USD',
        timezone: 'America/New_York',
        dateFormat: 'MM/DD/YYYY',
        clientRequestId: clientReqId,
      });

      expect(creationResult.alreadyCreated).toBe(false);
      expect(creationResult.workspace.name).toBe('Acme Design Agency');
      expect(creationResult.workspace.ownerId).toBe(UID_NEW_PUBLIC);
      expect(creationResult.membership.role).toBe('owner');
      expect(creationResult.membership.userId).toBe(UID_NEW_PUBLIC);

      const createdWsId = creationResult.workspace.id;

      // 6. User can now read their own created workspace and its members
      await assertSucceeds(getDoc(doc(newVerifiedDb, `workspaces/${createdWsId}`)));
      await assertSucceeds(getDoc(doc(newVerifiedDb, `workspaces/${createdWsId}/members/${UID_NEW_PUBLIC}`)));
      await assertSucceeds(getDoc(doc(newVerifiedDb, `user_memberships/${UID_NEW_PUBLIC}_${createdWsId}`)));

      // 7. User STILL CANNOT read other workspaces (WS_1, WS_2)
      await assertFails(getDoc(doc(newVerifiedDb, `workspaces/${WS_1}`)));
      await assertFails(getDoc(doc(newVerifiedDb, `workspaces/${WS_2}`)));

      // 8. Idempotent duplicate prevention: repeated call with same clientRequestId returns existing workspace
      const duplicateResult = await createWorkspaceOnServer({
        db: adminDb,
        caller: {
          uid: UID_NEW_PUBLIC,
          email: EMAIL_NEW_PUBLIC,
          emailVerified: true,
          displayName: 'New Public Studio Creator',
        },
        workspaceName: 'Acme Design Agency',
        clientRequestId: clientReqId,
      });
      expect(duplicateResult.alreadyCreated).toBe(true);
      expect(duplicateResult.workspace.id).toBe(createdWsId);
    });

    it('22b. Workspace creation eligibility: existing owners may add workspaces up to the limit, idempotent retries still return, operators are unlimited', async () => {
      const UID_MULTI = 'uid_multi_owner_1';
      const EMAIL_MULTI = 'multi@example.com';
      const caller = { uid: UID_MULTI, email: EMAIL_MULTI, emailVerified: true };

      // Existing owner of WS_1 may create an additional workspace.
      await expect(
        resolveWorkspaceCreationEligibility({
          db: adminDb,
          env: {},
          caller: { uid: UID_OWNER_1, email: 'owner1@rainbyte.studio', emailVerified: true },
        })
      ).resolves.toMatchObject({ eligible: true, reason: 'existing_owner' });

      // Seed MAX_OWNED_WORKSPACES - 1 owned workspaces, then create the last allowed one.
      for (let i = 0; i < MAX_OWNED_WORKSPACES - 1; i++) {
        await adminDb.doc(`workspaces/ws_multi_seed_${i}`).set({ id: `ws_multi_seed_${i}`, ownerId: UID_MULTI, name: `Seed ${i}` });
      }
      const last = await createWorkspaceOnServer({
        db: adminDb,
        env: {},
        caller,
        workspaceName: 'Last Allowed Studio',
        clientRequestId: 'req_multi_last',
      });
      expect(last.alreadyCreated).toBe(false);

      // At the limit: a new workspace is refused...
      await expect(
        createWorkspaceOnServer({ db: adminDb, env: {}, caller, workspaceName: 'One Too Many', clientRequestId: 'req_multi_extra' })
      ).rejects.toMatchObject({ code: 'WORKSPACE_LIMIT_REACHED', statusCode: 403 });
      await expect(resolveWorkspaceCreationEligibility({ db: adminDb, env: {}, caller })).resolves.toMatchObject({
        eligible: false,
        reason: 'owner_limit_reached',
        ownedWorkspaceCount: MAX_OWNED_WORKSPACES,
      });

      // ...but an idempotent retry of the already-created workspace still succeeds.
      const retry = await createWorkspaceOnServer({
        db: adminDb,
        env: {},
        caller,
        workspaceName: 'Last Allowed Studio',
        clientRequestId: 'req_multi_last',
      });
      expect(retry.alreadyCreated).toBe(true);
      expect(retry.workspace.id).toBe(last.workspace.id);

      // Operators listed in PLATFORM_OPERATOR_UIDS are not limited.
      await expect(
        resolveWorkspaceCreationEligibility({ db: adminDb, env: { PLATFORM_OPERATOR_UIDS: UID_MULTI }, caller })
      ).resolves.toMatchObject({ eligible: true, reason: 'platform_operator' });

      // Unverified callers are never eligible.
      await expect(
        resolveWorkspaceCreationEligibility({ db: adminDb, env: {}, caller: { ...caller, emailVerified: false } })
      ).resolves.toMatchObject({ eligible: false, reason: 'email_not_verified' });
    });

    it('22c. Studio signup modes & waitlist: invite by default, operator-only mode changes, waitlist join/approve/decline, open signup, and client SDK isolation', async () => {
      const OPERATOR = { uid: 'uid_platform_op', email: 'op@rainbyte.studio', emailVerified: true, platformOperatorClaim: true };
      const NON_OPERATOR = { uid: UID_OWNER_1, email: 'owner1@rainbyte.studio', emailVerified: true };
      const APPLICANT = { uid: 'uid_waitlist_applicant', email: 'Applicant@Example.com', emailVerified: true, displayName: 'Ana Applicant' };
      const DECLINED = { uid: 'uid_waitlist_declined', email: 'declined@example.com', emailVerified: true };
      const OPEN_USER = { uid: 'uid_open_signup_user', email: 'open@example.com', emailVerified: true };

      // Default (no setting, no env) is invite.
      await expect(getStudioSignupMode(adminDb, {})).resolves.toBe('invite');
      await expect(getStudioSignupMode(adminDb, { STUDIO_SIGNUP_MODE: 'waitlist' })).resolves.toBe('waitlist');
      await expect(getStudioSignupMode(adminDb, { STUDIO_SIGNUP_MODE: 'bogus' })).resolves.toBe('invite');

      // Waitlist is closed in invite mode.
      await expect(
        joinStudioWaitlist({ db: adminDb, env: {}, caller: APPLICANT, studioName: 'Applicant Studio' })
      ).rejects.toMatchObject({ code: 'WAITLIST_CLOSED' });

      // Only operators can change the mode or list/decide entries.
      await expect(setStudioSignupMode({ db: adminDb, env: {}, caller: NON_OPERATOR, mode: 'open' })).rejects.toMatchObject({
        code: 'NOT_PLATFORM_OPERATOR',
      });
      await expect(listStudioWaitlist({ db: adminDb, env: {}, caller: NON_OPERATOR })).rejects.toMatchObject({
        code: 'NOT_PLATFORM_OPERATOR',
      });
      await expect(setStudioSignupMode({ db: adminDb, env: {}, caller: OPERATOR, mode: 'nonsense' })).rejects.toMatchObject({
        code: 'INVALID_SIGNUP_MODE',
      });
      await expect(setStudioSignupMode({ db: adminDb, env: {}, caller: OPERATOR, mode: 'waitlist' })).resolves.toEqual({
        mode: 'waitlist',
      });
      // Stored setting overrides the env fallback.
      await expect(getStudioSignupMode(adminDb, { STUDIO_SIGNUP_MODE: 'open' })).resolves.toBe('waitlist');

      // Join: validation, normalization, idempotency.
      await expect(
        joinStudioWaitlist({ db: adminDb, env: {}, caller: APPLICANT, studioName: ' ' })
      ).rejects.toMatchObject({ code: 'INVALID_STUDIO_NAME' });
      await expect(
        joinStudioWaitlist({ db: adminDb, env: {}, caller: { ...APPLICANT, emailVerified: false }, studioName: 'X Studio' })
      ).rejects.toMatchObject({ code: 'EMAIL_NOT_VERIFIED' });
      const joined = await joinStudioWaitlist({
        db: adminDb,
        env: {},
        caller: APPLICANT,
        studioName: 'Applicant Studio',
        website: 'applicant.example',
        message: 'We build sites.',
      });
      expect(joined.created).toBe(true);
      expect(joined.entry).toMatchObject({
        status: 'pending',
        email: 'applicant@example.com',
        website: 'https://applicant.example/',
      });
      const rejoined = await joinStudioWaitlist({ db: adminDb, env: {}, caller: APPLICANT, studioName: 'Applicant Studio Ltd' });
      expect(rejoined.created).toBe(false);
      expect(rejoined.entry.studioName).toBe('Applicant Studio Ltd');

      // Pending applicant cannot create a workspace yet.
      await expect(resolveWorkspaceCreationEligibility({ db: adminDb, env: {}, caller: APPLICANT })).resolves.toMatchObject({
        eligible: false,
        reason: 'invitation_required',
        signupMode: 'waitlist',
        waitlistStatus: 'pending',
      });
      await expect(
        createWorkspaceOnServer({ db: adminDb, env: {}, caller: APPLICANT, workspaceName: 'Too Early', clientRequestId: 'req_wait_early' })
      ).rejects.toMatchObject({ code: 'STUDIO_INVITATION_REQUIRED' });

      // Operator approves → applicant may create exactly as a studio owner.
      await joinStudioWaitlist({ db: adminDb, env: {}, caller: DECLINED, studioName: 'Declined Studio' });
      const listed = await listStudioWaitlist({ db: adminDb, env: {}, caller: OPERATOR });
      expect(listed.mode).toBe('waitlist');
      expect(listed.entries.map((e) => e.uid).sort()).toEqual([APPLICANT.uid, DECLINED.uid].sort());
      await expect(
        decideStudioWaitlistEntry({ db: adminDb, env: {}, caller: NON_OPERATOR, uid: APPLICANT.uid, decision: 'approve' })
      ).rejects.toMatchObject({ code: 'NOT_PLATFORM_OPERATOR' });
      await expect(
        decideStudioWaitlistEntry({ db: adminDb, env: {}, caller: OPERATOR, uid: 'uid_missing_entry', decision: 'approve' })
      ).rejects.toMatchObject({ code: 'WAITLIST_ENTRY_NOT_FOUND' });
      const approved = await decideStudioWaitlistEntry({ db: adminDb, env: {}, caller: OPERATOR, uid: APPLICANT.uid, decision: 'approve' });
      expect(approved.entry).toMatchObject({ status: 'approved', decidedBy: OPERATOR.uid });
      await decideStudioWaitlistEntry({ db: adminDb, env: {}, caller: OPERATOR, uid: DECLINED.uid, decision: 'decline' });

      await expect(resolveWorkspaceCreationEligibility({ db: adminDb, env: {}, caller: APPLICANT })).resolves.toMatchObject({
        eligible: true,
        reason: 'waitlist_approved',
      });
      const created = await createWorkspaceOnServer({
        db: adminDb,
        env: {},
        caller: APPLICANT,
        workspaceName: 'Applicant Studio',
        clientRequestId: 'req_wait_approved',
      });
      expect(created.workspace.ownerId).toBe(APPLICANT.uid);

      // Declined entries stay declined and cannot re-apply.
      const declinedRejoin = await joinStudioWaitlist({ db: adminDb, env: {}, caller: DECLINED, studioName: 'Try Again' });
      expect(declinedRejoin.entry.status).toBe('declined');
      await expect(resolveWorkspaceCreationEligibility({ db: adminDb, env: {}, caller: DECLINED })).resolves.toMatchObject({
        eligible: false,
        waitlistStatus: 'declined',
      });

      // Open mode: any verified account may create; the owner limit still applies via existing tests.
      await setStudioSignupMode({ db: adminDb, env: {}, caller: OPERATOR, mode: 'open' });
      await expect(resolveWorkspaceCreationEligibility({ db: adminDb, env: {}, caller: OPEN_USER })).resolves.toMatchObject({
        eligible: true,
        reason: 'open_signup',
      });
      await expect(
        joinStudioWaitlist({ db: adminDb, env: {}, caller: OPEN_USER, studioName: 'Open Studio' })
      ).rejects.toMatchObject({ code: 'WAITLIST_CLOSED' });

      // Client SDK can never read or write the settings or the waitlist.
      const applicantDb = authedDb(APPLICANT.uid, 'applicant@example.com', true);
      const ownerDb = authedDb(UID_OWNER_1, 'owner1@rainbyte.studio', true);
      await assertFails(getDoc(doc(applicantDb, `studio_waitlist/${APPLICANT.uid}`)));
      await assertFails(getDocs(collection(ownerDb, 'studio_waitlist')));
      await assertFails(setDoc(doc(applicantDb, `studio_waitlist/${APPLICANT.uid}`), { status: 'approved' }));
      await assertFails(getDoc(doc(ownerDb, 'platform_settings/studio_signup')));
      await assertFails(setDoc(doc(ownerDb, 'platform_settings/studio_signup'), { mode: 'open' }));
    });

    it('23. Notification Center v1.0: Enforces recipient-only read/update isolation, cross-workspace isolation, Client Portal role boundaries, immutable fields, and membership revocation', async () => {
      const owner1Db = authedDb(UID_OWNER_1, 'owner1@rainbyte.studio', true);
      const member1Db = authedDb(UID_MEMBER_1, 'member1@rainbyte.studio', true);
      const owner2Db = authedDb(UID_OWNER_2, 'owner2@rainbyte.studio', true);
      const clientAdminDb = authedDb(UID_CLIENT_ADMIN, 'admin@kallisto.gr', true);
      const clientMemberDb = authedDb(UID_CLIENT_MEMBER, 'member@kallisto.gr', true);
      const clientOtherDb = authedDb(UID_CLIENT_OTHER, 'admin@other.org', true);
      const unauthedDb = testEnv.unauthenticatedContext().firestore();

      const nowISO = '2026-11-09T12:00:00.000Z';

      // 1. Authorized Client Portal user creates a Studio-scoped notification (e.g. request submitted),
      // and authorized Studio member creates User-targeted and Client-targeted notifications
      const studioNotifId = 'pnotif_studio_req_1';
      await assertSucceeds(
        setDoc(doc(clientAdminDb, `workspaces/${WS_1}/portal_notifications/${studioNotifId}`), {
          id: studioNotifId,
          workspaceId: WS_1,
          clientId: CLIENT_A,
          recipientScope: 'studio',
          category: 'requests',
          eventType: 'request.created',
          title: 'New client request submitted',
          message: 'Kallisto submitted a new request.',
          entityType: 'request',
          entityId: 'req_101',
          actionUrl: '#requests?requestId=req_101',
          dedupeKey: 'request.created:studio:req_101',
          read: false,
          readByUids: [],
          createdBy: UID_CLIENT_ADMIN,
          createdAt: nowISO,
          updatedAt: nowISO,
          isDemo: false,
        })
      );

      const userNotifId = 'pnotif_user_task_1';
      await assertSucceeds(
        setDoc(doc(owner1Db, `workspaces/${WS_1}/portal_notifications/${userNotifId}`), {
          id: userNotifId,
          workspaceId: WS_1,
          recipientScope: 'user',
          targetUserUid: UID_MEMBER_1,
          recipientUserId: UID_MEMBER_1,
          category: 'tasks',
          eventType: 'task.assigned',
          title: 'Task assigned to you: Design Review',
          message: 'Alpha Owner assigned a task to you.',
          entityType: 'task',
          entityId: 'tsk_201',
          actionUrl: '#tasks?taskId=tsk_201',
          dedupeKey: `task.assigned:${UID_MEMBER_1}:tsk_201`,
          read: false,
          readByUids: [],
          actorUid: UID_OWNER_1,
          actorName: 'Alpha Owner',
          createdBy: UID_OWNER_1,
          createdAt: nowISO,
          updatedAt: nowISO,
          isDemo: false,
        })
      );

      const clientAllNotifId = 'pnotif_client_all_1';
      await assertSucceeds(
        setDoc(doc(owner1Db, `workspaces/${WS_1}/portal_notifications/${clientAllNotifId}`), {
          id: clientAllNotifId,
          workspaceId: WS_1,
          clientId: CLIENT_A,
          recipientScope: 'client',
          targetClientRole: 'all',
          category: 'requests',
          eventType: 'request.status_changed',
          title: 'Request status updated',
          message: 'Your request is now In Progress.',
          entityType: 'request',
          entityId: 'req_101',
          actionUrl: '#requests?requestId=req_101',
          dedupeKey: 'request.status_changed:client:req_101:in_progress',
          read: false,
          readByUids: [],
          createdBy: UID_OWNER_1,
          createdAt: nowISO,
          updatedAt: nowISO,
          isDemo: false,
        })
      );

      const clientAdminOnlyNotifId = 'pnotif_client_admin_quote_1';
      await assertSucceeds(
        setDoc(doc(owner1Db, `workspaces/${WS_1}/portal_notifications/${clientAdminOnlyNotifId}`), {
          id: clientAdminOnlyNotifId,
          workspaceId: WS_1,
          clientId: CLIENT_A,
          recipientScope: 'client',
          targetClientRole: 'client_admin',
          category: 'quotes',
          eventType: 'quote.sent',
          title: 'New quote ready for review',
          message: 'Quote Q-2026-010 has been sent.',
          entityType: 'quote',
          entityId: 'qt_10',
          actionUrl: '#quotes?quoteId=qt_10',
          dedupeKey: 'quote.sent:client:qt_10:v1',
          read: false,
          readByUids: [],
          createdBy: UID_OWNER_1,
          createdAt: nowISO,
          updatedAt: nowISO,
          isDemo: false,
        })
      );

      // 2. Unauthorized notification creation rejected
      // 2a. Unauthenticated user cannot create notification
      await assertFails(
        setDoc(doc(unauthedDb, `workspaces/${WS_1}/portal_notifications/pnotif_unauth`), {
          id: 'pnotif_unauth',
          workspaceId: WS_1,
          recipientScope: 'studio',
          eventType: 'request.created',
          title: 'Spoofed',
          message: 'Spoofed',
          entityType: 'request',
          entityId: 'req_999',
          dedupeKey: 'spoof:1',
          read: false,
          createdBy: 'anon',
          createdAt: nowISO,
          updatedAt: nowISO,
        })
      );

      // 2b. Cross-workspace user (WS_2 owner) cannot create notification in WS_1
      await assertFails(
        setDoc(doc(owner2Db, `workspaces/${WS_1}/portal_notifications/pnotif_cross_ws`), {
          id: 'pnotif_cross_ws',
          workspaceId: WS_1,
          recipientScope: 'studio',
          eventType: 'request.created',
          title: 'Cross WS Spoof',
          message: 'Spoofed',
          entityType: 'request',
          entityId: 'req_999',
          dedupeKey: 'spoof:2',
          read: false,
          createdBy: UID_OWNER_2,
          createdAt: nowISO,
          updatedAt: nowISO,
        })
      );

      // 2c. Client Portal user CANNOT create a notification targeting 'client' or 'user' scope
      await assertFails(
        setDoc(doc(clientAdminDb, `workspaces/${WS_1}/portal_notifications/pnotif_client_spoof_scope`), {
          id: 'pnotif_client_spoof_scope',
          workspaceId: WS_1,
          clientId: CLIENT_A,
          recipientScope: 'client',
          eventType: 'quote.sent',
          title: 'Client spoofing studio notification',
          message: 'Spoofed',
          entityType: 'quote',
          entityId: 'qt_10',
          dedupeKey: 'spoof:3',
          read: false,
          createdBy: UID_CLIENT_ADMIN,
          createdAt: nowISO,
          updatedAt: nowISO,
        })
      );

      // 2d. User-scoped notification without targetUserUid is rejected by schema validation
      await assertFails(
        setDoc(doc(owner1Db, `workspaces/${WS_1}/portal_notifications/pnotif_invalid_user_scope`), {
          id: 'pnotif_invalid_user_scope',
          workspaceId: WS_1,
          recipientScope: 'user',
          eventType: 'task.assigned',
          title: 'Missing targetUserUid',
          message: 'Invalid',
          entityType: 'task',
          entityId: 'tsk_201',
          dedupeKey: 'invalid:user:1',
          read: false,
          createdBy: UID_OWNER_1,
          createdAt: nowISO,
          updatedAt: nowISO,
        })
      );

      // 3. Recipient-only read isolation
      // 3a. UID_MEMBER_1 CAN read their direct 'user' notification via getDoc and getDocs query
      await assertSucceeds(getDoc(doc(member1Db, `workspaces/${WS_1}/portal_notifications/${userNotifId}`)));
      const memberUserQuerySnap = await assertSucceeds(
        getDocs(
          query(
            collection(member1Db, `workspaces/${WS_1}/portal_notifications`),
            where('recipientScope', '==', 'user'),
            where('targetUserUid', '==', UID_MEMBER_1)
          )
        )
      );
      expect(memberUserQuerySnap.docs.map((d) => d.id)).toContain(userNotifId);

      // 3b. UID_OWNER_1 CANNOT read UID_MEMBER_1's direct 'user' notification
      await assertFails(getDoc(doc(owner1Db, `workspaces/${WS_1}/portal_notifications/${userNotifId}`)));
      await assertFails(
        getDocs(
          query(
            collection(owner1Db, `workspaces/${WS_1}/portal_notifications`),
            where('recipientScope', '==', 'user'),
            where('targetUserUid', '==', UID_MEMBER_1)
          )
        )
      );

      // 3c. Studio members (UID_OWNER_1 and UID_MEMBER_1) CAN read 'studio' notifications
      await assertSucceeds(getDoc(doc(owner1Db, `workspaces/${WS_1}/portal_notifications/${studioNotifId}`)));
      await assertSucceeds(getDoc(doc(member1Db, `workspaces/${WS_1}/portal_notifications/${studioNotifId}`)));
      const studioQuerySnap = await assertSucceeds(
        getDocs(
          query(
            collection(owner1Db, `workspaces/${WS_1}/portal_notifications`),
            where('recipientScope', '==', 'studio')
          )
        )
      );
      expect(studioQuerySnap.docs.map((d) => d.id)).toContain(studioNotifId);

      // 4. Cross-workspace isolation: WS_2 owner CANNOT read or query any notifications in WS_1
      await assertFails(getDoc(doc(owner2Db, `workspaces/${WS_1}/portal_notifications/${studioNotifId}`)));
      await assertFails(
        getDocs(
          query(
            collection(owner2Db, `workspaces/${WS_1}/portal_notifications`),
            where('recipientScope', '==', 'studio')
          )
        )
      );

      // 5. Client Portal isolation & role gating
      // 5a. Client Admin CANNOT read 'studio' or 'user' notifications
      await assertFails(getDoc(doc(clientAdminDb, `workspaces/${WS_1}/portal_notifications/${studioNotifId}`)));
      await assertFails(getDoc(doc(clientAdminDb, `workspaces/${WS_1}/portal_notifications/${userNotifId}`)));

      // 5b. Client Admin CAN read both 'all' and 'client_admin' notifications for CLIENT_A
      await assertSucceeds(getDoc(doc(clientAdminDb, `workspaces/${WS_1}/portal_notifications/${clientAllNotifId}`)));
      await assertSucceeds(getDoc(doc(clientAdminDb, `workspaces/${WS_1}/portal_notifications/${clientAdminOnlyNotifId}`)));
      const clientAdminQuerySnap = await assertSucceeds(
        getDocs(
          query(
            collection(clientAdminDb, `workspaces/${WS_1}/portal_notifications`),
            where('recipientScope', '==', 'client'),
            where('clientId', '==', CLIENT_A)
          )
        )
      );
      expect(clientAdminQuerySnap.docs.map((d) => d.id)).toEqual(
        expect.arrayContaining([clientAllNotifId, clientAdminOnlyNotifId])
      );

      // 5c. Client Member CAN read 'all' notifications for CLIENT_A, but CANNOT read 'client_admin' notifications
      await assertSucceeds(getDoc(doc(clientMemberDb, `workspaces/${WS_1}/portal_notifications/${clientAllNotifId}`)));
      await assertFails(getDoc(doc(clientMemberDb, `workspaces/${WS_1}/portal_notifications/${clientAdminOnlyNotifId}`)));
      const clientMemberQuerySnap = await assertSucceeds(
        getDocs(
          query(
            collection(clientMemberDb, `workspaces/${WS_1}/portal_notifications`),
            where('recipientScope', '==', 'client'),
            where('clientId', '==', CLIENT_A),
            where('targetClientRole', '==', 'all')
          )
        )
      );
      expect(clientMemberQuerySnap.docs.map((d) => d.id)).toEqual([clientAllNotifId]);

      // 5d. Client Admin from CLIENT_B CANNOT read CLIENT_A notifications
      await assertFails(getDoc(doc(clientOtherDb, `workspaces/${WS_1}/portal_notifications/${clientAllNotifId}`)));

      // 6. Mark as read & Immutable field enforcement
      // 6a. Authorized recipient (UID_MEMBER_1) can mark their direct notification as read
      const readAtISO = '2026-11-09T12:15:00.000Z';
      await assertSucceeds(
        updateDoc(doc(member1Db, `workspaces/${WS_1}/portal_notifications/${userNotifId}`), {
          read: true,
          readAt: readAtISO,
          readByUids: [UID_MEMBER_1],
          updatedAt: readAtISO,
        })
      );

      // 6b. Unauthorized user (UID_OWNER_1) CANNOT mark UID_MEMBER_1's direct notification as read
      await assertFails(
        updateDoc(doc(owner1Db, `workspaces/${WS_1}/portal_notifications/${userNotifId}`), {
          read: true,
          readAt: readAtISO,
          readByUids: [UID_OWNER_1],
          updatedAt: readAtISO,
        })
      );

      // 6c. Immutable fields (title, message, recipientScope, eventType, createdAt, dedupeKey) CANNOT be modified on update
      await assertFails(
        updateDoc(doc(member1Db, `workspaces/${WS_1}/portal_notifications/${userNotifId}`), {
          title: 'Tampered Title',
          updatedAt: readAtISO,
        })
      );
      await assertFails(
        updateDoc(doc(owner1Db, `workspaces/${WS_1}/portal_notifications/${studioNotifId}`), {
          recipientScope: 'client',
          updatedAt: readAtISO,
        })
      );

      // 6d. Batch Mark All as Read works for authorized Studio recipient
      const batch = writeBatch(owner1Db);
      batch.update(doc(owner1Db, `workspaces/${WS_1}/portal_notifications/${studioNotifId}`), {
        read: true,
        readAt: readAtISO,
        readByUids: [UID_OWNER_1],
        updatedAt: readAtISO,
      });
      await assertSucceeds(batch.commit());

      // 7. Role change & membership revocation immediately revokes access
      // 7a. Revoking UID_MEMBER_1's workspace membership immediately blocks reading studio & user notifications in WS_1
      await adminDb.doc(`workspaces/${WS_1}/members/${UID_MEMBER_1}`).delete();
      await assertFails(getDoc(doc(member1Db, `workspaces/${WS_1}/portal_notifications/${studioNotifId}`)));
      await assertFails(getDoc(doc(member1Db, `workspaces/${WS_1}/portal_notifications/${userNotifId}`)));

      // 7b. Downgrading UID_CLIENT_ADMIN to 'client_member' immediately blocks reading 'client_admin' notifications
      const clientAdminMembershipId = computeDeterministicClientMembershipId(WS_1, CLIENT_A, UID_CLIENT_ADMIN);
      await adminDb.doc(`workspaces/${WS_1}/client_memberships/${clientAdminMembershipId}`).update({
        role: 'client_member',
      });
      await assertFails(getDoc(doc(clientAdminDb, `workspaces/${WS_1}/portal_notifications/${clientAdminOnlyNotifId}`)));
      await assertSucceeds(getDoc(doc(clientAdminDb, `workspaces/${WS_1}/portal_notifications/${clientAllNotifId}`)));

      // 7c. Revoking UID_CLIENT_ADMIN's client membership immediately blocks all client notification access
      await adminDb.doc(`workspaces/${WS_1}/client_memberships/${clientAdminMembershipId}`).update({
        status: 'revoked',
      });
      await assertFails(getDoc(doc(clientAdminDb, `workspaces/${WS_1}/portal_notifications/${clientAllNotifId}`)));
    });

    it('24. Studio Team Member Invitations: owner-only creation, SHA-256 token hashing, duplicate prevention, token rotation, revocation, expiry, email match, verified-email enforcement, single-use redemption, and Firestore rule isolation', async () => {
      const owner1Db = authedDb(UID_OWNER_1, 'owner1@alpha.studio');
      const member1Db = authedDb(UID_MEMBER_1, 'member1@alpha.studio');
      const owner2Db = authedDb(UID_OWNER_2, 'owner2@beta.studio');
      const clientAdminDb = authedDb(UID_CLIENT_ADMIN, 'admin@kallisto.gr');
      const unauthDb = testEnv.unauthenticatedContext().firestore();
      const baseNowMs = new Date('2026-11-09T12:00:00.000Z').getTime();

      // 1. Non-owner studio member CANNOT create a workspace member invitation
      await expect(
        createWorkspaceMemberInvitationOnServer({
          db: adminDb,
          caller: {
            uid: UID_MEMBER_1,
            email: 'member1@alpha.studio',
            emailVerified: true,
            displayName: 'Member One',
          },
          workspaceId: WS_1,
          email: 'designer@alpha.studio',
          role: 'member',
          serverNow: new Date(baseNowMs),
        })
      ).rejects.toMatchObject({
        code: 'FORBIDDEN',
        statusCode: 403,
      });

      // 2. Unverified owner CANNOT create a workspace member invitation
      await expect(
        createWorkspaceMemberInvitationOnServer({
          db: adminDb,
          caller: {
            uid: UID_OWNER_1,
            email: 'owner1@alpha.studio',
            emailVerified: false,
            displayName: 'Owner One',
          },
          workspaceId: WS_1,
          email: 'designer@alpha.studio',
          role: 'member',
          serverNow: new Date(baseNowMs),
        })
      ).rejects.toMatchObject({
        code: 'EMAIL_NOT_VERIFIED',
        statusCode: 403,
      });

      // 3. Invalid email or invalid role rejected
      await expect(
        createWorkspaceMemberInvitationOnServer({
          db: adminDb,
          caller: {
            uid: UID_OWNER_1,
            email: 'owner1@alpha.studio',
            emailVerified: true,
            displayName: 'Owner One',
          },
          workspaceId: WS_1,
          email: 'not-an-email',
          role: 'member',
          serverNow: new Date(baseNowMs),
        })
      ).rejects.toMatchObject({
        code: 'INVALID_ARGUMENT',
        statusCode: 400,
      });

      // 4. Existing active workspace member cannot be invited again
      await expect(
        createWorkspaceMemberInvitationOnServer({
          db: adminDb,
          caller: {
            uid: UID_OWNER_1,
            email: 'owner1@rainbyte.studio',
            emailVerified: true,
            displayName: 'Owner One',
          },
          workspaceId: WS_1,
          email: 'member1@rainbyte.studio',
          role: 'member',
          serverNow: new Date(baseNowMs),
        })
      ).rejects.toMatchObject({
        code: 'ALREADY_WORKSPACE_MEMBER',
        statusCode: 409,
      });

      // 5. Workspace Owner creates a valid 'member' invitation
      const created = await createWorkspaceMemberInvitationOnServer({
        db: adminDb,
        caller: {
          uid: UID_OWNER_1,
          email: 'owner1@alpha.studio',
          emailVerified: true,
          displayName: 'Owner One',
        },
        workspaceId: WS_1,
        email: '  Designer@Alpha.Studio ',
        role: 'member',
        fullName: 'Eleni Designer',
        serverNow: new Date(baseNowMs),
      });

      expect(created.invitation.email).toBe('designer@alpha.studio');
      expect(created.invitation.role).toBe('member');
      expect(created.invitation.status).toBe('pending');
      expect(created.invitationUrl).toContain('?member_invite=');

      // Verify raw token is NEVER stored in Firestore — only SHA-256 tokenHash
      const storedSnap = await adminDb
        .doc(`workspaces/${WS_1}/member_invitations/${created.invitation.id}`)
        .get();
      expect(storedSnap.exists).toBe(true);
      const storedData = storedSnap.data()!;
      expect(storedData.tokenHash).toMatch(/^[0-9a-f]{64}$/);
      expect('rawToken' in storedData).toBe(false);

      // Extract workspaceId, invitationId, and rawToken from the generated URL
      const decodedUrl = decodeURIComponent(created.invitationUrl);
      const match = decodedUrl.match(/member_invite=([^.]+)\.([^.]+)\.([0-9a-f]{64})/);
      expect(match).not.toBeNull();
      const [, parsedWsId, invId, firstRawToken] = match!;
      expect(parsedWsId).toBe(WS_1);
      expect(hashInvitationTokenSync(firstRawToken)).toBe(storedData.tokenHash);

      // 6. Firestore Security Rules on member_invitations:
      // Studio members of WS_1 can read; other workspace owners, clients, and unauthenticated users are DENIED;
      // ALL client-side writes (create, update, delete) are DENIED even for WS_1 owner!
      await assertSucceeds(
        getDoc(doc(owner1Db, `workspaces/${WS_1}/member_invitations/${invId}`))
      );
      await assertSucceeds(
        getDoc(doc(member1Db, `workspaces/${WS_1}/member_invitations/${invId}`))
      );
      await assertFails(
        getDoc(doc(owner2Db, `workspaces/${WS_1}/member_invitations/${invId}`))
      );
      await assertFails(
        getDoc(doc(clientAdminDb, `workspaces/${WS_1}/member_invitations/${invId}`))
      );
      await assertFails(
        getDoc(doc(unauthDb, `workspaces/${WS_1}/member_invitations/${invId}`))
      );
      await assertFails(
        updateDoc(doc(owner1Db, `workspaces/${WS_1}/member_invitations/${invId}`), {
          status: 'revoked',
        })
      );

      // 7. Duplicate pending invitation for the same email is rejected unless reissue: true
      await expect(
        createWorkspaceMemberInvitationOnServer({
          db: adminDb,
          caller: {
            uid: UID_OWNER_1,
            email: 'owner1@alpha.studio',
            emailVerified: true,
            displayName: 'Owner One',
          },
          workspaceId: WS_1,
          email: 'designer@alpha.studio',
          role: 'member',
          serverNow: new Date(baseNowMs + 1000),
        })
      ).rejects.toMatchObject({
        code: 'DUPLICATE_PENDING_INVITATION',
        statusCode: 409,
      });

      // 8. Rotating / reissuing the invitation generates a new tokenHash and invalidates the old token
      const rotated = await rotateWorkspaceMemberInvitationOnServer({
        db: adminDb,
        caller: {
          uid: UID_OWNER_1,
          email: 'owner1@alpha.studio',
          emailVerified: true,
          displayName: 'Owner One',
        },
        workspaceId: WS_1,
        invitationId: invId,
        serverNow: new Date(baseNowMs + 5000),
      });
      const rotatedDecoded = decodeURIComponent(rotated.invitationUrl);
      const rotatedMatch = rotatedDecoded.match(/member_invite=([^.]+)\.([^.]+)\.([0-9a-f]{64})/);
      const rotatedRawToken = rotatedMatch![3];
      expect(rotatedRawToken).not.toBe(firstRawToken);

      // Old token is now rejected with 403 INVALID_TOKEN
      await expect(
        previewWorkspaceMemberInvitationOnServer({
          db: adminDb,
          workspaceId: WS_1,
          invitationId: invId,
          rawToken: firstRawToken,
          serverNow: new Date(baseNowMs + 6000),
        })
      ).rejects.toMatchObject({
        code: 'INVALID_TOKEN',
        statusCode: 403,
      });

      // New rotated token previews cleanly
      const preview = await previewWorkspaceMemberInvitationOnServer({
        db: adminDb,
        workspaceId: WS_1,
        invitationId: invId,
        rawToken: rotatedRawToken,
        serverNow: new Date(baseNowMs + 6000),
      });
      expect(preview.workspaceId).toBe(WS_1);
      expect(preview.role).toBe('member');
      expect(preview.status).toBe('pending');

      // 9. Wrong email cannot redeem
      await expect(
        redeemWorkspaceMemberInvitationOnServer({
          db: adminDb,
          caller: {
            uid: 'uid_wrong_colleague',
            email: 'intruder@alpha.studio',
            emailVerified: true,
            displayName: 'Intruder',
          },
          workspaceId: WS_1,
          invitationId: invId,
          rawToken: rotatedRawToken,
          serverNow: new Date(baseNowMs + 10000),
        })
      ).rejects.toMatchObject({
        code: 'EMAIL_MISMATCH',
        statusCode: 403,
      });

      // 10. Unverified email cannot redeem
      await expect(
        redeemWorkspaceMemberInvitationOnServer({
          db: adminDb,
          caller: {
            uid: 'uid_eleni_designer',
            email: 'designer@alpha.studio',
            emailVerified: false,
            displayName: 'Eleni Designer',
          },
          workspaceId: WS_1,
          invitationId: invId,
          rawToken: rotatedRawToken,
          serverNow: new Date(baseNowMs + 10000),
        })
      ).rejects.toMatchObject({
        code: 'EMAIL_NOT_VERIFIED',
        statusCode: 403,
      });

      // 11. Expired invitation cannot be redeemed
      await expect(
        redeemWorkspaceMemberInvitationOnServer({
          db: adminDb,
          caller: {
            uid: 'uid_eleni_designer',
            email: 'designer@alpha.studio',
            emailVerified: true,
            displayName: 'Eleni Designer',
          },
          workspaceId: WS_1,
          invitationId: invId,
          rawToken: rotatedRawToken,
          serverNow: new Date(baseNowMs + 30 * 24 * 60 * 60 * 1000), // +30 days
        })
      ).rejects.toMatchObject({
        code: 'INVITATION_EXPIRED',
        statusCode: 410,
      });

      // 12. Valid redemption grants exact intended role ('member'), writes both membership docs, and never escalates to 'owner' or grants WS_2 access
      const redeemed = await redeemWorkspaceMemberInvitationOnServer({
        db: adminDb,
        caller: {
          uid: 'uid_eleni_designer',
          email: 'Designer@Alpha.Studio',
          emailVerified: true,
          displayName: 'Eleni Papadopoulou',
        },
        workspaceId: WS_1,
        invitationId: invId,
        rawToken: rotatedRawToken,
        serverNow: new Date(baseNowMs + 15000),
      });

      expect(redeemed.alreadyAccepted).toBe(false);
      expect(redeemed.member.userId).toBe('uid_eleni_designer');
      expect(redeemed.member.workspaceId).toBe(WS_1);
      expect(redeemed.member.role).toBe('member');

      // Verify Eleni can now read WS_1 via Firestore rules, cannot read owner-only cost rates, and cannot read WS_2
      const eleniDb = authedDb('uid_eleni_designer', 'designer@alpha.studio');
      await assertSucceeds(getDoc(doc(eleniDb, `workspaces/${WS_1}`)));
      await assertFails(getDoc(doc(eleniDb, `workspaces/${WS_2}`)));

      // 13. Idempotent retry by the same user succeeds with alreadyAccepted: true
      const retryRedeem = await redeemWorkspaceMemberInvitationOnServer({
        db: adminDb,
        caller: {
          uid: 'uid_eleni_designer',
          email: 'designer@alpha.studio',
          emailVerified: true,
          displayName: 'Eleni Papadopoulou',
        },
        workspaceId: WS_1,
        invitationId: invId,
        rawToken: rotatedRawToken,
        serverNow: new Date(baseNowMs + 20000),
      });
      expect(retryRedeem.alreadyAccepted).toBe(true);
      expect(retryRedeem.member.role).toBe('member');

      // 14. Replay by a different UID is rejected (409 INVITATION_ALREADY_USED)
      await expect(
        redeemWorkspaceMemberInvitationOnServer({
          db: adminDb,
          caller: {
            uid: 'uid_replay_attacker',
            email: 'designer@alpha.studio',
            emailVerified: true,
            displayName: 'Replay Attacker',
          },
          workspaceId: WS_1,
          invitationId: invId,
          rawToken: rotatedRawToken,
          serverNow: new Date(baseNowMs + 25000),
        })
      ).rejects.toMatchObject({
        code: 'INVITATION_ALREADY_USED',
        statusCode: 409,
      });

      // 15. Revoking a pending invitation prevents redemption (410 INVITATION_REVOKED)
      const toRevoke = await createWorkspaceMemberInvitationOnServer({
        db: adminDb,
        caller: {
          uid: UID_OWNER_1,
          email: 'owner1@alpha.studio',
          emailVerified: true,
          displayName: 'Owner One',
        },
        workspaceId: WS_1,
        email: 'contractor@alpha.studio',
        role: 'owner',
        serverNow: new Date(baseNowMs + 30000),
      });
      const revokeMatch = decodeURIComponent(toRevoke.invitationUrl).match(
        /member_invite=([^.]+)\.([^.]+)\.([0-9a-f]{64})/
      );
      const revokeInvId = revokeMatch![2];
      const revokeRawToken = revokeMatch![3];

      await revokeWorkspaceMemberInvitationOnServer({
        db: adminDb,
        caller: {
          uid: UID_OWNER_1,
          email: 'owner1@alpha.studio',
          emailVerified: true,
          displayName: 'Owner One',
        },
        workspaceId: WS_1,
        invitationId: revokeInvId,
        serverNow: new Date(baseNowMs + 35000),
      });

      await expect(
        redeemWorkspaceMemberInvitationOnServer({
          db: adminDb,
          caller: {
            uid: 'uid_contractor',
            email: 'contractor@alpha.studio',
            emailVerified: true,
            displayName: 'Contractor',
          },
          workspaceId: WS_1,
          invitationId: revokeInvId,
          rawToken: revokeRawToken,
          serverNow: new Date(baseNowMs + 40000),
        })
      ).rejects.toMatchObject({
        code: 'INVITATION_REVOKED',
        statusCode: 410,
      });
    });

    it('26. Notification Center v2.0 Security Rules: owner-only notificationPreferences updates and protection against tampering with priority or actionRequired', async () => {
      const owner1Db = authedDb(UID_OWNER_1, 'owner1@alpha.studio');
      const owner2Db = authedDb(UID_OWNER_2, 'owner2@beta.studio');
      const clientAdminDb = authedDb(UID_CLIENT_ADMIN, 'admin@kallisto.gr');
      const nowISO = '2026-11-09T12:00:00.000Z';

      // Seed user profile for UID_OWNER_1 matching isValidUserProfile
      await adminDb.doc(`users/${UID_OWNER_1}`).set({
        uid: UID_OWNER_1,
        email: 'owner1@alpha.studio',
        displayName: 'Alpha Owner',
        themePreference: 'system',
        reducedTransparency: false,
        activeWorkspaceId: WS_1,
        createdAt: '2026-10-01T00:00:00.000Z',
        updatedAt: '2026-10-01T00:00:00.000Z',
      });

      const validNotificationPreferences = {
        categories: {
          requests: true,
          change_requests: true,
          quotes: true,
          projects: true,
          tasks: true,
          billing: false,
          services: true,
          workspace: true,
        },
        byWorkspace: {
          [WS_1]: {
            billing: false,
          },
        },
        updatedAt: nowISO,
      };

      // 1. Authenticated user CAN save their own notificationPreferences on /users/{uid}
      await assertSucceeds(
        updateDoc(doc(owner1Db, 'users', UID_OWNER_1), {
          notificationPreferences: validNotificationPreferences,
          updatedAt: nowISO,
        })
      );

      // 2. Another authenticated user CANNOT read or update UID_OWNER_1's notificationPreferences
      await assertFails(getDoc(doc(owner2Db, 'users', UID_OWNER_1)));
      await assertFails(
        updateDoc(doc(owner2Db, 'users', UID_OWNER_1), {
          notificationPreferences: validNotificationPreferences,
          updatedAt: nowISO,
        })
      );

      // 3. Seed a v2.0 notification for UID_CLIENT_ADMIN in WS_1
      const notifId = 'notif_v2_quote_sent';
      await adminDb.doc(`workspaces/${WS_1}/portal_notifications/${notifId}`).set({
        id: notifId,
        workspaceId: WS_1,
        recipientScope: 'client',
        clientId: CLIENT_A,
        targetClientRole: 'client_admin',
        category: 'quotes',
        eventType: 'quote.sent',
        priority: 'important',
        actionRequired: true,
        actionType: 'respond_quote',
        actionLabel: 'Review Quote',
        actionStatus: 'open',
        groupKey: `${WS_1}:client:quotes:quote_update:quote:quo_1:0`,
        isEssentialAlert: false,
        title: 'Quote Sent: Q-2026-099',
        message: 'Please review and respond to Quote Q-2026-099.',
        entityType: 'quote',
        entityId: 'quo_1',
        read: false,
        readByUids: [],
        createdAt: nowISO,
        updatedAt: nowISO,
      });

      // 4. Recipient CAN mark the notification as read
      await assertSucceeds(
        updateDoc(doc(clientAdminDb, 'workspaces', WS_1, 'portal_notifications', notifId), {
          read: true,
          readAt: nowISO,
          readByUids: [UID_CLIENT_ADMIN],
          updatedAt: nowISO,
        })
      );

      // 5. Recipient CANNOT tamper with priority, actionRequired, actionStatus, or isEssentialAlert
      await assertFails(
        updateDoc(doc(clientAdminDb, 'workspaces', WS_1, 'portal_notifications', notifId), {
          priority: 'informational',
          updatedAt: nowISO,
        })
      );
      await assertFails(
        updateDoc(doc(clientAdminDb, 'workspaces', WS_1, 'portal_notifications', notifId), {
          actionRequired: false,
          actionStatus: 'resolved',
          updatedAt: nowISO,
        })
      );

      // 6. Workspace Scope Persistence & Reset Verification:
      // All Workspaces updates `categories` while [Workspace Name] Only updates `byWorkspace[WS_1]`,
      // and Reset to Global Defaults removes `byWorkspace[WS_1]` cleanly in Firestore.
      const globalMutedRequestsPrefs = {
        ...validNotificationPreferences,
        categories: {
          ...validNotificationPreferences.categories,
          requests: false,
        },
        byWorkspace: {
          [WS_1]: {
            billing: false,
            requests: true,
          },
        },
        updatedAt: '2026-11-09T12:05:00.000Z',
      };
      await assertSucceeds(
        updateDoc(doc(owner1Db, 'users', UID_OWNER_1), {
          notificationPreferences: globalMutedRequestsPrefs,
          updatedAt: '2026-11-09T12:05:00.000Z',
        })
      );

      const persistedSnap = await assertSucceeds(getDoc(doc(owner1Db, 'users', UID_OWNER_1)));
      const persistedPrefs = persistedSnap.data()?.notificationPreferences;
      expect(persistedPrefs.categories.requests).toBe(false);
      expect(persistedPrefs.byWorkspace[WS_1].requests).toBe(true);
      expect(persistedPrefs.byWorkspace[WS_1].billing).toBe(false);

      // Reset WS_1 overrides back to global defaults (`byWorkspace: {}`)
      const resetWs1Prefs = {
        categories: persistedPrefs.categories,
        byWorkspace: {},
        updatedAt: '2026-11-09T12:10:00.000Z',
      };
      await assertSucceeds(
        updateDoc(doc(owner1Db, 'users', UID_OWNER_1), {
          notificationPreferences: resetWs1Prefs,
          updatedAt: '2026-11-09T12:10:00.000Z',
        })
      );

      const afterResetSnap = await assertSucceeds(getDoc(doc(owner1Db, 'users', UID_OWNER_1)));
      const afterResetPrefs = afterResetSnap.data()?.notificationPreferences;
      expect(afterResetPrefs.categories.requests).toBe(false);
      expect(afterResetPrefs.byWorkspace[WS_1]).toBeUndefined();
    });

    it('27. Account Identity & Authentication Management v1.0: Enforces verified token-matched email synchronization on /users/{userId}, blocks untrusted email tampering, and preserves UID, Notification Preferences, Studio ownership, and Client Portal access across email changes', async () => {
      const nowISO = '2026-11-09T16:00:00.000Z';
      const initialOwner1Db = authedDb(UID_OWNER_1, 'owner1@alpha.studio', true);
      const owner2Db = authedDb(UID_OWNER_2, 'owner2@beta.studio', true);

      const initialPrefs = {
        categories: {
          requests: true,
          change_requests: true,
          quotes: true,
          projects: true,
          tasks: true,
          billing: false,
          services: true,
          workspace: true,
        },
        byWorkspace: {
          [WS_1]: {
            requests: false,
          },
        },
        updatedAt: nowISO,
      };

      // 1. Seed initial profile for UID_OWNER_1 with notificationPreferences and activeWorkspaceId
      await adminDb.doc(`users/${UID_OWNER_1}`).set({
        uid: UID_OWNER_1,
        email: 'owner1@alpha.studio',
        displayName: 'Alpha Owner',
        themePreference: 'dark',
        reducedTransparency: true,
        activeWorkspaceId: WS_1,
        dismissedSetupChecklists: { [WS_1]: true },
        notificationPreferences: initialPrefs,
        createdAt: nowISO,
        updatedAt: nowISO,
      });

      // 2. Untrusted email change attempt (where incoming().email !== request.auth.token.email) is REJECTED by Firestore Security Rules
      await assertFails(
        updateDoc(doc(initialOwner1Db, 'users', UID_OWNER_1), {
          email: 'spoofed-unverified@rainbyte.studio',
          updatedAt: '2026-11-09T16:05:00.000Z',
        })
      );

      // 3. Unverified token (`email_verified == false`) attempting to update /users/{uid}.email is REJECTED
      const unverifiedNewEmailDb = authedDb(UID_OWNER_1, 'pending-new@rainbyte.studio', false);
      await assertFails(
        updateDoc(doc(unverifiedNewEmailDb, 'users', UID_OWNER_1), {
          email: 'pending-new@rainbyte.studio',
          updatedAt: '2026-11-09T16:06:00.000Z',
        })
      );

      // 4. Another user (UID_OWNER_2) cannot read or modify UID_OWNER_1's /users/{uid} document
      await assertFails(getDoc(doc(owner2Db, 'users', UID_OWNER_1)));
      await assertFails(
        updateDoc(doc(owner2Db, 'users', UID_OWNER_1), {
          email: 'owner2@rainbyte.studio',
          updatedAt: '2026-11-09T16:07:00.000Z',
        })
      );

      // 5. After Firebase Auth confirms the new email (`email_verified == true` and `request.auth.token.email == 'verified-owner1@rainbyte.studio'`),
      // client-side profile email synchronization succeeds and preserves all preferences and UID
      const verifiedNewEmailDb = authedDb(UID_OWNER_1, 'verified-owner1@rainbyte.studio', true);
      await assertSucceeds(
        updateDoc(doc(verifiedNewEmailDb, 'users', UID_OWNER_1), {
          email: 'verified-owner1@rainbyte.studio',
          updatedAt: '2026-11-09T16:10:00.000Z',
        })
      );

      const syncedSnap = await assertSucceeds(getDoc(doc(verifiedNewEmailDb, 'users', UID_OWNER_1)));
      const syncedProfile = syncedSnap.data();
      expect(syncedProfile?.uid).toBe(UID_OWNER_1);
      expect(syncedProfile?.email).toBe('verified-owner1@rainbyte.studio');
      expect(syncedProfile?.activeWorkspaceId).toBe(WS_1);
      expect(syncedProfile?.notificationPreferences).toEqual(initialPrefs);

      // 6. Studio Owner access to WS_1 and all UID-bound memberships remain intact after email change
      const wsSnap = await assertSucceeds(getDoc(doc(verifiedNewEmailDb, 'workspaces', WS_1)));
      expect(wsSnap.exists()).toBe(true);
      const memberSnap = await assertSucceeds(
        getDoc(doc(verifiedNewEmailDb, 'workspaces', WS_1, 'members', UID_OWNER_1))
      );
      expect(memberSnap.data()?.role).toBe('owner');

      // 7. Server-side `syncUserProfileIdentityOnServer` rejects unverified callers and synchronizes verified callers
      await expect(
        syncUserProfileIdentityOnServer({
          db: adminDb,
          caller: {
            uid: UID_OWNER_1,
            email: 'unverified@rainbyte.studio',
            emailVerified: false,
          },
        })
      ).rejects.toThrow(/verified/i);

      // Membership index as written by workspace provisioning (WorkspaceMember shape: `userId`, no `uid`).
      const ownerMemberDoc = (await adminDb.doc(`workspaces/${WS_1}/members/${UID_OWNER_1}`).get()).data()!;
      await adminDb.doc(`user_memberships/${UID_OWNER_1}_${WS_1}`).set(ownerMemberDoc);

      const serverSyncResult = await syncUserProfileIdentityOnServer({
        db: adminDb,
        caller: {
          uid: UID_OWNER_1,
          email: 'server-verified-owner1@rainbyte.studio',
          emailVerified: true,
        },
        serverNowISO: '2026-11-09T16:20:00.000Z',
      });
      expect(serverSyncResult.uid).toBe(UID_OWNER_1);
      expect(serverSyncResult.email).toBe('server-verified-owner1@rainbyte.studio');
      expect(serverSyncResult.emailChanged).toBe(true);
      expect(serverSyncResult.profile.notificationPreferences).toEqual(initialPrefs);

      // A-15 regression: the membership index and workspace member record follow the verified email.
      expect(serverSyncResult.updatedMembershipsCount).toBe(1);
      expect((await adminDb.doc(`user_memberships/${UID_OWNER_1}_${WS_1}`).get()).data()?.email).toBe(
        'server-verified-owner1@rainbyte.studio'
      );
      expect((await adminDb.doc(`workspaces/${WS_1}/members/${UID_OWNER_1}`).get()).data()?.email).toBe(
        'server-verified-owner1@rainbyte.studio'
      );
      expect((await adminDb.doc(`workspaces/${WS_1}/members/${UID_OWNER_1}`).get()).data()?.role).toBe('owner');
    });

    it('27b. Portal config isolation: only workspace members and active client portal viewers may read portal_config; viewer pointers are self-only and membership-checked', async () => {
      const owner2Db = authedDb(UID_OWNER_2, 'owner2@rainbyte.studio', true);
      const member1Db = authedDb(UID_MEMBER_1, 'member1@rainbyte.studio', true);
      const clientAdminDb = authedDb(UID_CLIENT_ADMIN, 'admin@kallisto.gr', true);
      const clientOtherDb = authedDb(UID_CLIENT_OTHER, 'admin@other.gr', true);
      const strangerDb = authedDb('uid_random_verified_stranger', 'stranger@example.com', true);
      const cfgPath = `workspaces/${WS_1}/portal_config/settings`;
      const viewerPath = (uid: string) => `workspaces/${WS_1}/portal_viewers/${uid}`;
      const nowISO = '2026-12-01T12:00:00.000Z';

      // Studio members keep access; verified strangers and other workspaces' owners are denied.
      await assertSucceeds(getDoc(doc(member1Db, cfgPath)));
      await assertFails(getDoc(doc(strangerDb, cfgPath)));
      await assertFails(getDoc(doc(owner2Db, cfgPath)));

      // An active client user without a viewer pointer cannot read yet.
      await assertFails(getDoc(doc(clientAdminDb, cfgPath)));

      // Self-registration for their own active client membership succeeds and unlocks the read.
      await assertSucceeds(
        setDoc(doc(clientAdminDb, viewerPath(UID_CLIENT_ADMIN)), {
          userId: UID_CLIENT_ADMIN, workspaceId: WS_1, clientId: CLIENT_A, updatedAt: nowISO,
        })
      );
      await assertSucceeds(getDoc(doc(clientAdminDb, cfgPath)));

      // Pointing at a client they do not belong to, registering for another uid, or adding fields is denied.
      await assertFails(
        setDoc(doc(clientOtherDb, viewerPath(UID_CLIENT_OTHER)), {
          userId: UID_CLIENT_OTHER, workspaceId: WS_1, clientId: CLIENT_A, updatedAt: nowISO,
        })
      );
      await assertFails(
        setDoc(doc(strangerDb, viewerPath(UID_CLIENT_ADMIN)), {
          userId: UID_CLIENT_ADMIN, workspaceId: WS_1, clientId: CLIENT_A, updatedAt: nowISO,
        })
      );
      await assertFails(
        setDoc(doc(strangerDb, viewerPath('uid_random_verified_stranger')), {
          userId: 'uid_random_verified_stranger', workspaceId: WS_1, clientId: CLIENT_A, updatedAt: nowISO,
        })
      );
      await assertFails(
        setDoc(doc(clientAdminDb, viewerPath(UID_CLIENT_ADMIN)), {
          userId: UID_CLIENT_ADMIN, workspaceId: WS_1, clientId: CLIENT_A, updatedAt: nowISO, role: 'owner',
        })
      );
      // Another user's pointer is not readable by a client; the owner can list pointers.
      await assertFails(getDoc(doc(clientOtherDb, viewerPath(UID_CLIENT_ADMIN))));
      await assertSucceeds(getDocs(collection(authedDb(UID_OWNER_1, 'owner1@rainbyte.studio', true), `workspaces/${WS_1}/portal_viewers`)));

      // Revoking the client membership immediately removes portal_config access, even with a stale pointer.
      const adminMemId = computeDeterministicClientMembershipId(WS_1, CLIENT_A, UID_CLIENT_ADMIN);
      await adminDb.doc(`workspaces/${WS_1}/client_memberships/${adminMemId}`).update({ status: 'revoked' });
      await assertFails(getDoc(doc(clientAdminDb, cfgPath)));
    });

    it('28. Rainbyte Inquiry & Leads Integration: Enforces studio-only access, denies Client Portal users, blocks client SDK direct creation, and protects idempotency collection', async () => {
      const leadId = 'lead_emulator_test_001';
      const leadData = {
        id: leadId,
        workspaceId: WS_1,
        inquiryId: 'inq_emu_001',
        idempotencyKey: 'idemp_emu_001',
        status: 'new',
        source: 'rainbyte_inquiry',
        contactName: 'Frederik Lindqvist',
        contactEmail: 'frederik@nordicarch.test',
        projectBrief: 'Complete brand and web redesign project',
        createdAt: '2026-11-12T00:00:00.000Z',
        updatedAt: '2026-11-12T00:00:00.000Z',
      };

      // 1. Seed lead record via Admin SDK (as trusted server would)
      await adminDb.collection('workspaces').doc(WS_1).collection('leads').doc(leadId).set(leadData);

      // 2. Direct client SDK creation is DENIED (ingestion is trusted server-only)
      const studioOwnerDb = authedDb(UID_OWNER_1, 'owner1@alpha.studio');
      await assertFails(
        setDoc(doc(studioOwnerDb, 'workspaces', WS_1, 'leads', 'lead_unauthorized_direct'), {
          ...leadData,
          id: 'lead_unauthorized_direct',
        })
      );

      // 3. Studio owner can GET and LIST leads in their workspace
      const ownerSnap = await assertSucceeds(getDoc(doc(studioOwnerDb, 'workspaces', WS_1, 'leads', leadId)));
      expect(ownerSnap.exists()).toBe(true);
      expect(ownerSnap.data()?.contactName).toBe('Frederik Lindqvist');

      const ownerList = await assertSucceeds(getDocs(collection(studioOwnerDb, 'workspaces', WS_1, 'leads')));
      expect(ownerList.docs.length).toBeGreaterThanOrEqual(1);

      // 4. Studio owner can update status and internalNotes
      await assertSucceeds(
        updateDoc(doc(studioOwnerDb, 'workspaces', WS_1, 'leads', leadId), {
          status: 'contacted',
          internalNotes: 'Contacted via intro call scheduled for Friday',
          updatedAt: '2026-11-12T01:00:00.000Z',
        })
      );

      // 5. Studio owner CANNOT tamper with immutable lead fields (e.g. createdAt, id, workspaceId)
      await assertFails(
        updateDoc(doc(studioOwnerDb, 'workspaces', WS_1, 'leads', leadId), {
          createdAt: '2020-01-01T00:00:00.000Z',
          updatedAt: '2026-11-12T02:00:00.000Z',
        })
      );

      // 6. Client Portal user (UID_CLIENT_ADMIN) is DENIED read, list, and write access to studio leads
      const clientPortalDb = authedDb(UID_CLIENT_ADMIN, 'admin@kallisto.gr');
      await assertFails(getDoc(doc(clientPortalDb, 'workspaces', WS_1, 'leads', leadId)));
      await assertFails(getDocs(collection(clientPortalDb, 'workspaces', WS_1, 'leads')));
      await assertFails(
        updateDoc(doc(clientPortalDb, 'workspaces', WS_1, 'leads', leadId), {
          status: 'qualified',
          updatedAt: '2026-11-12T03:00:00.000Z',
        })
      );

      // 7. Cross-workspace isolation: Studio owner from WS_2 CANNOT access WS_1 leads
      const ws2OwnerDb = authedDb(UID_OWNER_2, 'owner2@beta.studio');
      await assertFails(getDoc(doc(ws2OwnerDb, 'workspaces', WS_1, 'leads', leadId)));
      await assertFails(getDocs(collection(ws2OwnerDb, 'workspaces', WS_1, 'leads')));

      // 8. Leads idempotency index (/leads_idempotency) is strictly blocked from all client SDK reads and writes
      await assertFails(
        getDoc(doc(studioOwnerDb, 'workspaces', WS_1, 'leads_idempotency', 'idemp_emu_001'))
      );
      await assertFails(
        setDoc(doc(studioOwnerDb, 'workspaces', WS_1, 'leads_idempotency', 'idemp_emu_001'), {
          inquiryId: 'inq_emu_001',
        })
      );
    });

    it('29. Requests & Internal Triage Subscriptions: Studio members can list/get support_requests, support_request_internal, and support_request_notes while Client Portal and cross-workspace users are strictly isolated', async () => {
      const reqId = 'sr_sub_test_001';
      const noteId = 'srn_sub_test_001';
      const nowISO = '2026-11-12T04:00:00.000Z';

      await adminDb.doc(`workspaces/${WS_1}/support_requests/${reqId}`).set({
        id: reqId,
        workspaceId: WS_1,
        clientId: CLIENT_A,
        title: 'Production DNS Cutover',
        description: 'Please schedule DNS cutover window.',
        category: 'technical_issue',
        priority: 'high',
        status: 'open',
        source: 'client_portal',
        submittedByUid: UID_CLIENT_ADMIN,
        submittedByName: 'Client Admin',
        createdAt: nowISO,
        updatedAt: nowISO,
      });

      await adminDb.doc(`workspaces/${WS_1}/support_request_internal/${reqId}`).set({
        id: reqId,
        workspaceId: WS_1,
        requestId: reqId,
        internalEffortHours: 3,
        internalCostEstimateMinor: 45000,
        triageNotes: 'Assign senior infra engineer',
        updatedBy: UID_OWNER_1,
        updatedAt: nowISO,
      });

      await adminDb.doc(`workspaces/${WS_1}/support_request_notes/${noteId}`).set({
        id: noteId,
        workspaceId: WS_1,
        requestId: reqId,
        authorUid: UID_OWNER_1,
        authorName: 'Owner One',
        body: 'Internal triage note — studio eyes only.',
        createdAt: nowISO,
        updatedAt: nowISO,
      });

      const owner1Db = authedDb(UID_OWNER_1, 'owner1@alpha.studio');
      const member1Db = authedDb(UID_MEMBER_1, 'member1@alpha.studio');
      const clientAdminDb = authedDb(UID_CLIENT_ADMIN, 'admin@kallisto.gr');
      const owner2Db = authedDb(UID_OWNER_2, 'owner2@beta.studio');

      // 1. Studio owner & member CAN subscribe (collection list + doc get) to support_requests, support_request_internal, and support_request_notes
      const studioReqSnap = await assertSucceeds(
        getDocs(collection(owner1Db, 'workspaces', WS_1, 'support_requests'))
      );
      expect(studioReqSnap.docs.map((d) => d.id)).toContain(reqId);

      const studioInternalDoc = await assertSucceeds(
        getDoc(doc(member1Db, 'workspaces', WS_1, 'support_request_internal', reqId))
      );
      expect(studioInternalDoc.exists()).toBe(true);

      const studioInternalList = await assertSucceeds(
        getDocs(collection(member1Db, 'workspaces', WS_1, 'support_request_internal'))
      );
      expect(studioInternalList.docs.map((d) => d.id)).toContain(reqId);

      const studioNotesList = await assertSucceeds(
        getDocs(collection(member1Db, 'workspaces', WS_1, 'support_request_notes'))
      );
      expect(studioNotesList.docs.map((d) => d.id)).toContain(noteId);

      // 2. Client Portal user CAN subscribe to their own client's support_requests, but is DENIED list & get on internal triage/notes
      const clientReqSnap = await assertSucceeds(
        getDocs(
          query(
            collection(clientAdminDb, 'workspaces', WS_1, 'support_requests'),
            where('clientId', '==', CLIENT_A)
          )
        )
      );
      expect(clientReqSnap.docs.map((d) => d.id)).toContain(reqId);

      await assertFails(
        getDoc(doc(clientAdminDb, 'workspaces', WS_1, 'support_request_internal', reqId))
      );
      await assertFails(
        getDocs(collection(clientAdminDb, 'workspaces', WS_1, 'support_request_internal'))
      );
      await assertFails(
        getDoc(doc(clientAdminDb, 'workspaces', WS_1, 'support_request_notes', noteId))
      );
      await assertFails(
        getDocs(collection(clientAdminDb, 'workspaces', WS_1, 'support_request_notes'))
      );

      // 3. Cross-workspace Studio owner (WS_2) is DENIED list & get on all WS_1 request collections
      await assertFails(getDocs(collection(owner2Db, 'workspaces', WS_1, 'support_requests')));
      await assertFails(
        getDocs(collection(owner2Db, 'workspaces', WS_1, 'support_request_internal'))
      );
      await assertFails(
        getDocs(collection(owner2Db, 'workspaces', WS_1, 'support_request_notes'))
      );
    });

    it('30. Manual Lead Creation & Management: backend creates manual leads with source="manual", client SDK direct create remains denied, Studio members can edit lead details & status with immutable source/workspaceId/convertedClientId, and Client Portal + cross-workspace users are denied', async () => {
      const owner1Db = authedDb(UID_OWNER_1, 'owner1@alpha.studio', true);
      const member1Db = authedDb(UID_MEMBER_1, 'member1@alpha.studio', true);
      const owner2Db = authedDb(UID_OWNER_2, 'owner2@beta.studio', true);
      const clientAdminDb = authedDb(UID_CLIENT_ADMIN, 'admin@kallisto.gr', true);

      // 1. Authorized Studio Owner creates manual lead via server service (phone-only, no email)
      const createRes = await createManualLeadOnServer({
        db: adminDb,
        caller: {
          uid: UID_OWNER_1,
          email: 'owner1@alpha.studio',
          emailVerified: true,
          displayName: 'Studio Owner One',
        },
        workspaceId: WS_1,
        payload: {
          contactName: 'Eleni Vlahou',
          contactPhone: '+30 698 123 4567',
          companyName: 'Vlahou Olive Estates',
          projectTitle: 'D2C E-Commerce Launch',
          projectBrief: 'Needs multilingual e-commerce storefront.',
          selectedServices: ['E-Commerce Store', 'SEO & Performance'],
          budgetRange: '€5,000 – €10,000',
          targetTimeline: '2–3 Months',
          leadChannel: 'referral',
          internalNotes: 'Met at Athens design conference.',
        },
        clientRequestId: 'manual_req_test_001',
      });

      expect(createRes.status).toBe('created');
      expect(createRes.lead.source).toBe('manual');
      expect(createRes.lead.status).toBe('new');
      expect(createRes.lead.leadChannel).toBe('referral');
      expect(createRes.lead.contactEmail).toBe('');
      expect(createRes.lead.contactPhone).toBe('+30 698 123 4567');
      expect(createRes.lead.workspaceId).toBe(WS_1);
      expect(createRes.lead.createdByUid).toBe(UID_OWNER_1);

      // Idempotent retry with same clientRequestId returns duplicate without creating a second doc
      const retryRes = await createManualLeadOnServer({
        db: adminDb,
        caller: {
          uid: UID_OWNER_1,
          email: 'owner1@alpha.studio',
          emailVerified: true,
          displayName: 'Studio Owner One',
        },
        workspaceId: WS_1,
        payload: {
          contactName: 'Eleni Vlahou',
          contactPhone: '+30 698 123 4567',
        },
        clientRequestId: 'manual_req_test_001',
      });
      expect(retryRes.status).toBe('duplicate');
      expect(retryRes.lead.id).toBe(createRes.lead.id);

      // 2. Authorized Studio Member (role: 'member') can ALSO create manual leads in WS_1
      const memberCreateRes = await createManualLeadOnServer({
        db: adminDb,
        caller: {
          uid: UID_MEMBER_1,
          email: 'member1@alpha.studio',
          emailVerified: true,
          displayName: 'Studio Member One',
        },
        workspaceId: WS_1,
        payload: {
          contactName: 'Petros Alexiou',
          contactEmail: 'petros@alexiou.gr',
          leadChannel: 'website',
        },
      });
      expect(memberCreateRes.status).toBe('created');
      expect(memberCreateRes.lead.source).toBe('manual');
      expect(memberCreateRes.lead.status).toBe('new');

      // 3. Cross-workspace Studio Owner (WS_2) is DENIED creating manual leads in WS_1
      await expect(
        createManualLeadOnServer({
          db: adminDb,
          caller: {
            uid: UID_OWNER_2,
            email: 'owner2@beta.studio',
            emailVerified: true,
          },
          workspaceId: WS_1,
          payload: {
            contactName: 'Cross Tenant Attack',
            contactEmail: 'attack@beta.studio',
          },
        })
      ).rejects.toThrow(/Only authorized Studio members/);

      // 4. Client Portal user (UID_CLIENT_ADMIN) is DENIED creating manual leads in WS_1
      await expect(
        createManualLeadOnServer({
          db: adminDb,
          caller: {
            uid: UID_CLIENT_ADMIN,
            email: 'admin@kallisto.gr',
            emailVerified: true,
          },
          workspaceId: WS_1,
          payload: {
            contactName: 'Portal Escalation Attempt',
            contactEmail: 'portal@kallisto.gr',
          },
        })
      ).rejects.toThrow(/Only authorized Studio members/);

      // 5. Direct Client SDK lead creation is STILL strictly DENIED (`allow create: if false`)
      const nowISO = new Date().toISOString();
      await assertFails(
        setDoc(doc(owner1Db, `workspaces/${WS_1}/leads/lead_client_sdk_bypass`), {
          id: 'lead_client_sdk_bypass',
          workspaceId: WS_1,
          inquiryId: 'MAN-BYPASS',
          status: 'new',
          source: 'manual',
          contactName: 'Bypass Attempt',
          contactEmail: 'bypass@example.com',
          projectBrief: 'Should be rejected by rules',
          selectedServices: [],
          createdAt: nowISO,
          updatedAt: nowISO,
        })
      );

      // 6. Authorized Studio Member CAN edit contact & project details on WS_1 lead via Firestore rules
      const leadDocRef = doc(member1Db, `workspaces/${WS_1}/leads/${createRes.lead.id}`);
      await assertSucceeds(
        updateDoc(leadDocRef, {
          contactEmail: 'eleni@vlahouestates.gr',
          budgetRange: '€10,000 – €25,000',
          projectBrief: 'Updated scope after discovery call.',
          leadChannel: 'phone',
          status: 'qualified',
          updatedByUid: UID_MEMBER_1,
          updatedByName: 'Studio Member One',
          updatedAt: new Date().toISOString(),
        })
      );

      // 7. Studio Member CANNOT clear both email AND phone, CANNOT mutate `source`, and CANNOT read/edit from WS_2 or Client Portal
      await assertFails(
        updateDoc(leadDocRef, {
          contactEmail: '',
          contactPhone: '',
          updatedAt: new Date().toISOString(),
        })
      );
      await assertFails(
        updateDoc(leadDocRef, {
          source: 'rainbyte_inquiry',
          updatedAt: new Date().toISOString(),
        })
      );
      await assertFails(
        updateDoc(doc(owner2Db, `workspaces/${WS_1}/leads/${createRes.lead.id}`), {
          status: 'closed',
          updatedAt: new Date().toISOString(),
        })
      );
      await assertFails(
        updateDoc(doc(clientAdminDb, `workspaces/${WS_1}/leads/${createRes.lead.id}`), {
          status: 'closed',
          updatedAt: new Date().toISOString(),
        })
      );
    });

    it('31. Workspace avatar: only the owner can set or remove a small raster logoImage; SVG, oversized and non-owner writes are denied', async () => {
      const ownerDb = authedDb(UID_OWNER_1, 'owner1@rainbyte.studio');
      const memberDb = authedDb(UID_MEMBER_1, 'member1@rainbyte.studio');
      const owner2Db = authedDb(UID_OWNER_2, 'owner2@rainbyte.studio');
      const clientAdminDb = authedDb(UID_CLIENT_ADMIN, 'admin@kallisto.gr');
      const wsRef = (db: ReturnType<typeof authedDb>) => doc(db, 'workspaces', WS_1);
      const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
      const at = () => new Date().toISOString();

      await assertSucceeds(updateDoc(wsRef(ownerDb), { logoImage: png, updatedAt: at() }));
      const memberRead = await assertSucceeds(getDoc(wsRef(memberDb)));
      expect(memberRead.data()?.logoImage).toBe(png);

      await assertFails(updateDoc(wsRef(memberDb), { logoImage: png, updatedAt: at() }));
      await assertFails(updateDoc(wsRef(owner2Db), { logoImage: png, updatedAt: at() }));
      await assertFails(updateDoc(wsRef(clientAdminDb), { logoImage: png, updatedAt: at() }));

      await assertFails(
        updateDoc(wsRef(ownerDb), {
          logoImage: 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciLz4=',
          updatedAt: at(),
        })
      );
      await assertFails(updateDoc(wsRef(ownerDb), { logoImage: 'https://example.com/logo.png', updatedAt: at() }));
      await assertFails(
        updateDoc(wsRef(ownerDb), { logoImage: 'data:image/png;base64,' + 'A'.repeat(60001), updatedAt: at() })
      );
      await assertFails(updateDoc(wsRef(ownerDb), { logoImage: 42, updatedAt: at() }));

      const { deleteField } = await import('firebase/firestore');
      await assertFails(updateDoc(wsRef(memberDb), { logoImage: deleteField(), updatedAt: at() }));
      await assertSucceeds(updateDoc(wsRef(ownerDb), { logoImage: deleteField(), updatedAt: at() }));
      expect((await adminDb.doc(`workspaces/${WS_1}`).get()).data()?.logoImage).toBeUndefined();
    });

    it('ingests the deployed Rainbyte envelope over HTTP and isolates the lead and notification', async () => {
      const env = {
        RAINBYTE_WORKSPACE_ID: WS_1,
        YILLEE_CRM_API_KEY: 'test-api-key-only-for-emulator-123456',
        YILLEE_CRM_WEBHOOK_SECRET: 'test-signing-secret-only-for-emulator-789',
      };
      const app = express();
      app.use('/api', createInvitationApiRouter(adminDb, adminApp, undefined, env));
      const server = http.createServer(app);
      await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
      const url = 'http://127.0.0.1:' + (server.address() as AddressInfo).port + '/api/v1/webhooks/rainbyte-inquiries';
      const record = {
        inquiryId: 'RB-261130-INQABC',
        idempotencyKey: 'inq-abc-first-emulator-test',
        createdAt: '2026-11-30T12:00:00.000Z',
        source: 'service-finder',
        contactName: '  Test Visitor  ',
        contactEmail: '  VISITOR@example.test  ',
        projectDescription: 'Test description for an isolated website inquiry.',
        referenceProjectId: 'sample-project',
        selectedServices: ['  Web Design  '],
        workspaceId: WS_2,
      };
      const timestamp = String(Math.floor(Date.now() / 1000));
      const send = (current = record, overrides: Record<string, string> = {}, rawBody?: string) => {
        const body = rawBody ?? JSON.stringify({
          event: 'rainbyte.project_inquiry.created', schemaVersion: '2026-11-v1', record: current,
        }, null, 2);
        return fetch(url, {
          method: 'POST',
          body,
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer ' + env.YILLEE_CRM_API_KEY,
            'X-Rainbyte-Inquiry-Id': current.inquiryId,
            'X-Idempotency-Key': current.idempotencyKey,
            'X-Rainbyte-Timestamp': timestamp,
            'X-Rainbyte-Signature': computeRainbyteWebhookSignature(env.YILLEE_CRM_WEBHOOK_SECRET, timestamp, body),
            ...overrides,
          },
        });
      };

      try {
        expect((await send(record, { Authorization: '' })).status).toBe(401);
        expect((await send(record, { 'X-Idempotency-Key': 'tampered' })).status).toBe(400);
        expect((await send(record, {}, ' '.repeat(64 * 1024 + 1))).status).toBe(413);
        const responses = await Promise.all([send(), send()]);
        expect(responses.map((response) => response.status)).toEqual([200, 200]);
        const [first, second] = await Promise.all(responses.map((response) => response.json()));
        expect(first.leadId).toBe(second.leadId);
        expect([first.duplicate, second.duplicate].sort()).toEqual([false, true]);
        const leadPath = 'workspaces/' + WS_1 + '/leads/' + first.leadId;
        const notificationPath = 'workspaces/' + WS_1 + '/portal_notifications/notif_lead_' + first.leadId;
        const studio = authedDb(UID_OWNER_1, 'owner1@rainbyte.studio');
        const client = authedDb(UID_CLIENT_ADMIN, 'client-admin@example.test');
        const otherStudio = authedDb(UID_OWNER_2, 'owner2@rainbyte.studio');
        const lead = (await assertSucceeds(getDoc(doc(studio, leadPath)))).data();
        expect(lead).toMatchObject({
          workspaceId: WS_1, status: 'new', source: 'rainbyte_inquiry', contactName: 'Test Visitor', contactEmail: 'visitor@example.test',
          projectBrief: record.projectDescription, selectedServices: ['Web Design'],
          rawPayloadMetadata: { submittedAt: record.createdAt, sourcePage: 'service-finder', referenceProjectId: 'sample-project' },
        });
        expect((await assertSucceeds(getDoc(doc(studio, notificationPath)))).data()).toMatchObject({
          eventType: 'website_inquiry_received', recipientScope: 'studio', relatedEntityId: first.leadId,
        });
        await assertFails(getDoc(doc(client, notificationPath)));
        await assertFails(getDoc(doc(client, leadPath)));
        await assertFails(getDoc(doc(otherStudio, notificationPath)));
        await assertFails(getDoc(doc(otherStudio, leadPath)));
        await assertSucceeds(getDocs(collection(studio, 'workspaces', WS_1, 'leads')));
        await assertFails(getDocs(collection(client, 'workspaces', WS_1, 'leads')));
        const studioLeadRef = doc(studio, leadPath);
        await assertSucceeds(updateDoc(studioLeadRef, {
          status: 'qualified', internalNotes: 'Qualified in the emulator', updatedAt: record.createdAt,
        }));
        const conversion = prepareLeadClientConversion({
          lead: { ...lead, status: 'qualified' } as Parameters<typeof prepareLeadClientConversion>[0]['lead'],
          mode: 'link_existing',
          existingClientId: CLIENT_A,
          existingClientName: 'Existing Test Client',
          actorUid: UID_OWNER_1,
          actorName: 'Test Owner',
        });
        expect(conversion.valid).toBe(true);
        await assertSucceeds(updateDoc(studioLeadRef, conversion.leadUpdatePatch));
        expect((await getDoc(studioLeadRef)).data()).toMatchObject({
          status: 'converted', convertedClientId: CLIENT_A, inquiryId: record.inquiryId,
        });
        expect((await send()).status).toBe(200);

        const leads = adminDb.collection('workspaces/' + WS_1 + '/leads');
        const notifications = adminDb.collection('workspaces/' + WS_1 + '/portal_notifications');
        expect((await leads.get()).size).toBe(1);
        expect((await notifications.get()).size).toBe(1);
        expect((await send({ ...record, projectDescription: 'Different inquiry with the same key.' })).status).toBe(409);

        const next = await send({ ...record, idempotencyKey: 'inq-abc-second-emulator-test' });
        expect(next.status).toBe(200);
        expect((await next.json()).leadId).not.toBe(first.leadId);
        expect((await leads.get()).size).toBe(2);
        expect((await notifications.get()).size).toBe(2);
        expect((await adminDb.collection('workspaces/' + WS_2 + '/leads').get()).empty).toBe(true);
      } finally {
        await new Promise<void>((resolve, reject) => server.close((err) => err ? reject(err) : resolve()));
      }
    }, 20000);
  }
);








