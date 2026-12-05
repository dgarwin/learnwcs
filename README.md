# Boogie Buddy: learn West Coast Swing on your phone

A proof-of-concept mobile web app built from *David's L1 Curriculum Imagination*: four weeks (Whole Body, Torso, Feet, Arms), the same seven lesson stages every week. The partner games are done on the floor, not on the screen.

## Run it

```bash
npm install
npm run dev
```

`npm run dev` opens `app.html`. `npm run build` makes one self-contained HTML file (see Deploy).

## Deploy

The site is at https://dgarwin.github.io/learnwcs/.

`npm run build` inlines the whole app into one HTML file and copies it to `./index.html` at the repository root. **That file is committed**, so GitHub Pages works when it serves the branch root directly ("Deploy from a branch"). Rebuild and commit `index.html` whenever the source changes.

`.github/workflows/pages.yml` publishes the same file if Pages is set to "GitHub Actions" instead. Either setting serves the same page.

The page you edit is `app.html`; `index.html` is generated.

## What is in it

One screen, **Learn**: the 4 × 7 path, with progress shown per week. Each stage mixes short on-screen steps (a word to pick, a quiz) with "phone down" practice on a timer, a self-check against the stage's success criteria, and its social cue.

- Mindfulness stages ask for a feeling word.
- Movement and dancing stages are timed practice, with music from Solo Dancing onward. Partner stages show the leader game, the follower game, or both, depending on the role picked.
- Each week ends with a **social dance run-through**, played as a small top-down pixel game (240×160, like a handheld). You walk your character from the side of the floor, ask or get asked, walk out, find a free slot lined up with the other couples (bumping into someone else's slot says so), take hands, press A on the boom to keep time, and stretch away. Each of the seven moments shows that week's prompt in a text box. Everything is drawn in code in `src/steps/DanceGame.tsx`.
- Quizzes cover each week's social objective, leading and following, footwork, pattern naming (with a looping top-down animation) and vocabulary recall.

The music is synthesised in the browser (a swung 12-bar blues), so there are no audio files and no licensing questions.

An earlier version had a Play tab of tapping and slot-simulator games and a Words tab. They were removed to focus on Learn and are in the git history.

## Code map

- `src/content/curriculum.ts`: the curriculum as data. The structure is the doc's; the wording is rewritten for learners.
- `src/content/lesson.ts`: builds a stage's steps. One builder serves all four weeks.
- `src/state/store.tsx`: progress behind a `ProgressStore` interface, saved to localStorage.
- `src/audio/engine.ts`: Web Audio groove with lookahead scheduling.
- `src/steps/`: one component per step type. `src/screens/Runner.tsx` plays them in order.

## Saved progress, and accounts later

Progress (role, completed stages, chosen words, mute, and the step you are on) is saved in the browser's localStorage, so a refresh returns you to where you were. It stays on that one device and browser. To add accounts, write another `ProgressStore` backed by an API and keyed to a user, and pass it to `<StoreProvider>` in `src/main.tsx`. Screens only talk to the interface. "Start over" at the bottom of the path erases saved progress.

## Research behind the design

Three research passes (West Coast Swing, learning science, learning platforms) shaped these choices:

- **Free retries, no lives, no streaks.** Punishing mechanics and streak pressure push people toward protecting the number. Stars reflect practice done; every stage is open.
- **Recall and spacing.** Quizzes ask for recall, and each week's word quiz pulls in words from earlier weeks. These are the best-supported findings in the learning literature.
- **Look-alike patterns are mixed** in the naming quiz, where interleaving helps most.
- **Naming sensations comes early; cues turn outward later.** Mindfulness stages ask for a feeling word. Dancing stages point at the beat, the partner and the slot.
- **Evidence caveats.** Games-based teaching for dance, external focus and self-controlled practice all have weaker evidence than their reputation. The app follows them because the curriculum does and they cost nothing, not because they are proven.

## Decisions confirmed by the teacher

- Leaders initiate movement on **down beats** (the original doc said up beats by mistake). Leading and following are introduced at the start of each week's West Coast Swing stage, not as headline rules.
- Patterns are always spelled out: Left Side Pass, Right Side Pass, Sugar Push, Right Side Under, Left Side Under.
- A quad is four steps in two beats, counted "& 1 & 2".
- Stepping right opens the slot on the leader's left (left side pass), and the reverse.
- Each week has its own follower game wording, and the doc's phrasing was rewritten throughout to speak to the learner.

## Not done yet

Real-phone testing (iOS silent switch), voice prompts, accessibility review, offline install, and any real video of dancers.
