import { describe, expect, it } from 'vitest'
import { RECEIPT_LONG_MS, RECEIPT_MS } from '../domain/constants'
import type { GameEvent, GameState, RefusalReason } from '../domain/state'
import { closeAuction, pressKey, sendToJail, surrender, undo } from '../domain/terminal'
import { own, playing, scanAll, withCash } from '../domain/testing'
import type { BlockReason } from './controls'
import { eventLine, houseMoveLine, money, outcome, prompt, refusalMessage } from './present'

const REASONS: BlockReason[] = [
  'gameNotStarted',
  'alreadyStarted',
  'gameOver',
  'notEnoughPlayers',
  'notInGame',
  'debtOpen',
  'inJail',
  'insufficientFunds',
  'notInJail',
  'showDestinationFirst',
  'waitingForOtherPlayer',
  'noFreeProperty',
  'noAuction',
  'nothingToUndo',
  'notDebtorProperty',
  'noDebt',
  'alreadyReceived',
  'needsDeed',
  'needsBankCard',
  'needsNoCard',
  'propertyNotOwned',
  'needsOtherOwner',
  'auctionInProgress',
  'gameNotOver',
  'unknownCard',
  'nobodyInJail',
  'nothingPending',
] satisfies (RefusalReason | BlockReason)[]

describe('money', () => {
  it('writes M amounts with Spanish thousands dots', () => {
    expect(money(60)).toBe('M60')
    expect(money(1500)).toBe('M1.500')
    expect(money(1234567)).toBe('M1.234.567')
    expect(money(-100)).toBe('−M100')
  })
})

describe('refusalMessage', () => {
  it('has a distinct Spanish message for every reason', () => {
    const messages = REASONS.map(refusalMessage)
    expect(messages.every((m) => m.length > 0 && !m.includes('refusal.'))).toBe(true)
    expect(new Set(messages).size).toBe(REASONS.length)
    expect(refusalMessage('insufficientFunds')).toBe('Saldo insuficiente')
  })
})

describe('houseMoveLine', () => {
  it('tells which house to place, raise, lower or remove', () => {
    expect(houseMoveLine({ property: 2, from: 0, to: 1 })).toBe(
      'Torre de Pisa: pon la casa en nivel 1',
    )
    expect(houseMoveLine({ property: 2, from: 2, to: 3 })).toBe('Torre de Pisa: sube a nivel 3')
    expect(houseMoveLine({ property: 2, from: 3, to: 1 })).toBe('Torre de Pisa: baja a nivel 1')
    expect(houseMoveLine({ property: 2, from: 2, to: 0 })).toBe('Torre de Pisa: quita la casa')
  })
})

