// App state for the Svelte UI: the live game plus what is on screen (receipt, balance, toast,
// auction countdown). Every input goes through the domain; this file only wires results to
// the screen, sounds, timers and localStorage.
import {
  applyCodeFix,
  CARD_CODES,
  type CardId,
  type CodeFixes,
  cardFromCode,
  DEEDS,
} from '../domain/cards'
import { AUCTION_TICK_MS, BALANCE_SCREEN_MS, RECEIPT_MS, TOAST_MS } from '../domain/constants'
import {
  createGame,
  type GameState,
  type PlayerIndex,
  type PropertyIndex,
  type Result,
} from '../domain/state'
import * as terminal from '../domain/terminal'
import { setLocale, t } from '../i18n'
import { pickLocale } from '../i18n/locale'
import { clockStep, type HardKey, hardKey, KEYS, type KeyId, keyBlock, MENU_KEYS } from './controls'
import {
  DEFAULT_SETTINGS,
  restore,
  type Saved,
  type Settings,
  STORAGE_KEY,
  serialize,
} from './persist'
import {
  type Cue,
  cashDeltas,
  outcome,
  propertyOf,
  type Receipt,
  refusalMessage,
  type Sound,
} from './present'
import { play } from './sound'

/** The corner keys announce themselves: arrival at Go, chains at Jail, a flyby at Location. */
const CORNER_SOUNDS = { go: 'go', jail: 'jail', location: 'location' } as const satisfies Partial<
  Record<KeyId, Sound>
>

/** Vibration pattern of a refused action (ms on, off, on). */
const ERROR_VIBRATION = [70, 50, 70]

/** Gap between the scan beep and the outcome sound. */
const SOUND_GAP_MS = 110
/** Largest price or rent accepted when editing a deed. */
export const MAX_DEED_VALUE = 99_999

/** The phone's preferred language, if the browser exposes one. */
function phoneLanguage(): string | undefined {
  try {
    return navigator.languages?.[0] ?? navigator.language
  } catch {
    return undefined
  }
}

function readStorage(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY)
  } catch {
    return null
  }
}

class Store {
  game = $state.raw<GameState>(createGame())
  fixes = $state.raw<CodeFixes>({})
  settings = $state.raw<Settings>(DEFAULT_SETTINGS)
  receipt = $state.raw<Receipt | null>(null)
  balance = $state<PlayerIndex | null>(null)
  toast = $state<string | null>(null)
  /** Auction countdown ticks left. */
  ticks = $state(0)
  confirmUndo = $state(false)
  /** Code and card of the last event read by the camera, for the code correction. */
  lastEvent = $state.raw<{ code: string; id: CardId } | null>(null)
  /** The actions menu (middle key) is open on the LCD, with `pick` highlighted. */
  menu = $state(false)
  pick = $state<KeyId | null>(null)
  /** Cash change per player caused by the last action; empty once it fades. */
  deltas = $state.raw<number[]>([])
  /** Last deed shown on screen, for the full card on wide screens. */
  lastProperty = $state<PropertyIndex | null>(null)

  #cueTimers: ReturnType<typeof setTimeout>[] = []
  #timers: Record<
    'receipt' | 'balance' | 'toast' | 'deltas',
    ReturnType<typeof setTimeout> | undefined
  > = {
    receipt: undefined,
    balance: undefined,
    toast: undefined,
    deltas: undefined,
  }
  #clock: ReturnType<typeof setInterval> | undefined

