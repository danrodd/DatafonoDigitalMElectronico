import { describe, expect, it } from 'vitest'
import { createGame } from '../domain/state'
import { playing } from '../domain/testing'
import { DEFAULT_SETTINGS, restore, serialize } from './persist'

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

  it('fills missing or wrong settings with defaults', () => {
    const raw = JSON.parse(serialize({ game: createGame(), fixes: {}, settings: DEFAULT_SETTINGS }))
    raw.settings = { sound: false, facing: 'sideways' }
    expect(restore(JSON.stringify(raw)).settings).toEqual({ ...DEFAULT_SETTINGS, sound: false })
  })
})
