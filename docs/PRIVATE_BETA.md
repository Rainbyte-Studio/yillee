# Private beta and waitlist

**Status (2026-12-03):** Yillee is in private beta. New studios join through the in-app waitlist and get access when a platform operator approves them. Invited team members and clients join right away through their invitation links.

## Sign-up modes

| Mode | New studio | Notes |
|---|---|---|
| `invite` (default) | Only through a studio invitation issued by a platform operator | Used when nothing is configured |
| `waitlist` | Signs up, requests access during onboarding, waits for approval | Owner decision 2026-12-03: keep this mode selected |
| `open` | Any verified account may create a studio workspace (owner limit applies) | |

Resolution order (`getStudioSignupMode`, `src/server/studioSignupService.ts`): Firestore `platform_settings/studio_signup.mode` → `STUDIO_SIGNUP_MODE` env → `invite`. Operators change it in the app under **Studio Access & Waitlist**.

Waitlist entries live in `studio_waitlist/{uid}` (Admin SDK only; client access is denied by rules) with status `pending | approved | declined`. Approval lets the user create a workspace (`resolveWorkspaceCreationEligibility`). Approved users are not emailed automatically.

## API

| Route | Access | Purpose |
|---|---|---|
| `GET /api/studio-signup/mode` | Public (global rate limit) | Returns only `{ mode }` for the sign-up screen notice |
| `POST /api/studio-signup/waitlist/join` | Signed in, rate limited (5 / 10 min) | Request access (waitlist mode only) |
| `GET /api/platform/studio-signup` | Platform operator | Mode and waitlist entries |
| `POST /api/platform/studio-signup/mode` | Platform operator | Switch mode |
| `POST /api/platform/studio-signup/waitlist/decide` | Platform operator | Approve or decline |
| `GET /api/workspaces/creation-eligibility` | Signed in | Whether the caller may create a workspace |

## Sign-up screen notice

`AuthenticationViews.tsx` (register mode) fetches the public mode and shows a "Private beta" note:
- `waitlist`: create an account, request access during setup, workspace opens once approved.
- `invite`: new studios join by invitation only for now.
- `open`: no note. Hidden whenever the visitor has a pending invitation.
- If the mode cannot be loaded, the `invite` wording is shown.

## Related surfaces

- yillee.com (`Rainbyte-Studio/yillee-website`): every CTA is "Join the waitlist" and leads to app.yillee.com sign-up.
- rainbyte.studio (`Rainbyte-Studio/rainbyte-studio`): the Yillee product page links "Join the waitlist" to https://app.yillee.com and explains the private beta. Beta sign-ups are product users, not studio CRM leads.

## History

| Date | Change | Evidence |
|---|---|---|
| 2026-12-03 | PR #7 (`c2998a5`): public mode endpoint + sign-up notice | tsc, vitest (202 passed, 28 emulator tests skipped locally), build; GitHub Actions `verify` success. Merged; deployed and verified live 2026-12-03 (`GET /api/studio-signup/mode` → `waitlist`, bundle `index-O7GRpa0y.js`) |

## Open items

- ~~After deploy, confirm Waitlist mode~~ — done 2026-12-03 (live endpoint returns `waitlist`).
- Optional: notify approved users automatically (currently manual).
- Optional: deep link to the register form (e.g. `?mode=register`) so "Join the waitlist" opens sign-up directly.
