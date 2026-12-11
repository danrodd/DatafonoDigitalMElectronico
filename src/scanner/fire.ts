// Fire rule: one card shown to the camera = one action.
// A code fires when it is read in 2 consecutive frames and it is not the code that fired last.
// After 4 frames without any code the card counts as gone and may fire again.

export const FRAMES_TO_FIRE = 2
export const MISSES_TO_RESET = 4

export type FireState = {
  /** Code read in the previous frame that had one. */
  readonly last: string | null
  /** How many consecutive frames read `last`. */
  readonly streak: number
  /** Consecutive frames without a code. */
  readonly misses: number
  /** Last code that fired, blocked until the card leaves the view. */
  readonly fired: string | null
}

export const FIRE_IDLE: FireState = { last: null, streak: 0, misses: 0, fired: null }

export function fireStep(
  state: FireState,
  code: string | null,
): { state: FireState; fired: string | null } {
  if (code === null) {
    const misses = state.misses + 1
    if (misses >= MISSES_TO_RESET) return { state: { ...FIRE_IDLE, misses }, fired: null }
    return { state: { ...state, misses }, fired: null }
  }
  const streak = code === state.last ? state.streak + 1 : 1
  const fires = streak === FRAMES_TO_FIRE && code !== state.fired
  return {
    state: { last: code, streak, misses: 0, fired: fires ? code : state.fired },
    fired: fires ? code : null,
  }
}
