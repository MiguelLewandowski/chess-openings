import { useSyncExternalStore } from 'react'
import { woodVariation, type MoveSoundKind } from './move-sound'
import { pageTurnVariation } from './sound-cues'

// The board's sounds, synthesised with the Web Audio API: no file to download, so no page gets
// heavier, and nothing borrowed from another site. A move is a heavy wooden piece set down on a
// wooden board: a low "toc" (filtered noise for the contact, a few inharmonic wood resonances, a
// soft thump of the board), everything above ~2.4 kHz filtered out so it never clicks or
// shrills. The rewards (a right move, a finished line) are a soft mallet on wood, like a low
// marimba, that matches the pieces.
// On by default; the student turns them off with the speaker button. Nothing plays, and no
// audio context is created, before the student has touched the page. Phones in silent mode
// mute Web Audio by themselves (it plays as "ambient" sound).

const STORAGE_KEY = 'chess-openings:sound'
const CHANGE_EVENT = 'chess-openings:sound-change'
// Fired after each sound is scheduled, with its name: the end-to-end test listens to it.
export const SOUND_PLAYED_EVENT = 'chess-openings:sound-played'
const MASTER = 0.8
// The ceiling of every sound: wood has no energy up there, and it is where clicks live.
const WOOD_CEILING_HZ = 2400

export function parseSoundSetting(value: string | null): boolean {
  return value !== 'off'
}

let unsavedSetting: boolean | null = null

// What the speaker button saved; null when the visitor never chose (the page-turn on hover
// waits for a choice on the landing).
export function readSavedSoundSetting(): 'on' | 'off' | null {
  try {
    const value = window.localStorage.getItem(STORAGE_KEY)
    return value === 'on' || value === 'off' ? value : null
  } catch {
    return unsavedSetting === null ? null : unsavedSetting ? 'on' : 'off'
  }
}

function readSoundOn(): boolean {
  try {
    return parseSoundSetting(window.localStorage.getItem(STORAGE_KEY))
  } catch {
    return unsavedSetting ?? true
  }
}

function subscribe(onChange: () => void): () => void {
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) onChange()
  }
  window.addEventListener('storage', onStorage)
  window.addEventListener(CHANGE_EVENT, onChange)
  return () => {
    window.removeEventListener('storage', onStorage)
    window.removeEventListener(CHANGE_EVENT, onChange)
  }
}

export function setSoundOn(on: boolean): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, on ? 'on' : 'off')
  } catch {
    unsavedSetting = on
  }
  window.dispatchEvent(new Event(CHANGE_EVENT))
}

export function useSoundOn(): boolean {
  // The server renders it off: nothing plays before the page is interactive anyway.
  return useSyncExternalStore(subscribe, readSoundOn, () => false)
}

// C major pentatonic from C4: every step sounds good after the last, so a rising combo is a
// little tune, and it tops out at E5, low enough to stay warm.
const PENTATONIC = [261.63, 293.66, 329.63, 392, 440, 523.25, 587.33, 659.25]

export function comboFrequency(combo: number): number {
  const step = Math.min(Math.max(combo, 1), PENTATONIC.length) - 1
  return PENTATONIC[step]
}

// --- The audio context, only after a gesture -------------------------------------------------

let touched = false

export function userHasTouched(): boolean {
  if (touched) return true
  if (typeof navigator === 'undefined') return false
  const activation = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation
  return activation?.hasBeenActive === true
}

let context: AudioContext | null = null
let output: AudioNode | null = null

function audio(): AudioContext | null {
  if (typeof window === 'undefined' || !readSoundOn() || !userHasTouched()) return null
  const Ctor = window.AudioContext
  if (!Ctor) return null
  if (!context) {
    // Some browsers refuse a new context (too many open, blocked by policy): no sound, no error.
    try {
      context = new Ctor({ latencyHint: 'interactive' })
      const ceiling = context.createBiquadFilter()
      ceiling.type = 'lowpass'
      ceiling.frequency.value = WOOD_CEILING_HZ
      ceiling.Q.value = 0.5
      const master = context.createGain()
      master.gain.value = MASTER
      ceiling.connect(master).connect(context.destination)
      output = ceiling
    } catch {
      context = null
      return null
    }
  }
  if (context.state === 'suspended') void context.resume()
  return context
}

