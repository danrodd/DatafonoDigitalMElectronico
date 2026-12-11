// Card catalog: bar codes (Appendix A), deeds (Appendix B) and events (Appendix C).
// Players, properties and events are referred to by zero-based index:
// Bank card B1 = player 0, deed P1 = property 0, event E1 = event 0.

export type CardId = `${'B' | 'P' | 'E'}${number}`

export type Card =
  | { kind: 'bank'; player: number }
  | { kind: 'deed'; property: number }
  | { kind: 'event'; event: number }

export type Group =
  | 'brown'
  | 'lightBlue'
  | 'pink'
  | 'orange'
  | 'red'
  | 'yellow'
  | 'green'
  | 'darkBlue'

export type Deed = {
  group: Group
  price: number
  rents: [number, number, number, number, number]
}

export type EventType =
  | 'both'
  | 'move'
  | 'swap'
  | 'groupUp'
  | 'groupDown'
  | 'sideUp'
  | 'sideDown'
  | 'partyUp'
  | 'max'
  | 'min'
  | 'perProp'
  | 'jail'
  | 'marathon'
  | 'none'

/** Code -> card. Codes are 5 slots left to right; '.' empty, L/R bar position. */
export const CARD_CODES: Readonly<Record<string, CardId>> = {
  '..R.R': 'B1',
  '..L.L': 'B2',
  '..RR.': 'B3',
  '..LRR': 'B4',
  '.RR..': 'P1',
  '.RL.R': 'P2',
  '.RR.L': 'P3',
  '.RLR.': 'P4',
  '.RRRR': 'P5',
  '.RLRL': 'P6',
  '.RRL.': 'P7',
  '.RLLR': 'P8',
  '.RRLL': 'P9',
  '.LL..': 'P10',
  '.LR.R': 'P11',
  '.LL.L': 'P12',
  '.LRR.': 'P13',
  '.LLRR': 'P14',
  '.LRRL': 'P15',
  '.LLL.': 'P16',
  '.LRLR': 'P17',
  '.LLLL': 'P18',
  'R.R..': 'P19',
  'R.L.R': 'P20',
  'R.R.L': 'P21',
  'R.LR.': 'P22',
  'L.LLL': 'E1',
  'L.RR.': 'E2',
  'L.RLR': 'E3',
  RLLRL: 'E4',
  'LRR..': 'E5',
  LRLRL: 'E6',
  RLLLR: 'E7',
  'RLR..': 'E8',
  'LRL.R': 'E9',
  'LRLR.': 'E10',
  'L.LL.': 'E11',
  'LRR.L': 'E12',
  LRRRR: 'E13',
  'L.L..': 'E14',
  'L.L.L': 'E15',
  'RLR.L': 'E16',
  'RLRL.': 'E17',
  'L.RRL': 'E18',
  'RLLR.': 'E19',
  'RLL.R': 'E20',
  'L.LRR': 'E21',
  RLRRR: 'E22',
  RLRLL: 'E23',
}

export const ALL_CARDS: readonly CardId[] = Object.values(CARD_CODES)

/** Overrides of the base code table, persisted by the app (event code correction). */
export type CodeFixes = Record<string, CardId>

export function cardFromCode(code: string, fixes: CodeFixes = {}): CardId | null {
  if (Object.hasOwn(fixes, code)) return fixes[code]
  return Object.hasOwn(CARD_CODES, code) ? CARD_CODES[code] : null
}

/** The scanned code belongs to `eventId`: swap it with the code that currently maps there. */
export function applyCodeFix(fixes: CodeFixes, code: string, eventId: CardId): CodeFixes {
  const oldId = cardFromCode(code, fixes)
  if (!oldId?.startsWith('E') || !eventId.startsWith('E') || !ALL_CARDS.includes(eventId)) {
    return fixes
  }
  const table: Record<string, CardId> = { ...CARD_CODES, ...fixes }
  const other = Object.keys(table).find((c) => table[c] === eventId)
  const next = { ...fixes, [code]: eventId }
  if (other !== undefined && other !== code) next[other] = oldId
  return next
}

