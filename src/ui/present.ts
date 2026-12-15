// What the terminal says: names, amounts, prompts per pending state, receipts, log lines,
// refusal messages and which sound to play. Pure functions over domain data; text via t().
import { type CardId, DEEDS, EVENTS, type EventType, parseCard } from '../domain/cards'
import {
  GO_AMOUNT,
  JAIL_EXIT_FEE,
  LOCATION_FEE,
  RECEIPT_LONG_MS,
  RECEIPT_MS,
} from '../domain/constants'
import {
  activePlayers,
  type GameEvent,
  type GameState,
  type HouseMove,
  type Party,
  type Payment,
  type PlayerIndex,
  type PropertyIndex,
  type Result,
  rentDue,
} from '../domain/state'
import { getLocale, t } from '../i18n'
import type { es } from '../i18n/es'
import type { Locale } from '../i18n/locale'
import type { BlockReason } from './controls'

type MsgKey = keyof typeof es
/** `beep` is the card-read blip; `join` the chime of a player registering their Bank card. */
export type Sound =
  | 'press'
  | 'beep'
  | 'tick'
  | 'ok'
  | 'error'
  | 'fanfare'
  | 'car'
  | 'helicopter'
  | 'yacht'
  | 'plane'
  | 'cashIn'
  | 'pay'
  | 'go'
  | 'jail'
  | 'gate'
  | 'location'
  | 'build'
  | 'event'
  | 'swap'
  | 'rentUp'
  | 'rentDown'

// ---------- names and amounts ----------

/** Thousands separator per locale: Spanish M1.500, English (en-US) M1,500. */
const SEPARATOR = { es: '.', en: ',' } as const

const grouped = (amount: number) =>
  String(Math.abs(amount)).replace(/\B(?=(\d{3})+(?!\d))/g, SEPARATOR[getLocale()])

export function money(amount: number): string {
  return `${amount < 0 ? '−' : ''}M${grouped(amount)}`
}

/** Bare amount for the big LCD digits; `signed` adds + to positive values (delta chips). */
export function digits(amount: number, signed = false): string {
  const sign = amount < 0 ? '−' : signed && amount > 0 ? '+' : ''
  return `${sign}${grouped(amount)}`
}

export const playerName = (p: PlayerIndex) => t(`token.${p}` as MsgKey)
export const propertyName = (p: PropertyIndex) => t(`property.${p}` as MsgKey)
export const eventName = (e: number) => t(`event.${e}` as MsgKey)

/**
 * Longest word, in letters, that fits on one line of the narrowest card (mini tile). Measured in
 * the browser: 12-letter words like "neighborhood" overflow by a pixel, 11-letter ones fit.
 */
const CARD_WORD_CHARS = 11

/**
 * Font scale for a card name. Browsers hyphenate Spanish at syllables, but many lack English
 * hyphenation, so an English word too long for the card would break mid-letter: shrink it instead.
 */
export function nameFit(name: string, locale: Locale): number {
  if (locale === 'es') return 1
  const longest = Math.max(...name.split(/\s+/).map((w) => w.length))
  return Math.min(1, CARD_WORD_CHARS / longest)
}

/** "a Auto" / "al banco": the receiving side of a payment. */
const toParty = (p: Party) =>
  p === null ? t('party.toBank') : t('party.toPlayer', { player: playerName(p) })

export function cardName(id: CardId): string {
  const card = parseCard(id)
  if (card.kind === 'bank') return `${id} · ${playerName(card.player)}`
  if (card.kind === 'deed') return `${id} · ${propertyName(card.property)}`
  return `${id} · ${eventName(card.event)}`
}

export const refusalMessage = (reason: BlockReason) => t(`refusal.${reason}`)

export function houseMoveLine({ property, from, to }: HouseMove): string {
  const name = propertyName(property)
  if (to === 0) return t('house.remove', { property: name })
  const key = from === 0 ? 'house.place' : to > from ? 'house.up' : 'house.down'
  return t(key, { property: name, level: to })
}

// ---------- log and receipt lines ----------

