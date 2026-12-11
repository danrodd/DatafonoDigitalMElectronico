// What the terminal says: names, amounts, prompts per pending state, receipts, log lines,
// refusal messages and which sound to play. Pure functions over domain data; text via t().
import { type CardId, DEEDS, EVENTS, parseCard } from '../domain/cards'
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
import { t } from '../i18n'
import type { es } from '../i18n/es'
import type { BlockReason } from './controls'

type MsgKey = keyof typeof es
/** `beep` is the card-read blip; `join` the chime of a player registering their Bank card. */
export type Sound = 'beep' | 'ok' | 'cash' | 'error' | 'fanfare' | 'tick' | 'join' | 'press'

// ---------- names and amounts ----------

const grouped = (amount: number) => String(Math.abs(amount)).replace(/\B(?=(\d{3})+(?!\d))/g, '.')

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
      return t('line.setBonus', { group: t(`group.${e.group}`), levels: e.levels })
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
}

export type Outcome = {
  receipt: Receipt | null
  balance: PlayerIndex | null
  toast: string | null
  sound: Sound | null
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
  const none: Outcome = { receipt: null, balance: null, toast: null, sound: null }
  const first = events[0]
  if (first?.type === 'refused') {
    return { ...none, toast: refusalMessage(first.reason), sound: 'error' }
  }
  const balance = events.find((e) => e.type === 'balance')
  if (balance) return { ...none, balance: balance.player, sound: 'ok' }
  if (events.some((e) => e.type === 'playerToggled' && e.joined)) return { ...none, sound: 'join' }
  const noBids = events.find((e) => e.type === 'auctionNoBids')
  if (noBids) return { ...none, toast: eventLine(noBids), sound: 'ok' }

  const shown = events.filter((e) => titleOf(e) !== null || LINE_ONLY.has(e.type))
  const title = shown.map(titleOf).find((x) => x !== null)
  const over = state.phase === 'over' && events.some((e) => e.type === 'bankrupt')
  if (!title) return { ...none, sound: events.some((e) => e.type === 'auctionSold') ? 'ok' : null }

  const lines = shown.filter((e) => e.type !== 'debtSettled' || shown.length === 1).map(eventLine)
  if (events.some((e) => e.type === 'undone')) lines.push(t('receipt.undoReminder'))
  const started = shown.find((e) => e.type === 'gameStarted')
  const players = started
    ? activePlayers(state)
    : [...new Set(shown.flatMap(playersOf))].filter((p): p is PlayerIndex => p !== null)
  const signed = shown.map(signedAmount).find((a) => a !== null) ?? null
  const amount = started ? started.startMoney : signed === null ? null : Math.abs(signed)
  const long = houseMoves.length > 2 || shown.some((e) => LONG.has(e.type))
  const sound: Sound = over ? 'fanfare' : shown.some((e) => MONEY.has(e.type)) ? 'cash' : 'ok'
  return {
    ...none,
    sound,
    receipt: {
      title,
      lines,
      houses: houseMoves.map(houseMoveLine),
      players,
      property: shown.map(deedOf).find((p) => p !== null) ?? null,
      amount,
      ms: long ? RECEIPT_LONG_MS : RECEIPT_MS,
    },
  }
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
      return ask(
        t('prompt.jail'),
        p.player === null
          ? t('prompt.jailDetail')
          : t('prompt.jailThirdTry', { player: playerName(p.player) }),
        { amount: money(-JAIL_EXIT_FEE) },
      )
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
