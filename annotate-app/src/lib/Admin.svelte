<script lang="ts">
  import Analysis from './Analysis.svelte'
  import { buildPlan, DATA, USERS } from './plan'
  import { download, loadUser, resetUser, syncStatus, stamp, toCsv } from './storage'
  import type { TrialRecord, UserState } from './types'

  let { onback }: { onback: () => void } = $props()

  const total = buildPlan(1).length
  let version = $state(0)
  const users = $derived.by(() => {
    void version
    void $syncStatus
    return USERS.map((u) => ({ u, s: loadUser(u) }))
  })
  const allRecords = $derived(users.flatMap(({ s }) => s?.records ?? []))

  const pct = (n: number, d: number) => (d ? `${Math.round((n / d) * 100)}%` : '–')
  function stats(rs: TrialRecord[]) {
    const n = rs.length
    const correctRs = rs.filter((r) => r.correct)
    const judged = rs.filter((r) => r.judgedCorrect).length
    const avgCorrectAt = correctRs.length
      ? `${Math.round(correctRs.reduce((a, r) => a + r.answerPercent, 0) / correctRs.length)}%`
      : '–'
    return { n, correct: correctRs.length, judged, avgCorrectAt }
  }

  const sourceRows = $derived([
    { label: 'Human drawings', st: stats(allRecords.filter((r) => r.source === 'human')) },
    { label: 'AI drawings', st: stats(allRecords.filter((r) => r.source === 'ai')) },
  ])

  function exportAllCsv() {
    download(`annotations-all-${stamp()}.csv`, toCsv(allRecords), 'text/csv;charset=utf-8')
  }
  function exportAllJson() {
    const payload = {
      format: 'annotate.export.v1',
      exportedAt: new Date().toISOString(),
      data: { datasetId: DATA.datasetId, generatedAt: DATA.generatedAt, normalization: DATA.normalization },
      users: users.map(({ s }) => s).filter((s): s is UserState => !!s),
    }
    download(`annotations-all-${stamp()}.json`, JSON.stringify(payload, null, 2), 'application/json')
  }
  function exportUserCsv(u: number, s: UserState) {
    download(`annotations-user${u}-${stamp()}.csv`, toCsv(s.records), 'text/csv;charset=utf-8')
  }
  async function reset(u: number) {
    const typed = prompt(
      `Delete all answers from participant ${u} from Firestore for all devices? This can’t be undone.\nType ${u} to confirm.`,
    )
    if (typed?.trim() === String(u)) {
      await resetUser(u)
      version++
    }
  }
</script>

<section class="admin">
  <div class="head">
    <div>
      <h1>Experiment results</h1>
      <p class="sub">Answers are stored in Cloud Firestore. Exports contain the answer key, so keep them away from participants.</p>
    </div>
    <button class="btn" onclick={onback}>Back to participant view</button>
  </div>

  <Analysis records={allRecords} />
  <h2>Participant results</h2>
  <div class="table-wrap">
    <table>
      <thead>
        <tr>
          <th scope="col">Participant</th>
          <th scope="col" class="r">Answered</th>
          <th scope="col" class="r">Word correct</th>
          <th scope="col" class="r">Avg. shown when correct</th>
          <th scope="col" class="r">Human/AI correct</th>
          <th scope="col"><span class="sr-only">Actions</span></th>
        </tr>
      </thead>
      <tbody>
        {#each users as { u, s } (u)}
          {@const st = stats(s?.records ?? [])}
          <tr class:empty={!s}>
            <th scope="row" class="num">{u}</th>
            <td class="r num">{st.n} / {total}
              {#if s?.retake}<br />Retake {s.retake.nextIndex} / {s.retake.count}{/if}
            </td>
            <td class="r num">{pct(st.correct, st.n)}</td>
            <td class="r num">{st.avgCorrectAt}</td>
            <td class="r num">{pct(st.judged, st.n)}</td>
            <td class="ops">
              {#if s}
                <button class="btn small" onclick={() => exportUserCsv(u, s)}>CSV</button>
                <button class="link danger" onclick={() => reset(u)}>Delete</button>
              {/if}
            </td>
          </tr>
        {/each}
      </tbody>
      <tfoot>
        {#each sourceRows as { label, st } (label)}
          <tr>
            <th scope="row">{label}</th>
            <td class="r num">{st.n}</td>
            <td class="r num">{pct(st.correct, st.n)}</td>
            <td class="r num">{st.avgCorrectAt}</td>
            <td class="r num">{pct(st.judged, st.n)}</td>
            <td></td>
          </tr>
        {/each}
      </tfoot>
    </table>
  </div>

  <p class="note">“Avg. shown when correct” is how much of the drawing was showing when the answer was submitted, counting only correct guesses.</p>

  <div class="actions">
    <button class="btn primary" onclick={exportAllCsv} disabled={!allRecords.length}>Export all as CSV</button>
    <button class="btn" onclick={exportAllJson} disabled={!allRecords.length}>Export all as JSON</button>
  </div>
</section>

<style>
  .admin {
    max-width: 800px;
    margin: clamp(8px, 4vh, 40px) auto 0;
  }
  .head {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 16px;
  }
  .sub {
    margin-top: 6px;
    color: var(--muted);
    max-width: 60ch;
  }
  .table-wrap {
    margin-top: 28px;
    border: 1px solid var(--line);
    border-radius: 12px;
    overflow-x: auto;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.9375rem;
  }
  th,
  td {
    padding: 12px 16px;
    text-align: left;
    white-space: nowrap;
    border-bottom: 1px solid var(--line);
  }
  thead th {
    background: var(--hover);
    color: var(--muted);
    font-size: 0.8125rem;
    font-weight: 600;
    white-space: normal; /* long English headings wrap instead of widening the table */
    vertical-align: bottom;
    line-height: 1.35;
  }
  tbody th {
    font-weight: 600;
  }
  tr.empty td {
    color: var(--muted);
  }
  .r {
    text-align: right;
  }
  .ops {
    text-align: right;
  }
  .ops .link {
    margin-left: 12px;
  }
  tfoot th,
  tfoot td {
    background: var(--hover);
    color: var(--muted);
    font-weight: 500;
  }
  tfoot tr:last-child th,
  tfoot tr:last-child td {
    border-bottom: none;
  }
  .note {
    margin-top: 12px;
    color: var(--muted);
    font-size: 0.875rem;
  }
  .actions {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    margin-top: 24px;
  }
  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  @media (max-width: 560px) {
    .head {
      flex-direction: column;
    }
  }
</style>

