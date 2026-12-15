# Gate 1: core services (WS-BE-CORE, WS-PIXEL, WS-PWA, WS-INT)

Run by the main session on 2026-12-14, from a fresh clone of `claude/keen-franklin-ayyluw` at `104a41f`, with the Firebase emulator started from scratch. Beyond rerunning the repo's suites, I wrote **independent probes** (my own scripts, not the agents' tests) for the API, the security rules, Lighthouse and the routes.

**Result: PASS on every check that can run here. Blocked on you: the [device] push test, and the Gate 0 checks that need `terraform apply`.**

## Regression (Gate 0 rerun)

| Check | Result | Evidence |
|---|---|---|
| `npm ci && npm run lint && npm run typecheck && npm test && npm run build` | PASS | all exit 0. Tests: 384 passed, 31 skipped (the emulator suites, which run below) |
| First-load JS ≤ 250 KB gz | PASS | **160.2 KB** (Gate 0 was 154.4 KB). Firebase, the dev pages and the push code are lazy chunks |
| Routes: 200, screen shell, zero console errors at 390×844 | PASS | my route script: 18/18 PASS. Tab bar Map → Train → Ranks → Home, then Back to `/ranks` |
| gitleaks, full history | PASS | no leaks found |
| No service-account keys | PASS | the only grep hit is `docs/gates/wave-0.md`, which quotes the search pattern |
| `terraform validate` | PASS | "The configuration is valid." |

## Security rules (emulator)

| Check | Result | Evidence |
|---|---|---|
| The repo's rules suite | PASS | `npm run test:emulator`: **62/62** |
| Owners write their own profile, library, drills and sessions; another user is denied all four | PASS | independent probe (`g1-rules-probe.mjs`): 8/8 |
| A friend reads a `friends` item; a non-friend and a signed-out user are denied | PASS | probe: 3/3, plus signed-out users can't read profiles |
| Client writes to friendships, handles, public/stats, reminderState, leaderboards, days, checkins and nearby are denied | PASS | probe: 8/8 denied, plus "can't grant myself a friendship" |
| A catchphrase over 40 characters, an unknown field or a wrong type is denied; exactly 40 is allowed | PASS | probe: 4/4 |

Probe total: **25/25**.

**Note:** the invalid-profile denials are reported as an "evaluation error" inside `validUser()` rather than a plain `false`. Rules fail closed, so the result is a correct deny. WS-LAUNCH can tidy this into explicit type guards.

## API (emulator, real HTTP against `node src/server.ts`)

Independent probe `g1-probe.mjs`: **31/31 passed**.

| Check | Result | Evidence |
|---|---|---|
| `/friends` creates the friendship on both sides; repeating it is idempotent | PASS | `created: true`, then `false` from either side. The id is the sorted pair, and exactly 1 friendship document exists |
| Friending yourself gives 400, an unknown handle 404, no token 401, a bad token 401, a bad body 400 | PASS | every response parses as `ApiError` |
| 20 concurrent claims of one handle | PASS | **wins=1, 409s=19**. The agent also reports 5 repeat runs, each with 1 winner |
| `/u/:handle` returns only public fields | PASS | the response has no email, settings, pushTokens or reminders, even with a seeded `private/settings.email` |
| API line coverage ≥ 80% | PASS | **98.93%** lines, 97.51% statements, enforced by the coverage threshold |
| Every error matches the shared schema | PASS | checked on every error in the probe, and in the repo's 241 API tests |
| Wave 2 routes still stubbed | PASS | `/checkins`, `/nearby` and `/pokes` return 501 `ApiError` |
| Seed loads into the emulator | PASS | 10 users, 197 documents, 10 starter drills from the curriculum |

## Pixel kit

| Check | Result | Evidence |
|---|---|---|
| Visual snapshots: Sprite (24 combinations) and Studio (4 rooms × items on/off) at DPR 1, 2 and 3, within 0.1% | PASS | 96 baselines, `maxDiffPixelRatio: 0.001`. The e2e run passed |
| No blurring | PASS | the e2e no-blur test: only palette colours at sprite edges, and colour changes on whole-pixel boundaries |
| Studio hotspots reachable and opened by keyboard, with accessible names | PASS | the e2e keyboard test: Tab order, names like "Video: …", Enter calls `onItemTap` |
| Port matches the canvas | PASS | `docs/pixel/side-by-side.png`: **0 differing pixels** in all 4 comparisons. **You approve the baselines from this image.** |

## PWA

| Check | Result | Evidence |
|---|---|---|
| Lighthouse installability; 192 and 512 px icons plus a maskable icon | PASS | my own run of `lighthouse@11`: PWA score 1.0, and installable-manifest, maskable-icon, splash-screen, themed-omnibox and viewport all 1 |
| Offline reload shows the app shell; unknown pages show the offline page | PASS | e2e `pwa.spec.ts`, run in the full suite |
| A new build shows "Update available", and tapping it loads the new version | PASS | e2e: build A, then build B, then the toast, then `data-build="build-B"` |
| Permission is never asked on page load | PASS | e2e: `Notification.requestPermission` was never called on any route |
| **[device]** A test push on Android Chrome and on an installed iPhone app | **BLOCKED (you)** | needs `terraform apply` and the `VITE_FIREBASE_*` repo variables. Steps are in README "Device push test" |

## Integrations

| Check | Result | Evidence |
|---|---|---|
| Recorded fixtures for YouTube (video, Short), Spotify (track, album, playlist), Apple Music, Instagram (link out), and generic pages with and without OG tags | PASS | in the 241 API tests. Coverage of `unfurl/` is about 99.7% of lines |
| 400 for bad schemes, localhost, loopback, metadata, private ranges, IPv6 loopback, encoded IPs, private redirects, over 2 MB | PASS | the repo's `ssrf.test.ts`, plus my live probe of 10 hostile URLs through the real API: all 400 |
| A second unfurl hits the cache | PASS | the repo test asserts no fetch and no DNS call on the second unfurl |
| Each provider's embed loads in the content view without console errors | PASS (stubbed) | e2e `media.spec.ts`. The embed hosts are served stub pages, because outside sites are blocked here. Real playback joins the [device] checks |

Full e2e: **47 passed** (shell 27, pixel 9, PWA 9, media 2).

## Decisions taken as coordinator (from WS-BE-CORE's contract notes)

1. **TTL needs Timestamps.** Firestore TTL only deletes documents whose field is a Timestamp. The contract keeps ISO strings at the API boundary, but the API stores `expiresAt` as a Firestore Timestamp at rest for `nearby` and `checkins/*/people`, converting on read and write. WS-SOCIAL owns this. The unfurl cache keeps its read-time 7-day check.
2. **Circuit totals:** checked by zod on the client and in the API. Rules can't loop over steps, so a client could store a wrong total. It only affects that person's own circuit display. Accepted for V1.
3. **Coaches:** add an optional, admin-set `coach: boolean` to `UserDoc`, and the rules must stop a client from setting it. This comes in Wave 2 with WS-MAP. Until then, a handle starting with `coach` marks a coach.
4. **Map roads between friends:** the rules (correctly) hide other people's friendships, so WS-MAP gets a `GET /world` API endpoint that returns edges among your friends.
5. **TTL fields are unindexed.** No query filters on `expiresAt`: expired documents are filtered in code.
