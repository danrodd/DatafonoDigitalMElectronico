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

// ---------- the three hardware keys: ✓ confirm · actions · ✕ cancel ----------

export type HardKey = 'ok' | 'menu' | 'cancel'

/** Options of the actions menu (middle key), in screen order. */
export const MENU_KEYS: readonly KeyId[] = ['go', 'jail', 'location', 'auction', 'undo']

/** UI state that changes what a hardware key means. */
export type HardUi = {
  /** The actions menu is open on the LCD. */
  menu: boolean
  /** Option highlighted in the menu. */
  pick: KeyId | null
  /** The undo confirmation is on screen. */
  confirmUndo: boolean
  /** A receipt or balance screen covers the prompt. */
  overlay: boolean
}

export type HardAction =
  | { kind: 'press'; key: KeyId }
  | { kind: 'start' }
  | { kind: 'newGame' }
  | { kind: 'openMenu' }
  | { kind: 'closeMenu' }
  | { kind: 'runMenu' }
  | { kind: 'undoYes' }
  | { kind: 'undoNo' }
  | { kind: 'dismiss' }
  | { kind: 'none' }

const press = (key: KeyId): HardAction => ({ kind: 'press', key })
const NONE: HardAction = { kind: 'none' }

function freePropertyOnScreen(s: GameState): boolean {
  const p = s.pending
  return (
    (p.kind === 'property' || p.kind === 'moveProperty') && s.properties[p.property].owner === null
  )
}

/**
 * What a hardware key does now. Confirm and cancel are Listo; cancel starts the auction on a free
 * property; during an auction confirm bids +20 and the middle key +100; otherwise the middle key
 * opens the actions menu (Salida, Cárcel, Ubicación, Subasta, Deshacer).
 */
export function hardKey(s: GameState, key: HardKey, ui: HardUi): HardAction {
  if (s.phase === 'setup') return key === 'ok' ? { kind: 'start' } : NONE
  if (s.phase === 'over') return key === 'ok' ? { kind: 'newGame' } : NONE
  if (ui.confirmUndo) {
    if (key === 'menu') return NONE
    return { kind: key === 'ok' ? 'undoYes' : 'undoNo' }
  }
  if (ui.menu) return { kind: key === 'ok' ? 'runMenu' : 'closeMenu' }
  if (s.pending.kind === 'auction') {
    return press(key === 'ok' ? 'bid20' : key === 'menu' ? 'bid100' : 'exit')
  }
  if (key === 'menu') return { kind: 'openMenu' }
  if (ui.overlay) return { kind: 'dismiss' }
  if (key === 'cancel' && freePropertyOnScreen(s)) return press('auction')
  return press('exit')
}

/** Null when the hardware key does something now; otherwise why it is dimmed. */
export function hardKeyBlock(s: GameState, key: HardKey, ui: HardUi): BlockReason | null {
  const action = hardKey(s, key, ui)
  switch (action.kind) {
    case 'press':
      return keyBlock(s, action.key)
    case 'start':
      return s.players.filter((p) => p.joined).length < 2 ? 'notEnoughPlayers' : null
    case 'openMenu':
      return jailTileBlock(s)
    case 'runMenu':
      return ui.pick ? keyBlock(s, ui.pick) : 'nothingPending'
    case 'none':
      return 'nothingPending'
    default:
      return null
  }
}
