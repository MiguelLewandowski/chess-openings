import { useSyncExternalStore } from 'react'
import { woodVariation, type MoveSoundKind } from './move-sound'
import { APP_RIFFLE, riffleVariation, type Riffle } from './sound-cues'
import { LEAVES_START_MS, leafOnsetsMs, settleMs } from './riffle-leaves'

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

// What the speaker button saved; null when the visitor never chose (the sounds are then on).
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

// Every sound goes through here: the wood ceiling, then the master volume. Exported so a test
// can render a sound through the same chain (riffle-loudness.test.ts).
export function connectOutput(ctx: BaseAudioContext, destination: AudioNode): AudioNode {
  const ceiling = ctx.createBiquadFilter()
  ceiling.type = 'lowpass'
  ceiling.frequency.value = WOOD_CEILING_HZ
  ceiling.Q.value = 0.5
  const master = ctx.createGain()
  master.gain.value = MASTER
  ceiling.connect(master).connect(destination)
  return ceiling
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
      output = connectOutput(context, context.destination)
    } catch {
      context = null
      return null
    }
  }
  if (context.state === 'suspended') void context.resume()
  return context
}

// The first click, tap or key anywhere on the page opens the context and wakes it, so the first
// move, or the first book opened under the pointer, sounds on time. One listener per gesture for
// the whole page, gone after the first. Hovering is not a gesture to the browser: before any of
// these, nothing can play, and nothing here tries to get around that.
function unlock() {
  touched = true
  for (const type of UNLOCK_EVENTS) window.removeEventListener(type, unlock, true)
  audio()
}
// touchend too: older iOS only lets audio start at the end of a tap.
const UNLOCK_EVENTS = ['pointerdown', 'keydown', 'touchstart', 'touchend'] as const
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  for (const type of UNLOCK_EVENTS) window.addEventListener(type, unlock, { capture: true, passive: true })
}

// --- The wood ---------------------------------------------------------------------------------

let noise: AudioBuffer | null = null

function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  if (noise && noise.sampleRate === ctx.sampleRate) return noise
  const length = Math.floor(ctx.sampleRate * 0.08)
  noise = ctx.createBuffer(1, length, ctx.sampleRate)
  const data = noise.getChannelData(0)
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1
  return noise
}

