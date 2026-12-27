'use client'

import type { Challenge, ChallengeRun } from '@chess-openings/domain'
import { ChessBoard } from '@/components/chess/board/ChessBoard'
import type { LessonPlace } from '@/components/chess/LessonSheet'
import { LookBackSheet } from '@/components/chess/LookBackSheet'
import { useI18n } from '@/i18n/client'
import type { Square } from '@/lib/board/squares'
import { ChessWrapper } from '@/lib/chess'
import { heldAnswer } from '@/lib/challenge-look-back'
import type { Seen } from '@/lib/challenge-run'
import { ChallengeFrame, boardSide } from './ChallengeFrame'
import { SeriesMarks } from './SeriesMarks'
import { shutMarks } from './shut-marks'

interface PastChallengeProps {
  challenges: Challenge[]
  run: ChallengeRun
  at: number
  seen: Seen
  place: LessonPlace
  notice?: boolean
  onBefore?: () => void
  onAfter: () => void
  onReturn: () => void
}

// A challenge already answered, as it was left: the request, the board and what was said of it.
export function PastChallenge({ challenges, run, at, seen, place, notice, onBefore, onAfter, onReturn }: PastChallengeProps) {
  const held = useI18n().t.play.lookBack.held
  const challenge = challenges[at]
  const why = heldAnswer(run, challenges, at, `${seen.said} ${seen.proof ?? ''}`)
  // The question itself may name the answer of the one asked now.
  const ask = why === 'answer' ? null : challenge.ask
  const board = why ? { fen: challenge.fen, lastMove: null, shut: undefined } : seen
  const words = why ? [held[why]] : [seen.title, seen.said, seen.proof].filter((text) => text !== undefined)
  const marks = shutMarks(board.shut)
  if (!why && challenge.kind === 'squares') challenge.squares.forEach((square) => marks.set(square as Square, 'right'))
  return (
    <ChallengeFrame
      looking
      notice={notice}
      board={<ChessBoard fen={board.fen} side={boardSide(challenge)} lastMove={board.lastMove as [Square, Square] | null} check={ChessWrapper.isCheck(board.fen)} marks={marks} />}
    >
      <LookBackSheet place={place} page={`past ${at}`} spoken={[ask, ...words, why ? undefined : seen.where].filter(Boolean).join(' ')} onBefore={onBefore} onAfter={onAfter} onReturn={onReturn}>
        <SeriesMarks run={run} looking={at} />
        {ask && (
          <p className="ch-ask" data-past="">
            {ask}
          </p>
        )}
        {why ? (
          <p className="ls-aside">{held[why]}</p>
        ) : (
          <>
            {seen.title && <p className="ch-mate">{seen.title}</p>}
            <p className="ch-reply">{seen.said}</p>
            {seen.proof && <p className="ls-aside">{seen.proof}</p>}
          </>
        )}
      </LookBackSheet>
    </ChallengeFrame>
  )
}
