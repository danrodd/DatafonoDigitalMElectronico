import { describe, expect, it } from 'vitest'
import { RECEIPT_LONG_MS, RECEIPT_MS } from '../domain/constants'
import { createGame, type GameEvent, type GameState, type RefusalReason } from '../domain/state'
import { closeAuction, pressKey, sendToJail, startGame, surrender, undo } from '../domain/terminal'
import { own, playing, scanAll, withCash } from '../domain/testing'
import { setLocale } from '../i18n'
import type { BlockReason } from './controls'
import {
  AFTER_ROLL_MS,
  bankCardNumber,
  CORNER_CUE_MS,
  cashDeltas,
  digits,
  EVENT_REVEAL_MS,
  eventLine,
  houseMoveLine,
  logItem,
  money,
  nameFit,
  outcome,
  prompt,
  propertyOf,
  ROLL_MS,
  refusalMessage,
  STAGGER_MS,
  VEHICLE_CUE_MS,
  visibleLog,
} from './present'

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
  'nothingPending',
] satisfies (RefusalReason | BlockReason)[]

describe('money', () => {
  it('writes M amounts with Spanish thousands dots', () => {
    expect(money(60)).toBe('M60')
    expect(money(1500)).toBe('M1.500')
    expect(money(1234567)).toBe('M1.234.567')
    expect(money(-100)).toBe('−M100')
  })

  it('writes M amounts with English thousands commas in English', () => {
    setLocale('en')
    try {
      expect(money(1500)).toBe('M1,500')
      expect(money(15000000)).toBe('M15,000,000')
      expect(money(-100)).toBe('−M100')
      expect(digits(-1234, true)).toBe('−1,234')
      expect(digits(1234, true)).toBe('+1,234')
    } finally {
      setLocale('es')
    }
  })
})

