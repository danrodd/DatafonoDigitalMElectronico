import { describe, expect, it } from 'vitest'
import { ranking } from './payments'
import { wealthOf } from './state'
import { pressKey, scanCard, surrender } from './terminal'
import { own, playing, scanAll, withCash } from './testing'

/** Player 1 (cash `cash`) lands on player 0's P22 at level 1 (rent 300). */
function rentDebt(cash: number, ...owned: number[]) {
  let state = own(withCash(playing(3), 1, cash), 0, 21)
  for (const p of owned) state = own(state, 1, p)
  return scanAll(state, 'P22', 'B2')
}

describe('parity: payment queue, debt, surrender to Bank/player, change returned', () => {
  it('pays what they have; the rest becomes an open debt and undo is cleared', () => {
    const { state, events } = rentDebt(100, 0)
    expect(state.players[1].cash).toBe(0)
    expect(state.players[0].cash).toBe(1600)
    expect(state.debt).toEqual({
      debtor: 1,
      creditor: 0,
      remaining: 200,
      reason: { kind: 'rent', property: 21, marathon: false },
      surrendered: [],
    })
    expect(state.undo).toBeNull()
    expect(events).toContainEqual({
      type: 'shortfall',
      debtor: 1,
      creditor: 0,
      amount: 200,
      reason: { kind: 'rent', property: 21, marathon: false },
    })
  })

  it('blocks everything except surrendering while a debt is open', () => {
    const { state } = rentDebt(100, 0)
    expect(scanCard(state, 'B1').events).toEqual([{ type: 'refused', reason: 'debtOpen' }])
    expect(scanCard(state, 'E1').events).toEqual([{ type: 'refused', reason: 'debtOpen' }])
    expect(pressKey(state, 'go').events).toEqual([{ type: 'refused', reason: 'debtOpen' }])
  })

  it("refuses to surrender a deed that is not the debtor's", () => {
    const { state } = rentDebt(100, 0)
    expect(scanCard(state, 'P22').events).toEqual([
      { type: 'refused', reason: 'notDebtorProperty' },
    ])
  })

  it('surrender to a player moves ownership and keeps the level', () => {
    const { state } = rentDebt(100, 2, 3)
    state.properties[2].level = 3
    const result = scanCard(state, 'P3')
    expect(result.state.properties[2]).toEqual({ owner: 0, level: 3 })
    expect(result.state.debt?.remaining).toBe(100)
    expect(result.houseMoves).toEqual([])
  })

  it('surrender to the Bank makes the property unowned, level 0 (remove the house)', () => {
    let state = own(withCash(playing(2), 1, 30), 1, 4, 2)
    state.players[1].inJail = true
    state = scanCard(pressKey(state, 'jail').state, 'B2').state
    const result = surrender(state, 4)
    expect(result.state.properties[4]).toEqual({ owner: null, level: 0 })
    expect(result.houseMoves).toEqual([{ property: 4, from: 2, to: 0 }])
  })

  it('overpayment returns change to the debtor and settles the debt', () => {
    const { state } = rentDebt(250, 20)
    // debt of 50, surrendering P21 (price 350) returns 300
    const result = scanCard(state, 'P21')
    expect(result.state.debt).toBeNull()
    expect(result.state.players[1].cash).toBe(300)
    expect(result.events).toContainEqual({ type: 'changeReturned', player: 1, amount: 300 })
    expect(result.events).toContainEqual({
      type: 'debtSettled',
      debtor: 1,
      creditor: 0,
      surrendered: [20],
      change: 300,
    })
  })

  it('the queue continues after the debt is settled', () => {
    let { state } = rentDebt(250, 20)
    state = {
      ...state,
      queue: [{ from: 1, to: null, amount: 100, reason: { kind: 'jailExit' } }],
    }
    const result = scanCard(state, 'P21')
    expect(result.state.players[1].cash).toBe(200)
    expect(result.state.queue).toEqual([])
  })
})

describe('parity: bankruptcy ends game, Bank covers creditor, ranking + tie-break', () => {
  it('a debtor with no properties is bankrupt immediately and the game ends', () => {
    const { state, events } = rentDebt(100)
    expect(state.players[1]).toMatchObject({ bankrupt: true, cash: 0 })
    expect(state.players[0].cash).toBe(1500 + 100 + 200)
    expect(state.phase).toBe('over')
    expect(state.debt).toBeNull()
    expect(state.queue).toEqual([])
    expect(events).toContainEqual({ type: 'bankCoversDebt', creditor: 0, amount: 200 })
    expect(events).toContainEqual({ type: 'bankrupt', player: 1 })
  })

  it('a debtor who surrenders everything and still owes is bankrupt', () => {
    const { state } = rentDebt(0, 0)
    const result = scanCard(state, 'P1')
    expect(result.state.players[1].bankrupt).toBe(true)
    expect(result.state.properties[0].owner).toBe(0)
    expect(result.state.players[0].cash).toBe(1500 + 300 - 60)
    expect(result.state.phase).toBe('over')
  })

  it('the Bank does not pay itself when it is the creditor', () => {
    let state = withCash(playing(2), 1, 30)
    state.players[1].inJail = true
    state = scanCard(pressKey(state, 'jail').state, 'B2').state
    expect(state.phase).toBe('over')
    expect(state.players[0].cash).toBe(1500)
  })

  it('ranks remaining players by cash + purchase prices, best first', () => {
    let state = own(withCash(playing(3), 0, 100), 0, 21)
    state = own(withCash(state, 2, 600), 2, 0)
    expect(wealthOf(state, 0)).toBe(500)
    expect(ranking(state)).toEqual([
      { player: 1, wealth: 1500, topPrice: 0 },
      { player: 2, wealth: 660, topPrice: 60 },
      { player: 0, wealth: 500, topPrice: 400 },
    ])
  })

  it('breaks ties by the most expensive single property', () => {
    let state = own(withCash(playing(2), 0, 400), 0, 0)
    state = own(state, 0, 1)
    state = own(withCash(state, 1, 120), 1, 21)
    expect(ranking(state).map((r) => r.player)).toEqual([1, 0])
  })

  it('stores the final ranking without bankrupt players', () => {
    const { state } = rentDebt(100)
    expect(state.ranking.map((r) => r.player)).toEqual([0, 2])
  })
})
