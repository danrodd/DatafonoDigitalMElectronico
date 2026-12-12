// Browser camera adapter (PRD §4.16): stream, reading area, frame loop, torch and wake lock.
// Frames go through the decoder and the fire rule; a fired code reaches `onCode`.
import { decode, type IsKnownCode } from '../scanner/decode'
import { FIRE_IDLE, type FireState, fireStep } from '../scanner/fire'
import type { WorkerReply, WorkerRequest } from '../scanner/protocol'

export type Facing = 'environment' | 'user'
export type CameraProblem = 'insecure' | 'denied' | 'noCamera' | 'failed'
export type Area = { x: number; y: number; width: number; height: number }
/** A newer start() or a stop() came in while this start was still waiting. */
export type StartResult = CameraProblem | 'superseded' | null

/** Margin of the visible picture left out of the reading area (the guide frame), per side. */
export const GUIDE_INSET = 0.04
/** Fallback pace when the browser cannot call back on each new video frame. */
const FRAME_MS = 40
/** Pace of the idle loop while reading is paused (e.g. a sheet covers the reader). */
const PAUSED_MS = 250
/** A frame that took longer than this gives the page the same time back before the next one. */
const BUSY_MS = 8

/**
 * Reading area: the part of the frame the preview shows (the preview covers its box, so a frame
 * with another shape is cropped), less the guide inset. Without a view size, the whole frame.
 */
export function readingArea(width: number, height: number, viewWidth = 0, viewHeight = 0): Area {
  let visibleWidth = width
  let visibleHeight = height
  if (viewWidth > 0 && viewHeight > 0) {
    const scale = Math.max(viewWidth / width, viewHeight / height)
    visibleWidth = Math.min(width, viewWidth / scale)
    visibleHeight = Math.min(height, viewHeight / scale)
  }
  const areaWidth = visibleWidth * (1 - 2 * GUIDE_INSET)
  const areaHeight = visibleHeight * (1 - 2 * GUIDE_INSET)
  return {
    x: Math.round((width - areaWidth) / 2),
    y: Math.round((height - areaHeight) / 2),
    width: Math.max(1, Math.round(areaWidth)),
    height: Math.max(1, Math.round(areaHeight)),
  }
}

/** Classifies a getUserMedia failure. */
export function cameraProblem(error: unknown): Exclude<CameraProblem, 'insecure'> {
  const name = (error as { name?: unknown } | null)?.name
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'denied'
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'noCamera'
  return 'failed'
}

export type CameraOptions = {
  video: HTMLVideoElement
  isKnown: IsKnownCode
  onCode: (code: string) => void
  /**
   * Every known code, for the decoder worker (which cannot call `isKnown`). Without it, or where
   * the browser lacks workers with OffscreenCanvas, frames are decoded on the main thread.
   */
  knownCodes?: () => readonly string[]
  /** Creates the decoder worker (tests inject a fake). */
  createWorker?: () => Worker
  /** Called with the first error thrown while reading frames (default: console.error). */
  onError?: (error: unknown) => void
}

export class Camera {
  /** Set after a successful start. */
  torchSupported = false
  /** While true the stream stays open but no frame is read (the page keeps the main thread). */
  paused = false
  #options: CameraOptions
  #stream: MediaStream | null = null
  #wakeLock: WakeLockSentinel | null = null
  /** Bumped on every start/stop so a stale loop or a late stream stops itself. */
  #generation = 0
  #context: CanvasRenderingContext2D | null = null
  #fire: FireState = FIRE_IDLE
  #reported = false
  /** Decoder worker: undefined until first needed, null when unavailable (main-thread reading). */
  #worker: Worker | null | undefined
  #knownSent = ''
  #nextId = 0
  #waiting = new Map<number, (reply: WorkerReply) => void>()

  constructor(options: CameraOptions) {
    this.#options = options
  }

