import { describe, expect, it } from 'vitest'
import { START_MONEY } from './constants'
import { rentDue } from './state'
import { pressKey, scanCard } from './terminal'
import { own, playing, scanAll, withCash } from './testing'

// Event cards by type (Appendix C): E1 both, E2 move, E3 swap, E4 groupUp, E7 partyUp,
// E8 max, E9 perProp, E10 none, E12 jail, E13 groupDown, E14 sideDown, E15 marathon,
// E16 min, E23 sideUp.

describe('event cards: common rules (§4.9)', () => {
  it('shows the event and waits for the card its type needs', () => {
    const result = scanCard(playing(2), 'E4')
    expect(result.events).toEqual([{ type: 'eventShown', event: 3, eventType: 'groupUp' }])
    expect(result.state.pending).toEqual({ kind: 'event', event: 3, type: 'groupUp', picked: [] })
  })

  it('clears the undo snapshot', () => {
    const state = scanCard(pressKey(playing(2), 'go').state, 'B1').state
    expect(state.undo).not.toBeNull()
    expect(scanCard(state, 'E10').state.undo).toBeNull()
  })

  it('is blocked while a debt is open', () => {
    const state = {
      ...playing(2),
      debt: {
        debtor: 0,
        creditor: null,
        remaining: 10,
        reason: { kind: 'jailExit' as const },
        surrendered: [],
      },
    }
    expect(scanCard(state, 'E1').events).toEqual([{ type: 'refused', reason: 'debtOpen' }])
  })

  it('refuses the wrong card type', () => {
    const deedEvent = scanCard(playing(2), 'E4').state
    expect(scanCard(deedEvent, 'B1').events).toEqual([{ type: 'refused', reason: 'needsDeed' }])
    const bankEvent = scanCard(playing(2), 'E9').state
    expect(scanCard(bankEvent, 'P1').events).toEqual([{ type: 'refused', reason: 'needsBankCard' }])
    const noCard = scanCard(playing(2), 'E10').state
    expect(scanCard(noCard, 'P1').events).toEqual([{ type: 'refused', reason: 'needsNoCard' }])
    expect(scanCard(noCard, 'B1').events).toEqual([{ type: 'refused', reason: 'needsNoCard' }])
  })
})

