# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Participants (guessers):** five people, identified only by the numbers 1–5. They take turns on **one shared computer, in one browser**. Each types their number, then works through 60 drawings, guessing the word and judging whether a person or an AI drew it. Answers are typed in **English**.
- **Organizer (project owner):** prepares the drawing sets, runs the sessions, exports the results (CSV/JSON) from the shared browser, and analyzes them.
- Open: who the participants are (classmates, colleagues, recruited volunteers) has not been stated.

## Product Purpose

A human-vs-AI sketch experiment. The same 30 words were drawn by people and by AI. The experiment measures two things for every participant × drawing:

1. **How much of the drawing the person needed to see to get the word**: the checkpoint (10–100%) at which they guessed it correctly, or that they never did, plus every guess made on the way.
2. **Whether they could tell who drew it**: their human/AI judgment and whether it was correct.

Success means a complete, trustworthy record of those values (`answerPercent`, `correct`, `attempts`, `guesses`, `judgedSource`, `judgedCorrect`) for all 5 × 60 trials, with nothing confounding the comparison between human and AI drawings.

## Positioning

- **Progressive reveal by ink length:** drawings appear in 10% steps of total stroke length, in drawing order, at a constant pen speed. Drawing-time data is deliberately not used, because pacing could reveal the source.
- **Same treatment for both sources:** every drawing goes through the same normalization (top-left, longer side scaled to 255, RDP epsilon 2) and is rendered with the same stroke style. A participant can only judge human vs AI from what was drawn.
- **Paired, counterbalanced design:** each participant sees every word once from each source. The second look at a word always falls in the second half of the session, and half the words show the human drawing first. Across the five participants each word's five human and five AI drawings are all used once, so no two participants see the same drawing.

## Operating Context

Pipeline, in order:

1. **AI drawings:** stroke-generating scripts in the project root (`quickdraw_batch.py`, `v2_objects.py`, `v2_actions.py`, `v2_adjectives.py`, `dragon_mouse.py`) were replayed as pen input into **CrossDraw** (`laleng-canvas/`, local at `http://127.0.0.1:5173`). The results were exported to `exports/quickdraw-all/` by `export_receiver.py` and checked and packaged by `package_exports.py`.
2. **Human drawings:** `exports/CrossDraw_human/`. Nouns come from Google Quick, Draw! `full_simplified_<word>.ndjson` files. Verbs and adjectives are per-drawing JSON with timing plus MP4 replays, in folders `1`–`5` (folder = variant).
3. **Build:** `annotate-app/scripts/build-data.mjs` merges both sets into `annotate-app/src/data/drawings.json` (300 drawings). For each noun it picks 5 drawings marked `recognized`, using a fixed seed.
4. **Sessions** in the annotation app (**Annotator**, `annotate-app/`) on the shared computer:
   - Each participant enters their number and gets their 60 trials.
   - Every trial shows the word's category and starts at the 10% checkpoint.
   - At each checkpoint the participant gets one free-text guess, or can press "Show more" to move to the next checkpoint without guessing.
   - A wrong guess opens the next checkpoint (+10%) and they guess again. "Don’t know / skip" is offered only at 100%.
   - A right guess, or a wrong guess at 100%, ends the guessing. The full drawing is then shown, and an "A person" / "An AI" choice is required before the next drawing.
5. **Export:** the organizer opens `#admin` (for example `http://localhost:5180/#admin`) for per-participant summaries, CSV for spreadsheets and JSON for analysis. Participant screens neither link to it nor offer downloads, because exports contain the answer key and everyone shares one computer.

## Capabilities and Constraints

- **Word set:** 30 English words with 5 human and 5 AI drawings each.
  - Nouns: angel, basket, binoculars, church, dragon, keyboard, lantern, pillow, raccoon, television.
  - Verbs: dive, drive, juggle, laugh, meditate, run, sing, sleep, surf, swim.
  - Adjectives: angry, cold, empty, famous, heavy, hot, sad, sharp, sweet, tall.
- **Answers are English only.** The welcome-screen rules say so, and the trial screen carries no reminder: the user removed it, leaving only "Word type:" and the chip on that line. Input containing Thai characters can't be submitted and shows a warning, so a keyboard left on Thai doesn't waste a checkpoint's guess. A guess counts as correct only on an exact match after trimming, collapsing whitespace and lower-casing. Plurals, synonyms and typos count as wrong (see open decisions). The raw typed text is kept alongside the normalized answer.
- **One guess per checkpoint** (the user's change on 2026-11-17, replacing one answer per drawing). A wrong guess moves the drawing to the next checkpoint instead of straight to the full drawing. Every guess is stored with its checkpoint, and participants can't go back to an earlier drawing.
- **Language:** the interface is in English (switched from Thai at the user's request, 2026-11-17), and so are the words and answers. Participants are Thai speakers, so the guard against Thai keyboard input stays.
- **Storage.** The annotation app saves responses and progress in Cloud Firestore. Participants enter their number and Firebase authenticates the browser anonymously. Organizer access is assigned to a device UID. Existing browser data for the current dataset is imported for participants without a cloud record.
- **CrossDraw:** React 19 + tldraw 5.6. It runs locally; hosting it in production would require a tldraw license key.
- **Open decisions:**
  - Who the participants are.
  - Whether scoring should accept plurals, synonyms or near-misses (currently exact match).
  - Whether results move to a shared backend.
  - Participants are identified only by typing 1–5, so anyone can enter another participant's number. Preventing that would need a per-person code, which goes beyond the original "enter your number" request.

## Brand Commitments

- Names: **Annotator** is the annotation app's working name in docs only. The user asked that it never appear on screen (no header brand, no welcome title). **CrossDraw** is the drawing canvas.
- No "·" (middle dot) separators anywhere in the interface. Use spacing, line breaks or separate elements instead.
- Voice: plain, instructional English for participants, in short sentences that are easy to read for people whose first language is Thai.
- Look (chosen by the user, 2026-11-17): the category standard for survey and form tools, at the craft level of **Typeform, Tally and Qualtrics**, rather than a themed visual world.

## Evidence on Hand

- `exports/quickdraw-all/`: the AI set. 30 drawings × 5 pages, with stroke JSON, GIF replays, `.tldr` backups, `verification.json` and `sha256.json`.
- `exports/CrossDraw_human/`: the human set. 10 noun ndjson files (about 1.38M Quick, Draw! drawings in total) and 100 verb/adjective JSON + MP4 recordings.
- `annotate-app/src/data/drawings.json`: the 300 normalized drawings actually shown. Each entry's `origin` traces it to its source file; for nouns that includes the Quick, Draw! `key_id`.
- **No participant results exist yet** (test data was cleared). Do not invent results, accuracy figures, participant details or quotes.

## Product Principles

1. **Measurement integrity first.** Every trial records every guess with its checkpoint, and a human/AI judgment. The judgment can't be skipped, and nothing can be redone or revisited.
2. **Source-blind presentation.** Human and AI drawings must not differ in anything but the drawing itself: same normalization, stroke style and reveal pacing, and no timing cues.
3. **Participants learn only whether a guess was right, and only from the flow.** A wrong guess opens the next checkpoint ("Here’s 10% more. Try again."); a right one moves on to the human/AI question. The screen never repeats their guesses or says "correct" (the user removed both). They never see the correct word, scores or the source, during or after a session. The same words come back in the second half, and the next participant sits at the same machine.
4. **The organizer owns complete, traceable data.** Every record exports in full and can be traced back to the exact source drawing.
