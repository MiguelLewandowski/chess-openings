import type { MoveChallenge } from './Challenge'
import type { PracticeAttempt } from './PracticeScore'

// The run through a lesson of challenges: which one is on screen, how much help it gives by now
// and what is reported at the end. Nobody gets stuck: the help grows with each miss, and what
// did not come out by itself is asked once more after the last challenge.

// How a challenge went the first time it was asked, from best to worst.
export const CHALLENGE_RESULTS = ['clean', 'missed', 'piece', 'shown'] as const
export type ChallengeResult = (typeof CHALLENGE_RESULTS)[number]

// What the board gives away: which piece moves, then the whole answer.
export type ChallengeHelp = 'none' | 'piece' | 'answer'

const PIECE_AFTER_MISSES = 2
const ANSWER_AFTER_MISSES = 3

export interface ChallengeRun {
  // The challenges in the order they are asked, by their place in the lesson.
  order: number[]
  at: number
  misses: number
  // The one on screen is answered: its proof is on the board.
  solved: boolean
  // By place in the lesson; null while it was not answered.
  results: (ChallengeResult | null)[]
}

export function startRun(count: number): ChallengeRun {
  return { order: Array.from({ length: count }, (_, i) => i), at: 0, misses: 0, solved: false, results: Array.from({ length: count }, () => null) }
}

export const isRunOver = (run: ChallengeRun): boolean => run.at >= run.order.length

export const isSecondRound = (run: ChallengeRun): boolean => run.at >= run.results.length

// It did not come out by itself, and its second time is still to come: its answer stays hidden.
export function isStillAsked(run: ChallengeRun, place: number): boolean {
  return run.results[place] !== 'clean' && (!isSecondRound(run) || run.order.includes(place, run.at))
}

export function challengeHelp({ misses }: ChallengeRun): ChallengeHelp {
  return misses >= ANSWER_AFTER_MISSES ? 'answer' : misses >= PIECE_AFTER_MISSES ? 'piece' : 'none'
}

// An impossible move brings the help closer, but it is not a wrong answer: who never held a
// piece is still learning how it walks.
export function missChallenge(run: ChallengeRun, { impossible = false } = {}): ChallengeRun {
  if (run.solved || isRunOver(run)) return run
  const next = { ...run, misses: run.misses + 1 }
  const help = challengeHelp(next)
  return record(next, help === 'answer' ? 'shown' : help === 'piece' ? 'piece' : impossible ? 'clean' : 'missed')
}

// The student asked: the next help comes without a miss.
export function askHelp(run: ChallengeRun): ChallengeRun {
  return missChallenge({ ...run, misses: Math.max(run.misses, PIECE_AFTER_MISSES - 1) }, { impossible: true })
}

export function solveChallenge(run: ChallengeRun): ChallengeRun {
  if (run.solved || isRunOver(run)) return run
  return { ...record(run, 'clean'), solved: true }
}

export function nextChallenge(run: ChallengeRun): ChallengeRun {
  if (!run.solved) return run
  const lastOfFirstRound = run.at === run.results.length - 1
  const again = lastOfFirstRound ? run.results.flatMap((result, i) => (result === 'clean' ? [] : [i])) : []
  return { ...run, order: [...run.order, ...again], at: run.at + 1, misses: 0, solved: false }
}

// Only the first time counts, and only for the worse.
function record(run: ChallengeRun, result: ChallengeResult): ChallengeRun {
  if (isSecondRound(run)) return run
  const place = run.order[run.at]
  const before = run.results[place]
  if (before !== null && CHALLENGE_RESULTS.indexOf(before) >= CHALLENGE_RESULTS.indexOf(result)) return run
  return { ...run, results: run.results.map((r, i) => (i === place ? result : r)) }
}

// One report for the whole lesson: a challenge counts once, by the most help it took.
export function runAttempt({ results }: ChallengeRun): PracticeAttempt {
  const count = (result: ChallengeResult) => results.filter((r) => r === result).length
  let bestCombo = 0
  let combo = 0
  for (const result of results) {
    combo = result === 'clean' ? combo + 1 : 0
    bestCombo = Math.max(bestCombo, combo)
  }
  return { mistakes: count('missed'), pieceHints: count('piece'), revealedMoves: count('shown'), bestCombo }
}

// A run kept by the browser, for a page that reloads. Null when it is damaged or belongs to a
// lesson that has changed. One already answered goes on to the next.
export function parseRun(raw: unknown, count: number): ChallengeRun | null {
  if (typeof raw !== 'object' || raw === null) return null
  const { order, at, misses, solved, results } = raw as Record<string, unknown>
  const isPlace = (value: unknown): value is number => isCount(value) && value < count
  if (!Array.isArray(order) || !order.every(isPlace) || order.length < count) return null
  if (!isCount(at) || at > order.length || !isCount(misses) || typeof solved !== 'boolean') return null
  const isResult = (value: unknown) => value === null || (CHALLENGE_RESULTS as readonly unknown[]).includes(value)
  if (!Array.isArray(results) || results.length !== count || !results.every(isResult)) return null
  return nextChallenge({ order, at, misses, solved, results })
}

const isCount = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0

// A mate is right whatever was asked: nobody is told that winning the game was wrong.
export function isRightMove({ accept }: Pick<MoveChallenge, 'accept'>, san: string): boolean {
  return accept.includes(san) || san.endsWith('#')
}