describe('eventLine', () => {
  const samples: GameEvent[] = [
    { type: 'refused', reason: 'inJail' },
    { type: 'balance', player: 0 },
    { type: 'propertyShown', property: 0 },
    { type: 'eventShown', event: 0, eventType: 'both' },
    { type: 'auctionStarted', property: 0 },
    { type: 'bid', bid: 20 },
    { type: 'auctionSold', property: 0, bid: 20 },
    { type: 'auctionNoBids', property: 0 },
    { type: 'swapPicked', property: 0 },
    { type: 'moveNothingToDo', property: 0, owner: 1 },
    { type: 'debtSettled', debtor: 0, creditor: null, surrendered: [0], change: 0 },
    { type: 'playerToggled', player: 0, joined: true },
    { type: 'playerToggled', player: 0, joined: false },
    { type: 'gameStarted', startMoney: 1500 },
    { type: 'newGameSamePlayers' },
    { type: 'bought', player: 0, property: 0, price: 60, auction: false },
    { type: 'bought', player: 0, property: 0, price: 60, auction: true },
    { type: 'setBonus', group: 'brown', properties: [0, 1], levels: 2 },
    { type: 'rentRaised', player: 0, property: 0, level: 2 },
    { type: 'ownerInJail', payer: 0, owner: 1, property: 0 },
    {
      type: 'paid',
      from: 0,
      to: 1,
      amount: 70,
      reason: { kind: 'rent', property: 0, marathon: false },
    },
    {
      type: 'paid',
      from: 0,
      to: 1,
      amount: 70,
      reason: { kind: 'rent', property: 0, marathon: true },
    },
    { type: 'paid', from: 0, to: null, amount: 100, reason: { kind: 'jailExit' } },
    {
      type: 'paid',
      from: 0,
      to: null,
      amount: 100,
      reason: { kind: 'perProperty', event: 8, count: 2 },
    },
    { type: 'shortfall', debtor: 0, creditor: null, amount: 30, reason: { kind: 'jailExit' } },
    { type: 'passedGo', player: 0, amount: 200 },
    { type: 'locationFee', player: 0, amount: 100 },
    { type: 'eventBonus', event: 0, player: 0, amount: 200 },
    { type: 'marathon', event: 14, rents: 2 },
    { type: 'sentToJail', player: 0, event: null },
    { type: 'levelsChanged', event: 3, property: 0, changed: [0, 1] },
    { type: 'levelsChanged', event: 3, property: 0, changed: [] },
    { type: 'propertiesSwapped', event: 2, a: 0, b: 1, ownerA: 0, ownerB: 1 },
    { type: 'surrendered', property: 0, from: 0, to: null },
    { type: 'changeReturned', player: 0, amount: 10 },
    { type: 'bankCoversDebt', creditor: 1, amount: 40 },
    { type: 'bankrupt', player: 0 },
    { type: 'missedDoubles', player: 0, tries: 2 },
    { type: 'releasedOnDoubles', player: 0 },
    { type: 'undone', action: { type: 'passedGo', player: 0, amount: 200 } },
  ]

  it('describes every event in Spanish without leftover placeholders', () => {
    for (const event of samples) {
      const line = eventLine(event)
      expect(line).not.toMatch(/\{|\}|^\w+\.\w+$/)
      expect(line.length).toBeGreaterThan(3)
    }
  })

  it('names players, properties and the Bank', () => {
    expect(eventLine(samples[20])).toBe('Auto paga M70 de alquiler a Helicóptero por Propiedad P1')
    expect(eventLine(samples[24])).toBe('Auto no alcanza a pagar: debe M30 al banco')
    expect(eventLine(samples[39])).toBe('Deshecho: Auto cobra M200 al pasar por la salida')
  })
})

describe('outcome', () => {
  it('turns a refusal into a toast with the error sound and no receipt', () => {
    const result = scanAll(sendToJail(playing(2), 0).state, 'P3', 'B1')
    expect(outcome(result)).toEqual({
      receipt: null,
      balance: null,
      toast: 'Está en la cárcel: no puede comprar',
      sound: 'error',
    })
  })

  it('builds a purchase receipt with the house to place', () => {
    const out = outcome(scanAll(playing(2), 'P3', 'B1'))
    expect(out.sound).toBe('cash')
    expect(out.receipt).toEqual({
      title: 'Comprada',
      lines: ['Auto compra Torre de Pisa por M100'],
      houses: ['Torre de Pisa: pon la casa en nivel 1'],
      players: [0],
      ms: RECEIPT_MS,
    })
  })

  it('lists payer and owner on a rent receipt and the level rise', () => {
    const out = outcome(scanAll(own(playing(2), 1, 2, 2), 'P3', 'B1'))
    expect(out.receipt?.title).toBe('Alquiler pagado')
    expect(out.receipt?.players).toEqual([0, 1])
    expect(out.receipt?.houses).toEqual(['Torre de Pisa: sube a nivel 3'])
  })

  it('keeps bigger receipts on screen longer', () => {
    const out = outcome(scanAll(own(playing(2), 0, 0), 'P2', 'B1'))
    expect(out.receipt?.ms).toBe(RECEIPT_LONG_MS)
    expect(out.receipt?.lines).toContain('Grupo marrón completo: +2 niveles')
  })

  it('reminds to put houses back after undo', () => {
    const bought = scanAll(playing(2), 'P3', 'B1').state
    const out = outcome(undo(bought))
    expect(out.receipt?.title).toBe('Deshecho')
    expect(out.receipt?.lines.at(-1)).toBe('Devuelva casas y tarjetas a su lugar en el tablero.')
    expect(out.receipt?.houses).toEqual(['Torre de Pisa: quita la casa'])
  })

  it('opens the balance screen for a Bank card in idle', () => {
    expect(outcome(scanAll(playing(2), 'B2'))).toEqual({
      receipt: null,
      balance: 1,
      toast: null,
      sound: 'ok',
    })
  })

  it('shows nothing extra when a card only changes the prompt', () => {
    expect(outcome(scanAll(playing(2), 'P3'))).toEqual({
      receipt: null,
      balance: null,
      toast: null,
      sound: null,
    })
  })

  it('toasts an auction without bids', () => {
    const auction = pressKey(scanAll(playing(2), 'P3').state, 'auction').state
    expect(outcome(closeAuction(auction)).toast).toBe('Sin pujas: Torre de Pisa sigue libre')
  })

  it('plays the fanfare when a bankruptcy ends the game', () => {
    const broke = withCash(own(own(playing(2), 1, 2, 5), 0, 0), 0, 0)
    const debt = scanAll(broke, 'P3', 'B1').state
    const out = outcome(surrender(debt, 0))
    expect(out.sound).toBe('fanfare')
    expect(out.receipt?.title).toBe('Entrega')
  })
})