function paidLine(e: Payment): string {
  const params = { from: playerName(e.from), amount: money(e.amount), to: toParty(e.to) }
  const { reason } = e
  if (reason.kind === 'jailExit') return t('line.paidJailExit', params)
  if (reason.kind === 'perProperty')
    return t('line.paidPerProperty', { ...params, count: reason.count })
  const key = reason.marathon ? 'line.paidRentMarathon' : 'line.paidRent'
  return t(key, { ...params, property: propertyName(reason.property) })
}

export function eventLine(e: GameEvent): string {
  switch (e.type) {
    case 'refused':
      return refusalMessage(e.reason)
    case 'balance':
      return t('line.balance', { player: playerName(e.player) })
    case 'propertyShown':
      return t('line.propertyShown', { property: propertyName(e.property) })
    case 'eventShown':
      return t('line.eventShown', { event: eventName(e.event) })
    case 'auctionStarted':
      return t('line.auctionStarted', { property: propertyName(e.property) })
    case 'bid':
      return t('line.bid', { amount: money(e.bid) })
    case 'auctionSold':
      return t('line.auctionSold', { property: propertyName(e.property), amount: money(e.bid) })
    case 'auctionNoBids':
      return t('line.auctionNoBids', { property: propertyName(e.property) })
    case 'swapPicked':
      return t('line.swapPicked', { property: propertyName(e.property) })
    case 'moveNothingToDo':
      return t('line.moveNothingToDo', {
        property: propertyName(e.property),
        owner: playerName(e.owner),
      })
    case 'debtSettled':
      return t('line.debtSettled')
    case 'playerToggled':
      return t(e.joined ? 'line.playerJoined' : 'line.playerLeft', {
        player: playerName(e.player),
      })
    case 'gameStarted':
      return t('line.gameStarted', { amount: money(e.startMoney) })
    case 'newGameSamePlayers':
      return t('line.newGameSamePlayers')
    case 'bought':
      return t(e.auction ? 'line.boughtAuction' : 'line.bought', {
        player: playerName(e.player),
        property: propertyName(e.property),
        amount: money(e.price),
      })
    case 'setBonus':
      return t('line.setBonus', { group: t(`group.${e.group}`), count: e.levels })
    case 'rentRaised':
      return t('line.rentRaised', {
        player: playerName(e.player),
        property: propertyName(e.property),
        level: e.level,
      })
    case 'ownerInJail':
      return t('line.ownerInJail', {
        owner: playerName(e.owner),
        payer: playerName(e.payer),
        property: propertyName(e.property),
      })
    case 'paid':
      return paidLine(e)
    case 'shortfall':
      return t('line.shortfall', {
        debtor: playerName(e.debtor),
        amount: money(e.amount),
        creditor: toParty(e.creditor),
      })
    case 'passedGo':
      return t('line.passedGo', { player: playerName(e.player), amount: money(e.amount) })
    case 'locationFee':
      return t('line.locationFee', { player: playerName(e.player), amount: money(e.amount) })
    case 'eventBonus':
      return t('line.eventBonus', { player: playerName(e.player), amount: money(e.amount) })
    case 'marathon':
      return t('line.marathon', { rents: e.rents })
    case 'sentToJail':
      return t('line.sentToJail', { player: playerName(e.player) })
    case 'levelsChanged':
      return t(e.changed.length > 0 ? 'line.levelsChanged' : 'line.levelsUnchanged', {
        event: eventName(e.event),
        count: e.changed.length,
      })
    case 'propertiesSwapped':
      return t('line.propertiesSwapped', {
        a: propertyName(e.a),
        b: propertyName(e.b),
        ownerA: playerName(e.ownerA),
        ownerB: playerName(e.ownerB),
      })
    case 'surrendered':
      return t('line.surrendered', {
        from: playerName(e.from),
        property: propertyName(e.property),
        to: toParty(e.to),
      })
    case 'changeReturned':
      return t('line.changeReturned', { player: playerName(e.player), amount: money(e.amount) })
    case 'bankCoversDebt':
      return t('line.bankCoversDebt', { creditor: playerName(e.creditor), amount: money(e.amount) })
    case 'bankrupt':
      return t('line.bankrupt', { player: playerName(e.player) })
    case 'missedDoubles':
      return t('line.missedDoubles', { player: playerName(e.player), tries: e.tries })
    case 'releasedOnDoubles':
      return t('line.releasedOnDoubles', { player: playerName(e.player) })
    case 'undone':
      return t('line.undone', { action: eventLine(e.action) })
  }
}

