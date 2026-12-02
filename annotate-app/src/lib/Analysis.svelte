<script lang="ts">
  import { DATA } from './plan'
  import { readRun, summarize, wrongGuesses } from './analysis'
  import type { ModelRun, Observation } from './analysis'
  import type { Source } from './types'

  let { records }: { records: Observation[] } = $props()
  let runs = $state.raw<ModelRun[]>([])
  let model = $state('')
  let pairIndex = $state(0)
  let notice = $state('')
  const words = new Set(DATA.words.map(w => w.word))
  const modelRows = $derived(runs.filter(r => !model || r.model === model).flatMap(r => r.records))
  const models = $derived([...new Set(runs.map(r => r.model))].sort())
  const checkpoints = Array.from({ length: 10 }, (_, i) => (i + 1) * 10)
  function pair(name: string, source: Source, records: Observation[]) {
    const rows = records.filter(r => r.source === source)
    const summary = summarize(rows)
    const curve = checkpoints.map(p => rows.filter(r => r.correct && r.answerPercent <= p).length)
    return { name, rows, summary, curve }
  }
  const pairs = $derived([
    pair('Human → Human', 'human', records), pair('AI → Human', 'ai', records),
    pair('Human → VLM', 'human', modelRows), pair('AI → VLM', 'ai', modelRows),
  ])
  const selected = $derived(pairs[pairIndex])
  const breakdown = $derived(DATA.words.map(({word}) => ({ word, ...summarize(selected.rows.filter(r => r.word === word)) }))
    .sort((a,b) => (a.ere ?? 2) - (b.ere ?? 2) || a.word.localeCompare(b.word)))
  const errors = $derived(wrongGuesses(selected.rows))
  const percent = (v: number | null) => v === null ? '—' : (v * 100).toFixed(1) + '%'
  const ink = (v: number | null) => v === null ? '—' : v.toFixed(1) + '%'
  const score = (v: number | null) => v === null ? '—' : v.toFixed(3)

  async function importFiles(event: Event) {
    const input = event.currentTarget as HTMLInputElement
    const files = Array.from(input.files ?? [])
    const imported: ModelRun[] = []
    const issues: string[] = []
    for (const file of files) {
      try { imported.push(readRun(await file.text(), DATA.datasetId, words)) }
      catch (err) { issues.push(file.name + ' — ' + String(err)) }
    }
    const unique = new Map(runs.map(r => [r.runId, r]))
    for (const run of imported) unique.set(run.runId, run)
    runs = [...unique.values()]
    notice = [runs.length + ' distinct runs loaded.', ...issues].join(' ')
    input.value = ''
  }
</script>

<section aria-labelledby="analysis-title">
  <h2 id="analysis-title">Recognition analysis</h2>
  <p>Each completed drawing counts as one trial. Read each pair as drawer → guesser.</p>
  <details>
    <summary>Compare VLM guesses ({runs.length} runs)</summary>
    <label>Open completed live results.json files from ai-guess
      <input type="file" multiple accept=".json" onchange={importFiles} />
    </label>
    <p>Files stay in this tab. Import each run once. Selecting the same run again updates it.</p>
    {#if models.length}
      <label>Model <select bind:value={model}><option value="">All models (pooled trials)</option>{#each models as m}<option value={m}>{m}</option>{/each}</select></label>
    {/if}
    <p role="status">{notice}</p>
  </details>

  <div class="scroll"><table>
    <caption>Drawer × guesser comparison</caption>
    <thead><tr><th>Pair</th><th>Correct / trials</th><th>Win rate</th><th>Mean ink</th><th>Mean ERE</th></tr></thead>
    <tbody>{#each pairs as p}
      <tr><th scope="row">{p.name}</th><td>{p.summary.hits} / {p.summary.n}</td><td>{percent(p.summary.wr)}</td><td>{ink(p.summary.ink)}</td><td>{score(p.summary.ere)}</td></tr>
    {/each}</tbody>
  </table></div>
  <p>Mean ink uses the first correct checkpoint among correct trials. Early Recognition Efficacy (ERE) averages 1 − ink fraction across all trials, scoring misses as zero. A dash means the metric has no observations.</p>

  <label>Explore a pair <select bind:value={pairIndex}>{#each pairs as p, i}<option value={i}>{p.name}</option>{/each}</select></label>
  {#if selected.summary.n}
    <h3>Recognition over ink</h3>
    <p>Share of all {selected.summary.n} trials recognized by each checkpoint.</p>
    <ol>{#each checkpoints as checkpoint, i}
      <li><span>{checkpoint}% ink</span><progress aria-label={'Recognized by ' + checkpoint + '% ink'} value={selected.curve[i]} max={selected.summary.n}></progress><span>{percent(selected.curve[i] / selected.summary.n)}</span></li>
    {/each}</ol>
    <details><summary>Per-word results · lowest mean ERE first</summary>
      <div class="scroll"><table><thead><tr><th>Word</th><th>Correct / trials</th><th>Win rate</th><th>Mean ink</th><th>Mean ERE</th></tr></thead>
        <tbody>{#each breakdown as w}<tr><th scope="row">{w.word}</th><td>{w.hits} / {w.n}</td><td>{percent(w.wr)}</td><td>{ink(w.ink)}</td><td>{score(w.ere)}</td></tr>{/each}</tbody>
      </table></div>
    </details>
    <details><summary>Wrong guesses · {errors.length} distinct word pairs</summary>
      {#if errors.length}
        <div class="scroll"><table><thead><tr><th>Target word</th><th>Wrong guess</th><th>Occurrences</th></tr></thead>
          <tbody>{#each errors as e}<tr><th scope="row">{e.word}</th><td>{e.guess}</td><td>{e.n}</td></tr>{/each}</tbody>
        </table></div>
      {:else}<p>No wrong guesses were recorded for this pair.</p>{/if}
    </details>
  {:else}<p>No completed trials for {selected.name}.</p>{/if}
</section>

<style>
  section { margin: 2rem 0; padding: 1.5rem 0; border-block: 1px solid var(--line); }
  p { color: var(--muted); margin: .5rem 0; }
  label { display: block; margin: 1rem 0 .5rem; font-weight: 600; }
  select, input { font: inherit; max-width: 100%; }
  select { padding: .35rem; }
  input { display: block; margin-top: .5rem; }
  details { margin: 1rem 0; }
  summary { cursor: pointer; color: var(--accent-ink); font-weight: 600; }
  .scroll { overflow-x: auto; max-height: 28rem; }
  table { border-collapse: collapse; width: 100%; font-variant-numeric: tabular-nums; }
  caption { text-align: left; font-weight: 600; margin: 1rem 0 .5rem; }
  th, td { text-align: right; padding: .6rem; border-bottom: 1px solid var(--line); }
  th:first-child { text-align: left; }
  thead { background: var(--hover); position: sticky; top: 0; }
  h3 { margin-bottom: .25rem; }
  ol { list-style: none; padding: 0; max-width: 36rem; }
  li { display: grid; grid-template-columns: 5rem 1fr 4rem; align-items: center; gap: .6rem; font-variant-numeric: tabular-nums; }
  li span:last-child { text-align: right; }
  progress { width: 100%; accent-color: var(--accent); }
</style>
