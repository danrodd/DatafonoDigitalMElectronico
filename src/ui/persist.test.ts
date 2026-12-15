import { describe, expect, it } from 'vitest'
import { START_MONEY } from '../domain/constants'
import { createGame } from '../domain/state'
import { playing } from '../domain/testing'
import { DEFAULT_SETTINGS, restore, START_MONEY_MAX, serialize } from './persist'

describe('persistence', () => {
  it('round-trips the game, code fixes and settings', () => {
    const saved = {
      game: playing(3),
      fixes: { 'L.LLL': 'E2' as const, 'L.RR.': 'E1' as const },
      settings: { ...DEFAULT_SETTINGS, sound: false, camera: true, facing: 'user' as const },
    }
    expect(restore(serialize(saved))).toEqual(saved)
  })

  it('starts fresh when nothing is stored', () => {
    expect(restore(null)).toEqual({ game: createGame(), fixes: {}, settings: DEFAULT_SETTINGS })
  })

  it('starts fresh from corrupted JSON', () => {
    expect(restore('{not json')).toEqual(restore(null))
  })

  it('starts fresh from data saved by another version', () => {
    const old = JSON.parse(serialize({ game: playing(2), fixes: {}, settings: DEFAULT_SETTINGS }))
    expect(restore(JSON.stringify({ ...old, version: 0 }))).toEqual(restore(null))
  })

  it('drops an invalid game but keeps valid fixes and settings', () => {
    const raw = JSON.parse(
      serialize({ game: playing(2), fixes: { 'L.LLL': 'E2' }, settings: DEFAULT_SETTINGS }),
    )
    raw.game.players = raw.game.players.slice(1)
    const restored = restore(JSON.stringify(raw))
    expect(restored.game).toEqual(createGame())
    expect(restored.fixes).toEqual({ 'L.LLL': 'E2' })
  })

  it('rejects a game whose deeds or properties are malformed', () => {
    const raw = JSON.parse(serialize({ game: playing(2), fixes: {}, settings: DEFAULT_SETTINGS }))
    raw.game.deeds[3].rents = [1, 2, 3]
    expect(restore(JSON.stringify(raw)).game).toEqual(createGame())
    const raw2 = JSON.parse(serialize({ game: playing(2), fixes: {}, settings: DEFAULT_SETTINGS }))
    raw2.game.pending = { kind: 'dance' }
    expect(restore(JSON.stringify(raw2)).game).toEqual(createGame())
  })

  it('drops fixes that point to unknown cards or bad codes', () => {
    const raw = JSON.parse(serialize({ game: createGame(), fixes: {}, settings: DEFAULT_SETTINGS }))
    raw.fixes = { 'L.LLL': 'E99' }
    expect(restore(JSON.stringify(raw)).fixes).toEqual({})
    raw.fixes = { hello: 'E2' }
    expect(restore(JSON.stringify(raw)).fixes).toEqual({})
  })

  it('keeps a valid start money and falls back to the default for missing or invalid values', () => {
    const raw = JSON.parse(serialize({ game: createGame(), fixes: {}, settings: DEFAULT_SETTINGS }))
    raw.settings = { ...raw.settings, startMoney: 2500 }
    expect(restore(JSON.stringify(raw)).settings.startMoney).toBe(2500)
    for (const bad of [undefined, 0, -100, 12.5, '2000', START_MONEY_MAX + 1]) {
      raw.settings.startMoney = bad
      expect(restore(JSON.stringify(raw)).settings.startMoney).toBe(START_MONEY)
    }
  })

  it('keeps a chosen language and reads saves without one as "follow the phone"', () => {
    const raw = JSON.parse(serialize({ game: createGame(), fixes: {}, settings: DEFAULT_SETTINGS }))
    raw.settings = { ...raw.settings, language: 'en' }
    expect(restore(JSON.stringify(raw)).settings.language).toBe('en')
    delete raw.settings.language
    expect(restore(JSON.stringify(raw)).settings.language).toBeNull()
    raw.settings.language = 'pt'
    expect(restore(JSON.stringify(raw)).settings.language).toBeNull()
  })

  it('fills missing or wrong settings with defaults', () => {
    const raw = JSON.parse(serialize({ game: createGame(), fixes: {}, settings: DEFAULT_SETTINGS }))
    raw.settings = { sound: false, facing: 'sideways' }
    expect(restore(JSON.stringify(raw)).settings).toEqual({ ...DEFAULT_SETTINGS, sound: false })
  })

  describe('pending, debt and undo shapes', () => {
    const fresh = createGame()
    const withGame = (patch: Record<string, unknown>) => {
      const raw = JSON.parse(serialize({ game: playing(2), fixes: {}, settings: DEFAULT_SETTINGS }))
      raw.game = { ...raw.game, ...patch }
      return restore(JSON.stringify(raw)).game
    }

    it.each([
      { kind: 'property' },
      { kind: 'property', property: -1 },
      { kind: 'property', property: 999 },
      { kind: 'property', property: 1.5 },
      { kind: 'moveProperty', player: null },
      { kind: 'moveProperty', player: 7, property: 2 },
      { kind: 'auction', property: 2 },
      { kind: 'auction', property: 2, bid: -20 },
      { kind: 'auction', property: 2, bid: 2.5 },
      { kind: 'auctionWon', property: 99, bid: 20 },
      { kind: 'jailExit' },
      { kind: 'jailExit', player: 4 },
      { kind: 'moveDeed', player: '1' },
      { kind: 'event', event: 999, type: 'both', picked: [] },
      { kind: 'event', event: 0, type: 'dance', picked: [] },
      { kind: 'event', event: 0, type: 'both', picked: 'x' },
      { kind: 'event', event: 0, type: 'both', picked: [1.5] },
    ])('starts fresh from pending %j', (pending) => {
      expect(withGame({ pending })).toEqual(fresh)
    })

    it.each([
      { kind: 'idle' },
      { kind: 'go' },
      { kind: 'location' },
      { kind: 'property', property: 3 },
      { kind: 'jailExit', player: null },
      { kind: 'jailExit', player: 1 },
      { kind: 'moveDeed', player: null },
      { kind: 'moveProperty', player: 0, property: 5 },
      { kind: 'auction', property: 2, bid: 0 },
      { kind: 'auctionWon', property: 2, bid: 120 },
      { kind: 'event', event: 2, type: 'swap', picked: [1, 4] },
    ])('keeps a valid pending %j', (pending) => {
      expect(withGame({ pending }).pending).toEqual(pending)
    })

    const reason = { kind: 'rent', property: 1, marathon: false }
    const debt = { debtor: 0, creditor: 1, remaining: 50, reason, surrendered: [] }

    it('keeps a valid debt', () => {
      expect(withGame({ debt }).debt).toEqual(debt)
      const bank = { ...debt, creditor: null, reason: { kind: 'jailExit' } }
      expect(withGame({ debt: bank }).debt).toEqual(bank)
    })

    it.each([
      {},
      { ...debt, debtor: 9 },
      { ...debt, creditor: 'bank' },
      { ...debt, remaining: -1 },
      { ...debt, surrendered: [99] },
      { ...debt, surrendered: null },
      { ...debt, reason: { kind: 'rent' } },
      { ...debt, reason: { kind: 'perProperty', event: 99, count: 1 } },
      { ...debt, reason: { kind: 'gift' } },
    ])('starts fresh from debt %j', (bad) => {
      expect(withGame({ debt: bad })).toEqual(fresh)
    })

    it('keeps a valid undo snapshot and rejects a malformed one', () => {
      const game = playing(2)
      const undo = {
        action: { type: 'gameStarted' },
        players: game.players,
        properties: game.properties,
        bonusGiven: [],
        marathon: 0,
      }
      expect(withGame({ undo }).undo).toEqual(undo)
      expect(withGame({ undo: { ...undo, players: [] } })).toEqual(fresh)
      expect(withGame({ undo: { ...undo, properties: undefined } })).toEqual(fresh)
      expect(withGame({ undo: { ...undo, action: null } })).toEqual(fresh)
      expect(withGame({ undo: { ...undo, marathon: 'x' } })).toEqual(fresh)
      expect(withGame({ undo: {} })).toEqual(fresh)
    })
  })
})
