# AI Guess

AI Guess runs a language model as an Annotator participant. The model sees a drawing in 10% increments, guesses its English name, and decides whether a human or an AI drew it. Pi Agent Core (`@earendil-works/pi-agent-core`) gives the model access only to the experiment tools. It has no shell, browser, filesystem access, or tool for looking up answers.

The runner, configuration, previews, and results live in `ai-guess/`. The runner reads the Annotator source directly and uses its own storage, so the Annotator website can stay closed and human participants’ records stay intact.

## Live terminal dashboard

The dashboard opens automatically in an interactive PowerShell or Windows Terminal session. Use these commands to request it explicitly.

```powershell
# Try the dashboard with a local mock model
npm run tui:demo

# Run a live model after setting OPENROUTER_API_KEY
npm run tui -- --model qwen/qwen3.8-27b --participant 1

# Run all four models on all five participant orders, four sessions at a time
npm run tui -- --model all --participant all --concurrency 4
```

The dashboard shows the queue of models and participants, completed trials, the current reveal percentage, and whether the model is guessing the word or judging the artist. It displays the latest guess and its percentage, the active or most recent tool call, input/output and total tokens, cost in USD, request count, and response time. Scroll through the tool history to inspect earlier actions. The answer key and the artist’s identity stay hidden.

Drawing state and tool calls update as Pi emits events. Token counts and costs update when usage arrives at the end of a response. The cost labels are `provider reported`, `estimated`, `reported + estimated`, and `mock; no charge`. Each session has its own cumulative totals, which resume from its checkpoint.

| Key | Action |
| --- | --- |
| `Q` or `Ctrl+C` | Stop the current requests, save checkpoints, and exit before the next session starts. |
| `Up` / `Down` | Scroll through the history. |
| `Page Up` / `Page Down` | Scroll eight entries at a time. |
| `End` | Follow the latest entry. |
| `Left` / `Right` / `Tab` | Switch between sessions running in parallel. |

## Run sessions in parallel

The default `--concurrency 4` runs up to four independent sessions at once. Each session pairs one model with one participant’s 60-trial order. With `--model all --participant all`, the queue holds 20 sessions. It starts all four models on participant 1 and fills each slot as it opens. Set concurrency from 1 to 20.

```powershell
npm run tui -- --model all --participant all --concurrency 4
# Use eight slots if the provider and account support that many concurrent requests
npm run tui -- --model all --participant all --concurrency 8
# Run sessions sequentially
npm run tui -- --model all --participant all --concurrency 1
# Exercise the parallel queue with local mock responses
npm run tui -- --dry-run --model all --participant all --trials 2 --concurrency 4
```

The dashboard lists active sessions and their checkpoints, counts queued, completed, and failed sessions, and totals token usage and cost. Use the arrow keys or Tab to select a session and inspect its guesses, tool calls, costs, and history. Events from other sessions leave the selection in place.

**Trials and checkpoints run in order within each session.** The model remembers earlier drawings, so parallelizing trials would change the experiment. Each session has its own storage, transcript, model context, and output, even when different models use the same participant number. Each model sees only guesses made in its own session.

Press `Q` or `Ctrl+C` to stop and save all active sessions and leave the queued sessions unstarted. An API error marks that session as failed while the others continue. The default $5 budget applies per session. Increasing concurrency sends the same number of requests and can incur charges simultaneously. Reduce concurrency if the provider rate-limits requests. The runner does not retry automatically.

Adding parallel execution changed the harness hash. Start a new run for this version and keep the earlier results. The resume check enforces the original experimental conditions.

A terminal at least 80 columns by 24 rows leaves room for the event history. At 40 by 12, the dashboard shortens the history to keep the metrics visible. On exit, the final screen stays in scrollback and the runner restores the cursor and terminal mode. Resuming with `npm start -- --resume '<output directory>'` also opens the dashboard in an interactive terminal.

Piped or redirected output uses plain text. Use `--no-tui` to select it explicitly. For `--tui`, both stdin and stdout must be interactive. In a dry run, `--demo-delay 500` sets a 500 ms delay per mock response. The accepted range is 0–5,000 ms and the dashboard default is 250 ms.

## Get started in PowerShell

You need Node.js 22.16 or later and the sibling `annotate-app/src/` directory. Start at the repository root.

```powershell
Set-Location .\ai-guess
npm ci
npm run dry-run -- --trials 2
```

The dry run exercises Pi’s request serialization and response parsing through a local mock HTTP/SSE transport. It needs no API key and incurs no charges. For each drawing, the mock guesses `example` at 30%, reveals the rest, gives up at 100%, and identifies the artist as human. Outputs carry `dryRun: true` and go under `results/dry-run/`.

