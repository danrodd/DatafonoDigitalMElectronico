// Buying, rent and rent levels (§4.5).
import { groupMembers } from './cards'
import { MAX_LEVEL } from './constants'
import { queuePayment, runQueue } from './payments'
import {
  bump,
  type PlayerIndex,
  type PropertyIndex,
  type RefusalReason,
  record,
  snapshot,
  type Tx,
} from './state'

export function buy(
  tx: Tx,
  player: PlayerIndex,
  property: PropertyIndex,
  price: number,
  auction: boolean,
): RefusalReason | undefined {
  const { s } = tx
  const buyer = s.players[player]
  if (buyer.inJail) return 'inJail'
  if (buyer.cash < price) return 'insufficientFunds'
  const event = { type: 'bought', player, property, price, auction } as const
  s.undo = snapshot(s, event)
  buyer.cash -= price
  s.properties[property] = { owner: player, level: 1 }
  record(tx, event)
  checkSetBonus(tx, property)
  s.pending = { kind: 'idle' }
}

/** Once per group per game, when every member is owned: +2 if one owner, +1 if split. */
function checkSetBonus(tx: Tx, property: PropertyIndex): void {
  const { s } = tx
  const group = s.deeds[property].group
  if (s.bonusGiven.includes(group)) return
  const members = groupMembers(property)
  const owners = new Set(members.map((k) => s.properties[k].owner))
  if (owners.has(null)) return
  const levels = owners.size === 1 ? 2 : 1
  for (const k of members) bump(s, k, levels)
  s.bonusGiven.push(group)
  record(tx, { type: 'setBonus', group, properties: members, levels })
}

/**
 * A Bank card shown for a deed on screen. Unowned: buy at list price. Own: raise level.
 * Another owner: pay rent then raise level (normal show) or nothing (moved there).
 */
export function bankOnProperty(
  tx: Tx,
  player: PlayerIndex,
  property: PropertyIndex,
  viaMove: boolean,
): RefusalReason | undefined {
  const { s } = tx
  const prop = s.properties[property]
  if (prop.owner === null) return buy(tx, player, property, s.deeds[property].price, false)
  s.pending = { kind: 'idle' }
  if (prop.owner === player) {
    const level = Math.min(MAX_LEVEL, prop.level + 1)
    const event = { type: 'rentRaised', player, property, level } as const
    // A raise after a move keeps the move's snapshot (the Location fee).
    if (!viaMove) s.undo = snapshot(s, event)
    prop.level = level
    record(tx, event)
    return
  }
  const owner = prop.owner
  if (viaMove) {
    record(tx, { type: 'moveNothingToDo', property, owner })
    return
  }
  if (s.players[owner].inJail) {
    record(tx, { type: 'ownerInJail', payer: player, owner, property })
    return
  }
  const marathon = s.marathon > 0
  const amount = s.deeds[property].rents[marathon ? 0 : prop.level - 1]
  const reason = { kind: 'rent', property, marathon } as const
  s.undo = snapshot(s, { type: 'paid', from: player, to: owner, amount, reason })
  if (marathon) s.marathon -= 1
  bump(s, property, 1)
  queuePayment(tx, player, owner, amount, reason)
  runQueue(tx)
}