function envelope(ctx: BaseAudioContext, at: number, peak: number, attack: number, decay: number): GainNode {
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

function knock(ctx: BaseAudioContext, to: AudioNode, start: number, k: Knock = {}) {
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
function mallet(ctx: BaseAudioContext, to: AudioNode, start: number, f: number, at: number, duration: number, volume: number) {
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
function marimba(ctx: BaseAudioContext, to: AudioNode, start: number, f: number, at: number, duration: number, volume: number) {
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

function paperNoise(ctx: BaseAudioContext): AudioBuffer {
  if (paper && paper.sampleRate === ctx.sampleRate) return paper
  const length = Math.floor(ctx.sampleRate * 0.8)
  paper = ctx.createBuffer(1, length, ctx.sampleRate)
  const data = paper.getChannelData(0)
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1
  return paper
}

// How soft the paper is. The first riffle that went live (a dry click, a low body and a tap per
// leaf) sounded like a shot on a laptop's speakers; these are whispers of paper instead: no
// transient (each leaf fades in over 10–14 ms), only the paper's band (lows under 150 Hz cut so
// nothing thumps), no low body, a muffled "fff" for the settling pile, and a compressor at the
// end of the run. All three peak at −18 dBFS or below (riffle-loudness.test.ts).
export type Paper = 'sussurro' | 'macio' | 'papel'

interface PaperSound {
  // Each leaf: its peak, its fade-in, how long it slides, the middle of its band.
  leaf: number
  attack: number
  slide: number
  band: number
  q: number
  // The thumb along the edge, under the whole run.
  drag: number
  // The pile settling: a breath, not a knock.
  settle: number
}

export const PAPERS: Record<Paper, PaperSound> = {
  sussurro: { leaf: 0.068, attack: 0.014, slide: 1.9, band: 1.3, q: 0.5, drag: 0.014, settle: 0.045 },
  macio: { leaf: 0.1, attack: 0.012, slide: 1.7, band: 1.15, q: 0.6, drag: 0.018, settle: 0.064 },
  papel: { leaf: 0.136, attack: 0.01, slide: 1.5, band: 1.05, q: 0.7, drag: 0.022, settle: 0.084 },
}

// Takes back the limiter's make-up gain: 10^(-(12 - 12 / 20) * 0.6 / 20).
const LIMITER_TRIM = 10 ** (-(12 - 12 / 20) * 0.6 / 20)

// The one the app plays: the softest that still reads as paper on a laptop's speakers.
export const APP_PAPER: Paper = 'macio'

function softNoise(ctx: BaseAudioContext, to: AudioNode, at: number, f: number, q: number, peak: number, attack: number, decay: number) {
  const source = ctx.createBufferSource()
  source.buffer = paperNoise(ctx)
  const low = ctx.createBiquadFilter()
  low.type = 'highpass'
  low.frequency.value = 150
  const band = ctx.createBiquadFilter()
  band.type = 'bandpass'
  band.frequency.value = f
  band.Q.value = q
  source.connect(low).connect(band).connect(envelope(ctx, at, peak, attack, decay)).connect(to)
  // A different stretch of the noise each time, so no two leaves are the same sample.
  source.start(at, Math.random() * 0.35)
  source.stop(at + attack + decay + 0.03)
}

// A thumb riffling through a book: soft leaves slipping off it, one after the other (the timing
// comes from riffleVariation, in sound-cues.ts), over the faint drag of the thumb on the edge,
// then the pile settling in a muffled breath. The times are the book's (riffle-leaves.ts): from
// the moment it opens, each leaf when it lets go on screen, the settle when the pile lands, so
// what is heard matches what is seen.
export function pageTurnScore(r: Riffle, paper: Paper = APP_PAPER): Score {
  const p = PAPERS[paper]
  return (ctx, to, opened) => {
    const t = opened + LEAVES_START_MS / 1000
    const end = opened + settleMs(r) / 1000
    const onsets = leafOnsetsMs(r)

    // The run ends in a limiter: however the leaves pile up, no peak jumps out. A Web Audio
    // compressor adds its own make-up gain (about +6.8 dB at these settings); the trim after it
    // takes that back, so below the threshold the level is what the leaves set.
    const squeeze = ctx.createDynamicsCompressor()
    squeeze.threshold.value = -12
    squeeze.knee.value = 0
    squeeze.ratio.value = 20
    squeeze.attack.value = 0.001
    squeeze.release.value = 0.1
    const trim = ctx.createGain()
    trim.gain.value = LIMITER_TRIM
    squeeze.connect(trim).connect(to)

    const drag = ctx.createBufferSource()
    drag.buffer = paperNoise(ctx)
    const dragLow = ctx.createBiquadFilter()
    dragLow.type = 'highpass'
    dragLow.frequency.value = 150
    const dragBand = ctx.createBiquadFilter()
    dragBand.type = 'bandpass'
    dragBand.frequency.value = r.drag.band * 1.6
    dragBand.Q.value = 0.5
    const dragGain = ctx.createGain()
    dragGain.gain.setValueAtTime(0, t)
    dragGain.gain.linearRampToValueAtTime(p.drag, t + 0.06)
    dragGain.gain.setValueAtTime(p.drag, end - 0.08)
    dragGain.gain.linearRampToValueAtTime(0, end)
    drag.connect(dragLow).connect(dragBand).connect(dragGain).connect(squeeze)
    drag.start(t)
    drag.stop(end + 0.02)

    for (const [i, leaf] of r.leaves.entries()) {
      const at = opened + onsets[i] / 1000
      softNoise(ctx, squeeze, at, leaf.click * p.band, p.q, p.leaf * leaf.gain, p.attack, leaf.slideLength * p.slide)
    }

    // "fff": the air pushed out as the pile settles.
    softNoise(ctx, squeeze, end, 900 * (r.settle.band / 280), 0.5, p.settle, 0.02, r.settle.length * 1.4)
  }
}

// C major from C3 to E4: the mate's chord.
const MATE_CHORD = [130.81, 164.81, 196, 261.63, 329.63]

export type Score = (ctx: BaseAudioContext, to: AudioNode, now: number) => void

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
  // The lesson's pawn set down on its square: the wood of a move, smaller and farther.
  pawnStep: () => play('pawn-step', (ctx, to, now) => knock(ctx, to, now, { pitch: 1.12, gain: 0.6, weight: 0.3, muffle: 2200 })),
  // It becomes a queen: a stamp on paper (a low, muffled wood and a breath) over a deep fifth.
  queen: () =>
    play('queen', (ctx, to, now) => {
      knock(ctx, to, now, { pitch: 0.7, gain: 1.05, weight: 1, muffle: 1100 })
      softNoise(ctx, to, now, 900, 0.6, 0.05, 0.006, 0.12)
      mallet(ctx, to, now, 130.81, 0.05, 0.9, 0.12)
      mallet(ctx, to, now, 196, 0.05, 1, 0.1)
    }),
  // A level, a goal or a milestone: a longer run.
  fanfare: () =>
    play('fanfare', (ctx, to, now) => {
      mallet(ctx, to, now, 261.63, 0, 0.3, 0.12)
      mallet(ctx, to, now, 329.63, 0.08, 0.3, 0.12)
      mallet(ctx, to, now, 392, 0.16, 0.3, 0.12)
      mallet(ctx, to, now, 523.25, 0.24, 0.8, 0.14)
    }),
  // The student's checkmate: the piece set down firmly (a knock, then a heavier one) and a
  // marimba chord strummed from C3 up to E4, held for about a second. Stronger than the end of a
  // line, still low and warm (variation C of docs/estudio/prototipos/sons/folhear-e-mate.html,
  // the owner's pick).
  mate: () =>
    play('mate', (ctx, to, now) => {
      knock(ctx, to, now, { pitch: 0.9, gain: 0.8, weight: 0.4 })
      knock(ctx, to, now, { at: 0.12, pitch: 0.78, gain: 1.3, weight: 1 })
      MATE_CHORD.forEach((f, i) => marimba(ctx, to, now, f, 0.2 + i * 0.035, 1 - i * 0.05, i === MATE_CHORD.length - 1 ? 0.09 : 0.13))
    }),
  // A book opening on the shelf: a thumb riffling through a big hardcover (version 3 of the
  // listening page, the owner's pick). Pass the riffle the book is turning on screen, so the
  // clicks land on its leaves. When it may play is sound-cues.ts.
  pageTurn: (riffle: Riffle = riffleVariation(APP_RIFFLE)) => play('page-turn', pageTurnScore(riffle)),
  // One page of the lesson turned: a single leaf, without the thumb or the pile.
  page: () => play('page', pageTurnScore({ leaves: [{ at: 0, gain: 1, click: 850, slide: 470, slideLength: 0.16 }], drag: { band: 360, level: 0 }, settle: { at: 0.16, length: 0.08, band: 280, gain: 0.3 } })),
  // The end of a game: a low, settled chord.
  gameEnd: () =>
    play('game-end', (ctx, to, now) => {
      knock(ctx, to, now, { pitch: 0.9, weight: 1 })
      mallet(ctx, to, now, 196, 0.08, 0.7, 0.12)
      mallet(ctx, to, now, 261.63, 0.12, 0.8, 0.11)
    }),
}
