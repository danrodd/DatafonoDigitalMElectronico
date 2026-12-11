<script lang="ts">
  // View A "Terminal": reader, screen, keys and scoreboard, portrait phone first.
  import { t } from '../i18n'
  import { KEYS, keyBlock } from './controls'
  import Players from './Players.svelte'
  import { eventLine } from './present'
  import Reader from './Reader.svelte'
  import Screen from './Screen.svelte'
  import Sheet, { type Tab } from './Sheet.svelte'
  import { unlock } from './sound'
  import { store } from './store.svelte'

  let sheetOpen = $state(false)
  let sheetTab = $state<Tab>('log')

  const game = $derived(store.game)
  const joined = $derived(game.players.filter((p) => p.joined).length)
  const lastLine = $derived(game.log[0] ? eventLine(game.log[0]) : null)

  function openSheet(tab: Tab) {
    sheetTab = tab
    sheetOpen = true
  }
</script>

<!-- Audio may only start from a user gesture; every tap or key (re)unlocks it. -->
<!-- Browsers grant audio on pointerup/click/touchend (not pointerdown on touch screens). -->
<svelte:window onpointerup={unlock} onclick={unlock} ontouchend={unlock} onkeydown={unlock} />

<div class="app">
  <header class="top">
    <h1>
      <span class="seal" aria-hidden="true">M</span>
      {t('app.title')}
    </h1>
    <button type="button" class="menu" onclick={() => openSheet('log')} aria-label={t('app.menu')}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path
          d="M4 7h16M4 12h16M4 17h10"
          stroke="currentColor"
          stroke-width="2.2"
          stroke-linecap="round"
        />
      </svg>
    </button>
  </header>

  <main>
    <div class="unit">
      <Reader onManual={() => openSheet('cards')} />
      <Screen />

      {#if game.phase === 'play'}
        <fieldset class="keys">
          <legend class="visually-hidden">{t('keys.label')}</legend>
          {#each KEYS as key (key)}
            {@const blocked = keyBlock(game, key) !== null}
            <button
              type="button"
              class="key k-{key}"
              class:armed={key === 'undo' && store.confirmUndo}
              aria-disabled={blocked}
              onclick={() => store.press(key)}
            >
              {t(`key.${key}`)}
            </button>
          {/each}
        </fieldset>
      {:else if game.phase === 'setup'}
        <button
          type="button"
          class="big"
          aria-disabled={joined < 2}
          onclick={() => store.startGame()}
        >
          {t('setup.start')}
          {#if joined < 2}
            <small>{t('setup.needTwo')}</small>
          {/if}
        </button>
      {:else}
        <button type="button" class="big" onclick={() => store.newGameSamePlayers()}>
          {t('over.newGame')}
        </button>
      {/if}
    </div>

    <div class="board">
      <Players />
      {#if lastLine && game.phase !== 'setup'}
        <button type="button" class="ticker" onclick={() => openSheet('log')}>
          <span class="tag">{t('sheet.log')}</span>
          <span class="text">{lastLine}</span>
        </button>
      {/if}
      <button type="button" class="manual" onclick={() => openSheet('cards')}>
        {t('sheet.cards')}
      </button>
    </div>
  </main>

  {#if store.toast}
    {#key store.toast}
      <p class="toast" role="status">{store.toast}</p>
    {/key}
  {/if}

  <Sheet bind:open={sheetOpen} bind:tab={sheetTab} />
</div>

<style>
  .app {
    max-width: 30rem;
    margin: 0 auto;
    padding: max(0.6rem, env(safe-area-inset-top)) 0.75rem max(1.5rem, env(safe-area-inset-bottom));
  }

  .top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 0.6rem;
  }

  h1 {
    display: flex;
    align-items: center;
    gap: 0.55rem;
    margin: 0;
    font-family: var(--display);
    font-size: 1.35rem;
    font-weight: 600;
    font-style: italic;
    font-variation-settings: "opsz" 48;
    letter-spacing: -0.01em;
  }

  .seal {
    display: grid;
    place-items: center;
    width: 2.1rem;
    height: 2.1rem;
    border: 2px solid var(--ink);
    border-radius: 50%;
    background: repeating-conic-gradient(var(--gold-soft) 0 10deg, var(--gold) 10deg 20deg);
    font-style: normal;
    font-weight: 800;
    font-size: 1.05rem;
    box-shadow: inset 0 0 0 3px var(--paper);
  }

  .menu {
    display: grid;
    place-items: center;
    width: 2.9rem;
    height: 2.9rem;
    border: 2px solid var(--ink);
    border-radius: 12px;
    background: #fbf6ea;
    box-shadow: var(--press);
  }

  .menu svg {
    width: 1.4rem;
    height: 1.4rem;
  }

  main {
    display: flex;
    flex-direction: column;
    gap: 0.9rem;
  }

  .unit {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }

  .board {
    display: flex;
    flex-direction: column;
    gap: 0.7rem;
  }

  @media (min-width: 900px) {
    .app {
      max-width: 62rem;
    }

    main {
      display: grid;
      grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr);
      align-items: start;
      gap: 1.5rem;
    }
  }

  /* keys: letterpress buttons, lit when they apply */
  .keys {
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 0.5rem;
  }

  .key {
    min-height: 3.6rem;
    padding: 0.2rem;
    border: 2px solid var(--ink);
    border-radius: 12px;
    background: #fbf6ea;
    box-shadow: var(--press);
    font-weight: 800;
    font-size: clamp(0.82rem, 3.6vw, 1rem);
    line-height: 1.05;
    transition:
      transform 0.08s,
      box-shadow 0.08s,
      opacity 0.2s;
  }

  .key:active:not([aria-disabled="true"]) {
    transform: translateY(3px);
    box-shadow: 0 0 0 var(--ink);
  }

  .key[aria-disabled="true"] {
    border-style: dashed;
    background: transparent;
    box-shadow: none;
    color: var(--ink-soft);
    opacity: 0.6;
  }

  .k-go:not([aria-disabled="true"]) {
    background: var(--gold-soft);
  }

  .k-bid20,
  .k-bid100 {
    font-family: var(--display);
    font-size: 1.35rem;
    font-variant-numeric: lining-nums;
  }

  .k-bid20:not([aria-disabled="true"]),
  .k-bid100:not([aria-disabled="true"]),
  .k-auction:not([aria-disabled="true"]) {
    background: var(--ink);
    color: var(--glow);
  }

  .k-exit:not([aria-disabled="true"]) {
    background: var(--ok);
    color: #fff;
  }

  .key.armed {
    background: var(--red);
    color: #fff;
  }

  .big {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    min-height: 4rem;
    border: 2px solid var(--ink);
    border-radius: var(--radius);
    background: var(--ink);
    color: var(--paper);
    font-family: var(--display);
    font-size: 1.5rem;
    font-weight: 700;
    box-shadow: 0 4px 0 var(--gold);
  }

  .big small {
    font-family: var(--sans);
    font-size: 0.85rem;
    font-weight: 500;
    opacity: 0.85;
  }

  .big[aria-disabled="true"] {
    background: transparent;
    color: var(--ink);
    border-style: dashed;
    box-shadow: none;
  }

  .ticker {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    min-height: 2.75rem;
    padding: 0.3rem 0.7rem;
    border: 0;
    border-top: 2px solid var(--ink);
    border-bottom: 2px solid var(--ink);
    background: transparent;
    text-align: left;
  }

  .tag {
    flex: none;
    padding: 0.1rem 0.45rem;
    border-radius: 4px;
    background: var(--ink);
    color: var(--paper);
    font-size: 0.7rem;
    font-weight: 700;
    letter-spacing: 0.1em;
    text-transform: uppercase;
  }

  .text {
    overflow: hidden;
    font-size: 0.92rem;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .manual {
    align-self: center;
    min-height: 2.75rem;
    padding: 0 1.1rem;
    border: 0;
    background: transparent;
    font-weight: 700;
    text-decoration: underline;
    text-underline-offset: 4px;
  }

  .toast {
    position: fixed;
    left: 50%;
    bottom: max(1.2rem, env(safe-area-inset-bottom));
    z-index: 10;
    width: max-content;
    max-width: calc(100% - 2rem);
    margin: 0;
    padding: 0.75rem 1.1rem;
    border: 2px solid var(--red);
    border-radius: 12px;
    background: var(--ink);
    color: var(--glow);
    font-weight: 600;
    box-shadow: 0 10px 30px rgb(0 0 0 / 35%);
    transform: translateX(-50%);
    animation: pop 0.2s ease-out;
  }

  @keyframes pop {
    from {
      opacity: 0;
      transform: translate(-50%, 10px);
    }
  }
</style>
