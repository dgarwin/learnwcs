# Gate 2: features

**Result: PASS on everything that can run here.** A few items are blocked on the user (listed at the end), and one legibility issue needs the user's call.

- **Commit:** `bf1ebd7` on `claude/keen-franklin-ayyluw`.
- **Where:** a fresh clone, with every suite run one after another so nothing competed for ports.
- **Agent reports:** the main session reran everything here, so these results don't depend on them.

## The done chain, from a fresh clone
| Step | Result |
|---|---|
| `npm ci` | exit 0 |
| `npm run lint` | exit 0, no warnings |
| `npm run typecheck` | exit 0 |
| `npm test` | 643 passed, 68 skipped (the emulator suites run below) |
| `npm run build` | exit 0 |
| `npm run size` | first-load JS **177.2 kB gz** (budget 250) |
| `npm run e2e` | **105 passed**, 0 failed (1.9 min) |
| `npm run test:emulator` | rules 77, api 258 (97.5 % lines), jobs 82, og 48: all pass |

## Independent probes (written by the main session, not the agents)
**`docs/gates/wave-2/g2-logic-probe.ts`: ALL PASS**
- **SM-2:** over 10,000 seeded random histories (0–30 ratings, rated from a day early to 19 days late):
  - the next due date always orders Easy ≥ Just right ≥ Hard;
  - ease never drops below 1.3;
  - Hard never schedules more than 1 day out.
- **Due queue:** a 1-minute budget with 5-minute drills still gives a drill. A 15-minute budget fits the budget, soonest due first.
- **Day credit:**
  - 60 s counts and 59 s doesn't;
  - two 15-minute sessions are credited as 20 minutes;
  - 23:59 local time lands on that local day in New York, Tokyo and Auckland.
- **Board order:** days, then minutes, then name: `Bo, Cy, Amy, Zed`.
- **Reminders:** an hourly fake clock over 60 days with no app opens sends on days 1, 3, 7, 15 and 31, then never again.

**Rules regression:** the Gate 1 rules probe (`docs/gates/wave-1/g1-rules-probe.mjs`), rerun against the merged rules: 25/25.
- Sessions and drills are writable by their owner only.
- `days`, `public/stats` and `leaderboards` can't be written by clients.

**Copy scan:** a grep of `apps/web/src` and `services/jobs/src` for streaks, "missed", "you haven't", "moves learned" and "last place" finds only comments and the error page's "Oops, a missed step". No guilt-tripping copy ships.

## Gate 2 checklist
| Check | Status | Evidence |
|---|---|---|
| J1 from a friend's link | PASS | `e2e/onboard.spec.ts` on the real api and the Auth and Firestore emulators: 12 taps (limit 25), about 10 s (limit 2 min), the friendship read back from both sides, A's card QR decoded with jsQR to A's `/u/` URL |
| J2 from an event poster | PASS | `e2e/onboard.spec.ts` (stubbed camera, real decode path) and `e2e/social.spec.ts` S14: the place is saved, then shown on the map and found by search |
| J3 onboarding skips, at most 6 choices | PASS | `e2e/onboard.spec.ts` counts choices per step; only character and sign-in have no skip |
| J5 coming back | PASS | `services/api/test/web-client.emu.test.ts`: B's new items appear in A's `sinceLastTime()` on Firestore. `router.test.tsx`: Home shows "Since last time" with exactly three choices |
| J6 content and circuits | PASS | `e2e/train.spec.ts` (circuit total = sum of steps = 285 s, saved by the other user), `e2e/studio.spec.ts` (YouTube link with tags) |
| SM-2 properties | PASS | `packages/shared/test/sm2-gate2.test.ts` plus the independent probe |
| Due queue, fake clock | PASS | `sm2-gate2.test.ts`, `apps/web/test/train-plan.test.ts`, the probe |
| Day credit: 1 min, 20 min cap, 23:59 in 3 timezones | PASS | `services/jobs/test/ranks.emu.test.ts` (the real trigger), the probe |
| Beat badge within 30 ms over 60 s; page clock when audio is blocked | PASS | `apps/web/test/train-beat.test.ts` (fake AudioContext with 0.15 % drift). A **[device]** check on a phone with the screen locked is still to do |
| Scoring fixture, exact `days28`/`minutes28`/order | PASS | `services/jobs/test/ranks.test.ts`, the probe |
| Friends board has only friends; DC board only `homeScene: dc` | PASS | `apps/web/test/ranks.test.tsx`, `ranks.emu.test.ts`, `e2e/ranks.spec.ts` |
| Boards update within one scheduled run | PASS | `ranks.emu.test.ts` calls the real `ranksRun` once. The **Cloud Scheduler job `ranks-hourly`** was added in `infra/modules/scheduler` (starts paused) |
| Map: 300 nodes and 30 wanderers, p95 < 20 ms at 4× throttle | PASS | `e2e/map*.spec.ts`. A [device] check on a mid-range Android is still to do |
| Map layout determinism; search centres the camera | PASS | map unit tests and e2e |
| Nearby visible only while both share; 3 h TTL | PASS | `e2e/social.spec.ts`, two phones |
| No `lat`/`lng` stored | PASS | `e2e/social.spec.ts` scans every Firestore document |
| Check-in geofence and hours; second poke the same day gives 429 | PASS | `e2e/social.spec.ts`, api tests |
| Reminders on days 1/3/7/15/31, then stop; an app open resets the schedule | PASS | jobs tests and the probe |
| Every new screen: axe serious/critical = 0, 44×44 tap targets, 0 console errors | PASS | each workstream's e2e spec |

