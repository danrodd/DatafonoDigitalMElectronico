// Card bar-code decoder (how-it-works §2, PRD §4.17): frame in, 5-character code or null out.
// A wrong read is worse than no read, so every step rejects when in doubt.
import {
  BAR_HEIGHT,
  BAR_SLOTS,
  BAR_WIDTH,
  barLeft,
  MARKER_WIDTH,
  type Side,
  SLOT_PITCH,
} from './geometry'
import { type Frame, type Plane, rotatePlane, toPlane, turnPlane } from './image'

/** Tells whether a code belongs to a known card (the card table plus any saved fixes). */
export type IsKnownCode = (code: string) => boolean

// Step 1: threshold moved towards the ink side of Otsu's level.
const DARK_BIAS = 0.7
// Second pass for worn ink: this share of the way from Otsu's level to the paper.
const WORN_BIAS = 0.5
// Step 2: bar candidates.
const MIN_BAR_HEIGHT = 12
const MIN_BAR_WIDTH = 3
const MIN_BAR_ASPECT = 1.3
const MIN_BAR_FILL = 0.5
/** Smaller blobs can be neither a bar (fill > 0.5 of at least 3 x 12) nor a lean sample. */
const MIN_BLOB_PIXELS = Math.min(MIN_BAR_FILL * MIN_BAR_WIDTH * MIN_BAR_HEIGHT, 40)
// Step 3: marker and its neighbours.
const MARKER_ASPECT = [0.3, 0.75] as const
const NEIGHBOUR_HEIGHT = 0.22
const NEIGHBOUR_CENTRE = 0.15
const NEIGHBOUR_REACH = 3.4
const SINGLE_WIDTH = [0.4, 0.85] as const
const DOUBLE_WIDTH = [1.1, 1.7] as const
const DOUBLE_FILL = 0.8
// Step 4: orientation band at each end of the marker.
const TAB_BAND = 0.12
// Step 6: scale guesses and fit tolerances.
const SCALE_GUESSES = [1, 0.9, 0.8, 0.7, 1.12, 1.25, 1.4]
const WIDTH_GUESS_DIFF = 0.08
const FIT_SCALE = 0.12
const FIT_ERROR = 0.022
// Step 8: zone verification.
const ZONE_DARK = 0.6
const ZONE_LIGHT = 0.25
// Step 9: paper check.
const PAPER_MIN = 0.65
const PAPER_PERCENTILE = 0.8
const PAPER_TINT = 25
// Step 11: skew retries.
const MIN_LEAN = 1.5
const LEAN_RETRIES = [0, 3, -3]
const MIN_LEAN_PIXELS = 40
const MIN_ELONGATION = 5

/** Zones across one slot, relative to its left position: L only, shared by L and R, R only. */
const ZONES: readonly (readonly [number, number])[] = [
  [0.015, 0.055],
  [0.085, 0.095],
  [0.125, 0.165],
]
/** Zone pattern (dark or not) for an empty slot, an L bar and an R bar. */
const ZONE_INK: Readonly<Record<string, readonly boolean[]>> = {
  '.': [false, false, false],
  L: [true, true, false],
  R: [false, true, true],
}
/** White card margin that must show beyond both ends of the code. */
const MARGINS: readonly (readonly [number, number])[] = [
  [barLeft(-2, 'L') - 0.04, barLeft(-2, 'L') - 0.012],
  [barLeft(2, 'L') + 0.192, barLeft(2, 'L') + 0.22],
]

type Blob = {
  id: number
  x0: number
  x1: number
  y0: number
  y1: number
  w: number
  h: number
  n: number
  fill: number
  /** Second moments, for the lean of long thin blobs. */
  vxx: number
  vyy: number
  vxy: number
}

type Binary = { plane: Plane; dark: Uint8Array; labels: Int32Array; blobs: Blob[] }

type Read = { kind: 'code'; code: string } | { kind: 'ambiguous' } | { kind: 'none'; lean: number }

/**
 * Reads the card code in `frame` (RGBA, e.g. canvas ImageData). Returns the 5-character code,
 * or null when there is no card or anything about the read is doubtful.
 */
