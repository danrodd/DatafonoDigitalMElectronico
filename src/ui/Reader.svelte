<script lang="ts">
  // Card slot: camera preview filling the slot, with the reading frame and an LED
  // (red blinking while reading, blue flash after a read, off with the camera off), plus on/off,
  // flip, torch and clear messages when the camera cannot run (manual cards keep it playable).
  import { onMount } from 'svelte'
  import { Camera, type CameraProblem, GUIDE_INSET } from '../camera/camera'
  import { t } from '../i18n'
  import { cardName } from './present'
  import { store } from './store.svelte'

  let { onManual, paused = false }: { onManual: () => void; paused?: boolean } = $props()

  /** How long the name of a card just read stays on the preview. */
  const READ_CONFIRM_MS = 1400
  /** Haptic tick on a successful read. */
  const READ_VIBRATION_MS = 40

  let video: HTMLVideoElement
  let camera: Camera | undefined
  let status = $state<'off' | 'starting' | 'on' | CameraProblem>('off')
  let torch = $state(false)
  let torchSupported = $state(false)
  let read = $state<string | null>(null)
  let hits = $state(0)
  let readTimer: ReturnType<typeof setTimeout> | undefined
  /** Bumped by every start/stop: only the latest start may set the status. */
  let startRequest = 0

  const live = $derived(status === 'on' || status === 'starting')
  const problem = $derived(
    status === 'insecure' || status === 'denied' || status === 'noCamera' || status === 'failed'
      ? status
      : null,
  )
  const led = $derived(read ? 'ok' : live ? 'reading' : 'off')
  /** The guide frame marks the reading area: the visible picture less the guide inset. */
  const area = `inset:${GUIDE_INSET * 100}%`

  async function start() {
    if (!camera) return
    const request = ++startRequest
    status = 'starting'
    torch = false
    const result = await camera.start(store.settings.facing)
    if (request !== startRequest || result === 'superseded' || !store.settings.camera) return
    status = result ?? 'on'
    torchSupported = camera.torchSupported
  }

  function stop() {
    startRequest += 1
    camera?.stop()
    status = 'off'
    torch = false
    torchSupported = false
  }

  function toggle() {
    const on = !store.settings.camera
    store.setSettings({ camera: on })
    if (on) start()
    else stop()
  }

  function flip() {
    store.setSettings({ facing: store.settings.facing === 'user' ? 'environment' : 'user' })
    if (store.settings.camera) start()
  }

  async function toggleTorch() {
    if (await camera?.setTorch(!torch)) torch = !torch
    else store.notify(t('camera.torchFailed'))
  }

  function onCode(code: string) {
    const id = store.scanCode(code)
    if (!id) return
    read = cardName(id)
    hits += 1
    navigator.vibrate?.(READ_VIBRATION_MS)
    clearTimeout(readTimer)
    readTimer = setTimeout(() => {
      read = null
    }, READ_CONFIRM_MS)
  }

  // Nothing reads cards while a sheet covers the reader: the page gets the whole main thread.
  $effect(() => {
    if (camera) camera.paused = paused
  })

  onMount(() => {
    camera = new Camera({
      video,
      isKnown: store.isKnownCode,
      knownCodes: store.knownCodes,
      onCode,
    })
    camera.paused = paused
    if (store.settings.camera) start()
    // Resume: release the camera in the background and reopen it on return.
    const onVisibility = () => {
      if (!store.settings.camera) return
      if (document.hidden) camera?.stop()
      else start()
    }
    document.addEventListener('visibilitychange', onVisibility)
    // Permission granted in the browser settings after a refusal: open the camera by itself.
    let permission: PermissionStatus | null = null
    navigator.permissions
      ?.query({ name: 'camera' as PermissionName })
      .then((status) => {
        permission = status
        status.onchange = () => {
          if (status.state === 'granted' && store.settings.camera && problem) start()
        }
      })
      .catch(() => undefined)
    return () => {
      if (permission) permission.onchange = null
      document.removeEventListener('visibilitychange', onVisibility)
      camera?.stop()
    }
  })
</script>

