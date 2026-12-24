import { useSyncExternalStore } from 'react'
import type { MoveSoundKind } from './move-sound'
import type { Riffle } from './sound-cues'
import type { Score } from './sound-scores'

// The board's sounds, synthesised with the Web Audio API: no file to download, so no page gets
// heavier, and nothing borrowed from another site. A move is a heavy wooden piece set down on a
// wooden board: a low "toc" (filtered noise for the contact, a few inharmonic wood resonances, a
// soft thump of the board), everything above ~2.4 kHz filtered out so it never clicks or
// shrills. The rewards (a right move, a finished line) are a soft mallet on wood, like a low
// marimba, that matches the pieces. How each one is made is in sound-scores.ts, which comes on its own
// after the page: here is only when a sound may play.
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
  void loadScores()
  for (const type of UNLOCK_EVENTS) window.removeEventListener(type, unlock, true)
  audio()
}
// touchend too: older iOS only lets audio start at the end of a tap.
const UNLOCK_EVENTS = ['pointerdown', 'keydown', 'touchstart', 'touchend'] as const
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  for (const type of UNLOCK_EVENTS) window.addEventListener(type, unlock, { capture: true, passive: true })
}

// --- The scores, after the page ----------------------------------------------------------------

type Scores = (typeof import('./sound-scores'))['scores']

let scores: Scores | null = null
let onTheWay: Promise<Scores | null> | null = null

// Null when the file does not come: the page goes on in silence, and the next sound asks again.
function loadScores(): Promise<Scores | null> {
  onTheWay ??= import('./sound-scores').then(
    (file) => (scores = file.scores),
    () => (onTheWay = null),
  )
  return onTheWay
}

// Once the page has loaded and has nothing to do, so the first move already finds it here.
function loadScoresWhenIdle() {
  if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(() => void loadScores(), { timeout: 4000 })
  else window.setTimeout(() => void loadScores(), 1500)
}
if (typeof document !== 'undefined') {
  if (document.readyState === 'complete') loadScoresWhenIdle()
  else window.addEventListener('load', loadScoresWhenIdle, { once: true })
}

// A sound later than this no longer belongs to what was seen: better none.
const LATE_MS = 200

function play(name: string, pick: (from: Scores) => Score) {
  const ctx = audio()
  const to = output
  if (!ctx || !to) return
  const start = (from: Scores) => {
    // A hair ahead, so the first nodes are not scheduled in the past.
    pick(from)(ctx, to, ctx.currentTime + 0.005)
    window.dispatchEvent(new CustomEvent(SOUND_PLAYED_EVENT, { detail: name }))
  }
  if (scores) return start(scores)
  const asked = performance.now()
  void loadScores().then((from) => {
    if (from && performance.now() - asked <= LATE_MS) start(from)
  })
}

// What each one is for, and how it is made, is in sound-scores.ts, under the same name.
export const sounds = {
  move: (kind: MoveSoundKind, opts: { opponent?: boolean } = {}) =>
    play(`move:${kind}${opts.opponent ? ':opponent' : ''}`, (from) => from.move(kind, opts)),
  correct: (combo: number) => play('correct', (from) => from.correct(combo)),
  wrong: () => play('wrong', (from) => from.wrong()),
  complete: () => play('complete', (from) => from.complete()),
  pawnStep: () => play('pawn-step', (from) => from.pawnStep()),
  queen: () => play('queen', (from) => from.queen()),
  fanfare: () => play('fanfare', (from) => from.fanfare()),
  mate: () => play('mate', (from) => from.mate()),
  pageTurn: (riffle?: Riffle) => play('page-turn', (from) => from.pageTurn(riffle)),
  gameEnd: () => play('game-end', (from) => from.gameEnd()),
}
