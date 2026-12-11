// Short synthesized cues (PRD §4.13) with Web Audio: no audio files.
import type { Sound } from './present'

type Note = { freq: number; at: number; length: number; wave: OscillatorType; gain: number }

const n = (
  freq: number,
  at: number,
  length: number,
  wave: OscillatorType = 'triangle',
  gain = 0.18,
) => ({ freq, at, length, wave, gain }) satisfies Note

const CUES: Record<Sound, Note[]> = {
  beep: [n(1480, 0, 0.06, 'square', 0.07)],
  tick: [n(2100, 0, 0.03, 'square', 0.05)],
  ok: [n(784, 0, 0.08), n(1175, 0.07, 0.12)],
  cash: [n(1047, 0, 0.07), n(1319, 0.06, 0.07), n(1760, 0.12, 0.18, 'sine', 0.2)],
  error: [n(196, 0, 0.14, 'sawtooth', 0.1), n(147, 0.15, 0.2, 'sawtooth', 0.1)],
  fanfare: [
    n(523, 0, 0.14),
    n(659, 0.14, 0.14),
    n(784, 0.28, 0.14),
    n(1047, 0.42, 0.5, 'triangle', 0.22),
    n(784, 0.42, 0.5, 'sine', 0.12),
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
