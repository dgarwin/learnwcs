# Plan: WCS Trainer becomes a social dance-training game

## In one paragraph

WCS Trainer is a cozy, original pixel game for the West Coast Swing community. You have a sprite, a catchphrase and a small dance studio, and you fill the studio with things worth sharing: a video, a song, a playlist, a few words. You add people and dance events to your world by scanning their QR codes, in person or from a post on social media. Everything you unlock becomes material for training: you build circuits from your own and other people's content, and pick drills and circuits to practice for as long as you like. A minute of drills a day is the gentle goal, and your sprite shows off what you've practised. Progress shows up on leaderboards that are made to be screenshotted and shared.

## Who we build for first

The **social butterfly**, someone who enjoys meeting people in the scene. The game spreads because using it means swapping QR codes with real people. Students, seasonal fans and decorators are served along the way. Competitors come after V1.

## The five core mechanics (V1)

1. **Scan** people's and events' QR codes to add them to your world.
2. **View** what people and events share: video, song, playlist, text.
3. **Train** with drills and circuits built from your own content and other people's.
4. **Compare** progress on friend, local, global and personal leaderboards, all easy to share.
5. **Get reminded** to train, gently, with reminders that back off.

## User journeys

### J1. Discovery from a social post
1. Maya posts her **share card** on Instagram: an image of her sprite in her studio, her catchphrase and a QR code / short link.
2. Sam taps the link (or scans it). The web app opens straight away, with no install or sign-up wall, and shows Maya's sprite saying her catchphrase and a peek at her studio.
3. "Add Maya to your world" asks Sam to make a character first. That's the deliberate friction: about two minutes.
4. Sam makes an account (Google or email link), and the friendship is created on both sides. Sam starts with one friend and one piece of content: Maya's.