/** A history row: who it is about (vehicle icon), signed cash change for them, and the text. */
export type LogItem = { player: PlayerIndex | null; amount: number | null; text: string }

function signedAmount(e: GameEvent): number | null {
  switch (e.type) {
    case 'passedGo':
    case 'eventBonus':
    case 'changeReturned':
    case 'bankCoversDebt':
      return e.amount
    case 'locationFee':
    case 'paid':
      return -e.amount
    case 'bought':
      return -e.price
    default:
      return null
  }
}

export function logItem(e: GameEvent): LogItem {
  return { player: playersOf(e)[0] ?? null, amount: signedAmount(e), text: eventLine(e) }
}

// ---------- outcome of an action: receipt, balance screen, toast, sound ----------

export type Receipt = {
  title: string
  lines: string[]
  houses: string[]
  /** Players whose balance the receipt shows. */
  players: PlayerIndex[]
  /** Deed the receipt is about (purchase, rent), shown as a card; null otherwise. */
  property: PropertyIndex | null
  /** Headline amount (price, rent, start money), unsigned; null when there is none. */
  amount: number | null
  ms: number
  /** When the balances start rolling to their new value (synced with the money cue). */
  rollAt: number
  /** Extra delay per balance row (start money is counted out player by player). */
  stagger: number
}

/** A cue of a sequence, `at` ms after the outcome. */
export type Cue = { sound: Sound; at: number }

/** Each player's vehicle sound, by player index (car, helicopter, yacht, plane). */
export const VEHICLE_SOUNDS: readonly Sound[] = ['car', 'helicopter', 'yacht', 'plane']
/**
 * Room left for a vehicle cue, then for a corner cue (Go, gate, flyby), before the next one.
 * Recordings may overlap a little: waiting for each to end made the balances lag seconds behind.
 */
export const VEHICLE_CUE_MS = 900
export const CORNER_CUE_MS = 900
/** Start money: one cash-in per player, this far apart. */
export const STAGGER_MS = 1000
/** An event card: the card turning over, then the cue of its kind, this much later. */
export const EVENT_REVEAL_MS = 800

/** Cue announcing what an event card does once it is read. */
const EVENT_KIND_SOUND: Record<EventType, Sound | null> = {
  both: 'cashIn',
  move: 'location',
  swap: 'swap',
  groupUp: 'rentUp',
  sideUp: 'rentUp',
  partyUp: 'rentUp',
  max: 'rentUp',
  groupDown: 'rentDown',
  sideDown: 'rentDown',
  min: 'rentDown',
  perProp: 'pay',
  jail: 'jail',
  marathon: 'go',
  none: null,
}
/** Time a rolling balance takes to reach its new value. */
export const ROLL_MS = 800
/** The receipt stays at least this long after the last balance has rolled. */
export const AFTER_ROLL_MS = 2000

export type Outcome = {
  receipt: Receipt | null
  balance: PlayerIndex | null
  toast: string | null
  cues: Cue[]
}

/** Receipt title of an event; null for events that do not open a receipt. */
function titleOf(e: GameEvent): string | null {
  switch (e.type) {
    case 'paid':
      if (e.reason.kind === 'jailExit') return t('title.paidJailExit')
      return t(e.reason.kind === 'rent' ? 'title.paidRent' : 'title.paidPerProperty')
    case 'gameStarted':
    case 'newGameSamePlayers':
    case 'bought':
    case 'setBonus':
    case 'rentRaised':
    case 'ownerInJail':
    case 'shortfall':
    case 'passedGo':
    case 'locationFee':
    case 'eventBonus':
    case 'marathon':
    case 'sentToJail':
    case 'levelsChanged':
    case 'propertiesSwapped':
    case 'surrendered':
    case 'debtSettled':
    case 'bankrupt':
    case 'missedDoubles':
    case 'releasedOnDoubles':
    case 'undone':
    case 'moveNothingToDo':
      return t(`title.${e.type}`)
    default:
      return null
  }
}

/** Events that add a line to a receipt opened by another event. */
const LINE_ONLY = new Set<GameEvent['type']>(['changeReturned', 'bankCoversDebt'])

