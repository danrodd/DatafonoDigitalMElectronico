import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createGame, type GameState } from '../domain/state'
import { playing } from '../domain/testing'
import { t } from '../i18n'
import { DEFAULT_SETTINGS, STORAGE_KEY, serialize } from './persist'

const play = vi.fn()
vi.mock('./sound', () => ({ play: (...args: unknown[]) => play(...args), unlock: () => {} }))

function memoryStorage(initial: Record<string, string> = {}): Storage {
  const data = new Map(Object.entries(initial))
  return {
    get length() {
      return data.size
    },
    clear: () => data.clear(),
    getItem: (k) => data.get(k) ?? null,
    key: (i) => [...data.keys()][i] ?? null,
    removeItem: (k) => void data.delete(k),
    setItem: (k, v) => void data.set(k, v),
  }
}

/** A fresh store module reading `game` (if any) from storage, on a phone set to `language`. */
async function loadStore(game?: GameState, language = 'es-CO', settings = DEFAULT_SETTINGS) {
  const saved = game ? serialize({ game, fixes: {}, settings }) : undefined
  vi.stubGlobal('localStorage', memoryStorage(saved ? { [STORAGE_KEY]: saved } : {}))
  vi.stubGlobal('navigator', { language, languages: [language] })
  vi.resetModules()
  return (await import('./store.svelte')).store
}

/** The i18n module instance the freshly loaded store uses. */
const activeLocale = async () => (await import('../i18n')).getLocale()

beforeEach(() => {
  vi.useFakeTimers()
  play.mockReset()
})

