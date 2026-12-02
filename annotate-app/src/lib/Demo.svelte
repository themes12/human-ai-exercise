<script lang="ts">
  import Trial from './Trial.svelte'
  import { Session } from './session.svelte'
  import type { Drawing } from './types'
  import sample from '../data/demo-bicycle.json'

  function startPractice() {
    return new Session(0, sample as Drawing)
  }

  let session = $state.raw(startPractice())
</script>

<main>
  {#if session.finished}
    <section>
      <h1>Practice complete</h1>
      <button class="btn primary" onclick={() => session = startPractice()}>Practice again</button>
    </section>
  {:else}
    <Trial {session} />
  {/if}
  <footer>Practice drawing from the <a href="https://quickdraw.withgoogle.com/data">Quick, Draw! Dataset</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></footer>
</main>

<style>
  main { padding: 8px 16px 24px }
  section, footer { max-width: 640px; margin: 24px auto 0 }
  section button { margin-top: 16px }
  footer { color: var(--muted); font-size: 0.8rem }
</style>
