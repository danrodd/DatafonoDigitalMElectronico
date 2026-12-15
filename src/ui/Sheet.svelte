<script lang="ts" module>
  export type Tab = 'log' | 'players' | 'cards' | 'settings'
</script>

<script lang="ts">
  // Bottom sheet (side sheet on wide screens): Historial, Jugadores, Tarjetas manuales, Ajustes.
  import { ALL_CARDS, type CardId, parseCard } from '../domain/cards'
  import { t } from '../i18n'
  import Card from './Card.svelte'
  import Players from './Players.svelte'
  import { eventLine, visibleLog } from './present'
  import Settings from './Settings.svelte'
  import { store } from './store.svelte'

  let { open = $bindable(false), tab = $bindable<Tab>('log') }: { open: boolean; tab: Tab } =
    $props()

  let dialog: HTMLDialogElement
  const TABS: Tab[] = ['log', 'players', 'cards', 'settings']
  /** Tabs opened at least once; they stay mounted so switching back costs nothing. */
  let visited = $state(new Set<Tab>())

  $effect(() => {
    if (open && !visited.has(tab)) visited = new Set([...visited, tab])
  })

  // Mount every tab while the phone is idle, so the first open of a heavy tab (about 300 card
  // buttons) does not cost a slow frame at the moment of the tap.
  $effect(() => {
    if (typeof requestIdleCallback !== 'function') return
    const id = requestIdleCallback(() => (visited = new Set(TABS)), { timeout: 3000 })
    return () => cancelIdleCallback(id)
  })

  $effect(() => {
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  })

  const byKind = (kind: 'bank' | 'deed' | 'event') =>
    ALL_CARDS.filter((id) => parseCard(id).kind === kind)

  function tapCard(id: CardId) {
    store.scan(id)
    open = false
  }
</script>

<!-- Escape closes the dialog natively; the click only catches taps on the backdrop. -->
<!-- biome-ignore lint/a11y/useKeyWithClickEvents: keyboard users close it with Escape -->
<dialog
  bind:this={dialog}
  onclose={() => (open = false)}
  onclick={(e) => {
    if (e.target === dialog) open = false
  }}
>
  <div class="sheet">
    <header>
      <div class="tabs" role="tablist">
        {#each TABS as id (id)}
          <button
            type="button"
            role="tab"
            id="tab-{id}"
            aria-selected={tab === id}
            aria-controls="panel"
            onclick={() => (tab = id)}
          >
            {t(`sheet.${id}`)}
          </button>
        {/each}
      </div>
      <button
        type="button"
        class="close"
        onclick={() => (open = false)}
        aria-label={t('sheet.close')}
      >
        ×
      </button>
    </header>

    <!-- Visited tabs stay mounted (hidden): coming back to Cards or Settings is instant. -->
    <div class="body" id="panel" role="tabpanel" aria-labelledby="tab-{tab}">
      <div hidden={tab !== 'log'}>
        {#if store.game.log.length === 0}
          <p class="muted">{t('log.empty')}</p>
        {:else if tab === 'log'}
          <ol class="log">
            {#each visibleLog(store.game.log) as event, i (i)}
              <li>{eventLine(event)}</li>
            {/each}
          </ol>
        {/if}
      </div>
      {#if visited.has('players')}
        <div hidden={tab !== 'players'}><Players /></div>
      {/if}
      {#if visited.has('cards')}
        <div hidden={tab !== 'cards'}>
          <p class="muted">{t('cards.help')}</p>
          {#each [
            ['bank', 'cards.bank'],
            ['deed', 'cards.deeds'],
            ['event', 'cards.events'],
          ] as const as [kind, title] (kind)}
            <h3>{t(title)}</h3>
            <div class="grid">
              {#each byKind(kind) as id (id)}
                <Card {id} size="mini" onclick={() => tapCard(id)} />
              {/each}
            </div>
          {/each}
        </div>
      {/if}
      {#if visited.has('settings')}
        <div hidden={tab !== 'settings'}><Settings /></div>
      {/if}
    </div>
  </div>
</dialog>

<style>
  dialog {
    width: 100%;
    max-width: 34rem;
    height: min(86dvh, 52rem);
    margin: auto auto 0;
    padding: 0;
    border: 0;
    border-radius: 20px 20px 0 0;
    background: var(--paper);
    color: var(--ink);
    box-shadow: 0 -12px 40px rgb(0 0 0 / 50%);
  }

  dialog[open] {
    animation: rise 0.25s ease-out;
  }

  @keyframes rise {
    from {
      transform: translateY(30%);
      opacity: 0;
    }
  }

  dialog::backdrop {
    /* no blur: with the live camera behind, it would be redrawn on every video frame */
    background: rgb(0 0 0 / 65%);
  }

  @media (min-width: 900px) {
    dialog {
      height: 100dvh;
      max-height: none;
      margin: 0 0 0 auto;
      border-radius: 20px 0 0 20px;
    }
  }

  .sheet {
    display: flex;
    flex-direction: column;
    height: 100%;
  }

  header {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.75rem 0.75rem 0;
    border-bottom: 1px solid var(--paper-3);
  }

  .tabs {
    display: flex;
    flex: 1;
    gap: 0.25rem;
    overflow-x: auto;
  }

  [role="tab"] {
    flex: 1;
    min-height: 2.9rem;
    padding: 0 0.5rem;
    border: 0;
    border-bottom: 3px solid transparent;
    background: transparent;
    font-weight: 700;
    font-size: 0.88rem;
    white-space: nowrap;
    color: var(--ink-soft);
  }

  [role="tab"][aria-selected="true"] {
    border-bottom-color: var(--red);
    color: var(--ink);
  }

  .close {
    width: 2.75rem;
    height: 2.75rem;
    border: 0;
    border-radius: 50%;
    background: transparent;
    font-size: 1.8rem;
    line-height: 1;
  }

  .body {
    flex: 1;
    overflow-y: auto;
    padding: 0.9rem 1rem 2rem;
  }

  h3 {
    margin: 1.2rem 0 0.6rem;
    font-size: 0.8rem;
    font-weight: 800;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    color: var(--ink-soft);
  }

  .muted {
    margin: 0;
    color: var(--ink-soft);
  }

  .log {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .log li {
    padding: 0.5rem 0;
    border-bottom: 1px solid var(--paper-2);
    line-height: 1.3;
  }

  .log li:first-child {
    font-weight: 700;
  }

  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(6.4rem, 1fr));
    gap: 0.6rem;
  }
</style>
