# Yille Firestore Security Specification (`security_spec.md`)

## 1. Data Invariants & Master Gate Relationships
1. **Default Deny**: All unmatched paths in Firestore are unconditionally denied (`allow read, write: if false;`).
2. **PII Isolation (`/users/{userId}`)**: User profiles contain email and preferences. Only `request.auth.uid == userId` with a verified email can read or write their own profile.
3. **Workspace Membership Gate (`/workspaces/{workspaceId}/members/{memberUid}`)**:
   - Every workspace operation requires an active membership document at `/workspaces/$(workspaceId)/members/$(request.auth.uid)`.
   - Roles are strictly `"owner"` or `"member"`.
   - Only `"owner"` can update workspace settings, manage members, or delete demo records.
   - `"member"` has operational read/write access to clients, projects, websites, services, renewals, charges, payments, and tasks in their workspace, but cannot alter workspace ownership, membership roles, or workspace configuration.
4. **Immutable Audit Trail (`/workspaces/{workspaceId}/activities/{activityId}`)**:
   - Activity events can be created by verified workspace members when `actorUid == request.auth.uid`, and can ONLY be deleted by an `"owner"` if `resource.data.isDemo == true` (for clearing demo data). Update is unconditionally `false`.
5. **Historical Renewal Integrity (`/workspaces/{workspaceId}/renewals/{renewalId}`)**:
   - Historical renewal records are immutable snapshots (`allow update: if false;`).
6. **Cross-Workspace Reference Prevention**:
   - Every sub-collection document must have `incoming().workspaceId == workspaceId`, and `workspaceId` is immutable on update (`incoming().workspaceId == existing().workspaceId`).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unverified Email Spoof**: Authenticated token with `email_verified: false` attempting to create a workspace or read `/users/{uid}`. -> `PERMISSION_DENIED`
2. **PII Blanket Scrape**: User B (`uid: "user_b"`) attempting `get` or `list` on `/users/user_a`. -> `PERMISSION_DENIED`
3. **Cross-Workspace Injection**: Member of `ws_alpha` attempting to write a client into `/workspaces/ws_beta/clients/c1` or setting `workspaceId: "ws_alpha"` inside `/workspaces/ws_beta/clients/c1`. -> `PERMISSION_DENIED`
4. **Self-Role Escalation**: Member (`role: "member"`) attempting to update `/workspaces/ws_alpha/members/user_member` to `role: "owner"`. -> `PERMISSION_DENIED`
5. **Shadow Field Injection**: Member sending a valid Client payload plus an undeclared field `"isAdmin": true`. -> `PERMISSION_DENIED`
6. **ID Poisoning Attack**: Creating a document with a 500-character ID or special characters outside `^[a-zA-Z0-9_\-]+$`. -> `PERMISSION_DENIED`
7. **Audit Log Tampering**: Workspace owner or member attempting `update` on `/workspaces/{wsId}/activities/{actId}` to rewrite history. -> `PERMISSION_DENIED`
8. **Audit Log Forgery**: Member creating an activity event with `actorUid: "someone_else"`. -> `PERMISSION_DENIED`
9. **Historical Renewal Rewrite**: Member attempting to `update` `sellingPriceMinor` on an existing `/workspaces/{wsId}/renewals/{renId}` snapshot. -> `PERMISSION_DENIED`
10. **Financial history deletion**: Member attempting to `delete` a non-demo Client, Charge, Payment, or Renewal record. -> `PERMISSION_DENIED`
11. **Value Poisoning / Denial of Wallet**: Updating a client `notes` field with a 50,000-character string or non-string value. -> `PERMISSION_DENIED`
12. **Immortal Field Mutation**: Updating `createdBy` or `workspaceId` on an existing Project or Charge. -> `PERMISSION_DENIED`
