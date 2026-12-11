// Which terminal keys apply right now, and the auction countdown.
// The engine still validates every action; these only light keys up and explain the dark ones.
import { AUCTION_TICKS } from '../domain/constants'
import { activePlayers, canUndo, type GameState, type RefusalReason } from '../domain/state'
import type { Key } from '../domain/terminal'

export type KeyId = Key | 'undo'
export const KEYS: readonly KeyId[] = [
  'go',
  'jail',
  'location',
  'auction',
  'bid20',
  'bid100',
  'exit',
  'undo',
]

/** Engine refusals plus the reasons only the UI knows. */
export type BlockReason = RefusalReason | 'nobodyInJail' | 'nothingPending'

/** Shared guard of keys and Jail tile buttons: play phase without an open debt. */
export function jailTileBlock(s: GameState): BlockReason | null {
  if (s.phase === 'setup') return 'gameNotStarted'
  if (s.phase === 'over') return 'gameOver'
  if (s.debt) return 'debtOpen'
  return null
}

/** Null when the key applies; otherwise why it does not. */
export function keyBlock(s: GameState, key: KeyId): BlockReason | null {
  const guard = jailTileBlock(s)
  if (guard) return guard
  const { pending } = s
  if (key === 'bid20' || key === 'bid100') return pending.kind === 'auction' ? null : 'noAuction'
  if (pending.kind === 'auction') return 'auctionInProgress'
  if (pending.kind === 'auctionWon' && key !== 'exit') return 'auctionInProgress'
  switch (key) {
    case 'jail':
      return activePlayers(s).some((p) => s.players[p].inJail) ? null : 'nobodyInJail'
    case 'auction': {
      const free =
        (pending.kind === 'property' || pending.kind === 'moveProperty') &&
        s.properties[pending.property].owner === null
      return free ? null : 'noFreeProperty'
    }
    case 'exit':
      return pending.kind === 'idle' ? 'nothingPending' : null
    case 'undo':
      return canUndo(s) ? null : 'nothingToUndo'
    default:
      return null
  }
}

/** Auction countdown: a start or a bid refills it; `close` is true once, when it hits zero. */
export function clockStep(
  ticks: number,
  input: 'start' | 'bid' | 'tick',
): { ticks: number; close: boolean } {
  if (input !== 'tick') return { ticks: AUCTION_TICKS, close: false }
  if (ticks <= 0) return { ticks: 0, close: false }
  return { ticks: ticks - 1, close: ticks === 1 }
}
