<script lang="ts">
  import { onDestroy, tick } from 'svelte'
  import { expoOut } from 'svelte/easing'
  import { fly } from 'svelte/transition'
  import DrawingCanvas from './DrawingCanvas.svelte'
  import { CATEGORY_LABEL, hasThai, STEPS } from './plan'
  import type { Session } from './session.svelte'
  import type { Source } from './types'

  let { session }: { session: Session } = $props()

  const reduceMotion =
    typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
  const CONFIRM_MS = reduceMotion ? 0 : 280

  let draft = $state('')
  let input: HTMLInputElement | undefined = $state()
  let picked = $state<Source | null>(null)
  let lastWrong = $state<string | null>(null) // set right after a wrong guess, to switch the help line

  const c = $derived(session.current!)
  const trial = $derived(session.trial!)
  const drawing = $derived(session.drawing!)
  const answered = $derived(c.answer !== undefined)
  const fraction = $derived(answered ? 1 : c.step / STEPS)
  const cat = $derived(CATEGORY_LABEL[trial.category])
  const thaiInput = $derived(hasThai(draft))
  const lastCheckpoint = $derived(c.step >= STEPS)

  // new trial -> clear the text box and focus it
  let lastIndex = -1
  $effect(() => {
    if (c.index !== lastIndex) {
      lastIndex = c.index
      draft = ''
      picked = null
      lastWrong = null
      tick().then(() => input?.focus())
    }
  })

  function reveal() {
    session.reveal()
    lastWrong = null
    input?.focus()
  }

  function submit(e: SubmitEvent) {
    e.preventDefault()
    if (thaiInput) return
    const guess = draft.trim()
    const result = session.submitAnswer(draft)
    if (result === 'wrong') {
      // the next checkpoint is open: clear the box for another try
      lastWrong = guess
      draft = ''
      input?.focus()
    }
  }

  let timer: ReturnType<typeof setTimeout>
  onDestroy(() => clearTimeout(timer))

  function judge(src: Source) {
    if (picked) return // one choice; also stops a double click from skipping the next drawing
    picked = src
    const at = new Date().toISOString()
    timer = setTimeout(() => session.judge(src, at), CONFIRM_MS)
  }
</script>

