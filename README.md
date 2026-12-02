# CrossDraw · How people and AI recognize drawings

How much of a drawing do you need to see before you can name it? Human participants and AI models see the strokes appear in 10% increments and guess the word in English. Once the full drawing is visible, they decide whether a person or an AI drew it. We compare which words they recognize, how much ink they need for a correct guess, and how often they identify the artist correctly.

## Applications

| Application | Role in the experiment |
| --- | --- |
| [CrossDraw](laleng-canvas/README.md) | The drawing canvas records stroke order, coordinates, and timing. It exports the strokes so a drawing can be revealed in its original sequence. |
| [Annotator](annotate-app/README.md) | Each human participant guesses 60 drawings. The web app saves each guess, the percentage visible, and the participant’s judgment about who drew it in Firestore. Organizers can review and export the results. |
| [AI Guess](ai-guess/README.md) | The runner gives a model the same drawings, in the same order, as the selected human participant. It records the model’s answers for a trial-by-trial comparison. |

## Experiment dataset

Annotator and AI Guess both read `annotate-app/src/data/drawings.json`, which is included in the repository. The dataset covers 30 words across three categories, with 10 nouns, 10 verbs, and 10 adjectives. Each word has five human drawings and five AI drawings, for a total of 300. [Download the ready-to-use dataset (ZIP)](https://github.com/themes12/human-ai-exercise/releases/download/v1.0.0/annotator-dataset.zip)

To rebuild `drawings.json`, extract both source archives into `exports/` at the repository root, then run `npm run data` from `annotate-app/`. [Human drawings (ZIP)](https://github.com/themes12/human-ai-exercise/releases/download/v1.0.0/CrossDraw_human.zip) · [AI drawings (ZIP)](https://github.com/themes12/human-ai-exercise/releases/download/v1.0.0/CrossDraw_ai.zip)
