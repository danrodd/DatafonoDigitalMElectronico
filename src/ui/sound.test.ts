import { afterEach, describe, expect, it, vi } from 'vitest'

const node = () => ({
  type: '',
  frequency: { value: 0, setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} },
  gain: { value: 0, setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} },
  Q: { value: 0 },
  buffer: null as unknown,
  connect: (next: unknown) => next,
  start: () => {},
  stop: () => {},
})

class FakeContext {
  static created = 0
  static failOnCreate = false
  state: AudioContextState = 'suspended'
  currentTime = 0
  sampleRate = 8000
  destination = {}
  oscillators = 0
  noises = 0
  constructor() {
    if (FakeContext.failOnCreate) throw new Error('no audio device')
    FakeContext.created += 1
    FakeContext.last = this
  }
  static last: FakeContext | null = null
  resume() {
    return Promise.resolve()
  }
  createOscillator() {
    this.oscillators += 1
    return node()
  }
  gains: ReturnType<typeof node>[] = []
  createGain() {
    const gain = { ...node(), context: this }
    this.gains.push(gain)
    return gain
  }
  createBufferSource() {
    this.noises += 1
    return node()
  }
  createBiquadFilter() {
    return node()
  }
  createBuffer(_channels: number, length: number) {
    return { sampleRate: this.sampleRate, getChannelData: () => new Float32Array(length) }
  }
  compressors = 0
  createDynamicsCompressor() {
    this.compressors += 1
    const param = () => ({ value: 0 })
    return {
      ...node(),
      context: this,
      threshold: param(),
      knee: param(),
      ratio: param(),
      attack: param(),
      release: param(),
    }
  }
  /** Every recording decodes to the same quiet tone. */
  decodeAudioData() {
    const samples = Float32Array.from({ length: 800 }, (_, i) => 0.05 * Math.sin(i / 3))
    return Promise.resolve({ getChannelData: () => samples })
  }
}

/** Unlocks a running context whose recordings have finished loading. */
async function withRecordings() {
  vi.stubGlobal(
    'fetch',
    vi.fn(() =>
      Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)) }),
    ),
  )
  const sound = await loadSound()
  sound.unlock()
  const ctx = FakeContext.last as FakeContext
  ctx.state = 'running'
  for (let i = 0; i < 5; i++) await new Promise((resolve) => setTimeout(resolve, 0))
  return { ...sound, ctx }
}

async function loadSound() {
  FakeContext.created = 0
  FakeContext.failOnCreate = false
  FakeContext.last = null
  vi.stubGlobal('AudioContext', FakeContext)
  vi.resetModules()
  return import('./sound')
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('sound', () => {
  it('creates no audio context before the first user gesture', async () => {
    const { play } = await loadSound()
    play('beep')
    expect(FakeContext.created).toBe(0)
  })

  it('creates the context once, on unlock', async () => {
    const { unlock } = await loadSound()
    unlock()
    unlock()
    expect(FakeContext.created).toBe(1)
  })

  it('skips cues while the context is not running instead of queuing them', async () => {
    const { play, unlock } = await loadSound()
    unlock()
    play('ok')
    expect(FakeContext.last?.oscillators).toBe(0)
    if (FakeContext.last) FakeContext.last.state = 'running'
    play('ok')
    expect(FakeContext.last?.oscillators).toBe(2)
  })

  it('synthesizes a game cue (noise based) while its recording is missing', async () => {
    const { play, unlock } = await loadSound()
    unlock()
    if (FakeContext.last) FakeContext.last.state = 'running'
    play('helicopter')
    expect(FakeContext.last?.noises).toBeGreaterThan(5)
    play('car')
    expect(FakeContext.last?.oscillators).toBe(4)
  })

  it('names a recording for every game moment', async () => {
    const { RECORDINGS } = await loadSound()
    for (const sound of [
      'car',
      'helicopter',
      'yacht',
      'plane',
      'cashIn',
      'pay',
      'jail',
      'build',
      'event',
      'swap',
      'gate',
      'location',
    ] as const) {
      expect(RECORDINGS[sound]).toMatch(/\.mp3$/)
    }
  })

  it('has a short click for pressing a button', async () => {
    const { play, unlock } = await loadSound()
    unlock()
    if (FakeContext.last) FakeContext.last.state = 'running'
    play('press')
    expect(FakeContext.last?.oscillators).toBe(2)
  })

  it('plays a loaded recording through one shared limiter instead of the synth', async () => {
    const { play, ctx } = await withRecordings()
    play('car')
    play('pay')
    expect(ctx.oscillators).toBe(0)
    expect(ctx.noises).toBe(2)
    expect(ctx.compressors).toBe(1)
  })

  it('fades out the previous recording when the next one starts, so cues do not pile up', async () => {
    const { play, ctx } = await withRecordings()
    play('car')
    const car = ctx.gains.at(-1)
    const fade = vi.fn()
    if (car) car.gain.exponentialRampToValueAtTime = fade
    play('cashIn')
    expect(fade).toHaveBeenCalledTimes(1)
  })

  it('falls back to the synthesized cue when a recording cannot be played', async () => {
    const { play, ctx } = await withRecordings()
    ctx.createDynamicsCompressor = () => {
      throw new Error('no compressor')
    }
    play('car')
    expect(ctx.oscillators).toBe(4)
  })

  it('never throws when audio is broken', async () => {
    const { play, unlock } = await loadSound()
    FakeContext.failOnCreate = true
    expect(() => unlock()).not.toThrow()
    FakeContext.failOnCreate = false
    unlock()
    const ctx = FakeContext.last as FakeContext
    ctx.state = 'running'
    ctx.createOscillator = () => {
      throw new Error('boom')
    }
    expect(() => play('ok')).not.toThrow()
  })
})

describe('recordingGain', () => {
  it('brings quiet and loud recordings to the same average loudness, within limits', async () => {
    const { recordingGain } = await import('./sound')
    const tone = (amp: number) =>
      Float32Array.from({ length: 800 }, (_, i) => amp * Math.sin(i / 3))
    const loud = recordingGain(tone(0.25))
    const quiet = recordingGain(tone(0.05))
    expect(quiet / loud).toBeCloseTo(5, 1)
    expect(recordingGain(new Float32Array(800))).toBe(1)
    expect(recordingGain(tone(0.0001))).toBeLessThanOrEqual(8)
  })
})
