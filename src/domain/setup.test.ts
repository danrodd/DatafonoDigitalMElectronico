import { describe, expect, it } from 'vitest'
import { START_MONEY } from './constants'
import { createGame } from './state'
import { newGameSamePlayers, scanCard, startGame } from './terminal'
import { playing } from './testing'

describe('parity: join/leave by Bank card, ≥ 2 players, M1,500 start', () => {
  it('starts in setup with nobody joined', () => {
    const state = createGame()
    expect(state.phase).toBe('setup')
    expect(state.players.map((p) => p.joined)).toEqual([false, false, false, false])
  })

  it('toggles a player in and out with their Bank card', () => {
    const joined = scanCard(createGame(), 'B2')
    expect(joined.state.players[1].joined).toBe(true)
    expect(joined.events).toEqual([{ type: 'playerToggled', player: 1, joined: true }])
    const left = scanCard(joined.state, 'B2')
    expect(left.state.players[1].joined).toBe(false)
  })

  it('refuses to start with fewer than 2 players', () => {
    const one = scanCard(createGame(), 'B1').state
    const result = startGame(one)
    expect(result.state.phase).toBe('setup')
    expect(result.events).toEqual([{ type: 'refused', reason: 'notEnoughPlayers' }])
  })

  it('gives each joined player the start money', () => {
    let state = scanCard(createGame(), 'B1').state
    state = scanCard(state, 'B3').state
    const { state: started } = startGame(state)
    expect(started.phase).toBe('play')
    expect(started.players.map((p) => p.cash)).toEqual([START_MONEY, 0, START_MONEY, 0])
  })

  it('refuses deeds, events and keys before the game starts', () => {
    const state = createGame()
    expect(scanCard(state, 'P1').events[0]).toEqual({ type: 'refused', reason: 'gameNotStarted' })
    expect(scanCard(state, 'E1').events[0]).toEqual({ type: 'refused', reason: 'gameNotStarted' })
  })

  it('refuses Bank cards of players not in the game', () => {
    const state = playing(2)
    expect(scanCard(state, 'B4').events).toEqual([{ type: 'refused', reason: 'notInGame' }])
  })

  it('shows the balance when a Bank card is shown while idle', () => {
    const result = scanCard(playing(2), 'B1')
    expect(result.events).toEqual([{ type: 'balance', player: 0 }])
    expect(result.state.pending).toEqual({ kind: 'idle' })
  })

  it('restarts with the same players already joined', () => {
    const over = { ...playing(3), phase: 'over' as const }
    const { state } = newGameSamePlayers(over)
    expect(state.phase).toBe('setup')
    expect(state.players.map((p) => p.joined)).toEqual([true, true, true, false])
    expect(state.players.every((p) => p.cash === 0)).toBe(true)
    expect(state.properties.every((p) => p.owner === null && p.level === 0)).toBe(true)
  })

  it('is plain serializable data', () => {
    const state = playing(2)
    expect(JSON.parse(JSON.stringify(state))).toEqual(state)
  })
})
