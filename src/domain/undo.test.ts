import { describe, expect, it } from 'vitest'
import { LOG_SIZE, START_MONEY } from './constants'
import { canUndo } from './state'
import { pressKey, scanCard, sendToJail, undo } from './terminal'
import { own, playing, scanAll } from './testing'

describe('parity: undo (single snapshot) and its clearing rules — confirmation is UI', () => {
  it('reverts a purchase including the colour set bonus', () => {
    const before = own(playing(2), 0, 0, 1)
    const bought = scanAll(before, 'P2', 'B1').state
    const result = undo(bought)
    expect(result.state.players).toEqual(before.players)
    expect(result.state.properties).toEqual(before.properties)
    expect(result.state.bonusGiven).toEqual([])
    expect(result.state.undo).toBeNull()
    expect(result.houseMoves).toEqual([
      { property: 0, from: 3, to: 1 },
      { property: 1, from: 3, to: 0 },
    ])
    expect(result.events).toEqual([
      {
        type: 'undone',
        action: { type: 'bought', player: 0, property: 1, price: 60, auction: false },
      },
    ])
  })

  it('reverts a rent payment including the marathon counter', () => {
    let state = own(playing(2), 0, 2, 2)
    state = pressKey(scanCard(state, 'E15').state, 'exit').state
    const paid = scanAll(state, 'P3', 'B2').state
    const result = undo(paid)
    expect(result.state.marathon).toBe(2)
    expect(result.state.players[1].cash).toBe(START_MONEY)
    expect(result.state.properties[2].level).toBe(2)
  })

  it.each([
    ['GO', (s: ReturnType<typeof playing>) => scanCard(pressKey(s, 'go').state, 'B1').state],
    [
      'Location fee',
      (s: ReturnType<typeof playing>) => scanCard(pressKey(s, 'location').state, 'B1').state,
    ],
    ['rent raise', (s: ReturnType<typeof playing>) => scanAll(own(s, 0, 2), 'P3', 'B1').state],
    [
      'Jail exit',
      (s: ReturnType<typeof playing>) =>
        scanCard(pressKey(sendToJail(s, 0).state, 'jail').state, 'B1').state,
    ],
  ])('is taken by %s', (_name, act) => {
    const state = act(playing(2))
    expect(canUndo(state)).toBe(true)
    expect(undo(state).state.players[0].cash).toBe(START_MONEY)
  })

  it('clears the queue and returns to idle', () => {
    const state = scanCard(pressKey(playing(2), 'go').state, 'B1').state
    const queued = {
      ...state,
      queue: [{ from: 0, to: null, amount: 5, reason: { kind: 'jailExit' as const } }],
    }
    const result = undo(queued)
    expect(result.state.queue).toEqual([])
    expect(result.state.pending).toEqual({ kind: 'idle' })
  })

  it('is cleared by applying it (only one level)', () => {
    const state = undo(scanCard(pressKey(playing(2), 'go').state, 'B1').state).state
    expect(canUndo(state)).toBe(false)
    expect(undo(state).events).toEqual([{ type: 'refused', reason: 'nothingToUndo' }])
  })

  it('is refused while a debt is open', () => {
    const state = {
      ...scanCard(pressKey(playing(2), 'go').state, 'B1').state,
      debt: {
        debtor: 0,
        creditor: null,
        remaining: 1,
        reason: { kind: 'jailExit' as const },
        surrendered: [],
      },
    }
    expect(canUndo(state)).toBe(false)
    expect(undo(state).events).toEqual([{ type: 'refused', reason: 'nothingToUndo' }])
  })
})

describe('parity: log (80), newest first', () => {
  it('keeps at most 80 entries with the newest first', () => {
    let state = playing(2)
    for (let i = 0; i < 100; i++) state = scanCard(pressKey(state, 'go').state, 'B1').state
    expect(state.log).toHaveLength(LOG_SIZE)
    expect(state.log[0]).toEqual({ type: 'passedGo', player: 0, amount: 200 })
  })
})

describe('undo does not silently revert later Jail tile actions', () => {
  it('keeps a player sent to Jail after the snapshot', () => {
    const paid = scanCard(pressKey(playing(2), 'go').state, 'B1').state
    const jailed = sendToJail(paid, 1).state
    const result = undo(jailed)
    expect(result.state.players[0].cash).toBe(START_MONEY)
    expect(result.state.players[1]).toMatchObject({ inJail: true, jailTries: 0 })
  })

  it('still puts the payer back in Jail when undoing a Jail exit', () => {
    const state = scanCard(pressKey(sendToJail(playing(2), 0).state, 'jail').state, 'B1').state
    expect(undo(state).state.players[0]).toMatchObject({ inJail: true, cash: START_MONEY })
  })
})
