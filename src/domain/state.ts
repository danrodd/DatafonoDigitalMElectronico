// Game state: one plain, serializable object. Every operation takes a state and
// returns a new state plus what happened (events) and which houses to move.
import { DEEDS, type Deed, type EventType, type Group } from './cards'
import { LOG_SIZE, MAX_LEVEL, MIN_LEVEL, PLAYER_COUNT } from './constants'

export type Phase = 'setup' | 'play' | 'over'
/** 0..3; the player's token is Bank card B{index+1}. */
export type PlayerIndex = number
/** 0..21, board order; deed P{index+1}. */
export type PropertyIndex = number
/** 0..22; event card E{index+1}. */
export type EventIndex = number
/** A player, or null for the Bank. */
export type Party = PlayerIndex | null

export type Player = {
  joined: boolean
  cash: number
  inJail: boolean
  jailTries: number
  bankrupt: boolean
}

/** Unowned: owner null, level 0. Owned: level 1..5. */
export type Property = { owner: PlayerIndex | null; level: number }

export type PaymentReason =
  | { kind: 'rent'; property: PropertyIndex; marathon: boolean }
  | { kind: 'jailExit' }
  | { kind: 'perProperty'; event: EventIndex; count: number }

export type Payment = { from: PlayerIndex; to: Party; amount: number; reason: PaymentReason }

export type Debt = {
  debtor: PlayerIndex
  creditor: Party
  remaining: number
  reason: PaymentReason
  surrendered: PropertyIndex[]
}

/** What the terminal is waiting for next. Timers (receipts, countdown) belong to the UI. */
export type Pending =
  | { kind: 'idle' }
  /** A deed was shown: Bank card buys / pays rent / raises level; or start an auction. */
  | { kind: 'property'; property: PropertyIndex }
  | { kind: 'go' }
  /**
   * Jail key: the next Bank card sends a free player to Jail or makes a jailed one pay the exit
   * fee. After a 3rd failed try `player` is set and only that player may pay.
   */
  | { kind: 'jailExit'; player: PlayerIndex | null }
  /** Location key: waiting for the Bank card that pays the fee. */
  | { kind: 'location' }
  /** Waiting for the deed of the destination square (Location or `move` event). */
  | { kind: 'moveDeed'; player: PlayerIndex | null }
  /** Destination shown: waiting for the Bank card (of `player` if set). */
  | { kind: 'moveProperty'; player: PlayerIndex | null; property: PropertyIndex }
  | { kind: 'auction'; property: PropertyIndex; bid: number }
  /** Auction closed with a bid: the winner shows their Bank card. */
  | { kind: 'auctionWon'; property: PropertyIndex; bid: number }
  /** An event card is active. `picked` holds players (both) or properties (swap). */
  | { kind: 'event'; event: EventIndex; type: EventType; picked: number[] }

export type RefusalReason =
  | 'gameNotStarted'
  | 'alreadyStarted'
  | 'gameOver'
  | 'notEnoughPlayers'
  | 'notInGame'
  | 'debtOpen'
  | 'inJail'
  | 'insufficientFunds'
  | 'notInJail'
  | 'showDestinationFirst'
  | 'waitingForOtherPlayer'
  | 'noFreeProperty'
  | 'noAuction'
  | 'nothingToUndo'
  | 'notDebtorProperty'
  | 'noDebt'
  | 'alreadyReceived'
  | 'needsDeed'
  | 'needsBankCard'
  | 'needsNoCard'
  | 'propertyNotOwned'
  | 'needsOtherOwner'
  | 'auctionInProgress'
  | 'gameNotOver'
  | 'unknownCard'

export type HouseMove = {
  property: PropertyIndex
  /** Level before (0 = no house). */
  from: number
  /** Level after (0 = remove the house). */
  to: number
}

export type RankEntry = { player: PlayerIndex; wealth: number; topPrice: number }

