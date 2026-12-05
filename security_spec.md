# Yillee Security Specification (`security_spec.md`)

Last reconciled with `firestore.rules` and server code: 2026-12-03. The rules file and server services are authoritative; this document explains intent.

## 1. Data invariants and gates

1. **Default deny**: every unmatched path is denied (`allow read, write: if false`).
2. **User profiles (`/users/{userId}`)**: only the signed-in owner (`request.auth.uid == userId`) can get, create or update their profile, with a strict field allowlist; list and delete are denied. Email verification is **not** required for the own profile (so an unverified user can complete verification and onboarding); it **is** required for every workspace operation.
3. **Workspace membership gate**: workspace data requires an active member document `/workspaces/{ws}/members/{uid}` and a verified email. Roles: `owner`, `member`.
   - Only `owner` can change workspace settings, manage members and delete demo records.
   - The optional workspace avatar `logoImage` is owner-only and must be a PNG/JPEG/WebP base64 data URL of at most 60,000 characters (no SVG, no remote URLs).
   - `member` has operational access to clients, projects, assets, services, renewals, charges, payments and tasks, but cannot change ownership, roles or configuration.
   - Owner-only reads: `member_cost_rates`, `time_entry_costs`.
   - `active_timers`: a member can get and list only their own timer; the owner can list all.
4. **Workspace creation** is server-only (`POST /api/workspaces/create`; client SDK create denied). The server allows it for platform operators, accounts that already own a workspace (up to 5), approved waitlist users in `waitlist` mode, or any verified account in `open` mode. Everyone else must redeem a studio invitation.
5. **Client portal**: client users (`client_admin`, `client_member`) read only client-safe projections (`portal_*` collections) for clients where their `client_memberships` entry is active.
   - `portal_config` (workspace-level portal settings) is readable by workspace members and by **active portal viewers**: the user self-registers `portal_viewers/{uid}` with a `clientId`; the write is accepted only for an active membership on that client, and every `portal_config` read re-checks that membership, so revocation is immediate.
6. **Immutable audit trail (`activities`)**: create only with `actorUid == request.auth.uid`; update denied; delete only by owner for demo records.
7. **Historical integrity**: renewals and payments cannot be updated; expense payments are append-only.
8. **Cross-workspace reference prevention**: every subcollection document carries `workspaceId == {workspaceId}`, immutable on update.
9. **Platform data**: `studio_invitations`, `platform_settings`, `studio_waitlist` are denied to the client SDK and handled only by server endpoints.

## 2. Server-side protections

- Firebase ID tokens verified on every authenticated endpoint; operator actions additionally require `PLATFORM_OPERATOR_UIDS` or a `platformOperator` claim.
- Invitation tokens are stored as SHA-256 hashes and redeemed in transactions; server-generated links always use the official domain.
- Rate limiting per client IP (see `docs/OPERATIONS.md`).
- User-facing errors never include uid, email, provider data, project or database IDs.
- Rainbyte inquiry webhook: Bearer key + timing-safe HMAC + 5-minute timestamp window + idempotency; target workspace is server-configured.
- App Check (reCAPTCHA Enterprise) initialised on registered hosts; enforcement pending (monitor mode).

## 3. Adversarial cases ("Dirty Dozen" + additions)

1. **Unverified email**: token with `email_verified: false` creating a workspace (server) or reading workspace data (rules). → denied. (Reading/writing the own profile is allowed by design.)
2. **PII scrape**: user B `get`/`list` on `/users/user_a`. → `PERMISSION_DENIED`
3. **Cross-workspace injection**: member of `ws_alpha` writing into `ws_beta` or setting a foreign `workspaceId`. → `PERMISSION_DENIED`
4. **Self-role escalation**: member updating own member doc to `owner`. → `PERMISSION_DENIED`
5. **Shadow field injection**: valid payload plus undeclared field. → `PERMISSION_DENIED`
6. **ID poisoning**: IDs over 128 chars or outside `^[a-zA-Z0-9_\-]+$`. → `PERMISSION_DENIED`
7. **Audit log tampering**: `update` on an activity. → `PERMISSION_DENIED`
8. **Audit log forgery**: activity with `actorUid` of someone else. → `PERMISSION_DENIED`
9. **Historical renewal rewrite**: `update` on a renewal snapshot. → `PERMISSION_DENIED`
10. **Financial history deletion**: deleting a non-demo client, charge, payment or renewal. → `PERMISSION_DENIED`
11. **Denial of wallet**: oversized or wrongly typed fields. → `PERMISSION_DENIED`
12. **Immortal field mutation**: changing `createdBy` or `workspaceId`. → `PERMISSION_DENIED`
13. **Self-service studio creation without eligibility** (`POST /api/workspaces/create`). → `403 STUDIO_INVITATION_REQUIRED` / `WORKSPACE_LIMIT_REACHED`
14. **Portal config by a stranger or revoked client**. → `PERMISSION_DENIED`
15. **Portal viewer pointer for another uid, another client, or with extra fields**. → `PERMISSION_DENIED`
16. **Member listing other members' active timers**. → `PERMISSION_DENIED`
17. **Client SDK access to `platform_settings` / `studio_waitlist`**. → `PERMISSION_DENIED`
18. **Invitation token guessing / waitlist spam**. → `429 RATE_LIMITED`
19. **Workspace avatar abuse**: a non-owner setting `logoImage`, or an owner setting an SVG, remote URL or oversized image. → `PERMISSION_DENIED`

Cases 1–17 are covered by `src/__tests__/emulator.authorization.test.ts` and `src/__tests__/firestore.rules.test.ts`; case 18 by `src/__tests__/serverHardening.test.ts`.
