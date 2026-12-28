# Technical design: WCS Trainer V1

This doc splits V1 (see `PLAN.md`) into workstreams that separate agents can build in parallel. The UI mockups live on the design canvas "WCS Trainer screens"; screen numbers below (S1…S26) match the artboard titles there.

**Rule for every workstream:** code only against the contracts in sections 3–5. If a contract needs to change, that change goes through the coordinator (the main session), never straight from one workstream into another's code.

---


> **December 2026 change.** Videos, songs, playlists, notes and pokes are removed. Items are drills only (old ones still parse and are hidden), studios show drills and circuits, and `POST /pokes` and `POST /unfurl` are gone. Sections below that mention them describe the original plan.
## 1. Architecture at a glance

```
 Phone browser (PWA, React)                    GCP project claude-code-484803     
 ┌───────────────────────────┐                ┌──────────────────────────────────────────┐
 │ apps/web                  │  Firebase SDK  │ Firebase Auth (Google, email link)       │
 │  screens, pixel kit, map  │ ─────────────► │ Firestore (most reads, owner writes)     │
 │  DataClient (interface)   │                │                                          │
 │  service worker (PWA)     │  HTTPS / JSON  │ Cloud Run: api       (cross-user writes) │
 └───────────────────────────┘ ─────────────► │ Cloud Run: og        (share images, OG)  │
            ▲  push (FCM)                     │ Cloud Functions: jobs (triggers, cron)   │
            └──────────────────────────────── │ Cloud Scheduler, Cloud Tasks, FCM        │
                                              │ Firebase Hosting (trainwcs.com)           │
                                              └──────────────────────────────────────────┘
```

**Principles:**

- **Read directly, write cross-user through the API.** The client reads Firestore directly, guarded by security rules. Any write that touches another person's data goes through `api`: making a friend, a poke, checking in, nearby. The client may write its own profile, library, drill schedule and sessions directly.
- **One shared package.** `packages/shared` holds the types, zod schemas, scoring and the backoff schedule. The web app, the API and the jobs all import it, so there is one source of truth.
- **The front end never blocks on the back end.** Screens talk to a `DataClient` interface. It has a Firestore implementation and an in-memory fake with seed data, so FE workstreams start on day one against the fake.
- **Local development** uses the Firebase Emulator Suite (Auth, Firestore, Functions) plus `api` running locally.
- **Hosting moves from GitHub Pages to Firebase Hosting.** Share links (`trainwcs.com/u/:handle`) need server-rendered Open Graph tags and images, which Pages can't serve. The domain stays `trainwcs.com`.

## 2. Repository layout (npm workspaces)

```
apps/web/            React 19 + Vite + TS. The current src/ moves here.
  src/app/           router, providers, layout, tab bar
  src/pixel/         Sprite, Studio, MapRenderer, icons (ported from the canvas mockups)
  src/data/          DataClient interface, firestore impl, fake impl + seed
  src/features/      onboarding/ studio/ map/ social/ training/ library/ ranks/ reminders/
  src/media/         drill videos (YouTube and Instagram links)
  src/analytics/     existing analytics (kept, extended)
packages/shared/     types.ts, schemas.ts (zod), scoring.ts, backoff.ts, ids.ts
services/api/        Cloud Run, Hono + firebase-admin, TS
services/og/         Cloud Run, satori + resvg: share cards, OG pages
services/jobs/       Cloud Functions 2nd gen: Firestore triggers and scheduled jobs
infra/               Terraform: one root for project claude-code-484803, modules/*
firebase/            firestore.rules, firestore.indexes.json, storage.rules (firebase.json is at the repo root)
scripts/seed/        seeds the emulator and dev: the curriculum becomes starter drills and circuits
.github/workflows/   ci.yml (lint, typecheck, test, rules tests), deploy.yml
```

The old lesson game (`DanceGame.tsx`, the `steps/` folder, `screens/`) is deleted once WS-FE lands. It stays in git history, and `src/content/curriculum.ts` moves to `scripts/seed/`.

## 3. Data model (Firestore): the shared contract

All types live in `packages/shared/types.ts`, with a zod schema each. Times are ISO strings in documents and `Timestamp` at rest.

