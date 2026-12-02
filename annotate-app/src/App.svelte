<script lang="ts">
  import { onMount } from 'svelte'
  import { deviceUser } from './lib/firebase'
  import { isOrganizer, refreshParticipant, refreshUsers, retrySave, syncError, syncStatus } from './lib/storage'
  import Demo from './lib/Demo.svelte'
  import Admin from './lib/Admin.svelte'
  import Done from './lib/Done.svelte'
  import Login from './lib/Login.svelte'
  import { Session } from './lib/session.svelte'
  import { activeUserKey, getActiveUser, setActiveUser } from './lib/storage'
  import Trial from './lib/Trial.svelte'

  let session = $state.raw<Session | null>(null)
  let demoOpen = $state(location.hash === '#demo')
  let adminOpen = $state(location.hash === '#admin')
  let phase = $state<'loading' | 'ready' | 'error'>('loading')
  let message = $state('')
  let generation = 0
  let participantChanged = $state(false)

  async function openView() {
    const token = ++generation
    phase = 'loading'
    message = ''
    try {
      const admin = location.hash === '#admin'
      demoOpen = location.hash === '#demo'
      if (demoOpen) {
        adminOpen = false
        session = null
        phase = 'ready'
        return
      }
      const active = getActiveUser()
      if (admin || active) {
        const user = await deviceUser()
        if (admin) {
          if (!await isOrganizer(user.uid)) {
            throw new Error(`This device needs organizer access. Device UID: ${user.uid}`)
          }
          await refreshUsers()
        } else if (active) {
          await refreshParticipant(active)
        }
      }
      if (token !== generation) return
      adminOpen = admin
      session = !admin && active ? new Session(active) : null
      phase = 'ready'
    } catch (error) {
      if (token !== generation) return
      message = String(error)
      phase = 'error'
    }
  }

  onMount(() => {
    void openView()
    const navigate = () => {
      if ($syncStatus === 'ready') void openView()
    }
    const warn = (e: BeforeUnloadEvent) => {
      if ($syncStatus !== 'ready') {
        e.preventDefault()
        e.returnValue = ''
      }
    }
    const syncParticipant = (event: StorageEvent) => {
      if (event.storageArea === localStorage && (event.key === activeUserKey || event.key === null)) {
        participantChanged = true
      }
    }
    window.addEventListener('storage', syncParticipant)
    window.addEventListener('hashchange', navigate)
    window.addEventListener('beforeunload', warn)
    return () => {
      window.removeEventListener('storage', syncParticipant)
      window.removeEventListener('hashchange', navigate)
      window.removeEventListener('beforeunload', warn)
    }
  })

  $effect(() => {
    if (phase === 'ready' && $syncStatus === 'ready' && (adminOpen !== (location.hash === '#admin') || demoOpen !== (location.hash === '#demo'))) void openView()
  })

  $effect(() => {
    if (participantChanged && $syncStatus === 'ready') {
      participantChanged = false
      if (!['#admin', '#demo'].includes(location.hash)) void openView()
    }
  })

  function closeAdmin() {
    history.replaceState(history.state, '', location.pathname + location.search)
    void openView()
  }
  function start(u: number) {
    setActiveUser(u)
    void openView()
  }
  function exit() {
    setActiveUser(null)
    session = null
  }

  const inSession = $derived(!!session && !adminOpen)
  const position = $derived(
    session ? Math.min(session.doneCount + (session.finished ? 0 : 1), session.total) : 0,
  )
</script>

{#if demoOpen}
  <Demo />
{:else if phase === 'loading'}
  <main class="loading">
    <div role="status" aria-label="Loading">
      <span class="spinner" aria-hidden="true"></span>
    </div>
  </main>
{:else if phase !== 'ready'}
  <main>
    {#if message}<p role="alert">{message}</p>{/if}
    {#if phase === 'error'}<button class="btn" onclick={openView}>Retry loading</button>{/if}
    {#if location.hash === '#admin'}
      <button class="btn" onclick={closeAdmin}>Back</button>
    {:else}
      <button class="btn" onclick={() => { exit(); void openView() }}>Logout</button>
    {/if}
  </main>
{:else}
{#if $syncStatus === 'failed' || $syncStatus === 'conflict'}
  <p role="alert">Changes have not been confirmed. {$syncError}</p>
  {#if $syncStatus === 'failed'}
    <button class="btn" onclick={retrySave}>Retry save</button>
  {:else}
    <button class="btn" onclick={() => location.reload()}>Reload saved answers</button>
  {/if}
{/if}
<div inert={$syncStatus !== 'ready'}>
{#if inSession && session}
  <div
    class="progress"
    role="progressbar"
    aria-label="Progress"
    aria-valuemin="0"
    aria-valuemax={session.total}
    aria-valuenow={session.doneCount}
  >
    <div style:transform="scaleX({session.doneCount / session.total})"></div>
  </div>
{/if}

{#if (inSession && session) || adminOpen}
<header class="top">
  {#if inSession && session}
    <span class="who">
      {#if !session.finished}
        <span class="num count"><b>{position}</b> / {session.total}</span>
        <span class="sep" aria-hidden="true"></span>
      {/if}
      <span>Participant <b class="num">{session.user}</b></span>
      <button class="link" onclick={exit}>Logout</button>
    </span>
  {:else if adminOpen}
    <span class="who">Organizer</span>
  {/if}
</header>
{/if}

<main>
  {#if adminOpen}
    <Admin onback={closeAdmin} />
  {:else if !session}
    <Login onstart={start} />
  {:else if session.finished}
    {#if $syncStatus === 'ready'}<Done {session} onexit={exit} />{/if}
  {:else if session.current}
    {#key session.user}
      <Trial {session} />
    {/key}
  {/if}
</main>
</div>
{/if}

<style>
  .loading {
    min-height: 100dvh;
    display: grid;
    place-items: center;
  }
  .spinner {
    display: block;
    width: 32px;
    height: 32px;
    border: 3px solid var(--line);
    border-top-color: var(--accent);
    border-radius: 50%;
    animation: spin 0.8s linear infinite;
  }
  @keyframes spin {
    to { transform: rotate(1turn); }
  }
  @media (prefers-reduced-motion: reduce) {
    .spinner { animation: none; }
  }
  .progress {
    position: fixed;
    inset: 0 0 auto;
    height: 4px;
    background: var(--line);
    z-index: 10;
  }
  .progress div {
    height: 100%;
    background: var(--accent);
    transform-origin: left;
    transition: transform 0.4s var(--ease-out);
  }
  .top {
    height: 60px;
    padding: 4px 24px 0;
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 16px;
  }
  .who {
    display: flex;
    align-items: center;
    gap: 12px;
    color: var(--muted);
    font-size: 0.9375rem;
  }
  .who b {
    color: var(--text);
    font-weight: 600;
  }
  .sep {
    width: 1px;
    height: 16px;
    background: var(--line);
  }
  main {
    padding: 8px 16px 24px;
  }
</style>
