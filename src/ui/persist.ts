// Live game, code fixes and settings in localStorage (PRD §4.18).
// Anything unreadable or from another version starts fresh instead of crashing the app.
import type { Facing } from '../camera/camera'
import { ALL_CARDS, type CardId, type CodeFixes, DEEDS, EVENTS } from '../domain/cards'
import { PLAYER_COUNT, START_MONEY } from '../domain/constants'
import { createGame, type GameState } from '../domain/state'
import { isLocale, type Locale } from '../i18n/locale'

export const STORAGE_KEY = 'monopoly-terminal'
const VERSION = 1

/** Largest start money accepted in Settings. */
export const START_MONEY_MAX = 99_999

/**
 * `language: null` follows the phone language; `startMoney` is what each player gets when a game
 * starts. Saves from before either existed read as the default.
 */
export type Settings = {
  sound: boolean
  camera: boolean
  facing: Facing
  language: Locale | null
  startMoney: number
}
export const DEFAULT_SETTINGS: Settings = {
  sound: true,
  camera: false,
  facing: 'environment',
  language: null,
  startMoney: START_MONEY,
}

export const isStartMoney = (x: unknown): x is number =>
  Number.isInteger(x) && (x as number) > 0 && (x as number) <= START_MONEY_MAX

export type Saved = { game: GameState; fixes: CodeFixes; settings: Settings }

export function serialize(saved: Saved): string {
  return JSON.stringify({ version: VERSION, ...saved })
}

export function restore(raw: string | null): Saved {
  const data = parse(raw)
  const ok = isObject(data) && data.version === VERSION
  return {
    game: ok && isGame(data.game) ? data.game : createGame(),
    fixes: ok && isFixes(data.fixes) ? data.fixes : {},
    settings: readSettings(ok ? data.settings : null),
  }
}

function parse(raw: string | null): unknown {
  try {
    return raw === null ? null : JSON.parse(raw)
  } catch {
    return null
  }
}

type Obj = Record<string, unknown>
const isObject = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x)
const isInt = (x: unknown): x is number => Number.isInteger(x)
const isBool = (x: unknown): x is boolean => typeof x === 'boolean'
const isArrayOf = (x: unknown, length: number, item: (y: unknown) => boolean) =>
  Array.isArray(x) && x.length === length && x.every(item)

const PHASES = ['setup', 'play', 'over']

const isIndex = (x: unknown, length: number): x is number => isInt(x) && x >= 0 && x < length
const isPlayerIndex = (x: unknown) => isIndex(x, PLAYER_COUNT)
const isPlayerOrNull = (x: unknown) => x === null || isPlayerIndex(x)
const isPropertyIndex = (x: unknown) => isIndex(x, DEEDS.length)
const isEventIndex = (x: unknown) => isIndex(x, EVENTS.length)
const isAmount = (x: unknown) => isInt(x) && x >= 0
const isIndexList = (x: unknown, valid: (y: unknown) => boolean) =>
  Array.isArray(x) && x.every(valid)

/** Required fields of each pending kind, with the ranges the UI and the engine index into. */
const PENDING: Record<string, (p: Obj) => boolean> = {
  idle: () => true,
  go: () => true,
  location: () => true,
  property: (p) => isPropertyIndex(p.property),
  jailExit: (p) => isPlayerOrNull(p.player),
  moveDeed: (p) => isPlayerOrNull(p.player),
  moveProperty: (p) => isPlayerOrNull(p.player) && isPropertyIndex(p.property),
  auction: (p) => isPropertyIndex(p.property) && isAmount(p.bid),
  auctionWon: (p) => isPropertyIndex(p.property) && isAmount(p.bid),
  event: (p) =>
    isEventIndex(p.event) &&
    EVENTS.includes(p.type as (typeof EVENTS)[number]) &&
    isIndexList(p.picked, isPropertyIndex),
}

const isPending = (p: unknown) =>
  isObject(p) && Object.hasOwn(PENDING, p.kind as string) && PENDING[p.kind as string](p)

const REASONS: Record<string, (r: Obj) => boolean> = {
  rent: (r) => isPropertyIndex(r.property) && isBool(r.marathon),
  jailExit: () => true,
  perProperty: (r) => isEventIndex(r.event) && isAmount(r.count),
}

const isReason = (r: unknown) =>
  isObject(r) && Object.hasOwn(REASONS, r.kind as string) && REASONS[r.kind as string](r)

const isDebt = (d: unknown) =>
  isObject(d) &&
  isPlayerIndex(d.debtor) &&
  isPlayerOrNull(d.creditor) &&
  isAmount(d.remaining) &&
  isReason(d.reason) &&
  isIndexList(d.surrendered, isPropertyIndex)

const isPlayer = (p: unknown) =>
  isObject(p) &&
  isBool(p.joined) &&
  isInt(p.cash) &&
  isBool(p.inJail) &&
  isInt(p.jailTries) &&
  isBool(p.bankrupt)

const isDeed = (d: unknown) =>
  isObject(d) && typeof d.group === 'string' && isInt(d.price) && isArrayOf(d.rents, 5, isInt)

const isProperty = (p: unknown) => isObject(p) && isPlayerOrNull(p.owner) && isInt(p.level)

const isUndo = (u: unknown) =>
  isObject(u) &&
  isObject(u.action) &&
  typeof u.action.type === 'string' &&
  isArrayOf(u.players, PLAYER_COUNT, isPlayer) &&
  isArrayOf(u.properties, DEEDS.length, isProperty) &&
  Array.isArray(u.bonusGiven) &&
  isInt(u.marathon)

/** Shape check of the parts the UI and the engine index into; deeper data is trusted. */
function isGame(g: unknown): g is GameState {
  return (
    isObject(g) &&
    PHASES.includes(g.phase as string) &&
    isArrayOf(g.players, PLAYER_COUNT, isPlayer) &&
    isArrayOf(g.deeds, DEEDS.length, isDeed) &&
    isArrayOf(g.properties, DEEDS.length, isProperty) &&
    Array.isArray(g.bonusGiven) &&
    isInt(g.marathon) &&
    Array.isArray(g.queue) &&
    (g.debt === null || isDebt(g.debt)) &&
    (g.undo === null || isUndo(g.undo)) &&
    isPending(g.pending) &&
    Array.isArray(g.ranking) &&
    Array.isArray(g.log)
  )
}

function isFixes(f: unknown): f is CodeFixes {
  return (
    isObject(f) &&
    Object.entries(f).every(
      ([code, id]) => /^[.LR]{5}$/.test(code) && ALL_CARDS.includes(id as CardId),
    )
  )
}

function readSettings(s: unknown): Settings {
  const o = isObject(s) ? s : {}
  return {
    sound: isBool(o.sound) ? o.sound : DEFAULT_SETTINGS.sound,
    camera: isBool(o.camera) ? o.camera : DEFAULT_SETTINGS.camera,
    facing: o.facing === 'user' || o.facing === 'environment' ? o.facing : DEFAULT_SETTINGS.facing,
    language: isLocale(o.language) ? o.language : DEFAULT_SETTINGS.language,
    startMoney: isStartMoney(o.startMoney) ? o.startMoney : DEFAULT_SETTINGS.startMoney,
  }
}