export function decode(frame: Frame, isKnown: IsKnownCode): string | null {
  if (frame.width < 1 || frame.height < 1 || frame.data.length < frame.width * frame.height * 4) {
    return null
  }
  const plane = toPlane(frame)
  let read = readStraightened(plane, isKnown)
  if (read.kind === 'none') read = readStraightened(turnPlane(plane), isKnown)
  return read.kind === 'code' ? read.code : null
}

/** Step 11: read as is; if nothing is found, straighten by the bars' lean and retry. */
function readStraightened(plane: Plane, isKnown: IsKnownCode): Read {
  const read = readPlane(plane, isKnown)
  if (read.kind !== 'none' || Math.abs(read.lean) < MIN_LEAN) return read
  for (const extra of LEAN_RETRIES) {
    const retry = readPlane(rotatePlane(plane, read.lean + extra), isKnown)
    if (retry.kind !== 'none') return retry
  }
  return { kind: 'none', lean: 0 }
}

/**
 * Reads at the dark-biased level first. Worn ink (specks, faded halves of bars) can be lighter
 * than that level, so when nothing is read the plane is read again at a lighter level, with the
 * same checks. The lean comes from the first pass.
 */
function readPlane(plane: Plane, isKnown: IsKnownCode): Read {
  const levels = thresholdLevels(plane.gray)
  const first = binarize(plane, levels.ink)
  const read = readBinary(first, isKnown)
  if (read) return read
  const worn = levels.worn > levels.ink ? readBinary(binarize(plane, levels.worn), isKnown) : null
  return worn ?? { kind: 'none', lean: measureLean(first.blobs) }
}

function readBinary(bin: Binary, isKnown: IsKnownCode): Read | null {
  const candidates = bin.blobs.filter(
    (b) =>
      b.h >= MIN_BAR_HEIGHT &&
      b.h > MIN_BAR_ASPECT * b.w &&
      b.fill > MIN_BAR_FILL &&
      b.w >= MIN_BAR_WIDTH,
  )
  const codes = new Set<string>()
  for (const marker of candidates) {
    const code = readAtMarker(bin, marker, candidates, isKnown)
    if (code) codes.add(code)
  }
  // Step 10: one answer only. Two cards, or one card read two ways, means "don't guess".
  if (codes.size > 1) return { kind: 'ambiguous' }
  if (codes.size === 1) return { kind: 'code', code: [...codes][0] }
  return null
}

