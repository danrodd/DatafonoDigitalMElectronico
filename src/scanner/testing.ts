// Test helpers (imported only by *.test.ts files): synthetic card frames for the decoder.
import { BAR_HEIGHT, BAR_WIDTH, barLeft, MARKER_WIDTH, type Side } from './geometry'
import type { Frame } from './image'

type Rgb = readonly [number, number, number]

/** Axis-aligned rectangle in strip units (see geometry.ts for the axes). */
export type Rect = { x0: number; x1: number; y0: number; y1: number }

export type Patch = Rect & { rgb: Rgb }

export type RenderOptions = {
  /** Strip width in pixels. */
  stripWidth?: number
  /** Frame size in pixels; defaults to a landscape frame around the card's top. */
  width?: number
  height?: number
  /** Shift of the strip centre from the frame centre, in pixels. */
  offsetX?: number
  offsetY?: number
  /** Clockwise rotation of the card in degrees. */
  rotation?: number
  /** Card shown upside down (adds 180° to the rotation). */
  upsideDown?: boolean
  /** Vertical squash, as seen when the card is tilted towards the camera. */
  squash?: number
  /** Box blur radius in pixels. */
  blur?: number
  /** Uniform noise amplitude (± grey levels). */
  noise?: number
  /** Share of ink worn away as white specks (0..1). */
  wear?: number
  ink?: Rgb
  paper?: Rgb
  background?: Rgb
  /** Things lying over the card, such as a finger. */
  patches?: Patch[]
  seed?: number
}

/** Height of the marker's tab, in strip units. */
const TAB_HEIGHT = 0.07
/** The card's white area around the code. */
const PAPER: Rect = { x0: -0.47, x1: 0.65, y0: -0.08, y1: BAR_HEIGHT + 0.08 }
/** Centre of the code, used as the rotation centre. */
const CENTRE = { x: (barLeft(-2, 'L') + barLeft(2, 'R') + BAR_WIDTH) / 2, y: BAR_HEIGHT / 2 }
const SPECK = 0.008

export const SKIN: Rgb = [215, 160, 125]

/** Ink rectangles that print `code` (5 characters, '.', 'L' or 'R'). */
export function codeBars(code: string): Rect[] {
  const rects: Rect[] = []
  for (let i = 0; i < 5; i++) {
    const slot = i - 2
    const ch = code[i]
    if (ch !== 'L' && ch !== 'R') continue
    const x0 = barLeft(slot, ch as Side)
    rects.push({ x0, x1: x0 + BAR_WIDTH, y0: 0, y1: BAR_HEIGHT })
    if (slot === 0) rects.push({ x0: 0, x1: MARKER_WIDTH, y0: 0, y1: TAB_HEIGHT })
  }
  return rects
}

export function renderCode(code: string, options: RenderOptions = {}): Frame {
  return renderBars(codeBars(code), options)
}

/** Renders ink rectangles on a card lying on a dark cloth. */
export function renderBars(bars: Rect[], options: RenderOptions = {}): Frame {
  const s = options.stripWidth ?? 300
  const width = options.width ?? Math.round(s * 1.4)
  const height = options.height ?? Math.round(s * 0.75)
  const ink = options.ink ?? [35, 35, 40]
  const paper = options.paper ?? [232, 230, 224]
  const background = options.background ?? [58, 44, 92]
  const squash = options.squash ?? 1
  const wear = options.wear ?? 0
  const seed = options.seed ?? 1
  const angle = (((options.rotation ?? 0) + (options.upsideDown ? 180 : 0)) * Math.PI) / 180
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  const cx = width / 2 + (options.offsetX ?? 0)
  const cy = height / 2 + (options.offsetY ?? 0)

  const colourAt = (u: number, v: number): Rgb => {
    for (const p of options.patches ?? []) if (inside(p, u, v)) return p.rgb
    if (!inside(PAPER, u, v)) return background
    if (!bars.some((b) => inside(b, u, v))) return paper
    const worn = wear > 0 && hash(Math.floor(u / SPECK), Math.floor(v / SPECK), seed) < wear
    return worn ? paper : ink
  }

  const rgb = new Float32Array(width * height * 3)
  const sub = 2
  for (let py = 0; py < height; py++) {
    for (let px = 0; px < width; px++) {
      let r = 0
      let g = 0
      let b = 0
      for (let sy = 0; sy < sub; sy++) {
        for (let sx = 0; sx < sub; sx++) {
          const dx = px + (sx + 0.5) / sub - cx
          const dy = py + (sy + 0.5) / sub - cy
          // undo the rotation, then the squash
          const u = CENTRE.x + (cos * dx + sin * dy) / s
          const v = CENTRE.y + (-sin * dx + cos * dy) / squash / s
          const c = colourAt(u, v)
          r += c[0]
          g += c[1]
          b += c[2]
        }
      }
      const o = (py * width + px) * 3
      const n = sub * sub
      rgb[o] = r / n
      rgb[o + 1] = g / n
      rgb[o + 2] = b / n
    }
  }

  const blurred = options.blur ? boxBlur(rgb, width, height, options.blur) : rgb
  const random = prng(seed)
  const noise = options.noise ?? 0
  const data = new Uint8ClampedArray(width * height * 4)
  for (let i = 0; i < width * height; i++) {
    const n = noise ? (random() * 2 - 1) * noise : 0
    data[i * 4] = blurred[i * 3] + n
    data[i * 4 + 1] = blurred[i * 3 + 1] + n
    data[i * 4 + 2] = blurred[i * 3 + 2] + n
    data[i * 4 + 3] = 255
  }
  return { width, height, data }
}

/** The same frame turned 180°. */
export function rotate180(frame: Frame): Frame {
  const n = frame.width * frame.height
  const data = new Uint8ClampedArray(n * 4)
  for (let i = 0; i < n; i++) {
    const j = (n - 1 - i) * 4
    data.set(frame.data.subarray(i * 4, i * 4 + 4), j)
  }
  return { width: frame.width, height: frame.height, data }
}

/** Two frames of the same width, one above the other. */
export function stack(top: Frame, bottom: Frame): Frame {
  const data = new Uint8ClampedArray((top.height + bottom.height) * top.width * 4)
  data.set(top.data)
  data.set(bottom.data, top.data.length)
  return { width: top.width, height: top.height + bottom.height, data }
}

/** A rectangular part of a frame. */
export function crop(frame: Frame, x: number, y: number, width: number, height: number): Frame {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let row = 0; row < height; row++) {
    const start = ((y + row) * frame.width + x) * 4
    data.set(frame.data.subarray(start, start + width * 4), row * width * 4)
  }
  return { width, height, data }
}

function inside(r: Rect, u: number, v: number): boolean {
  return u >= r.x0 && u < r.x1 && v >= r.y0 && v < r.y1
}

function hash(x: number, y: number, seed: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 2246822519)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

function prng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function boxBlur(src: Float32Array, w: number, h: number, r: number): Float32Array {
  const pass = (input: Float32Array, horizontal: boolean): Float32Array => {
    const out = new Float32Array(input.length)
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        for (let c = 0; c < 3; c++) {
          let sum = 0
          let n = 0
          for (let k = -r; k <= r; k++) {
            const xx = horizontal ? x + k : x
            const yy = horizontal ? y : y + k
            if (xx < 0 || xx >= w || yy < 0 || yy >= h) continue
            sum += input[(yy * w + xx) * 3 + c]
            n++
          }
          out[(y * w + x) * 3 + c] = sum / n
        }
      }
    }
    return out
  }
  return pass(pass(src, true), false)
}
