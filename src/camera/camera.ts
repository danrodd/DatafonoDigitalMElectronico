// Browser camera adapter (PRD §4.16): stream, reading area, frame loop, torch and wake lock.
// Frames go through the decoder and the fire rule; a fired code reaches `onCode`.
import { decode, type IsKnownCode } from '../scanner/decode'
import { FIRE_IDLE, type FireState, fireStep } from '../scanner/fire'

export type Facing = 'environment' | 'user'
export type CameraProblem = 'insecure' | 'denied' | 'noCamera' | 'failed'
export type Area = { x: number; y: number; width: number; height: number }
/** A newer start() or a stop() came in while this start was still waiting. */
export type StartResult = CameraProblem | 'superseded' | null

/** Fixed reading area as fractions of the full frame. */
export const READING_AREA = { x: 0.08, y: 0.12, width: 0.84, height: 0.76 } as const
const FRAME_MS = 90

export function readingArea(width: number, height: number): Area {
  return {
    x: Math.round(width * READING_AREA.x),
    y: Math.round(height * READING_AREA.y),
    width: Math.max(1, Math.round(width * READING_AREA.width)),
    height: Math.max(1, Math.round(height * READING_AREA.height)),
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
  /** Called with the first error thrown while reading frames (default: console.error). */
  onError?: (error: unknown) => void
}

export class Camera {
  /** Set after a successful start. */
  torchSupported = false
  #options: CameraOptions
  #stream: MediaStream | null = null
  #wakeLock: WakeLockSentinel | null = null
  /** Bumped on every start/stop so a stale loop or a late stream stops itself. */
  #generation = 0
  #context: CanvasRenderingContext2D | null = null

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
    const capabilities = (track?.getCapabilities?.() ?? {}) as { torch?: boolean }
    this.torchSupported = capabilities.torch === true
    const wakeLock = (await navigator.wakeLock?.request('screen').catch(() => null)) ?? null
    if (stale()) {
      wakeLock?.release().catch(() => undefined)
      return 'superseded'
    }
    this.#wakeLock = wakeLock
    this.#loop(generation, FIRE_IDLE, false)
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

  /** One tick per frame; an error in a tick is reported once and the loop keeps going. */
  #loop(generation: number, fire: FireState, reported: boolean): void {
    setTimeout(() => {
      if (generation !== this.#generation) return
      let next = fire
      try {
        const step = fireStep(fire, this.#read())
        next = step.state
        if (step.fired) this.#options.onCode(step.fired)
      } catch (error) {
        if (!reported) (this.#options.onError ?? console.error)(error)
        reported = true
      }
      this.#loop(generation, next, reported)
    }, FRAME_MS)
  }

  /** Grabs the reading area of the current video frame and decodes it. */
  #read(): string | null {
    const { video, isKnown } = this.#options
    if (video.readyState < 2 || video.videoWidth === 0) return null
    const area = readingArea(video.videoWidth, video.videoHeight)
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
