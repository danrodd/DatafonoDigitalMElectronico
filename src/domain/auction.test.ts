import { describe, expect, it } from 'vitest'
import { START_MONEY } from './constants'
import { closeAuction, pressKey, scanCard } from './terminal'
import { own, playing, scanAll, withCash } from './testing'

const auctionOnP3 = () => pressKey(scanCard(playing(3), 'P3').state, 'auction').state

describe('parity: auction with +20/+100, no-bid exit, winner payment (countdown is UI)', () => {
  it('starts for an unowned property on screen with bid 0', () => {
    const state = auctionOnP3()
    expect(state.pending).toEqual({ kind: 'auction', property: 2, bid: 0 })
  })

  it('is refused when no free property is on screen', () => {
    expect(pressKey(playing(2), 'auction').events).toEqual([
      { type: 'refused', reason: 'noFreeProperty' },
    ])
    const owned = scanCard(own(playing(2), 0, 2), 'P3').state
    expect(pressKey(owned, 'auction').events).toEqual([
      { type: 'refused', reason: 'noFreeProperty' },
    ])
  })

  it('can start from the destination of a Location move', () => {
    const state = scanAll(pressKey(playing(2), 'location').state, 'B1', 'P4').state
    expect(pressKey(state, 'auction').state.pending).toEqual({
      kind: 'auction',
      property: 3,
      bid: 0,
    })
  })

  it('bids add +20 or +100', () => {
    let state = pressKey(auctionOnP3(), 'bid20').state
    state = pressKey(state, 'bid100').state
    const result = pressKey(state, 'bid20')
    expect(result.state.pending).toEqual({ kind: 'auction', property: 2, bid: 140 })
    expect(result.events).toEqual([{ type: 'bid', bid: 140 }])
  })

  it('bids are refused without an auction', () => {
    expect(pressKey(playing(2), 'bid20').events).toEqual([{ type: 'refused', reason: 'noAuction' }])
  })

  it('closing with no bids goes back to idle', () => {
    const result = closeAuction(auctionOnP3())
    expect(result.events).toEqual([{ type: 'auctionNoBids', property: 2 }])
    expect(result.state.pending).toEqual({ kind: 'idle' })
  })

  it('closing with a bid waits for the winner, who buys at the bid', () => {
    const sold = closeAuction(pressKey(auctionOnP3(), 'bid100').state)
    expect(sold.events).toEqual([{ type: 'auctionSold', property: 2, bid: 100 }])
    expect(sold.state.pending).toEqual({ kind: 'auctionWon', property: 2, bid: 100 })
    const { state, events } = scanCard(sold.state, 'B3')
    expect(state.properties[2]).toEqual({ owner: 2, level: 1 })
    expect(state.players[2].cash).toBe(START_MONEY - 100)
    expect(events[0]).toEqual({ type: 'bought', player: 2, property: 2, price: 100, auction: true })
  })

  it('the winner is refused in Jail or without funds, and the sale stays open', () => {
    let state = closeAuction(pressKey(auctionOnP3(), 'bid100').state).state
    state = withCash(state, 0, 50)
    state.players[1].inJail = true
    expect(scanCard(state, 'B1').events).toEqual([{ type: 'refused', reason: 'insufficientFunds' }])
    expect(scanCard(state, 'B2').events).toEqual([{ type: 'refused', reason: 'inJail' }])
    expect(scanCard(state, 'B3').state.properties[2].owner).toBe(2)
  })
})

describe('auction is not lost on a stray scan', () => {
  it('refuses a Bank card while the auction is running and keeps the bids', () => {
    const state = pressKey(auctionOnP3(), 'bid100').state
    const result = scanCard(state, 'B1')
    expect(result.events).toEqual([{ type: 'refused', reason: 'auctionInProgress' }])
    expect(result.state).toBe(state)
  })

  it('refuses a deed while the auction is running or won but unpaid', () => {
    const running = pressKey(auctionOnP3(), 'bid20').state
    const won = closeAuction(running).state
    for (const state of [running, won]) {
      const result = scanCard(state, 'P5')
      expect(result.events).toEqual([{ type: 'refused', reason: 'auctionInProgress' }])
      expect(result.state).toBe(state)
    }
  })

  it('refuses an Event card while the auction is running or won but unpaid', () => {
    const running = pressKey(auctionOnP3(), 'bid20').state
    const won = closeAuction(running).state
    for (const state of [running, won]) {
      const result = scanCard(state, 'E1')
      expect(result.events).toEqual([{ type: 'refused', reason: 'auctionInProgress' }])
      expect(result.state).toBe(state)
    }
  })

  it('a winner without funds keeps the sale pending for another Bank card', () => {
    const won = withCash(closeAuction(pressKey(auctionOnP3(), 'bid100').state).state, 0, 50)
    const refused = scanCard(won, 'B1')
    expect(refused.state.pending).toEqual({ kind: 'auctionWon', property: 2, bid: 100 })
    expect(scanCard(refused.state, 'B2').state.properties[2].owner).toBe(1)
  })
})
