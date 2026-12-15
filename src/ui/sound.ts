// Sound cues (PRD §4.13) with Web Audio. Game moments use recordings from public/sounds/ when
// they load; every cue also has a synthesized version, used for the UI cues and as the fallback
// while a recording is missing, still loading or broken.
import type { Sound } from './present'

type Wave = OscillatorType | 'noise'
/** One synthesized note. Noise is band-passed around `freq`; `to` glides the pitch or band. */
type Note = {
  freq: number
  at: number
  length: number
  wave: Wave
  gain: number
  to?: number
  q?: number
}
type Step = [freq: number, length: number, wave?: Wave, gain?: number]

/** A run of notes, each starting at 90% of the previous one (the approved mockup's synth). */
function seq(...steps: Step[]): Note[] {
  let at = 0
  return steps.map(([freq, length, wave = 'square', gain = 0.08]) => {
    const note = { freq, at, length, wave, gain }
    at += length * 0.9
    return note
  })
}

/** `count` copies of a note, `every` seconds apart. */
function repeat(count: number, every: number, note: Omit<Note, 'at'>, from = 0): Note[] {
  return Array.from({ length: count }, (_, i) => ({ ...note, at: from + i * every }))
}

/** Synthesized cues. Game cues stay under ~1.1 s so a sequence never drags. */
const SYNTH: Record<Sound, Note[]> = {
  press: [
    { freq: 1500, at: 0, length: 0.025, wave: 'triangle', gain: 0.05 },
    { freq: 190, at: 0, length: 0.05, wave: 'sine', gain: 0.09 },
  ],
  beep: seq([1760, 0.07, 'square', 0.06]),
  tick: seq([2100, 0.03, 'square', 0.05]),
  ok: seq([988, 0.08], [1319, 0.14]),
  error: seq([220, 0.18, 'sawtooth', 0.07], [180, 0.22, 'sawtooth', 0.07]),
  fanfare: [
    ...seq([523, 0.14], [659, 0.14], [784, 0.14], [1047, 0.5, 'triangle', 0.12]),
    { freq: 784, at: 0.378, length: 0.5, wave: 'sine', gain: 0.07 },
  ],
  // Car horn: two blasts of a detuned major third.
  car: [
    ...repeat(2, 0.26, { freq: 370, length: 0.2, wave: 'square', gain: 0.06 }),
    ...repeat(2, 0.26, { freq: 466, length: 0.2, wave: 'square', gain: 0.05 }),
  ],
  // Helicopter: low noise chopped by the rotor.
  helicopter: repeat(13, 0.075, { freq: 260, length: 0.06, wave: 'noise', gain: 0.5, q: 1.2 }),
  // Yacht: one long, low horn.
  yacht: [
    { freq: 110, at: 0, length: 0.95, wave: 'sawtooth', gain: 0.07 },
    { freq: 165, at: 0, length: 0.95, wave: 'sawtooth', gain: 0.04 },
  ],
  // Plane: a jet rising and passing.
  plane: [{ freq: 300, to: 1400, at: 0, length: 1, wave: 'noise', gain: 0.5, q: 2 }],
  // Cash in: a bill counter running, then a bell.
  cashIn: [
    ...repeat(8, 0.045, { freq: 3200, length: 0.03, wave: 'noise', gain: 0.35, q: 3 }),
    { freq: 2093, at: 0.38, length: 0.3, wave: 'triangle', gain: 0.08 },
  ],
  // Money out: register keys, then "ka-ching".
  pay: [
    ...repeat(2, 0.07, { freq: 2600, length: 0.03, wave: 'noise', gain: 0.35, q: 4 }),
    { freq: 1568, at: 0.16, length: 0.12, wave: 'triangle', gain: 0.09 },
    { freq: 2093, at: 0.24, length: 0.35, wave: 'triangle', gain: 0.09 },
  ],
  // Go: arrival chime.
  go: seq([523, 0.1], [659, 0.1], [784, 0.1], [1047, 0.4, 'triangle', 0.1]),
  // Jail: chains rattling.
  jail: [0, 0.09, 0.15, 0.27, 0.34, 0.46].map((at, i) => ({
    freq: 2400 + (i % 3) * 700,
    at,
    length: 0.07,
    wave: 'noise' as const,
    gain: 0.45,
    q: 6,
  })),
  // Gate: a creak, then the latch.
  gate: [
    { freq: 320, to: 170, at: 0, length: 0.55, wave: 'sawtooth', gain: 0.04 },
    { freq: 1800, at: 0.6, length: 0.12, wave: 'noise', gain: 0.5, q: 5 },
  ],
  // Build: three hammer knocks on a new house level.
  build: [
    ...repeat(3, 0.3, { freq: 180, length: 0.08, wave: 'noise', gain: 0.6, q: 2 }),
    { freq: 1319, at: 0.95, length: 0.25, wave: 'triangle', gain: 0.08 },
  ],
  // Event card turning over.
  event: [
    { freq: 1500, to: 600, at: 0, length: 0.15, wave: 'noise', gain: 0.4, q: 1.5 },
    { freq: 988, at: 0.25, length: 0.3, wave: 'triangle', gain: 0.07 },
  ],
  // Cards shuffled (properties swapping hands).
  swap: repeat(10, 0.06, { freq: 2400, length: 0.04, wave: 'noise', gain: 0.35, q: 2 }),
  // Rent going up / down: a rising or falling run.
  rentUp: seq(
    [523, 0.1, 'triangle', 0.09],
    [659, 0.1, 'triangle', 0.09],
    [784, 0.1, 'triangle', 0.09],
    [1047, 0.35, 'triangle', 0.1],
  ),
  rentDown: seq(
    [1047, 0.1, 'triangle', 0.09],
    [784, 0.1, 'triangle', 0.09],
    [659, 0.1, 'triangle', 0.09],
    [523, 0.4, 'sawtooth', 0.05],
  ),
  // Location: something passing by (Doppler whoosh).
  location: [
    { freq: 250, to: 900, at: 0, length: 0.55, wave: 'noise', gain: 0.45, q: 1.5 },
    { freq: 900, to: 220, at: 0.5, length: 0.6, wave: 'noise', gain: 0.45, q: 1.5 },
  ],
}