const MONEY = new Set<GameEvent['type']>([
  'gameStarted',
  'bought',
  'paid',
  'passedGo',
  'locationFee',
  'eventBonus',
  'changeReturned',
  'bankCoversDebt',
])

const LONG = new Set<GameEvent['type']>(['setBonus', 'propertiesSwapped', 'undone'])

function playersOf(e: GameEvent): Party[] {
  switch (e.type) {
    case 'paid':
      return [e.from, e.to]
    case 'shortfall':
    case 'debtSettled':
      return [e.debtor, e.creditor]
    case 'ownerInJail':
      return [e.payer, e.owner]
    case 'propertiesSwapped':
      return [e.ownerA, e.ownerB]
    case 'surrendered':
      return [e.from, e.to]
    case 'bankCoversDebt':
      return [e.creditor]
    case 'moveNothingToDo':
      return [e.owner]
    default:
      return 'player' in e ? [e.player] : []
  }
}

/** Deed an event is about, for the card on a receipt. */
function deedOf(e: GameEvent): PropertyIndex | null {
  if (e.type === 'paid') return e.reason.kind === 'rent' ? e.reason.property : null
  if (e.type === 'bought' || e.type === 'rentRaised' || e.type === 'ownerInJail') return e.property
  return null
}

export function outcome({ state, events, houseMoves }: Result): Outcome {
  const none: Outcome = { receipt: null, balance: null, toast: null, cues: [] }
  const now = (sound: Sound): Cue[] => [{ sound, at: 0 }]
  const first = events[0]
  if (first?.type === 'refused') {
    return { ...none, toast: refusalMessage(first.reason), cues: now('error') }
  }
  const balance = events.find((e) => e.type === 'balance')
  if (balance) return { ...none, balance: balance.player, cues: now('ok') }
  const joined = events.find((e) => e.type === 'playerToggled' && e.joined)
  if (joined?.type === 'playerToggled') return { ...none, cues: now(VEHICLE_SOUNDS[joined.player]) }
  const noBids = events.find((e) => e.type === 'auctionNoBids')
  if (noBids) return { ...none, toast: eventLine(noBids), cues: now('ok') }
  const shownEvent = events.find((e) => e.type === 'eventShown')
  if (shownEvent?.type === 'eventShown') {
    const kind = EVENT_KIND_SOUND[shownEvent.eventType]
    const cues: Cue[] = [{ sound: 'event', at: 0 }]
    if (kind) cues.push({ sound: kind, at: EVENT_REVEAL_MS })
    return { ...none, cues }
  }

  const shown = events.filter((e) => titleOf(e) !== null || LINE_ONLY.has(e.type))
  const title = shown.map(titleOf).find((x) => x !== null)
  const over = state.phase === 'over' && events.some((e) => e.type === 'bankrupt')
  if (!title)
    return { ...none, cues: events.some((e) => e.type === 'auctionSold') ? now('ok') : [] }

  const lines = shown.filter((e) => e.type !== 'debtSettled' || shown.length === 1).map(eventLine)
  if (events.some((e) => e.type === 'undone')) lines.push(t('receipt.undoReminder'))
  const started = shown.find((e) => e.type === 'gameStarted')
  const players = started
    ? activePlayers(state)
    : [...new Set(shown.flatMap(playersOf))].filter((p): p is PlayerIndex => p !== null)
  const signed = shown.map(signedAmount).find((a) => a !== null) ?? null
  const amount = started ? started.startMoney : signed === null ? null : Math.abs(signed)
  const long = houseMoves.length > 2 || shown.some((e) => LONG.has(e.type))
  const plan = over ? { cues: now('fanfare'), rollAt: 0, stagger: 0 } : cuePlan(events, players)
  const settled = plan.rollAt + plan.stagger * players.length + ROLL_MS + AFTER_ROLL_MS
  return {
    ...none,
    cues: plan.cues,
    receipt: {
      title,
      lines,
      houses: houseMoves.map(houseMoveLine),
      players,
      property: shown.map(deedOf).find((p) => p !== null) ?? null,
      amount,
      ms: Math.max(long ? RECEIPT_LONG_MS : RECEIPT_MS, settled),
      rollAt: plan.rollAt,
      stagger: plan.stagger,
    },
  }
}

