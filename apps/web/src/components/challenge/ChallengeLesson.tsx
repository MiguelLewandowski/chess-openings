'use client'

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { isRunOver, isSecondRound, nextChallenge, startRun, type Challenge, type ChallengeRun, type TrailProgress } from '@chess-openings/domain'
import type { LessonSkip } from '@/components/chess/LessonOpening'
import type { LessonPlace } from '@/components/chess/LessonSheet'
import { LookBackContext } from '@/components/chess/LookBackContext'
import { useBackCloses } from '@/hooks/useBackCloses'
import { answeredBefore } from '@/lib/challenge-look-back'
import { clearKeptRun, newRun, readKeptRun, saveKeptRun, type KeptRun, type Seen } from '@/lib/challenge-run'
import { readOnce } from '@/lib/lesson-run'
import { browserSessionStorage } from '@/lib/pending-completion'
import { ChallengePage } from './ChallengePage'
import { PastChallenge } from './PastChallenge'
import { PlayPage } from './PlayPage'
import { SeriesEnd } from './SeriesEnd'

const subscribeNothing = () => () => {}

export interface ChallengeLessonProps {
  exerciseId: string
  challenges: Challenge[]
  // What the lesson leaves the student with, on the last page.
  takeaway?: string | null
  place: LessonPlace
  // On the first page, for whoever does not need this lesson.
  skip?: LessonSkip | null
  nextUrl: string
  nextLabel: string
  trail?: TrailProgress | null
  trailStep?: string | null
  // Keeping the progress of a guest, on the last page.
  invite?: ReactNode
  // A strip above the page takes some of its height.
  notice?: boolean
}

// A lesson made of challenges: one per page, on the same board, and one result at the end.
export function ChallengeLesson(props: ChallengeLessonProps) {
  const { exerciseId, challenges } = props
  const count = challenges.length
  // Read once: from here on the tab's copy follows the lesson.
  const readKept = useMemo(() => readOnce(() => readKeptRun(browserSessionStorage(), exerciseId, count)), [exerciseId, count])
  const kept = useSyncExternalStore(subscribeNothing, readKept, () => null)
  return <Series key={kept ? 'kept' : 'new'} {...props} kept={kept} />
}

function Series({ kept, exerciseId, challenges, nextUrl, nextLabel, skip, ...props }: ChallengeLessonProps & { kept: KeptRun | null }) {
  const [{ attemptId, run, seen }, setKept] = useState(() => kept ?? newRun(startRun(challenges.length)))
  // Saving the lesson refreshes the page, which then knows another way on: the one it opened with stays.
  const [way] = useState({ nextUrl, nextLabel })
  // What the last challenge left on the board.
  const [left, setLeft] = useState<{ fen: string; lastMove: [string, string] | null }>({ fen: challenges[challenges.length - 1].fen, lastMove: null })
  // The first page keeps the focus where the browser put it.
  const [turned, setTurned] = useState(false)
  // The answered challenge the student is looking at, by its place, while the one on screen waits.
  const [past, setPast] = useState<number | null>(null)
  const live = useRef<HTMLDivElement>(null)
  const behind = answeredBefore(run, seen)
  const comeBack = () => setPast(null)
  useBackCloses(past !== null, comeBack)
  const looked = useRef(false)
  useEffect(() => {
    if (looked.current && past === null) live.current?.querySelector<HTMLElement>('[data-lesson-sheet]')?.focus({ preventScroll: true })
    looked.current = past !== null
  }, [past])

  useEffect(() => {
    // Nothing done yet. Saving it would also write over the kept run, which is read after this mounts.
    if (run.at === 0 && run.misses === 0 && !run.solved) return
    saveKeptRun(browserSessionStorage(), exerciseId, { attemptId, run, seen })
  }, [exerciseId, attemptId, run, seen])

  const pages = isRunOver(run) ? closing() : asked()
  const at = past === null ? -1 : behind.indexOf(past)
  const pastSeen = past === null ? null : seen[past]
  return (
    <>
      {/* What was chosen, tried or being played in the challenge on screen stays as it was. */}
      <div ref={live} className={pastSeen ? 'hidden' : 'contents'} inert={pastSeen !== null}>
        <LookBackContext value={() => (behind.length > 0 ? () => setPast(behind[behind.length - 1]) : null)}>{pages}</LookBackContext>
      </div>
      {past !== null && pastSeen && (
        <PastChallenge
          challenges={challenges}
          run={run}
          at={past}
          seen={pastSeen}
          place={props.place}
          notice={props.notice}
          onBefore={at > 0 ? () => setPast(behind[at - 1]) : undefined}
          onAfter={() => setPast(behind[at + 1] ?? null)}
          onReturn={comeBack}
        />
      )}
    </>
  )

  function closing() {
    return (
      <SeriesEnd
        {...props}
        {...way}
        exerciseId={exerciseId}
        attemptId={attemptId}
        run={run}
        side={challenges[run.order[run.order.length - 1]].side}
        left={left}
        onSaved={() => clearKeptRun(browserSessionStorage(), exerciseId)}
        onRestart={() => setKept(newRun(startRun(challenges.length)))}
      />
    )
  }
  function asked() {
    const place = run.order[run.at]
    const challenge = challenges[place]
    const page = {
      ...props,
      run,
      away: past !== null,
      again: isSecondRound(run),
      takeFocus: turned,
      onRun: (change: (run: ChallengeRun) => ChallengeRun) => setKept((now) => ({ ...now, run: change(now.run) })),
      onNext: (left: Seen) => {
        setLeft(left)
        setTurned(true)
        setKept((now) => ({ ...now, run: nextChallenge(now.run), seen: now.seen.map((was, i) => (i === place ? left : was)) }))
      },
    }
    return challenge.kind === 'play' ? <PlayPage key={run.at} {...page} challenge={challenge} /> : <ChallengePage key={run.at} {...page} skip={run.at === 0 && !turned ? skip : null} challenge={challenge} />
  }
}