<section class="slot {led}">
  <div class="cam">
    <div class="view" hidden={!live}>
      <!-- svelte-ignore a11y_media_has_caption -->
      <video
        bind:this={video}
        class:mirror={store.settings.facing === 'user'}
        playsinline
        muted
        aria-label={t('camera.video')}
      ></video>
      {#key hits}
        <span class="guide" class:hit={hits > 0} style={area}></span>
      {/key}
    </div>

    {#if problem}
      <div class="message" role="alert">
        <p>{t(`camera.${problem}`)}</p>
        <div class="row">
          {#if problem !== 'insecure'}
            <button type="button" class="pill" onclick={start}>{t('camera.retry')}</button>
          {/if}
          <button type="button" class="pill solid" onclick={onManual}>{t('sheet.cards')}</button>
        </div>
      </div>
    {:else if status === 'off'}
      <button type="button" class="cta" aria-pressed={false} onclick={toggle}>
        {t('camera.start')}
      </button>
    {/if}
  </div>
  <span class="led" aria-hidden="true"></span>

  {#if live}
    <p class="label" aria-live="polite">
      {#if status === 'starting'}
        {t('camera.starting')}
      {:else if read}
        ✓ {read}
      {:else}
        {t('slot.aim')}
      {/if}
    </p>
  {/if}

  <div class="controls">
    {#if store.settings.camera}
      <button
        type="button"
        class="icon"
        aria-pressed={true}
        onclick={toggle}
        aria-label={t('camera.stop')}
        title={t('camera.stop')}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 3v8M6.3 6.3a8 8 0 1 0 11.4 0" />
        </svg>
      </button>
    {/if}
    {#if live}
      <button
        type="button"
        class="icon"
        onclick={flip}
        aria-label={t('camera.flip')}
        title={t('camera.flip')}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3M18 3v4h-4M6 21v-4h4" />
        </svg>
      </button>
      {#if torchSupported}
        <button
          type="button"
          class="icon"
          aria-pressed={torch}
          onclick={toggleTorch}
          aria-label={t('camera.torch')}
          title={t('camera.torch')}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M13 2 5 13h6l-1 9 8-11h-6z" fill={torch ? 'currentColor' : 'none'} />
          </svg>
        </button>
      {/if}
    {/if}
    <button type="button" class="icon text" onclick={onManual} aria-label={t('sheet.cards')}>
      {t('slot.cards')}
    </button>
  </div>
</section>

<style>
  .slot {
    position: relative;
    height: 100%;
    min-height: 120px;
    overflow: hidden;
    border-radius: 18px;
    background: #060607;
    box-shadow:
      inset 0 4px 12px rgb(0 0 0 / 95%),
      0 1px 0 rgb(255 255 255 / 8%);
  }

  .cam {
    position: absolute;
    inset: 6px;
    display: grid;
    place-items: center;
    overflow: hidden;
    border-radius: 12px;
    background: radial-gradient(90% 80% at 50% 100%, #2a2c33, #121317 70%);
  }

  .off .cam {
    background: #0f1013;
  }

  /* the preview covers the whole slot; the camera reads only what is shown (camera.ts) */
  .view {
    position: absolute;
    inset: 0;
  }

  .view[hidden] {
    display: none;
  }

  video {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .mirror {
    transform: scaleX(-1);
  }

  .guide {
    position: absolute;
    border: 2px solid rgb(255 255 255 / 55%);
    border-radius: 10px;
    pointer-events: none;
  }

  .guide.hit {
    animation: hit 0.45s ease-out;
  }

  @keyframes hit {
    from {
      border-color: var(--blue);
      box-shadow: inset 0 0 24px var(--blue);
    }
  }

  .led {
    position: absolute;
    top: 22px;
    right: 22px;
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: #3a0a0d;
    box-shadow: inset 0 0 0 1px #000;
  }

  .reading .led {
    background: var(--red);
    box-shadow:
      0 0 12px 3px rgb(227 36 47 / 80%),
      0 0 2px #fff inset;
    animation: blink 1.2s infinite;
  }

  .ok .led {
    background: var(--blue);
    box-shadow: 0 0 12px 3px rgb(59 130 246 / 80%);
  }

  @keyframes blink {
    50% {
      opacity: 0.35;
    }
  }

  .label {
    position: absolute;
    inset: auto 16px 18px;
    margin: 0;
    overflow: hidden;
    font-size: 12px;
    font-weight: 700;
    letter-spacing: 0.16em;
    text-align: center;
    text-overflow: ellipsis;
    text-transform: uppercase;
    white-space: nowrap;
    color: rgb(255 255 255 / 75%);
    text-shadow: 0 1px 2px #000;
  }

  .cta {
    padding: 12px 18px;
    border: 1.5px solid #3a3c44;
    border-radius: 12px;
    background: transparent;
    font-size: 14px;
    font-weight: 800;
    color: #e9e9ec;
  }

  .message {
    max-width: 90%;
    padding: 10px 12px;
    border: 1.5px solid var(--red);
    border-radius: 12px;
    background: rgb(15 16 19 / 92%);
    font-size: 13px;
    line-height: 1.35;
  }

  .message p {
    margin: 0 0 8px;
  }

  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .pill {
    min-height: 36px;
    padding: 0 12px;
    border: 1.5px solid #3a3c44;
    border-radius: 999px;
    background: transparent;
    font-weight: 700;
  }

  .pill.solid {
    border-color: var(--red);
    background: var(--red);
    color: #fff;
  }

  .controls {
    position: absolute;
    top: 16px;
    left: 16px;
    display: flex;
    gap: 6px;
  }

  .icon {
    display: grid;
    place-items: center;
    min-width: 36px;
    height: 36px;
    padding: 0;
    border: 1px solid rgb(255 255 255 / 12%);
    border-radius: 10px;
    background: rgb(10 10 12 / 70%);
    color: #c3c5cc;
  }

  .icon.text {
    padding: 0 10px;
    font-size: 11px;
    font-weight: 800;
    letter-spacing: 0.12em;
    text-transform: uppercase;
  }

  .icon[aria-pressed="true"] {
    color: #fff;
  }

  .icon svg {
    width: 18px;
    height: 18px;
    fill: none;
    stroke: currentColor;
    stroke-width: 2;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
</style>