/** Everything that can happen. Types listed in TRANSIENT are not written to the log. */
export type GameEvent =
  | { type: 'refused'; reason: RefusalReason }
  | { type: 'balance'; player: PlayerIndex }
  | { type: 'propertyShown'; property: PropertyIndex }
  | { type: 'eventShown'; event: EventIndex; eventType: EventType }
  | { type: 'auctionStarted'; property: PropertyIndex }
  | { type: 'bid'; bid: number }
  | { type: 'auctionSold'; property: PropertyIndex; bid: number }
  | { type: 'auctionNoBids'; property: PropertyIndex }
  | { type: 'swapPicked'; property: PropertyIndex }
  | { type: 'moveNothingToDo'; property: PropertyIndex; owner: PlayerIndex }
  | {
      type: 'debtSettled'
      debtor: PlayerIndex
      creditor: Party
      surrendered: PropertyIndex[]
      change: number
    }
  | { type: 'playerToggled'; player: PlayerIndex; joined: boolean }
  | { type: 'gameStarted'; startMoney: number }
  | { type: 'newGameSamePlayers' }
  | {
      type: 'bought'
      player: PlayerIndex
      property: PropertyIndex
      price: number
      auction: boolean
    }
  | { type: 'setBonus'; group: Group; properties: PropertyIndex[]; levels: number }
  | { type: 'rentRaised'; player: PlayerIndex; property: PropertyIndex; level: number }
  | { type: 'ownerInJail'; payer: PlayerIndex; owner: PlayerIndex; property: PropertyIndex }
  | { type: 'paid'; from: PlayerIndex; to: Party; amount: number; reason: PaymentReason }
  | {
      type: 'shortfall'
      debtor: PlayerIndex
      creditor: Party
      amount: number
      reason: PaymentReason
    }
  | { type: 'passedGo'; player: PlayerIndex; amount: number }
  | { type: 'locationFee'; player: PlayerIndex; amount: number }
  | { type: 'eventBonus'; event: EventIndex; player: PlayerIndex; amount: number }
  | { type: 'marathon'; event: EventIndex; rents: number }
  | { type: 'sentToJail'; player: PlayerIndex; event: EventIndex | null }
  | {
      type: 'levelsChanged'
      event: EventIndex
      property: PropertyIndex
      changed: PropertyIndex[]
    }
  | {
      type: 'propertiesSwapped'
      event: EventIndex
      a: PropertyIndex
      b: PropertyIndex
      ownerA: PlayerIndex
      ownerB: PlayerIndex
    }
  | { type: 'surrendered'; property: PropertyIndex; from: PlayerIndex; to: Party }
  | { type: 'changeReturned'; player: PlayerIndex; amount: number }
  | { type: 'bankCoversDebt'; creditor: PlayerIndex; amount: number }
  | { type: 'bankrupt'; player: PlayerIndex }
  | { type: 'missedDoubles'; player: PlayerIndex; tries: number }
  | { type: 'releasedOnDoubles'; player: PlayerIndex }
  | { type: 'undone'; action: GameEvent }

const TRANSIENT: ReadonlySet<GameEvent['type']> = new Set([
  'refused',
  'balance',
  'propertyShown',
  'eventShown',
  'auctionStarted',
  'bid',
  'auctionSold',
  'auctionNoBids',
  'swapPicked',
  'moveNothingToDo',
  'debtSettled',
])

/** Single undo snapshot (§4.12). `action` describes what undo reverts. */
export type UndoSnapshot = {
  action: GameEvent
  players: Player[]
  properties: Property[]
  bonusGiven: Group[]
  marathon: number
}

export type GameState = {
  phase: Phase
  deeds: Deed[]
  players: Player[]
  properties: Property[]
  /** Colour groups that already had their set bonus this game. */
  bonusGiven: Group[]
  /** Rent payments left to charge at level 1 (marathon event). */
  marathon: number
  queue: Payment[]
  debt: Debt | null
  undo: UndoSnapshot | null
  pending: Pending
  /** Filled when the game ends, best first. */
  ranking: RankEntry[]
  /** Newest first, at most LOG_SIZE entries. */
  log: GameEvent[]
}

export type Result = { state: GameState; events: GameEvent[]; houseMoves: HouseMove[] }