// The first touch opens the context and wakes it, so the first move sounds on time instead of
// waiting for the audio device to start.
function unlock() {
  touched = true
  for (const type of UNLOCK_EVENTS) window.removeEventListener(type, unlock, true)
  audio()
}
const UNLOCK_EVENTS = ['pointerdown', 'keydown', 'touchend'] as const
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  for (const type of UNLOCK_EVENTS) window.addEventListener(type, unlock, { capture: true, passive: true })
}

// --- The wood ---------------------------------------------------------------------------------

let noise: AudioBuffer | null = null

function noiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noise && noise.sampleRate === ctx.sampleRate) return noise
  const length = Math.floor(ctx.sampleRate * 0.08)
  noise = ctx.createBuffer(1, length, ctx.sampleRate)
  const data = noise.getChannelData(0)
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1
  return noise
}

function envelope(ctx: AudioContext, at: number, peak: number, attack: number, decay: number): GainNode {
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0, at)
  // A linear attack of a millisecond or two: fast enough to be a knock, slow enough not to click.
  gain.gain.linearRampToValueAtTime(peak, at + attack)
  gain.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay)
  return gain
}

interface Knock {
  at?: number
  pitch?: number
  gain?: number
  // How much of the board's low thump comes with it (0–1).
  weight?: number
  // A lower ceiling: a duller, farther knock.
  muffle?: number
}

// The wood's own modes: low and inharmonic, the higher ones dying first.
const WOOD_MODES = [
  { f: 236, amp: 0.8, decay: 0.11 },
  { f: 563, amp: 0.75, decay: 0.065 },
  { f: 1017, amp: 0.4, decay: 0.035 },
]

function knock(ctx: AudioContext, to: AudioNode, start: number, k: Knock = {}) {
  const at = start + (k.at ?? 0)
  const pitch = k.pitch ?? 1
  const level = k.gain ?? 1
  const weight = k.weight ?? 0.3
  let bus: AudioNode = to
  if (k.muffle) {
    const muffle = ctx.createBiquadFilter()
    muffle.type = 'lowpass'
    muffle.frequency.value = k.muffle
    muffle.connect(to)
    bus = muffle
  }

  // The contact: a burst of noise shaped around the wood's middle.
  const contact = ctx.createBufferSource()
  contact.buffer = noiseBuffer(ctx)
  const band = ctx.createBiquadFilter()
  band.type = 'bandpass'
  band.frequency.value = 880 * pitch
  band.Q.value = 0.9
  contact.connect(band).connect(envelope(ctx, at, 0.9 * level, 0.0015, 0.03)).connect(bus)
  contact.start(at)
  contact.stop(at + 0.06)

  // The body ringing for a moment, its pitch settling as the piece lands.
  for (const mode of WOOD_MODES) {
    const osc = ctx.createOscillator()
    osc.type = 'sine'
    const f = mode.f * pitch
    osc.frequency.setValueAtTime(f * 1.04, at)
    osc.frequency.exponentialRampToValueAtTime(f, at + 0.02)
    osc.connect(envelope(ctx, at, 0.3 * mode.amp * level, 0.0015, mode.decay)).connect(bus)
    osc.start(at)
    osc.stop(at + mode.decay + 0.03)
  }

  // The board under it.
  if (weight > 0) {
    const thump = ctx.createOscillator()
    thump.type = 'sine'
    thump.frequency.setValueAtTime(110 * pitch, at)
    thump.frequency.exponentialRampToValueAtTime(72 * pitch, at + 0.08)
    thump.connect(envelope(ctx, at, 0.35 * weight * level, 0.003, 0.1)).connect(bus)
    thump.start(at)
    thump.stop(at + 0.14)
  }
}

// A soft mallet on a wooden bar: the fundamental, its fourth partial dying fast, no bright edge.
function mallet(ctx: AudioContext, to: AudioNode, start: number, f: number, at: number, duration: number, volume: number) {
  const t = start + at
  const partials = [
    { ratio: 1, amp: 1, decay: duration },
    { ratio: 4, amp: 0.18, decay: duration * 0.25 },
  ]
  for (const p of partials) {
    const osc = ctx.createOscillator()
    osc.type = 'sine'
    osc.frequency.value = f * p.ratio
    osc.connect(envelope(ctx, t, volume * p.amp, 0.004, p.decay)).connect(to)
    osc.start(t)
    osc.stop(t + p.decay + 0.03)
  }
}