/**
 * Recordings for the game moments, in public/sounds/ (credits in CREDITS.md there). Replace a
 * file to change its sound; Go keeps its synthesized arrival chime.
 */
export const RECORDINGS: Partial<Record<Sound, string>> = {
  car: 'car.mp3',
  helicopter: 'helicopter.mp3',
  yacht: 'yacht.mp3',
  plane: 'plane.mp3',
  cashIn: 'cash-in.mp3',
  pay: 'pay.mp3',
  jail: 'jail.mp3',
  gate: 'gate.mp3',
  location: 'location.mp3',
  build: 'build.mp3',
  event: 'event.mp3',
  swap: 'swap.mp3',
}

/** Loudness of the recordings next to the synthesized cues. */
const RECORDING_GAIN = 0.8
/** Average (RMS) level every recording is brought to: about that of the vehicle sounds. */
const TARGET_RMS = 0.18
const MIN_GAIN = 0.25
const MAX_GAIN = 8

/**
 * Gain that brings a recording to TARGET_RMS. The files come from different sources: coins and
 * chains were about 14 dB quieter than the engines and got lost on a phone speaker.
 */
export function recordingGain(samples: Float32Array): number {
  let sum = 0
  for (const x of samples) sum += x * x
  const rms = Math.sqrt(sum / (samples.length || 1))
  if (rms === 0) return 1
  return Math.min(MAX_GAIN, Math.max(MIN_GAIN, TARGET_RMS / rms))
}

let context: AudioContext | null = null
const readyListeners = new Set<(ready: boolean) => void>()

/** Calls `listener` whenever audio starts or stops running (browsers start it on a tap). */
export function onAudioReady(listener: (ready: boolean) => void): () => void {
  readyListeners.add(listener)
  listener(context?.state === 'running')
  return () => readyListeners.delete(listener)
}
let noise: AudioBuffer | null = null
const recordings = new Map<Sound, { buffer: AudioBuffer; gain: number }>()
/** Keeps boosted recordings from clipping; one per context. */
let limiter: AudioNode | null = null
/** Volume of the recording playing last; the next recording fades it out. */
let lastAmp: GainNode | null = null
/** How long the previous recording takes to fade when the next one starts. */
const HANDOFF_S = 0.15

/**
 * Creates or resumes the audio context. Call it from a user gesture: browsers keep a context
 * created elsewhere (e.g. after a camera scan) suspended. Never throws.
 */
