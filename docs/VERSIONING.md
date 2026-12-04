# Yillee — Versioning

Every change merged to `main` gets a new version number. The version is shown in the app, in the changelog and in the deployed server, so it is always clear which release is running.

## Scheme

[Semantic Versioning](https://semver.org) `MAJOR.MINOR.PATCH`, while in Beta `0.x.y`:

| Bump | When | Example |
|---|---|---|
| **patch** | Fixes, small UI tweaks, docs, tests, internal changes, dependency updates | 0.3.0 → 0.3.1 |
| **minor** | New user-visible feature or behaviour change, new collection/route, Firestore rules change | 0.3.1 → 0.4.0 |
| **major** | Reserved: 1.0.0 = public launch (signup `open`, final terms). Breaking data changes afterwards | 0.9.x → 1.0.0 |

One PR = one version. If a PR is updated before merge, keep its version (do not bump twice).

## Where the version lives

| Place | Role |
|---|---|
| `package.json` → `version` | **Source of truth** |
| `src/config/changelog.ts` | Release notes; newest entry must equal `package.json`. Shown in the app: Settings → About → *What's new* |
| `CHANGELOG.md` | Generated from `changelog.ts` — never edit by hand |
| App | Help menu (next to *About Yillee*), Settings → About (version, build ID, build time), *Copy app details* |
| Server | `GET /api/version` → `{ version, channel, buildId, commit, builtAt }` (from `dist/version.json` written at build time) |
| Claude Project docs | `PROJECT_STATUS.md` records the version that is merged and the version that is live |

Build ID format: `yillee-<version>+<commit>` (7-char git commit), or `yillee-<version>+<hash>` when the build has no git metadata (e.g. AI Studio).

## How to make a change

```bash
npm run release:bump -- patch "Short summary of the change"   # or minor / major
# edit the highlights of the new entry in src/config/changelog.ts (replace the TODO line)
npm run release:changelog
npm run release:check
```

Release-note highlights are written for studio users: plain language, what changed for them, no internal IDs.

## Enforcement

- CI step **Version and changelog check** (`.github/workflows/ci-verification.yml`):
  - Pull requests: version must be higher than on the base branch.
  - Pushes to `main` (including direct commits from AI Studio): version must be higher than the previous `main` commit — a red build means a change landed without a version.
  - Always: `package.json`, `changelog.ts` and `CHANGELOG.md` agree; no TODO placeholders; dates `YYYY-MM-DD`; versions strictly descending.
- CI smoke test checks that `GET /api/version` reports the `package.json` version.
- `src/__tests__/versioning.test.ts` covers the tool and the app/server version wiring.

## After deploy

`curl https://app.yillee.com/api/version` must show the merged version. Record it in `PROJECT_STATUS.md` ("Live").
