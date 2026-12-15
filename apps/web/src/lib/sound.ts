import { useSyncExternalStore } from 'react'

// Short feedback sounds, synthesised with the Web Audio API: no file to download, so the lesson
// does not get heavier. On by default and quiet; the student turns them off on the coach panel.
// Phones in silent mode mute Web Audio by themselves (it plays as "ambient" sound).

const STORAGE_KEY = 'chess-openings:sound'
const CHANGE_EVENT = 'chess-openings:sound-change'
const VOLUME = 0.07

export function parseSoundSetting(value: string | null): boolean {
  return value !== 'off'
}

let unsavedSetting: boolean | null = null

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

// C major pentatonic from C5: every step sounds good after the last, so a rising combo is a
// little tune instead of a beep.
const PENTATONIC = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51]

export function comboFrequency(combo: number): number {
  const step = Math.min(Math.max(combo, 1), PENTATONIC.length) - 1
  return PENTATONIC[step]
}

let context: AudioContext | null = null

function audio(): AudioContext | null {
  if (typeof window === 'undefined' || !readSoundOn()) return null
  const Ctor = window.AudioContext
  if (!Ctor) return null
  if (!context) {
    // Some browsers refuse a new context (too many open, blocked by policy): no sound, no error.
    try {
      context = new Ctor()
    } catch {
      return null
    }
  }
  // Browsers start the context suspended until a user gesture; a move or a click is one.
  if (context.state === 'suspended') void context.resume()
  return context
}

function tone(ctx: AudioContext, frequency: number, start: number, duration: number, type: OscillatorType = 'triangle', volume = VOLUME) {
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = type
  osc.frequency.value = frequency
  // A quick attack and an exponential fade: a soft pluck, never a click.
  gain.gain.setValueAtTime(0.0001, start)
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.012)
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration)
  osc.connect(gain).connect(ctx.destination)
  osc.start(start)
  osc.stop(start + duration + 0.02)
}

function play(notes: { f: number; at: number; d: number; type?: OscillatorType; volume?: number }[]) {
  const ctx = audio()
  if (!ctx) return
  const now = ctx.currentTime
  for (const n of notes) tone(ctx, n.f, now + n.at, n.d, n.type, n.volume)
}

export const sounds = {
  // A correct move: one note, a step higher for each move of the combo.
  correct: (combo: number) => play([{ f: comboFrequency(combo), at: 0, d: 0.16 }]),
  // A move off the line: low and short, a nudge rather than a buzzer.
  wrong: () => play([{ f: 196, at: 0, d: 0.14, type: 'sine', volume: VOLUME * 0.8 }]),
  // The line is done.
  complete: () =>
    play([
      { f: 523.25, at: 0, d: 0.18 },
      { f: 659.25, at: 0.09, d: 0.18 },
      { f: 783.99, at: 0.18, d: 0.32 },
    ]),
  // A level, a goal or a milestone: a brighter, longer run.
  fanfare: () =>
    play([
      { f: 523.25, at: 0, d: 0.16 },
      { f: 659.25, at: 0.08, d: 0.16 },
      { f: 783.99, at: 0.16, d: 0.16 },
      { f: 1046.5, at: 0.24, d: 0.45, volume: VOLUME * 1.1 },
    ]),
}