| Path | Who writes | Fields (main ones) |
|---|---|---|
| `users/{uid}` | owner | `handle`, `displayName`, `role` (lead/follow/both), `sprite` {skin, hair, hairLong, top}, `catchphrase` (≤40), `studio` {room}, `homeScene` (e.g. `dc`), `createdAt`, `coach?` (admin-set only; rules deny clients setting it) |
| `users/{uid}/private/settings` | owner | `email`, `pushTokens[]`, `reminders` {push, days[], time, tz}, `locationConsent` |
| `users/{uid}/private/reminderState` | jobs only | `gapDays`, `nextAt`, `stopped`, `lastOpenAt` |
| `users/{uid}/public/stats` | jobs only | `days28`, `minutes28`, `updatedAt` (feeds leaderboards) |
| `handles/{handle}` | api only | `uid` (unique handle → uid, used by links and QR codes) |
| `friendships/{uidA_uidB}` (sorted ids) | api only | `a`, `b`, `via` (qr/link/nearby), `createdAt` |
| `events/{eventId}` | admin, organizers | `name`, `schedule` (RRULE), `tz`, `venue`, `geo` {lat, lng, geohash}, `scene`, `code` |
| `users/{uid}/places/{eventId}` | api | `addedAt`, `via` |
| `items/{itemId}` | owner | `owner` {kind: user/event, id}, `type` (video/song/playlist/note/drill), `url?`, `provider?`, `title`, `thumb?`, `text?`, `durationSec?`, `tags[]`, `inStudio`, `visibility` (friends/public) |
| `circuits/{circuitId}` | owner | `owner`, `name`, `steps[]` {itemId, seconds}, `published`, `totalSec` |
| `users/{uid}/library/{refId}` | owner | `kind` (item/circuit), `id`, `tags[]`, `savedAt` |
| `users/{uid}/private/starter` | api only | `addedAt`, `items`, `circuits`: marks the starter content as added (WS-TIDY) |
| `users/{uid}/sessions/{id}` | owner | `startedAt`, `seconds`, `kind` (circuit/item/log; `smart` only in sessions saved before smart drills were removed, kept so they parse and count, never written now), `items[]` |
| `users/{uid}/assessments/{itemId}` | owner | `rating` (easy/right/hard), `at` (the session's start): how a drill felt the last time; a new rating replaces it. Shown on Practice, the library and the circuit drill picker; Practice and the library sort by it or by date and filter by it |
| `users/{uid}/days/{yyyy-mm-dd}` | jobs (trigger on sessions) | `seconds` (credited up to 20 min per day) |
| `checkins/{eventId}_{date}/people/{uid}` | api | `status` (here/home), `expiresAt` (TTL; a Timestamp at rest) |
| `nearby/{uid}` | api | `geohash6`, `eventId?`, `expiresAt` (TTL, 3 h; stored as a Timestamp at rest so the TTL policy fires) |
| `pokes/{id}` | none (removed) | old documents only; no one reads or writes them |
| `leaderboards/{scope}` | jobs | `scope` (global, or scene:dc), `rows[]` top 100 {uid, handle, sprite, days28}, `updatedAt` |

**Rules of the model:**

- **Content visibility.** Friends can read each other's items and circuits. `public` content (events, coaches) can be read by anyone signed in.
- **Rules tests are part of the definition of done** for the BE workstream (`@firebase/rules-unit-testing`).
- **Required indexes** go in `firestore.indexes.json`.
- **TTL policies** are set on `nearby.expiresAt` and `checkins/*/people.expiresAt` (Terraform).

## 4. API contract (`services/api`)

The API is JSON over HTTPS and needs a Firebase ID token (`Authorization: Bearer`), except where marked *public*. Request and response schemas are in `packages/shared/schemas.ts`, and the API serves `openapi.json`, generated from them.

| Method and path | Purpose |
|---|---|
| `GET /u/:handle` *public* | Public profile for the landing page (S1): sprite, catchphrase, display name, item counts |
| `POST /handles/claim` | Claims a unique handle during onboarding |
| `POST /friends` {handle or code, via} | Creates the friendship on both sides (idempotent) and adds the inviter's items to the new friend's world |
| `POST /places` {eventCode} | Adds an event to your world from its poster code (S14) |
| `POST /checkins` {eventId, status: here/home, lat?, lng?} | "I'm here" is verified against the event's geofence (about 300 m) at event time |
| `POST /nearby` {lat, lng, on} | Turns "Share my studio nearby" on or off. Stores a 6-character geohash only, never exact coordinates |
| `GET /nearby` | Sharers in the same or neighbouring geohash cells, or at the same event check-in |
| `POST /push/register` {token} | Saves an FCM token |
| `POST /reports` {targetKind, id, reason} | Report and block |
| `POST /bugs` {text, context} | A bug report, with the build, recent screens and errors |
| `POST /shares` {id, kind, title, drills} | Make or refresh a share link (`shares/{id}`, which anyone can read) for a drill or a collection; someone else's link under that id gets a fresh id |
| `GET /world` | Roads among the people in your world (friend-to-friend edges), which rules hide from clients |
| `POST /me/first-friend` {} | Once, at onboarding: makes Tom (everyone's first friend, whose studio holds a link to his MySpace) if the project doesn't have him, then the friendship. Idempotent: returns `{friendshipId, friend, created}` |
| `POST /me/starter` {} | Once, after the first profile save: adds the starter drills and circuits (`STARTER` in `packages/shared`) to your library. Idempotent: returns `{added, items, circuits}` (WS-TIDY) |

`services/og` serves `GET /og/u/:handle` (HTML with OG tags that redirects to the app) and `GET /img/{card|studio|board}/:id.png`. Images are cached on a CDN and keyed by content hash.

## 5. Front-end contracts

- **`DataClient`** (`apps/web/src/data/client.ts`): methods such as `me()`, `profile(handle)`, `friends()`, `world()` (friends + places + coaches as map nodes), `items(ownerId)`, `library()`, `saveToLibrary()`, `circuits()`, `saveCircuit()`, `logSession()`, `leaderboard(scope)`, `myStats()`, `checkin()`, `nearby()`, `poke()`, `unfurl(url)`. Each returns typed values from `packages/shared`. React hooks in `src/data/hooks.ts` wrap it with TanStack Query.
- **WS-TIDY additions (additive, approved by the coordinator):** `DataClient.addStarter()` (`POST /me/starter`, called by onboarding after the profile is saved). `packages/shared` gains `eventTime` and `geo` (one copy for the api, the fake client and the web app), and `STARTER`/`starterItems()`/`starterCircuits()` (the starter content, also in `SEED`). The starter circuits (`ci_starter_*`, a coach's, published) are readable by anyone signed in.
- **Pixel kit** (`src/pixel/`): `<Sprite look facing pose arms legs flip size />`, `<Studio room items onItemTap />` and `<MapRenderer nodes edges walkers selected onSelect />`. These are ports of the canvas components `Sprite`, `Studio` and `MapView`, with the same 20×28 sprite grid and palette tokens.
- **Design tokens** go in `src/styles/tokens.css`: the colours, fonts (Pixelify Sans for headings, Figtree for body), radii and the button styles from the canvas.
- **Routes:** `/u/:handle` (landing), `/start/*` (onboarding), `/` (home), `/map`, `/map/search`, `/s/:uid` (a studio), `/e/:eventId`, `/find`, `/scan`, `/train`, `/train/play`, `/library`, `/library/add`, `/circuits/new`, `/ranks`, `/ranks/me`, `/share/:kind`, `/settings/reminders`.

## 6. Workstreams

Each workstream lists: what it owns, what it depends on, the screens it covers, and what counts as done. "Contracts" means sections 3–5.

### Wave 0: foundation. The coordinator runs this first and keeps it short.

**WS-0 Contracts (coordinator).**
- **Owns:** the `packages/shared` types and schemas, the `DataClient` interface, the fake client with seed data, and the API route stubs that return 501.
- **Done when:** the types compile and the fake client powers a blank app.
- Everything else depends on this.

**WS-FE Front-end scaffold.**
- **Owns:** turning the repo into npm workspaces, moving `src/` to `apps/web`, the router, providers, TanStack Query, tokens.css, fonts, the tab bar, layout shells for every route (placeholder content), error boundary, oxlint/tsc/vitest in CI, and deleting the old lesson game.
- **Depends on:** WS-0.
- **Done when:** every route renders its shell against the fake client, and CI is green.

**WS-INFRA Terraform and CI/CD.**
- **Owns:** everything in the one GCP project `claude-code-484803` (no separate dev and prod for now; local work uses the Firebase emulator): enabled APIs, the Firebase project and web app, Firestore (native mode) with TTL policies, Artifact Registry, the Cloud Run services (api, og), Cloud Functions, Scheduler jobs, Secret Manager, Hosting with the `trainwcs.com` custom domain, service accounts with least privilege, and Workload Identity Federation for GitHub Actions.
- **Also:** a deploy workflow (on merge to main), Hosting preview channels for PRs, and a billing budget alert. Terraform must import, never recreate, anything already in the project (the OAuth branding is already set up there).
- **Depends on:** nothing. It can start at once.
- **Done when:** `terraform plan` shows only additions on the existing project, `apply` gives working URLs, and a hello-world api and og deploy from CI.

### Wave 1: in parallel once Wave 0 is done

**WS-BE-CORE Back-end core.**
- **Owns:** the `api` service skeleton (Hono, auth middleware that checks Firebase ID tokens, zod validation, error format, rate limiting, structured logs), `firestore.rules` and indexes with rules tests, and these endpoints: `/u/:handle`, `/handles/claim`, `/friends`, `/places`, `/reports`, `/push/register`.
- **Also:** the Firestore implementation of `DataClient` (in `apps/web`) for the parts it serves.
- **Depends on:** WS-0, and the emulator for local work.
- **Done when:** endpoint and rules tests pass against the emulator, and the `/friends` flow works end to end with two emulator users.

**WS-PIXEL Pixel kit.**
- **Owns:** `Sprite` (front, side, back; stand, dance; arm and leg poses; outline and shadow), `Studio` (rooms and item hotspots, tappable, keyboard accessible), pixel icons, a storybook-like `/dev/pixel` page, and a few walk-cycle frames for the map wanderers.
- **Depends on:** WS-FE.
- **Done when:** the components match the canvas mockups and have visual snapshot tests (Playwright screenshots).

**WS-PWA PWA and push.**
- **Owns:** `vite-plugin-pwa` (manifest, icons, Workbox caching of the app shell, offline fallback page), the install prompt (with iOS "Add to Home Screen" guidance), the FCM web push service worker, the permission flow (asked only after a user turns on reminders), and update-available handling.
- **Depends on:** WS-FE, and WS-INFRA for FCM config.
- **Done when:** Lighthouse marks the app installable, a test push arrives on Android Chrome and on an installed iOS PWA, and the offline page shows.

**WS-INT Media integrations.**
- **Owns:** `/unfurl` in `api`, which uses oEmbed for YouTube, Spotify and Apple Music, plus Open Graph fallback for Instagram and anything else. It returns the normalised shape, cached in Firestore for 7 days.
- **Also:** the front-end `<MediaPlayer item>`. That's an embedded iframe for YouTube, Spotify and Apple Music, and a link out for Instagram. Spotify plays 30-second previews unless the user is signed in to Spotify, which we accept for V1.
- **Also:** drill videos. The practice track and its synthesized groove engine were removed (December 2026), along with the BOOM/TICK beat.
- **Depends on:** WS-0 and WS-BE-CORE (the service skeleton).
- **Done when:** unfurl tests pass with recorded fixtures, and each provider plays inside the content view (S7).

### Wave 2: features, in parallel once Wave 1's pieces they use are done

**WS-ONBOARD Onboarding and sharing (S1–S8, S13).**
- **Owns:** the landing page from `/u/:handle`, the character maker, catchphrase, starter studio and one shared item, sign-in (Google and email link; anonymous auth first, then linked on save. Apple is on the backlog), the first-visit studio tour, the content view, the dance card with its QR code (`qrcode` lib) and native share sheet (`navigator.share` with the image file), the scan screen (`BarcodeDetector`, falling back to the `zxing` wasm library), and the "My code" full-screen view.
- **Depends on:** WS-PIXEL, WS-BE-CORE, WS-INT (content view) and WS-OG (card image).
- **Done when:** a new phone goes from a scanned link to a dance card in about 2 minutes, with the friendship made on both sides. The journey events are tracked.

**WS-OG Share images and link previews.**
- **Owns:** the `og` service. It renders the dance card, studio and leaderboard as PNGs (sized for stories and posts) with satori, using the same pixel art as SVG. OG HTML for `/u/:handle` and `/e/:eventId`, and Hosting rewrites to it.
- **Depends on:** WS-PIXEL (exports SVG it can reuse) and WS-INFRA.
- **Done when:** pasting a dance-card link into iMessage or Instagram shows the sprite card.

**WS-STUDIO Studios and content (S6, S7, S20).**
- **Owns:** a studio page for any user or event, item hotspots that open the content view, "Save to library", the add-content form (type, link, unfurl preview, note, tags, show in studio), editing and removing items, and editing your own studio (room, items, catchphrase, look).
- **Depends on:** WS-PIXEL, WS-INT and WS-BE-CORE.

**WS-MAP World map (S10, S11).**
- **Owns:** `MapRenderer` on a canvas 2D element (DPR-aware, pixel-perfect scaling). Pan, pinch-zoom and "Me" recenter. The world layout is deterministic: nodes come from friends, places and coaches, and positions come from a seeded grid placement around your home, so the layout stays stable as the world grows. Roads come from a minimum spanning tree plus a few extra links.
- **Also:** filter chips, the bottom card for the selected node ("Walk there" animates your sprite along the roads, then opens the studio), search (client-side fuzzy match over node names, which flies the camera there), wanderers (friends' sprites random-walking the roads, at most about 30 drawn, culled offscreen, paused when the tab is hidden), locked regions under fog, and the Metro node.
- **Depends on:** WS-PIXEL, and `world()` from the DataClient (the fake is fine to start).
- **Done when:** 60 fps on a mid-range Android with 300 nodes, and search finds any node in under 2 taps.

**WS-SOCIAL Find others, events, check-ins (S12, S14).**
- **Owns:** `/checkins`, `/nearby` and `/pokes` in `api`, the poke push via jobs, the Find others screen (Nearby, Tonight and New tabs), the nearby toggle with auto-expiry, the event page, and "I'm here / dancing from home".
- **Privacy:** geolocation is requested only on an explicit tap and only while the app is open. Exact coordinates are never stored.
- **Depends on:** WS-BE-CORE and WS-PWA (push).
- **Done when:** two test phones in the same place can see each other only while both have sharing on, and visibility expires on schedule.

**WS-TRAIN Training (S15–S19, S21).**
- **Owns:** Train in two parts (Practice: pick drills and circuits, set each drill's length, play them in one session, or log practice; Library: drills and circuits in one list with search, add and edit), the drill player (timer, the drill's video, the content card), session done (days and minutes only), the circuit editor (reorder, durations, tags, publish), and seeding the curriculum as starter drills and circuits. (Smart drills with SM-2 were here and were removed.)
- **Depends on:** WS-PIXEL and WS-STUDIO (items). The jobs trigger for daily credit comes from WS-RANKS.
- **Done when:** a 1-minute session counts toward that day, and the drill player keeps the beat with the screen locked off, or the beat keeps going when audio is blocked.

**WS-RANKS Leaderboards and progress (S22–S24).**
- **Owns:** jobs that update `days/{date}` from session writes (credited up to 20 min per day) and recompute `public/stats` (`days28`, `minutes28`). An hourly job builds `leaderboards/global` and `leaderboards/scene:*`. The friends board is computed on the client from friends' `public/stats`.
- **Also:** the Ranks screen (Friends, DC, Global, Me), the Me page (days and drills, the calendar, recent practice), and the share board (via WS-OG).
- **Depends on:** WS-BE-CORE and WS-TRAIN (sessions).
- **Done when:** scoring has unit tests and the boards update within an hour.

**WS-REMIND Reminders (S25).**
- **Owns:** the settings screen (push on or off, days, time; email and SMS shown as coming later). A scheduled job runs every 15 minutes and finds users whose `nextAt` has passed. It writes the message from something new in their world (a friend's new item, a poke, an event tonight) and never from a missed day. It sends by FCM push only in V1 (email is on the backlog).
- **Backoff:** if there's no app open since the last reminder, the gap doubles (1, 2, 4, 8, 16 days) and then reminders stop. A trigger on `lastOpenAt` resets it.
- **Depends on:** WS-PWA and WS-INFRA.
- **Done when:** the backoff has unit tests, and an end-to-end test with a fake clock shows the schedule.

### Wave 3: launch readiness

**WS-ANALYTICS Analytics and feedback.**
- **Owns:** extending the existing `src/analytics` with journey events (link opened → character made → account → first visit → first share → first scan given or received → day-2 and day-7 return), a collector endpoint in `api` (`VITE_ANALYTICS_URL`) that writes to BigQuery, funnel queries by entry route, and a one-question in-app feedback prompt after the 3rd session.

**WS-LAUNCH Hardening.**
- **Owns:** report and block flows with an admin review list, a privacy page and terms, rate limits, an accessibility pass (tap targets, contrast, screen-reader labels), load tests of the jobs, and printable event QR posters (PDF) for the DC soft launch.

## 7. Order and parallelism

```
WS-0 ─┬─ WS-FE ──┬─ WS-PIXEL ─┬─ WS-ONBOARD
      │          ├─ WS-PWA ───┤─ WS-STUDIO ── WS-TRAIN ── WS-RANKS
      │          │            ├─ WS-MAP
      ├─ WS-BE-CORE ─ WS-INT ─┤─ WS-SOCIAL
WS-INFRA ─────────── WS-OG ───┘─ WS-REMIND          then WS-ANALYTICS, WS-LAUNCH
```

At most 4–5 agents run at once. Each works on its own branch (`ws/<name>`) and opens a PR into the integration branch. The coordinator reviews and merges, and stops for your feedback at the end of each wave, matching the phase check-ins in `PLAN.md`.

## 8. Brief template for a sub-agent

> You are building **WS-X** of WCS Trainer. Read `PLAN.md`, `TECH_DESIGN.md` (sections 1–5 and WS-X) and the canvas screens S… . Work only inside: [paths]. Code only against the contracts. If you need a contract change, stop and describe it instead of making it. Use the Firebase emulator, never live projects. Done means: [WS-X done criteria], tests pass, `npm run lint && npm run typecheck && npm test` is green, and a short README section. Open a PR to `integration` with screenshots for UI work.

## 9. Decisions made

1. **GCP:** everything in the one existing project, `claude-code-484803`.
2. **Hosting:** move `trainwcs.com` from GitHub Pages to Firebase Hosting. You change the DNS when WS-INFRA gives the records.
3. **Apple sign-in:** not in V1; on the backlog (`BACKLOG.md`).
4. **Email reminders and an email provider:** not in V1; on the backlog. Reminders are push only.
5. **Names:** stand-ins for now: **Coach Rio** (lead coach), **Coach Wren** (follow coach), **Bop Night** (the local weekly dance), and made-up townspeople. All names come from seed data in `scripts/seed/`, so swapping in real names later (with permission) is a data change, not a code change.

## 10. Wave gates: validation by the main session

After each wave, the main session checks the work itself before the next wave starts. Sub-agents' own test reports are not accepted as evidence.

**How a gate runs:**

1. Fresh clone of the integration branch, `npm ci`, the Firebase emulator started from scratch, and the seed data loaded.
2. Run every check listed for this wave and for all earlier waves. Every gate is also a full regression.
3. Write the results to `docs/gates/wave-N.md`: each check with the command run, pass or fail, and the evidence (test output, screenshots, numbers).
4. **Any failure blocks the gate.** The fix goes back to the owning workstream as a task with the failing evidence attached, then the **whole** gate runs again. No "pass with known issues" unless you approve it.
5. Share the gate report with you and stop for your feedback before the next wave.

Checks marked **[device]** need a real phone. I'll ask you to do those and record what you saw.

### Gate 0: foundation (WS-0, WS-FE, WS-INFRA)

**Build and code health**
- [ ] On a clean checkout, `npm ci && npm run lint && npm run typecheck && npm test && npm run build` exits 0, with no warnings treated as errors left switched off.
- [ ] The old lesson game is gone: no `DanceGame`, `steps/` or `screens/Runner` in `apps/web`. The curriculum exists only in `scripts/seed/`.
- [ ] The first-load JavaScript is at most 250 KB gzipped (checked with the build's size report).
- [ ] A secrets scan (`gitleaks detect`) finds nothing, and no service-account keys are in the repo.

**Contracts**
- [ ] Every collection in section 3 has a type and a zod schema, and a test parses 100% of the seed fixtures with them.
- [ ] A test calls every `DataClient` method on the fake client and checks the results against the schemas.
- [ ] Every API route in section 4 exists. Stubs return 501 with the shared error format, and `openapi.json` lists them all.

**Front-end shell**
- [ ] Playwright opens every route in section 5 at 390×844 with the fake client: each returns 200, renders its shell, and logs **zero** console errors. Screenshots of each are attached to the report.
- [ ] The tab bar moves between Home, Map, Train and Ranks, and back navigation works.

**Infrastructure** (project `claude-code-484803`)
- [ ] `terraform validate` passes. `terraform plan` shows no destroy or replace of anything that already exists, such as the OAuth branding.
- [ ] After `apply`: the Hosting URL returns 200, and `api /healthz` and `og /healthz` return 200 over HTTPS.
- [ ] The deploy workflow runs green on a test merge, and a PR gets a Hosting preview channel URL.
- [ ] Checked with `gcloud`: Firestore TTL policies are set on `nearby.expiresAt` and `people.expiresAt`, a billing budget alert exists, and no service account has Owner or Editor.

### Gate 1: core services (WS-BE-CORE, WS-PIXEL, WS-PWA, WS-INT)

**Security rules** (emulator, `@firebase/rules-unit-testing`). At least these cases, each an allow or deny test:
- [ ] Owners can write their own profile, library, drills and sessions. Another user is denied all four.
- [ ] A friend can read items with `visibility: friends`. A non-friend is denied, and a signed-out user is denied everything.
- [ ] Client writes to `friendships`, `handles`, `public/stats`, `reminderState`, `leaderboards`, `days`, `checkins` and `nearby` are all denied (these are API-only or jobs-only).
- [ ] A catchphrase over 40 characters, an unknown field or a wrong type is denied.

**API** (emulator, two or more test users)
- [ ] `/friends` makes the friendship on both sides. Calling it again is idempotent (still one document). Friending yourself gives 400, an unknown handle 404, no token 401, and a bad token 401.
- [ ] 20 concurrent claims of the same handle produce exactly one success.
- [ ] `/u/:handle` returns only public fields. A test checks the response contains no email or settings.
- [ ] API line coverage is at least 80%, and every error response matches the shared error schema.

**Pixel kit**
- [ ] Playwright visual snapshots of `Sprite` (every facing × pose × arms × legs) and `Studio` (every room, items on and off) at DPR 1, 2 and 3 differ from the approved baselines by at most 0.1% of pixels. You approve the baselines once, from the canvas.
- [ ] No blurring: a test reads back pixels at a sprite edge and finds only palette colours, no blended ones.
- [ ] Studio hotspots can be reached and opened with the keyboard and have accessible names.

**PWA**
- [ ] Lighthouse's installability checks pass, and the manifest has 192 and 512 px icons plus a maskable icon.
- [ ] With Playwright's `context.setOffline(true)`, a reload shows the offline page and the app shell loads from cache.
- [ ] Deploying a new build makes an open page show "Update available", and tapping it reloads into the new version.
- [ ] **[device]** A test push arrives on Android Chrome and on an iPhone with the app installed to the home screen.

**Integrations**
- [ ] Recorded fixtures give the right normalised result for: a YouTube video, a YouTube short, a Spotify track, album and playlist, an Apple Music song, an Instagram post (link-out), a generic page with OG tags, and a page without them.
- [ ] Rejected with 400: non-http(s) schemes, `localhost`, `127.0.0.1`, `169.254.169.254`, private IP ranges, redirects into any of those, and responses over 2 MB. This guards against the server fetching internal addresses (SSRF).
- [ ] A second unfurl of the same URL hits the cache (no outbound request, checked with a mock).
- [ ] Playwright: each provider's embed loads in the content view without console errors.

### Gate 2: features (ONBOARD, OG, STUDIO, MAP, SOCIAL, TRAIN, RANKS, REMIND)

**Journeys end to end** (Playwright, two or more browser contexts, emulator, 390×844)
- [ ] **J1, from a friend's link:** A opens B's `/u/:handle` with a fresh browser. The landing shows B's actual sprite and catchphrase. A goes through character, catchphrase, studio and sign-in, lands in B's studio tour, and opens B's video.
  - Pass if it takes at most 25 taps and the scripted run is under 2 minutes.
  - Pass if the friendship exists on both sides.
  - Pass if A's dance-card QR, decoded with `jsQR`, gives A's own `/u/` URL.
- [ ] **J2, from an event poster:** scanning an event code adds the place. It appears on A's map and in search.
- [ ] **J3, onboarding:** every step can be skipped except character and sign-in, and no step offers more than 6 choices.
- [ ] **J5, coming back:** after B adds an item, A's home shows it under "Since last time". Home offers exactly three choices.
- [ ] **J6, content and circuits:** A adds a YouTube link with tags, builds a 4-step circuit and publishes it. B finds it in A's studio and saves it to their library. A circuit's total time equals the sum of its steps.

**Training**
- [ ] Practice plays any mix of drills and circuits in the order chosen, each drill at the length set, as one session.
- [ ] Day credit: a 1-minute session counts that day. A day caps at 20 minutes. A session at 23:59 local time counts on that local day (tested in three timezones).
- [x] ~~The drill player's beat badge stays in time~~ (the beat badge was removed; drills can have a video).

**Ranks**
- [ ] The scoring job on fixture data gives exactly the expected `days28` and `minutes28` and board order, with ties sorted by name.
- [ ] The friends board contains only friends. The DC board contains only `homeScene: dc` users.
- [ ] Boards update within one scheduled run of a session being logged.

**Map**
- [ ] With 300 nodes and 30 wanderers under 4× CPU throttling, the p95 frame time over 5 s is under 20 ms. Wanderers pause when the tab is hidden.
- [ ] The layout is deterministic: the same world gives the same positions every time, and adding one friend moves no existing node.
- [ ] Search: typing two letters lists matching nodes, and tapping one centres it (camera position asserted).

**Social and privacy**
- [ ] Two contexts at the same mocked location see each other only while both have "Share my studio nearby" on. Turning it off, or moving the clock past the 3-hour TTL, removes them.
- [ ] The stored `nearby` document holds only `geohash6`. A test asserts no `lat` or `lng` anywhere in Firestore.
- [ ] A check-in outside the event's geofence, or outside event hours, is rejected as "here" (allowed as "home").
- [ ] A second poke to the same friend on the same day gives 429.

**Reminders**
- [ ] Fake-clock run of 60 days with no app opens: reminders are sent on days 1, 3, 7, 15 and 31, then never again. An app open resets the schedule.
- [ ] Reminders respect the chosen days, time and timezone. None are sent with push off.
- [ ] Every message names something new (a friend, an item, an event). A test checks that no message mentions missed days, streaks or "you haven't".

**Share images**
- [ ] `curl /u/:handle` returns `og:title`, `og:image` and `og:description`. The images are valid PNGs at 1200×630 (link) and 1080×1920 (story).
- [ ] **[device]** Pasting a dance-card link into iMessage and WhatsApp shows the card preview.

**Across the app**
- [ ] `axe-core` finds zero serious or critical violations on every screen, every tap target is at least 44×44 px, and text contrast is at least 4.5:1.
- [ ] Zero console errors across all journeys.
- [ ] A side-by-side of every screen next to its canvas mockup is in the report. You approve the match.

### Gate 3: launch readiness (ANALYTICS, LAUNCH)

- [ ] A scripted J1 run sends each funnel event exactly once, in order, to BigQuery, and the funnel query returns the expected counts.
- [ ] The feedback prompt appears after the 3rd session, and never again after it's answered or dismissed.
- [ ] Report and block: blocked people's content and sprites disappear for the blocker, they can't friend or poke them, and reports appear in the admin list.
- [ ] Security: the rules suite reruns green, `npm audit` shows no high or critical issues, gitleaks is clean, and the API refuses requests without App Check in production mode.
- [ ] Load: the reminders job handles 10,000 seeded users in under 5 minutes, and the leaderboard job handles 10,000 in under 2 minutes.
- [ ] Lighthouse mobile scores at least 80 for performance and at least 95 for accessibility on Home, Map and Train.
- [ ] The privacy page and terms are linked from onboarding and settings, and the QR posters print as working codes (decoded from the PDF).
- [ ] Gates 0–2 all re-run and pass.
- [ ] **[device]** You do one full J1 and one J2 on your own phone at a real dance night before launch.
