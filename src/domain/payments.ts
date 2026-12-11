// Payment queue, debt, surrender and bankruptcy (§4.10), end of game and ranking (§4.11).
import {
  activePlayers,
  type GameState,
  ownedBy,
  type Party,
  type PaymentReason,
  type PlayerIndex,
  type PropertyIndex,
  type RankEntry,
  type RefusalReason,
  record,
  type Tx,
  wealthOf,
} from './state'

export function queuePayment(
  tx: Tx,
  from: PlayerIndex,
  to: Party,
  amount: number,
  reason: PaymentReason,
): void {
  if (amount > 0) tx.s.queue.push({ from, to, amount, reason })
}

/**
 * Pays queued charges in order. A payer who cannot cover a charge pays what they have and
 * the rest becomes an open debt (which stops the queue and clears undo). A debtor with no
 * properties goes bankrupt at once.
 */
export function runQueue(tx: Tx): void {
  const { s } = tx
  while (s.debt === null && s.queue.length > 0 && s.phase === 'play') {
    const payment = s.queue.shift()
    if (!payment) break
    const payer = s.players[payment.from]
    if (payer.bankrupt) continue
    const paid = Math.min(payer.cash, payment.amount)
    payer.cash -= paid
    if (payment.to !== null) s.players[payment.to].cash += paid
    if (paid === payment.amount) {
      record(tx, { type: 'paid', ...payment })
      continue
    }
    const remaining = payment.amount - paid
    s.undo = null
    s.debt = {
      debtor: payment.from,
      creditor: payment.to,
      remaining,
      reason: payment.reason,
      surrendered: [],
    }
    record(tx, {
      type: 'shortfall',
      debtor: payment.from,
      creditor: payment.to,
      amount: remaining,
      reason: payment.reason,
    })
    if (ownedBy(s, payment.from).length === 0) goBankrupt(tx)
  }
}

/**
 * The debtor hands over a deed valued at its purchase price. To the Bank it becomes unowned
 * (level 0); to a player it changes owner and keeps its level. Overpayment returns change.
 */
export function surrenderProperty(tx: Tx, property: PropertyIndex): RefusalReason | undefined {
  const { s } = tx
  const debt = s.debt
  if (!debt) return 'noDebt'
  if (s.properties[property].owner !== debt.debtor) return 'notDebtorProperty'
  s.properties[property] =
    debt.creditor === null
      ? { owner: null, level: 0 }
      : { owner: debt.creditor, level: s.properties[property].level }
  debt.remaining -= s.deeds[property].price
  debt.surrendered.push(property)
  record(tx, { type: 'surrendered', property, from: debt.debtor, to: debt.creditor })
  if (debt.remaining <= 0) {
    const change = -debt.remaining
    s.players[debt.debtor].cash += change
    if (change > 0) record(tx, { type: 'changeReturned', player: debt.debtor, amount: change })
    s.debt = null
    record(tx, {
      type: 'debtSettled',
      debtor: debt.debtor,
      creditor: debt.creditor,
      surrendered: debt.surrendered,
      change,
    })
    runQueue(tx)
    return
  }
  if (ownedBy(s, debt.debtor).length === 0) goBankrupt(tx)
}

/** The debtor is out with 0; the Bank pays a player creditor what is still owed. Game over. */
function goBankrupt(tx: Tx): void {
  const { s } = tx
  const debt = s.debt
  if (!debt) return
  const debtor = s.players[debt.debtor]
  debtor.bankrupt = true
  debtor.cash = 0
  if (debt.creditor !== null) {
    s.players[debt.creditor].cash += debt.remaining
    record(tx, { type: 'bankCoversDebt', creditor: debt.creditor, amount: debt.remaining })
  }
  record(tx, { type: 'bankrupt', player: debt.debtor })
  s.debt = null
  s.queue = []
  s.phase = 'over'
  s.pending = { kind: 'idle' }
  s.ranking = ranking(s)
}

/** Remaining players by wealth (cash + purchase prices), ties broken by most expensive property. */
export function ranking(state: GameState): RankEntry[] {
  return activePlayers(state)
    .map((player) => ({
      player,
      wealth: wealthOf(state, player),
      topPrice: Math.max(0, ...ownedBy(state, player).map((i) => state.deeds[i].price)),
    }))
    .sort((a, b) => b.wealth - a.wealth || b.topPrice - a.topPrice)
}
