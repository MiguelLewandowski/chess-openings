import type { PuzzleResult } from './PuzzleRating'
import { PUZZLE_SOLVED_XP } from './PuzzleRating'

// The safety drill ("is it safe?"): below 1000 the games are decided by pieces left hanging, so
// the student learns to look, before every move, at what each side can capture. The answer is
// computed, never written by hand: the board rules (an adapter) list the captures on each
// piece's square, and the static exchange below says whether taking it wins material.

// win: the opponent's pieces the student can win (the student to move).
// protect: the student's pieces the opponent can win (the opponent to move).
// threat: the opponent just moved; which of the student's pieces does that move put in danger?
export const SAFETY_KINDS = ['win', 'protect', 'threat'] as const
export type SafetyKind = (typeof SAFETY_KINDS)[number]

export function isSafetyKind(value: string): value is SafetyKind {
  return (SAFETY_KINDS as readonly string[]).includes(value)
}

export type SafetyPiece = 'p' | 'n' | 'b' | 'r' | 'q' | 'k'
export type SafetyColor = 'w' | 'b'

// The usual beginner's values. The king is never captured, so its value never counts.
export const SAFETY_PIECE_VALUES: Record<SafetyPiece, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }

// Taking must win at least a pawn: a trade of equals is not "a piece in danger".
export const SAFETY_MIN_GAIN = 1
// More than three pieces in danger is a mess, not a lesson; none is not a question.
export const SAFETY_MAX_TARGETS = 3

// The static exchange on one square: `captures` are the pieces that take there in turn, the
// attacker's first, each side using its least valuable piece. Either side may stop when going on
// would lose; the result is what the first side wins (0 when it should not take at all).
export function exchangeGain(target: SafetyPiece, captures: readonly SafetyPiece[]): number {
  if (captures.length === 0) return 0
  // The piece taken at each step: the target, then each capturer but the last (no one takes it).
  const taken = [target, ...captures.slice(0, -1)].map((p) => SAFETY_PIECE_VALUES[p])
  let gain = 0
  for (let i = taken.length - 1; i >= 0; i--) gain = taken[i] - Math.max(0, gain)
  return Math.max(0, gain)
}

export function isInDanger(target: SafetyPiece, captures: readonly SafetyPiece[]): boolean {
  return exchangeGain(target, captures) >= SAFETY_MIN_GAIN
}

export type SafetyTargetsVerdict = 'ok' | 'empty' | 'crowded'

export function judgeSafetyTargets(targets: readonly string[]): SafetyTargetsVerdict {
  if (targets.length === 0) return 'empty'
  if (targets.length > SAFETY_MAX_TARGETS) return 'crowded'
  return 'ok'
}

export interface SafetyGrade {
  result: Extract<PuzzleResult, 'solved' | 'failed'>
  // Pieces in danger the student did not tap, and safe ones they tapped.
  missed: string[]
  extra: string[]
}

// All of them and nothing else: a half-done safety check still loses the piece in the game.
export function gradeSafetyAnswer(answer: readonly string[], tapped: readonly string[]): SafetyGrade {
  const want = new Set(answer)
  const got = new Set(tapped)
  const missed = [...want].filter((s) => !got.has(s)).sort()
  const extra = [...got].filter((s) => !want.has(s)).sort()
  return { result: missed.length === 0 && extra.length === 0 ? 'solved' : 'failed', missed, extra }
}

// Like a puzzle, and only when the card is due: practising it again early is extra training. The
// cap of the day is the puzzles' (PuzzleLimits): it is the same tactics training.
export function safetyDrillXp(result: PuzzleResult, due: boolean): number {
  return due && result === 'solved' ? PUZZLE_SOLVED_XP : 0
}

// SM-2 quality: a miss comes back tomorrow, a clean answer is spaced out.
export const SAFETY_QUALITY: Record<SafetyGrade['result'], number> = { solved: 5, failed: 1 }

// The new cards take turns among the three questions.
export function safetyKindFor(cardsSoFar: number): SafetyKind {
  return SAFETY_KINDS[cardsSoFar % SAFETY_KINDS.length]
}
