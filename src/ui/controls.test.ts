import { describe, expect, it } from 'vitest'
import { AUCTION_TICKS } from '../domain/constants'
import { createGame, type GameState } from '../domain/state'
import { pressKey, sendToJail } from '../domain/terminal'
import { own, playing, scanAll } from '../domain/testing'
import { clockStep, jailTileBlock, keyBlock } from './controls'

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

  it('enables the Jail key only when someone is in Jail', () => {
    expect(keyBlock(playing(2), 'jail')).toBe('nobodyInJail')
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
