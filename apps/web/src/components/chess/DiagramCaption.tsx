'use client'

import { useMemo } from 'react'
import { useGameStore } from '@/store/GameStore'
import { useEngineEvaluation } from '@/hooks/useEngineEvaluation'
import { useI18n } from '@/i18n/client'
import { format } from '@/i18n/format'
import { cn } from '@/lib/cn'
import { ChessWrapper } from '@/lib/chess'
import { fromStoredCp, showsEvalBar } from '@/lib/eval-bar'
import { diagramCaption, evaluationWords, mainLine } from '@/lib/lesson-reader'
import { formatMoves, useNotationStyle } from '@/lib/notation-preference'
import { useCourseLanguage } from './CourseLanguage'

// Low on purpose: the lesson only needs a rough verdict, and it runs on every move.
const LESSON_DEPTH = 12

// The board as a book's illustration: "Diagrama 7 · depois de 4.Bd3", and under it how the
// engine sees the position, in words with the number beside them. The words replace the old
// evaluation bar, which a beginner could not read. The engine is quiet during practice (see
// `showsEvalBar`); the line keeps its height so the board never moves.
export default function DiagramCaption({ className }: { className?: string }) {
  const { t, locale } = useI18n()
  const courseLanguage = useCourseLanguage()
  const style = useNotationStyle()
  const exerciseMoves = useGameStore((s) => s.exerciseMoves)
  const currentNodeId = useGameStore((s) => s.currentNodeId)
  const mode = useGameStore((s) => s.mode)
  const status = useGameStore((s) => s.status)
  const initialFen = useGameStore((s) => s.initialFen)

  const line = useMemo(() => mainLine(exerciseMoves), [exerciseMoves])
  const caption = diagramCaption(line, currentNodeId, courseLanguage)
  const node = currentNodeId ? exerciseMoves.find((m) => m.id === currentNodeId) : undefined
  const fen = node ? node.fen : initialFen
  const stored = node?.absoluteCp ?? null

  const shown = showsEvalBar(mode, status)
  const computed = useEngineEvaluation(fen, { enabled: shown && stored === null && fen !== '', depth: LESSON_DEPTH })
  const evaluation = stored !== null ? fromStoredCp(stored) : computed

  const m = t.lesson.reader
  const title = caption
    ? format(m.diagram, { number: caption.number, move: formatMoves(caption.move, style, courseLanguage) })
    : initialFen === ChessWrapper.STARTING_FEN || initialFen === '' ? m.start : m.startCard

  let verdict: string | null = null
  if (evaluation) {
    const words = evaluationWords(evaluation, locale)
    const phrase = words.level === 'equal' ? m.evaluation.equal : m.evaluation[words.level][words.side ?? 'white']
    verdict = words.level === 'mate' || words.level === 'mated'
      ? format(phrase, { value: words.value })
      : `${phrase} (${words.value})`
  }

  return (
    <figcaption className={cn('mt-1.5 @4xl:mt-3 text-center', className)}>
      {/* On a phone the move is already written large beside the comment: the caption keeps only the verdict. */}
      <span className="hidden @4xl:block font-display italic text-caption text-ink-700">{title}</span>
      {/* During practice the line is kept (invisible) beside the page so the board never moves;
          on a phone, where every line counts, it goes away. */}
      <span
        className={cn('mt-0.5 block min-h-5 text-caption text-ink-700 tabular-nums', !shown && 'invisible @max-4xl:hidden')}
        aria-hidden={!shown || undefined}
        title={shown ? m.evaluation.title : undefined}
      >
        {shown ? verdict ?? t.chess.evalBar.computing : ' '}
      </span>
    </figcaption>
  )
}
