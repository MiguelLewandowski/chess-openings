import { PUZZLE_MIN_SOLVE_MS } from '@chess-openings/domain'

// The API refuses an answer that comes under PUZZLE_MIN_SOLVE_MS after the card was served (no
// one reads and answers that fast). A quick student is no cheat: the answer waits here until the
// time has passed since the card showed up (served earlier still), so it is never lost.
const MARGIN_MS = 150

export function answerDelayMs(shownAt: number, now: number): number {
  return Math.max(0, PUZZLE_MIN_SOLVE_MS + MARGIN_MS - (now - shownAt))
}

// "API error 503: {...retryAfterSeconds: 45}" → 45: how long the platform queue asks to wait.
export function retryAfterSeconds(error: unknown): number | null {
  if (!(error instanceof Error)) return null
  const match = /"retryAfterSeconds"\s*:\s*(\d+)/.exec(error.message)
  return match ? Number(match[1]) : null
}