{#key c.index}
  <section class="q" in:fly={{ y: 16, duration: reduceMotion ? 0 : 240, easing: expoOut }}>
    <h1>{answered ? 'Who drew this?' : 'What word is this drawing?'}</h1>
    <p class="desc">
      <!-- only the word type: no guesses, no right/wrong status (the user's call) -->
      <span class="type">Word type: <span class="tag">{cat}</span></span>
    </p>

    <div class="frame">
      <DrawingCanvas drawingKey={drawing.id} strokes={drawing.strokes} {fraction} />
      {#if answered}
        <span class="full">Full drawing</span>
      {/if}
    </div>

    {#if !answered}
      <div class="reveal">
        <div
          class="meter"
          role="meter"
          aria-label="How much of the drawing is shown"
          aria-valuemin="0"
          aria-valuemax="100"
          aria-valuenow={c.step * 10}
        >
          {#each Array(STEPS) as _, i}
            <span class:on={i < c.step}></span>
          {/each}
        </div>
        <span class="pct">Showing <b class="num">{c.step * 10}%</b></span>
        <button type="button" class="btn more" onclick={reveal} disabled={c.step >= STEPS}>
          {c.step >= STEPS ? 'Fully shown' : 'Show more +10%'}
        </button>
      </div>

      <form class="answer" onsubmit={submit}>
        <label class="sr-only" for="answer">Your answer, in English</label>
        <div class="row">
          <input
            id="answer"
            class="field"
            bind:this={input}
            bind:value={draft}
            lang="en"
            autocomplete="off"
            autocapitalize="off"
            spellcheck="false"
            placeholder="Type your answer, e.g. apple"
            aria-invalid={thaiInput}
            aria-describedby="answer-help"
          />
          <button class="btn primary" type="submit" disabled={!draft.trim() || thaiInput}>Submit</button>
        </div>
        <p class="help" id="answer-help" class:error={thaiInput} role={thaiInput ? 'alert' : undefined}>
          {#if thaiInput}
            Your keyboard is set to Thai. Switch to English and type again.
          {:else}
            {#if lastWrong}
              <span>{lastCheckpoint ? 'This is your last guess.' : 'Here’s 10% more. Try again.'}</span>
            {:else if lastCheckpoint}
              <span>Press <span class="kbd">Enter</span> to submit. This is your last guess.</span>
            {:else}
              <span>Press <span class="kbd">Enter</span> to submit. A wrong guess shows 10% more.</span>
            {/if}
            {#if c.step >= STEPS}
              <button type="button" class="link" onclick={() => session.giveUp()}>Don’t know / skip</button>
            {/if}
          {/if}
        </p>
      </form>
    {:else}
      <div class="choices" role="group" aria-label="Who drew this?">
        {#each [{ id: 'human', label: 'A person' }, { id: 'ai', label: 'An AI' }] as const as opt (opt.id)}
          <button
            type="button"
            class="choice"
            class:picked={picked === opt.id}
            class:dim={picked !== null && picked !== opt.id}
            disabled={picked !== null}
            aria-pressed={picked === opt.id}
            onclick={() => judge(opt.id)}
          >
            <span>{opt.label}</span>
            <svg class="check" viewBox="0 0 20 20" aria-hidden="true">
              <path d="M5 10.5l3.2 3.2L15 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </button>
        {/each}
      </div>
      <p class="help">Choosing moves you straight to the next drawing.</p>
    {/if}

    {#if session.planMismatch}
      <p class="warn">The drawing data was rebuilt after this participant started, so the order may not match earlier answers. Tell the organizer before you continue.</p>
    {/if}
  </section>
{/key}

<style>
  .q {
    width: 100%;
    max-width: 640px;
    margin: clamp(4px, 3vh, 32px) auto 0;
  }
  .desc {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 12px;
    margin-top: 8px;
    color: var(--muted);
  }
  .type {
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }
  .tag {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    height: 28px;
    padding: 0 10px;
    border: 1px solid var(--line);
    border-radius: 6px;
    color: var(--text);
    font-size: 0.875rem;
    font-weight: 600;
  }
  .frame {
    position: relative;
    display: flex;
    justify-content: center;
    /* never taller than wide, so the square canvas is never squeezed on a phone */
    height: min(clamp(240px, calc(100dvh - 380px), 420px), calc(100vw - 32px));
    margin-top: 20px;
    border: 1px solid var(--line);
    border-radius: 12px;
    background: #fff;
    overflow: hidden;
  }
  .full {
    position: absolute;
    top: 12px;
    left: 12px;
    padding: 2px 8px;
    border-radius: 4px;
    background: var(--hover);
    border: 1px solid var(--line);
    color: var(--muted);
    font-size: 0.8125rem;
  }
  .reveal {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-top: 16px;
  }
  .meter {
    display: flex;
    gap: 3px;
  }
  .meter span {
    width: 14px;
    height: 6px;
    border-radius: 2px;
    background: var(--line);
    transition: background-color 0.12s;
  }
  .meter span.on {
    background: var(--accent);
  }
  .pct {
    color: var(--muted);
    font-size: 0.9375rem;
  }
  .pct b {
    color: var(--text);
    font-weight: 600;
  }
  .more {
    margin-left: auto;
    height: 40px;
    padding: 0 16px;
  }
  .answer {
    margin-top: 16px;
  }
  .row {
    display: flex;
    gap: 8px;
  }
  .row .field {
    flex: 1;
    min-width: 0;
  }
  .help {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 20px;
    margin-top: 8px;
    min-height: 1.5em;
    color: var(--muted);
    font-size: 0.875rem;
  }
  .help.error {
    color: var(--danger);
    font-weight: 500;
  }
  /* stacked full-width rows, label left and check slot right, like a form tool's choice list */
  .choices {
    display: grid;
    gap: 8px;
    margin-top: 16px;
  }
  .choice {
    display: flex;
    align-items: center;
    justify-content: space-between;
    width: 100%;
    height: 52px;
    padding: 0 16px 0 20px;
    text-align: left;
    border: 1px solid var(--accent-edge);
    border-radius: var(--radius);
    background: var(--accent-tint);
    color: var(--accent-ink);
    font-size: 1.125rem;
    font-weight: 600;
    cursor: pointer;
    transition:
      background-color 0.12s,
      border-color 0.12s,
      color 0.12s,
      opacity 0.2s;
  }
  .choice:hover:not(:disabled) {
    background: #dbeafe;
    border-color: #93c5fd;
  }
  .choice:disabled {
    cursor: default;
  }
  .choice.picked {
    background: var(--accent);
    border-color: var(--accent);
    color: #fff;
  }
  .choice.dim {
    opacity: 0.45;
  }
  .check {
    flex: none;
    width: 20px;
    height: 20px;
    opacity: 0;
    transform: scale(0.6);
    transition:
      opacity 0.15s,
      transform 0.25s var(--ease-out);
  }
  .choice.picked .check {
    opacity: 1;
    transform: none;
  }
  .warn {
    margin-top: 16px;
    padding: 10px 12px;
    border-radius: var(--radius);
    background: var(--danger-tint);
    color: #991b1b;
    font-size: 0.875rem;
  }
  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  @media (max-width: 520px) {
    h1 {
      font-size: 1.5rem;
    }
    .reveal {
      flex-wrap: wrap;
    }
    .more {
      flex-basis: 100%;
      margin-left: 0;
    }
  }
</style>