/** Steps 3–10 around one marker candidate. */
function readAtMarker(
  bin: Binary,
  marker: Blob,
  candidates: Blob[],
  isKnown: IsKnownCode,
): string | null {
  const aspect = marker.w / marker.h
  if (aspect < MARKER_ASPECT[0] || aspect > MARKER_ASPECT[1]) return null

  // Step 3: neighbours on the same line; each must be one bar or two touching bars.
  const centreX = (marker.x0 + marker.x1) / 2
  const centreY = (marker.y0 + marker.y1) / 2
  const near = candidates.filter(
    (c) =>
      c !== marker &&
      Math.abs(c.h - marker.h) < NEIGHBOUR_HEIGHT * marker.h &&
      Math.abs((c.y0 + c.y1) / 2 - centreY) < NEIGHBOUR_CENTRE * marker.h &&
      Math.abs((c.x0 + c.x1) / 2 - centreX) < NEIGHBOUR_REACH * marker.w,
  )
  const singles = near.filter(
    (c) => c.w > SINGLE_WIDTH[0] * marker.w && c.w < SINGLE_WIDTH[1] * marker.w,
  )
  const doubles = near.filter(
    (c) =>
      c.fill > DOUBLE_FILL && c.w >= DOUBLE_WIDTH[0] * marker.w && c.w < DOUBLE_WIDTH[1] * marker.w,
  )
  if (singles.length + doubles.length !== near.length) return null

  // Step 4: the tab end is dark across the marker's whole width.
  const band = Math.max(2, Math.round(marker.h * TAB_BAND))
  const topInk = countInk(bin, marker, marker.y0, marker.y0 + band)
  const bottomInk = countInk(bin, marker, marker.y1 - band, marker.y1)
  const flip = bottomInk > topInk

  // Step 5: horizontal extent of the marker's bar part, away from the tab.
  const part = flip ? [0.1, 0.55] : [0.45, 0.9]
  const extent = inkExtent(
    bin,
    marker,
    marker.y0 + Math.round(marker.h * part[0]),
    marker.y0 + Math.round(marker.h * part[1]),
  )
  if (!extent) return null

  // From here on x is "oriented": mirrored when the card is upside down.
  const orient = (x0: number, x1: number): [number, number] => (flip ? [-x1, -x0] : [x0, x1])
  const [m0, m1] = orient(marker.x0, marker.x1)
  const [b0, b1] = orient(extent[0], extent[1])
  const side: Side = b0 - m0 > m1 - b1 ? 'R' : 'L'
  const markerLeft = barLeft(0, side)

  const splitWidth = (marker.w * BAR_WIDTH) / MARKER_WIDTH
  const lefts = singles.map((c) => orient(c.x0, c.x1)[0])
  for (const c of doubles) {
    const [d0, d1] = orient(c.x0, c.x1)
    lefts.push(d0, d1 - splitWidth)
  }

  // Step 6: strip width from the bar height, with guesses for tilt, plus one from the bar width.
  const fromHeight = marker.h / BAR_HEIGHT
  const fromWidth = (b1 - b0) / BAR_WIDTH
  const guesses = SCALE_GUESSES.map((f) => fromHeight * f)
  if (Math.abs(fromWidth / fromHeight - 1) > WIDTH_GUESS_DIFF) guesses.push(fromWidth)

  const found = new Set<string>()
  for (const guess of guesses) {
    const fit = fitSlots(
      lefts.map((x) => x - b0),
      guess,
      markerLeft,
    )
    if (!fit) continue
    const code = BAR_SLOTS.reduce(
      (acc, slot) => {
        acc[slot + 2] = fit.slots.get(slot) ?? '.'
        return acc
      },
      ['.', '.', side, '.', '.'],
    ).join('')
    // Steps 7–9: the picture must look exactly like this code drawn at this scale.
    const origin = b0 - markerLeft * fit.scale
    if (!verify(bin, marker, code, origin, fit.scale, flip)) continue
    if (!isKnown(code)) continue
    found.add(code)
  }
  return found.size === 1 ? [...found][0] : null
}

/**
 * Snaps every bar (left edge, relative to the marker bar) to the nearest slot position at
 * `scale` pixels per strip width, then refines the scale by least squares.
 */
function fitSlots(
  offsets: number[],
  scale: number,
  markerLeft: number,
): { slots: Map<number, Side>; scale: number } | null {
  const slots = new Map<number, Side>()
  const targets: number[] = []
  for (const px of offsets) {
    const pos = px / scale + markerLeft
    let best = { error: Number.POSITIVE_INFINITY, slot: 0, side: 'L' as Side, at: 0 }
    for (const slot of BAR_SLOTS) {
      for (const side of ['L', 'R'] as const) {
        const at = barLeft(slot, side)
        const error = Math.abs(pos - at)
        if (error < best.error) best = { error, slot, side, at }
      }
    }
    if (slots.has(best.slot)) return null
    slots.set(best.slot, best.side)
    targets.push(best.at - markerLeft)
  }
  let num = 0
  let den = 0
  offsets.forEach((px, i) => {
    num += px * targets[i]
    den += targets[i] * targets[i]
  })
  const fitted = den ? num / den : scale
  if (Math.abs(fitted / scale - 1) > FIT_SCALE) return null
  if (offsets.some((px, i) => Math.abs(px / fitted - targets[i]) > FIT_ERROR)) return null
  return { slots, scale: fitted }
}

/**
 * Steps 7–9: samples, across the middle of the bars, every zone the code says is ink or paper,
 * plus the card margin beyond both ends; paper zones must be as bright and neutral as paper.
 */
