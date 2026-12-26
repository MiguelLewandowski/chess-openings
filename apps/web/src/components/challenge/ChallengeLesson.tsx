'use client'

import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react'
import { isRunOver, isSecondRound, nextChallenge, startRun, type Challenge, type ChallengeRun, type TrailProgress } from '@chess-openings/domain'
import type { LessonSkip } from '@/components/chess/LessonOpening'
import type { LessonPlace } from '@/components/chess/LessonSheet'
import { clearKeptRun, newRun, readKeptRun, saveKeptRun, type KeptRun } from '@/lib/challenge-run'
import { readOnce } from '@/lib/lesson-run'
import { browserSessionStorage } from '@/lib/pending-completion'
import { ChallengePage } from './ChallengePage'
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
  const [{ attemptId, run }, setKept] = useState(() => kept ?? newRun(startRun(challenges.length)))
  // Saving the lesson refreshes the page, which then knows another way on: the one it opened with stays.
  const [way] = useState({ nextUrl, nextLabel })
  // What the last challenge left on the board.
  const [left, setLeft] = useState<{ fen: string; lastMove: [string, string] | null }>({ fen: challenges[challenges.length - 1].fen, lastMove: null })
  // The first page keeps the focus where the browser put it.
  const [turned, setTurned] = useState(false)
  const over = isRunOver(run)

  useEffect(() => {
    // Nothing done yet. Saving it would also write over the kept run, which is read after this mounts.
    if (run.at === 0 && run.misses === 0 && !run.solved) return
    saveKeptRun(browserSessionStorage(), exerciseId, { attemptId, run })
  }, [exerciseId, attemptId, run])

  if (over) {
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
  const challenge = challenges[run.order[run.at]]
  const page = {
    ...props,
    run,
    again: isSecondRound(run),
    takeFocus: turned,
    onRun: (change: (run: ChallengeRun) => ChallengeRun) => setKept((now) => ({ ...now, run: change(now.run) })),
    onNext: (board: typeof left) => {
      setLeft(board)
      setTurned(true)
      setKept((now) => ({ ...now, run: nextChallenge(now.run) }))
    },
  }
  return challenge.kind === 'play' ? <PlayPage key={run.at} {...page} challenge={challenge} /> : <ChallengePage key={run.at} {...page} skip={run.at === 0 && !turned ? skip : null} challenge={challenge} />
}
