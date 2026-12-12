import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Camera, cameraProblem, readingArea } from './camera'

describe('readingArea', () => {
  it('without a view size, takes the whole frame less the guide inset', () => {
    expect(readingArea(1280, 720)).toEqual({ x: 51, y: 29, width: 1178, height: 662 })
  })

  it('reads only what a covering preview shows: a square view crops a wide frame', () => {
    // 1280 x 720 shown in a 300 x 300 box: the visible part is the central 720 x 720.
    expect(readingArea(1280, 720, 300, 300)).toEqual({ x: 309, y: 29, width: 662, height: 662 })
  })

  it('a wide view crops a tall frame top and bottom', () => {
    // 720 x 1280 in a 400 x 200 box: the visible part is the central 720 x 360.
    expect(readingArea(720, 1280, 400, 200)).toEqual({ x: 29, y: 474, width: 662, height: 331 })
  })

  it('never returns an empty area for a tiny frame', () => {
    const area = readingArea(1, 1)
    expect(area.width).toBeGreaterThanOrEqual(1)
    expect(area.height).toBeGreaterThanOrEqual(1)
  })
})

describe('cameraProblem', () => {
  it('maps a refused permission to denied', () => {
    expect(cameraProblem({ name: 'NotAllowedError' })).toBe('denied')
    expect(cameraProblem({ name: 'SecurityError' })).toBe('denied')
  })

  it('maps a missing device to noCamera', () => {
    expect(cameraProblem({ name: 'NotFoundError' })).toBe('noCamera')
    expect(cameraProblem({ name: 'OverconstrainedError' })).toBe('noCamera')
  })

  it('maps anything else to failed', () => {
    expect(cameraProblem({ name: 'NotReadableError' })).toBe('failed')
    expect(cameraProblem(new Error('boom'))).toBe('failed')
    expect(cameraProblem(null)).toBe('failed')
  })
})

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((r) => {
    resolve = r
  })
  return { promise, resolve }
}

const flush = () => new Promise<void>((r) => setTimeout(r, 0))

function fakeStream() {
  const track = { stop: vi.fn(), getCapabilities: () => ({}) }
  return { track, stream: { getTracks: () => [track], getVideoTracks: () => [track] } }
}

const sentinel = () => ({ release: vi.fn(() => Promise.resolve()) })

