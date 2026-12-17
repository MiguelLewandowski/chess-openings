'use client'

import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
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
// Two places, one per layout: under the board on a phone (`figure`, the verdict only) and, beside
// the page, inside the page under the move (`panel`), so the board takes the whole height. Both are
// mounted and CSS shows one; only the one on screen runs the engine.
export default function DiagramCaption({ className, variant = 'figure' }: { className?: string; variant?: 'figure' | 'panel' }) {
  const ref = useRef<HTMLElement>(null)
  const displayed = useDisplayed(ref)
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
  const computed = useEngineEvaluation(fen, { enabled: displayed && shown && stored === null && fen !== '', depth: LESSON_DEPTH })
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

  if (variant === 'panel') {
    // The move is written large right above it, so beside the page the caption is the verdict.
    return (
      <p
        ref={ref as RefObject<HTMLParagraphElement>}
        className={cn('hidden @4xl:block mt-0.5 min-h-6 text-caption text-ink-500 tabular-nums', !shown && 'invisible', className)}
        aria-hidden={!shown || undefined}
        title={shown ? m.evaluation.title : undefined}
      >
        {shown ? verdict ?? t.chess.evalBar.computing : ' '}
      </p>
    )
  }

  return (
    // Beside the page the caption is one line (the lesson's height is counted to fit the screen):
    // "Diagrama 2 · depois de 1...d5 · Posição equilibrada (+0,3)".
    <figcaption ref={ref} className={cn('mt-1.5 text-center @4xl:mt-2 @4xl:flex @4xl:h-6 @4xl:items-center @4xl:justify-center @4xl:gap-x-2 @4xl:overflow-hidden @4xl:whitespace-nowrap', className)}>
      {/* On a phone the move is already written large beside the comment: the caption keeps only the verdict. */}
      <span className="hidden @4xl:inline font-display italic text-caption text-ink-600">{title}</span>
      {shown && <span aria-hidden className="hidden @4xl:inline text-caption text-ink-500">·</span>}
      {/* During practice the line is kept (invisible) beside the page so the board never moves;
          on a phone, where every line counts, it goes away. */}
      <span
        className={cn('mt-0.5 block min-h-5 text-caption text-ink-500 tabular-nums @4xl:mt-0 @4xl:inline @4xl:min-h-0 @4xl:min-w-0 @4xl:truncate', !shown && 'invisible @max-4xl:hidden')}
        aria-hidden={!shown || undefined}
        title={shown ? m.evaluation.title : undefined}
      >
        {shown ? verdict ?? t.chess.evalBar.computing : ' '}
      </span>
    </figcaption>
  )
}

// Whether the element is laid out (not under `display: none`). ResizeObserver reports a hidden
// element as 0x0, and reports again when a layout change shows or hides it.
function useDisplayed(ref: RefObject<HTMLElement | null>): boolean {
  const [displayed, setDisplayed] = useState(false)
  useEffect(() => {
    const element = ref.current
    if (!element || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => setDisplayed(element.getClientRects().length > 0))
    observer.observe(element)
    return () => observer.disconnect()
  }, [ref])
  return displayed
}