// A marimba bar: the fundamental, a bright fourth partial gone in a blink, and a soft sub-octave
// from the resonator tube that gives it body.
function marimba(ctx: AudioContext, to: AudioNode, start: number, f: number, at: number, duration: number, volume: number) {
  const t = start + at
  const partials = [
    { ratio: 1, amp: 1, decay: duration },
    { ratio: 3.9, amp: 0.22, decay: Math.min(0.12, duration * 0.2) },
    { ratio: 0.5, amp: 0.25, decay: duration * 0.6 },
  ]
  for (const p of partials) {
    const osc = ctx.createOscillator()
    osc.type = 'sine'
    osc.frequency.value = f * p.ratio
    osc.connect(envelope(ctx, t, volume * p.amp, 0.003, p.decay)).connect(to)
    osc.start(t)
    osc.stop(t + p.decay + 0.03)
  }
}

// --- Paper ------------------------------------------------------------------------------------

let paper: AudioBuffer | null = null

function paperNoise(ctx: AudioContext): AudioBuffer {
  if (paper && paper.sampleRate === ctx.sampleRate) return paper
  const length = Math.floor(ctx.sampleRate * 0.5)
  paper = ctx.createBuffer(1, length, ctx.sampleRate)
  const data = paper.getChannelData(0)
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1
  return paper
}

// A page turning: the sheet sliding through the air (noise through a low-middle band that rises
// and falls with the page, its level wavering the way paper crackles, nothing above ~1.7 kHz so
// it never hisses), then a short, low flap as it lands on the others.
function pageTurnScore(): Score {
  const v = pageTurnVariation()
  return (ctx, to, t) => {
    const d = v.duration
    const sheet = ctx.createBufferSource()
    sheet.buffer = paperNoise(ctx)
    const band = ctx.createBiquadFilter()
    band.type = 'bandpass'
    band.Q.value = 0.8
    band.frequency.setValueAtTime(500 * v.tone, t)
    band.frequency.linearRampToValueAtTime(1150 * v.tone, t + d * 0.45)
    band.frequency.linearRampToValueAtTime(650 * v.tone, t + d)
    const soft = ctx.createBiquadFilter()
    soft.type = 'lowpass'
    soft.frequency.value = 1700
    const gain = ctx.createGain()
    const steps = 32
    const curve = new Float32Array(steps)
    for (let i = 0; i < steps; i++) {
      const x = i / (steps - 1)
      const shape = x < 0.4 ? x / 0.4 : Math.pow(1 - (x - 0.4) / 0.6, 1.6)
      curve[i] = 0.2 * v.gain * shape * (0.7 + 0.3 * Math.random())
    }
    curve[0] = 0
    curve[steps - 1] = 0
    gain.gain.setValueAtTime(0, t)
    gain.gain.setValueCurveAtTime(curve, t, d)
    sheet.connect(band).connect(soft).connect(gain).connect(to)
    sheet.start(t)
    sheet.stop(t + d + 0.02)

    const at = t + d * 0.85
    const flap = ctx.createBufferSource()
    flap.buffer = paperNoise(ctx)
    const flapBand = ctx.createBiquadFilter()
    flapBand.type = 'bandpass'
    flapBand.frequency.value = 420 * v.tone
    flapBand.Q.value = 1.1
    flap.connect(flapBand).connect(envelope(ctx, at, 0.3 * v.gain, 0.002, 0.05)).connect(to)
    flap.start(at, 0.2)
    flap.stop(at + 0.08)
    const thud = ctx.createOscillator()
    thud.type = 'sine'
    thud.frequency.setValueAtTime(150 * v.tone, at)
    thud.frequency.exponentialRampToValueAtTime(95, at + 0.06)
    thud.connect(envelope(ctx, at, 0.08 * v.gain, 0.003, 0.06)).connect(to)
    thud.start(at)
    thud.stop(at + 0.1)
  }
}

type Score = (ctx: AudioContext, to: AudioNode, now: number) => void

function play(name: string, score: Score) {
  const ctx = audio()
  if (!ctx || !output) return
  // A hair ahead, so the first nodes are not scheduled in the past.
  score(ctx, output, ctx.currentTime + 0.005)
  window.dispatchEvent(new CustomEvent(SOUND_PLAYED_EVENT, { detail: name }))
}