For a live run, set the key in the terminal environment or copy `.env.example` to `.env` and set it there. If both are present, their values must agree.

```powershell
$env:OPENROUTER_API_KEY = 'your-openrouter-api-key'
npm start -- --model qwen/qwen3.8-27b --participant 1 --trials 2
```

The command above is a two-drawing smoke test. A full session has 60 trials per participant.

```powershell
# Run one model in the same order as human participant 1
npm start -- --model qwen/qwen3.8-27b --participant 1

# Run all four models on five orders each, totaling 300 drawings per model
npm start -- --model all --participant all

# Query the public catalog without a key
npm start -- --list-models

# Render the first trial at 10%, 50%, and 100%
npm run preview
```

`--model all` reads `models.json`, which selects Qwen3.8 27B, Gemma 4 **31B**, Gemini 3.8 Flash, and GPT-6 Luna. To use Gemma 4 26B A4B, change the model ID to `google/gemma-4-26b-a4b-it` before starting a new experiment.

## Trial rules and model inputs

`src/annotator.ts` bundles Annotator’s `session.svelte.ts`, `plan.ts`, `render.ts`, and dataset with esbuild and the Svelte server compiler. The runner uses the same scoring code as the human app and substitutes in-memory storage for the participant’s browser storage.

Each observation is a static 400 × 400 PNG on white. The runner calls Annotator’s `prepare` and `drawPartial` and reads its dimensions, padding, line width, and `--ink` color. Pi sends the image to OpenRouter as an `image_url` data URL. The model sees the drawing at the current checkpoint. The image contains no filename, title, answer metadata, animation, or original pen timing.

| Tool | Behavior |
| --- | --- |
| `observe()` | View the current image and state again at the same reveal percentage. |
| `submit_guess({observation_id, answer})` | Submit one guess per checkpoint. An incorrect guess reveals another 10%. A correct guess or a final incorrect guess at 100% opens the artist question. |
| `show_more({observation_id})` | Reveal the next 10% without guessing. Available before 100%. |
| `give_up({observation_id})` | Give up on the word at 100%. |
| `judge_source({observation_id, source})` | Choose `human` or `ai` after the word-guessing phase, then advance immediately to the next drawing. |

As in the human app, scoring trims and collapses whitespace, lowercases the guess, and requires an exact match. Synonyms, alternative plurals, and misspellings receive no special credit. The same input guard rejects Thai characters. Tools return the image, word category, reveal percentage, trial number, and available actions. The runner withholds answers, artist identities, `drawingId`, `origin`, stroke coordinates, the word list, and future trials. As in the human app, the phase transition can reveal whether a guess was correct.

Each action needs the latest `observation_id`, which changes with the state. The runner rejects a response that contains multiple tool calls and executes actions sequentially. The model must see the new observation before guessing at the next checkpoint.

## Session memory and model comparisons

- Each model starts a fresh session for each participant number. The runner uses the same seeded trial order and source counterbalancing as the corresponding human participant.
- The runner keeps the session’s earlier messages, guesses, and actions, and sends **only the latest image** with each request. Text markers replace earlier images. Every model uses this `session-text-latest-image` policy. Memory persists across drawings in a session, with no summarization by a second model.
- The prompt keeps the word list hidden. Memory is isolated by participant and by run.
- Defaults are `temperature: 0`, `thinkingLevel: low`, and a 4,096-token output limit. GPT-6 Luna specifies `temperature: null` to omit a parameter its endpoint does not support and use the model’s own sampling. Other model specs can set a numeric temperature. Pi maps the requested thinking level to each model’s capabilities, so reasoning budgets can differ. Consult the saved request payloads when reporting results.
- Model and provider fallback are disabled. By default OpenRouter can choose a provider for each request. To pin a provider, add `"providerOrder": ["provider name from OpenRouter"]` to each model spec before starting a new experiment.
- `answerMs` and `judgeMs` follow Annotator’s schema. They include network, inference, rendering, and runner time. Direct comparisons with human reaction times would mix those delays with decision time.
- Runs with fewer than 60 trials serve as system checks. Exported accuracy ranges from 0 to 1. The mean percentage visible at recognition includes correct guesses only. Incomplete and failed trials are recorded separately from incorrect guesses.

## Results and resuming a run

