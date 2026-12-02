---
version: 1
slug: "annotate-app-src-app-svelte"
primary_target: "annotate-app/src/App.svelte"
related_targets: ["annotate-app/src/lib/Trial.svelte","annotate-app/src/lib/Login.svelte","annotate-app/src/lib/Done.svelte","annotate-app/src/lib/Admin.svelte","annotate-app/src/app.css"]
---

# Surface: ทายภาพวาด annotation app (annotate-app)

Mode: Operate. Screens: participant login, trial (guess → human/AI), done; organizer summary at `#admin`.
Audience/task: five participants take turns on one laptop in a bright room. Each sees 60 drawings in 10% checkpoints: one English guess per checkpoint (a wrong guess opens the next one), then a human/AI judgment. The organizer exports the results.
Constraints: the UX and flow stay as they are (confirmed by the user). The interface copy is in English (switched from Thai at the user's request); it may be reworded if the meaning holds. Drawings are always black ink on white paper, identical for both sources. Participants never see answers, scores or sources. Light theme only (bright room, shared machine, same look for every participant).

## Direction contract

THESIS: A research questionnaire at Typeform / Tally / Qualtrics craft: one drawing and one question at a time on a white page, the question title carrying the hierarchy. It refuses the AI-made quiz look: a floating rounded card with soft shadow, emoji, pill badges, and everything centered.

OWN-WORLD:
- Colour: white ground; near-black ink #111827 with grey #6b7280 for secondary text; hairlines #e5e7eb.
- Blue #2563eb is the only accent. It is reserved for progress, the primary action, focus and selection.
- Type: self-hosted Noto Sans Thai. Large question titles, each with a description line under it.
- Controls in the form-tool vocabulary: bordered input fields, and tinted choice rows that fill blue when picked.
- No cards around the page, no shadows on content.

STORY:
- The participant always knows where they are (12 / 60) and what kind of word it is.
- They guess once per checkpoint. A wrong guess opens the next 10%, and "Show more" skips ahead without guessing. Once they get it, or after the last guess at 100%, they say who drew it.
- They learn only whether a guess was right, never the correct word. The organizer alone opens `#admin` to export.

FIRST VIEWPORT (laptop 1280–1440 × 720–800, no scrolling):
- A 4px progress bar flush at the top.
- A slim header with no app name (the user asked that the name never appear on screen): the counter, participant number and switch-user link on the right. No "·" separators anywhere.
- A centered 640px column containing, in order:
  - the question title (~30px);
  - a description line: "Word type:" and the chip, with nothing else while guessing (the user removed the English-only reminder);
  - the drawing frame (white, hairline border, 12px radius, up to 400px tall) with the canvas centered in it;
  - the reveal row: a 10-step meter, "Showing 40%", and the secondary "Show more +10%";
  - the answer row: the input and the primary "Submit", with an "Enter ↵" hint.
- After the guessing ends, the description line still shows only the word type (no guesses and no right/wrong status, the user removed both), and the same slot holds two full-width choice rows, "A person" and "An AI".

FORM: the category standard (canon), chosen by the user over the roll; it is not on the grounded list. Benchmarks: Typeform, Tally, Qualtrics. seed:8838df7974321653
Signature interaction: Typeform-style choice confirmation. The picked option fills blue with a check, holds briefly, then the next drawing's question slides up into place. One authored transition (≤240ms, exponential ease-out); instant under reduced motion.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