describe('parity: all 12 event types (Appendix C)', () => {
  it('both: two different Bank cards get +200 each; the same card twice is refused', () => {
    let state = scanAll(playing(3), 'E1', 'B1').state
    expect(state.players[0].cash).toBe(START_MONEY + 200)
    expect(scanCard(state, 'B1').events).toEqual([{ type: 'refused', reason: 'alreadyReceived' }])
    const result = scanCard(state, 'B3')
    state = result.state
    expect(state.players[2].cash).toBe(START_MONEY + 200)
    expect(result.events).toEqual([{ type: 'eventBonus', event: 0, player: 2, amount: 200 }])
    expect(state.pending).toEqual({ kind: 'idle' })
  })

  it('move: any player moves, no fee; the destination can be bought', () => {
    const moved = scanCard(playing(2), 'E2').state
    expect(moved.pending).toEqual({ kind: 'moveDeed', player: null })
    const result = scanAll(moved, 'P5', 'B2')
    expect(result.state.properties[4]).toEqual({ owner: 1, level: 1 })
    expect(result.state.players[1].cash).toBe(START_MONEY - 120)
  })

  it('swap: own deed then another player’s deed swaps owners; levels stay', () => {
    let state = own(own(playing(2), 0, 2, 4), 1, 15, 1)
    state = scanAll(state, 'E3', 'P3').state
    expect(state.pending).toMatchObject({ kind: 'event', picked: [2] })
    const result = scanCard(state, 'P16')
    expect(result.state.properties[2]).toEqual({ owner: 1, level: 4 })
    expect(result.state.properties[15]).toEqual({ owner: 0, level: 1 })
    expect(result.houseMoves).toEqual([])
    expect(result.events).toEqual([
      { type: 'propertiesSwapped', event: 2, a: 2, b: 15, ownerA: 0, ownerB: 1 },
    ])
  })

  it('swap: refuses unowned deeds and two deeds of the same owner', () => {
    const state = own(own(playing(2), 0, 2), 0, 3)
    const started = scanCard(state, 'E3').state
    expect(scanCard(started, 'P1').events).toEqual([
      { type: 'refused', reason: 'propertyNotOwned' },
    ])
    const picked = scanCard(started, 'P3').state
    expect(scanCard(picked, 'P4').events).toEqual([{ type: 'refused', reason: 'needsOtherOwner' }])
  })

  it('groupUp: every owned property in the colour group +1', () => {
    let state = own(own(playing(2), 0, 2, 1), 1, 4, 5)
    state = scanCard(state, 'E4').state
    const result = scanCard(state, 'P3')
    expect(result.state.properties.slice(2, 5).map((p) => p.level)).toEqual([2, 0, 5])
    expect(result.houseMoves).toEqual([{ property: 2, from: 1, to: 2 }])
    expect(result.events).toEqual([
      { type: 'levelsChanged', event: 3, property: 2, changed: [2, 4] },
    ])
    expect(result.state.pending).toEqual({ kind: 'idle' })
  })

  it('groupUp / groupDown: need an owned deed', () => {
    const state = scanCard(playing(2), 'E13').state
    expect(scanCard(state, 'P1').events).toEqual([{ type: 'refused', reason: 'propertyNotOwned' }])
  })

  it('groupDown: every owned property in the group −1, never below 1', () => {
    const state = own(own(playing(2), 0, 0, 3), 1, 1, 1)
    const result = scanAll(state, 'E13', 'P1')
    expect(result.state.properties[0].level).toBe(2)
    expect(result.state.properties[1].level).toBe(1)
  })

  it('sideUp: any deed; every owned property on that board side +1', () => {
    const state = own(own(own(playing(2), 0, 5, 1), 1, 10, 2), 1, 11, 1)
    const result = scanAll(state, 'E23', 'P7')
    expect(result.state.properties[5].level).toBe(2)
    expect(result.state.properties[10].level).toBe(3)
    expect(result.state.properties[11].level).toBe(1)
  })

  it('sideDown: every owned property on that side −1; nothing owned → no change', () => {
    const state = own(playing(2), 0, 19, 3)
    expect(scanAll(state, 'E14', 'P18').state.properties[19].level).toBe(2)
    const none = scanAll(playing(2), 'E14', 'P1')
    expect(none.events).toEqual([{ type: 'levelsChanged', event: 13, property: 0, changed: [] }])
  })

  it('partyUp: that property +1, its owned board neighbours −1 (wrapping)', () => {
    const state = own(own(own(playing(2), 0, 0, 2), 1, 21, 3), 1, 1, 1)
    const result = scanAll(state, 'E7', 'P1')
    expect(result.state.properties[0].level).toBe(3)
    expect(result.state.properties[21].level).toBe(2)
    expect(result.state.properties[1].level).toBe(1)
  })

  it('max: an owned deed goes to level 5', () => {
    const result = scanAll(own(playing(2), 0, 7, 2), 'E8', 'P8')
    expect(result.state.properties[7].level).toBe(5)
    expect(scanAll(playing(2), 'E8', 'P8').events).toEqual([
      { type: 'refused', reason: 'propertyNotOwned' },
    ])
  })

  it('min: an owned deed goes to level 1; unowned → nothing changes', () => {
    expect(scanAll(own(playing(2), 0, 7, 4), 'E16', 'P8').state.properties[7].level).toBe(1)
    const unowned = scanAll(playing(2), 'E16', 'P8')
    expect(unowned.state.properties[7]).toEqual({ owner: null, level: 0 })
    expect(unowned.state.pending).toEqual({ kind: 'idle' })
  })

  it('perProp: pays 50 × properties owned to the Bank through the queue', () => {
    const state = own(own(playing(2), 0, 0), 0, 1)
    const result = scanAll(state, 'E9', 'B1')
    expect(result.state.players[0].cash).toBe(START_MONEY - 100)
    expect(result.events).toContainEqual({
      type: 'paid',
      from: 0,
      to: null,
      amount: 100,
      reason: { kind: 'perProperty', event: 8, count: 2 },
    })
  })

  it('perProp: can create debt', () => {
    const state = own(own(withCash(playing(2), 0, 40), 0, 0), 0, 1)
    expect(scanAll(state, 'E9', 'B1').state.debt?.remaining).toBe(60)
  })

  it('jail: the shown player goes to Jail without passing GO', () => {
    const result = scanAll(playing(2), 'E12', 'B2')
    expect(result.state.players[1]).toMatchObject({ inJail: true, jailTries: 0, cash: START_MONEY })
    expect(result.events).toEqual([{ type: 'sentToJail', player: 1, event: 11 }])
  })

  it('marathon: the next 2 rent payments are charged at level 1', () => {
    let state = own(playing(2), 0, 2, 4)
    const shown = scanCard(state, 'E15')
    expect(shown.events).toContainEqual({ type: 'marathon', event: 14, rents: 2 })
    state = pressKey(shown.state, 'exit').state
    expect(rentDue(state, 2)).toBe(80)
    state = scanAll(state, 'P3', 'B2').state
    expect(state.players[1].cash).toBe(START_MONEY - 80)
    expect(state.properties[2].level).toBe(5)
    expect(state.marathon).toBe(1)
    const second = scanAll(state, 'P3', 'B2')
    expect(second.events).toContainEqual({
      type: 'paid',
      from: 1,
      to: 0,
      amount: 80,
      reason: { kind: 'rent', property: 2, marathon: true },
    })
    state = scanAll(second.state, 'P3', 'B2').state
    expect(state.players[1].cash).toBe(START_MONEY - 80 - 80 - 800)
  })

  it('none: informational, exit returns to idle', () => {
    const state = scanCard(playing(2), 'E10').state
    expect(state.pending).toMatchObject({ kind: 'event', type: 'none' })
    expect(pressKey(state, 'exit').state.pending).toEqual({ kind: 'idle' })
  })
})