  constructor() {
    let saved: Saved | undefined
    try {
      saved = restore(readStorage())
      this.#load(saved)
    } catch {
      // A save that passed validation but still breaks the app: start a fresh game, never a broken
      // screen. Settings and code fixes are validated on their own, so keep them when they loaded.
      this.#stopClock()
      this.#load({
        game: createGame(),
        fixes: saved?.fixes ?? {},
        settings: saved?.settings ?? DEFAULT_SETTINGS,
      })
    }
  }

  #load(saved: Saved): void {
    // Light every key once so a game that would crash the screen fails here instead.
    for (const key of KEYS) keyBlock(saved.game, key)
    this.game = saved.game
    this.fixes = saved.fixes
    this.settings = saved.settings
    this.#applyLanguage()
    if (this.game.pending.kind === 'auction') this.#startClock()
  }

  // ---------- inputs ----------

  /** Returns false when the terminal refused the card. */
  scan(id: CardId): boolean {
    this.#sound('beep')
    return this.#apply(terminal.scanCard(this.game, id), SOUND_GAP_MS)
  }

  /** A code fired by the camera; returns the card it maps to, or null when unknown. */
  scanCode(code: string): CardId | null {
    const id = cardFromCode(code, this.fixes)
    if (!id) return null
    if (id.startsWith('E')) this.lastEvent = { code, id }
    this.scan(id)
    return id
  }

  isKnownCode = (code: string): boolean => cardFromCode(code, this.fixes) !== null

  /** Every code that maps to a card (table plus saved fixes), for the decoder worker. */
  knownCodes = (): string[] => [
    ...new Set([...Object.keys(CARD_CODES), ...Object.keys(this.fixes)]),
  ]

  press(key: KeyId): void {
    const block = keyBlock(this.game, key)
    if (block) this.#refuse(refusalMessage(block))
    else if (key !== 'undo') {
      const corner = CORNER_SOUNDS[key as keyof typeof CORNER_SOUNDS]
      if (this.#apply(terminal.pressKey(this.game, key)) && corner)
        this.#cues([{ sound: corner, at: 0 }])
    } else if (this.confirmUndo) this.undo()
    else this.confirmUndo = true
  }

  /** One of the three hardware keys (✓ · actions · ✕); see `hardKey` for the mapping. */
  hard(key: HardKey): void {
    const ui = {
      menu: this.menu,
      pick: this.pick,
      confirmUndo: this.confirmUndo,
      overlay: this.receipt !== null || this.balance !== null,
    }
    const action = hardKey(this.game, key, ui)
    switch (action.kind) {
      case 'press':
        this.press(action.key)
        break
      case 'start':
        this.startGame()
        break
      case 'newGame':
        this.newGameSamePlayers()
        break
      case 'openMenu':
        this.openMenu()
        break
      case 'closeMenu':
        this.closeMenu()
        break
      case 'runMenu':
        this.runMenu()
        break
      case 'undoYes':
        this.undo()
        break
      case 'undoNo':
        this.cancelUndo()
        break
      case 'dismiss':
        this.receipt = null
        this.balance = null
        break
      case 'none':
        this.#sound('error')
    }
  }

  /** Click of any on-screen button, so every press is heard (respects the sound setting). */
  pressSound(): void {
    this.#sound('press')
  }

  openMenu(): void {
    this.pick = MENU_KEYS.find((k) => keyBlock(this.game, k) === null) ?? MENU_KEYS[0]
    this.menu = true
  }

  closeMenu(): void {
    this.menu = false
  }

  /** Highlights an option; tapping the highlighted option again runs it. */
  pickMenu(key: KeyId): void {
    if (this.menu && this.pick === key) this.runMenu()
    else this.pick = key
  }

  /** Runs the highlighted option; a blocked one is refused and the menu stays open. */
  runMenu(): void {
    const key = this.pick
    const block = key ? keyBlock(this.game, key) : 'nothingPending'
    if (!key || block) {
      this.#refuse(refusalMessage(block ?? 'nothingPending'))
      return
    }
    this.menu = false
    this.press(key)
  }

  undo(): void {
    this.confirmUndo = false
    this.#apply(terminal.undo(this.game))
  }

  cancelUndo(): void {
    this.confirmUndo = false
  }

  surrender(property: PropertyIndex): void {
    this.#apply(terminal.surrender(this.game, property))
  }

  jail(player: PlayerIndex, action: 'send' | 'miss' | 'release'): void {
    const run = {
      send: terminal.sendToJail,
      miss: terminal.missDoubles,
      release: terminal.releaseOnDoubles,
    }[action]
    this.#apply(run(this.game, player))
  }

  startGame(): void {
    this.#apply(terminal.startGame(this.game, this.settings.startMoney))
  }

  newGameSamePlayers(): void {
    this.#apply(terminal.newGameSamePlayers(this.game))
  }

  /** Full reset (behind a confirmation): deed edits and code fixes are kept. */
  reset(): void {
    this.#stopClock()
    this.#clearScreen()
    for (const timer of Object.values(this.#timers)) clearTimeout(timer)
    for (const timer of this.#cueTimers) clearTimeout(timer)
    this.#cueTimers = []
    this.toast = null
    this.lastEvent = null
    this.lastProperty = null
    this.game = createGame(this.game.deeds)
    this.#save()
  }

  // ---------- settings ----------

  setSettings(patch: Partial<Settings>): void {
    this.settings = { ...this.settings, ...patch }
    if ('language' in patch) this.#applyLanguage()
    this.#save()
  }

  /** field 0 is the price, 1..5 the rent of that level. Refuses anything but a positive integer. */
  setDeed(property: PropertyIndex, field: number, value: number): boolean {
    if (!Number.isInteger(value) || value <= 0 || value > MAX_DEED_VALUE) return false
    const deeds = this.game.deeds.map((d, i) => {
      if (i !== property) return d
      const rents = [...d.rents] as typeof d.rents
      if (field > 0) rents[field - 1] = value
      return { ...d, price: field === 0 ? value : d.price, rents }
    })
    this.game = { ...this.game, deeds }
    this.#save()
    return true
  }

  resetDeeds(): void {
    this.game = { ...this.game, deeds: DEEDS.map((d) => ({ ...d, rents: [...d.rents] })) }
    this.#save()
  }

  /** The last event read by the camera is really `id`: swap codes and replay it if on screen. */
  fixEvent(id: CardId): void {
    const last = this.lastEvent
    if (!last) return
    this.fixes = applyCodeFix(this.fixes, last.code, id)
    this.lastEvent = { code: last.code, id }
    this.#save()
    const p = this.game.pending
    const onScreen = p.kind === 'event' && `E${p.event + 1}` === last.id
    // A refused replay already shows why; only confirm the fix when nothing went wrong.
    if (!onScreen || this.scan(id)) this.#showToast(t('settings.fixDone'))
  }

  clearFixes(): void {
    this.fixes = {}
    this.#save()
  }

  notify(message: string): void {
    this.#showToast(message)
  }

  dismissReceipt(): void {
    this.receipt = null
  }

  dismissBalance(): void {
    this.balance = null
  }

  // ---------- internals ----------

  #applyLanguage(): void {
    setLocale(pickLocale(this.settings.language, phoneLanguage()))
  }

  /** Returns false when the result is a refusal (state unchanged). */
  #apply(result: Result, soundDelay = 0): boolean {
    const out = outcome(result)
    if (out.toast) this.#showToast(out.toast)
    if (result.events[0]?.type === 'refused') {
      this.#cues(out.cues, soundDelay)
      return false
    }
    this.confirmUndo = false
    this.menu = false
    this.deltas = cashDeltas(this.game, result.state)
    clearTimeout(this.#timers.deltas)
    this.#timers.deltas = setTimeout(() => {
      this.deltas = []
    }, out.receipt?.ms ?? RECEIPT_MS)
    this.game = result.state
    this.#save()
    this.lastProperty = propertyOf(this.game) ?? out.receipt?.property ?? this.lastProperty
    this.balance = out.balance
    clearTimeout(this.#timers.balance)
    if (out.balance !== null) {
      this.receipt = null
      this.#timers.balance = setTimeout(() => this.dismissBalance(), BALANCE_SCREEN_MS)
    } else {
      this.receipt = out.receipt
      clearTimeout(this.#timers.receipt)
      if (out.receipt) {
        this.#timers.receipt = setTimeout(() => this.dismissReceipt(), out.receipt.ms)
      }
    }
    const types = result.events.map((e) => e.type)
    if (this.game.pending.kind !== 'auction') this.#stopClock()
    else if (types.includes('auctionStarted') || types.includes('bid')) this.#startClock()
    this.#cues(out.cues, soundDelay)
    return true
  }

  #refuse(message: string): void {
    this.#sound('error')
    this.#showToast(message)
  }

  #showToast(message: string): void {
    this.toast = message
    clearTimeout(this.#timers.toast)
    this.#timers.toast = setTimeout(() => {
      this.toast = null
    }, TOAST_MS)
  }

  #clearScreen(): void {
    this.receipt = null
    this.balance = null
    this.confirmUndo = false
    this.menu = false
    this.deltas = []
  }

  /** Plays a sequence; a newer sequence cuts the rest of an older one short. */
  #cues(cues: readonly Cue[], delay = 0): void {
    for (const timer of this.#cueTimers) clearTimeout(timer)
    this.#cueTimers = []
    for (const { sound, at } of cues) {
      if (delay + at <= 0) this.#sound(sound)
      else this.#cueTimers.push(setTimeout(() => this.#sound(sound), delay + at))
    }
  }

  #sound(sound: Sound, delay = 0): void {
    // A refusal is felt too: a double buzz, unlike the single tick of a good read.
    if (sound === 'error') navigator.vibrate?.(ERROR_VIBRATION)
    if (!this.settings.sound) return
    const safePlay = () => {
      try {
        play(sound)
      } catch {
        // Sound is decoration: it must never break a scan or a key press.
      }
    }
    if (delay > 0) setTimeout(safePlay, delay)
    else safePlay()
  }

  #startClock(): void {
    clearInterval(this.#clock)
    this.ticks = clockStep(this.ticks, 'start').ticks
    this.#clock = setInterval(() => {
      const step = clockStep(this.ticks, 'tick')
      this.ticks = step.ticks
      this.#sound('tick')
      if (step.close) {
        this.#stopClock()
        this.#apply(terminal.closeAuction(this.game))
      }
    }, AUCTION_TICK_MS)
  }

  #stopClock(): void {
    clearInterval(this.#clock)
    this.#clock = undefined
    this.ticks = 0
  }

  #save(): void {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        serialize({ game: this.game, fixes: this.fixes, settings: this.settings }),
      )
    } catch {
      // Storage full or blocked (private mode): the game keeps running in memory.
    }
  }
}

export const store = new Store()
