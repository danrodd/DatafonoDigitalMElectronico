import { describe, expect, it } from 'vitest'
import { FIRE_IDLE, type FireState, fireStep } from './fire'

/** Feeds a sequence of per-frame reads and returns what fired on each frame. */
function run(reads: (string | null)[], start: FireState = FIRE_IDLE): (string | null)[] {
  let state = start
  return reads.map((code) => {
    const step = fireStep(state, code)
    state = step.state
    return step.fired
  })
}

describe('fire rule (§4.16)', () => {
  it('fires on the second identical consecutive frame', () => {
    expect(run(['.RRL.', '.RRL.'])).toEqual([null, '.RRL.'])
  })

  it('does not fire on a single frame', () => {
    expect(run(['.RRL.', null, '.RRL.'])).toEqual([null, null, '.RRL.'])
  })

  it('needs the two frames to agree', () => {
    expect(run(['.RRL.', '.LLLL', '.RRL.'])).toEqual([null, null, null])
  })

  it('fires only once while the card stays in view', () => {
    expect(run(['.RRL.', '.RRL.', '.RRL.', '.RRL.'])).toEqual([null, '.RRL.', null, null])
  })

  it('does not re-fire after fewer than 4 frames without a code', () => {
    expect(run(['.RRL.', '.RRL.', null, null, null, '.RRL.', '.RRL.'])).toEqual([
      null,
      '.RRL.',
      null,
      null,
      null,
      null,
      null,
    ])
  })

  it('fires again after 4 frames without a code', () => {
    expect(run(['.RRL.', '.RRL.', null, null, null, null, '.RRL.', '.RRL.'])).toEqual([
      null,
      '.RRL.',
      null,
      null,
      null,
      null,
      null,
      '.RRL.',
    ])
  })

  it('fires a different card right away, without waiting for misses', () => {
    expect(run(['.RRL.', '.RRL.', '.LLLL', '.LLLL'])).toEqual([null, '.RRL.', null, '.LLLL'])
  })
})