/** Money coming in for the acting player (vs. going out). */
const MONEY_IN = new Set<GameEvent['type']>([
  'passedGo',
  'eventBonus',
  'changeReturned',
  'bankCoversDebt',
])

/**
 * Sound sequence of a receipt: the acting player's vehicle, then what happens to them (Go,
 * jail gate, Location flyby, building on their own deed), then the money; balances roll with the money cue. Start money is
 * one cash-in per player. Being sent to jail rattles the chains.
 */
function cuePlan(
  events: readonly GameEvent[],
  players: readonly PlayerIndex[],
): { cues: Cue[]; rollAt: number; stagger: number } {
  if (events.some((e) => e.type === 'gameStarted')) {
    const cues = players.map((_, i) => ({ sound: 'cashIn' as const, at: i * STAGGER_MS }))
    return { cues, rollAt: 0, stagger: STAGGER_MS }
  }
  const cues: Cue[] = []
  let at = 0
  const actor = actingPlayer(events)
  if (actor !== null) {
    cues.push({ sound: VEHICLE_SOUNDS[actor], at })
    at += VEHICLE_CUE_MS
  }
  const corner = cornerSound(events)
  if (corner) {
    cues.push({ sound: corner, at })
    at += CORNER_CUE_MS
  }
  const money = events.filter((e) => MONEY.has(e.type))
  const rollAt = money.length > 0 ? at : 0
  if (money.length > 0) {
    cues.push({ sound: money.every((e) => MONEY_IN.has(e.type)) ? 'cashIn' : 'pay', at })
  }
  if (events.some((e) => e.type === 'sentToJail')) cues.push({ sound: 'jail', at })
  if (cues.length === 0) cues.push({ sound: 'ok', at: 0 })
  return { cues, rollAt, stagger: 0 }
}

/** The player whose Bank card did it: buyer, payer, or the one passing Go / leaving jail. */
function actingPlayer(events: readonly GameEvent[]): PlayerIndex | null {
  for (const e of events) {
    switch (e.type) {
      case 'bought':
      case 'rentRaised':
      case 'passedGo':
      case 'locationFee':
      case 'releasedOnDoubles':
      case 'eventBonus':
        return e.player
      case 'paid':
        return e.from
    }
  }
  return null
}

function cornerSound(events: readonly GameEvent[]): Sound | null {
  for (const e of events) {
    if (e.type === 'passedGo') return 'go'
    if (e.type === 'rentRaised') return 'build'
    if (e.type === 'levelsChanged' && e.changed.length > 0) return EVENT_KIND_SOUND[EVENTS[e.event]]
    if (e.type === 'propertiesSwapped') return 'swap'
    if (e.type === 'locationFee') return 'location'
    if (e.type === 'releasedOnDoubles') return 'gate'
    if (e.type === 'paid' && e.reason.kind === 'jailExit') return 'gate'
  }
  return null
}

/** Cash change of every player from `before` to `after` (0 when unchanged). */
export const cashDeltas = (before: GameState, after: GameState): number[] =>
  after.players.map((p, i) => p.cash - (before.players[i]?.cash ?? p.cash))

/** Deed on screen in the pending state, if any. */
export function propertyOf(s: GameState): PropertyIndex | null {
  const p = s.pending
  return p.kind === 'property' ||
    p.kind === 'moveProperty' ||
    p.kind === 'auction' ||
    p.kind === 'auctionWon'
    ? p.property
    : null
}

// ---------- what the screen asks for ----------

export type Prompt = {
  title: string
  detail: string
  /** Caption of `amount`, e.g. "Precio". */
  label: string | null
  amount: string | null
  note: string | null
}

const ask = (title: string, detail: string, extra: Partial<Prompt> = {}): Prompt => ({
  title,
  detail,
  label: null,
  amount: null,
  note: null,
  ...extra,
})

