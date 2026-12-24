import { useEffect, useState, useSyncExternalStore } from 'react'
import { POMODORO_DEFAULTS, isValidPomodoroSettings, type PomodoroSettings } from '@chess-openings/domain'
import { IDLE, parsePomodoroState, type PomodoroState } from './pomodoro'

// The timer and its settings in localStorage: they survive page changes and reloads, and every
// tab sees the same timer (the `storage` event tells the others).
const STATE_KEY = 'chess-openings:pomodoro'
const SETTINGS_KEY = 'chess-openings:pomodoro-settings'
const CHANGE_EVENT = 'chess-openings:pomodoro-change'

export const POMODORO_PRESETS: PomodoroSettings[] = [
  { focusMinutes: 15, breakMinutes: 3 },
  { focusMinutes: 25, breakMinutes: 5 },
  { focusMinutes: 50, breakMinutes: 10 },
]

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

function write(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value)
  } catch {
    // Storage blocked: the timer still runs on this page.
  }
  window.dispatchEvent(new Event(CHANGE_EVENT))
}

function subscribe(onChange: () => void): () => void {
  const onStorage = (event: StorageEvent) => {
    if (event.key === STATE_KEY || event.key === SETTINGS_KEY) onChange()
  }
  window.addEventListener('storage', onStorage)
  window.addEventListener(CHANGE_EVENT, onChange)
  return () => {
    window.removeEventListener('storage', onStorage)
    window.removeEventListener(CHANGE_EVENT, onChange)
  }
}

export function parsePomodoroSettings(raw: string | null): PomodoroSettings {
  try {
    const v = raw ? (JSON.parse(raw) as PomodoroSettings) : null
    if (v && isValidPomodoroSettings(v)) return { focusMinutes: v.focusMinutes, breakMinutes: v.breakMinutes }
  } catch {
    // fall through
  }
  return POMODORO_DEFAULTS
}

export function savePomodoroState(state: PomodoroState): void {
  write(STATE_KEY, JSON.stringify(state))
}

export function savePomodoroSettings(settings: PomodoroSettings): void {
  write(SETTINGS_KEY, JSON.stringify(settings))
}

export function readPomodoroState(): PomodoroState {
  return parsePomodoroState(read(STATE_KEY))
}

// Raw strings as snapshots: useSyncExternalStore compares them by value.
export function usePomodoroState(): PomodoroState {
  const raw = useSyncExternalStore(subscribe, () => read(STATE_KEY), () => null)
  return parsePomodoroState(raw)
}

export function usePomodoroSettings(): PomodoroSettings {
  const raw = useSyncExternalStore(subscribe, () => read(SETTINGS_KEY), () => null)
  return parsePomodoroSettings(raw)
}

// The clock, ticking once a second while `running`. Only a display aid: every number shown is
// computed from the stored timestamps.
export function useNow(running: boolean): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!running) return
    const tick = () => setNow(Date.now())
    const id = window.setInterval(tick, 1000)
    const onVisible = () => document.visibilityState === 'visible' && tick()
    document.addEventListener('visibilitychange', onVisible)
    const first = requestAnimationFrame(tick)
    return () => {
      window.clearInterval(id)
      cancelAnimationFrame(first)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [running])
  return now
}

export { IDLE }
