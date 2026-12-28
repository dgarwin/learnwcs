# WCS Trainer: learn West Coast Swing on your phone

A proof-of-concept mobile web app built from *David's L1 Curriculum Imagination*: five parts (Dance Fundamentals, Partner Dance Fundamentals, Our First Patterns, West Coast Swing Footwork, Using Your Arms), built on the same seven lesson stages. Parts 1 and 2 split the first set of stages in two: on your own, then with a partner. The partner games are done on the floor, not on the screen.

## Web app

The new app (see `PLAN.md` and `TECH_DESIGN.md`) lives in `apps/web`: React 19, Vite, react-router and TanStack Query, in an npm-workspaces monorepo with `packages/shared` (contracts) and `services/api`.

```bash
npm ci
npm run dev          # Vite dev server for apps/web (http://localhost:5173)
npm run lint         # oxlint, warnings fail
npm run typecheck    # tsc in every workspace, plus e2e/
npm test             # vitest: shared, api and web (router and tab bar tests run in happy-dom)
npm run build        # apps/web/dist
npm run size         # gzipped first-load JS from dist/index.html; fails over 250 kB
npm run e2e          # Playwright: builds, serves with vite preview, visits every route at 390×844
```

- **Data.** Screens use the hooks in `apps/web/src/data/hooks.ts`, which wrap the `DataClient` with TanStack Query. `VITE_DATA=fake|firestore` picks the client: the in-memory fake (the seed world from `packages/shared`, the default) or the Firestore client (see Back end below).
- **Layout.** `src/app/` has the routes (every route in `TECH_DESIGN.md` section 5), layouts, tab bar and error pages; `src/features/<area>/` has one screen per route; design tokens are in `src/styles/tokens.css`. Fonts (Pixelify Sans, Figtree) are self-hosted from `@fontsource`.
- **E2E.** `npm run e2e` checks that each route returns 200 and renders its `screen-*` test id with zero console errors and 44×44 tap targets, and saves a screenshot to `e2e/screenshots/` (gitignored). It needs Chromium for `@playwright/test` 1.63.0 (`npx playwright install chromium` once, if your machine doesn't have it).
- **CI.** `.github/workflows/ci.yml` runs all of the above on every push and pull request.

## Back end

`services/api` (Hono + firebase-admin on Cloud Run), `firebase/firestore.rules` and the Firestore client in `apps/web/src/data/firestore.ts`. Local work uses the Firebase Emulator Suite (Auth on 9099, Firestore on 8085, project `demo-8bitwcs`, which never touches a live project). It needs Java 21+; `firebase-tools` is a dev dependency.

```bash
npm run emulators      # Auth + Firestore emulators (leave running)
npm run seed           # load the SEED world, its Auth users and the starter drills into them
npm run test:rules     # security rules tests (needs the emulator running)
npm run test:api       # api tests with coverage (needs the emulators; fails under 80% lines)
npm run test:emulator  # starts the emulators, runs test:rules, test:api and seed, stops them
```

Plain `npm test` needs no emulator: the emulator suites (`*.emu.test.ts`) skip themselves when `FIRESTORE_EMULATOR_HOST` is unset.

- **API.** Every route but `/healthz` and `GET /u/:handle` needs a Firebase ID token (`Authorization: Bearer`). Errors always have the shared `ApiError` shape. Bodies are checked with the shared zod schemas (400 `bad_request` with `details`). A per-uid token bucket (per IP on public routes) answers 429 `rate_limited`. Each request writes one JSON log line with Cloud Logging's `severity` and `httpRequest` fields. `createApp({ db, auth, unfurl, rateLimit, log, now })` takes its dependencies, so tests run it against the emulator; in production they default to firebase-admin with Application Default Credentials.
- **Built:** `GET /u/:handle` (public fields only), `POST /handles/claim` (a transaction on `handles/{handle}`; changing handle frees the old one), `POST /friends` (one `friendships/{a_b}` per pair, idempotent; `code` is the handle in any case, with or without `@`, or a `/u/` link; blocked pairs get 403), `POST /places`, `POST /reports` (with `block`, also blocks and ends the friendship), `POST /push/register` (deduped, newest 10) (link previews went with videos and songs). `/checkins` and `/nearby` are WS-SOCIAL's (see Social below).
- **Rules** (`firebase/firestore.rules`, tests in `firebase/test/`): signed-out callers get nothing. Owners write their profile (exact fields and types, catchphrase up to 40, the handle must be theirs in `handles/` and never changes), settings, library, drills and sessions, and their own drills and circuits (items are drills only: `type` must be `drill`, with an optional YouTube or Instagram `url`; older videos, songs and notes still parse but are never shown). Friends read each other's profiles, `friends` items and published circuits. Anyone signed in reads `public` items, events, leaderboards and public stats. Friendships, handles, stats, reminder state, leaderboards, days, places, check-ins, nearby, reports and blocks are written only by the api and jobs. Old `pokes` documents can't be read or written.
- **Web client.** `VITE_DATA=firestore` loads `firestore.ts` (and Firebase) with a dynamic import, so the default build stays small. It reads Firestore directly, writes your own documents directly and sends cross-user writes to the api (`VITE_API_URL`, default `/api`) with your ID token. Firebase config comes from `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`, `VITE_FIREBASE_MESSAGING_SENDER_ID` and `VITE_FIREBASE_STORAGE_BUCKET`; `VITE_USE_EMULATORS=1` points it at the local emulators instead. Seeded users sign in as `<handle>@example.test` with password `password`.
- **Indexes** are in `firebase/firestore.indexes.json`, with TTL field overrides on `nearby.expiresAt` and `people.expiresAt` that match Terraform.

## PWA and push

The app installs to the home screen and works offline. The code is in `apps/web/src/pwa/`; `vite-plugin-pwa` (injectManifest) builds `src/pwa/sw.ts` into `dist/sw.js` and writes `dist/manifest.webmanifest`.

- **Manifest and icons.** "WCS Trainer", standalone, `#0b0b0d`, with 192 and 512 px icons, a 512 px maskable icon and a 180 px apple-touch-icon. They are pixel art drawn by `node scripts/icons/make-icons.mjs` into `apps/web/public/icons/`. The PNGs are committed, so rerun the script only after changing the design.
- **Offline.** The service worker precaches the app shell (JS, CSS, `index.html`, `offline.html`, icons). Every app route in `TECH_DESIGN.md` section 5 (listed in `src/pwa/navigation.ts`) is served from that shell, online or offline. Any other navigation goes to the network and falls back to the pixel `offline.html`. Fonts are cached at runtime (cache first) and images too (stale while revalidate).
- **Updates.** `registerType: 'prompt'`. When a new worker is waiting, an "Update available" toast appears. Tapping it sends `SKIP_WAITING` and reloads into the new version. Open pages check for a new version every hour. The build id is in `<html data-build>` and `<meta name="build-id">`; it comes from `VITE_BUILD_ID`, else the git commit.
- **Install card.** It captures `beforeinstallprompt` and, from the second visit on, shows a dismissible "Add to home screen" card on Home, Train and Ranks. It never appears in onboarding or on `/u/:handle`. On iOS Safari the card shows Share → "Add to Home Screen" instead. A dismissal is remembered in localStorage (`8bit.install.dismissed`).
- **Push (FCM web).** The service worker shows data-only FCM messages (`{title, body, url, tag}`). On `notificationclick` it focuses or opens `url`, which must be same-origin; anything else falls back to `/`. `enablePush()` in `src/pwa/push.ts` runs only when the Reminders push toggle is switched on. It asks for Notification permission, gets an FCM token with `VITE_FIREBASE_VAPID_KEY` against the app's own service worker, and saves the token with `registerPush` through `useRegisterPush`. Firebase is loaded with `import()` (about 16 kB gz, outside the first-load budget).
- **Config.** Push needs these at build time: `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID` and `VITE_FIREBASE_VAPID_KEY`. `VITE_FIREBASE_AUTH_DOMAIN` and `VITE_FIREBASE_STORAGE_BUCKET` are optional. They come from `terraform output web_app_config`. The VAPID key is in Firebase console → Project settings → Cloud Messaging → Web Push certificates. If any required value is missing, push is off: the toggle says so and no permission is asked. The deploy workflow's `npm run build -w apps/web` step still needs these passed in as repository variables.
- **Tests.** Unit tests are `apps/web/test/pwa-*.test.ts(x)` (install logic, push flow with mocks, navigation allowlist, notification routing, the Reminders toggle). `e2e/pwa.spec.ts` covers the manifest and icon sizes, the SW controlling the page, offline reloads of `/` and `/ranks`, the offline page for unknown paths, and the update flow (it builds versions A and B into its own served dir). It also covers the install card and checks that no notification permission is requested on any route. The Lighthouse installability result is in `docs/pwa/lighthouse.json` (Lighthouse 11, the last release with those audits).

### Device push test (once Firebase is applied) **[device]**

Build and deploy with the `VITE_FIREBASE_*` variables set. Then, for each phone:

**Android (Chrome)**
1. Open https://trainwcs.com, finish onboarding, and add it to the home screen (from the install card or Chrome's menu → Install app).
2. Open the installed app → Reminders (`/settings/reminders`) → turn on **Push notifications** → Allow.
3. Get the token. `POST /push/register` saved it to `users/{uid}/private/settings.pushTokens` in Firestore (the last entry); copy it from the Firebase console.
4. Send a data-only test message (replace `TOKEN`; this uses your gcloud login):
   ```bash
   curl -X POST "https://fcm.googleapis.com/v1/projects/claude-code-484803/messages:send" \
     -H "Authorization: Bearer $(gcloud auth print-access-token)" -H "Content-Type: application/json" \
     -d '{"message":{"token":"TOKEN","data":{"title":"Maya added a video","body":"Sugar push stretch","url":"/s/u_maya"}}}'
   ```
5. Pass if the notification appears with the WCS Trainer icon with the app closed, and again with it open in the background. Tapping it must open or focus the app on Maya's studio.

**iPhone (iOS 16.4 or later)**
1. In Safari, open https://trainwcs.com → Share → **Add to Home Screen**, and open the app from the home screen. Push only works there; in a Safari tab the toggle explains this instead of asking.
2. Reminders → turn on **Push notifications** → Allow.
3. Send the same message as step 4 above with the iPhone's token (the newest entry in `pushTokens`).
4. Pass if it appears on the lock screen and tapping it opens the app on `/s/u_maya`.

Record what you saw (and screenshots) in the gate report.
## Social: Find others, events, check-ins and nearby (WS-SOCIAL)

Screens: `/find` (S12, Nearby / Tonight / New tabs), `/e/:eventId` (event page) and `/e/code/:code` (S14, a poster QR adds the place). Code in `apps/web/src/features/social/`; api routes in `services/api/src/routes/{checkins,nearby,pokes}.ts` with helpers in `services/api/src/social/`.

- **`POST /checkins` {eventId, status, lat?, lng?}.** "here" needs the coordinates within 300 m of the venue (haversine) and the time inside the event's hours: its `schedule` RRULE (`FREQ=WEEKLY;BYDAY=…` or `FREQ=DAILY`), `startTime` to `endTime` in its `tz` (an end before the start runs past midnight), with an hour's grace each side. Otherwise 400 with `details.reason` = `location_needed`, `outside_hours` or `outside_geofence`. "home" is always allowed. Stored at `checkins/{eventId}_{localDay}/people/{uid}` with `expiresAt` (the end + 2 h) as a Firestore **Timestamp**; the response has it as an ISO string.
- **`POST /nearby` {lat, lng, on} and `GET /nearby`.** On stores `nearby/{uid}` = `{geohash6, eventId?, expiresAt}` (now + 3 h, a Timestamp). The coordinates become the 6-character cell in memory and are never stored or logged. `eventId` is set when you're checked in "here" at an event tonight. GET lists people sharing in your cell or the 8 around it (`where: here/close`), or at the same event (`where: event`), with `isFriend`, only while both documents exist and haven't expired (checked in code: TTL deletion is lazy), never for blocked pairs. on:false deletes the document.
- **Pokes are gone.** There is no `POST /pokes`; a friend's row in Find others and on an event page has a **Studio** button that opens their studio instead.
- **Privacy.** The location is requested only when you tap the "Share my studio nearby" switch or "I'm here", once per tap, never watched. The card says what's kept: an area about 1 km wide, for 3 hours, then it turns off by itself (with a countdown).
- **Rules** (`// ---- WS-SOCIAL ----` block): you and your friends can `get` your check-in for a night (the event page's "who's here tonight"); nobody can list a night or read `nearby`.
- **Data.** The Firestore and fake clients add `eventNight(eventId)` (my check-in and my friends' tonight), used through `features/social/data.ts`; the fake follows the same geofence, hours, neighbours, expiry, block and poke rules (both use `eventTime` and `geo` from `packages/shared`, tested in `packages/shared/test/eventTime.test.ts`).
- **Tests.** `services/api/test/social.emu.test.ts` (check-ins, nearby on a fake clock, blocks, `POST /pokes` answering 404, and a walk of the whole database for `lat`/`lng` fields). `e2e/social.spec.ts`: axe, tap targets and console on the fake client; then two browser contexts against the real api and emulators (`e2e/social/stack.ts` starts emulators on their own ports unless `FIRESTORE_EMULATOR_HOST` and `FIREBASE_AUTH_EMULATOR_HOST` are set, builds the app with `VITE_DATA=firestore` and serves it with the api, whose clock the test moves). `PW_PORT` sets the preview port; the stack picks free ports for itself unless `PW_SOCIAL_PORT` pins them. It needs Java for the emulators. Screenshots are in `docs/screens/social/`.

## Drill videos

Drills are video-based: everything you share is a drill or a circuit, and a drill is a name, a length, optional steps and usually a video (optional). There are no songs, playlists, notes, practice track or BOOM/TICK beat any more, so the app makes no sound of its own (the iPhone silent-switch problem went with it).

- **Links** (`apps/web/src/media/video.ts`): a drill's `url` is a YouTube video or Short (youtu.be, watch, shorts, embed links; a `t=` start time is kept) or an Instagram reel or post, saved tidy, without tracking parameters, with its `provider`. Anything else is refused by the form and by the rules (`firebase/firestore.rules`: `url` must be an https www.youtube.com or www.instagram.com link, `provider` youtube or instagram).
- **Showing it** (`apps/web/src/media/DrillVideoView.tsx`): YouTube plays in the app, in a sandboxed, lazy-loaded youtube-nocookie iframe; Instagram can't be embedded, so it is a "Watch on Instagram" button. A drill with no video yet (the starter drills, older ones) says so, and its owner gets "Add a video". The drill page (`/c/:id`) and the drill player both use it. In the player the video sits under the screen, in place of the instructions; a button switches between the two.
- **The player's screen** (`features/training/CameraStage.tsx`, `camera.ts`, `delay.ts`): the front camera, as big as the phone allows, zoomed all the way out. Set before you start: **Record** or **Delay**. One button runs it: **Start**, then **Pause** / **Resume**; **■ Stop** ends it. The camera is asked for only on Start.
  - **Record** films your run with MediaRecorder (mp4 on Safari, webm elsewhere). A take ends with its drill. Takes never leave the phone: watch them on the screen, and **Save** opens the share sheet (Save Video) or downloads. Session done lists the session's takes to save.
  - **Delay** shows you as you were N seconds ago, like a coaching mirror: 10 s to 3 min, in 10 s steps, remembered on the device. Nothing is recorded: about 12 small JPEG frames a second are kept only as long as the delay needs, then dropped. It carries on from drill to drill; Pause freezes the picture.
- **Adding one.** The drill form and the circuit builder's "+ New drill" have an optional video link. Left blank, the drill has no video; a link that isn't YouTube or Instagram is refused.
- **Old video items** (saved before videos were folded into drills) read as drills again when their link is one we can show (`apps/web/src/data/drill.ts`), and saving one makes it a drill.

## Share images and link previews (og)

`services/og` (Hono on Cloud Run, satori + resvg) draws the share pictures and serves the link-preview pages. It reads Firestore with firebase-admin; `createApp({ store, shell, origin, log })` takes its dependencies, so tests run it on the in-memory SEED world (`memoryStore`) or the emulator (`firestoreStore`).

- **Pictures.** `GET /img/card/:handle.png` (the dance card, S8: sprite in their studio, catchphrase, name, role and scene, a QR code of `https://trainwcs.com/u/:handle`, the wordmark), `/img/studio/:uid.png`, `/img/board/:scope.png` (S24, top 10 by training days: `global`, `scene:dc`, or `friends-<uid>`, which is computed from friendships and `public/stats` like the client's friends board) and `/img/event/:eventId.png`, plus a generic `/img/brand.png`. `?size=link` (1200×630, default) or `?size=story` (1080×1920). The pixel art comes from the app's own `apps/web/src/pixel/` modules (`spriteSvgString`, `studioSvgString`), imported by relative path. Fonts are the local `@fontsource` WOFFs of Pixelify Sans and Figtree; nothing is fetched at runtime. QR codes are the `qrcode` matrix drawn as rects.
- **Caching.** Pictures send `Cache-Control: public, max-age=3600, s-maxage=86400` and an `ETag` that hashes everything the picture is drawn from (plus a layout version). `If-None-Match` gives 304 without rendering. Rendered PNGs sit in an in-memory LRU (64) keyed by that hash, and concurrent requests share one render. Each render logs its time (`renderMs`); a warm card takes about 50–150 ms here.
- **Link pages.** `GET /u/:handle` and `/e/:eventId` (also under `/og/`) answer the app's own `index.html` with `og:title`, `og:description`, `og:image` (absolute, the 1200×630 PNG, with `&v=<hash>` so unfurlers see a new URL when the card changes), `og:url` and `twitter:card=summary_large_image`, all HTML-escaped. So unfurlers get real tags and people land in the app on the same URL. The shell is fetched from Hosting (`SHELL_URL`, default `PUBLIC_ORIGIN/`; Hosting serves `/` as a static file, so this never loops back) and kept for a minute. An unknown handle or event is 404 with generic tags, and still boots the app. Any other path under `/u/`, `/e/` or `/og/` (e.g. `/e/code/…`) gets the shell with generic tags. If Firestore fails, the page still boots the app with generic tags. Pages are `public, max-age=0, s-maxage=300`, because the shell names hashed assets that a deploy replaces.
- **Hosting rewrites** (`firebase.json`): `/api/**` → api; `/og/**`, `/img/**`, `/u/**` and `/e/**` → og; everything else → `index.html`. This means a first visit to a `/u/` link goes through Cloud Run (consider min instances 1 for og if cold starts show up in J1). Returning users are served `/u/` and `/e/` from the service worker's cached shell.
- **Env.** `PUBLIC_ORIGIN` (default `https://trainwcs.com`) for og:url, og:image and the QR codes; `SHELL_URL` to fetch the shell from somewhere else.
- **Build.** `npm run bundle -w services/og` writes `dist/server.js`, `dist/fonts/` and `dist/package.json`. firebase-admin (its gRPC code reads files next to itself) and the native `@resvg/resvg-js` stay external; the image installs them from `dist/package.json` (pinned to the lockfile versions).
- **Client.** `apps/web/src/share/`: URL builders (`cardImageUrl`, `studioImageUrl`, `boardImageUrl`, `eventImageUrl`, `profileLink`, `eventLink`) and `shareCard(handle)`, `shareStudio(uid, handle)`, `shareBoard(scope, { uid, handle })`. They fetch the story PNG and call `navigator.share({ files, url })`, falling back to sharing the link, then to downloading. Call `prefetchCard(handle)` (or `prefetchStudio`/`prefetchBoard`) when the screen mounts: Safari only allows the share sheet right after a tap, so the PNG must already be fetched. `VITE_PUBLIC_ORIGIN` sets the link origin.
- **Tests.** `services/og/test/*.test.ts` (in `npm test`), `og.emu.test.ts` over real HTTP against the seeded emulator (`npm run test:og`, run by `npm run test:emulator` after the seed), `apps/web/test/share.test.ts`, and `e2e/og.spec.ts` (an og page boots the app with zero console errors). `node services/og/scripts/samples.ts` redraws the samples in `docs/screens/og/`.

### Link preview check (after deploy) **[device]**

1. Deploy og and Hosting. Check `curl -s https://trainwcs.com/u/maya | grep 'og:'` shows the tags, and that the `og:image` URL opens a 1200×630 card. Optionally paste the link into the Facebook Sharing Debugger (developers.facebook.com/tools/debug), which also refreshes WhatsApp's cache.
2. **iMessage:** on an iPhone, send `https://trainwcs.com/u/<your handle>` to yourself (or a friend) in Messages. Pass if the bubble shows the card picture and the title "<Name> (@handle) on WCS Trainer". Tap it: Safari must open the app on the landing page.
3. **WhatsApp:** paste the same link into a chat and wait for the preview before sending. Pass if the card picture, title and description show. Tap: the app opens.
4. Repeat with an event link, `https://trainwcs.com/e/ev_bop`.
5. Change your catchphrase, then share the link again: the preview shows the new card (the `v=` hash changes). iMessage caches previews per link for a while; if it doesn't update, test in a new chat.
6. Record what you saw, with screenshots, in the gate report.
## Studios and content (WS-STUDIO)

Screens S6 (a studio), S7 (the content view) and S20 (add content), over the `DataClient`.

- **Studio, `/s/:uid`** (`apps/web/src/features/studio/`): the owner's pixel room (`<Studio>`) with their sprite and their catchphrase in a speech bubble. A studio holds only drills, circuits, the dancer and their catchphrase: the mat shows the newest drill marked "Show in my studio" (it opens at `/c/:itemId`) and the chalkboard the newest published circuit (it opens at `/circuits/:id`). Below the room are their drills you can see, newest first, and their published circuits, each with a Save toggle. On your own studio, **Edit** changes the room (den, loft, garage, rooftop), the catchphrase (up to 40), the look (the character maker's palettes and long hair) and which drills stand in the room. It saves through `saveMe` and `saveItem`.
- **Event studio**: `/e/:eventId` embeds `<EventStudio>` (the event's mascot in the loft, plus its items and circuits). WS-SOCIAL owns the rest of that page.
- **Content view, `/c/:itemId`** (`features/content/`, lazy-loaded): `<MediaPlayer>`, the title, type and length, the owner chip, the owner's comment and tags. It also has **Save to my library**, a toggle. Saved things show in your library and on Practice. **Share** uses `navigator.share` and falls back to copying the link. Owners get **Edit** and **Delete drill** (also at the bottom of the drill editor; collections have **Delete collection** on their page and in their editor, and their drills stay); everyone else gets **Report** (`POST /reports`).
- **Share links, `/shared/:id`** (`features/shared/`, lazy-loaded): **Share** on a drill or a collection makes a link anyone can open, signed in or not. `POST /shares` keeps a copy in `shares/{id}` (the drill's name, notes, video and, in a collection, each drill's length, plus who shared it), which the rules let anyone read and only the api write. Sharing your own thing again refreshes the same link. The page shows who shared it and the drills. **Practice now** runs it in the player (`/train/play?shared=<id>`) for anyone: signed in, the time counts toward your days (its drills, not being yours, aren't rated) and the end offers to save it; signed out, nothing is saved and the end asks you to make an account. Signed in, **Save to my library** makes your own copy. Signed out, it asks you to make an account (`/start?shared=…&from=<sharer>`) or log in; either way you come back to the link and it saves without another tap.
- **Add content, `/library/add`** (`features/library/AddContent.tsx`, lazy-loaded; `?edit=<id>` edits your own item). It adds a drill: a name, how to do it (optional), tag chips (up to 10; lowercase, no `#`), "Show it in my studio" and who can see it. `addContentForm.ts` validates with the shared `ItemDoc` schema plus a name. Drills have no length: practice is counted in drills, not time.
- **Data.** Both clients list items and circuits newest first. `deleteItem` also removes your own library entry. `saveToLibrary` only takes what you can see. The rules check that too: the `WS-STUDIO` block in `firebase/firestore.rules` lets a library entry point only at an existing item or circuit the read rules would show you, and removing an entry is always allowed.
- **Tests.**
  - Unit tests: `apps/web/test/studio-add-content.test.ts` covers validation, tags, slots and share. `studio-screens.test.tsx` covers the three screens over the fake client.
  - Rules: `firebase/test/studio.rules.test.ts`.
  - Emulator: `services/api/test/studio.emu.test.ts`. A friend reads and saves a friends-only item; a non-friend can't.
  - E2E: `e2e/studio.spec.ts`, with axe, tap targets and zero console errors. Screenshots go to `docs/screens/studio/`. Run it on your own port with `PW_PORT=4391 npx playwright test e2e/studio.spec.ts`.
## Gentle reminders (WS-REMIND)

- **Settings (S25, `/settings/reminders`):** push on or off (the only place the app asks for notification permission), the days, the time and the time zone (the phone's by default, one tap to switch back to it). Email and text are shown as coming later. Every change saves straight to `users/{uid}/private/settings` through `saveSettings` (a transaction, so a push token saved by the api at the same moment is kept).
- **The job** (`services/jobs`, `@8bit/jobs`, Cloud Functions 2nd gen): `remindersRun` is a private HTTP function that Cloud Scheduler calls every 15 minutes (`reminders-every-15m` in `infra/modules/scheduler`, created paused). It pages through `reminderState` documents whose `nextAt` has passed, 500 at a time, and for each person:
  - push off, no days or no device: parks the schedule until push is turned on or the app is opened;
  - not their day or time yet (in their time zone): moves `nextAt` to the next chosen day and time;
  - nothing new in their world since the last open or reminder: sends nothing and leaves the backoff alone;
  - otherwise claims the send (a compare-and-set write, so overlapping runs never double-send), sends one push about the newest thing (a friend's new drill or circuit, then one of their places on tonight), prunes dead tokens, and doubles the gap (1, 2, 4, 8, 16 days, then stop). Days are counted in their local days, so sends land on days 1, 3, 7, 15 and 31 at their chosen time.
- **App opens:** on open and on returning to the foreground, at most once an hour, the app writes `users/{uid}/private/presence {openedAt: server time}` (`apps/web/src/app/opened.ts`, Firestore builds only). The rules allow only the server time, at most every 50 minutes. The `remindersOnPresence` trigger resets the schedule; `remindersOnSettings` does the same when push is turned on or the days, time or zone change, and parks it when push is turned off. `reminderState` stays jobs-only.
- **Tests:** `npm test` runs the pure job with a fake clock (the 60-day schedule, app opens, days/time/zones with DST, push off, nothing new, double runs, token pruning) and the copy test. `npm run test:jobs` (inside `npm run test:emulator`) runs the job against the Firestore emulator, plus a load run of 1,000 people; `REMIND_LOAD_N=10000 npm run test:jobs` runs the full 10,000.
- **Deploy:** `npm run bundle -w services/jobs` writes `services/jobs/dist`, then `firebase deploy --only functions:jobs --force` (`--force` because `ranksOnSession` retries on failure). Unpause the scheduler job with `reminders_paused = false`.

## Training (WS-TRAIN: S15–S19, S21)

- **Train** (`/train`, S15): two parts. **Practice** ("Start practice", or "Log it" for practice you already did) and **Library** (what's in it, "+ Add drill", "+ Add circuit"), with My practice below. All suggestions; nothing is due or missed.
- **Practice** (`/train/practice`, lazy-loaded): pick one or more drills and circuits from your library (search by name or tag, filter by kind). The number on each is the order it plays in; each drill gets a length (±30 s), a circuit runs at its own step lengths. Start opens the player with `?mix=` (`encodeMix` in `features/training/plan.ts`), and it all saves as one session (`kind` `circuit`, or `item` for a single drill).
- **Player** (`/train/play`, S16–S18, lazy-loaded): `?mix=…`, `?circuit=<id>`, `?item=<id>` or `?mode=log`. No timer. It opens on the drill: its instructions (line breaks kept) or its video, with a switch between the two. A **Spotify** button by the drill's name plays its song in Spotify (`media/spotify.ts`; a plain link in a new tab, which opens the Spotify app on a phone, and the music keeps playing back here); a drill with no song gets **Spotify**, which just opens the app. A drill's song is optional on the add-drill form: a Spotify track, album or playlist link, saved as the plain `open.spotify.com` link, and it travels with share links. Under them: Record or Delay, **Start recording** (or **Start replay**), then ‹ / **Skip** / **✓ Mark completed**. Once the camera starts, the screen takes the room, the drill shrinks under it, and ‹ becomes Pause / Resume; **■ Stop** goes back to the drill. You move on when you tap Mark completed, or **Skip** a drill: a skipped drill isn't logged, counted or rated (skip them all and nothing is logged). A session saves the collections it played (`circuits`). Session done counts drills. Logging picks what you did (no time asked) and saves the same kind of session; time is still stored behind the scenes only so the day counts.
- **Session done** (S18): days trained and minutes in the last 7 days, nothing else. The session goes to `users/{uid}/sessions/{id}` (`SessionDoc`); the client never writes `days/` or `stats` (WS-RANKS jobs do), it just shows the same sum straight away. Below that, "How did it feel?": Easy, Just right or Hard for each drill in the session, saved to `users/{uid}/assessments/{itemId}` as that drill's latest rating. Practice, the library and the circuit drill picker show it with its date ("Hard · Dec 13"), and Practice and the library sort by it and by when (newest added, done recently, done longest ago, hardest, easiest, A to Z) and filter by difficulty (easy, just right, hard, not rated). The card lists only drills that still load as drills, and is left out when there are none.
- **Library** (`/library`, S19): drills and circuits in one list, drills edged in teal and circuits in gold, each with a kind badge. "+ Add drill" and "+ Add circuit", type chips, tag chips (yours and the owner's), and search over titles, tags and owners (`#tag` works). Every row has **Edit**: your own drills open the add form (`/library/add?edit=<id>&back=/library`) and your circuits the circuit editor, both changed in place. Something someone else made (a friend's drill, a coach's starter circuit) can't be changed under them (the rules let only owners write items and circuits), so changing only the tags keeps theirs with your tags on your library entry, and any other change saves your own copy, which takes its place in your library (`features/library/edit.ts`).
- **Circuit editor** (`/circuits/new`, `/circuits/new?edit=<id>`, S21): name, steps from your library, reorder, ±15 s per step (the total is always the sum), and your tags. Published to your studio.
- **Seed:** `scripts/seed/starter.ts` turns the curriculum into starter drills and published starter circuits (one per part, plus the whole curriculum).
- **Smart drills are gone.** The SM-2 queue, ratings, `users/{uid}/drills` (rules now deny it) and `/train/smart` were removed. `SessionKind` still has `smart` so sessions saved with it still parse and count; clients no longer write it (the rules refuse it), and the practice log labels old ones "Smart drills".
- **Tests:** `apps/web/test/train-*.test.ts(x)` (the badge against a fake AudioContext over 60 s, plans, filters, screens), and `e2e/train.spec.ts` (fake client, plus the emulators on free ports, or `PW_TRAIN_STACK_PORT` to pin them). Screenshots: `docs/screens/train/`.

## Ranks and progress (WS-RANKS: S22, S23, S24)

Progress is **days practiced and drills done**; minutes are never shown or ranked. A day counts from the first second of practice (`packages/shared/src/scoring.ts`). Drills are counted from your sessions' `items` (`drillsByDay` in `progress.ts`), per local day. The day documents still keep seconds (capped at 20 minutes a day) for the jobs, but nothing on screen uses them.

- **Day credit** (`services/jobs/src/ranks/`): `ranksOnSession` fires on any write to `users/{uid}/sessions/{id}`. It takes the local day of the session's start in the session's `tz`, falling back to the reminders zone in `private/settings`, then UTC. For the day before and after the write, it re-sums every session on that local day into `days/{yyyy-mm-dd}` (`seconds` capped, `rawSeconds` uncapped), then recomputes `public/stats` (`days28`, `minutes28`), all in one transaction. It never adds to a running total, so retries, edits and deletes all converge on the same documents. A day with no sessions left is deleted.
- **Boards:** `ranksRun` is a private HTTP function for Cloud Scheduler to call hourly. Each run:
  1. Heals days a trigger missed by comparing recent sessions (a collection-group query on `sessions.startedAt`; the index override is in `firestore.indexes.json`) with their day documents.
  2. Refreshes stats whose 4-week window has moved to a new local day.
  3. Writes `leaderboards/global` and `leaderboards/scene:<homeScene>`: the top 100, ordered by days practiced, then name A to Z (minutes don't count). Only people who trained in the window are listed. Scene boards that have no one left are written empty.
- **Friends board:** computed on the client (`leaderboard('friends')` in `fake.ts` and `firestore.ts`). It shows you and your friends from their `public/stats`; friends whose stats are zero are shown as "warming up".
- **Screens** (`apps/web/src/features/ranks/`):
  - **S22 `/ranks`:** Friends, your home scene (DC), Global and Me, with a podium and the list. Friends with nothing logged yet are under "Warming up", without a number. If you're not on a big board, a "You" line shows your own numbers. Nobody is ever called last.
  - **S23 `/ranks/me`:** days this month, drills this month and this week, a Monday-to-Sunday calendar of the last four weeks (shaded by drills: 1–2, 3+), then Recent practice: your last 5 sessions with "See all practice" opening the full log (`/ranks/log`, a month at a time, drills per day). The Train card shows the same days and drills. The mockup's "moves learned" and "social dance" are left out (product rule).
  - **S24 `/share/board?board=friends|scene|global`:** shows the og service's story picture, fetched ahead with `prefetchBoard`. "Story" opens `navigator.share` with the PNG file and copies the link if the browser can't share. "Save image" downloads the picture, and "More…" shares just the link. If the picture can't load, the board is drawn in the page instead.
- **Tests:**
  - `services/jobs/test/ranks.test.ts`: scoring on fixture data, giving exact `days28`/`minutes28` and board order with ties by name, plus 23:59 in three zones.
  - `services/jobs/test/ranks.emu.test.ts` (under `npm run test:emulator`): the trigger on 1-minute, 59-second and over-20-minute days, 23:59 local in New York, Tokyo and Auckland, retries, edits and deletes. Also the fixture board job, a session logged then one `ranksRun` updating the boards (including one whose trigger never ran), scene boards holding only that scene, and old days leaving the window.
  - `apps/web/test/ranks.test.tsx`: the friends and DC boards on the fake client, the calendar, the share fallbacks and the screens.
  - `e2e/ranks.spec.ts`: the three screens with axe, 44 px tap targets and no console errors. Screenshots are in `docs/screens/ranks/`.
- **Deploy:** `firebase deploy --only functions:jobs` ships `ranksOnSession` and `ranksRun`. A Cloud Scheduler job named `ranks-hourly` (`0 * * * *`, POST `https://us-east4-<project>.cloudfunctions.net/ranksRun`) has to be added to `infra/modules/scheduler`, in the same way as `reminders-every-15m`.

## Onboarding, dance card and scan (WS-ONBOARD: S1–S8, S13)

- **Landing `/u/:handle` (S1)** shows the inviter's real sprite in their room, their catchphrase and what's in their studio. "Make my dancer" starts onboarding and remembers the inviter (and `?via=qr` from a scan). A signed-in visitor gets "Add <name> to your world" instead.
- **Onboarding `/start/*`** (`apps/web/src/features/onboarding/`): character (S2) → catchphrase (S3, skippable) → starter studio with one shared item (S4, skippable) → save (S5) → first visit (S6, skippable) → dance card (S8). No choice offers more than 6 options (`ChoiceGroup` throws if one does). The picks live in a localStorage draft (`draft.ts`), so they survive the trip out to an email link.
- **Sign-in** (`auth.ts`, `authFirebase.ts`): an anonymous Firebase account from the first step, linked on save to Google (popup) or an email sign-in link that comes back to `/start/save`. A returning player whose Google account or email already has a dancer is signed in to it. Apple is on the backlog. The fake build (`VITE_DATA=fake`) has no accounts; sign-in succeeds at once.
- **Saving** (`finish.ts`): claims a handle from the name via `POST /handles/claim` (trying `name_NN` when taken), writes the profile, saves the one starter drill (a name and how to do it, a minute long, on the mat), calls `POST /friends` with the inviter, and `POST /places` for a poster scanned before onboarding. Each part is safe to rerun.
- **First visit (S6)** is a tour of the inviter's studio (or Coach Rio's) ending on their drill (or circuit), which opens in WS-STUDIO's content view (S7, `/c/:id`).
- **Dance card (S8)** at `/start/card` and `/share/card`: a QR code drawn as pixel art from the `qrcode` library, holding `profileUrl(PUBLIC_ORIGIN, handle)`. "Share my card" uses `navigator.share` with the og card PNG (prefetched with `prefetchCard`, and only if it really is a PNG), else the link, else copies the link. "Show my QR code full screen" opens "My code".
- **Scan `/scan` (S13)** (`apps/web/src/features/scan/`): the camera reads codes with `BarcodeDetector`, falling back to `@zxing/library`, loaded only when needed. A dance card (`/u/:handle`) befriends when signed in, else opens the landing; an event poster (`/e/code/:code`) goes to WS-SOCIAL's EventAdded (or onboarding first, then the event is added). Without a camera a code, `@handle` or link can be typed.
- **Journey events** go through `src/analytics` as `journey.*` notes (`journey.ts`): link_opened, character_made, account, friend_made, first_visit, first_content, card_shown, share, my_code_shown, scan_received and the skips. First-time ones are sent once per device.
- **Tests:** `apps/web/test/onboard.test.ts` (handles, saving against the fake, scan parsing, QR round trip through zxing, sharing). `e2e/onboard.spec.ts`: J3, axe/tap targets/console on every screen, QR decoded with `jsQR`, and J1 + J2 with two phones against the api and the Auth + Firestore emulators (email-link sign-in through the Auth emulator; the camera decode is simulated). It reuses `e2e/social/stack.ts` on free ports (`PW_ONBOARD_PORT` pins them). Screenshots: `docs/screens/onboard/`.

## The old lesson game

The old game below is still what https://trainwcs.com serves until the move to Firebase Hosting: the committed root `index.html` (one self-contained file, no longer rebuilt) plus `CNAME`, published by `.github/workflows/pages.yml`. Its source was removed from `apps/web` and is in the git history; its curriculum is now seed data in `scripts/seed/`.

### What is in it

Game-first. After you pick Leader or Follower once, the app opens on your current week's **dance game**: a small top-down pixel game (240×160, like a handheld) of one social dance in seven moments. Everything is drawn in code in `src/steps/DanceGame.tsx`.

- Each part's learning objectives, rules, goals and words are behind the ⓘ button in the top bar.
- Part 1 plays the three solo stages and ends there. Part 2 starts with the room full and plays the four partnered stages. Parts 3 to 5 play all seven.
- Each game waits on a different side of the floor (left, top, right, bottom). You ask in Parts 2 and 4; your last partner comes back to ask you in Parts 3 and 5.
- The game plays the three solo stages first, alone in the room (only one couple dancing in the far right slot): Solo Mindfulness (name a feeling), Solo Movement (walk to glowing spots on purpose), Solo Dancing (sink and rise with the beat, or step in place in week 3). You sit on a bench, the screen fades, and the room fills up for the partnered four: Partner Mindfulness (ask or be asked), Partner Movement (walk out, find a slot, take hands), Partner Dancing (the week's moves) and West Coast Swing (stretch away).
- **Below the game** is just the stage on screen: its number in the game, its name and one line. New words are defined inside the game, in a text box, at the moment they come up.
- Every exercise played to the beat shows a **BOOM / TICK** badge in the top corner that lights in time with the music, so it can be played without sound. If the browser's audio is blocked or missing, the beat keeps time on the page's clock instead.
- A **restart** button next to the ☰ menu starts the week's game over.
- The **☰ menu** switches weeks, switches role, and starts over.

The music is synthesised in the browser (a swung 12-bar blues), so there are no audio files and no licensing questions.

An earlier version had a Play tab of tapping and slot-simulator games and a Words tab. They were removed to focus on Learn and are in the git history.

### Code map (in git history)

- `src/content/curriculum.ts`: the curriculum as data. The structure is the doc's; the wording is rewritten for learners.
- `src/content/lesson.ts`: builds a stage's steps. One builder serves all four weeks.
- `src/state/store.tsx`: progress behind a `ProgressStore` interface, saved to localStorage.
- `src/audio/engine.ts`: Web Audio groove with lookahead scheduling.
- `src/steps/`: one component per step type. `src/screens/Runner.tsx` plays a stage's steps in order; `src/screens/Menu.tsx` is the ☰ menu.

### Saved progress, and accounts later

Progress (role, completed stages, chosen words, mute, and the step you are on) is saved in the browser's localStorage, so a refresh returns you to where you were. It stays on that one device and browser. To add accounts, write another `ProgressStore` backed by an API and keyed to a user, and pass it to `<StoreProvider>` in `src/main.tsx`. Screens only talk to the interface. "Start over" in the ☰ menu erases saved progress.

## Research behind the design

Three research passes (West Coast Swing, learning science, learning platforms) shaped these choices:

- **Free retries, no lives, no streaks.** Punishing mechanics and streak pressure push people toward protecting the number. Stars reflect practice done; every stage is open.
- **Recall and spacing.** Quizzes ask for recall, and each week's word quiz pulls in words from earlier weeks. These are the best-supported findings in the learning literature.
- **Look-alike patterns are mixed** in the naming quiz, where interleaving helps most.
- **Naming sensations comes early; cues turn outward later.** Mindfulness stages ask for a feeling word. Dancing stages point at the beat, the partner and the slot.
- **Evidence caveats.** Games-based teaching for dance, external focus and self-controlled practice all have weaker evidence than their reputation. The app follows them because the curriculum does and they cost nothing, not because they are proven.

## Decisions confirmed by the teacher

- The game has leaders initiate movement on **down beats**. Part 2's West Coast Swing Rules say leaders request movement on the **up beat**; which one is meant is still to be settled. Leading and following are introduced at the start of each week's West Coast Swing stage, not as headline rules.
- Patterns are always spelled out: Left Side Pass, Half Whip, Sugar Push, Right Side Pass, Passing Tuck.
- A quad is four steps in two beats, counted "& 1 & 2".
- Stepping right opens the slot on the leader's left (left side pass), and the reverse.
- Each week has its own follower game wording, and the doc's phrasing was rewritten throughout to speak to the learner.

## Not done yet

Real-phone testing (iOS silent switch), voice prompts, accessibility review, offline install, and any real video of dancers.

## Analytics and replays

Every player action (a game button, a key, a click on the page) sends one event with the whole state of the
site: saved progress, the open screen and pop-ups, and the game (stage, text, menu, where you and your partner stand).
Free text the player types is never recorded. The code is in `src/analytics/`: `analytics.ts` is the framework, `setup.ts` turns it on.

- Events are kept in the browser (the last 2,000). From the browser console, `__eightbitwcs.download()` saves them
  as a JSON file and `__eightbitwcs.snapshot()` shows the state right now.
- Only the journey funnel and the feedback answer leave the phone (see "Analytics and feedback" below).
- The feedback email includes the session ID, so a report can be matched to its events.

To replay a journey from a log (needs Playwright with Chromium, and the site served, e.g. on port 4180):

```bash
npm run replay -- events.json --session SESSION_ID --shots replay-shots --strict
```

The replay loads the player's saved progress, screen size and shuffle seed, then presses what they pressed, on
the same beat of the music while it plays. Before each action it compares the live state with the player's and
lists any drift; `--strict` exits with 1 if the journey went another way, so a recorded journey works as a test.

## World map (WS-MAP: S10, S11)

`/map` is a Mario-world style map on a canvas; `/map/search` flies it to anyone in your world. Both screens are lazy chunks.

- **Renderer** (`apps/web/src/pixel/MapRenderer.tsx`, `MapRendererEngine.ts`, `MapRendererScene.ts`): the static world (island, trees, roads, pins, the Metro's rails, fog over locked regions) is drawn once at world scale, then blitted at a whole number of device pixels per world pixel with smoothing off, so the pixel art stays crisp at every DPR and zoom (0.5×, 1×, 2×, 3×). Sprites come from `spritePixels`/`walkFrames` as cached bitmaps. Each layer is drawn offscreen and shown through a `bitmaprenderer` canvas, which costs the compositor nothing between redraws. Drag pans, pinch or wheel zooms in whole steps, "Me" recentres. `requestAnimationFrame` runs only while something moves and stops while the page is hidden. Wanderers (up to 30 friends) step along the roads at 12.5 fps and are only drawn on screen. A visually hidden list of pins as buttons mirrors the canvas for screen readers and keyboards (a focused one becomes visible; Enter selects). The top canvas carries `data-camera-x`, `data-camera-y` and `data-zoom`; `window.__map8bit` exposes the frame counter and wanderer positions for tests.
- **Layout** (`apps/web/src/features/map/layout.ts`, pure): home at the centre, the Metro in a reserved cell, everyone else on a seeded grid in rings: each node takes the free cell of the innermost ring with room whose hash with its id is smallest. `world()` lists nodes in the order they joined your world (friendship and place dates), so a new friend never moves anyone. Roads are a minimum spanning tree (Manhattan length, friendships at half cost) plus a few short friend links; "Walk there" follows the shortest road route. Other scenes and "More regions" sit under fog east of the island, by rail from the Metro.
- **Data.** `GET /world` (`services/api/src/routes/world.ts`) returns the friendships among you and your friends, leaving out anyone you blocked or who blocked you. The Firestore client's `world()` takes its roads from it (falling back to roads from you if the api is unreachable). Coaches are `coach === true` on the user document, which only admins set: the rules (WS-MAP block) deny creating a profile with it and adding, changing or removing it, and keep it through an owner's updates.
- **Synthetic world.** With the fake client, `/map?synthetic=300` (and `/map/search?synthetic=300`) shows a seeded 300-node world for performance work.
- **Tests.** `apps/web/test/map-layout.test.ts` (property tests: same world, same positions; adding a friend moves nobody; no shared cells; roads connect everyone; fuzzy search), `services/api/test/world.emu.test.ts`, the coach rules in `firebase/test/rules.test.ts`, and `e2e/map.spec.ts` (300 nodes and 30 wanderers under 4× CPU throttling: p95 frame time under 20 ms; no rAF ticks or moves while hidden; search centres the camera; axe; walking; screenshots in `docs/screens/map/`). Set `PW_PORT` to run the e2e on another port.

## WS-TIDY (Wave 3)

- **Starter content.** `POST /me/starter` (`services/api/src/routes/starter.ts`) adds the starter drills and circuits (`STARTER` in `packages/shared/src/starter.ts`, built from `scripts/seed/curriculum.ts`) to a new player's library, once (marker `users/{uid}/private/starter`). Onboarding calls it through `DataClient.addStarter()` after the profile is saved. The fake client's `SEED` has the starter content. Rules: the `// ---- WS-TIDY ----` block lets anyone signed in read and keep the starter circuits.
- **Dance-card nudge.** Home shows "Your dance card is ready" once after sign-up until the card is opened, shared or dismissed (`features/home/cardNudge.ts`).
- **Tidying.** `eventTime` and `geo` live in `packages/shared` (one copy); the `DayDoc.rawSeconds` comment is fixed; the e2e stacks pick free ports (pin with `PW_SOCIAL_PORT`, `PW_TRAIN_STACK_PORT`, `PW_ONBOARD_PORT`); the content view shows its title once; share images draw pixel-font digits in Figtree ("Head Digits"), like the web app.
- **Tests:** `apps/web/test/tidy.test.tsx`, `packages/shared/test/{starter,eventTime,scoring}.test.ts`, `services/api/test/starter.emu.test.ts`, `firebase/test/tidy.rules.test.ts`, `services/og/test/units.test.ts`, `e2e/tidy.spec.ts`. Screenshots: `docs/screens/tidy/`, and the regenerated `docs/screens/og/`.

## Analytics and feedback (WS-ANALYTICS)

**Journey funnel.** link opened → character made → account → first visit → first share → first scan (given or
received) → day-2 return → day-7 return, each sent at most once per user, with an `entry` dimension (`friend` link,
event `poster`, or `direct`, from the first path the phone opened).

- `apps/web/src/analytics/funnel.ts` listens to WS-ONBOARD's `journey.*` notes and turns the funnel ones into
  collector events, so no screen records anything twice. It adds the entry route, `first_scan {side: given}` (a QR
  friendship this phone didn't scan) and the day-2/day-7 returns, checked on app open from `users/{uid}.createdAt`.
- `collect.ts` keeps an outbox in localStorage and POSTs batches of up to 50 to `VITE_ANALYTICS_URL` (default
  same-origin `/api/analytics`) with the user's ID token. Before sign-in, events wait and belong to the first user
  (the anonymous one onboarding makes, which keeps its uid when linked). Only Firestore builds send; in the fake build
  `__eightbitwcs.outbox()` shows what would go.
- Privacy: the user is their uid only. No email, coordinates or free text (the feedback note is the one exception,
  280 characters, with emails and coordinates taken out).

**Collector.** `POST /analytics {events: [...]}` in `services/api` (`src/routes/analytics*.ts`): Firebase ID token
required (anonymous users count), rate-limited, zod-validated (an allowlist of names, strict props per event, at most
50 a batch). Each name is written once per user (ledger in `users/{uid}/private/analytics`, api-only). Rows go to an
`EventSink`: BigQuery `analytics.events` via insertAll in production, an in-memory sink with the emulator or
`ANALYTICS_SINK=memory`. Terraform: `infra/modules/analytics` (dataset, day-partitioned table, `dataEditor` for the
api service account on that dataset only).

**Funnel query.** `infra/analytics/funnel.sql` counts distinct users reaching each step in order, by entry route:

```bash
bq query --use_legacy_sql=false --project_id=claude-code-484803 < infra/analytics/funnel.sql
```

The same logic is `services/api/src/routes/analyticsFunnel.ts`; `services/api/test/analytics-funnel.test.ts` runs the
SQL file itself on SQLite (`node:sqlite`) and checks both agree on fixtures.

**Feedback prompt.** "How's WCS Trainer feeling?" on session done (S18) from the 3rd finished training session: four
choices, an optional note, "Not now". Answered or dismissed, it never shows again (`users/{uid}/private/feedback`,
rules keep `closed` once set). The answer is sent as one `feedback` event.

Tests: `npm test` (collector, funnel SQL vs TS, client outbox, prompt), `npm run test:emulator` (rules, ledger), and
`e2e/analytics.spec.ts` (a scripted J1 against the api's memory sink, read from the test stack's `GET /__analytics`;
the prompt after the 3rd session, answered and dismissed). Screenshots: `docs/screens/analytics/`.

### Activity: how the app is used

Repeating product events, beside the once-per-user funnel. `apps/web/src/analytics/activity.ts` records them and
`track()` is called from where they happen: `app_open` (installed, signed in), `screen` (a fixed name per route, never a
path, since paths hold ids), `practice_start` (drills, circuits, seconds), `session_done` (kind, seconds, drills),
`drill_rated` (drill id, rating), `drill_saved` (provider, edit), `circuit_saved` (steps, published, edit),
`friend_added` (via) and `share` (what kind of link). The names are in `activityNames.ts`, matched by
`services/api/src/routes/activityEvents.ts` (strict props, no free text; a test checks the lists agree).

`POST /analytics/activity {events: [...]}` (ID token, rate-limited, at most 50 a batch) streams rows into BigQuery
`analytics.activity` with an insertId per event, so a re-sent batch isn't counted twice. Firestore builds only; the fake
build and replays never send.

**Kept cheap.** At this app's size it costs cents a month, and most of it is free tier:
- The phone batches: every 30 s, at 50 events, and when the app is hidden (keepalive fetch). The same screen twice in a
  row counts once, and a phone sends at most 400 events a day.
- Streaming inserts cost $0.01 per 200 MB, each row billed as at least 1 KB: about 5 cents per million events.
- The table is partitioned by day and clustered by name and uid, with `require_partition_filter`, so a query must name
  the days it reads. Days older than 400 expire (`activity_expiration_days`), which keeps storage inside the free 10 GB.
- The dashboard views read only the last 90 days: a few MB a refresh against 1 TB of free queries a month. They are
  Terraform (`google_bigquery_table.views` in `infra/modules/analytics`), one query per file in
  `infra/modules/analytics/views/`: `v_daily_active`, `v_practice`, `v_drill_ratings`, `v_making`, `v_screens`,
  `v_retention`. Add a file there and the next deploy creates the view.

In Looker Studio (free), add each `v_*` view as a BigQuery data source, with data freshness at 12 hours.

The replay log (Analytics and replays, above) stays on the phone: it holds the whole app state, which is too much to send and too personal.

## Launch hardening (WS-LAUNCH)

- **Blocking** (`apps/web/src/features/block/`, `services/api/src/routes/blocks.ts`): "Block" on a person's studio and in Find others (nearby), with a short sheet that says what happens. Blocks live at `users/{uid}/blocks/{otherUid}` (owner reads, the api writes). A blocked person's studio, sprite, items and feed posts are hidden everywhere (`useBlocked()`), and the api refuses friending and pokes either way. `/settings/blocked` lists them with Unblock. Reporting a person with "block" set also blocks them.
- **Moderation** (`/admin/reports`, `services/api/src/routes/admin.ts`): only for an account with the custom claim `admin: true` (set it with the Admin SDK: `getAuth().setCustomUserClaims(uid, { admin: true })`; the person signs in again to pick it up). The api checks the claim on every `/admin/*` call and the rules let only admins read `reports`, `reportsResolved` and `hiddenContent`. "Dismiss" closes a report; "Hide it" (items and circuits) moves the content to `hiddenContent/{id}`. Both move the report to `reportsResolved/{id}`. With the fake build, `localStorage['8bit.fakeAdmin'] = '1'` makes you a moderator.
- **Bug reports** (Settings › Report a bug, `/settings/bug`, `features/bugs/`; also a link on the error screen): the person writes what happened, and sees in full what the app attaches before sending: the build id, the last ten screens (paths with ids and handles replaced by `:id`), up to five errors from this visit, the user agent and the screen size. `POST /bugs` (strict rate limit) stores it in `bugReports/{id}`; moderators read and close (delete) them at `/admin/bugs`. Deleting the account deletes that person's reports.
- **Privacy and terms** (`/privacy`, `/terms`): plain-words stand-ins until a lawyer reviews them (a banner says so): no exact coordinates, the 3-hour nearby area, what's public, pseudonymous analytics, deleting your account. Linked from the onboarding save step, Home and `/settings`.
- **Delete my account** (`/settings/delete`, `DELETE /account`): removes the profile and its subcollections, items, circuits, friendships, old pokes, nearby, the handle, share ids and the Auth user, then signs out.
- **Share ids** (`POST /share/ids`): the friends board picture is at `/img/board/friends-<opaque id>.png`, and studio pictures are by handle, so no og image URL contains a uid. og reads `shareIds/{id}` (the rules deny clients; og uses the Admin SDK).
- **Rate limits**: every signed-in route has the per-uid bucket; reports, blocks, account deletion and admin actions share a stricter one (10, then 1 per 30 s); `/u/:handle` is limited per IP. Tested in `services/api/test/launch.test.ts`.
- **App Check**: with `REQUIRE_APP_CHECK=true` the api refuses any request without a valid `X-Firebase-AppCheck` token (401), except `/healthz` and `/openapi.json`. The web app sends one when `VITE_RECAPTCHA_ENTERPRISE_SITE_KEY` is set (not with the emulators). Turn on enforcement only after the site key is live.
- **Event posters**: `npm run posters -- --out dist/posters [--source firestore] [--only ev_bop] [--origin https://trainwcs.com]` writes a printable Letter PDF per event (name, when, a sprite, a large QR to `/e/code/<CODE>`, the code). `scripts/posters/posters.test.ts` decodes the QR with jsQR.
- **Lighthouse**: `npm run build && npm run lighthouse` runs Lighthouse 11 (mobile) on `/`, `/map` and `/train` against `vite preview` and fails under 80 performance or 95 accessibility (`LH_PAGES`, `LH_PORT`, `LH_RUNS`, `CHROME_PATH`). To keep the first paint fast, `index.html` has an inline boot frame and the built CSS loads without blocking (`asyncCss` in `vite.config.ts`; `main.tsx` renders once the sheets are in).
- **Opening in under a second** (`e2e/load.spec.ts`, real Firestore build on the emulators, CPU slowed 4x): a reopened app shows your Train screen without waiting for the network. `app/persist.ts` keeps your own screens' data (`me`, library, stats, ratings, settings, friends, and the drills and circuits they use) in localStorage and puts it back into the query cache before the first render, marked as old so every query refetches straight away. It is tied to your uid and dropped once Firebase Auth reports another account or none, and after two weeks. Auth starts without the popup resolver (`data/firebase.ts`), so the app no longer loads Google's sign-in script and iframe on every start; Google sign-in passes it itself. Measured: reopened 1.15–1.27 s → 0.43–0.6 s to a usable Train screen; a new visitor sees the welcome in about 0.5 s. `LOAD_DEBUG=1` prints the first-visit timeline, request by request.
- **Load runs** (opt-in): `npm run load:jobs` starts the Firestore emulator and runs reminders over 10,000 people (must finish under 5 minutes) and `ranksRun` over 10,000 (under 2 minutes). Timings go to `services/jobs/load/results.json`.
- **Checks**: `npm audit` has no high or critical issues (`tar` and `workbox-build`'s `glob` are pinned with `overrides`; the remaining moderates are inside `firebase-tools`, a dev tool). gitleaks finds nothing.
- **Tests**: `services/api/test/launch.test.ts` and `launch.emu.test.ts`, `services/api/test/launch-web.emu.test.ts` (the Firestore web client), `firebase/test/launch.rules.test.ts`, `apps/web/test/launch.test.tsx`, and `e2e/launch.spec.ts` (axe, tap targets, console; screenshots in `docs/screens/launch/`).
