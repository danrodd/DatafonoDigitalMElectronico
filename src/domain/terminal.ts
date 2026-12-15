// Terminal inputs: card scans, keys and scoreboard buttons. This is the public entry point
// the UI calls; each function returns a Result (new state, events, house moves).
import { ALL_CARDS, type CardId, parseCard } from './cards'
import {
  BID_LARGE,
  BID_SMALL,
  GO_AMOUNT,
  JAIL_EXIT_FEE,
  JAIL_MAX_TRIES,
  LOCATION_FEE,
  MIN_PLAYERS,
  START_MONEY,
} from './constants'
import { eventBank, eventDeed, startEvent } from './events'
import { queuePayment, runQueue, surrenderProperty } from './payments'
import { bankOnProperty, buy } from './properties'
import {
  activePlayers,
  createGame,
  type EventIndex,
  type GameState,
  type PlayerIndex,
  type PropertyIndex,
  type RefusalReason,
  type Result,
  record,
  snapshot,
  type Tx,
  transact,
} from './state'

export type Key = 'go' | 'jail' | 'location' | 'auction' | 'bid20' | 'bid100' | 'exit'

/** Gives each joined player `startMoney` (M1,500 unless chosen in Settings). */
export function startGame(state: GameState, startMoney: number = START_MONEY): Result {
  return transact(state, (tx) => {
    const { s } = tx
    if (s.phase !== 'setup') return 'alreadyStarted'
    if (s.players.filter((p) => p.joined).length < MIN_PLAYERS) return 'notEnoughPlayers'
    for (const p of s.players) {
      if (p.joined) {
        p.cash = startMoney
        p.jailTries = 0
      }
    }
    s.phase = 'play'
    record(tx, { type: 'gameStarted', startMoney })
  })
}

/** Back to setup with the same players joined (deeds kept). */
export function newGameSamePlayers(state: GameState): Result {
  return transact(state, (tx) => {
    if (state.phase !== 'over') return 'gameNotOver'
    const fresh = createGame(state.deeds)
    fresh.players.forEach((p, i) => {
      p.joined = state.players[i].joined
    })
    tx.s = fresh
    record(tx, { type: 'newGameSamePlayers' })
  })
}

export function scanCard(state: GameState, id: CardId): Result {
  if (!ALL_CARDS.includes(id)) return transact(state, () => 'unknownCard')
  const card = parseCard(id)
  if (card.kind === 'bank') return scanBank(state, card.player)
  if (card.kind === 'deed') return scanDeed(state, card.property)
  return scanEvent(state, card.event)
}

function scanEvent(state: GameState, event: EventIndex): Result {
  return transact(state, (tx) => {
    const refusal = notPlaying(tx.s) ?? (tx.s.debt ? 'debtOpen' : undefined)
    if (refusal) return refusal
    const { kind } = tx.s.pending
    if (kind === 'auction' || kind === 'auctionWon') return 'auctionInProgress'
    startEvent(tx, event)
  })
}

/** Debtor hands over a deed (tap instead of scan). */
export function surrender(state: GameState, property: PropertyIndex): Result {
  return transact(state, (tx) => surrenderProperty(tx, property))
}

function notPlaying(s: GameState): RefusalReason | undefined {
  if (s.phase === 'setup') return 'gameNotStarted'
  if (s.phase === 'over') return 'gameOver'
}

export function pressKey(state: GameState, key: Key): Result {
  return transact(state, (tx) => {
    const { s } = tx
    const refusal = notPlaying(s) ?? (s.debt ? 'debtOpen' : undefined)
    if (refusal) return refusal
    switch (key) {
      case 'exit':
        s.pending = { kind: 'idle' }
        return
      case 'go':
        s.pending = { kind: 'go' }
        return
      case 'jail':
        s.pending = { kind: 'jailExit', player: null }
        return
      case 'location':
        s.pending = { kind: 'location' }
        return
      case 'auction':
        return startAuction(tx)
      case 'bid20':
        return placeBid(tx, BID_SMALL)
      case 'bid100':
        return placeBid(tx, BID_LARGE)
    }
  })
}

