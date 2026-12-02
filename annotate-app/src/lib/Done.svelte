<script lang="ts">
  import type { Session } from './session.svelte'

  // No export here: the CSV holds the answer key, and the next participant uses this same computer.
  // The organizer exports from #admin.
  let { session, onexit }: { session: Session; onexit: () => void } = $props()
</script>

<!-- the end screen sits in the same column as the questions, like a form's closing page -->
<section class="done">
  <h1>All done. Thank you for taking part.</h1>
  <p class="desc">
    Participant <b class="num">{session.user}</b> answered all <b class="num">{session.total}</b> drawings.
    The answers are saved in Cloud Firestore.
  </p>
  <p class="next">Log out when you are ready to pass the computer to the next participant.</p>
  <button class="btn primary" onclick={onexit}>Logout</button>
</section>

<style>
  .done {
    max-width: 640px;
    margin: clamp(16px, 10vh, 112px) auto 0;
  }
  .desc {
    margin-top: 8px;
    color: var(--muted);
    font-size: 1.0625rem;
  }
  .desc b {
    color: var(--text);
    font-weight: 600;
  }
  .next {
    margin-top: 28px;
    padding-top: 24px;
    border-top: 1px solid var(--line);
  }
  .btn {
    margin-top: 16px;
    min-width: 200px;
  }
</style>