afterEach(() => {
  vi.doUnmock('./persist')
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('startup', () => {
  it('restores a valid saved game', async () => {
    const game = playing(2)
    expect((await loadStore(game)).game).toEqual(game)
  })

  it('starts a fresh game when restoring throws', async () => {
    vi.doMock('./persist', async (original) => ({
      ...(await original<typeof import('./persist')>()),
      restore: () => {
        throw new Error('boom')
      },
    }))
    const store = await loadStore()
    expect(store.game).toEqual(createGame())
    expect(store.settings).toEqual(DEFAULT_SETTINGS)
  })

  it('starts a fresh game when the restored game breaks the keys', async () => {
    const broken = { ...playing(2), pending: { kind: 'property' } } as unknown as GameState
    vi.doMock('./persist', async (original) => ({
      ...(await original<typeof import('./persist')>()),
      restore: () => ({ game: broken, fixes: {}, settings: DEFAULT_SETTINGS }),
    }))
    const store = await loadStore()
    expect(store.game).toEqual(createGame())
  })

  it('keeps valid settings and code fixes when only the game is broken', async () => {
    const broken = { ...playing(2), pending: { kind: 'property' } } as unknown as GameState
    const settings = { ...DEFAULT_SETTINGS, sound: false, camera: true }
    const fixes = { 'L.LLL': 'E2' }
    vi.doMock('./persist', async (original) => ({
      ...(await original<typeof import('./persist')>()),
      restore: () => ({ game: broken, fixes, settings }),
    }))
    const store = await loadStore()
    expect(store.game).toEqual(createGame())
    expect(store.settings).toEqual(settings)
    expect(store.fixes).toEqual(fixes)
  })
})

describe('language', () => {
  it('follows the phone language when none was chosen', async () => {
    await loadStore(undefined, 'en-US')
    expect(await activeLocale()).toBe('en')
    await loadStore(undefined, 'es-CO')
    expect(await activeLocale()).toBe('es')
  })

  it('lets the saved choice win over the phone language', async () => {
    await loadStore(playing(2), 'es-CO', { ...DEFAULT_SETTINGS, language: 'en' })
    expect(await activeLocale()).toBe('en')
  })

  it('switches live and remembers the choice', async () => {
    const store = await loadStore(undefined, 'es-CO')
    store.setSettings({ language: 'en' })
    expect(await activeLocale()).toBe('en')
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')
    expect(saved.settings.language).toBe('en')
  })
})

describe('sound', () => {
  it('a failing sound never loses the scanned card', async () => {
    const store = await loadStore()
    play.mockImplementation(() => {
      throw new Error('no audio')
    })
    expect(() => store.scan('B1')).not.toThrow()
    vi.runAllTimers()
    expect(store.game.players[0].joined).toBe(true)
  })

  it('plays the outcome after the new state is applied', async () => {
    const store = await loadStore()
    store.scan('B1')
    store.scan('B2')
    vi.runAllTimers()
    let seen: GameState | null = null
    play.mockImplementation(() => {
      seen = store.game
    })
    store.startGame()
    expect(play).toHaveBeenCalled()
    expect(store.game.phase).toBe('play')
    expect(seen).toBe(store.game)
  })

  it('starts the game with the start money chosen in Settings', async () => {
    const store = await loadStore(createGame(), 'es-CO', { ...DEFAULT_SETTINGS, startMoney: 2000 })
    store.scan('B1')
    store.scan('B2')
    store.startGame()
    expect(store.game.players.map((p) => p.cash)).toEqual([2000, 2000, 0, 0])
  })
})

describe('reset', () => {
  it('clears every screen timer and the last event read', async () => {
    const store = await loadStore(playing(2))
    store.scanCode('L.LLL')
    store.press('go')
    store.notify('hello')
    expect(store.lastEvent).not.toBeNull()
    store.reset()
    expect(store.lastEvent).toBeNull()
    expect(store.toast).toBeNull()
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('fixEvent', () => {
  const eventOnScreen = (debt: GameState['debt']): GameState => ({
    ...playing(2),
    pending: { kind: 'event', event: 0, type: 'both', picked: [] },
    debt,
  })

  it('confirms the fix when the replayed card is accepted', async () => {
    const store = await loadStore(eventOnScreen(null))
    store.lastEvent = { code: 'L.LLL', id: 'E1' }
    store.fixEvent('E2')
    expect(store.toast).toBe(t('settings.fixDone'))
  })

  it('keeps the refusal when the replayed card is refused', async () => {
    const debt = {
      debtor: 0,
      creditor: 1,
      remaining: 50,
      reason: { kind: 'jailExit' as const },
      surrendered: [],
    }
    const store = await loadStore(eventOnScreen(debt))
    store.lastEvent = { code: 'L.LLL', id: 'E1' }
    store.fixEvent('E2')
    expect(store.toast).toBe(t('refusal.debtOpen'))
    expect(store.fixes).toEqual({ 'L.LLL': 'E2', 'L.RR.': 'E1' })
  })
})

describe('setDeed', () => {
  it('accepts values up to the deed maximum and refuses beyond it', async () => {
    const { MAX_DEED_VALUE, store } = await loadStore().then(async (store) => ({
      store,
      MAX_DEED_VALUE: (await import('./store.svelte')).MAX_DEED_VALUE,
    }))
    expect(store.setDeed(0, 0, MAX_DEED_VALUE)).toBe(true)
    expect(store.setDeed(0, 0, MAX_DEED_VALUE + 1)).toBe(false)
  })
})

describe('hardware keys', () => {
  it('starts the game with confirm once two players joined', async () => {
    const store = await loadStore()
    store.scan('B1')
    store.scan('B2')
    store.hard('ok')
    expect(store.game.phase).toBe('play')
  })

  it('opens the actions menu on the first available option and closes it with cancel', async () => {
    const store = await loadStore(playing(2))
    store.hard('menu')
    expect(store.menu).toBe(true)
    expect(store.pick).toBe('go')
    store.hard('cancel')
    expect(store.menu).toBe(false)
  })

  it('runs the picked option with confirm and closes the menu', async () => {
    const store = await loadStore(playing(2))
    store.hard('menu')
    store.pickMenu('location')
    store.hard('ok')
    expect(store.game.pending.kind).toBe('location')
    expect(store.menu).toBe(false)
  })

  it('runs an option tapped twice', async () => {
    const store = await loadStore(playing(2))
    store.hard('menu')
    store.pickMenu('location')
    expect(store.menu).toBe(true)
    store.pickMenu('location')
    expect(store.game.pending.kind).toBe('location')
    expect(store.menu).toBe(false)
  })

  it('refuses a blocked option without closing the menu', async () => {
    const store = await loadStore(playing(2))
    store.hard('menu')
    store.pickMenu('auction')
    store.hard('ok')
    expect(store.toast).toBe(t('refusal.noFreeProperty'))
    expect(store.menu).toBe(true)
  })

  it('asks before undoing from the menu and confirms with the confirm key', async () => {
    const store = await loadStore(playing(2))
    store.press('go')
    store.scan('B1')
    const before = store.game.players[0].cash
    store.hard('menu')
    store.pickMenu('undo')
    store.hard('ok')
    expect(store.confirmUndo).toBe(true)
    store.hard('ok')
    expect(store.confirmUndo).toBe(false)
    expect(store.game.players[0].cash).toBeLessThan(before)
  })

  it('refuses a dimmed key with the error sound', async () => {
    const store = await loadStore(playing(2))
    store.hard('ok')
    expect(store.toast).toBe(t('refusal.nothingPending'))
    expect(play).toHaveBeenCalledWith('error')
  })
})

describe('deltas', () => {
  it('remembers the cash change of the last action for a while', async () => {
    const store = await loadStore(playing(2))
    store.press('go')
    store.scan('B1')
    expect(store.deltas[0]).toBeGreaterThan(0)
    expect(store.deltas[1]).toBe(0)
    vi.runAllTimers()
    expect(store.deltas).toEqual([])
  })
})

describe('lastProperty', () => {
  it('remembers the last deed read after its prompt is gone', async () => {
    const store = await loadStore(playing(2))
    expect(store.lastProperty).toBeNull()
    store.scan('P3')
    store.press('exit')
    expect(store.lastProperty).toBe(2)
  })
})