// ---------- auction (the countdown lives in the UI; it calls closeAuction at the end) ----------

function startAuction(tx: Tx): RefusalReason | undefined {
  const { s } = tx
  const pending = s.pending
  const onScreen =
    pending.kind === 'property' || pending.kind === 'moveProperty' ? pending.property : null
  if (onScreen === null || s.properties[onScreen].owner !== null) return 'noFreeProperty'
  s.pending = { kind: 'auction', property: onScreen, bid: 0 }
  record(tx, { type: 'auctionStarted', property: onScreen })
}

function placeBid(tx: Tx, increment: number): RefusalReason | undefined {
  const pending = tx.s.pending
  if (pending.kind !== 'auction') return 'noAuction'
  pending.bid += increment
  record(tx, { type: 'bid', bid: pending.bid })
}

/** Countdown reached zero: no bids -> idle; otherwise the winner shows their Bank card. */
export function closeAuction(state: GameState): Result {
  return transact(state, (tx) => {
    const { s } = tx
    const pending = s.pending
    if (pending.kind !== 'auction') return 'noAuction'
    const { property, bid } = pending
    if (bid === 0) {
      s.pending = { kind: 'idle' }
      record(tx, { type: 'auctionNoBids', property })
      return
    }
    s.pending = { kind: 'auctionWon', property, bid }
    record(tx, { type: 'auctionSold', property, bid })
  })
}

function scanBank(state: GameState, player: PlayerIndex): Result {
  return transact(state, (tx) => {
    const { s } = tx
    const p = s.players[player]
    if (s.phase === 'setup') {
      p.joined = !p.joined
      record(tx, { type: 'playerToggled', player, joined: p.joined })
      return
    }
    if (s.phase === 'over') return 'gameOver'
    if (!p.joined) return 'notInGame'
    if (s.debt) return 'debtOpen'
    const pending = s.pending
    switch (pending.kind) {
      case 'property':
        return bankOnProperty(tx, player, pending.property, false)
      case 'moveDeed':
        return 'showDestinationFirst'
      case 'moveProperty':
        if (pending.player !== null && pending.player !== player) return 'waitingForOtherPlayer'
        return bankOnProperty(tx, player, pending.property, true)
      case 'go':
        return passGo(tx, player)
      case 'jailExit':
        if (pending.player !== null && pending.player !== player) return 'waitingForOtherPlayer'
        if (pending.player === null && !p.inJail) {
          s.pending = { kind: 'idle' }
          return jail(tx, player)
        }
        return exitJail(tx, player)
      case 'location':
        return payLocation(tx, player)
      case 'auction':
        return 'auctionInProgress'
      case 'auctionWon':
        return buy(tx, player, pending.property, pending.bid, true)
      case 'event':
        return eventBank(tx, player)
      default:
        return showBalance(tx, player)
    }
  })
}

function showBalance(tx: Tx, player: PlayerIndex): undefined {
  tx.s.pending = { kind: 'idle' }
  record(tx, { type: 'balance', player })
}

function passGo(tx: Tx, player: PlayerIndex): undefined {
  const { s } = tx
  const event = { type: 'passedGo', player, amount: GO_AMOUNT } as const
  s.undo = snapshot(s, event)
  s.players[player].cash += GO_AMOUNT
  s.pending = { kind: 'idle' }
  record(tx, event)
}

function exitJail(tx: Tx, player: PlayerIndex): RefusalReason | undefined {
  const { s } = tx
  const p = s.players[player]
  if (!p.inJail) return 'notInJail'
  const reason = { kind: 'jailExit' } as const
  s.undo = snapshot(s, { type: 'paid', from: player, to: null, amount: JAIL_EXIT_FEE, reason })
  p.inJail = false
  p.jailTries = 0
  s.pending = { kind: 'idle' }
  queuePayment(tx, player, null, JAIL_EXIT_FEE, reason)
  runQueue(tx)
}

