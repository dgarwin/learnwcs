# Plan: 8 Bit WCS becomes a dance-scene life-sim

## The idea in one paragraph

An original, cozy, top-down pixel game set in the real world of West Coast Swing. You start in a hometown loosely based on the DC metro scene, walk around, go to the weekly local dance, meet people and play dance mini-games when you choose to (no random challenges). The core mechanic is **making friends in real life**: everyone has a QR "dance card", and scanning a real person adds them to your town, where they say their silly catchphrase. Friends' houses are where you practice. When you open the game you see who in your circle is at a real dance tonight, or "dancing from home" in the in-game hall. Over time you earn money, buy clothes and private lessons, travel by train or plane to new regions, and attend seasonal events that follow the real calendar.

## Who it's for

We build first for the **social butterfly** (makes friends IRL). Every other player type should be able to progress mostly through its own favourite activity:

- **Student:** coaching and practice cards
- **Seasonal fan:** real-calendar events and regions
- **Decorator:** outfits, home and, later, a studio
- **Competitor:** routines, placements, trophy shelf
- **Collector:** event stamps, outfits, regions

## Decisions so far

- **Original game in the cozy life-sim / top-down adventure genre.** No copied names, characters or art from existing games.
- **Stays a web app first.** A QR code is a plain link, so a scanned friend is playing in seconds with no download. It will be an installable PWA, then wrapped with Capacitor for Google Play, and later the App Store.
- **Real backend on GCP:** Firebase Auth, Firestore, and Cloud Run only if we need custom server code.
- **Friction to get your own dance card:** a few minutes of play (make a character and do one dance) before you have a QR code to share.
- **Location only while the app is open,** and only shared with friends, only during an event.
- **Practice cards:** each card has "Coach me now" and "I already did this". Both give the same reward.
- **Existing curriculum is kept** and becomes the coaches' private lessons.

## Open questions (need your call)

1. **Real people.** Ask Anthony, Jeselle and the townspeople first? Use lightly changed names (e.g. Coach Anton, Coach Jess)?
2. **Real events and venues.** Use real names (Boogie in Bethesda, SwingleBell, Santa Swing) with organizers' OK, or fictional stand-ins?
3. **Name of the game.** Keep "8 Bit WCS"?
4. **The current lesson game.** Retire it now, or keep it reachable from the menu until the coaches' lessons replace it?
5. **Pokes.** In-app only at first, or real push notifications (needs the PWA to be installed on iPhone)?

## Phases

Each phase ends with something you can play. I stop after each one for your feedback before starting the next.

### Phase 1: Walk around the hometown (no server)
A small top-down hometown: your home, two coaches' houses, a friend's house (locked), the dance hall, a park and a Metro station (locked). Touch controls (d-pad and A button) plus keyboard. You can enter the dance hall. Reuses the current pixel drawing style and the synthesized music.
**Check-in:** does the town feel right in size, look and movement?

### Phase 2: Character creation and the first dance
Make a sprite (role, hair, outfit colours). Walk to the hall and do your first dance: a rhythm mini-game reworked from today's Partner Dancing stage. The reward is your dance card (QR code, still local only).
**Check-in:** is the intro short enough, and is the friction right?

### Phase 3: Accounts and real friends
Set up the GCP/Firebase project: anonymous sign-in, upgradeable to Google/Apple/email so progress isn't lost. Firestore holds profiles, friendships and catchphrases, with security rules. Scanning a QR link adds the friendship on both sides, and a brand-new player is taken straight into Phase 2's intro.
**Check-in:** try it with a real second phone.

### Phase 4: Friends live in your town
Scanned friends appear as townspeople and say their catchphrase. Your first friend's house unlocks: that's where you practice. You can edit your own catchphrase.
**Check-in:** does seeing friends in town feel rewarding?

### Phase 5: Dance night (the "open the app" payoff)
The hall mirrors the real weekly dance. You can check in with "I'm at the dance" (confirmed by location while the app is open), or join "dancing from home" and play a practice mini-game. On open, the game shows which friends are there tonight and how. You can poke friends with "Come to the dance!" Ask-to-dance mini-game in the hall.
**Check-in:** test on a real dance night.

### Phase 6: Practice cards and coaching
Practice cards at a friend's house and from the coaches, each with Coach me now / I already did this. Coaching uses the music and beat badge. The current curriculum becomes the coaches' lessons.

### Phase 7: Money and the shop
Earn money at dances, from practice and, later, competitions. Spend it on clothes and private lessons.

### Phase 8: Calendar, travel and regions
A real event calendar. Buy a train or plane ticket to a new region. Seasonal events open on their real dates, and region by where you are in the real world (e.g. a December event that differs between the US and elsewhere).

### Later
Competitions and awards with a trophy shelf, choreographing routines with your sprite, your own studio and home decorating, DJ mini-game, store releases.
