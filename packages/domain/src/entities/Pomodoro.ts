// Pomodoro: blocks of focus with short breaks (Francesco Cirillo's 25/5). A finished focus pays
// a small bonus, but only when an exercise was finished inside it: like Forest, only the
// completed session counts, and here the timer alone is not study. Nothing is lost by stopping.
export interface PomodoroSettings {
  focusMinutes: number
  breakMinutes: number
}

export const POMODORO_DEFAULTS: PomodoroSettings = { focusMinutes: 25, breakMinutes: 5 }
export const MIN_FOCUS_MINUTES = 15
export const MAX_FOCUS_MINUTES = 60
export const MAX_BREAK_MINUTES = 30
export const POMODORO_BONUS_XP = 5
// The browser and the server clocks differ a little.
const CLOCK_SLACK_MS = 30_000
// A focus claimed much later (a tab left open overnight) is not paid.
const CLAIM_WINDOW_MS = 12 * 60 * 60_000

export function isValidPomodoroSettings({ focusMinutes, breakMinutes }: PomodoroSettings): boolean {
  return (
    Number.isInteger(focusMinutes) &&
    Number.isInteger(breakMinutes) &&
    focusMinutes >= MIN_FOCUS_MINUTES &&
    focusMinutes <= MAX_FOCUS_MINUTES &&
    breakMinutes >= 1 &&
    breakMinutes <= MAX_BREAK_MINUTES
  )
}

export type PomodoroRefusal = 'too-short' | 'not-finished' | 'no-practice' | 'overlap' | 'stale'

export type PomodoroVerdict = { counted: true; xp: number } | { counted: false; xp: 0; reason: PomodoroRefusal }

export interface PomodoroClaim {
  startedAt: Date
  endedAt: Date
  now: Date
  // Practice runs the student finished between startedAt and endedAt.
  practicesInWindow: number
  // Another counted focus already covers part of these minutes.
  overlapping: boolean
}

export function judgePomodoro({ startedAt, endedAt, now, practicesInWindow, overlapping }: PomodoroClaim): PomodoroVerdict {
  const refuse = (reason: PomodoroRefusal): PomodoroVerdict => ({ counted: false, xp: 0, reason })
  const length = endedAt.getTime() - startedAt.getTime()
  if (length < MIN_FOCUS_MINUTES * 60_000 - CLOCK_SLACK_MS) return refuse('too-short')
  if (now.getTime() < endedAt.getTime() - CLOCK_SLACK_MS) return refuse('not-finished')
  if (now.getTime() - endedAt.getTime() > CLAIM_WINDOW_MS) return refuse('stale')
  if (overlapping) return refuse('overlap')
  if (practicesInWindow < 1) return refuse('no-practice')
  return { counted: true, xp: POMODORO_BONUS_XP }
}
