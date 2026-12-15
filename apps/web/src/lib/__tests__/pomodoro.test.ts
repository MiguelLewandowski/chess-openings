import { describe, expect, it } from 'vitest'
import { advancePomodoro, parsePomodoroState, remainingMs, startFocus, IDLE, type PomodoroState } from '@/lib/pomodoro'

const t0 = Date.UTC(2026, 11, 15, 13, 0)
const min = (m: number) => t0 + m * 60_000
const settings = { focusMinutes: 25, breakMinutes: 5 }

describe('startFocus', () => {
  it('starts a focus block that ends after the focus minutes', () => {
    const s = startFocus(settings, t0)
    expect(s).toMatchObject({ phase: 'focus', startedAt: t0, endsAt: min(25), breakMinutes: 5 })
    expect(remainingMs(s, min(10))).toBe(15 * 60_000)
  })
})

describe('advancePomodoro', () => {
  it('keeps the focus going before its end', () => {
    const s = startFocus(settings, t0)
    expect(advancePomodoro(s, min(24))).toEqual({ state: s, finishedFocus: null, breakOver: false })
  })

  it('turns into the break at the end of the focus and hands over the focus to be claimed', () => {
    const s = startFocus(settings, t0)
    const next = advancePomodoro(s, min(25.5))
    expect(next.finishedFocus).toEqual({ startedAt: t0, endedAt: min(25) })
    // The break counts from the end of the focus, even when the tab woke up late.
    expect(next.state).toMatchObject({ phase: 'break', startedAt: min(25), endsAt: min(30) })
  })

  it('works out what happened while the tab slept: focus and break both over', () => {
    const s = startFocus(settings, t0)
    const next = advancePomodoro(s, min(40))
    expect(next.finishedFocus).toEqual({ startedAt: t0, endedAt: min(25) })
    expect(next.breakOver).toBe(true)
    expect(next.state).toEqual(IDLE)
  })

  it('ends the break back to idle', () => {
    const brk: PomodoroState = { phase: 'break', startedAt: min(25), endsAt: min(30), focusMinutes: 25, breakMinutes: 5 }
    expect(advancePomodoro(brk, min(31))).toEqual({ state: IDLE, finishedFocus: null, breakOver: true })
  })
})

describe('parsePomodoroState', () => {
  it('reads back a stored state and refuses junk', () => {
    const s = startFocus(settings, t0)
    expect(parsePomodoroState(JSON.stringify(s))).toEqual(s)
    expect(parsePomodoroState('{"phase":"focus"}')).toEqual(IDLE)
    expect(parsePomodoroState(null)).toEqual(IDLE)
    expect(parsePomodoroState('not json')).toEqual(IDLE)
  })
})

describe('parsePomodoroSettings', () => {
  it('falls back to 25/5 for missing or invalid settings', async () => {
    const { parsePomodoroSettings } = await import('@/lib/pomodoro-store')
    expect(parsePomodoroSettings(null)).toEqual({ focusMinutes: 25, breakMinutes: 5 })
    expect(parsePomodoroSettings('{"focusMinutes":2,"breakMinutes":5}')).toEqual({ focusMinutes: 25, breakMinutes: 5 })
    expect(parsePomodoroSettings('{"focusMinutes":50,"breakMinutes":10}')).toEqual({ focusMinutes: 50, breakMinutes: 10 })
  })
})
