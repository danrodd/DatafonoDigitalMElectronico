import { describe, expect, it } from 'vitest'
import { AUCTION_TICKS } from '../domain/constants'
import { createGame, type GameState } from '../domain/state'
import { pressKey, sendToJail } from '../domain/terminal'
import { own, playing, scanAll } from '../domain/testing'
import {
  clockStep,
  type HardUi,
  hardKey,
  hardKeyBlock,
  jailTileBlock,
  KEYS,
  keyBlock,
  MENU_KEYS,
} from './controls'

const withDebt = (s: GameState): GameState => ({
  ...s,
  debt: { debtor: 0, creditor: 1, remaining: 50, reason: { kind: 'jailExit' }, surrendered: [] },
})

describe('keyBlock', () => {
  it('blocks every key before the game starts and after it ends', () => {
    expect(keyBlock(createGame(), 'go')).toBe('gameNotStarted')
    expect(keyBlock({ ...playing(2), phase: 'over' }, 'undo')).toBe('gameOver')
  })

  it('blocks every key while a debt is open', () => {
    expect(keyBlock(withDebt(playing(2)), 'location')).toBe('debtOpen')
    expect(keyBlock(withDebt(playing(2)), 'undo')).toBe('debtOpen')
  })

  it('enables GO and Location in play', () => {
    expect(keyBlock(playing(2), 'go')).toBeNull()
    expect(keyBlock(playing(2), 'location')).toBeNull()
  })

  it('enables the Jail key whether or not someone is in Jail: it sends players in or out', () => {
    expect(keyBlock(playing(2), 'jail')).toBeNull()
    expect(keyBlock(sendToJail(playing(2), 1).state, 'jail')).toBeNull()
  })

  it('enables Auction only for a free property on screen', () => {
    expect(keyBlock(playing(2), 'auction')).toBe('noFreeProperty')
    expect(keyBlock(scanAll(playing(2), 'P3').state, 'auction')).toBeNull()
    expect(keyBlock(scanAll(own(playing(2), 0, 2), 'P3').state, 'auction')).toBe('noFreeProperty')
  })

  it('enables the bid keys only during an auction, and blocks the rest', () => {
    const auction = pressKey(scanAll(playing(2), 'P3').state, 'auction').state
    expect(keyBlock(playing(2), 'bid20')).toBe('noAuction')
    expect(keyBlock(auction, 'bid20')).toBeNull()
    expect(keyBlock(auction, 'bid100')).toBeNull()
    expect(keyBlock(auction, 'go')).toBe('auctionInProgress')
    expect(keyBlock(auction, 'exit')).toBe('auctionInProgress')
  })

  it('lets Listo cancel a sold auction', () => {
    const sold: GameState = { ...playing(2), pending: { kind: 'auctionWon', property: 2, bid: 40 } }
    expect(keyBlock(sold, 'exit')).toBeNull()
    expect(keyBlock(sold, 'go')).toBe('auctionInProgress')
  })

  it('enables Listo only when the terminal is waiting for something', () => {
    expect(keyBlock(playing(2), 'exit')).toBe('nothingPending')
    expect(keyBlock(pressKey(playing(2), 'go').state, 'exit')).toBeNull()
  })

  it('enables Undo only with a snapshot', () => {
    expect(keyBlock(playing(2), 'undo')).toBe('nothingToUndo')
    expect(keyBlock(scanAll(playing(2), 'P3', 'B1').state, 'undo')).toBeNull()
  })
})

describe('jailTileBlock', () => {
  it('allows the Jail tile only in play without a debt', () => {
    expect(jailTileBlock(createGame())).toBe('gameNotStarted')
    expect(jailTileBlock(withDebt(playing(2)))).toBe('debtOpen')
    expect(jailTileBlock(playing(2))).toBeNull()
  })
})

describe('clockStep', () => {
  it('starts and resets the countdown to the full tick count', () => {
    expect(clockStep(0, 'start')).toEqual({ ticks: AUCTION_TICKS, close: false })
    expect(clockStep(1, 'bid')).toEqual({ ticks: AUCTION_TICKS, close: false })
  })

  it('counts down and closes at zero', () => {
    expect(clockStep(4, 'tick')).toEqual({ ticks: 3, close: false })
    expect(clockStep(1, 'tick')).toEqual({ ticks: 0, close: true })
  })

  it('never closes twice', () => {
    expect(clockStep(0, 'tick')).toEqual({ ticks: 0, close: false })
  })
})

const UI: HardUi = { menu: false, pick: null, confirmUndo: false, overlay: false }

