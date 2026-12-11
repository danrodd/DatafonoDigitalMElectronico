// Event cards (§4.9, Appendix C).
import { EVENTS, groupMembers, neighbours, sideMembers } from './cards'
import {
  EVENT_BOTH_AMOUNT,
  EVENT_PER_PROPERTY_FEE,
  MARATHON_RENTS,
  MAX_LEVEL,
  MIN_LEVEL,
} from './constants'
import { queuePayment, runQueue } from './payments'
import {
  bump,
  type EventIndex,
  ownedBy,
  type PlayerIndex,
  type PropertyIndex,
  type RefusalReason,
  record,
  type Tx,
} from './state'

const BANK_TYPES = new Set(['both', 'perProp', 'jail'])
const NO_CARD_TYPES = new Set(['marathon', 'none'])

/** An event card was scanned (phase and debt already checked). */
export function startEvent(tx: Tx, event: EventIndex): void {
  const { s } = tx
  const type = EVENTS[event]
  s.undo = null
  record(tx, { type: 'eventShown', event, eventType: type })
  if (type === 'marathon') {
    s.marathon = MARATHON_RENTS
    record(tx, { type: 'marathon', event, rents: MARATHON_RENTS })
  }
  s.pending =
    type === 'move'
      ? { kind: 'moveDeed', player: null }
      : { kind: 'event', event, type, picked: [] }
}

/** A Bank card while an event is active. */
export function eventBank(tx: Tx, player: PlayerIndex): RefusalReason | undefined {
  const { s } = tx
  const pending = s.pending
  if (pending.kind !== 'event') return
  const { event, type, picked } = pending
  if (!BANK_TYPES.has(type)) return NO_CARD_TYPES.has(type) ? 'needsNoCard' : 'needsDeed'
  if (type === 'both') {
    if (picked.includes(player)) return 'alreadyReceived'
    s.players[player].cash += EVENT_BOTH_AMOUNT
    picked.push(player)
    record(tx, { type: 'eventBonus', event, player, amount: EVENT_BOTH_AMOUNT })
    if (picked.length >= 2) s.pending = { kind: 'idle' }
    return
  }
  s.pending = { kind: 'idle' }
  if (type === 'perProp') {
    const count = ownedBy(s, player).length
    const amount = EVENT_PER_PROPERTY_FEE * count
    const reason = { kind: 'perProperty', event, count } as const
    if (amount === 0) record(tx, { type: 'paid', from: player, to: null, amount, reason })
    queuePayment(tx, player, null, amount, reason)
    runQueue(tx)
    return
  }
  // jail
  s.players[player].inJail = true
  s.players[player].jailTries = 0
  record(tx, { type: 'sentToJail', player, event })
}

/** A deed while an event is active. */
export function eventDeed(tx: Tx, property: PropertyIndex): RefusalReason | undefined {
  const { s } = tx
  const pending = s.pending
  if (pending.kind !== 'event') return
  const { event, type, picked } = pending
  if (BANK_TYPES.has(type)) return 'needsBankCard'
  if (NO_CARD_TYPES.has(type)) return 'needsNoCard'
  const owned = (k: PropertyIndex) => s.properties[k].owner !== null
  const needsOwned = type !== 'sideUp' && type !== 'sideDown' && type !== 'min'
  if (needsOwned && !owned(property)) return 'propertyNotOwned'

  if (type === 'swap') return swap(tx, event, picked, property)

  let changed: PropertyIndex[] = []
  switch (type) {
    case 'groupUp':
    case 'groupDown':
      changed = groupMembers(property).filter(owned)
      for (const k of changed) bump(s, k, type === 'groupUp' ? 1 : -1)
      break
    case 'sideUp':
    case 'sideDown':
      changed = sideMembers(property).filter(owned)
      for (const k of changed) bump(s, k, type === 'sideUp' ? 1 : -1)
      break
    case 'partyUp': {
      bump(s, property, 1)
      const around = neighbours(property).filter((k) => owned(k) && k !== property)
      for (const k of around) bump(s, k, -1)
      changed = [property, ...around]
      break
    }
    case 'max':
      s.properties[property].level = MAX_LEVEL
      changed = [property]
      break
    case 'min':
      if (owned(property)) {
        s.properties[property].level = MIN_LEVEL
        changed = [property]
      }
      break
  }
  s.pending = { kind: 'idle' }
  record(tx, { type: 'levelsChanged', event, property, changed })
}

/** First deed is remembered; the second must belong to another owner. Houses stay in place. */
function swap(
  tx: Tx,
  event: EventIndex,
  picked: PropertyIndex[],
  property: PropertyIndex,
): RefusalReason | undefined {
  const { s } = tx
  if (picked.length === 0) {
    picked.push(property)
    record(tx, { type: 'swapPicked', property })
    return
  }
  const a = picked[0]
  const ownerA = s.properties[a].owner
  const ownerB = s.properties[property].owner
  if (ownerA === null || ownerB === null) return 'propertyNotOwned'
  if (ownerA === ownerB) return 'needsOtherOwner'
  s.properties[a].owner = ownerB
  s.properties[property].owner = ownerA
  s.pending = { kind: 'idle' }
  record(tx, { type: 'propertiesSwapped', event, a, b: property, ownerA, ownerB })
}
