# Gate 3: launch readiness

**Result: PASS on everything that can run here.** The checks that need the user's cloud project or a real phone are listed at the end.

- **Commit:** `270a593` on `claude/keen-franklin-ayyluw`.
- **Where:** a fresh clone, with every suite run one after another.
- **Agent reports:** the main session reran everything here, so these results don't depend on them.

## Gates 0–2 re-run, plus the Gate 3 additions, from a fresh clone
| Step | Result |
|---|---|
| `npm ci`, `lint`, `typecheck` | exit 0 |
| `npm test` | 743 passed, 85 skipped (the emulator suites run below) |
| `npm run build`, `npm run size` | first-load JS **184.4 kB gz** (budget 250) |
| `npm run e2e` | **126 passed**, 0 failed |
| `npm run test:emulator` | rules 106, api 312 (96.9 % lines), jobs 82, og 52: all pass |
| `npm run lighthouse` (mobile) | `/` perf 98, a11y 100. `/map` 98, 100. `/train` 99, 100 (thresholds 80 and 95) |
| `npm run load:jobs` | reminders, 10,000 users: **23.6 s** (limit 5 min). Leaderboards, 10,000 users: **25.7 s** (limit 2 min). 0 errors |
| `npm run posters` | `poster-ev_bop.pdf`, `poster-ev_sunday.pdf` |
| `npm audit --audit-level=high` | exit 0: no high or critical. The moderates left are in firebase-tools (a dev tool) |
| gitleaks | 110 commits, no leaks |

## Independent probes (written by the main session)
- **Posters** (`g3-poster-qr-probe.mjs`): each PDF is rendered with poppler `pdftoppm` at 150 dpi and decoded with jsQR. The codes give `https://trainwcs.com/e/code/BOPNIGHT` and `https://trainwcs.com/e/code/SUNSOC`.
- **App Check** (`g3-appcheck-probe.ts`) with `requireAppCheck: true`:
  - no token, or a bad token: 401 "this app could not be verified" on `/u/:handle`, `/me/starter` and `/analytics`, before auth runs;
  - a valid token gets past App Check and on to the normal auth check (401 "sign in first");
  - `/healthz` is exempt, for Cloud Run probes;
  - App Check is mounted on the root app, so routes added in Wave 3 are covered too.
- **Logic** (`docs/gates/wave-2/g2-logic-probe.ts`): rerun, ALL PASS.
- **Rules** (`docs/gates/wave-1/g1-rules-probe.mjs`): rerun, 25/25.
- **Copy scan:** no streak, guilt or "moves learned" copy in `apps/web/src`, including the new feedback, privacy and terms screens.

## Gate 3 checklist
| Check | Status | Evidence |
|---|---|---|
| A scripted J1 sends each funnel event exactly once, in order; the funnel query gives the expected counts | PASS | `e2e/analytics.spec.ts` (real api and emulators, in-memory sink): 8 steps for one uid, in order. `funnel.sql` (run on SQLite) and the TS `funnel()` both give 1 at every step. `services/api/test/analytics-funnel.test.ts` checks that SQL and TS agree on 300 random users. **Not yet run in BigQuery itself** (needs the project) |
| The feedback prompt shows after the 3rd session, and never again once answered or dismissed | PASS | `e2e/analytics.spec.ts`, `apps/web/test/feedback.test.tsx`, `firebase/test/analytics.rules.test.ts` (`closed` can't change once set) |
| Report and block: blocked people's content and sprites disappear for the blocker; they can't friend or poke; reports appear in the admin list | PASS | `e2e/launch.spec.ts` (studio, Find others, Settings → Blocked, admin); api tests (403 both ways for a blocked pair; blocking ends the friendship; friend and poke refused); rules tests (blocks are api-written, readable only by the owner; admin by custom claim) |
| Security: rules green, no high or critical in audit, gitleaks clean, API refuses without App Check in production mode | PASS | above |
| Load: reminders 10k < 5 min, leaderboards 10k < 2 min | PASS | 23.6 s and 25.7 s on the emulator |
| Lighthouse mobile: perf ≥ 80, a11y ≥ 95 on Home, Map and Train | PASS | 98–99 and 100 |
| Privacy and terms linked from onboarding and settings; posters print as working codes | PASS | `e2e/launch.spec.ts` (links from S5, Home and Settings); the poster probe |
| Gates 0–2 all re-run and pass | PASS | the whole chain above, from a fresh clone |
| **[device]** One full J1 and J2 on your own phone at a real dance night | BLOCKED (user) | needs a deploy |

## For the user to review
- **Review sheets:** `sheet-launch.png` (block, settings, privacy, terms, delete, admin), `sheet-analytics.png` (feedback prompt), `sheet-tidy.png` (smart drills, dance-card nudge).
- **Privacy and terms:** the copy is **stand-in text, marked on the page**, waiting for a lawyer's review. Terms say users must be 13 or older.

## Decisions taken as coordinator
- **Approved contract additions:**
  - DataClient: `addToSmartDrills`, `addStarter`, `blocked`/`block`/`unblock`, `adminReports`/`resolveReport`, `deleteAccount`, `shareBoardKey`.
  - api: `POST /me/starter`, `POST /analytics`, `/blocks`, `/admin/reports`, `DELETE /account`, `POST /share/ids`.
  - Firestore collections: `reportsResolved`, `hiddenContent`, `shareIds`.
- **Accepted WS-ANALYTICS's fix in `onboarding/authFirebase.ts`:** one anonymous sign-in in flight is shared. Before, quick taps made two anonymous users and split the funnel.
- **WS-TIDY's starter-circuit rule** opens `ci_starter_*` circuits to signed-in readers only when a coach (admin-set flag) owns and publishes them. Reviewed, and fine.
- **og image URLs no longer contain a uid:** studio images are by handle, and the friends board uses an opaque share id.
- **The Lighthouse fix** adds an inline boot frame and non-blocking CSS. `main.tsx` waits for the stylesheets (4 s fallback), so the app never flashes unstyled. If the shell's loading changes, re-run `npm run lighthouse`.

## Follow-ups (not blocking)
- Move the new api routes (`/blocks`, `/admin/reports`, `/account`, `/share/ids`, `/analytics`) into shared `API_ROUTES`/openapi, and the analytics event allowlist into `packages/shared` (a test keeps the api and web copies the same today).
- "Hide it" in the admin list works on items and circuits only. Reports about a person or an event can only be dismissed.
- "First scan given" is inferred on app open from QR friendships this phone didn't scan.
- firebase-tools warns it will need Java ≥ 25 from v16.

## Blocked on the user
- `terraform apply` (now also adds the BigQuery dataset and table, and the `ranks-hourly` job); set the GitHub repo vars (`VITE_FIREBASE_*`, `VITE_RECAPTCHA_ENTERPRISE_SITE_KEY`); set `REQUIRE_APP_CHECK=true` on the api; DNS.
- Turn on the paused Cloud Scheduler jobs (`reminders-every-15m`, `ranks-hourly`) after the first deploy.
- Grant the `admin: true` custom claim to moderators.
- A lawyer's review of the privacy page and terms.
- **[device] checks:** push, link previews, playback, the beat badge with the screen locked, map fps on a mid-range Android, and J1 and J2 at a real dance night.