export function createGame(deeds: readonly Deed[] = DEEDS): GameState {
  return {
    phase: 'setup',
    deeds: deeds.map((d) => ({ ...d, rents: [...d.rents] })),
    players: Array.from({ length: PLAYER_COUNT }, () => ({
      joined: false,
      cash: 0,
      inJail: false,
      jailTries: 0,
      bankrupt: false,
    })),
    properties: deeds.map(() => ({ owner: null, level: 0 })),
    bonusGiven: [],
    marathon: 0,
    queue: [],
    debt: null,
    undo: null,
    pending: { kind: 'idle' },
    ranking: [],
    log: [],
  }
}

// ---------- queries ----------

export function ownedBy(state: GameState, player: PlayerIndex): PropertyIndex[] {
  return state.properties.flatMap((p, i) => (p.owner === player ? [i] : []))
}

/** Cash plus the purchase price of every owned property. */
export function wealthOf(state: GameState, player: PlayerIndex): number {
  return ownedBy(state, player).reduce(
    (sum, i) => sum + state.deeds[i].price,
    state.players[player].cash,
  )
}

/** Rent at the property's current level (0 if unowned). */
export function rentOf(state: GameState, property: PropertyIndex): number {
  const { level } = state.properties[property]
  return level > 0 ? state.deeds[property].rents[level - 1] : 0
}

/** Rent the next payment would charge, taking an active marathon into account. */
export function rentDue(state: GameState, property: PropertyIndex): number {
  if (state.properties[property].owner === null) return 0
  return state.marathon > 0 ? state.deeds[property].rents[0] : rentOf(state, property)
}

/** Joined players that are not bankrupt. */
export function activePlayers(state: GameState): PlayerIndex[] {
  return state.players.flatMap((p, i) => (p.joined && !p.bankrupt ? [i] : []))
}

export function canUndo(state: GameState): boolean {
  return state.phase === 'play' && state.debt === null && state.undo !== null
}

// ---------- transaction helpers (internal to the domain) ----------

/** A mutable working copy of the state plus the events produced so far. */
export type Tx = { s: GameState; events: GameEvent[] }

/**
 * Runs `fn` on a deep copy of `state`. If `fn` returns a refusal reason, the
 * original state is returned unchanged with a `refused` event.
 */
export function transact(state: GameState, fn: (tx: Tx) => RefusalReason | undefined): Result {
  const tx: Tx = { s: structuredClone(state), events: [] }
  const refusal = fn(tx)
  if (refusal) return refuse(state, refusal)
  return {
    state: tx.s,
    events: tx.events,
    houseMoves: houseMoves(state.properties, tx.s.properties),
  }
}

function refuse(state: GameState, reason: RefusalReason): Result {
  return { state, events: [{ type: 'refused', reason }], houseMoves: [] }
}

/** Adds an event to the result and, unless transient, to the log. */
export function record(tx: Tx, event: GameEvent): void {
  tx.events.push(event)
  if (TRANSIENT.has(event.type)) return
  tx.s.log.unshift(event)
  if (tx.s.log.length > LOG_SIZE) tx.s.log.length = LOG_SIZE
}

export function snapshot(s: GameState, action: GameEvent): UndoSnapshot {
  return structuredClone({
    action,
    players: s.players,
    properties: s.properties,
    bonusGiven: s.bonusGiven,
    marathon: s.marathon,
  })
}

/** Moves an owned property's level by `delta`, clamped to [1, 5]. Unowned: no change. */
export function bump(s: GameState, property: PropertyIndex, delta: number): void {
  const p = s.properties[property]
  if (p.owner === null) return
  p.level = Math.max(MIN_LEVEL, Math.min(MAX_LEVEL, p.level + delta))
}

function houseMoves(before: Property[], after: Property[]): HouseMove[] {
  return after.flatMap((p, i) => {
    const b = before[i]
    if (b.owner !== null && p.owner === null) return [{ property: i, from: b.level, to: 0 }]
    if (p.owner !== null && b.level !== p.level)
      return [{ property: i, from: b.level, to: p.level }]
    return []
  })
}
