import type { PawnRank } from '../entities/LessonPawn'

// The beginner's trail as GET /trail returns it (see entities/BeginnerTrail). Names and goals of
// phases and steps live in the web's messages, by key: the API sends only keys and numbers.

// Where a step's button leads. The web turns it into an address.
export type TrailStepTarget =
  // The first lesson of the step not done yet (the first one when all are done); null when the
  // course is not in the library.
  | { kind: 'lesson'; lessonId: string | null }
  | { kind: 'puzzles'; theme: string }
  | { kind: 'coordinates' }
  | { kind: 'safety' }
  | { kind: 'bot'; level: string }
  | { kind: 'library' }
  | { kind: 'mistakes' }

export interface TrailStepView {
  key: string
  // About how long the step takes (a rough guide).
  minutes: number
  done: boolean
  // Progress towards the step, capped at the target (lessons done, puzzles solved, games won...).
  current: number
  target: number
  // What the two numbers count when it is not the step's usual measure: games of the app reviewed,
  // for whoever has no games elsewhere to bring.
  counts?: 'reviews'
  to: TrailStepTarget
}

// done: every step done · open: where the student is (or may well be) · ahead: shown dimmed,
// still open to anyone who clicks.
export type TrailPhaseState = 'done' | 'open' | 'ahead'

export interface TrailPhaseView {
  key: string
  rating: { from: number; to: number } | null
  state: TrailPhaseState
  doneSteps: number
  totalSteps: number
  steps: TrailStepView[]
}

// A lesson's pawn jumps from home to the 4th rank; the student's also stops on the 3rd.
export type TrailPawnRank = PawnRank | 3

// Where the student said they already know how the pieces move: on the first visit, on the way to
// the library, or on the trail itself, which they then follow past the rules.
export const KNOWS_MOVES = ['library', 'trail'] as const
export type KnowsMoves = (typeof KNOWS_MOVES)[number]

export interface TrailProgress {
  phases: TrailPhaseView[]
  // The first step not done, walking the phases in order; null when the trail is complete.
  next: { phase: string; step: string; to: TrailStepTarget } | null
  // The student's pawn: a square per phase closed, never back (see beginnerTrailProgress).
  pawn: TrailPawnRank
  doneSteps: number
  totalSteps: number
  // Something already counts (a lesson, a puzzle, a game): the dashboard shows the trail card.
  started: boolean
  // A lesson of an opening done: this student's day is in their notebooks, not on the trail.
  studiesOpenings: boolean
  // The answer kept in the account; null when never given.
  knowsMoves: KnowsMoves | null
}
