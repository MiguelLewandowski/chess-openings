import { isRunOver, isStillAsked, type Challenge, type ChallengeRun } from '@chess-openings/domain'
import type { Seen } from './challenge-run'

// Why an answered challenge shows its question alone: it comes back at the end of the lesson, or it
// would answer the one asked now, being about the same position or naming all the squares it asks for.
export type HeldAnswer = 'again' | 'answer' | null

// The challenges already answered, in the order the student met them, without the one on screen.
export function answeredBefore(run: ChallengeRun, seen: readonly (Seen | null)[]): number[] {
  const now = isRunOver(run) ? -1 : run.order[run.at]
  return run.results.flatMap((_, place) => (place !== now && seen[place] ? [place] : []))
}

const boardOf = (fen: string) => fen.split(' ')[0]

// `said`: what was told when that challenge was answered.
export function heldAnswer(run: ChallengeRun, challenges: readonly Challenge[], place: number, said: string): HeldAnswer {
  if (isStillAsked(run, place)) return 'again'
  if (isRunOver(run) || run.solved) return null
  const now = challenges[run.order[run.at]]
  const past = challenges[place]
  if (boardOf(now.fen) === boardOf(past.fen)) return 'answer'
  const words = `${past.ask} ${said}`
  return now.kind === 'squares' && now.squares.every((square) => words.includes(square)) ? 'answer' : null
}