## For the user to review
- **Screens:** a review sheet per flow, built from `docs/screens/**` by `contact-sheet.mjs`:
  - `sheet-onboard.png`
  - `sheet-studio.png`
  - `sheet-map.png`
  - `sheet-social.png`
  - `sheet-train.png`
  - `sheet-ranks.png`
  - `sheet-reminders.png`
- **Legibility, needs a decision:** in the pixel heading font (Pixelify Sans), "5" looks like "S" at every weight. See `font-digits.png`: "Start 5 minutes", "58 min" and "5 days" read as "S". Numbers are the whole progress story, so the recommendation is to draw digits in headings with the body font (Figtree) through a `unicode-range` face and keep the pixel letters. The mockups use the same font, so this waits for the user's call.
- **Mockup copy overruled by product rules:**
  - S18 drops "Your dancer learned a new move" and "You passed Priya";
  - S23 drops "moves learned".
- **S5:** has a "Your dancer name" field (needed for the handle) that the mockup doesn't show.

## Decisions taken as coordinator
- The event page's pixel room shows the event's items as tappable hotspots again (lost in the STUDIO/SOCIAL merge; fixed in `88f7dcc`).
- `features/social/Scan.tsx` is removed. `/scan` is WS-ONBOARD's `features/scan/Scan.tsx`.
- The `ranks-hourly` scheduler job is added, paused like `reminders-every-15m`.

## Carried to Wave 3
- **TRAIN asked for `addToSmartDrills(itemId)`:** any library item (not just drills) or a whole circuit would join the smart queue. This is a small additive DataClient change.
- **Starter content for new players:** the starter drills and circuits exist (coach-owned), but nothing adds them to a new player's library at sign-up.
- **After the video in the first-visit tour,** Back goes to the inviter's studio, not the dance card. Consider a "Your dance card is ready" nudge on Home.
- **The `DayDoc.rawSeconds` comment** says it feeds `minutes28`, but `stats28` uses credited seconds (which is right). Fix the comment.
- **E2e stacks use fixed default ports** (`e2e/social/stack.ts`). Pick free ports so parallel runs don't collide.
- **Still open from Gate 1:**
  - move SOCIAL's `eventTime`/`geo` into shared;
  - og images addressed by uid (privacy);
  - type guards in `validUser`;
  - `npm audit` moderates from workbox-build;
  - `MediaPlayer` shows the title twice.

## Blocked on the user
- `terraform apply`, the GitHub repo vars (`VITE_FIREBASE_*`), DNS.
- **[device] checks:**
  - push;
  - link previews in iMessage and Instagram;
  - playback;
  - the beat badge with the screen locked;
  - map fps on a mid-range Android.
