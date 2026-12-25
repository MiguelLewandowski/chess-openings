import type { ExerciseMove } from '@/store/GameStore'
import { moveLabel } from '@/lib/coach-message'
import { formatMoves, useNotationStyle } from '@/lib/notation-preference'
import { useCourseLanguage } from '@/components/chess/CourseLanguage'

// A move written for the student: numbered, in the course's letters, or in words.
export function useMoveLabel(): (move: Pick<ExerciseMove, 'san' | 'fen'>) => string {
  const courseLanguage = useCourseLanguage()
  const style = useNotationStyle()
  return (move) => formatMoves(moveLabel(move.san, move.fen, courseLanguage), style, courseLanguage)
}