describe('Camera lifecycle', () => {
  let getUserMedia: ReturnType<typeof vi.fn>
  let request: ReturnType<typeof vi.fn>
  let video: {
    srcObject: unknown
    play: ReturnType<typeof vi.fn>
    readyState: number
    videoWidth: number
  }

  beforeEach(() => {
    getUserMedia = vi.fn(async () => fakeStream().stream)
    request = vi.fn(async () => sentinel())
    video = { srcObject: null, play: vi.fn(async () => {}), readyState: 0, videoWidth: 0 }
    vi.stubGlobal('window', { isSecureContext: true })
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia }, wakeLock: { request } })
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  const camera = (extra: Partial<ConstructorParameters<typeof Camera>[0]> = {}) =>
    new Camera({
      video: video as unknown as HTMLVideoElement,
      isKnown: () => true,
      onCode: () => {},
      ...extra,
    })

  it('takes the wake lock on a normal start and releases it on stop', async () => {
    const lock = sentinel()
    request.mockResolvedValueOnce(lock)
    const cam = camera()
    expect(await cam.start('environment')).toBeNull()
    cam.stop()
    expect(lock.release).toHaveBeenCalledOnce()
  })

  it('a start stopped while the video starts never takes the wake lock', async () => {
    const play = deferred<void>()
    video.play.mockReturnValueOnce(play.promise)
    const cam = camera()
    const started = cam.start('environment')
    await flush()
    cam.stop()
    play.resolve()
    expect(await started).toBe('superseded')
    expect(request).not.toHaveBeenCalled()
  })

  it('releases a wake lock that arrives after stop', async () => {
    const lock = sentinel()
    const pending = deferred<typeof lock>()
    request.mockReturnValueOnce(pending.promise)
    const cam = camera()
    const started = cam.start('environment')
    await flush()
    cam.stop()
    pending.resolve(lock)
    expect(await started).toBe('superseded')
    expect(lock.release).toHaveBeenCalledOnce()
  })

  it('overlapping starts keep only the newest wake lock', async () => {
    const first = sentinel()
    const second = sentinel()
    const firstLock = deferred<typeof first>()
    const secondLock = deferred<typeof second>()
    request.mockReturnValueOnce(firstLock.promise).mockReturnValueOnce(secondLock.promise)
    const cam = camera()
    const a = cam.start('environment')
    await flush()
    const b = cam.start('user')
    await flush()
    secondLock.resolve(second)
    firstLock.resolve(first)
    expect(await a).toBe('superseded')
    expect(await b).toBeNull()
    expect(first.release).toHaveBeenCalledOnce()
    expect(second.release).not.toHaveBeenCalled()
    cam.stop()
    expect(second.release).toHaveBeenCalledOnce()
  })

  it('a stream that arrives after stop is closed and reported as superseded', async () => {
    const { stream, track } = fakeStream()
    const media = deferred<typeof stream>()
    getUserMedia.mockReturnValueOnce(media.promise)
    const cam = camera()
    const started = cam.start('environment')
    cam.stop()
    media.resolve(stream)
    expect(await started).toBe('superseded')
    expect(track.stop).toHaveBeenCalled()
  })

  it('decodes in the worker: sends the known codes once, then frames, and fires the reply', async () => {
    vi.useFakeTimers()
    Object.assign(video, { readyState: 4, videoWidth: 1280, videoHeight: 720 })
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => ({ close: vi.fn() })),
    )
    const sent: { type: string }[] = []
    const worker = {
      onmessage: null as ((event: { data: unknown }) => void) | null,
      onerror: null,
      terminate: vi.fn(),
      postMessage(message: { type: string; id?: number }) {
        sent.push(message)
        if (message.type === 'frame') {
          setTimeout(() =>
            worker.onmessage?.({ data: { id: message.id, code: '..R.R', error: null } }),
          )
        }
      },
    }
    const onCode = vi.fn()
    const cam = camera({
      onCode,
      knownCodes: () => ['..R.R'],
      createWorker: () => worker as unknown as Worker,
    })
    await cam.start('environment')
    await vi.advanceTimersByTimeAsync(500)
    expect(sent.filter((m) => m.type === 'known')).toHaveLength(1)
    expect(sent.filter((m) => m.type === 'frame').length).toBeGreaterThan(2)
    expect(onCode).toHaveBeenCalledOnce()
    expect(onCode).toHaveBeenCalledWith('..R.R')
    cam.stop()
  })

  it('reads on the main thread when the worker fails to load', async () => {
    vi.useFakeTimers()
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => ({ close: vi.fn() })),
    )
    let reads = 0
    Object.defineProperty(video, 'readyState', {
      get() {
        reads += 1
        return 0
      },
    })
    const worker = {
      onmessage: null,
      onerror: null as (() => void) | null,
      terminate: vi.fn(),
      postMessage: vi.fn(),
    }
    const cam = camera({ knownCodes: () => [], createWorker: () => worker as unknown as Worker })
    await cam.start('environment')
    await vi.advanceTimersByTimeAsync(100)
    worker.onerror?.()
    const before = reads
    await vi.advanceTimersByTimeAsync(500)
    expect(worker.terminate).toHaveBeenCalled()
    expect(reads - before).toBeGreaterThan(3)
    cam.stop()
  })

  it('reads no frame while paused, and reads again once resumed', async () => {
    vi.useFakeTimers()
    let reads = 0
    Object.defineProperty(video, 'readyState', {
      get() {
        reads += 1
        return 0
      },
    })
    const cam = camera()
    await cam.start('environment')
    cam.paused = true
    const before = reads
    await vi.advanceTimersByTimeAsync(1000)
    expect(reads).toBe(before)
    cam.paused = false
    await vi.advanceTimersByTimeAsync(1000)
    expect(reads).toBeGreaterThan(before)
    cam.stop()
  })

  it('keeps reading frames after a frame throws, reporting the error once', async () => {
    vi.useFakeTimers()
    let reads = 0
    Object.defineProperty(video, 'readyState', {
      get() {
        reads += 1
        throw new Error('frame failed')
      },
    })
    const onError = vi.fn()
    const cam = camera({ onError })
    await cam.start('environment')
    await vi.advanceTimersByTimeAsync(1000)
    expect(reads).toBeGreaterThan(3)
    expect(onError).toHaveBeenCalledOnce()
    cam.stop()
  })
})