function verify(
  bin: Binary,
  marker: Blob,
  code: string,
  origin: number,
  scale: number,
  flip: boolean,
): boolean {
  const { plane, dark } = bin
  const yA = marker.y0 + Math.round(marker.h * 0.3)
  const yB = marker.y0 + Math.round(marker.h * 0.7)
  const yStep = Math.max(1, Math.round((yB - yA) / 6))
  const paper: { brightness: number; tint: number }[] = []

  const sample = (u0: number, u1: number) => {
    let n = 0
    let ink = 0
    let brightness = 0
    let tint = 0
    for (let k = 0; k <= 4; k++) {
      const xo = origin + (u0 + ((u1 - u0) * k) / 4) * scale
      const x = Math.round(flip ? -xo : xo)
      if (x < 0 || x >= plane.width) return null
      for (let y = yA; y <= yB; y += yStep) {
        const i = y * plane.width + x
        if (plane.unseen?.[i]) return null
        n++
        ink += dark[i]
        brightness += plane.gray[i]
        tint += plane.tint[i]
      }
    }
    return { ink: ink / n, brightness: brightness / n, tint: tint / n }
  }

  for (let slot = -2; slot <= 2; slot++) {
    const want = ZONE_INK[code[slot + 2]]
    const x = slot * SLOT_PITCH
    for (let z = 0; z < ZONES.length; z++) {
      const zone = sample(x + ZONES[z][0], x + ZONES[z][1])
      if (!zone) return false
      if (want[z] ? zone.ink < ZONE_DARK : zone.ink > ZONE_LIGHT) return false
      if (!want[z]) paper.push(zone)
    }
  }
  for (const [u0, u1] of MARGINS) {
    const zone = sample(u0, u1)
    if (!zone || zone.ink > ZONE_LIGHT) return false
    paper.push(zone)
  }

  // A finger, shadow or anything else over the strip is lighter than ink but darker, or more
  // coloured, than the card's paper.
  const brightness = paper.map((p) => p.brightness).sort((a, b) => a - b)
  const typical = brightness[Math.floor(brightness.length * PAPER_PERCENTILE)]
  if (brightness[0] < PAPER_MIN * typical) return false
  const tints = paper.map((p) => p.tint).sort((a, b) => a - b)
  const neutral = tints[Math.floor(tints.length / 2)]
  return tints[tints.length - 1] - neutral <= PAPER_TINT
}

/**
 * Step 1: Otsu's level moved towards the mean of the dark side (`ink`), and a lighter level
 * between Otsu's and the mean of the light side (`worn`).
 */
function thresholdLevels(gray: Uint8Array): { ink: number; worn: number } {
  // Everything comes from the histogram: two passes over 256 bins instead of over every pixel.
  const hist = new Float64Array(256)
  for (let i = 0; i < gray.length; i++) hist[gray[i]]++
  const otsu = otsuLevel(hist, gray.length)
  let darkSum = 0
  let darkCount = 0
  let lightSum = 0
  for (let v = 0; v < 256; v++) {
    if (v < otsu) {
      darkSum += v * hist[v]
      darkCount += hist[v]
    } else lightSum += v * hist[v]
  }
  const lightCount = gray.length - darkCount
  const darkMean = darkCount ? darkSum / darkCount : otsu
  const lightMean = lightCount ? lightSum / lightCount : otsu
  return {
    ink: darkMean + DARK_BIAS * (otsu - darkMean),
    worn: otsu + WORN_BIAS * (lightMean - otsu),
  }
}

/** Ink mask (1 = darker than `level`) and its blobs. */
function binarize(plane: Plane, level: number): Binary {
  const { gray, width, height } = plane
  const dark = new Uint8Array(gray.length)
  for (let i = 0; i < gray.length; i++) dark[i] = gray[i] < level ? 1 : 0
  const { labels, blobs } = findBlobs(dark, width, height)
  return { plane, dark, labels, blobs }
}

function otsuLevel(hist: Float64Array, pixels: number): number {
  let total = 0
  for (let i = 0; i < 256; i++) total += i * hist[i]
  let below = 0
  let belowSum = 0
  let best = -1
  let level = 128
  for (let i = 0; i < 256; i++) {
    below += hist[i]
    if (!below) continue
    const above = pixels - below
    if (!above) break
    belowSum += i * hist[i]
    const diff = belowSum / below - (total - belowSum) / above
    const between = below * above * diff * diff
    if (between > best) {
      best = between
      level = i
    }
  }
  return level
}

