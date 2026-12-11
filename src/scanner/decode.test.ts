import { describe, expect, it } from 'vitest'
import { CARD_CODES } from '../domain/cards'
import { decode } from './decode'
import { codeBars, crop, type Rect, renderBars, renderCode, SKIN, stack } from './testing'

const CODES = Object.keys(CARD_CODES)
const isKnown = (code: string) => Object.hasOwn(CARD_CODES, code)

describe('decode: every card code (Appendix A)', () => {
  it.each(CODES)('reads %s upright', (code) => {
    expect(decode(renderCode(code), isKnown)).toBe(code)
  })

  it.each(CODES)('reads %s upside down', (code) => {
    expect(decode(renderCode(code, { upsideDown: true }), isKnown)).toBe(code)
  })
})

// A spread of codes: every marker side, empty and full outer slots, touching neighbours.
const SAMPLE = ['..R.R', '..LRR', '.RLLR', '.LLLL', '.LRLR', 'R.L.R', 'RLLRL', 'LRRRR', 'RLRLL']

describe('decode: capture conditions', () => {
  const cases: [string, Parameters<typeof renderCode>[1]][] = [
    ['far away (small strip)', { stripWidth: 130 }],
    ['close up (frame wider than the working size)', { stripWidth: 560 }],
    ['slight rotation', { rotation: 3 }],
    ['skewed 10°', { rotation: 10 }],
    ['skewed -14°', { rotation: -14 }],
    ['skewed 8° and upside down', { rotation: 8, upsideDown: true }],
    ['turned 90°', { rotation: 90, width: 320, height: 460 }],
    ['turned -90°', { rotation: -90, width: 320, height: 460 }],
    ['tilted towards the camera', { squash: 0.8 }],
    ['blurred and noisy', { blur: 2, noise: 18 }],
    ['worn bars with specks', { wear: 0.18, seed: 7 }],
    ['low contrast', { ink: [120, 118, 115], paper: [205, 203, 198], noise: 6 }],
    ['dim light', { ink: [20, 20, 22], paper: [110, 108, 104], background: [30, 22, 48] }],
  ]

  for (const [name, options] of cases) {
    it.each(SAMPLE)(`${name}: %s`, (code) => {
      expect(decode(renderCode(code, options), isKnown)).toBe(code)
    })
  }
})

describe('decode: never a wrong code (hard gate)', () => {
  // Harsh conditions may cost a read, but must never produce another card's code.
  const harsh: Parameters<typeof renderCode>[1][] = [
    { wear: 0.4, seed: 3 },
    { blur: 3, noise: 30, stripWidth: 160 },
    { rotation: 25, squash: 0.7 },
    { ink: [150, 148, 145], paper: [190, 188, 184], noise: 12 },
    { patches: [{ x0: -0.3, x1: 0.05, y0: 0.15, y1: 0.6, rgb: SKIN }] },
    { patches: [{ x0: 0.1, x1: 0.42, y0: 0.2, y1: 0.6, rgb: [150, 148, 145] }] },
  ]

  it.each(CODES)('%s reads right or not at all', (code) => {
    for (const options of harsh) {
      expect([code, null]).toContain(decode(renderCode(code, options), isKnown))
    }
  })
})

describe('decode: returns null when unsure', () => {
  it('blank card', () => {
    expect(decode(renderBars([]), isKnown)).toBeNull()
  })

  it('empty cloth', () => {
    expect(decode(renderBars([], { paper: [58, 44, 92] }), isKnown)).toBeNull()
  })

  it.each([1, 2, 3, 4, 5, 6, 7, 8])('random bars without a marker (seed %i)', (seed) => {
    expect(decode(renderBars(randomBars(seed)), isKnown)).toBeNull()
  })

  it.each([[[-0.36, 0.24]], [[-0.16, 0.44]], [[-0.44, 0.26, 0.4]], [[-0.2 + 0.035, 0.2 - 0.035]]])(
    'marker with bars off the slot grid %j',
    (lefts) => {
      const bars = [...codeBars('..L..'), ...lefts.map(bar)]
      expect(decode(renderBars(bars), isKnown)).toBeNull()
    },
  )

  it('a code that is not in the card table', () => {
    expect(isKnown('LLLLL')).toBe(false)
    expect(decode(renderCode('LLLLL'), isKnown)).toBeNull()
  })

  it('strip cut by the frame edge', () => {
    const frame = renderCode('.LLLL', { stripWidth: 300 })
    expect(decode(crop(frame, 0, 0, 330, frame.height), isKnown)).toBeNull()
  })

  it('strip cut by the frame edge, upside down', () => {
    const frame = renderCode('.RRLL', { stripWidth: 300, upsideDown: true })
    expect(decode(crop(frame, 90, 0, frame.width - 90, frame.height), isKnown)).toBeNull()
  })

  it('two different cards in view', () => {
    const a = renderCode('.RRL.', { stripWidth: 220, width: 320, height: 170 })
    const b = renderCode('.LLLL', { stripWidth: 220, width: 320, height: 170 })
    expect(decode(stack(a, b), isKnown)).toBeNull()
  })

  it('a finger hiding the last bar (would read as another card)', () => {
    // .LLLL with slot +2 covered reads as .LLL. (P16): the skin must not pass as paper
    const finger = { x0: 0.36, x1: 0.75, y0: -0.2, y1: 0.6, rgb: SKIN }
    expect(isKnown('.LLL.')).toBe(true)
    expect(decode(renderCode('.LLLL', { patches: [finger] }), isKnown)).toBeNull()
  })

  it('a shadow hiding the last bar (would read as another card)', () => {
    const shadow = { x0: 0.36, x1: 0.75, y0: -0.2, y1: 0.6, rgb: [120, 119, 116] as const }
    expect(decode(renderCode('.LLLL', { patches: [shadow] }), isKnown)).toBeNull()
  })
})

function bar(left: number): Rect {
  return { x0: left, x1: left + 0.105, y0: 0, y1: 0.38 }
}

/** Thin bars at random places, none wide enough to be a marker. */
function randomBars(seed: number): Rect[] {
  let s = seed * 9301 + 49297
  const next = () => {
    s = (s * 9301 + 49297) % 233280
    return s / 233280
  }
  const bars: Rect[] = []
  const count = 2 + Math.floor(next() * 4)
  for (let i = 0; i < count; i++) {
    const x0 = -0.42 + next() * 0.9
    const w = 0.03 + next() * 0.08
    const y0 = next() * 0.05
    bars.push({ x0, x1: x0 + w, y0, y1: y0 + 0.3 + next() * 0.08 })
  }
  return bars
}
