'use client'

import { useEffect, useRef, useState, type RefObject } from 'react'
import { useGameStore } from '@/store/GameStore'
import { useEngineEvaluation } from '@/hooks/useEngineEvaluation'
import { useI18n } from '@/i18n/client'
import { format } from '@/i18n/format'
import { cn } from '@/lib/cn'
import { fromStoredCp, showsEvalBar } from '@/lib/eval-bar'
import { evaluationWords } from '@/lib/lesson-reader'

// Low on purpose: the lesson only needs a rough verdict, and it runs on every move.
const LESSON_DEPTH = 12

// How the engine sees the position, in words with the number beside them ("Posição equilibrada
// (+0,3)"). The words replace the old evaluation bar, which a beginner could not read. It lives
// folded under the move's comment ("Ver mais", see LessonReader): a beginner learning the line does
// not need it on every move. The engine is quiet during practice (see `showsEvalBar`) and runs
// only while the fold is open.
export default function DiagramCaption({ className }: { className?: string }) {
  const ref = useRef<HTMLParagraphElement>(null)
  const displayed = useDisplayed(ref)
  const { t, locale } = useI18n()
  const exerciseMoves = useGameStore((s) => s.exerciseMoves)
  const currentNodeId = useGameStore((s) => s.currentNodeId)
  const mode = useGameStore((s) => s.mode)
  const status = useGameStore((s) => s.status)
  const initialFen = useGameStore((s) => s.initialFen)

  const node = currentNodeId ? exerciseMoves.find((m) => m.id === currentNodeId) : undefined
  const fen = node ? node.fen : initialFen
  const stored = node?.absoluteCp ?? null

  const shown = showsEvalBar(mode, status)
  const computed = useEngineEvaluation(fen, { enabled: displayed && shown && stored === null && fen !== '', depth: LESSON_DEPTH })
  const evaluation = stored !== null ? fromStoredCp(stored) : computed

  const m = t.lesson.reader
  let verdict: string | null = null
  if (evaluation) {
    const words = evaluationWords(evaluation, locale)
    const phrase = words.level === 'equal' ? m.evaluation.equal : m.evaluation[words.level][words.side ?? 'white']
    verdict = words.level === 'mate' || words.level === 'mated'
      ? format(phrase, { value: words.value })
      : `${phrase} (${words.value})`
  }

  return (
    // Kept in the page (hidden) while the engine is quiet, so its size is watched from the start.
    <p ref={ref} hidden={!shown} className={cn('text-caption text-ink-600 tabular-nums', className)} title={m.evaluation.title}>
      {shown ? verdict ?? t.chess.evalBar.computing : null}
    </p>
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
