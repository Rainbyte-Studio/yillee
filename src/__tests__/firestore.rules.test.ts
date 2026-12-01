import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

describe('Firestore Security Rules Hardening & Dirty Dozen Verification', () => {
  const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
  const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');
  const rulesText = fs.readFileSync(rulesPath, 'utf-8');
  const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf-8'));

  it('enforces a global default-deny catch-all at the root of firestore.rules', () => {
    expect(rulesText).toContain("rules_version = '2';");
    expect(rulesText).toMatch(/match \/\{document=\*\*\} \{\s*allow read, write: if false;\s*\}/);
  });

  it('requires verified email tokens (email_verified == true) for all authenticated operations', () => {
    expect(rulesText).toContain('request.auth.token.email_verified == true');
  });

  it('isolates PII in /users/{userId} strictly to the owner with list disabled', () => {
    expect(rulesText).toMatch(/match \/users\/\{userId\}[\s\S]*?allow list: if false;/);
    expect(rulesText).toContain('request.auth.uid == userId');
  });

  it('protects workspace ownership self-registration against cross-workspace hijacking', () => {
    expect(rulesText).toContain('isWorkspaceDocOwner(workspaceId)');
    expect(rulesText).toContain(
      'get(/databases/$(database)/documents/workspaces/$(workspaceId)).data.ownerId == request.auth.uid'
    );
  });

  it('enforces immutable historical renewal snapshots and append-only audit logs', () => {
    expect(rulesText).toMatch(/match \/renewals\/\{renewalId\}[\s\S]*?allow update: if false;/);
    expect(rulesText).toMatch(/match \/activities\/\{activityId\}[\s\S]*?allow update: if false;/);
    expect(rulesText).toMatch(/match \/payments\/\{paymentId\}[\s\S]*?allow update: if false;/);
  });

  it('defines strict key allowlists (hasAll and hasOnly) for every entity in firebase-blueprint.json', () => {
    const validators = [
      'isValidUserProfile',
      'isValidWorkspace',
      'isValidWorkspaceMember',
      'isValidEntitlement',
      'isValidClient',
      'isValidProject',
      'isValidWebsite',
      'isValidService',
      'isValidRenewal',
      'isValidCharge',
      'isValidPayment',
      'isValidTask',
      'isValidActivity',
      'isValidQuote',
      'isValidPackageTemplate',
      'isValidSupplier',
      'isValidExpense',
      'isValidExpensePayment',
      'isValidRecurringExpenseSchedule',
      'isValidClientMembership',
      'isValidClientInvitation',
      'isValidSupportRequest',
      'isValidSupportRequestReply',
      'isValidSupportRequestInternal',
      'isValidSupportRequestInternalNote',
      'isValidPortalNotification',
      'isValidTimeEntry',
      'isValidActiveTimer',
      'isValidMemberCostRate',
      'isValidTimeEntryCostSnapshot',
      'isValidQuoteCommunicationLog',
      'isValidWorkspaceMemberInvitation',
      'isValidLead',
    ];
    for (const fnName of validators) {
      expect(rulesText).toContain(`function ${fnName}(data)`);
      expect(rulesText).toMatch(new RegExp(`function ${fnName}\\(data\\)[\\s\\S]*?hasAll`));
      expect(rulesText).toMatch(new RegExp(`function ${fnName}\\(data\\)[\\s\\S]*?hasOnly`));
    }
    expect(Object.keys(blueprint.firestore).length).toBeGreaterThanOrEqual(25);
  });

  it('enforces frozen sent quote snapshots and restricts quote deletion strictly to draft status', () => {
    expect(rulesText).toMatch(/match \/quotes\/\{quoteId\}/);
    expect(rulesText).toContain("existing().status == 'draft'");
    expect(rulesText).toContain("existing().status != 'accepted'");
    expect(rulesText).toContain("incoming().quoteNumber == existing().quoteNumber");
    expect(rulesText).toContain(
      '(isWorkspaceMember(workspaceId) && existing().status == \'draft\')'
    );
  });

  it('enforces append-only supplier payments and cross-document workspace checks for suppliers and expenses', () => {
    expect(rulesText).toMatch(/match \/suppliers\/\{supplierId\}/);
    expect(rulesText).toMatch(/match \/expenses\/\{expenseId\}/);
    expect(rulesText).toMatch(
      /match \/expense_payments\/\{paymentId\}[\s\S]*?allow update: if false;/
    );
    expect(rulesText).toMatch(/match \/recurring_expense_schedules\/\{scheduleId\}/);
    expect(rulesText).toContain(
      'exists(/databases/$(database)/documents/workspaces/$(workspaceId)/suppliers/$(incoming().supplierId))'
    );
  });

  it('enforces strict client isolation: client users can never read internal studio notes, expenses, or unprojected collections', () => {
    // 1. Client user helper definitions
    expect(rulesText).toContain('function isActiveClientUser(workspaceId, clientId)');
    expect(rulesText).toContain('function isActiveClientAdmin(workspaceId, clientId)');

    // 2. support_request_internal and support_request_notes are strictly studio-only
    expect(rulesText).toMatch(
      /match \/support_request_internal\/\{requestId\}[\s\S]*?isWorkspaceMember\(workspaceId\);/
    );
    expect(rulesText).toMatch(
      /match \/support_request_notes\/\{noteId\}[\s\S]*?isWorkspaceMember\(workspaceId\);/
    );

    // 3. Projections scoped strictly to client user's client organization
    expect(rulesText).toContain(
      'isActiveClientUser(workspaceId, resource.data.clientId)'
    );
    expect(rulesText).toContain(
      'isActiveClientAdmin(workspaceId, resource.data.clientId)'
    );

    // 4. Single-use invitation tokens: client_invitations are never readable/listable or updatable by prospective clients
    expect(rulesText).toMatch(
      /match \/client_invitations\/\{invitationId\}[\s\S]*?allow get: if isValidId\(workspaceId\) && isValidId\(invitationId\) && isWorkspaceMember\(workspaceId\);/
    );
    expect(rulesText).toMatch(
      /match \/client_invitations\/\{invitationId\}[\s\S]*?allow list: if isWorkspaceMember\(workspaceId\);/
    );

    // 5. Revoked memberships immediately lose access (status == 'active' required on workspace-qualified membership ID)
    expect(rulesText).toContain(
      "get(/databases/$(database)/documents/workspaces/$(workspaceId)/client_memberships/$(workspaceId + '_' + clientId + '_' + request.auth.uid)).data.status == 'active'"
    );
    expect(rulesText).not.toContain("$(clientId + '_' + request.auth.uid)");

    // 6. Client Members are denied access to billing, pricing, and quotes (requires isActiveClientAdmin)
    expect(rulesText).toMatch(
      /match \/portal_service_pricing\/\{serviceId\}[\s\S]*?isActiveClientAdmin\(workspaceId, existing\(\)\.clientId\)/
    );
    expect(rulesText).toMatch(
      /match \/portal_charges\/\{chargeId\}[\s\S]*?isActiveClientAdmin\(workspaceId, existing\(\)\.clientId\)/
    );
    expect(rulesText).toMatch(
      /match \/portal_payments\/\{paymentId\}[\s\S]*?isActiveClientAdmin\(workspaceId, existing\(\)\.clientId\)/
    );
    expect(rulesText).toMatch(
      /match \/portal_quotes\/\{quoteId\}[\s\S]*?isActiveClientAdmin\(workspaceId, existing\(\)\.clientId\)/
    );

    // 7. Unpublished projects are blocked from client reads
    expect(rulesText).toContain('existing().isPublished == true');
    expect(rulesText).toContain('resource.data.isPublished == true');
  });

  it('enforces workspace portal enablement, client portal enablement, and per-section enablement in firestore.rules', () => {
    expect(rulesText).toContain('function isWorkspacePortalEnabled(workspaceId)');
    expect(rulesText).toContain('function isClientPortalEnabled(workspaceId, clientId)');
    expect(rulesText).toContain('function isPortalSectionEnabled(workspaceId, sectionKey)');
    expect(rulesText).toContain('isWorkspacePortalEnabled(workspaceId)');
    expect(rulesText).toContain('isClientPortalEnabled(workspaceId, clientId)');
    expect(rulesText).toContain("isPortalSectionEnabled(workspaceId, 'services')");
    expect(rulesText).toContain("isPortalSectionEnabled(workspaceId, 'billing')");
    expect(rulesText).toContain("isPortalSectionEnabled(workspaceId, 'projects')");
    expect(rulesText).toContain("isPortalSectionEnabled(workspaceId, 'quotes')");
    expect(rulesText).toContain("isPortalSectionEnabled(workspaceId, 'requests')");
  });

  it('prevents client-side membership creation, privilege elevation, revoked reactivation, and inconsistent membership copies via getAfter', () => {
    expect(rulesText).toContain('function isValidClientMembershipId(workspaceId, clientId, userId, membershipId)');
    expect(rulesText).toContain(
      "membershipId == workspaceId + '_' + clientId + '_' + userId"
    );
    expect(rulesText).toContain(
      'getAfter(/databases/$(database)/documents/workspaces/$(incoming().workspaceId)/client_memberships/$(membershipId)).data == incoming()'
    );
    expect(rulesText).toContain(
      'getAfter(/databases/$(database)/documents/user_client_memberships/$(membershipId)).data == incoming()'
    );
    expect(rulesText).toContain("existing().status == 'active'");
    expect(rulesText).toContain("incoming().status == 'active'");
    expect(rulesText).toContain('incoming().role == existing().role');
  });

  it('enforces atomic quote decision synchronization and current-revision checks across quotes and portal_quotes', () => {
    expect(rulesText).toContain(
      'getAfter(/databases/$(database)/documents/workspaces/$(workspaceId)/portal_quotes/$(quoteId)).data.status == incoming().status'
    );
    expect(rulesText).toContain(
      'getAfter(/databases/$(database)/documents/workspaces/$(workspaceId)/portal_quotes/$(quoteId)).data.isCurrentRevision == incoming().isCurrentRevision'
    );
    expect(rulesText).toContain(
      'get(/databases/$(database)/documents/workspaces/$(workspaceId)/quotes/$(quoteId)).data.isCurrentRevision == true'
    );
    expect(rulesText).toContain(
      'getAfter(/databases/$(database)/documents/workspaces/$(workspaceId)/quotes/$(quoteId)).data.status == incoming().status'
    );
  });

  it('enforces studio-only time entries/timers and strictly isolates member_cost_rates and time_entry_costs to workspace owners', () => {
    expect(rulesText).toMatch(
      /match \/time_entries\/\{entryId\}[\s\S]*?isWorkspaceMember\(workspaceId\)/
    );
    expect(rulesText).toMatch(
      /match \/active_timers\/\{timerUserId\}[\s\S]*?isWorkspaceMember\(workspaceId\)/
    );
    expect(rulesText).toMatch(
      /match \/active_timers\/\{timerUserId\}[\s\S]*?allow list: if isWorkspaceOwner\(workspaceId\) \|\| \(isWorkspaceMember\(workspaceId\) && resource\.data\.userId == request\.auth\.uid\);/
    );
    expect(rulesText).toMatch(
      /match \/member_cost_rates\/\{rateId\}[\s\S]*?allow list: if isWorkspaceOwner\(workspaceId\);/
    );
    expect(rulesText).toMatch(
      /match \/time_entry_costs\/\{entryId\}[\s\S]*?allow list: if isWorkspaceOwner\(workspaceId\);/
    );
    expect(rulesText).toMatch(
      /match \/quote_communications\/\{commId\}[\s\S]*?allow list: if isWorkspaceMember\(workspaceId\);/
    );
  });

  it('enforces Notification Center v1.0 recipient isolation, client role scoping, and immutable field protection on portal_notifications', () => {
    expect(rulesText).toContain('function canReadPortalNotification(workspaceId, data)');
    expect(rulesText).toContain("data.recipientScope == 'user'");
    expect(rulesText).toContain(
      "data.targetClientRole != 'client_admin' || isActiveClientAdmin(workspaceId, data.clientId)"
    );
    expect(rulesText).toContain(
      "incoming().diff(existing()).affectedKeys().hasOnly(['read', 'readAt', 'readByUids', 'updatedAt'])"
    );
  });

  it('enforces backend-only writes and studio-member-only reads on member_invitations', () => {
    expect(rulesText).toMatch(
      /match \/member_invitations\/\{invitationId\}[\s\S]*?allow get: if isValidId\(workspaceId\) && isValidId\(invitationId\) && isWorkspaceMember\(workspaceId\);/
    );
    expect(rulesText).toMatch(
      /match \/member_invitations\/\{invitationId\}[\s\S]*?allow list: if isWorkspaceMember\(workspaceId\);/
    );
    expect(rulesText).toMatch(
      /match \/member_invitations\/\{invitationId\}[\s\S]*?allow create, update, delete: if false;/
    );
  });

  it('enforces Notification Center v2.0 owner-only notificationPreferences on /users/{userId} and blocks client tampering with priority or actionRequired on portal_notifications', () => {
    expect(rulesText).toContain('function isValidUserNotificationPreferences(prefs)');
    expect(rulesText).toContain(
      "(!('notificationPreferences' in data) || isValidUserNotificationPreferences(data.notificationPreferences))"
    );
    expect(rulesText).toContain("data.priority in ['important', 'normal', 'informational']");
    expect(rulesText).toContain(
      "incoming().diff(existing()).affectedKeys().hasOnly(['read', 'readAt', 'readByUids', 'updatedAt'])"
    );
  });

  it('enforces Account Identity v1.0 verified token-matched email synchronization on /users/{userId} and blocks untrusted email tampering', () => {
    expect(rulesText).toContain(
      "(incoming().email == existing().email || (isVerified() && 'email' in request.auth.token && incoming().email == request.auth.token.email))"
    );
    expect(rulesText).toContain(
      "incoming().diff(existing()).affectedKeys().hasOnly(['email', 'displayName', 'themePreference', 'reducedTransparency', 'activeWorkspaceId', 'dismissedSetupChecklists', 'notificationPreferences', 'updatedAt'])"
    );
  });

  it('targets named Firestore database ai-studio-cc5e9d77-8fc2-4d44-9d66-6d8be37ccead, forbids allow true, isolates leads to studio members, locks leads_idempotency, and separates get/list on support_request_internal and support_request_notes', () => {
    const firebaseJson = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'firebase.json'), 'utf-8')
    );
    expect(firebaseJson.firestore.database).toBe(
      'ai-studio-cc5e9d77-8fc2-4d44-9d66-6d8be37ccead'
    );
    expect(firebaseJson.firestore.rules).toBe('firestore.rules');

    // Never allow unrestricted public access anywhere
    expect(rulesText).not.toMatch(/allow\s+[^:]+:\s*if\s+true\b/);

    // Leads: studio-only get/list/update/delete, client SDK create strictly denied
    expect(rulesText).toMatch(
      /match \/leads\/\{leadId\}[\s\S]*?allow get: if isValidId\(workspaceId\) && isValidId\(leadId\) && isWorkspaceMember\(workspaceId\);/
    );
    expect(rulesText).toMatch(
      /match \/leads\/\{leadId\}[\s\S]*?allow list: if isValidId\(workspaceId\) && isWorkspaceMember\(workspaceId\);/
    );
    expect(rulesText).toMatch(/match \/leads\/\{leadId\}[\s\S]*?allow create: if false;/);

    // Leads idempotency index: completely inaccessible to client SDK
    expect(rulesText).toMatch(
      /match \/leads_idempotency\/\{idempId\}[\s\S]*?allow read, write: if false;/
    );

    // support_request_internal & support_request_notes: split get, write vs list without wildcard regex on list
    expect(rulesText).toMatch(
      /match \/support_request_internal\/\{requestId\}[\s\S]*?allow get, write: if isValidId\(workspaceId\) && isValidId\(requestId\) && isWorkspaceMember\(workspaceId\);[\s\S]*?allow list: if isValidId\(workspaceId\) && isWorkspaceMember\(workspaceId\);/
    );
    expect(rulesText).toMatch(
      /match \/support_request_notes\/\{noteId\}[\s\S]*?allow get, write: if isValidId\(workspaceId\) && isValidId\(noteId\) && isWorkspaceMember\(workspaceId\);[\s\S]*?allow list: if isValidId\(workspaceId\) && isWorkspaceMember\(workspaceId\);/
    );
  });
});









