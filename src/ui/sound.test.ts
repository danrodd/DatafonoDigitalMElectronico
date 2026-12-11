import { afterEach, describe, expect, it, vi } from 'vitest'

const node = () => ({
  type: '',
  frequency: { value: 0 },
  gain: { setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} },
  connect: (next: unknown) => next,
  start: () => {},
  stop: () => {},
})

class FakeContext {
  static created = 0
  static failOnCreate = false
  state: AudioContextState = 'suspended'
  currentTime = 0
  destination = {}
  oscillators = 0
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
    play('cash')
    expect(FakeContext.last?.oscillators).toBe(0)
    if (FakeContext.last) FakeContext.last.state = 'running'
    play('cash')
    expect(FakeContext.last?.oscillators).toBe(4)
  })

  it('has a distinct chime for a player joining', async () => {
    const { play, unlock } = await loadSound()
    unlock()
    if (FakeContext.last) FakeContext.last.state = 'running'
    play('join')
    expect(FakeContext.last?.oscillators).toBe(3)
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
