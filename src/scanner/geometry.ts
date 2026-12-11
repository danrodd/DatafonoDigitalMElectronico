// Printed geometry of the card bar code (how-it-works §1.2, PRD §4.17 step 7).
// Every measure is a fraction of the strip width. The x origin is the left position of slot 0
// (the marker's slot); y = 0 is the top of the bars, with the marker's tab at the top.

export const SLOT_PITCH = 0.2
export const RIGHT_OFFSET = 0.075
export const BAR_WIDTH = 0.105
export const MARKER_WIDTH = 0.18
export const BAR_HEIGHT = 0.38

/** Slots that hold an ordinary bar (slot 0 is the marker). */
export const BAR_SLOTS = [-2, -1, 1, 2] as const

export type Side = 'L' | 'R'

/** Left edge of a bar in slot `slot` on side `side`. */
export function barLeft(slot: number, side: Side): number {
  return slot * SLOT_PITCH + (side === 'R' ? RIGHT_OFFSET : 0)
}
