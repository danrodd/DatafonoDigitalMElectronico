import { describe, expect, it } from 'vitest'
import { START_MONEY } from './constants'
import { missDoubles, pressKey, releaseOnDoubles, scanCard, sendToJail } from './terminal'
import { own, playing, scanAll, withCash } from './testing'

describe('parity: GO, Jail exit, Location flows', () => {
  it('GO key then Bank card gives +200', () => {
    const go = pressKey(playing(2), 'go')
    expect(go.state.pending).toEqual({ kind: 'go' })
    const { state, events } = scanCard(go.state, 'B1')
    expect(state.players[0].cash).toBe(START_MONEY + 200)
    expect(events).toEqual([{ type: 'passedGo', player: 0, amount: 200 }])
    expect(state.pending).toEqual({ kind: 'idle' })
    expect(state.undo?.action).toEqual(events[0])
  })

  it('Jail key then Bank card of a jailed player pays 100 and frees them', () => {
    const jailed = sendToJail(playing(2), 1).state
    const { state, events } = scanCard(pressKey(jailed, 'jail').state, 'B2')
    expect(state.players[1]).toMatchObject({ inJail: false, jailTries: 0, cash: START_MONEY - 100 })
    expect(events).toContainEqual({
      type: 'paid',
      from: 1,
      to: null,
      amount: 100,
      reason: { kind: 'jailExit' },
    })
  })

  it('Jail key then Bank card of a free player sends them to Jail, without paying', () => {
    const start = pressKey(playing(2), 'jail').state
    start.players[1].jailTries = 2
    const { state, events } = scanCard(start, 'B2')
    expect(state.players[1]).toMatchObject({ inJail: true, jailTries: 0, cash: START_MONEY })
    expect(events).toEqual([{ type: 'sentToJail', player: 1, event: null }])
    expect(state.pending).toEqual({ kind: 'idle' })
  })

  it('the same Jail key later lets that player pay the exit fee', () => {
    const jailed = scanCard(pressKey(playing(2), 'jail').state, 'B1').state
    const paid = scanCard(pressKey(jailed, 'jail').state, 'B1')
    expect(paid.state.players[0]).toMatchObject({ inJail: false, cash: START_MONEY - 100 })
  })

  it('Jail exit goes through the payment queue and can create debt', () => {
    let state = own(withCash(playing(2), 1, 30), 1, 0)
    state = sendToJail(state, 1).state
    const result = scanCard(pressKey(state, 'jail').state, 'B2')
    expect(result.state.players[1].cash).toBe(0)
    expect(result.state.debt).toMatchObject({ debtor: 1, creditor: null, remaining: 70 })
  })

  it('Location: Bank card pays 100, then waits for the destination deed', () => {
    const loc = pressKey(playing(2), 'location').state
    const paid = scanCard(loc, 'B1')
    expect(paid.state.players[0].cash).toBe(START_MONEY - 100)
    expect(paid.events).toEqual([{ type: 'locationFee', player: 0, amount: 100 }])
    expect(paid.state.pending).toEqual({ kind: 'moveDeed', player: 0 })
  })

  it('Location is refused with less than 100', () => {
    const state = pressKey(withCash(playing(2), 0, 99), 'location').state
    expect(scanCard(state, 'B1').events).toEqual([{ type: 'refused', reason: 'insufficientFunds' }])
  })

  it('Location: a Bank card before the destination deed is refused', () => {
    const state = scanAll(pressKey(playing(2), 'location').state, 'B1').state
    expect(scanCard(state, 'B1').events).toEqual([
      { type: 'refused', reason: 'showDestinationFirst' },
    ])
  })

  it('Location: a free destination is bought by the same player', () => {
    const state = pressKey(playing(2), 'location').state
    const result = scanAll(state, 'B1', 'P4', 'B1')
    expect(result.state.properties[3]).toEqual({ owner: 0, level: 1 })
    expect(result.state.players[0].cash).toBe(START_MONEY - 100 - 100)
  })

  it('Location: only the player who moved can act on the destination', () => {
    const state = scanAll(pressKey(playing(2), 'location').state, 'B1', 'P4').state
    expect(state.pending).toEqual({ kind: 'moveProperty', player: 0, property: 3 })
    expect(scanCard(state, 'B2').events).toEqual([
      { type: 'refused', reason: 'waitingForOtherPlayer' },
    ])
  })

  it('Location: own destination raises its level, keeping the Location undo', () => {
    const state = own(playing(2), 0, 3, 2)
    const result = scanAll(pressKey(state, 'location').state, 'B1', 'P4', 'B1')
    expect(result.state.properties[3].level).toBe(3)
    expect(result.state.undo?.action).toEqual({ type: 'locationFee', player: 0, amount: 100 })
  })

  it("Location: another player's destination does nothing", () => {
    const state = own(playing(2), 1, 3, 2)
    const result = scanAll(pressKey(state, 'location').state, 'B1', 'P4', 'B1')
    expect(result.events).toEqual([{ type: 'moveNothingToDo', property: 3, owner: 1 }])
    expect(result.state.players[0].cash).toBe(START_MONEY - 100)
    expect(result.state.properties[3].level).toBe(2)
    expect(result.state.pending).toEqual({ kind: 'idle' })
  })

  it('exit key returns to idle', () => {
    expect(pressKey(pressKey(playing(2), 'go').state, 'exit').state.pending).toEqual({
      kind: 'idle',
    })
  })

  it('keys are refused before the game starts', () => {
    const state = { ...playing(2), phase: 'setup' as const }
    expect(pressKey(state, 'go').events).toEqual([{ type: 'refused', reason: 'gameNotStarted' }])
  })
})

