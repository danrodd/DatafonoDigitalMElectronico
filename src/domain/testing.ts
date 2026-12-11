// Test helpers (imported only by *.test.ts files).
import type { CardId } from './cards'
import { createGame, type GameState, type PlayerIndex, type PropertyIndex } from './state'
import { scanCard, startGame } from './terminal'

/** A game in play with players 0..count-1 joined and the start money paid. */
export function playing(count: number): GameState {
  let state = createGame()
  for (let p = 0; p < count; p++) state = scanCard(state, `B${p + 1}` as CardId).state
  return startGame(state).state
}

/** Returns a copy of `state` where `player` owns `property` at `level`. */
export function own(
  state: GameState,
  player: PlayerIndex,
  property: PropertyIndex,
  level = 1,
): GameState {
  const properties = state.properties.map((p, i) => (i === property ? { owner: player, level } : p))
  return { ...state, properties }
}

/** Returns a copy of `state` with `player`'s cash set. */
export function withCash(state: GameState, player: PlayerIndex, cash: number): GameState {
  const players = state.players.map((p, i) => (i === player ? { ...p, cash } : p))
  return { ...state, players }
}

/** Applies a sequence of card scans and returns the last result. */
export function scanAll(state: GameState, ...cards: CardId[]) {
  let result = { state, events: [], houseMoves: [] } as ReturnType<typeof scanCard>
  for (const card of cards) result = scanCard(result.state, card)
  return result
}
