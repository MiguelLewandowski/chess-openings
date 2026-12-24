import { firstSentence, lessonPlanOf, reviewQuality, studentMoveCount, type ExerciseCompletion, type MoveSummary, type PracticeAttempt } from '@chess-openings/domain'
import type { ExerciseMove } from '@/store/GameStore'
import { coachComment } from './coach-message'
import { mainLine } from './lesson-reader'

// What a lesson leaves at its end: the idea to keep, and why each of its moves is played, in one
// sentence each. Both come from the theory (the practice carries no comments), so the server
// reads them once and the end screen only picks.
export interface LessonIdeas {
  // The first sentence of the lesson's plan; null for a lesson without one (rules, endings).
  idea: string | null
  // By the position after the move.
  reasons: Record<string, string>
}

export function lessonIdeas(theory: readonly Pick<MoveSummary, 'fen' | 'coachInsights'>[]): LessonIdeas {
  const reasons: Record<string, string> = {}
  let idea: string | null = null
  for (const move of theory) {
    const comment = coachComment(move)
    if (!comment) continue
    const plan = lessonPlanOf(comment)
    idea ??= plan && firstSentence(plan)
    // The plan is the lesson's, not a reason for its last move.
    const own = plan ? comment.replace(/\s+/g, ' ').slice(0, -plan.length).replace(/(Plano|Plan):\s*$/, '').trim() : comment
    if (own) reasons[move.fen] = firstSentence(own)
  }
  return { idea, reasons }
}

// The move to look at after a run that failed: the first one missed, or else the first one shown.
export function moveToKeep(
  moves: ExerciseMove[],
  { missed, helped }: { missed: readonly { move: number }[]; helped: readonly { move: number; help: 'piece' | 'answer' }[] },
): ExerciseMove | null {
  const number = missed[0]?.move ?? helped.find((h) => h.help === 'answer')?.move
  if (number === undefined) return null
  return mainLine(moves).filter((move) => !move.isOpponentResponse)[number - 1] ?? null
}

export type Verdict = 'fromMemory' | 'remembered' | 'almost' | 'lessonDone'

// The verdict is ready before the server answers, by the very rule it will use, so the title
// never changes under the reader's eyes. A tutorial teaches the rules: nothing to remember yet.
export function closingVerdict(completion: ExerciseCompletion | null, attempt: PracticeAttempt, moves: ExerciseMove[], reviewable: boolean): Verdict {
  const quality = completion?.quality ?? reviewQuality(attempt, reviewable ? studentMoveCount(moves) : undefined)
  if (quality < 3) return 'almost'
  if (!reviewable) return 'lessonDone'
  return quality === 5 ? 'fromMemory' : 'remembered'
}