describe('nameFit', () => {
  it('keeps Spanish names full size: the browser hyphenates them at syllables', () => {
    expect(nameFit('Avenida Mediterráneo', 'es')).toBe(1)
  })

  it('keeps English names whose words fit the narrowest card', () => {
    expect(nameFit('Park Place', 'en')).toBe(1)
    expect(nameFit('Boardwalk', 'en')).toBe(1)
    expect(nameFit('Connecticut Avenue', 'en')).toBe(1)
  })

  it('shrinks English names with a word too long to fit, longest word first', () => {
    expect(nameFit('Pennsylvania Avenue', 'en')).toBeCloseTo(11 / 12)
    expect(nameFit('Mediterranean Avenue', 'en')).toBeCloseTo(11 / 13)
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
      'Avenida Oriental: pon la casa en nivel 1',
    )
    expect(houseMoveLine({ property: 2, from: 2, to: 3 })).toBe('Avenida Oriental: sube a nivel 3')
    expect(houseMoveLine({ property: 2, from: 3, to: 1 })).toBe('Avenida Oriental: baja a nivel 1')
    expect(houseMoveLine({ property: 2, from: 2, to: 0 })).toBe('Avenida Oriental: quita la casa')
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
    expect(eventLine(samples[20])).toBe(
      'Auto paga M70 de alquiler a Helicóptero por Avenida Mediterráneo',
    )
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
      cues: [{ sound: 'error', at: 0 }],
    })
  })

  it('builds a purchase receipt with the house to place', () => {
    const out = outcome(scanAll(playing(2), 'P3', 'B1'))
    expect(out.cues).toEqual([
      { sound: 'car', at: 0 },
      { sound: 'pay', at: VEHICLE_CUE_MS },
    ])
    expect(out.receipt).toEqual({
      title: 'Comprada',
      lines: ['Auto compra Avenida Oriental por M100'],
      houses: ['Avenida Oriental: pon la casa en nivel 1'],
      players: [0],
      property: 2,
      amount: 100,
      ms: Math.max(RECEIPT_MS, VEHICLE_CUE_MS + ROLL_MS + AFTER_ROLL_MS),
      rollAt: VEHICLE_CUE_MS,
      stagger: 0,
    })
  })

  it('shows the start money and every player on the game start receipt', () => {
    const out = outcome(startGame(scanAll(createGame(), 'B1', 'B3').state))
    expect(out.receipt?.amount).toBe(1500)
    expect(out.receipt?.players).toEqual([0, 2])
  })

  it('shows the rent paid as the receipt amount', () => {
    const out = outcome(scanAll(own(playing(2), 1, 2, 2), 'P3', 'B1'))
    expect(out.receipt?.amount).toBe(140)
  })

  it('lists payer and owner on a rent receipt and the level rise', () => {
    const out = outcome(scanAll(own(playing(2), 1, 2, 2), 'P3', 'B1'))
    expect(out.receipt?.title).toBe('Alquiler pagado')
    expect(out.receipt?.players).toEqual([0, 1])
    expect(out.receipt?.houses).toEqual(['Avenida Oriental: sube a nivel 3'])
    expect(out.receipt?.property).toBe(2)
  })

  it('names no property on a receipt that is not about one', () => {
    const out = outcome(scanAll(pressKey(playing(2), 'go').state, 'B1'))
    expect(out.receipt?.property).toBeNull()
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
    expect(out.receipt?.houses).toEqual(['Avenida Oriental: quita la casa'])
  })

  it('opens the balance screen for a Bank card in idle', () => {
    expect(outcome(scanAll(playing(2), 'B2'))).toEqual({
      receipt: null,
      balance: 1,
      toast: null,
      cues: [{ sound: 'ok', at: 0 }],
    })
  })

  it('shows nothing extra when a card only changes the prompt', () => {
    expect(outcome(scanAll(playing(2), 'P3'))).toEqual({
      receipt: null,
      balance: null,
      toast: null,
      cues: [],
    })
  })

  it('toasts an auction without bids', () => {
    const auction = pressKey(scanAll(playing(2), 'P3').state, 'auction').state
    expect(outcome(closeAuction(auction)).toast).toBe('Sin pujas: Avenida Oriental sigue libre')
  })

  it('plays the fanfare when a bankruptcy ends the game', () => {
    const broke = withCash(own(own(playing(2), 1, 2, 5), 0, 0), 0, 0)
    const debt = scanAll(broke, 'P3', 'B1').state
    const out = outcome(surrender(debt, 0))
    expect(out.cues).toEqual([{ sound: 'fanfare', at: 0 }])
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
    expect(free).toMatchObject({ title: 'Avenida Oriental', label: 'Precio', amount: 'M100' })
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
    expect(prompt(bid)).toMatchObject({ title: 'Avenida Oriental', amount: 'M100' })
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
      detail: 'Elegida Avenida Oriental. Ahora un título de otro jugador.',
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

describe('cue sequences', () => {
  it('plays the vehicle of the player a Bank card registers, and nothing when one leaves', () => {
    const joined = scanAll(createGame(), 'B3')
    expect(outcome(joined).cues).toEqual([{ sound: 'yacht', at: 0 }])
    expect(outcome(scanAll(joined.state, 'B3')).cues).toEqual([])
  })

  it('counts the start money out player by player', () => {
    const out = outcome(startGame(scanAll(createGame(), 'B1', 'B2', 'B4').state))
    expect(out.cues).toEqual([
      { sound: 'cashIn', at: 0 },
      { sound: 'cashIn', at: STAGGER_MS },
      { sound: 'cashIn', at: 2 * STAGGER_MS },
    ])
    expect(out.receipt).toMatchObject({ rollAt: 0, stagger: STAGGER_MS })
  })

  it('rent: the vehicle of the payer, then the money going out', () => {
    const out = outcome(scanAll(own(playing(2), 1, 2, 2), 'P3', 'B1'))
    expect(out.cues.map((c) => c.sound)).toEqual(['car', 'pay'])
  })

  it('Go: vehicle, arrival, then the money coming in, when the balances roll', () => {
    const out = outcome(scanAll(pressKey(playing(2), 'go').state, 'B2'))
    expect(out.cues).toEqual([
      { sound: 'helicopter', at: 0 },
      { sound: 'go', at: VEHICLE_CUE_MS },
      { sound: 'cashIn', at: VEHICLE_CUE_MS + CORNER_CUE_MS },
    ])
    expect(out.receipt?.rollAt).toBe(VEHICLE_CUE_MS + CORNER_CUE_MS)
  })

  it('Jail: the vehicle of the jailed player, the gate opening, then the fee', () => {
    const jailed = sendToJail(playing(2), 0).state
    const out = outcome(scanAll(pressKey(jailed, 'jail').state, 'B1'))
    expect(out.cues.map((c) => c.sound)).toEqual(['car', 'gate', 'pay'])
  })

  it('building on an own deed: the vehicle of the owner, then the hammer', () => {
    const out = outcome(scanAll(own(playing(2), 0, 2), 'P3', 'B1'))
    expect(out.cues).toEqual([
      { sound: 'car', at: 0 },
      { sound: 'build', at: VEHICLE_CUE_MS },
    ])
  })

  it('an event card turns over, then sounds like what it does', () => {
    const jailCard = scanAll(playing(2), 'E12')
    expect(jailCard.events[0]).toMatchObject({ type: 'eventShown', eventType: 'jail' })
    expect(outcome(jailCard).cues).toEqual([
      { sound: 'event', at: 0 },
      { sound: 'jail', at: EVENT_REVEAL_MS },
    ])
    const info = scanAll(playing(2), 'E10')
    expect(info.events[0]).toMatchObject({ type: 'eventShown', eventType: 'none' })
    expect(outcome(info).cues).toEqual([{ sound: 'event', at: 0 }])
  })

  it('levels changed by an event card rise or fall audibly, not with a plain ok', () => {
    const state = playing(2)
    const changed = (event: number, moved = [0, 1]) =>
      outcome({
        state,
        events: [{ type: 'levelsChanged', event, property: 0, changed: moved }],
        houseMoves: [],
      }).cues.map((c) => c.sound)
    expect(changed(3)).toEqual(['rentUp'])
    expect(changed(12)).toEqual(['rentDown'])
    expect(changed(3, [])).toEqual(['ok'])
  })

  it('Location: vehicle, flyby, then the fee', () => {
    const out = outcome(scanAll(pressKey(playing(2), 'location').state, 'B1'))
    expect(out.cues.map((c) => c.sound)).toEqual(['car', 'location', 'pay'])
  })

  it('keeps the receipt up until every balance has rolled', () => {
    const out = outcome(startGame(scanAll(createGame(), 'B1', 'B2', 'B3', 'B4').state))
    expect(out.receipt?.ms).toBeGreaterThanOrEqual(3 * STAGGER_MS + ROLL_MS + 2000)
  })
})

describe('cashDeltas', () => {
  it('gives the cash change of every player between two states', () => {
    const before = playing(3)
    const after = withCash(withCash(before, 0, before.players[0].cash + 200), 2, 1)
    expect(cashDeltas(before, after)).toEqual([200, 0, 1 - before.players[2].cash, 0])
  })

  it('reports no change for players that did not join', () => {
    expect(cashDeltas(createGame(), createGame())).toEqual([0, 0, 0, 0])
  })
})

describe('propertyOf', () => {
  it('finds the deed on screen in every state that shows one', () => {
    const shown = scanAll(playing(2), 'P3').state
    expect(propertyOf(shown)).toBe(2)
    expect(propertyOf(pressKey(shown, 'auction').state)).toBe(2)
    expect(
      propertyOf({ ...playing(2), pending: { kind: 'auctionWon', property: 4, bid: 40 } }),
    ).toBe(4)
  })

  it('is null when no deed is on screen', () => {
    expect(propertyOf(playing(2))).toBeNull()
    expect(propertyOf(pressKey(playing(2), 'go').state)).toBeNull()
  })
})

describe('digits', () => {
  it('writes bare amounts with Spanish thousands dots, a sign on request', () => {
    expect(digits(1500)).toBe('1.500')
    expect(digits(-100)).toBe('−100')
    expect(digits(200, true)).toBe('+200')
    expect(digits(0, true)).toBe('0')
  })
})

describe('logItem', () => {
  it('gives the acting player and the signed cash change of a money event', () => {
    expect(logItem({ type: 'passedGo', player: 1, amount: 200 })).toMatchObject({
      player: 1,
      amount: 200,
    })
    expect(logItem({ type: 'locationFee', player: 0, amount: 100 })).toMatchObject({
      player: 0,
      amount: -100,
    })
    expect(
      logItem({ type: 'bought', player: 2, property: 3, price: 120, auction: false }),
    ).toMatchObject({
      player: 2,
      amount: -120,
    })
    expect(
      logItem({ type: 'paid', from: 3, to: 0, amount: 50, reason: { kind: 'jailExit' } }),
    ).toMatchObject({ player: 3, amount: -50 })
  })

  it('has no amount for events that move no money', () => {
    const item = logItem({ type: 'sentToJail', player: 1, event: null })
    expect(item).toEqual({
      player: 1,
      amount: null,
      text: eventLine({ type: 'sentToJail', player: 1, event: null }),
    })
    expect(logItem({ type: 'marathon', event: 0, rents: 2 }).player).toBeNull()
  })
})

describe('visibleLog', () => {
  const toggle = (player: 0 | 1, joined: boolean): GameEvent => ({
    type: 'playerToggled',
    player,
    joined,
  })

  it('keeps only the latest join or leave per player (log is newest first)', () => {
    const log = [
      toggle(0, false),
      toggle(1, true),
      toggle(0, true),
      toggle(0, false),
      toggle(1, false),
    ]
    expect(visibleLog(log)).toEqual([toggle(0, false), toggle(1, true)])
  })

  it('leaves every other event untouched', () => {
    const start: GameEvent = { type: 'gameStarted', startMoney: 1500 }
    expect(visibleLog([start, toggle(0, true), start])).toEqual([start, toggle(0, true), start])
  })
})

describe('bankCardNumber', () => {
  it('prints the number of each bank card (B1 car 0001 … B4 plane 0004)', () => {
    expect(bankCardNumber(0)).toBe('0001 1935 6472 7070')
    expect(bankCardNumber(3)).toBe('0004 1935 6472 7070')
  })
})
