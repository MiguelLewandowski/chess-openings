import type { PomodoroSettings } from '@chess-openings/domain'

// The focus timer lives in the browser, as timestamps: the time left is always "end minus now",
// so a tab in the background (where timers are throttled) or a page change loses nothing. The
// server only judges the finished focus (see CompletePomodoro).

export type PomodoroPhase = 'idle' | 'focus' | 'break'

export interface PomodoroState {
  phase: PomodoroPhase
  // Epoch milliseconds of the current phase.
  startedAt: number
  endsAt: number
  focusMinutes: number
  breakMinutes: number
}

export const IDLE: PomodoroState = { phase: 'idle', startedAt: 0, endsAt: 0, focusMinutes: 0, breakMinutes: 0 }

export interface FinishedFocus {
  startedAt: number
  endedAt: number
}

export function startFocus({ focusMinutes, breakMinutes }: PomodoroSettings, now: number): PomodoroState {
  return { phase: 'focus', startedAt: now, endsAt: now + focusMinutes * 60_000, focusMinutes, breakMinutes }
}

export function remainingMs(state: PomodoroState, now: number): number {
  return state.phase === 'idle' ? 0 : Math.max(0, state.endsAt - now)
}

// Moves the timer to where the clock says it is. A focus that ended is handed over once (to be
// claimed) and becomes the break; the break counts from the end of the focus, not from when the
// tab noticed.
export function advancePomodoro(
  state: PomodoroState,
  now: number,
): { state: PomodoroState; finishedFocus: FinishedFocus | null; breakOver: boolean } {
  if (state.phase === 'idle' || now < state.endsAt) return { state, finishedFocus: null, breakOver: false }

  if (state.phase === 'focus') {
    const finishedFocus = { startedAt: state.startedAt, endedAt: state.endsAt }
    const pause: PomodoroState = { ...state, phase: 'break', startedAt: state.endsAt, endsAt: state.endsAt + state.breakMinutes * 60_000 }
    if (now < pause.endsAt) return { state: pause, finishedFocus, breakOver: false }
    return { state: IDLE, finishedFocus, breakOver: true }
  }

  return { state: IDLE, finishedFocus: null, breakOver: true }
}

const isTime = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0

export function parsePomodoroState(raw: string | null): PomodoroState {
  if (!raw) return IDLE
  try {
    const v = JSON.parse(raw) as Record<string, unknown>
    if ((v.phase === 'focus' || v.phase === 'break') && isTime(v.startedAt) && isTime(v.endsAt) && isTime(v.focusMinutes) && isTime(v.breakMinutes)) {
      return { phase: v.phase, startedAt: v.startedAt, endsAt: v.endsAt, focusMinutes: v.focusMinutes, breakMinutes: v.breakMinutes }
    }
  } catch {
    // Damaged entry: start clean.
  }
  return IDLE
}

// "18:05": minutes and seconds left, rounded up so 0:00 only shows at the end.
export function formatClock(ms: number): string {
  const total = Math.ceil(ms / 1000)
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${m}:${String(s).padStart(2, '0')}`
}
