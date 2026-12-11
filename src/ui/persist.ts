// Live game, code fixes and settings in localStorage (PRD §4.18).
// Anything unreadable or from another version starts fresh instead of crashing the app.
import type { Facing } from '../camera/camera'
import { ALL_CARDS, type CardId, type CodeFixes, DEEDS } from '../domain/cards'
import { PLAYER_COUNT } from '../domain/constants'
import { createGame, type GameState } from '../domain/state'

export const STORAGE_KEY = 'monopoly-terminal'
const VERSION = 1

export type Settings = { sound: boolean; camera: boolean; facing: Facing }
export const DEFAULT_SETTINGS: Settings = { sound: true, camera: false, facing: 'environment' }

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
const PENDING = [
  'idle',
  'property',
  'go',
  'jailExit',
  'location',
  'moveDeed',
  'moveProperty',
  'auction',
  'auctionWon',
  'event',
]

const isPlayer = (p: unknown) =>
  isObject(p) &&
  isBool(p.joined) &&
  isInt(p.cash) &&
  isBool(p.inJail) &&
  isInt(p.jailTries) &&
  isBool(p.bankrupt)

const isDeed = (d: unknown) =>
  isObject(d) && typeof d.group === 'string' && isInt(d.price) && isArrayOf(d.rents, 5, isInt)

const isProperty = (p: unknown) =>
  isObject(p) &&
  (p.owner === null || (isInt(p.owner) && p.owner >= 0 && p.owner < PLAYER_COUNT)) &&
  isInt(p.level)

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
    (g.debt === null || isObject(g.debt)) &&
    (g.undo === null || isObject(g.undo)) &&
    isObject(g.pending) &&
    PENDING.includes(g.pending.kind as string) &&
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
  }
}