export function unlock(): void {
  try {
    if (typeof AudioContext === 'undefined') return
    if (!context) {
      const created = new AudioContext()
      context = created
      created.onstatechange = () => {
        for (const listener of readyListeners) listener(created.state === 'running')
      }
      loadRecordings(created)
    }
    if (context.state === 'suspended') context.resume().catch(() => undefined)
  } catch {
    // No audio device or blocked: the app stays silent.
  }
}

/** Fetches and decodes every recording once; a missing or broken one keeps its synth cue. */
function loadRecordings(ctx: AudioContext): void {
  if (typeof fetch !== 'function') return
  const base = import.meta.env?.BASE_URL ?? '/'
  for (const [sound, file] of Object.entries(RECORDINGS) as [Sound, string][]) {
    fetch(`${base}sounds/${file}`)
      .then((response) => (response.ok ? response.arrayBuffer() : Promise.reject()))
      .then((data) => ctx.decodeAudioData(data))
      .then((buffer) => {
        recordings.set(sound, { buffer, gain: recordingGain(buffer.getChannelData(0)) })
      })
      .catch(() => undefined)
  }
}

/** Plays a cue now, or skips it while audio is not running (cues are never queued). Never throws. */
export function play(sound: Sound): void {
  const ctx = context
  if (ctx?.state !== 'running') return
  const recording = recordings.get(sound)
  if (recording) {
    try {
      playRecording(ctx, recording.buffer, recording.gain)
      return
    } catch {
      // A browser that cannot play the recording still gets the synthesized cue below.
    }
  }
  try {
    for (const note of SYNTH[sound]) playNote(ctx, note, ctx.currentTime + 0.01)
  } catch {
    // Audio failure is never the game's problem.
  }
}

function playRecording(ctx: AudioContext, buffer: AudioBuffer, gain: number): void {
  const source = ctx.createBufferSource()
  const amp = ctx.createGain()
  source.buffer = buffer
  amp.gain.value = RECORDING_GAIN * gain
  source.connect(amp).connect(limiterOf(ctx))
  source.start()
  // Cues of a sequence start before the previous recording ends; fading its tail keeps the
  // new cue clear (an engine tail under the coins sounded muddy).
  if (lastAmp?.context === ctx) {
    lastAmp.gain.setValueAtTime(lastAmp.gain.value, ctx.currentTime)
    lastAmp.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + HANDOFF_S)
  }
  lastAmp = amp
}

function limiterOf(ctx: AudioContext): AudioNode {
  if (limiter?.context === ctx) return limiter
  const node = ctx.createDynamicsCompressor()
  node.threshold.value = -12
  node.knee.value = 0
  node.ratio.value = 20
  node.attack.value = 0
  node.release.value = 0.15
  node.connect(ctx.destination)
  limiter = node
  return node
}

function playNote(ctx: AudioContext, note: Note, start: number): void {
  const t0 = start + note.at
  const t1 = t0 + note.length
  const amp = ctx.createGain()
  amp.gain.setValueAtTime(0.0001, t0)
  amp.gain.exponentialRampToValueAtTime(note.gain, t0 + Math.min(0.01, note.length / 3))
  amp.gain.exponentialRampToValueAtTime(0.0001, t1)
  amp.connect(ctx.destination)
  if (note.wave === 'noise') {
    const source = ctx.createBufferSource()
    source.buffer = noiseBuffer(ctx)
    const band = ctx.createBiquadFilter()
    band.type = 'bandpass'
    band.Q.value = note.q ?? 1
    band.frequency.setValueAtTime(note.freq, t0)
    if (note.to) band.frequency.exponentialRampToValueAtTime(note.to, t1)
    source.connect(band).connect(amp)
    source.start(t0)
    source.stop(t1 + 0.02)
    return
  }
  const osc = ctx.createOscillator()
  osc.type = note.wave
  osc.frequency.setValueAtTime(note.freq, t0)
  if (note.to) osc.frequency.exponentialRampToValueAtTime(note.to, t1)
  osc.connect(amp)
  osc.start(t0)
  osc.stop(t1 + 0.02)
}

/** One second of white noise, made once per context. */
function noiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noise?.sampleRate === ctx.sampleRate) return noise
  const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  noise = buffer
  return buffer
}
