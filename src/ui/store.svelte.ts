// App state for the Svelte UI: the live game plus what is on screen (receipt, balance, toast,
// auction countdown). Every input goes through the domain; this file only wires results to
// the screen, sounds, timers and localStorage.
import { applyCodeFix, type CardId, type CodeFixes, cardFromCode, DEEDS } from '../domain/cards'
import { AUCTION_TICK_MS, BALANCE_SCREEN_MS, TOAST_MS } from '../domain/constants'
import {
  createGame,
  type GameState,
  type PlayerIndex,
  type PropertyIndex,
  type Result,
} from '../domain/state'
import * as terminal from '../domain/terminal'
import { t } from '../i18n'
import { clockStep, type KeyId, keyBlock } from './controls'
import { DEFAULT_SETTINGS, restore, type Settings, STORAGE_KEY, serialize } from './persist'
import { outcome, type Receipt, refusalMessage, type Sound } from './present'
import { play } from './sound'

/** Gap between the scan beep and the outcome sound. */
const SOUND_GAP_MS = 110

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

  #timers: Record<'receipt' | 'balance' | 'toast', ReturnType<typeof setTimeout> | undefined> = {
    receipt: undefined,
    balance: undefined,
    toast: undefined,
  }
  #clock: ReturnType<typeof setInterval> | undefined

  constructor() {
    const saved = restore(readStorage())
    this.game = saved.game
    this.fixes = saved.fixes
    this.settings = saved.settings
    if (this.game.pending.kind === 'auction') this.#startClock()
  }

  // ---------- inputs ----------

  scan(id: CardId): void {
    this.#sound('beep')
    this.#apply(terminal.scanCard(this.game, id), SOUND_GAP_MS)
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

  press(key: KeyId): void {
    const block = keyBlock(this.game, key)
    if (block) this.#refuse(refusalMessage(block))
    else if (key !== 'undo') this.#apply(terminal.pressKey(this.game, key))
    else if (this.confirmUndo) this.undo()
    else this.confirmUndo = true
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
    this.#apply(terminal.startGame(this.game))
  }

  newGameSamePlayers(): void {
    this.#apply(terminal.newGameSamePlayers(this.game))
  }

  /** Full reset (behind a confirmation): deed edits and code fixes are kept. */
  reset(): void {
    this.#stopClock()
    this.#clearScreen()
    this.game = createGame(this.game.deeds)
    this.#save()
  }

  // ---------- settings ----------

  setSettings(patch: Partial<Settings>): void {
    this.settings = { ...this.settings, ...patch }
    this.#save()
  }

  /** field 0 is the price, 1..5 the rent of that level. Refuses anything but a positive integer. */
  setDeed(property: PropertyIndex, field: number, value: number): boolean {
    if (!Number.isInteger(value) || value <= 0 || value > 99_999) return false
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
    if (onScreen) this.scan(id)
    this.#showToast(t('settings.fixDone'))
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

  #apply(result: Result, soundDelay = 0): void {
    const out = outcome(result)
    if (out.sound) this.#sound(out.sound, soundDelay)
    if (out.toast) this.#showToast(out.toast)
    if (result.events[0]?.type === 'refused') return
    this.confirmUndo = false
    this.game = result.state
    this.#save()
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
  }

  #sound(sound: Sound, delay = 0): void {
    if (!this.settings.sound) return
    if (delay > 0) setTimeout(() => play(sound), delay)
    else play(sound)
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
