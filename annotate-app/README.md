# Annotator

Annotator is the Svelte 5 and Vite app for human participants. It saves responses and progress in Cloud Firestore in the `human-ai-exercise` project.

## Firebase setup

1. In the Firebase console, create or enable the `(default)` Cloud Firestore database with support for the Firestore Native API.
2. Enable **Anonymous** under **Authentication → Sign-in method**.
3. Participants enter a number from 1 to 5. The app signs in anonymously and uses that number to read and save progress. People using the same number can open and edit the same session.
4. Apply the rules in `firestore.rules`. If other apps share the database, merge the relevant match blocks into the existing rules and review overlapping permissions before deploying. For a database dedicated to this app, run `npx firebase-tools login`, then run the following command from this directory.

   ```sh
   npx firebase-tools deploy --only firestore:rules --project human-ai-exercise
   ```

5. Open `#admin` on the organizer’s device and copy the displayed device UID. In Firestore, create `annotationOrganizers/{UID}` with a field such as `label` for the device name. Select **Retry loading**. That browser profile can then open the admin page and reset responses.

## Run the app

```bash
npm install
npm run dev
```

The prepared drawing data is included in the repository. To regenerate it after a source change, extract `CrossDraw_ai.zip` and `CrossDraw_human.zip` into `../exports/`, preserving the directory names inside each ZIP. From `annotate-app/`, run the command below. [Download the source archives](../README.md#experiment-dataset)

```bash
npm run data
```

The dataset ID is `quickdraw-v2-with-dragon`. It contains 145 revised AI drawings, the five original Dragon drawings, and 150 human drawings. The build script reads the AI manifest and strips the trailing ` v2` from word labels to match them with the human drawings. Pages 1 through 5 determine the variants.

The app saves progress when a participant reveals more ink, submits a guess, or identifies the artist. Each participant has a Firestore document at `annotationDatasets/{datasetId}/participants/{number}`. On the same browser and URL, the app imports an older local session if the participant has no Firestore document and keeps the browser copy. An admin reset clears the cloud responses and leaves a marker that prevents another import. Both CSV and JSON exports include the dataset ID.

## Trial assignment

- Each of the 30 words has five human drawings and five AI drawings. The words comprise 10 nouns, 10 verbs, and 10 adjectives.
- Participant N sees variant N of every word from each source, for 60 trials. Each participant sees a different set of drawings.
- Every word appears once in the first 30 trials and returns in the second half with a drawing from the other source. A seed fixes the order for each participant.
- Half of the words appear first as human drawings and half as AI drawings.

## Drawing sources

The paths used by `scripts/build-data.mjs` are relative to `../exports/`.

| Source | Input | Variant selection |
| --- | --- | --- |
| AI | `quickdraw-v2-with-dragon/manifest.json` lists the stroke files for the revised set and the original Dragon. | Page N |
| Human verbs and adjectives | `CrossDraw_human/<category>/<N>/<word>*.json` | Folder N |
| Human nouns | `CrossDraw_human/Nouns/full_simplified_<word>.ndjson` | A fixed seed selects five recognized drawings from the first 5,000 lines. |

For every drawing, the build script moves the drawing to the top-left, scales the longest side to 255, and simplifies the strokes using Ramer–Douglas–Peucker with an epsilon of 2, as in the simplified Quick, Draw! format. Before simplification, AI drawings average about 390 points and human drawings about 69. Simplifying both helps keep point density from revealing who drew them. To keep all points, run `npm run data -- --no-simplify`.

Each 10% reveal measures cumulative **stroke length** in drawing order. Timing can give away the drawing’s source.

## Data recorded for each drawing

| Fields | Meaning |
| --- | --- |
| `answer`, `answerRaw`, `gaveUp`, `correct` | The normalized final guess, the original entry, whether the participant gave up, and whether the guess was correct. Normalization trims whitespace and lowercases the answer. |
| `answerStep`, `answerPercent` | The checkpoint and percentage visible at the correct guess. An unsuccessful trial records the final checkpoint at 100%. |
| `attempts`, `guesses` | The number of guesses and each guess with the percentage visible. For example, a participant might guess “cat” at 10% and “swim” at 30%. |
| `judgedSource`, `judgedCorrect`, `occurrence` | The selected artist (`human` or `ai`), whether that choice was correct, and whether this was the first or second appearance of the word. The app also records timing for each phase. |

## Organizer review and exports

Open the app’s `#admin` route, for example `http://localhost:5180/#admin` when running on port 5180. Participants and organizers share a computer, so the participant screens omit the admin link. Organizers can review summaries, export a participant’s CSV, export everyone’s records as CSV or JSON, and reset an individual participant. The exported `word` field contains the answer key. Keep the exports out of view during trials.

## Guessing rules

Participants guess in English. If the entry contains Thai characters, the app displays a warning and disables submission so a keyboard-layout mistake cannot use up the guess.

Each checkpoint allows one guess. An incorrect guess reveals another 10% of the drawing. A correct guess, or a final incorrect guess at 100%, reveals the full drawing and opens the artist question. Participants can also select **Show more** to skip a checkpoint without guessing.
