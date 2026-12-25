'use client'

import Link from 'next/link'
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { runAttempt, type ChallengeRun } from '@chess-openings/domain'
import { completeExerciseAction } from '@/app/actions/progress.actions'
import { ChessBoard } from '@/components/chess/board/ChessBoard'
import { LessonSheet } from '@/components/chess/LessonSheet'
import { PhaseClosedNote, TrailNextButton, useTrailAdvance } from '@/components/trail/TrailNext'
import { useI18n } from '@/i18n/client'
import { format } from '@/i18n/format'
import type { Square } from '@/lib/board/squares'
import { ChessWrapper } from '@/lib/chess'
import { COMPLETION_TIMEOUT_MS, isStaleDeploymentError, retryStep, withTimeout, type CompletionFailure } from '@/lib/pending-completion'
import { sounds } from '@/lib/sound'
import { ChallengeFrame, boardSide } from './ChallengeFrame'
import type { ChallengeLessonProps } from './ChallengeLesson'
import { SeriesMarks } from './SeriesMarks'

interface SeriesEndProps extends Omit<ChallengeLessonProps, 'challenges'> {
  attemptId: string
  run: ChallengeRun
  side: 'WHITE' | 'BLACK'
  left: { fen: string; lastMove: [string, string] | null }
  onSaved: () => void
  onRestart: () => void
}

// The last page: the sentence that stays, how it went and one way on.
export function SeriesEnd({ exerciseId, attemptId, run, side, left, takeaway, place, nextUrl, nextLabel, trail, trailStep, invite, notice, onSaved, onRestart }: SeriesEndProps) {
  const { t } = useI18n()
  const c = t.challenge.end
  const { onTrail, read, refresh } = useTrailAdvance(trail)
  const { failure, send } = useReport({ exerciseId, attemptId, run }, () => {
    onSaved()
    if (onTrail) void refresh()
  })
  const total = run.results.length
  const clean = run.results.filter((result) => result === 'clean').length

  const takeawayId = useId()
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    heading.current?.focus({ preventScroll: true })
    const chord = window.setTimeout(sounds.complete, 200)
    return () => window.clearTimeout(chord)
  }, [])

  return (
    <ChallengeFrame closing notice={notice} board={<ChessBoard fen={left.fen} side={boardSide({ side })} lastMove={left.lastMove as [Square, Square] | null} check={ChessWrapper.isCheck(left.fen)} />}>
      <LessonSheet
        place={place}
        page="closing"
        foot={
          <>
            {failure ? (
              <button type="button" className="ls-button" data-go data-onward onClick={send}>
                {c.retry}
              </button>
            ) : onTrail ? (
              <TrailNextButton read={read} from={trailStep} className="ls-button h-auto! min-h-12 whitespace-normal!" />
            ) : (
              <Link href={nextUrl} className="ls-button" data-go data-onward>
                {nextLabel}
                <ChevronRight aria-hidden />
              </Link>
            )}
            <div className="ls-second">
              {invite}
              <button type="button" className="ls-link" data-soft data-end onClick={onRestart}>
                {c.restart}
              </button>
            </div>
          </>
        }
      >
        <section className="ls-close ls-enter">
          <SeriesMarks run={run} />
          {/* The focus lands on the title, and the sentence is read with it. */}
          <h2 ref={heading} tabIndex={-1} aria-describedby={takeaway ? takeawayId : undefined} className="ls-title">
            {c.title}
          </h2>
          {takeaway && (
            <p id={takeawayId} className="ch-reply">
              {takeaway}
            </p>
          )}
          <p className={takeaway ? 'ls-aside' : 'ls-voice'}>{clean === total ? c.clean : format(c.some, { clean, total })}</p>
          <p className="ls-tidings" role="status">
            {failure && c.failed}
          </p>
          <PhaseClosedNote read={read} />
        </section>
      </LessonSheet>
    </ChallengeFrame>
  )
}

// One report for the lesson. The id names the run: sent again, it counts once.
function useReport({ exerciseId, attemptId, run }: { exerciseId: string; attemptId: string; run: ChallengeRun }, onSaved: () => void) {
  const [failure, setFailure] = useState<CompletionFailure | null>(null)
  const sent = useRef(false)
  const saved = useRef(onSaved)
  useEffect(() => {
    saved.current = onSaved
  })

  const report = useCallback(() => {
    const failed = (reason: CompletionFailure['reason']) => setFailure((now) => ({ reason, count: (now?.count ?? 0) + 1 }))
    withTimeout(completeExerciseAction(exerciseId, runAttempt(run), attemptId), COMPLETION_TIMEOUT_MS).then(
      (completion) => {
        if (!completion) return failed('error')
        setFailure(null)
        saved.current()
      },
      (error: unknown) => failed(isStaleDeploymentError(error) ? 'stale' : 'error'),
    )
  }, [exerciseId, attemptId, run])

  useEffect(() => {
    if (sent.current) return
    sent.current = true
    report()
  }, [report])

  // The run is still in the tab: a reload sends it again.
  const send = () => (failure && retryStep(failure) === 'reload' ? window.location.reload() : report())
  return { failure, send }
}
