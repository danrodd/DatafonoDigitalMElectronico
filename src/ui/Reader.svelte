<script lang="ts">
  // Card reader: camera preview with the reading frame, on/off, flip, torch and clear
  // messages when the camera cannot run (manual cards keep the game playable).
  import { onMount } from 'svelte'
  import { Camera, type CameraProblem, READING_AREA } from '../camera/camera'
  import { t } from '../i18n'
  import { cardName } from './present'
  import { store } from './store.svelte'

  let { onManual }: { onManual: () => void } = $props()

  /** How long the name of a card just read stays on the preview. */
  const READ_CONFIRM_MS = 1400
  /** Haptic tick on a successful read. */
  const READ_VIBRATION_MS = 40

  let video: HTMLVideoElement
  let camera: Camera | undefined
  let status = $state<'off' | 'starting' | 'on' | CameraProblem>('off')
  let torch = $state(false)
  let torchSupported = $state(false)
  let ratio = $state(16 / 9)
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
  const area = `left:${READING_AREA.x * 100}%;top:${READING_AREA.y * 100}%;width:${READING_AREA.width * 100}%;height:${READING_AREA.height * 100}%`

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

  onMount(() => {
    camera = new Camera({ video, isKnown: store.isKnownCode, onCode })
    if (store.settings.camera) start()
    // Resume: release the camera in the background and reopen it on return.
    const onVisibility = () => {
      if (!store.settings.camera) return
      if (document.hidden) camera?.stop()
      else start()
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      camera?.stop()
    }
  })
</script>

<section class="reader" class:live>
  <div
    class="view"
    style:aspect-ratio={ratio}
    style:width="min(100%, calc(30vh * {ratio}))"
    hidden={!live}
  >
    <!-- svelte-ignore a11y_media_has_caption -->
    <video
      bind:this={video}
      class:mirror={store.settings.facing === 'user'}
      playsinline
      muted
      aria-label={t('camera.video')}
      onloadedmetadata={() => {
        if (video.videoWidth && video.videoHeight) ratio = video.videoWidth / video.videoHeight
      }}
    ></video>
    {#key hits}
      <span class="frame" class:hit={hits > 0} style={area}></span>
    {/key}
    <p class="hint">
      {#if status === 'starting'}
        {t('camera.starting')}
      {:else if read}
        ✓ {read}
      {:else}
        {t('camera.aim')}
      {/if}
    </p>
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
  {/if}

  <div class="controls">
    <button type="button" class="pill solid" aria-pressed={store.settings.camera} onclick={toggle}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path
          d="M4 8h3l1.5-2h7L17 8h3v11H4z M12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linejoin="round"
        />
      </svg>
      {store.settings.camera ? t('camera.stop') : t('camera.start')}
    </button>
    {#if live}
      <button
        type="button"
        class="pill icon"
        onclick={flip}
        aria-label={t('camera.flip')}
        title={t('camera.flip')}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path
            d="M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3M18 3v4h-4M6 21v-4h4"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
          />
        </svg>
      </button>
      {#if torchSupported}
        <button
          type="button"
          class="pill icon"
          aria-pressed={torch}
          onclick={toggleTorch}
          aria-label={t('camera.torch')}
          title={t('camera.torch')}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M13 2 5 13h6l-1 9 8-11h-6z"
              fill={torch ? 'currentColor' : 'none'}
              stroke="currentColor"
              stroke-width="1.8"
              stroke-linejoin="round"
            />
          </svg>
        </button>
      {/if}
    {/if}
    {#if status === 'off'}
      <p class="off">{t('camera.off')}</p>
    {/if}
  </div>
</section>

<style>
  .reader {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .view {
    position: relative;
    margin: 0 auto;
    overflow: hidden;
    border: 2px solid var(--ink);
    border-radius: var(--radius);
    background: #000;
  }

  .view[hidden] {
    display: none;
  }

  video {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: contain;
  }

  .mirror {
    transform: scaleX(-1);
  }

  .frame {
    position: absolute;
    border: 2px dashed rgb(246 231 184 / 75%);
    border-radius: 10px;
    box-shadow: 0 0 0 100vmax rgb(0 0 0 / 28%);
    pointer-events: none;
  }

  .frame.hit {
    animation: hit 0.45s ease-out;
  }

  @keyframes hit {
    from {
      border-style: solid;
      border-color: #59e08f;
      box-shadow:
        0 0 0 100vmax rgb(47 143 91 / 35%),
        inset 0 0 24px #59e08f;
    }
  }

  .hint {
    position: absolute;
    inset: auto 0 0;
    margin: 0;
    padding: 0.3rem 0.6rem;
    background: linear-gradient(transparent, rgb(0 0 0 / 70%));
    color: #fff;
    font-size: 0.9rem;
    font-weight: 600;
    text-align: center;
  }

  .message {
    margin: 0;
    padding: 0.6rem 0.8rem;
    border: 2px solid var(--ink);
    border-radius: var(--radius);
    background: #fbf6ea;
    font-size: 0.95rem;
  }

  .message p {
    margin: 0 0 0.5rem;
  }

  .message[role="alert"] {
    border-color: var(--red);
  }

  .off {
    flex: 1 1 10rem;
    align-self: center;
    margin: 0;
    font-size: 0.85rem;
    line-height: 1.25;
    color: var(--ink-2);
  }

  .controls,
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }

  .pill {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    min-height: 2.75rem;
    padding: 0 1rem;
    border: 2px solid var(--ink);
    border-radius: 999px;
    background: #fbf6ea;
    font-weight: 700;
    box-shadow: var(--press);
  }

  .pill:active {
    transform: translateY(2px);
    box-shadow: 0 1px 0 var(--ink);
  }

  .pill.solid {
    background: var(--ink);
    color: var(--paper);
  }

  .pill.icon {
    justify-content: center;
    width: 2.75rem;
    padding: 0;
  }

  .pill[aria-pressed="true"].icon {
    background: var(--gold-soft);
  }

  .pill svg {
    width: 1.3rem;
    height: 1.3rem;
  }
</style>
