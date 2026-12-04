# Upbeat: learn West Coast Swing on your phone

A proof-of-concept mobile web app built from *David's L1 Curriculum Imagination*: four weeks (Whole Body, Torso, Feet, Arms), the same seven lesson stages every week, and games that teach the two rules through exploration.

1. Leaders request movement on down beats.
2. Followers stay in motion until something acts on them to change.

## Run it

```bash
npm install
npm run dev
```

`npm run build` makes a static site in `dist/`. `npm run build:single` makes one self-contained HTML file in `dist-single/`.

## What is in it

| Part | What it does |
| --- | --- |
| Learn | The 4 × 7 path. Each stage mixes on-screen games with "phone down" practice, a self-check against the doc's success criteria, and the doc's social cue. |
| Play | Every game on its own, with a music speed setting (80 / 92 / 104 BPM). |
| Words | The weekly vocabulary, plus the words the learner chose in the mindfulness stages. |

Games:

- **Thump and clap**: tap the down beats, then the up beats.
- **Park on the star** (week 1 leader): requests only land on down beats, and the couple keeps moving until asked to settle.
- **Keep moving, or change?** (week 1 follower): did something act on you?
- **Send your partner** (weeks 2 and 4 leader): step left, step right or stay in the slot, with arm height in week 4, and see where the follower goes.
- **Read the lead** (weeks 2 and 4 follower): see the leader's move, predict your path.
- **Echo the feet / Your feet lead** (week 3): walk, triple and quad as tapping rhythms.
- Quizzes: social scenarios for each week's social objective, pattern naming, vocabulary recall.

The music is synthesised in the browser (a swung 12-bar blues), so there are no audio files and no licensing questions.

## Code map

- `src/content/curriculum.ts`: the curriculum as data. The structure is the doc's; the wording is rewritten for learners.
- `src/content/lesson.ts`: builds a stage's steps. One builder serves all four weeks.
- `src/state/store.tsx`: progress behind a `ProgressStore` interface. Today it is in memory only.
- `src/audio/engine.ts`: Web Audio groove, lookahead scheduling, latency-compensated beat position for judging taps.
- `src/steps/`: one component per step type. `src/screens/Runner.tsx` plays them in order.

## Adding saved progress and accounts later

Nothing is saved between refreshes, by design for this version. To add it, write another `ProgressStore` (localStorage first, then an API-backed one keyed to a user) and pass it to `<StoreProvider>` in `src/main.tsx`. Screens only talk to the interface.

## Research behind the design

Three research passes (West Coast Swing, learning science, learning platforms) shaped these choices:

- **Free retries, no lives, no streaks.** Punishing mechanics and streak pressure push people toward protecting the number. Stars reflect practice done; every stage is open.
- **Recall and spacing.** Quizzes ask for recall, and each week's word quiz pulls in words from earlier weeks. These are the best-supported findings in the learning literature.
- **Look-alike patterns are mixed** in the naming quiz, where interleaving helps most.
- **Naming sensations comes early; cues turn outward later.** Mindfulness stages ask for a feeling word. Dancing stages point at the beat, the partner and the slot.
- **Move to find the beat.** The beat game uses sound, a continuously moving ball and (on Android) vibration, and asks the learner to bounce along.
- **Generous timing windows** with "early" or "late" feedback, because a false miss is worse than no judgement.
- **Evidence caveats.** Games-based teaching for dance, external focus and self-controlled practice all have weaker evidence than their reputation. The app follows them because the curriculum does and they cost nothing, not because they are proven.

## Decisions confirmed by the teacher

- Rule 1 is **down beats** (the original doc said up beats by mistake). In the games a request must land on a down beat.
- RSU / LSU are right side underarm and left side underarm.
- A quad is four steps in two beats, counted "& 1 & 2".
- Stepping right opens the slot on the leader's left (left side pass), and the reverse.
- Each week has its own follower game wording, and the doc's phrasing was rewritten throughout to speak to the learner.

## Not done yet

Real-phone testing (iOS silent switch, Bluetooth latency), tap calibration, voice prompts, accessibility review, offline install, and any real video of dancers.
