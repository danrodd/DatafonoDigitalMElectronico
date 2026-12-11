import { describe, expect, it } from 'vitest'
import { START_MONEY } from './constants'
import { rentDue, rentOf } from './state'
import { scanCard } from './terminal'
import { own, playing, scanAll, withCash } from './testing'

describe('parity: buy at list price, refused in Jail or without funds', () => {
  it('showing an unowned deed shows it and waits for a Bank card', () => {
    const result = scanCard(playing(2), 'P3')
    expect(result.state.pending).toEqual({ kind: 'property', property: 2 })
    expect(result.events).toEqual([{ type: 'propertyShown', property: 2 }])
  })

  it('the next Bank card buys it at list price, level 1', () => {
    const { state, events } = scanAll(playing(2), 'P3', 'B2')
    expect(state.properties[2]).toEqual({ owner: 1, level: 1 })
    expect(state.players[1].cash).toBe(START_MONEY - 100)
    expect(state.pending).toEqual({ kind: 'idle' })
    expect(events).toEqual([{ type: 'bought', player: 1, property: 2, price: 100, auction: false }])
    expect(state.log[0]).toEqual(events[0])
  })

  it('refuses a buyer in Jail', () => {
    let state = playing(2)
    state.players[1].inJail = true
    state = scanCard(state, 'P3').state
    const result = scanCard(state, 'B2')
    expect(result.events).toEqual([{ type: 'refused', reason: 'inJail' }])
    expect(result.state).toBe(state)
  })

  it('refuses a buyer without enough cash', () => {
    const state = scanCard(withCash(playing(2), 1, 99), 'P3').state
    const result = scanCard(state, 'B2')
    expect(result.events).toEqual([{ type: 'refused', reason: 'insufficientFunds' }])
    expect(result.state.properties[2].owner).toBeNull()
  })
})

describe('parity: rent payment then level +1; owner in Jail → no rent', () => {
  it('another player pays rent at the current level, then the level rises', () => {
    const state = own(playing(2), 0, 2, 2)
    const result = scanAll(state, 'P3', 'B2')
    expect(result.state.players[1].cash).toBe(START_MONEY - 140)
    expect(result.state.players[0].cash).toBe(START_MONEY + 140)
    expect(result.state.properties[2].level).toBe(3)
    expect(result.houseMoves).toEqual([{ property: 2, from: 2, to: 3 }])
    expect(result.events).toContainEqual({
      type: 'paid',
      from: 1,
      to: 0,
      amount: 140,
      reason: { kind: 'rent', property: 2, marathon: false },
    })
  })

  it('the level never goes above 5', () => {
    const state = own(playing(2), 0, 2, 5)
    const result = scanAll(state, 'P3', 'B2')
    expect(result.state.players[1].cash).toBe(START_MONEY - 800)
    expect(result.state.properties[2].level).toBe(5)
    expect(result.houseMoves).toEqual([])
  })

  it('no rent is paid and the level does not rise when the owner is in Jail', () => {
    const state = own(playing(2), 0, 2, 2)
    state.players[0].inJail = true
    const result = scanAll(state, 'P3', 'B2')
    expect(result.state.players[1].cash).toBe(START_MONEY)
    expect(result.state.properties[2].level).toBe(2)
    expect(result.events).toEqual([{ type: 'ownerInJail', payer: 1, owner: 0, property: 2 }])
  })

  it('rentOf and rentDue report the current rent', () => {
    const state = own(playing(2), 0, 2, 3)
    expect(rentOf(state, 2)).toBe(240)
    expect(rentDue(state, 2)).toBe(240)
    expect(rentOf(state, 0)).toBe(0)
  })
})

describe('parity: own Bank card raises own property level', () => {
  it('the owner showing their deed and Bank card raises the level by 1', () => {
    const state = own(playing(2), 0, 2, 1)
    const result = scanAll(state, 'P3', 'B1')
    expect(result.state.properties[2].level).toBe(2)
    expect(result.state.players[0].cash).toBe(START_MONEY)
    expect(result.events).toEqual([{ type: 'rentRaised', player: 0, property: 2, level: 2 }])
    expect(result.houseMoves).toEqual([{ property: 2, from: 1, to: 2 }])
  })
})

describe('parity: colour set bonus (+2 single owner, +1 split, once per group)', () => {
  it('+2 levels to every member when one owner completes the group', () => {
    const state = own(playing(2), 0, 0, 1)
    const result = scanAll(state, 'P2', 'B1')
    expect(result.state.properties[0].level).toBe(3)
    expect(result.state.properties[1].level).toBe(3)
    expect(result.state.bonusGiven).toEqual(['brown'])
    expect(result.events).toContainEqual({
      type: 'setBonus',
      group: 'brown',
      properties: [0, 1],
      levels: 2,
    })
  })

  it('+1 level when the completed group is split between owners', () => {
    let state = own(playing(2), 0, 2, 2)
    state = own(state, 1, 3, 1)
    const result = scanAll(state, 'P5', 'B1')
    expect(result.state.properties.slice(2, 5).map((p) => p.level)).toEqual([3, 2, 2])
  })

  it('does nothing while the group is incomplete', () => {
    const result = scanAll(playing(2), 'P3', 'B1')
    expect(result.state.properties[2].level).toBe(1)
    expect(result.state.bonusGiven).toEqual([])
  })

  it('is given only once per group per game', () => {
    let state = own(playing(2), 0, 0, 1)
    state = { ...state, bonusGiven: ['brown'] }
    const result = scanAll(state, 'P2', 'B1')
    expect(result.state.properties[0].level).toBe(1)
    expect(result.state.properties[1].level).toBe(1)
  })

  it('clamps the bonus at level 5', () => {
    const state = own(playing(2), 0, 0, 4)
    const result = scanAll(state, 'P2', 'B1')
    expect(result.state.properties[0].level).toBe(5)
    expect(result.state.properties[1].level).toBe(3)
  })
})

describe('shown and charged rent agree', () => {
  it.each([1, 2, 3, 4, 5])('charges rentDue at level %i, with and without marathon', (level) => {
    for (const marathon of [0, 2]) {
      const state = { ...own(playing(2), 0, 2, level), marathon }
      const due = rentDue(state, 2)
      const paid = scanAll(state, 'P3', 'B2').events.find((e) => e.type === 'paid')
      expect(paid).toMatchObject({ amount: due })
    }
  })
})
