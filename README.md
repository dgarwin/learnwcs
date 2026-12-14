# 8 Bit WCS: learn West Coast Swing on your phone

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

- **Data.** Screens use the hooks in `apps/web/src/data/hooks.ts`, which wrap the `DataClient` with TanStack Query. `VITE_DATA=fake|firestore` picks the client; only the in-memory fake (the seed world from `packages/shared`) exists so far, so both use it.
- **Layout.** `src/app/` has the routes (every route in `TECH_DESIGN.md` section 5), layouts, tab bar and error pages; `src/features/<area>/` has one screen per route; design tokens are in `src/styles/tokens.css`. Fonts (Pixelify Sans, Figtree) are self-hosted from `@fontsource`.
- **E2E.** `npm run e2e` checks that each route returns 200 and renders its `screen-*` test id with zero console errors and 44×44 tap targets, and saves a screenshot to `e2e/screenshots/` (gitignored). It needs Chromium for `@playwright/test` 1.63.0 (`npx playwright install chromium` once, if your machine doesn't have it).
- **CI.** `.github/workflows/ci.yml` runs all of the above on every push and pull request.

## Media

Items are links, not uploads (YouTube, Spotify, Apple Music, Instagram, any page).

- **`POST /unfurl`** (`services/api/src/unfurl/`) turns a link into the shared `UnfurlResult`: oEmbed for YouTube (videos and shorts, embedded from `youtube-nocookie.com`) and Spotify (track, album, playlist, episode), Open Graph for Apple Music, Instagram (link out only, "Instagram post" when the page is behind a login wall) and any other page (`og:title`, then `<title>`, then the hostname). Results are cached in `unfurlCache/{sha256(url)}` for 7 days, keyed after stripping `utm_*`, `si`, `fbclid` and similar.
- **SSRF guard.** Every outbound fetch is http(s) on port 80/443 only, refuses localhost, private, link-local, CGNAT, IPv6 loopback/ULA/link-local and IPv4-mapped addresses in any encoding, resolves DNS and checks every address, follows at most 5 redirects by hand (re-checking each hop), caps bodies at 2 MB and times out after 5 s. In production the socket's own DNS lookup is pinned to vetted addresses (`createPinnedFetch`), so DNS rebinding can't slip through.
- **Player.** `apps/web/src/media/`: `<MediaPlayer item />` (sandboxed, lazy iframes for YouTube, Spotify and Apple Music; a link-out card for Instagram; text for notes and drills) and `<PracticeTrack bpm />` (the synthesised groove at 80–120 BPM). `/dev/media` shows one of each.
- **Tests.** `services/api/test/unfurl/` runs on recorded fixtures with a mock fetch and DNS, no network. `e2e/media.spec.ts` intercepts the embed hosts with `page.route` and serves a stub page, so it passes with the network blocked.

## The old lesson game

The old game below is still what https://8bitwcs.com serves until the move to Firebase Hosting: the committed root `index.html` (one self-contained file, no longer rebuilt) plus `CNAME`, published by `.github/workflows/pages.yml`. Its source was removed from `apps/web` and is in the git history; its curriculum is now seed data in `scripts/seed/`.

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
site: saved progress, the open screen and pop-ups, the game (stage, text, menu, where you and your partner stand),
and the sound (is it playing, which beat, and the browser's audio state). Free text the player types is never
recorded. The code is in `src/analytics/`: `analytics.ts` is the framework, `setup.ts` turns it on.

- Events are kept in the browser (the last 2,000). From the browser console, `__eightbitwcs.download()` saves them
  as a JSON file and `__eightbitwcs.snapshot()` shows the state right now.
- To also send them to a collector, build with `VITE_ANALYTICS_URL=https://…`. Events are POSTed as JSON arrays.
- The feedback email includes the session ID, so a report can be matched to its events.

To replay a journey from a log (needs Playwright with Chromium, and the site served, e.g. on port 4180):

```bash
npm run replay -- events.json --session SESSION_ID --shots replay-shots --strict
```

The replay loads the player's saved progress, screen size and shuffle seed, then presses what they pressed, on
the same beat of the music while it plays. Before each action it compares the live state with the player's and
lists any drift; `--strict` exits with 1 if the journey went another way, so a recorded journey works as a test.