/** Step 2: 4-connected groups of ink pixels. */
function findBlobs(
  dark: Uint8Array,
  width: number,
  height: number,
): { labels: Int32Array; blobs: Blob[] } {
  const labels = new Int32Array(dark.length)
  const stack = new Int32Array(dark.length)
  const blobs: Blob[] = []
  let nextId = 0
  for (let start = 0; start < dark.length; start++) {
    if (!dark[start] || labels[start]) continue
    const id = ++nextId
    let top = 0
    stack[top++] = start
    labels[start] = id
    let x0 = width
    let x1 = 0
    let y0 = height
    let y1 = 0
    let n = 0
    let sx = 0
    let sy = 0
    let sxx = 0
    let syy = 0
    let sxy = 0
    while (top) {
      const p = stack[--top]
      const x = p % width
      const y = (p - x) / width
      n++
      sx += x
      sy += y
      sxx += x * x
      syy += y * y
      sxy += x * y
      if (x < x0) x0 = x
      if (x > x1) x1 = x
      if (y < y0) y0 = y
      if (y > y1) y1 = y
      // Neighbours inline (no closure per pixel: this loop is the decoder's hot path).
      if (x > 0 && dark[p - 1] && !labels[p - 1]) {
        labels[p - 1] = id
        stack[top++] = p - 1
      }
      if (x < width - 1 && dark[p + 1] && !labels[p + 1]) {
        labels[p + 1] = id
        stack[top++] = p + 1
      }
      if (y > 0 && dark[p - width] && !labels[p - width]) {
        labels[p - width] = id
        stack[top++] = p - width
      }
      if (y < height - 1 && dark[p + width] && !labels[p + width]) {
        labels[p + width] = id
        stack[top++] = p + width
      }
    }
    // Specks keep their label (ids stay unique) but are not listed.
    if (n < MIN_BLOB_PIXELS) continue
    const w = x1 - x0 + 1
    const h = y1 - y0 + 1
    const mx = sx / n
    const my = sy / n
    blobs.push({
      id,
      x0,
      x1: x1 + 1,
      y0,
      y1: y1 + 1,
      w,
      h,
      n,
      fill: n / (w * h),
      vxx: sxx / n - mx * mx,
      vyy: syy / n - my * my,
      vxy: sxy / n - mx * my,
    })
  }
  return { labels, blobs }
}

function countInk(bin: Binary, blob: Blob, y0: number, y1: number): number {
  let count = 0
  for (let y = y0; y < y1; y++) {
    for (let x = blob.x0; x < blob.x1; x++)
      if (bin.labels[y * bin.plane.width + x] === blob.id) count++
  }
  return count
}

function inkExtent(bin: Binary, blob: Blob, y0: number, y1: number): [number, number] | null {
  let lo = blob.x1
  let hi = blob.x0
  for (let y = y0; y < y1; y++) {
    for (let x = blob.x0; x < blob.x1; x++) {
      if (bin.labels[y * bin.plane.width + x] !== blob.id) continue
      if (x < lo) lo = x
      if (x + 1 > hi) hi = x + 1
    }
  }
  return hi > lo ? [lo, hi] : null
}

/**
 * Step 11: median lean of long thin blobs, in degrees clockwise from vertical (0 when there are
 * fewer than two).
 */
function measureLean(blobs: Blob[]): number {
  const leans: number[] = []
  for (const b of blobs) {
    if (b.n < MIN_LEAN_PIXELS) continue
    const trace = b.vxx + b.vyy
    const det = b.vxx * b.vyy - b.vxy * b.vxy
    const major = trace / 2 + Math.sqrt(Math.max(0, (trace * trace) / 4 - det))
    const minor = trace - major
    if (minor <= 0 || major / minor < MIN_ELONGATION) continue
    const axis = (0.5 * Math.atan2(2 * b.vxy, b.vxx - b.vyy) * 180) / Math.PI
    const lean = axis > 0 ? axis - 90 : axis + 90
    if (Math.abs(lean) < 45) leans.push(lean)
  }
  if (leans.length < 2) return 0
  leans.sort((a, b) => a - b)
  return leans[leans.length >> 1]
}