  /**
   * Starts (or restarts) the camera; resolves to a problem, 'superseded' when a newer start or a
   * stop came in meanwhile (anything it acquired is released), or null when it runs.
   */
  async start(facing: Facing): Promise<StartResult> {
    this.stop()
    const generation = this.#generation
    const stale = () => generation !== this.#generation
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) return 'insecure'
    let stream: MediaStream
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      })
    } catch (error) {
      return stale() ? 'superseded' : cameraProblem(error)
    }
    if (stale()) {
      for (const track of stream.getTracks()) track.stop()
      return 'superseded'
    }
    // From here the stream is ours: a later stop() closes it.
    this.#stream = stream
    const { video } = this.#options
    video.srcObject = stream
    await video.play().catch(() => undefined)
    if (stale()) return 'superseded'
    const track = stream.getVideoTracks()[0]
    const capabilities = (track?.getCapabilities?.() ?? {}) as {
      torch?: boolean
      focusMode?: string[]
    }
    this.torchSupported = capabilities.torch === true
    // Keep the card sharp as it comes closer; not every camera offers it.
    if (capabilities.focusMode?.includes('continuous')) {
      await track
        ?.applyConstraints({ advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet] })
        .catch(() => undefined)
      if (stale()) return 'superseded'
    }
    const wakeLock = (await navigator.wakeLock?.request('screen').catch(() => null)) ?? null
    if (stale()) {
      wakeLock?.release().catch(() => undefined)
      return 'superseded'
    }
    this.#wakeLock = wakeLock
    this.#fire = FIRE_IDLE
    this.#loop(generation)
    return null
  }

  stop(): void {
    this.#generation += 1
    for (const track of this.#stream?.getTracks() ?? []) track.stop()
    this.#stream = null
    this.#options.video.srcObject = null
    this.torchSupported = false
    this.#wakeLock?.release().catch(() => undefined)
    this.#wakeLock = null
  }

  /** Resolves to false when the track refuses the torch. */
  async setTorch(on: boolean): Promise<boolean> {
    const track = this.#stream?.getVideoTracks()[0]
    if (!track) return false
    try {
      await track.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] })
      return true
    } catch {
      return false
    }
  }

  /**
   * One tick per new video frame (or every FRAME_MS where the browser cannot tell). Frames go to
   * the decoder worker, one at a time; without a worker they are decoded here, and a slow frame
   * is followed by an equal pause so taps and menus stay smooth.
   */
  #loop(generation: number, busy = 0): void {
    this.#nextFrame(busy, () => {
      if (generation !== this.#generation) return
      if (this.paused) return this.#loop(generation)
      const worker = this.#decoderWorker()
      if (worker) {
        this.#readInWorker(worker, generation)
        return
      }
      const started = performance.now()
      this.#step(() => this.#read())
      this.#loop(generation, performance.now() - started)
    })
  }

  #nextFrame(busy: number, tick: () => void): void {
    if (this.paused) {
      setTimeout(tick, PAUSED_MS)
      return
    }
    const { video } = this.#options
    // A video with no new frames never calls back: stop() and a newer start() begin a new loop.
    const frame = () => {
      if (typeof video.requestVideoFrameCallback === 'function') {
        video.requestVideoFrameCallback(tick)
      } else setTimeout(tick, FRAME_MS)
    }
    if (busy > BUSY_MS) setTimeout(frame, busy)
    else frame()
  }

  /** Feeds one read through the fire rule; an error is reported once and reading goes on. */
  #step(read: () => string | null): void {
    try {
      const step = fireStep(this.#fire, read())
      this.#fire = step.state
      if (step.fired) this.#options.onCode(step.fired)
    } catch (error) {
      if (!this.#reported) (this.#options.onError ?? console.error)(error)
      this.#reported = true
    }
  }

  async #readInWorker(worker: Worker, generation: number): Promise<void> {
    try {
      const { video } = this.#options
      const area = this.#area()
      if (area) {
        const bitmap = await createImageBitmap(video, area.x, area.y, area.width, area.height)
        if (generation !== this.#generation) {
          bitmap.close()
          return
        }
        const reply = await this.#ask(worker, bitmap)
        if (generation !== this.#generation) return
        this.#step(() => {
          if (reply.error) throw new Error(reply.error)
          return reply.code
        })
      }
    } catch (error) {
      this.#step(() => {
        throw error
      })
    }
    if (generation === this.#generation) this.#loop(generation)
  }

  #ask(worker: Worker, bitmap: ImageBitmap): Promise<WorkerReply> {
    const codes = this.#options.knownCodes?.() ?? []
    const key = codes.join()
    if (key !== this.#knownSent) {
      this.#knownSent = key
      worker.postMessage({ type: 'known', codes } satisfies WorkerRequest)
    }
    const id = ++this.#nextId
    return new Promise((resolve) => {
      this.#waiting.set(id, resolve)
      worker.postMessage({ type: 'frame', id, bitmap } satisfies WorkerRequest, [bitmap])
    })
  }

  /** The decoder worker, created on first use; null where it cannot run. */
  #decoderWorker(): Worker | null {
    if (this.#worker !== undefined) return this.#worker
    this.#worker = null
    const { knownCodes, createWorker } = this.#options
    const supported =
      typeof Worker === 'function' &&
      typeof OffscreenCanvas === 'function' &&
      typeof createImageBitmap === 'function'
    if (!knownCodes || (!createWorker && !supported)) return null
    try {
      const worker =
        createWorker?.() ??
        new Worker(new URL('../scanner/worker.ts', import.meta.url), { type: 'module' })
      worker.onmessage = (event: MessageEvent<WorkerReply>) => {
        const resolve = this.#waiting.get(event.data.id)
        this.#waiting.delete(event.data.id)
        resolve?.(event.data)
      }
      // A worker that fails to load: answer what is pending and read on the main thread.
      worker.onerror = () => {
        this.#worker = null
        worker.terminate()
        for (const [id, resolve] of this.#waiting) resolve({ id, code: null, error: null })
        this.#waiting.clear()
      }
      this.#worker = worker
    } catch {
      this.#worker = null
    }
    return this.#worker
  }

  /** Reading area of the current video frame, or null while the video has no picture. */
  #area(): Area | null {
    const { video } = this.#options
    if (video.readyState < 2 || video.videoWidth === 0) return null
    return readingArea(video.videoWidth, video.videoHeight, video.clientWidth, video.clientHeight)
  }

  /** Grabs the reading area of the current video frame and decodes it. */
  #read(): string | null {
    const { video, isKnown } = this.#options
    const area = this.#area()
    if (!area) return null
    if (!this.#context) {
      this.#context = document
        .createElement('canvas')
        .getContext('2d', { willReadFrequently: true })
    }
    const context = this.#context
    if (!context) return null
    if (context.canvas.width !== area.width) context.canvas.width = area.width
    if (context.canvas.height !== area.height) context.canvas.height = area.height
    context.drawImage(video, area.x, area.y, area.width, area.height, 0, 0, area.width, area.height)
    return decode(context.getImageData(0, 0, area.width, area.height), isKnown)
  }
}