function propertyPrompt(s: GameState, property: PropertyIndex, player: Party | undefined): Prompt {
  const title = propertyName(property)
  const { owner, level } = s.properties[property]
  const turn = player != null ? t('prompt.turnOf', { player: playerName(player) }) : null
  if (owner === null) {
    return ask(title, t('prompt.free'), {
      label: t('prompt.price'),
      amount: money(s.deeds[property].price),
      note: turn,
    })
  }
  const params = { owner: playerName(owner), level }
  const moved = player !== undefined
  const jailed = s.players[owner].inJail && !moved
  return ask(title, t(moved ? 'prompt.ownedMove' : 'prompt.owned', params), {
    label: t('prompt.rent'),
    amount: money(rentDue(s, property)),
    note: jailed ? t('prompt.ownerInJail', { owner: playerName(owner) }) : turn,
  })
}

export function prompt(s: GameState): Prompt {
  const joined = s.players.filter((p) => p.joined).length
  if (s.phase === 'setup') {
    return ask(t('prompt.setup'), t('prompt.setupDetail'), {
      note: t('prompt.players', { count: joined }),
    })
  }
  if (s.phase === 'over') {
    const winner = s.ranking[0]?.player
    const detail =
      winner === undefined ? '' : t('prompt.overDetail', { player: playerName(winner) })
    return ask(t('prompt.over'), detail)
  }
  if (s.debt) {
    return ask(
      t('prompt.debt'),
      t('prompt.debtDetail', {
        debtor: playerName(s.debt.debtor),
        creditor: toParty(s.debt.creditor),
      }),
      { amount: money(s.debt.remaining) },
    )
  }
  const p = s.pending
  switch (p.kind) {
    case 'idle':
      return ask(t('prompt.idle'), t('prompt.idleDetail'), {
        note:
          s.marathon > 0
            ? t('prompt.marathon', { count: s.marathon })
            : t('prompt.players', { count: activePlayers(s).length }),
      })
    case 'property':
      return propertyPrompt(s, p.property, undefined)
    case 'moveProperty':
      return propertyPrompt(s, p.property, p.player)
    case 'go':
      return ask(t('prompt.go'), t('prompt.goDetail'), { amount: `+${money(GO_AMOUNT)}` })
    case 'jailExit':
      // The Jail key may send a player in (free) or out (paid): show the fee only when it is due.
      return p.player === null
        ? ask(t('prompt.jail'), t('prompt.jailDetail'))
        : ask(t('prompt.jail'), t('prompt.jailThirdTry', { player: playerName(p.player) }), {
            amount: money(-JAIL_EXIT_FEE),
          })
    case 'location':
      return ask(t('prompt.location'), t('prompt.locationDetail'), { amount: money(-LOCATION_FEE) })
    case 'moveDeed':
      return ask(t('prompt.move'), t('eventAsk.move'), {
        note: p.player === null ? null : t('prompt.turnOf', { player: playerName(p.player) }),
      })
    case 'auction':
      return ask(
        propertyName(p.property),
        t(p.bid === 0 ? 'prompt.auctionDetail' : 'prompt.auctionBid'),
        { label: t('prompt.auction'), amount: money(p.bid) },
      )
    case 'auctionWon':
      return ask(t('prompt.sold'), t('prompt.soldDetail', { property: propertyName(p.property) }), {
        amount: money(p.bid),
      })
    case 'event': {
      let detail = t(`eventAsk.${p.type}`)
      if (p.type === 'both' && p.picked.length === 1) detail = t('eventAsk.bothOneMore')
      if (p.type === 'swap' && p.picked.length === 1) {
        detail = t('eventAsk.swapSecond', { property: propertyName(p.picked[0]) })
      }
      return ask(eventName(p.event), detail, { note: t(`eventType.${p.type}`) })
    }
  }
}

/** Event type of a card, for the manual card list. */
export const eventTypeName = (e: number) => t(`eventType.${EVENTS[e]}`)
/** Group of a deed, for colour chips. */
export const groupOf = (p: PropertyIndex) => DEEDS[p].group

/** The log without stale join/leave toggles: only each player's latest one (log is newest first). */
export function visibleLog(log: readonly GameEvent[]): GameEvent[] {
  const seen = new Set<number>()
  return log.filter((e) => {
    if (e.type !== 'playerToggled') return true
    if (seen.has(e.player)) return false
    seen.add(e.player)
    return true
  })
}

/** Number printed on a bank card: only the first block changes per player (0001 = car). */
export function bankCardNumber(player: PlayerIndex): string {
  return `${String(player + 1).padStart(4, '0')} 1935 6472 7070`
}