function moveScore(kind: MoveSoundKind, opponent: boolean): Score {
  const v = woodVariation()
  // The other side's piece: a touch lower and farther, like across the table.
  const pitch = v.pitch * (opponent ? 0.9 : 1)
  const gain = v.gain * (opponent ? 0.85 : 1)
  const muffle = opponent ? 1700 : undefined
  return (ctx, to, now) => {
    switch (kind) {
      case 'move':
        knock(ctx, to, now, { pitch, gain, muffle })
        return
      case 'capture':
        // The taken piece knocked aside, then the heavy one landing on its square.
        knock(ctx, to, now, { pitch: pitch * 1.12, gain: gain * 0.5, weight: 0.15, muffle })
        knock(ctx, to, now, { at: 0.04, pitch: pitch * 0.86, gain: gain * 1.15, weight: 1, muffle })
        return
      case 'castle':
        // King, then rook.
        knock(ctx, to, now, { pitch: pitch * 0.95, gain: gain * 0.9, muffle })
        knock(ctx, to, now, { at: 0.11, pitch: pitch * 1.05, gain: gain * 0.8, weight: 0.4, muffle })
        return
      case 'check':
        // The knock and a low wooden note that lingers: noticed, not alarming.
        knock(ctx, to, now, { pitch, gain: gain * 1.05, weight: 0.9, muffle })
        mallet(ctx, to, now, 246.94 * (opponent ? 0.9 : 1), 0.05, 0.45, 0.16 * gain)
        return
      case 'promote':
        knock(ctx, to, now, { pitch, gain, muffle })
        mallet(ctx, to, now, 196, 0.07, 0.3, 0.13 * gain)
        mallet(ctx, to, now, 293.66, 0.16, 0.45, 0.13 * gain)
        return
    }
  }
}

export const sounds = {
  // A move on the board, by the student or by the other side.
  move: (kind: MoveSoundKind, opts: { opponent?: boolean } = {}) => play(`move:${kind}${opts.opponent ? ':opponent' : ''}`, moveScore(kind, opts.opponent ?? false)),
  // A correct move: one mallet note, a step higher for each move of the combo, just after the
  // piece's own knock.
  correct: (combo: number) => play('correct', (ctx, to, now) => mallet(ctx, to, now, comboFrequency(combo), 0.06, 0.32, 0.12)),
  // A move off the line: a muffled knock and a low note, a nudge rather than a buzzer.
  wrong: () =>
    play('wrong', (ctx, to, now) => {
      knock(ctx, to, now, { pitch: 0.75, gain: 0.7, weight: 0.5, muffle: 900 })
      mallet(ctx, to, now, 130.81, 0.03, 0.28, 0.1)
    }),
  // The line is done.
  complete: () =>
    play('complete', (ctx, to, now) => {
      mallet(ctx, to, now, 261.63, 0, 0.35, 0.12)
      mallet(ctx, to, now, 329.63, 0.09, 0.35, 0.12)
      mallet(ctx, to, now, 392, 0.18, 0.6, 0.13)
    }),
  // A level, a goal or a milestone: a longer run.
  fanfare: () =>
    play('fanfare', (ctx, to, now) => {
      mallet(ctx, to, now, 261.63, 0, 0.3, 0.12)
      mallet(ctx, to, now, 329.63, 0.08, 0.3, 0.12)
      mallet(ctx, to, now, 392, 0.16, 0.3, 0.12)
      mallet(ctx, to, now, 523.25, 0.24, 0.8, 0.14)
    }),
  // The student's checkmate: the heavy knock of the piece and a marimba climbing C major from C3
  // to C4, the last note held with its third. Stronger than the end of a line, still low and
  // warm (variation A of docs/estudio/prototipos/sons/folhear-e-mate.html).
  mate: () =>
    play('mate', (ctx, to, now) => {
      knock(ctx, to, now, { pitch: 0.82, gain: 1.25, weight: 1 })
      marimba(ctx, to, now, 130.81, 0.1, 0.4, 0.17)
      marimba(ctx, to, now, 164.81, 0.2, 0.4, 0.17)
      marimba(ctx, to, now, 196, 0.3, 0.45, 0.17)
      marimba(ctx, to, now, 261.63, 0.42, 1, 0.18)
      marimba(ctx, to, now, 164.81, 0.42, 0.9, 0.09)
    }),
  // A book opening on the shelf: a page of paper turning. When it may play is sound-cues.ts.
  pageTurn: () => play('page-turn', pageTurnScore()),
  // The end of a game: a low, settled chord.
  gameEnd: () =>
    play('game-end', (ctx, to, now) => {
      knock(ctx, to, now, { pitch: 0.9, weight: 1 })
      mallet(ctx, to, now, 196, 0.08, 0.7, 0.12)
      mallet(ctx, to, now, 261.63, 0.12, 0.8, 0.11)
    }),
}