describe('parity: Jail tile — send, failed tries, 3rd try prompt, doubles release', () => {
  it('sends a player to Jail and resets tries', () => {
    const state = playing(2)
    state.players[0].jailTries = 2
    const result = sendToJail(state, 0)
    expect(result.state.players[0]).toMatchObject({ inJail: true, jailTries: 0 })
    expect(result.events).toEqual([{ type: 'sentToJail', player: 0, event: null }])
  })

  it('counts failed tries and asks the player to pay at the 3rd', () => {
    let state = sendToJail(playing(2), 0).state
    state = missDoubles(state, 0).state
    state = missDoubles(state, 0).state
    expect(state.players[0].jailTries).toBe(2)
    expect(state.pending).toEqual({ kind: 'idle' })
    const third = missDoubles(state, 0)
    expect(third.events).toEqual([{ type: 'missedDoubles', player: 0, tries: 3 }])
    expect(third.state.pending).toEqual({ kind: 'jailExit', player: 0 })
    const paid = scanCard(third.state, 'B1')
    expect(paid.state.players[0]).toMatchObject({ inJail: false, cash: START_MONEY - 100 })
  })

  it('releases on doubles without paying', () => {
    let state = sendToJail(playing(2), 0).state
    state = missDoubles(state, 0).state
    const result = releaseOnDoubles(state, 0)
    expect(result.state.players[0]).toMatchObject({
      inJail: false,
      jailTries: 0,
      cash: START_MONEY,
    })
    expect(result.events).toEqual([{ type: 'releasedOnDoubles', player: 0 }])
  })

  it('refuses tries and release for a player who is not in Jail', () => {
    expect(missDoubles(playing(2), 0).events).toEqual([{ type: 'refused', reason: 'notInJail' }])
    expect(releaseOnDoubles(playing(2), 0).events).toEqual([
      { type: 'refused', reason: 'notInJail' },
    ])
  })
})

describe('Jail tile guards', () => {
  const thirdTry = () => {
    let state = sendToJail(playing(2), 0).state
    for (let i = 0; i < 3; i++) state = missDoubles(state, 0).state
    return state
  }

  it('after the 3rd failed try only that player may pay the exit fee', () => {
    const state = thirdTry()
    state.players[1].inJail = true
    const result = scanCard(state, 'B2')
    expect(result.events).toEqual([{ type: 'refused', reason: 'waitingForOtherPlayer' }])
    expect(result.state).toBe(state)
  })

  it.each([
    ['sendToJail', sendToJail],
    ['missDoubles', missDoubles],
    ['releaseOnDoubles', releaseOnDoubles],
  ])('%s is refused while a debt is open', (_name, act) => {
    let state = own(withCash(playing(2), 1, 30), 1, 0)
    state = sendToJail(state, 0).state
    state = scanCard(pressKey(sendToJail(state, 1).state, 'jail').state, 'B2').state
    expect(state.debt).not.toBeNull()
    const result = act(state, 0)
    expect(result.events).toEqual([{ type: 'refused', reason: 'debtOpen' }])
    expect(result.state).toBe(state)
  })

  it.each([
    ['sendToJail', sendToJail],
    ['missDoubles', missDoubles],
    ['releaseOnDoubles', releaseOnDoubles],
  ])('%s refuses a player out of range, not joined or bankrupt', (_name, act) => {
    const state = playing(2)
    state.players[1].bankrupt = true
    for (const player of [-1, 2, 4, 1.5]) {
      expect(act(state, player).events).toEqual([{ type: 'refused', reason: 'notInGame' }])
    }
    expect(act(state, 1).events).toEqual([{ type: 'refused', reason: 'notInGame' }])
  })

  it('the exit key is refused while a debt is open', () => {
    let state = own(withCash(playing(2), 1, 30), 1, 0)
    state = scanCard(pressKey(sendToJail(state, 1).state, 'jail').state, 'B2').state
    const result = pressKey(state, 'exit')
    expect(result.events).toEqual([{ type: 'refused', reason: 'debtOpen' }])
    expect(result.state).toBe(state)
  })
})