describe('prompt', () => {
  const state = (patch: Partial<GameState>) => ({ ...playing(2), ...patch })

  it('asks for Bank cards during setup', () => {
    const p = prompt(scanAll(scanAll(playing(0), 'B1').state, 'B3').state)
    expect(p.title).toBe('Preparar partida')
    expect(p.note).toBe('2 de 4 jugadores')
  })

  it('shows the idle screen and the marathon counter', () => {
    expect(prompt(playing(2)).title).toBe('Partida en curso')
    expect(prompt(state({ marathon: 2 })).note).toBe('Maratón: 2 alquileres a nivel 1')
  })

  it('shows the price of a free property and the rent of an owned one', () => {
    const free = prompt(scanAll(playing(2), 'P3').state)
    expect(free).toMatchObject({ title: 'Torre de Pisa', label: 'Precio', amount: 'M100' })
    const owned = prompt(scanAll(own(playing(2), 1, 2, 2), 'P3').state)
    expect(owned).toMatchObject({ label: 'Alquiler', amount: 'M140' })
    expect(owned.detail).toContain('Helicóptero')
  })

  it('warns that a jailed owner collects nothing', () => {
    const jailed = sendToJail(own(playing(2), 1, 2), 1).state
    expect(prompt(scanAll(jailed, 'P3').state).note).toBe(
      'Helicóptero está en la cárcel: no cobra alquiler',
    )
  })

  it('shows the current bid and the sold screen', () => {
    const auction = pressKey(scanAll(playing(2), 'P3').state, 'auction').state
    const bid = pressKey(auction, 'bid100').state
    expect(prompt(bid)).toMatchObject({ title: 'Torre de Pisa', amount: 'M100' })
    expect(prompt(closeAuction(bid).state)).toMatchObject({ title: 'Vendido', amount: 'M100' })
  })

  it('names the jailed player after a third failed try', () => {
    const s = state({ pending: { kind: 'jailExit', player: 2 } })
    expect(prompt(s).detail).toBe('Yate falló 3 veces: muestre su tarjeta bancaria para pagar.')
  })

  it('explains the active event and its progress', () => {
    const swap = scanAll(own(playing(2), 0, 2), 'E3', 'P3').state
    expect(prompt(swap)).toMatchObject({
      title: 'Casa embrujada',
      note: 'Intercambio',
      detail: 'Elegida Torre de Pisa. Ahora un título de otro jugador.',
    })
  })

  it('puts an open debt above anything else', () => {
    const s = state({
      debt: {
        debtor: 0,
        creditor: null,
        remaining: 80,
        reason: { kind: 'jailExit' },
        surrendered: [],
      },
    })
    expect(prompt(s)).toMatchObject({ title: 'Deuda', amount: 'M80' })
    expect(prompt(s).detail).toContain('Auto debe al banco')
  })

  it('announces the winner when the game is over', () => {
    const s = state({ phase: 'over', ranking: [{ player: 1, wealth: 1800, topPrice: 0 }] })
    expect(prompt(s)).toMatchObject({ title: 'Fin de la partida', detail: 'Gana Helicóptero' })
  })
})