function payLocation(tx: Tx, player: PlayerIndex): RefusalReason | undefined {
  const { s } = tx
  const p = s.players[player]
  if (p.cash < LOCATION_FEE) return 'insufficientFunds'
  const event = { type: 'locationFee', player, amount: LOCATION_FEE } as const
  s.undo = snapshot(s, event)
  p.cash -= LOCATION_FEE
  s.pending = { kind: 'moveDeed', player }
  record(tx, event)
}

function scanDeed(state: GameState, property: PropertyIndex): Result {
  return transact(state, (tx) => {
    const { s } = tx
    const refusal = notPlaying(s)
    if (refusal) return refusal
    if (s.debt) return surrenderProperty(tx, property)
    const pending = s.pending
    if (pending.kind === 'event') return eventDeed(tx, property)
    if (pending.kind === 'auction' || pending.kind === 'auctionWon') return 'auctionInProgress'
    if (pending.kind === 'moveDeed') {
      s.pending = { kind: 'moveProperty', player: pending.player, property }
    } else {
      s.pending = { kind: 'property', property }
    }
    record(tx, { type: 'propertyShown', property })
  })
}

// ---------- Jail tile (scoreboard buttons) ----------

/** Jail tile buttons share the debt guard (§4.10) and only apply to players still in the game. */
function jailTileRefusal(s: GameState, player: PlayerIndex): RefusalReason | undefined {
  const refusal = notPlaying(s) ?? (s.debt ? 'debtOpen' : undefined)
  if (refusal) return refusal
  if (!activePlayers(s).includes(player)) return 'notInGame'
}

export function sendToJail(state: GameState, player: PlayerIndex): Result {
  return transact(state, (tx) => {
    const refusal = jailTileRefusal(tx.s, player)
    if (refusal) return refusal
    jail(tx, player)
  })
}

/** Puts a player in Jail with no failed tries (Go to Jail square or the Jail tile button). */
function jail(tx: Tx, player: PlayerIndex): undefined {
  const p = tx.s.players[player]
  p.inJail = true
  p.jailTries = 0
  record(tx, { type: 'sentToJail', player, event: null })
}

/** A failed doubles roll. At the 3rd try the terminal asks that player to pay the exit fee. */
export function missDoubles(state: GameState, player: PlayerIndex): Result {
  return transact(state, (tx) => {
    const { s } = tx
    const refusal = jailTileRefusal(s, player)
    if (refusal) return refusal
    const p = s.players[player]
    if (!p.inJail) return 'notInJail'
    p.jailTries += 1
    record(tx, { type: 'missedDoubles', player, tries: p.jailTries })
    if (p.jailTries >= JAIL_MAX_TRIES) s.pending = { kind: 'jailExit', player }
  })
}

export function releaseOnDoubles(state: GameState, player: PlayerIndex): Result {
  return transact(state, (tx) => {
    const refusal = jailTileRefusal(tx.s, player)
    if (refusal) return refusal
    const p = tx.s.players[player]
    if (!p.inJail) return 'notInJail'
    p.inJail = false
    p.jailTries = 0
    record(tx, { type: 'releasedOnDoubles', player })
  })
}

// ---------- undo (the UI asks for confirmation before calling this) ----------

/**
 * Restores the single snapshot: players, properties, colour bonuses and marathon counter.
 * Jail tile actions do not clear the snapshot (§4.12), so each player's current Jail state
 * is kept, except for the payer of an undone Jail exit.
 */
export function undo(state: GameState): Result {
  return transact(state, (tx) => {
    const { s } = tx
    const refusal = notPlaying(s)
    if (refusal) return refusal
    const snap = s.undo
    if (!snap || s.debt) return 'nothingToUndo'
    const { action } = snap
    const jailExitPayer =
      action.type === 'paid' && action.reason.kind === 'jailExit' ? action.from : null
    s.players = snap.players.map((p, i) =>
      i === jailExitPayer
        ? p
        : { ...p, inJail: s.players[i].inJail, jailTries: s.players[i].jailTries },
    )
    s.properties = snap.properties
    s.bonusGiven = snap.bonusGiven
    s.marathon = snap.marathon
    s.undo = null
    s.queue = []
    s.pending = { kind: 'idle' }
    record(tx, { type: 'undone', action: snap.action })
  })
}
