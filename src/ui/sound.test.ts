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
  createGain() {
    return node()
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