export function parseCard(id: CardId): Card {
  const index = Number(id.slice(1)) - 1
  if (id[0] === 'B') return { kind: 'bank', player: index }
  if (id[0] === 'P') return { kind: 'deed', property: index }
  return { kind: 'event', event: index }
}

/** Default deed table (prototype values). Board order. */
export const DEEDS: readonly Deed[] = [
  { group: 'brown', price: 60, rents: [70, 130, 220, 370, 750] },
  { group: 'brown', price: 60, rents: [70, 130, 220, 370, 750] },
  { group: 'lightBlue', price: 100, rents: [80, 140, 240, 410, 800] },
  { group: 'lightBlue', price: 100, rents: [80, 140, 240, 410, 800] },
  { group: 'lightBlue', price: 120, rents: [100, 160, 260, 440, 860] },
  { group: 'pink', price: 140, rents: [110, 180, 290, 460, 900] },
  { group: 'pink', price: 140, rents: [110, 180, 290, 460, 900] },
  { group: 'pink', price: 160, rents: [130, 200, 310, 490, 980] },
  { group: 'orange', price: 180, rents: [140, 210, 330, 520, 1000] },
  { group: 'orange', price: 180, rents: [140, 210, 330, 520, 1000] },
  { group: 'orange', price: 200, rents: [160, 230, 350, 550, 1100] },
  { group: 'red', price: 220, rents: [170, 250, 380, 580, 1160] },
  { group: 'red', price: 220, rents: [170, 250, 380, 580, 1160] },
  { group: 'red', price: 240, rents: [190, 270, 400, 610, 1200] },
  { group: 'yellow', price: 260, rents: [200, 280, 420, 640, 1300] },
  { group: 'yellow', price: 260, rents: [200, 280, 420, 640, 1300] },
  { group: 'yellow', price: 280, rents: [220, 300, 440, 670, 1340] },
  { group: 'green', price: 300, rents: [230, 320, 460, 700, 1400] },
  { group: 'green', price: 300, rents: [230, 320, 460, 700, 1400] },
  { group: 'green', price: 320, rents: [250, 340, 480, 730, 1440] },
  { group: 'darkBlue', price: 350, rents: [270, 360, 510, 740, 1500] },
  { group: 'darkBlue', price: 400, rents: [300, 400, 560, 810, 1600] },
]

const PROPERTY_COUNT = DEEDS.length

/** First and last property index of each board side. */
const SIDES: readonly [number, number][] = [
  [0, 4],
  [5, 10],
  [11, 16],
  [17, 21],
]

const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, k) => from + k)

/** All properties in the colour group of `property` (groups are fixed; prices and rents are editable). */
export function groupMembers(property: number): number[] {
  const group = DEEDS[property].group
  return range(0, PROPERTY_COUNT - 1).filter((k) => DEEDS[k].group === group)
}

export function sideMembers(property: number): number[] {
  const side = SIDES.find(([from, to]) => property >= from && property <= to)
  return side ? range(side[0], side[1]) : []
}

export function neighbours(property: number): [number, number] {
  return [(property + PROPERTY_COUNT - 1) % PROPERTY_COUNT, (property + 1) % PROPERTY_COUNT]
}

/** Event card types, E1..E23 (prototype order; may be corrected per edition with code fixes). */
export const EVENTS: readonly EventType[] = [
  'both',
  'move',
  'swap',
  'groupUp',
  'both',
  'groupUp',
  'partyUp',
  'max',
  'perProp',
  'none',
  'swap',
  'jail',
  'groupDown',
  'sideDown',
  'marathon',
  'min',
  'partyUp',
  'move',
  'min',
  'min',
  'move',
  'groupUp',
  'sideUp',
]
