// Frame preparation for the decoder: pure pixel operations, no browser APIs.

/** RGBA pixels, row by row; structurally compatible with the canvas ImageData. */
export type Frame = {
  readonly width: number
  readonly height: number
  readonly data: Uint8ClampedArray | Uint8Array
}

/** Working image: brightness, colourfulness and pixels the camera never saw. */
export type Plane = {
  readonly width: number
  readonly height: number
  /** Brightness, (77R + 150G + 29B) >> 8. */
  readonly gray: Uint8Array
  /** Colourfulness, max(R,G,B) − min(R,G,B): 0 for white, grey and black. */
  readonly tint: Uint8Array
  /** 1 where the pixel came from outside the original frame (after a rotation). */
  readonly unseen: Uint8Array | null
}

/** Frames wider than this are averaged down first (PRD §4.16). */
export const MAX_WIDTH = 560

/** Converts a frame to a plane, averaging it down to at most `maxWidth` pixels wide. */
export function toPlane(frame: Frame, maxWidth = MAX_WIDTH): Plane {
  const { width, height, data } = frame
  const factor = Math.max(1, width / maxWidth)
  const w = Math.max(1, Math.round(width / factor))
  const h = Math.max(1, Math.round(height / factor))
  const sums = new Float64Array(w * h * 3)
  const counts = new Uint32Array(w * h)
  for (let y = 0; y < height; y++) {
    const row = Math.min(h - 1, Math.floor(y / factor)) * w
    for (let x = 0; x < width; x++) {
      const o = row + Math.min(w - 1, Math.floor(x / factor))
      const i = (y * width + x) * 4
      sums[o * 3] += data[i]
      sums[o * 3 + 1] += data[i + 1]
      sums[o * 3 + 2] += data[i + 2]
      counts[o]++
    }
  }
  const gray = new Uint8Array(w * h)
  const tint = new Uint8Array(w * h)
  for (let o = 0; o < w * h; o++) {
    const n = counts[o] || 1
    const r = sums[o * 3] / n
    const g = sums[o * 3 + 1] / n
    const b = sums[o * 3 + 2] / n
    gray[o] = (77 * r + 150 * g + 29 * b) >> 8
    tint[o] = Math.max(r, g, b) - Math.min(r, g, b)
  }
  return { width: w, height: h, gray, tint, unseen: null }
}

/**
 * Undoes a clockwise tilt of `degrees` around the centre. Corners that come from outside the
 * picture are white (so they never form ink blobs) and flagged as unseen.
 */
export function rotatePlane(plane: Plane, degrees: number): Plane {
  const { width, height } = plane
  const cos = Math.cos((degrees * Math.PI) / 180)
  const sin = Math.sin((degrees * Math.PI) / 180)
  const cx = width / 2
  const cy = height / 2
  const gray = new Uint8Array(width * height).fill(255)
  const tint = new Uint8Array(width * height)
  const unseen = new Uint8Array(width * height).fill(1)
  for (let y = 0; y < height; y++) {
    const dy = y - cy
    for (let x = 0; x < width; x++) {
      const dx = x - cx
      const sx = Math.round(cx + cos * dx - sin * dy)
      const sy = Math.round(cy + sin * dx + cos * dy)
      if (sx < 0 || sx >= width || sy < 0 || sy >= height) continue
      const s = sy * width + sx
      if (plane.unseen?.[s]) continue
      const o = y * width + x
      gray[o] = plane.gray[s]
      tint[o] = plane.tint[s]
      unseen[o] = 0
    }
  }
  return { width, height, gray, tint, unseen }
}

/** The plane turned 90° clockwise. */
export function turnPlane(plane: Plane): Plane {
  const { width, height } = plane
  const turn = (src: Uint8Array): Uint8Array => {
    const out = new Uint8Array(width * height)
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) out[x * height + (height - 1 - y)] = src[y * width + x]
    }
    return out
  }
  return {
    width: height,
    height: width,
    gray: turn(plane.gray),
    tint: turn(plane.tint),
    unseen: plane.unseen && turn(plane.unseen),
  }
}
