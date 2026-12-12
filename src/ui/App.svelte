<script lang="ts">
  // The device: rim, glossy body, LCD in its well, three red keys and the card slot (camera).
  // Phones: the device is the whole viewport. Wide screens: phone-sized device + side panel.
  import { t } from '../i18n'
  import Keys from './Keys.svelte'
  import Reader from './Reader.svelte'
  import Screen from './Screen.svelte'
  import Sheet, { type Tab } from './Sheet.svelte'
  import SidePanel from './SidePanel.svelte'
  import { onAudioReady, unlock } from './sound'
  import { store } from './store.svelte'

  let sheetOpen = $state(false)
  let sheetTab = $state<Tab>('log')

  function pressed(event: PointerEvent) {
    const target = event.target as Element | null
    if (target?.closest?.('button:not(:disabled)')) store.pressSound()
  }

  /** Browsers keep audio off until the first tap: say so while sound is on but silent. */
  let audioReady = $state(false)
  $effect(() => onAudioReady((ready) => (audioReady = ready)))

  function openSheet(tab: Tab) {
    sheetTab = tab
    sheetOpen = true
  }
</script>

<!-- Audio may only start from a user gesture; every tap or key (re)unlocks it. -->
<!-- Browsers grant audio on pointerup/click/touchend (not pointerdown on touch screens). -->
<!-- Every on-screen button clicks when pressed down, like a real key. -->
<svelte:window
  onpointerup={unlock}
  onclick={unlock}
  ontouchend={unlock}
  onkeydown={unlock}
  onpointerdown={pressed}
/>

<div class="stage">
  <div class="device">
    <main class="body">
      <header class="head">
        <h1 class="plate">{t('device.brand')} <b>{t('device.brandMark')}</b></h1>
        <button
          type="button"
          class="gear"
          onclick={() => openSheet('log')}
          aria-label={t('device.menu')}
          title={t('device.menu')}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM19.4 13a7.6 7.6 0 0 0 0-2l2-1.6-2-3.4-2.4 1a7.4 7.4 0 0 0-1.7-1L15 3.5h-4l-.4 2.5a7.4 7.4 0 0 0-1.7 1l-2.4-1-2 3.4L6.6 11a7.6 7.6 0 0 0 0 2l-2 1.6 2 3.4 2.4-1c.5.4 1.1.8 1.7 1l.4 2.5h4l.4-2.5c.6-.2 1.2-.6 1.7-1l2.4 1 2-3.4z"
            />
          </svg>
        </button>
      </header>

      <div class="well">
        <Screen onPlayers={() => openSheet('players')} />
      </div>

      <Keys />

      <div class="reader">
        <Reader onManual={() => openSheet('cards')} paused={sheetOpen} />
      </div>

      {#if store.settings.sound && !audioReady && !store.toast}
        <p class="toast hint" role="status">{t('device.tapForSound')}</p>
      {/if}
      {#if store.toast}
        {#key store.toast}
          <p class="toast" role="status">{store.toast}</p>
        {/key}
      {/if}
    </main>
  </div>

  <div class="side">
    <SidePanel />
  </div>
</div>

<Sheet bind:open={sheetOpen} bind:tab={sheetTab} />

<style>
  .stage {
    height: 100dvh;
  }

  /* shell: light rim + glossy black body */
  .device {
    height: 100%;
    padding: 4px;
    background: linear-gradient(180deg, #f2f3f5, var(--rim) 50%, #b9bbc0);
  }

  .body {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 10px;
    height: 100%;
    padding: max(14px, env(safe-area-inset-top)) max(14px, env(safe-area-inset-right))
      max(16px, env(safe-area-inset-bottom)) max(14px, env(safe-area-inset-left));
    overflow: hidden;
    border-radius: 28px;
    background:
      linear-gradient(115deg, rgb(255 255 255 / 10%) 0%, rgb(255 255 255 / 2%) 22%, transparent 40%),
      linear-gradient(180deg, #1b1c20, var(--shell) 55%, #08080a);
    box-shadow:
      inset 0 1px 0 rgb(255 255 255 / 18%),
      inset 0 0 0 1px rgb(255 255 255 / 4%);
  }

  .head {
    display: flex;
    flex: none;
    justify-content: space-between;
    align-items: center;
    padding: 2px 8px 0;
  }

  /* debossed brand, like a moulded logo */
  .plate {
    margin: 0;
    font-size: 14px;
    font-weight: 800;
    letter-spacing: 0.34em;
    text-transform: uppercase;
    color: #6a6d77;
    text-shadow:
      0 1px 0 rgb(255 255 255 / 12%),
      0 -1px 0 rgb(0 0 0 / 90%);
  }

  .plate b {
    color: var(--red);
    text-shadow: none;
  }

  .gear {
    display: grid;
    place-content: center;
    width: 40px;
    height: 40px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: #141518;
    color: #8b8e98;
    box-shadow:
      inset 0 1px 2px rgb(0 0 0 / 80%),
      0 1px 0 rgb(255 255 255 / 8%);
  }

  .gear svg {
    width: 20px;
    height: 20px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.6;
    stroke-linejoin: round;
  }

  /* moulded well around the LCD */
  .well {
    flex: 1 1 0;
    min-height: 240px;
    padding: 10px;
    border-radius: 24px;
    background: linear-gradient(180deg, #050506, #17181c);
    box-shadow:
      inset 0 3px 8px rgb(0 0 0 / 90%),
      0 1px 0 rgb(255 255 255 / 10%);
  }

  /* the camera gets the most room: on a phone the card is held up to it */
  .reader {
    flex: 1.5 1 0;
    min-height: 180px;
  }

  .side {
    display: none;
  }

  .toast.hint {
    border-color: #3a3c44;
    pointer-events: none;
  }

  .toast {
    position: absolute;
    left: 50%;
    bottom: max(24px, env(safe-area-inset-bottom));
    z-index: 10;
    width: max-content;
    max-width: calc(100% - 40px);
    margin: 0;
    padding: 10px 16px;
    border: 1.5px solid var(--red);
    border-radius: 12px;
    background: #0d0d10;
    color: #f1f1f3;
    font-size: 15px;
    font-weight: 700;
    box-shadow: 0 10px 30px rgb(0 0 0 / 50%);
    transform: translateX(-50%);
    animation: pop 0.2s ease-out;
  }

  @keyframes pop {
    from {
      opacity: 0;
      transform: translate(-50%, 10px);
    }
  }

  @media (min-width: 900px) {
    .stage {
      display: grid;
      grid-template-columns: 400px minmax(0, 1fr);
      align-items: center;
      gap: 48px;
      max-width: 1400px;
      margin: 0 auto;
      padding: 24px 40px;
    }

    .device {
      height: min(844px, calc(100dvh - 48px));
      padding: 7px;
      border-radius: 48px;
      box-shadow: 0 30px 60px rgb(0 0 0 / 55%);
    }

    .body {
      gap: 16px;
      padding: 18px 18px 20px;
      border-radius: 42px;
    }

    .side {
      display: block;
      align-self: stretch;
    }
  }
</style>
