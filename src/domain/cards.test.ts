import { describe, expect, it } from 'vitest'
import type { CardId } from './cards'
import {
  ALL_CARDS,
  applyCodeFix,
  CARD_CODES,
  cardFromCode,
  DEEDS,
  EVENTS,
  groupMembers,
  neighbours,
  parseCard,
  sideMembers,
} from './cards'

describe('card catalog (§4.1, Appendix A)', () => {
  it('has 49 cards: 4 Bank, 22 Title Deeds, 23 Events', () => {
    expect(ALL_CARDS).toHaveLength(49)
    expect(ALL_CARDS.filter((id) => id.startsWith('B'))).toHaveLength(4)
    expect(ALL_CARDS.filter((id) => id.startsWith('P'))).toHaveLength(22)
    expect(ALL_CARDS.filter((id) => id.startsWith('E'))).toHaveLength(23)
  })

  it('maps bar codes to cards', () => {
    expect(cardFromCode('..R.R')).toBe('B1')
    expect(cardFromCode('..LRR')).toBe('B4')
    expect(cardFromCode('.RR..')).toBe('P1')
    expect(cardFromCode('R.LR.')).toBe('P22')
    expect(cardFromCode('L.LLL')).toBe('E1')
    expect(cardFromCode('RLRLL')).toBe('E23')
  })

  it('returns null for an unknown code', () => {
    expect(cardFromCode('.....')).toBeNull()
  })

  it('gives every card exactly one code', () => {
    expect(Object.values(CARD_CODES).sort()).toEqual([...ALL_CARDS].sort())
  })

  it('parses a card id into its kind and index', () => {
    expect(parseCard('B3')).toEqual({ kind: 'bank', player: 2 })
    expect(parseCard('P22')).toEqual({ kind: 'deed', property: 21 })
    expect(parseCard('E1')).toEqual({ kind: 'event', event: 0 })
  })
})

describe('event code correction (§4.9)', () => {
  it('swaps the two event codes and the fix overrides the base table', () => {
    const fixes = applyCodeFix({}, 'L.LLL', 'E2')
    expect(cardFromCode('L.LLL', fixes)).toBe('E2')
    expect(cardFromCode('L.RR.', fixes)).toBe('E1')
    expect(fixes).toEqual({ 'L.LLL': 'E2', 'L.RR.': 'E1' })
  })

  it('builds on earlier fixes', () => {
    const first = applyCodeFix({}, 'L.LLL', 'E2')
    const second = applyCodeFix(first, 'L.LLL', 'E3')
    expect(cardFromCode('L.LLL', second)).toBe('E3')
    expect(cardFromCode('L.RLR', second)).toBe('E2')
    expect(cardFromCode('L.RR.', second)).toBe('E1')
  })
})

describe('deeds (Appendix B)', () => {
  it('lists 22 deeds in board order with price and five rents', () => {
    expect(DEEDS).toHaveLength(22)
    expect(DEEDS[0]).toEqual({ group: 'brown', price: 60, rents: [70, 130, 220, 370, 750] })
    expect(DEEDS[21]).toEqual({ group: 'darkBlue', price: 400, rents: [300, 400, 560, 810, 1600] })
  })

  it('groups properties by colour', () => {
    expect(groupMembers(0)).toEqual([0, 1])
    expect(groupMembers(3)).toEqual([2, 3, 4])
    expect(groupMembers(21)).toEqual([20, 21])
  })

  it('splits the board into sides P1–P5, P6–P11, P12–P17, P18–P22', () => {
    expect(sideMembers(2)).toEqual([0, 1, 2, 3, 4])
    expect(sideMembers(5)).toEqual([5, 6, 7, 8, 9, 10])
    expect(sideMembers(16)).toEqual([11, 12, 13, 14, 15, 16])
    expect(sideMembers(17)).toEqual([17, 18, 19, 20, 21])
  })

  it('has board neighbours that wrap around', () => {
    expect(neighbours(0)).toEqual([21, 1])
    expect(neighbours(21)).toEqual([20, 0])
  })
})

describe('events (Appendix C)', () => {
  it('lists 23 events with their types in prototype order', () => {
    expect(EVENTS).toEqual([
      'both',
      'move',
      'swap',
      'groupUp',
      'both',
      'groupUp',
      'partyUp',
      'max',
      'perProp',
      'none',
      'swap',
      'jail',
      'groupDown',
      'sideDown',
      'marathon',
      'min',
      'partyUp',
      'move',
      'min',
      'min',
      'move',
      'groupUp',
      'sideUp',
    ])
  })
})

describe('untrusted codes', () => {
  it.each(['constructor', 'toString', '__proto__', 'hasOwnProperty'])(
    'returns null for the inherited name %s',
    (code) => {
      expect(cardFromCode(code)).toBeNull()
      expect(cardFromCode(code, {})).toBeNull()
    },
  )

  it('ignores a fix for an unknown code or a non-event target', () => {
    expect(applyCodeFix({}, '.....', 'E2')).toEqual({})
    expect(applyCodeFix({}, 'constructor', 'E2')).toEqual({})
    expect(applyCodeFix({}, 'L.LLL', 'B1')).toEqual({})
    expect(applyCodeFix({}, 'L.LLL', 'E99' as CardId)).toEqual({})
    expect(applyCodeFix({}, '..R.R', 'E2')).toEqual({})
  })
})
