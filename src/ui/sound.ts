// Short synthesized cues (PRD §4.13) with Web Audio: no audio files.
import type { Sound } from './present'

type Note = { freq: number; at: number; length: number; wave: OscillatorType; gain: number }
type Step = [freq: number, length: number, wave?: OscillatorType, gain?: number]

/** A run of notes, each starting at 90% of the previous one (the approved mockup's synth). */
function seq(...steps: Step[]): Note[] {
  let at = 0
  return steps.map(([freq, length, wave = 'square', gain = 0.08]) => {
    const note = { freq, at, length, wave, gain }
    at += length * 0.9
    return note
  })
}

const CUES: Record<Sound, Note[]> = {
  join: seq([660, 0.09], [880, 0.09], [1320, 0.22, 'triangle', 0.1]),
  beep: seq([1760, 0.07, 'square', 0.06]),
  tick: seq([2100, 0.03, 'square', 0.05]),
  // Key press: a soft plastic click (bright tap over a short low thump), quieter than any cue.
  press: [
    { freq: 1500, at: 0, length: 0.025, wave: 'triangle', gain: 0.05 },
    { freq: 190, at: 0, length: 0.05, wave: 'sine', gain: 0.09 },
  ],
  ok: seq([988, 0.08], [1319, 0.14]),
  cash: seq([1047, 0.06], [1319, 0.06], [1568, 0.06], [2093, 0.2, 'triangle', 0.09]),
  error: seq([220, 0.18, 'sawtooth', 0.07], [180, 0.22, 'sawtooth', 0.07]),
  fanfare: [
    ...seq([523, 0.14], [659, 0.14], [784, 0.14], [1047, 0.5, 'triangle', 0.12]),
    { freq: 784, at: 0.378, length: 0.5, wave: 'sine', gain: 0.07 },
  ],
}

let context: AudioContext | null = null

/**
 * Creates or resumes the audio context. Call it from a user gesture: browsers keep a context
 * created elsewhere (e.g. after a camera scan) suspended. Never throws.
 */
export function unlock(): void {
  try {
    if (typeof AudioContext === 'undefined') return
    context ??= new AudioContext()
    if (context.state === 'suspended') context.resume().catch(() => undefined)
  } catch {
    // No audio device or blocked: the app stays silent.
  }
}

/** Plays a cue now, or skips it while audio is not running (cues are never queued). Never throws. */
export function play(sound: Sound): void {
  const ctx = context
  if (ctx?.state !== 'running') return
  try {
    const start = ctx.currentTime + 0.01
    for (const note of CUES[sound]) {
      const osc = ctx.createOscillator()
      const amp = ctx.createGain()
      osc.type = note.wave
      osc.frequency.value = note.freq
      const t0 = start + note.at
      amp.gain.setValueAtTime(0.0001, t0)
      amp.gain.exponentialRampToValueAtTime(note.gain, t0 + 0.01)
      amp.gain.exponentialRampToValueAtTime(0.0001, t0 + note.length)
      osc.connect(amp).connect(ctx.destination)
      osc.start(t0)
      osc.stop(t0 + note.length + 0.02)
    }
  } catch {
    // Audio failure is never the game's problem.
  }
}
