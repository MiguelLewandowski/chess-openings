'use client'

import { useMemo } from 'react'
import { useI18n } from '@/i18n/client'
import { format } from '@/i18n/format'
import { otherReplies } from '@/lib/lesson-steps'
import { useMoveLabel } from '@/hooks/useMoveLabel'
import { useGameStore, type ExerciseMove } from '@/store/GameStore'
import DiagramCaption from './DiagramCaption'
import { PositionText } from './KeyboardMove'
import { NotationToggle } from './NotationToggle'
import { PlayFromHere } from './PlayFromHere'

// What "Ver mais" opens under a move of the line. Fetched after the page (see PlayAlong): only types
// may be imported from here. `onKnown`: absent where the line is never asked from memory.
export function PlayAlongMore({ played, branch, demo, onKnown }: { played: ExerciseMove[]; branch: boolean; demo: boolean; onKnown?: () => void }) {
  const { t } = useI18n()
  const m = t.play.along
  const restartExercise = useGameStore((s) => s.restartExercise)
  const here = played[played.length - 1]
  return (
    <>
      <h2>{m.replayFrom}</h2>
      <LineSoFar line={played} />
      <DiagramCaption className="mt-2 text-[length:inherit]!" />
      <PositionText fen={here.fen} />
      {!branch && here.isOpponentResponse && <OtherReplies reply={here} />}
      <div className="ls-extras">
        <NotationToggle />
        {!demo && <PlayFromHere />}
      </div>
      {!branch && (
        <div className="flex flex-wrap">
          {onKnown && (
            <button type="button" className="ls-link" onClick={onKnown}>
              {t.play.open.known}
            </button>
          )}
          <button type="button" className="ls-link" data-soft onClick={restartExercise}>
            {m.restart}
          </button>
        </div>
      )}
    </>
  )
}

// The line as a book prints it, each move a way back to its position.
function LineSoFar({ line }: { line: ExerciseMove[] }) {
  const label = useMoveLabel()
  const goBackTo = useGameStore((s) => s.goBackTo)
  return (
    <div className="ls-line">
      {line.map((move, index) => (
        <button key={move.id} type="button" aria-current={index === line.length - 1 ? 'step' : undefined} data-mine={!move.isOpponentResponse || undefined} onClick={() => goBackTo(move.id)}>
          {/* A Black move right after White's reads without its number, like in print. */}
          {index > 0 ? label(move).replace(/^\d+\.\.\.\s*/, '') : label(move)}
        </button>
      ))}
    </div>
  )
}

// What else the other side plays here, each one a way to see how the lesson answers it.
function OtherReplies({ reply }: { reply: ExerciseMove }) {
  const { t } = useI18n()
  const label = useMoveLabel()
  const exerciseMoves = useGameStore((s) => s.exerciseMoves)
  const openBranch = useGameStore((s) => s.openBranch)
  const others = useMemo(() => otherReplies(exerciseMoves, reply), [exerciseMoves, reply])
  if (others.length === 0) return null
  return (
    <>
      <h2>{t.play.along.others}</h2>
      <ul className="ls-replies">
        {others.map(({ move, path }) => (
          <li key={move.id}>
            <button type="button" onClick={() => openBranch(path)}>
              <span>{label(move)}</span>
              {!!move.share && <small>{format(t.play.along.ofGames, { n: Math.round(move.share * 100) })}</small>}
            </button>
          </li>
        ))}
      </ul>
    </>
  )
}