### J2. Discovery at a real dance
1. At Bop Night (our stand-in for the local weekly dance), a QR code is posted by the door or the DJ booth.
2. Scanning it adds the **event** to your world. It appears as a building you can walk into, with its own space and nugget (e.g. a welcome video, the night's theme song, a note from the organizers).
3. A new player follows the J1 flow: make a character first, then the event is added.
4. Scanning is also the natural moment to swap codes with people you meet that night.

### J3. First-time setup (kept short to avoid decision fatigue)
1. **Character:** role (lead/follow/both), plus 3–4 choices like skin tone, hair, outfit colour. More unlocks later.
2. **Catchphrase:** one line, with a few silly presets to pick from.
3. **Studio:** pick one of 3 starter rooms. Add **one** thing to share: a favourite dance video, a song or a short note. All optional and skippable.
4. **First visit:** you're taken to the studio of the person who brought you in (the friend from J1, or the event from J2), or to a starter studio if you came in some other way. A short tutorial shows how to open each kind of content: a drill, a video, a song, a note. Nothing has to be done. The first achievement is for that first visit, not for training.
5. **Share prompt:** "Your dance card is ready", with a share card image plus link, and your QR code shown full-screen for in-person scanning.

### J4. Sharing (any time)
- **In person:** open the app and show your QR code. The other person scans it with their phone camera.
- **Online:** share your dance card, your studio, a training circuit or a leaderboard as an image plus a link, using the phone's native share sheet.
- Every shared link lands on J1.

### J5. Coming back (2nd … Nth open)
The home screen shows your sprite dancing happily in your studio and asks one question, "What do you feel like doing?", with three equal choices:
1. **Do drills:** a suggestion, never a task. Pick a few drills or circuits you like and how long each runs, one minute by default.
2. **Find others:** who's new in your world, what people added, events you've unlocked, and **who's nearby** (see below).
3. **Enhance your world:** tweak your character or studio, add something to share, build a circuit.

A small "since last time" strip sits above the choices: new friends, new content, "you passed Maya this week". Nothing on this screen nags.

**Nearby at a dance or event.** When you're at a dance and the app is open, you can turn on **"Share my studio nearby"**. Other players near the same spot who have it on can see each other's sprites and visit each other's studios, and then add each other with one tap and no QR code needed. It's opt-in each time, uses location only while the app is open, turns itself off when you leave or after a few hours, and shows people as "nearby", never an exact location.

### J6. Creating training
1. **Library:** everything you've unlocked from people and events, which you can tag and organise (e.g. "triples", "styling", "musicality").
2. **Circuits:** chain items in order (e.g. warm-up video → drill text → song to practice on), each with a suggested duration. You can use your own content, other people's or both.
3. **Publish** a circuit to your studio so others can unlock it. This is how coaches and friends make instructional series.

### J7. Lapsed player
Reminders use exponential backoff: if you don't respond or open the app, the gap doubles (e.g. 1, 2, 4, 8, 16 days), then they stop entirely. Opening the app resets the schedule. Channels are push in V1, with email and SMS on the backlog. All are opt-in, and you choose your own times.

## Daily rhythm (inspiring, not guilt)

- **Gentle goal:** a minute of drills a day, if you want it. It counts in any mode: drills and circuits you pick, or logging practice you did in real life.
- **Progress is days and minutes, nothing else.** A session adds to your training days and minutes; there are no "moves learned" to collect. A sprite you haven't trained in a while is never sad or sick: it's still dancing, maybe humming a song from your library, as an invitation rather than a guilt trip.
- **Nothing decays and nothing resets.** No streak counter to lose. Missing days costs nothing; training just adds.

## Train: Practice and Library

- **Practice:** choose one or more drills and circuits, set how long each drill runs (a circuit runs at its own lengths), and play them in one go; or log practice you did somewhere else.
- **Library:** your drills and circuits in one list, searchable by name and tag. Add a drill or a circuit, and edit any of them. Editing something someone else made changes your own copy; theirs stays as it is.
- Smart drills (SM-2 scheduling with Hard / Just right / Easy ratings) were tried and removed: picking for yourself is simpler.

## Achievements and leaderboards

- **Achievements** for every session (small), milestones (first circuit, 7 training days, 10 friends) and seasonal ones (training during an event weekend).
- **Score:** training days and minutes over a rolling window (e.g. the last 4 weeks), with each day capped, so it rewards showing up, not grinding.
- **Leaderboards:** friends, local (by home scene, e.g. DC), global, and personal (your own chart over time).
- Each leaderboard has a **share** button that renders a pixel-art image sized for Instagram stories and posts.

## Measuring and learning from launch

- Keep the existing analytics, extended with journey events: link opened → character made → account → first drill → first share → first scan given/received → day-2 / day-7 return.
- **Funnels and retention by entry route** (social post vs. event QR) tell us which journey to invest in.
- **In-app feedback** stays one tap away. After a player's 3rd session we ask one short question.
- Look at the numbers before each new phase and decide what to build next based on them.

## Technical shape

- **Web app first (PWA).** A QR code is just a link, so it works with any phone camera and needs no download. Capacitor store builds come later (Google Play first).
- **GCP:** Firebase Auth, Firestore (profiles, friendships, events, content, circuits, drill schedules, scores), Cloud Functions or Cloud Run for share-card images, leaderboards and reminders, Firebase Cloud Messaging for push, and an email provider for email.
- **Content is links, not uploads,** at least in V1: YouTube, Instagram, Spotify, Apple Music and plain text. That avoids hosting and storage costs and cuts down moderation work. We still need report and block.
- **Reuse** today's pixel renderer, synthesized music and beat badge. The current curriculum becomes the seed content: a starter set of drills and circuits that every new player has.

## Phases (each ends playable; I stop for your feedback after each)

1. **Character and studio, local only.** Character maker, catchphrase, starter studio with one shared item, home screen layout. No server yet.
2. **Accounts and links.** Firebase project, sign-in, profiles saved to Firestore, your QR code and link, and the J1 landing page for someone else's link.
3. **Friends and events.** Scanning creates two-way friendships. Event codes add an event space. Walk around a small world to visit friends' studios and events. Opt-in "Share my studio nearby" at dances.
4. **Library and circuits.** Unlocked content in a library with tags. Build, play and publish circuits. Seed content from the current curriculum.
5. **Daily drills.** One-minute default session, days and minutes tracking, achievements. (Smart drills with SM-2 scheduling shipped here and were later removed.)
6. **Leaderboards and share images.** Friend, local, global and personal boards, plus share cards for dance card, studio, circuit and leaderboard.
7. **Reminders.** Push opt-in, with exponential backoff. Email is on the backlog.
8. **Launch readiness.** Analytics funnels, feedback prompt, report and block, privacy page, a few real event QR posters for a soft launch in DC.

## After V1

- **Competition results:** check SwingDancer to tell you and your friends who made the next round, and track your progress over time (prelims → semis → finals). We need to check whether SwingDancer offers an API or allows this.
- Real event calendar, travel to other regions and location-based seasonal events.
- Money, a shop, more outfits and studio upgrades.
- Routines and choreography with your sprite, DJ mini-game, SMS reminders, store releases.

## Decided

- **Names:** stand-ins for now (Coach Rio, Coach Wren, Bop Night, made-up townspeople). Real names later, with permission; see `BACKLOG.md`.
- **Getting around:** a big pixel map you point at, with search and people wandering on it (canvas screens S10 and S11).
- **Hosting:** Firebase Hosting on the one GCP project; technical details in `TECH_DESIGN.md`.

## Open questions

1. **Moderation.** Who handles reports at launch? Probably you, at first.
2. **Name.** Keep "WCS Trainer"?