describe('hardKey', () => {
  const freeProperty = () => scanAll(playing(2), 'P3').state
  const auction = () => pressKey(freeProperty(), 'auction').state

  it('starts the game from setup with the confirm key only', () => {
    expect(hardKey(createGame(), 'ok', UI)).toEqual({ kind: 'start' })
    expect(hardKey(createGame(), 'menu', UI)).toEqual({ kind: 'none' })
    expect(hardKey(createGame(), 'cancel', UI)).toEqual({ kind: 'none' })
  })

  it('offers a new game with the same players once the game is over', () => {
    const over: GameState = { ...playing(2), phase: 'over' }
    expect(hardKey(over, 'ok', UI)).toEqual({ kind: 'newGame' })
    expect(hardKey(over, 'cancel', UI)).toEqual({ kind: 'none' })
  })

  it('maps confirm and cancel to Listo and the middle key to the actions menu in play', () => {
    const s = pressKey(playing(2), 'go').state
    expect(hardKey(s, 'ok', UI)).toEqual({ kind: 'press', key: 'exit' })
    expect(hardKey(s, 'menu', UI)).toEqual({ kind: 'openMenu' })
    expect(hardKey(s, 'cancel', UI)).toEqual({ kind: 'press', key: 'exit' })
  })

  it('turns cancel into the auction trigger on a free property', () => {
    expect(hardKey(freeProperty(), 'cancel', UI)).toEqual({ kind: 'press', key: 'auction' })
    expect(hardKey(freeProperty(), 'ok', UI)).toEqual({ kind: 'press', key: 'exit' })
  })

  it('bids +20 with confirm and +100 with the middle key during an auction', () => {
    expect(hardKey(auction(), 'ok', UI)).toEqual({ kind: 'press', key: 'bid20' })
    expect(hardKey(auction(), 'menu', UI)).toEqual({ kind: 'press', key: 'bid100' })
    expect(hardKey(auction(), 'cancel', UI)).toEqual({ kind: 'press', key: 'exit' })
  })

  it('runs or closes the open actions menu', () => {
    const ui = { ...UI, menu: true, pick: 'go' as const }
    expect(hardKey(playing(2), 'ok', ui)).toEqual({ kind: 'runMenu' })
    expect(hardKey(playing(2), 'menu', ui)).toEqual({ kind: 'closeMenu' })
    expect(hardKey(playing(2), 'cancel', ui)).toEqual({ kind: 'closeMenu' })
  })

  it('answers the undo confirmation before anything else', () => {
    const ui = { ...UI, confirmUndo: true, menu: true }
    expect(hardKey(playing(2), 'ok', ui)).toEqual({ kind: 'undoYes' })
    expect(hardKey(playing(2), 'cancel', ui)).toEqual({ kind: 'undoNo' })
    expect(hardKey(playing(2), 'menu', ui)).toEqual({ kind: 'none' })
  })

  it('dismisses a receipt or balance screen with confirm or cancel', () => {
    const ui = { ...UI, overlay: true }
    expect(hardKey(playing(2), 'ok', ui)).toEqual({ kind: 'dismiss' })
    expect(hardKey(playing(2), 'cancel', ui)).toEqual({ kind: 'dismiss' })
    expect(hardKey(playing(2), 'menu', ui)).toEqual({ kind: 'openMenu' })
  })

  it('keeps every terminal key reachable', () => {
    const reachable = new Set<string>(MENU_KEYS)
    for (const s of [playing(2), freeProperty(), auction()]) {
      for (const k of ['ok', 'menu', 'cancel'] as const) {
        const a = hardKey(s, k, UI)
        if (a.kind === 'press') reachable.add(a.key)
      }
    }
    expect([...reachable].sort()).toEqual([...KEYS].sort())
  })
})

describe('hardKeyBlock', () => {
  it('dims a pressed key exactly like keyBlock', () => {
    expect(hardKeyBlock(playing(2), 'ok', UI)).toBe('nothingPending')
    expect(hardKeyBlock(pressKey(playing(2), 'go').state, 'ok', UI)).toBeNull()
  })

  it('needs two players to start and dims keys with no action', () => {
    expect(hardKeyBlock(createGame(), 'ok', UI)).toBe('notEnoughPlayers')
    expect(hardKeyBlock(createGame(), 'cancel', UI)).toBe('nothingPending')
  })

  it('dims the actions menu while a debt is open', () => {
    expect(hardKeyBlock(withDebt(playing(2)), 'menu', UI)).toBe('debtOpen')
    expect(hardKeyBlock(playing(2), 'menu', UI)).toBeNull()
  })

  it('dims confirm in the menu when the picked option is blocked or missing', () => {
    expect(hardKeyBlock(playing(2), 'ok', { ...UI, menu: true, pick: null })).toBe('nothingPending')
    expect(hardKeyBlock(playing(2), 'ok', { ...UI, menu: true, pick: 'auction' })).toBe(
      'noFreeProperty',
    )
    expect(hardKeyBlock(playing(2), 'ok', { ...UI, menu: true, pick: 'go' })).toBeNull()
  })
})
