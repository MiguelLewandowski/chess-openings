import { describe, it, expect } from 'vitest'
import {
  MIN_FOCUS_MINUTES,
  POMODORO_BONUS_XP,
  POMODORO_DEFAULTS,
  isValidPomodoroSettings,
  judgePomodoro,
} from '../Pomodoro'

const start = new Date(2026, 11, 15, 10, 0)
const minutes = (m: number) => new Date(start.getTime() + m * 60_000)
const ok = { startedAt: start, endedAt: minutes(25), now: minutes(25.2), practicesInWindow: 1, overlapping: false }

describe('isValidPomodoroSettings', () => {
  it('should accept the classic 25/5 and reasonable variations', () => {
    expect(isValidPomodoroSettings(POMODORO_DEFAULTS)).toBe(true)
    expect(isValidPomodoroSettings({ focusMinutes: 50, breakMinutes: 10 })).toBe(true)
  })

  it('should refuse a focus too short to be a pomodoro or absurd values', () => {
    expect(isValidPomodoroSettings({ focusMinutes: MIN_FOCUS_MINUTES - 1, breakMinutes: 5 })).toBe(false)
    expect(isValidPomodoroSettings({ focusMinutes: 25, breakMinutes: 0 })).toBe(false)
    expect(isValidPomodoroSettings({ focusMinutes: 500, breakMinutes: 5 })).toBe(false)
  })
})

describe('judgePomodoro', () => {
  it('should pay the bonus for a full focus with an exercise finished in it', () => {
    expect(judgePomodoro(ok)).toEqual({ counted: true, xp: POMODORO_BONUS_XP })
  })

  it('should not pay a focus with no exercise finished (the timer alone is not study)', () => {
    expect(judgePomodoro({ ...ok, practicesInWindow: 0 })).toEqual({ counted: false, xp: 0, reason: 'no-practice' })
  })

  it('should not pay a focus shorter than the minimum', () => {
    expect(judgePomodoro({ ...ok, endedAt: minutes(MIN_FOCUS_MINUTES - 1) })).toMatchObject({ counted: false, reason: 'too-short' })
  })

  it('should not pay a focus that has not ended yet', () => {
    expect(judgePomodoro({ ...ok, now: minutes(20) })).toMatchObject({ counted: false, reason: 'not-finished' })
  })

  it('should tolerate a few seconds of clock difference', () => {
    expect(judgePomodoro({ ...ok, now: minutes(24.8) })).toMatchObject({ counted: true })
  })

  it('should not pay the same minutes twice', () => {
    expect(judgePomodoro({ ...ok, overlapping: true })).toMatchObject({ counted: false, reason: 'overlap' })
  })

  it('should not pay a focus claimed long after it ended', () => {
    expect(judgePomodoro({ ...ok, now: minutes(25 + 60 * 13) })).toMatchObject({ counted: false, reason: 'stale' })
  })
})
