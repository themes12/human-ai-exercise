<script lang="ts">
  import { buildPlan, DATA, STEPS } from './plan'

  let { onstart }: { onstart: (user: number) => void } = $props()

  let value = $state('')
  const user = $derived(/^[1-5]$/.test(value.trim()) ? Number(value.trim()) : null)
  const total = buildPlan(1).length
  const showError = $derived(value.trim() !== '' && user === null)

  function submit(e: SubmitEvent) {
    e.preventDefault()
    if (user) onstart(user)
  }
</script>

<section class="welcome">
  <h1>Look at a drawing, then guess the word</h1>
  <p class="lead">Each drawing appears a little at a time. Guess the word, then say whether you think a person or an AI drew it.</p>

  <ol class="steps">
    <li><span>There are <b class="num">{total}</b> drawings ({DATA.words.length} words, 2 drawings each). Each one tells you its word type: noun, verb or adjective.</span></li>
    <li><span>Each drawing starts at 10% and grows in steps of 10%, up to {STEPS - 1} more times until the whole drawing is visible. Press <b>Show more</b> to go to the next step without guessing.</span></li>
    <li><span>Type your guess in <b>English</b>. You get <b>one guess at each step</b>. A wrong guess shows the next 10% and you can try again. Capital letters don’t matter.</span></li>
    <li><span>When you guess right, or after your last guess on the whole drawing, choose whether <b>a person</b> or <b>an AI</b> drew it.</span></li>
  </ol>

  <form onsubmit={submit}>
    <label for="user">Your participant number</label>
    <div class="row">
      <input
        id="user"
        class="field num"
        inputmode="numeric"
        autocomplete="off"
        maxlength="1"
        placeholder="1–5"
        bind:value
        aria-invalid={showError}
        aria-describedby="user-help"
      />
      <button class="btn primary" type="submit" disabled={!user}>
        Start or continue
      </button>
    </div>
    <p class="help" id="user-help" class:error={showError}>
      {#if showError}
        Enter a number from 1 to 5.
      {:else}
        Press <span class="kbd">Enter</span> to start
      {/if}
    </p>
  </form>
</section>

<style>
  .welcome {
    max-width: 560px;
    margin: clamp(16px, 8vh, 88px) auto 0;
  }
  h1 {
    font-size: 2.25rem;
  }
  .lead {
    margin-top: 8px;
    color: var(--muted);
    font-size: 1.0625rem;
    max-width: 60ch;
    text-wrap: pretty;
  }
  .steps {
    margin: 28px 0 0;
    padding: 0;
    list-style: none;
    counter-reset: step;
    display: grid;
    gap: 12px;
  }
  .steps li {
    counter-increment: step;
    display: grid;
    grid-template-columns: 28px 1fr;
    gap: 12px;
    line-height: 1.6;
    text-wrap: pretty;
  }
  .steps li::before {
    content: counter(step);
    display: grid;
    place-items: center;
    width: 24px;
    height: 24px;
    margin-top: 1px;
    border-radius: 50%;
    background: var(--hover);
    border: 1px solid var(--line);
    color: var(--muted);
    font-size: 0.8125rem;
    font-weight: 600;
  }
  .steps b {
    font-weight: 600;
  }
  form {
    margin-top: 36px;
    padding-top: 28px;
    border-top: 1px solid var(--line);
  }
  label {
    display: block;
    margin-bottom: 8px;
    font-weight: 600;
  }
  .row {
    display: flex;
    gap: 8px;
  }
  input {
    width: 96px;
    text-align: center;
    font-size: 1.25rem;
    font-weight: 600;
  }
  .row .btn {
    min-width: 160px;
  }
  .help {
    margin-top: 8px;
    min-height: 1.5em;
    color: var(--muted);
    font-size: 0.875rem;
  }
  .help.error {
    color: var(--danger);
    font-weight: 500;
  }
</style>
