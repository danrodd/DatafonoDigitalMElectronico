<script lang="ts" module>
  export type Tab = 'log' | 'cards' | 'settings'
</script>

<script lang="ts">
  // Bottom sheet (side sheet on wide screens): Historial, Tarjetas manuales, Ajustes.
  import { ALL_CARDS, type CardId, parseCard } from '../domain/cards'
  import { t } from '../i18n'
  import { eventLine, eventName, eventTypeName, groupOf, playerName, propertyName } from './present'
  import Settings from './Settings.svelte'
  import { store } from './store.svelte'

  let { open = $bindable(false), tab = $bindable<Tab>('log') }: { open: boolean; tab: Tab } =
    $props()

  let dialog: HTMLDialogElement
  const TABS: Tab[] = ['log', 'cards', 'settings']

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

    <div class="body" id="panel" role="tabpanel" aria-labelledby="tab-{tab}">
      {#if tab === 'log'}
        {#if store.game.log.length === 0}
          <p class="muted">{t('log.empty')}</p>
        {:else}
          <ol class="log">
            {#each store.game.log as event, i (i)}
              <li>{eventLine(event)}</li>
            {/each}
          </ol>
        {/if}
      {:else if tab === 'cards'}
        <p class="muted">{t('cards.help')}</p>
        <h3>{t('cards.bank')}</h3>
        <div class="grid">
          {#each byKind('bank') as id, i (id)}
            <button
              type="button"
              class="card bank"
              style:--c="var(--p{i})"
              onclick={() => tapCard(id)}
            >
              <b>{id}</b><span>{playerName(i)}</span>
            </button>
          {/each}
        </div>
        <h3>{t('cards.deeds')}</h3>
        <div class="grid">
          {#each byKind('deed') as id, k (id)}
            <button
              type="button"
              class="card deed"
              style:--g="var(--g-{groupOf(k)})"
              onclick={() => tapCard(id)}
            >
              <b>{id}</b><span>{propertyName(k)}</span>
            </button>
          {/each}
        </div>
        <h3>{t('cards.events')}</h3>
        <div class="grid">
          {#each byKind('event') as id, k (id)}
            <button type="button" class="card event" onclick={() => tapCard(id)}>
              <b>{id}</b><span>{eventName(k)}</span><small>{eventTypeName(k)}</small>
            </button>
          {/each}
        </div>
      {:else}
        <Settings />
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
    box-shadow: 0 -12px 40px rgb(0 0 0 / 30%);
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
    background: rgb(12 37 32 / 55%);
    backdrop-filter: blur(2px);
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
    border-bottom: 2px solid var(--ink);
  }

  .tabs {
    display: flex;
    flex: 1;
    gap: 0.25rem;
  }

  [role="tab"] {
    flex: 1;
    min-height: 2.9rem;
    padding: 0 0.4rem;
    border: 2px solid transparent;
    border-bottom: 0;
    border-radius: 12px 12px 0 0;
    background: transparent;
    font-weight: 700;
    font-size: 0.92rem;
    color: var(--ink-soft);
  }

  [role="tab"][aria-selected="true"] {
    border-color: var(--ink);
    background: #fbf6ea;
    color: var(--ink);
    margin-bottom: -2px;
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
    background: #fbf6ea;
  }

  h3 {
    margin: 1.1rem 0 0.5rem;
    font-family: var(--display);
    font-size: 1.15rem;
    font-weight: 600;
  }

  .muted {
    margin: 0;
    color: var(--ink-soft);
  }

  .log {
    margin: 0;
    padding: 0;
    list-style: none;
    counter-reset: line;
  }

  .log li {
    padding: 0.5rem 0;
    border-bottom: 1px dashed var(--paper-3);
    line-height: 1.3;
  }

  .log li:first-child {
    font-weight: 700;
  }

  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(6.6rem, 1fr));
    gap: 0.45rem;
  }

  .card {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 0.1rem;
    min-height: 3.6rem;
    padding: 0.4rem 0.55rem;
    border: 1.5px solid var(--ink);
    border-radius: 10px;
    background: var(--paper);
    text-align: left;
    box-shadow: 0 2px 0 var(--ink);
  }

  .card:active {
    transform: translateY(2px);
    box-shadow: none;
  }

  .card b {
    font-family: var(--display);
    font-size: 0.95rem;
  }

  .card span {
    font-size: 0.8rem;
    line-height: 1.15;
  }

  .card small {
    font-size: 0.72rem;
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--ink-soft);
  }

  .bank {
    border-left: 8px solid var(--c);
  }

  .deed {
    border-top: 8px solid var(--g);
  }

  .event {
    background: repeating-linear-gradient(-45deg, var(--paper) 0 8px, var(--paper-2) 8px 16px);
  }
</style>