```text
results/
  live/                         # Live model sessions
    qwen__qwen3.8-27b/
      participant-1/
        <timestamp-and-run-id>/
          results.json          # Metadata, configuration, trial records, and organizer answer key
          results.csv           # One row per trial with both questions completed
          summary.json          # Accuracy, trial count, tokens, and cost
          checkpoint.json       # Saved state and transcript for resuming
          events.jsonl          # Request payloads, responses, and tool events
          images/<sha256>.png   # Images sent to the model, linked to log entries by hash
  dry-run/                      # Mock results
  tests/                        # Automated test artifacts
```

The JSON and CSV results and the checkpoint contain the organizer’s answer key. The runner keeps these files out of the model’s context. The request audit records messages and tool schemas as sent, and replaces image bytes with SHA-256 references to PNGs in `images/`. Authorization headers and keys are excluded.

The runner saves the attempt count before each API request and commits state and transcript after each turn. Press Ctrl+C to stop cleanly. If a request fails, the session stops in the `error` state and the unfinished trial remains incomplete. Resume it with its output directory.

```powershell
npm start -- --resume 'results/live/qwen__qwen3.8-27b/participant-1/<run-id>'
```

The checkpoint supplies the mode, model, participant number, and trial count. Before resuming, the runner checks hashes for the dataset, Annotator, runner, dependency lockfile, prompt, and configuration. A mismatch requires a new run to keep experimental conditions consistent. A process lock prevents two processes from opening the same run.

A shutdown before a turn is committed can require another API request for that turn and incur a second charge. Committed trial records are preserved. The provider may omit usage for a request that received no response.

The defaults in `models.json` are 1,500 requests per session, 40 turns per trial, $5 per session, and a 120-second request timeout. The runner checks reported usage or a catalog-based estimate before the next request and does not retry automatically. The final request can take the total over budget. With `--model all --participant all`, each of the 20 sessions has its own limits.

## Verification

```powershell
npm run check
npm test
```

The tests cover correct and incorrect guesses, giving up, phase guards, stale observations, all five participant plans, checkpoint PNGs, and the exclusion of answer information from request payloads. They also exercise Pi/OpenRouter serialization for four models, HTTP failure and resume, and the request limit. Tests use mock transport and generate no live-model scores.

Dashboard tests cover displayed events and usage, guesses and checkpoints, layouts at 40, 60, 80, and 120 columns, terminal escape handling, scrolling, resizing, terminal restoration, abort and resume, and isolation of display callback failures from trial results. Regenerate previews from the real dashboard with `npx tsx scripts/capture-tui.ts` using a mock run.

### OpenRouter 404 “No endpoints found that can handle the requested parameters”

Some endpoints omit `parallel_tool_calls` from their supported parameters even when the value is `false`. With `require_parameters: true`, sending it would rule out those endpoints, so the runner omits it and enforces one action per response using its batch guard and observation IDs. The catalog preflight checks the actual endpoint parameter sets, including temperature and tool support.

If a run failed on its first request before recording an answer, retain the old logs and start a new run with the corrected version. The resume hash check applies to checkpoints from older versions.

The following live probe makes one billable request per model using a real 10% image. It inspects the response without executing tools or creating trial records.

```powershell
npx tsx scripts/probe-openrouter.ts --model all
```

Reports go under `results/diagnostics/`. The routing regression tests use the parameters from the original failing request and a snapshot of the public endpoint catalog.

Adding the dashboard changed the harness and dependency hashes. Keep earlier results and start a new run for checkpoints from before that change.

Further reading. [Pi Agent Core](https://github.com/badlogic/pi-mono/tree/main/packages/agent), [Pi AI](https://github.com/badlogic/pi-mono/tree/main/packages/ai), [OpenRouter tool calling](https://openrouter.ai/docs/guides/features/tool-calling)

## Gemini on Google Cloud Vertex AI

Use `models-vertex-64k.json` with Pi’s `google-vertex` provider to send drawings directly to Gemini with Application Default Credentials (ADC). The `vertex.project` and `vertex.location` fields select the destination. The ADC identity needs permission to call Vertex AI in a project with billing and the API enabled.

In a Command Prompt opened in `ai-guess/`, run the following command.

```cmd
npm run tui -- --continue --config models-vertex-64k.json --participant all --concurrency 5
```

Each session contains 60 trials. This configuration requests medium thinking, allows up to 65,536 output tokens per request, and budgets an estimated $8 per session. The runner estimates cost from usage and Pi catalog prices. Google Cloud Billing provides the actual charges. Results go under `results/live/vertex__gemini-3.8-flash/`. For an offline check, run `npm run dry-run -- --config models-vertex-64k.json --trials 1` to exercise the SDK against a local mock stream.
