# Yillee — Operations runbook

Last verified: 2026-12-03 (main `1c5efb1`). Versioning rules: `docs/VERSIONING.md`. Keep secrets, tokens and customer data out of this file.

## 1. Where things run

| Piece | Location |
|---|---|
| App (Express + built SPA) | Cloud Run service `yillee`, region `us-west1`, project `gen-lang-client-0745142337`, deployed **from AI Studio** (applet `cc5e9d77-8fc2-4d44-9d66-6d8be37ccead`) |
| Domains | **yillee.com** = marketing website (not served by this repo) · **app.yillee.com** = the app (canonical; `OFFICIAL_MARKETING_URL` / `OFFICIAL_APP_URL` in `src/config/appMeta.ts`) |
| Other app URLs | https://yille-app.ai.studio (AI Studio free URL) and the Cloud Run `*.run.app` URL — never used in links the server generates |
| Database | Firestore **named** database `ai-studio-cc5e9d77-8fc2-4d44-9d66-6d8be37ccead` (Blaze plan; "AI shared quota") |
| Auth | Firebase Authentication (Google + email/password) |
| Source of truth | GitHub `Rainbyte-Studio/yillee`, branch `main` (AI Studio syncs from it) |

`npm start` runs `node server.ts` using Node 22's built-in TypeScript **type stripping**. Avoid TS-only runtime syntax in server code (parameter properties, `enum`, `namespace`); CI's "Production server start smoke test" catches it.

## 2. Release procedure

1. Open a PR against `main` with a version bump (`npm run release:bump`, see `docs/VERSIONING.md`). CI (`.github/workflows/ci-verification.yml`) must pass: typecheck, rules lint, unit + Firestore emulator tests, production build, production server start smoke test.
2. Merge.
3. **App:** AI Studio → applet → GitHub panel → *Pull changes to Google AI Studio* → *Publish* → *Republish* → *Continue with free URL* (keep `yille-app`) → *Publish your app*. Wait for "published" (≈1–2 min).
4. **Firestore rules — only if `firestore.rules` changed. AI Studio Republish does NOT deploy rules.** Firebase console → Firestore → select the named DB → *Security* → replace the editor content with `firestore.rules` from the merged commit, check it is identical, *Publish*. Previous versions stay in the history list for rollback.
   - Order when app and rules depend on each other: follow the PR's "Deploy notes". Default: app first, then rules.
5. **Verify live:**
   - `GET https://app.yillee.com/api/version` shows the merged version (and build time of this deploy).
   - `https://app.yillee.com/privacy` and another deep link return the app (not "Cannot GET").
   - `GET /api/does-not-exist` → 404 JSON.
   - New routes/strings from the PR are present in the served bundle.
   - Sign in as the owner and open every section; no permission/error banners.

Rollback: AI Studio *Versions* (app) or Cloud Run *Revisions → Manage traffic* to the previous revision; Firestore rules history (rules).

## 3. Configuration

Set environment variables in **AI Studio → Secrets** (they persist across Republish). `APP_URL` is injected automatically by AI Studio with the Cloud Run `*.run.app` URL and is ignored for invitation links.

| Variable | Purpose |
|---|---|
| `PLATFORM_OPERATOR_UIDS` | Comma-separated UIDs of platform operators (studio invitations, Studio Access & Waitlist panel) |
| `YILLEE_CRM_API_KEY`, `YILLEE_CRM_WEBHOOK_SECRET` | Rainbyte inquiry webhook (Bearer + HMAC) |
| `RAINBYTE_WORKSPACE_ID` | Workspace that receives Rainbyte inquiries |
| `GEMINI_API_KEY` | Managed by AI Studio |
| `PUBLIC_APP_URL` (optional) | Override the origin used in server-generated links (default `https://app.yillee.com`) |
| `TRUST_PROXY_HOPS` (optional) | Reverse-proxy hops in front of Express for client-IP resolution (default 1) |
| `STUDIO_SIGNUP_MODE` (optional) | Fallback signup mode when no Firestore setting exists (`invite` default) |
| `FRAME_ANCESTORS` (optional) | Extra origins allowed to embed the app in an iframe |

Studio signup mode itself lives in Firestore `platform_settings/studio_signup` and is changed in the app: workspace menu → **Studio Access & Waitlist** (operators only). See `docs/PRIVATE_BETA.md`.

## 4. Protection layers

| Layer | Where | Notes |
|---|---|---|
| Firestore rules | `firestore.rules` | Default deny, field allowlists, membership/role gates, `portal_viewers` for client portal config |
| Server authorization | `src/server/*Service.ts` | ID-token verification, operator allowlist, workspace-creation eligibility (owner limit 5) |
| Rate limiting | `src/server/rateLimit.ts` | Per instance, by client IP: `/api` 300/min; invitation preview/redeem 20/min; waitlist join 5/10 min; workspace create 10/h; webhook 60/min → `429 RATE_LIMITED` |
| Security headers | `createSecurityHeadersMiddleware` (`server.ts`) | Enforced: `frame-ancestors`, HSTS, nosniff, Referrer-Policy, Permissions-Policy. Full CSP in **report-only** → `/api/csp-report` (logged as `csp_violation`) |
| App Check | `src/config/appCheck.ts`, `src/lib/firebase.ts` | reCAPTCHA Enterprise key "Yillee web App Check" (app.yillee.com, yille-app.ai.studio, localhost). **Monitor mode**: Firestore and Auth "Unenforced" |
| Error redaction | `src/domain/firestoreErrors.ts`, `classifyBackendFirestoreError` | No uid/email/project IDs in user-facing errors |

Enforcement plan: after ~2 weeks of clean data (review scheduled 2026-12-15), enforce App Check for Firestore and Auth in the Firebase console and switch the CSP from report-only to enforced in code.

## 5. Monitoring and alerts

Cloud Monitoring (project above). Notification channels: email "Yillee alerts (Nick)" and Cloud Console mobile app.

| Check | Condition |
|---|---|
| Uptime check "Yillee app.yillee.com" | HTTPS `/` every 5 min, 2xx and body contains `id="root"`; alert "Yillee app.yillee.com is down" |
| Alert "Yillee server errors (5xx)" | `sum(increase(run_googleapis_com:request_count{monitored_resource="cloud_run_revision",service_name="yillee",response_code_class="5xx"}[5m])) > 5` |

Useful log queries (Cloud Run → `yillee` → Logs): `csp_violation`, `backend_firestore_error`, `RATE_LIMITED`, `Firestore Error`.

## 6. Backups and restore

Firestore named DB → *Disaster Recovery*:
- Scheduled backups: **daily** (7-day retention) and **weekly on Sunday** (56-day retention).
- **Point-in-time recovery** enabled (7-day window).

Restore always goes to a **new** database (backups) or is read/exported from a past timestamp (PITR); never overwrite the live database without a written plan. After a restore, the app must be pointed at the restored database only through a reviewed change to `firebase-applet-config.json` / server config.

## 7. Incident checklist

1. Check the alert email / uptime status; open Cloud Run → `yillee` → Logs around the alert time.
2. Was there a deploy or rules publish just before? Roll back (section 2) first, investigate second.
3. Permission errors across the app after a rules publish → restore the previous rules version from history.
4. Spikes of `429 RATE_LIMITED` from many users at once → verify `TRUST_PROXY_HOPS` (a wrong value groups everyone under one proxy IP).
5. Record what happened and the fix in `PROJECT_STATUS.md` (Claude Project) and, if code changed, in the PR.
