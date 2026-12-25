'use client'

import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useGameStore, type ExerciseMove } from '@/store/GameStore'
import { useCommentSquares } from '@/store/CommentSquaresStore'
import { useI18n } from '@/i18n/client'
import { format } from '@/i18n/format'
import { useNarration } from '@/hooks/useNarration'
import { citedShapes, moveArrow, withoutPlayableArrows } from '@/lib/board-shapes'
import { coachComment, coachLine, moveLabel, type CoachLine } from '@/lib/coach-message'
import { coachVoice } from '@/lib/coach-voice'
import { cn } from '@/lib/cn'
import { lastMoveSquares } from '@/lib/last-move'
import { mainLine } from '@/lib/lesson-reader'
import { previousStop } from '@/lib/lesson-steps'
import { formatMoves, useNotationStyle } from '@/lib/notation-preference'
import { prefersReducedMotion } from '@/lib/reduced-motion'
import { IDLE_REMINDER_MS, LANDED_MS, OWN_MOVE_LANDED_MS } from '@/lib/timing'
import { useCourseLanguage } from './CourseLanguage'
import DiagramCaption from './DiagramCaption'
import { GlossaryText } from './GlossaryText'
import { PositionText } from './KeyboardMove'
import { LessonSheet, type LessonPlace } from './LessonSheet'
import { MoveSource } from './MoveSource'
import { NotationToggle } from './NotationToggle'
import { PlayFromHere } from './PlayFromHere'
import { TypedMove } from './TypedMove'

// The first moves say what to do in words; after this many the arrow alone does.
const TURNS_TOLD = 3
// Moves in a row played by the button before the page asks the student to play one.
const PLAYED_FOR_ME = 2

// The line played along the arrow: the move on the board, one sentence about it and one thing to
// do. The board draws only what that sentence is about; everything else waits under "Ver mais".
export function PlayAlong({ place, margin, demo = false, onRecall }: { place: LessonPlace; margin?: ReactNode; demo?: boolean; onRecall: () => void }) {
  const { fen, status, comment, streak, exerciseMoves, currentNodeId, startNodeId, initialFen, playerColor, playNextMove, playPreviousMove, restartExercise } = useGameStore()
  const { t } = useI18n()
  const m = t.play.along
  const label = useMoveLabel()
  const line = useMemo(() => mainLine(exerciseMoves), [exerciseMoves])
  // The words follow the piece: the page speaks of a move once it has landed.
  const landedId = useLanded(currentNodeId)
  const hushed = landedId !== currentNodeId

  const index = line.findIndex((move) => move.id === landedId)
  // Nothing is said of the moves the student already knew: the page starts after them.
  const here = landedId === startNodeId ? undefined : line[index]
  const next = line[line.findIndex((move) => move.id === currentNodeId) + 1]
  const turn = !!next && !next.isOpponentResponse && (status === 'idle' || status === 'error')

  const [openAt, setOpenAt] = useState<string | null>(null)
  const more = !!here && openAt === here.id
  const [pen, setPen] = useState<{ at: string | null; first: string } | null>(null)
  const writing = turn && pen?.at === currentNodeId ? pen : null

  const full = here ? coachComment(here) : null
  const said = full ? (more ? full : coachVoice(full).said) : null
  const markers = here?.visualMarkers ?? null
  const arrowSan = turn ? next.san : null
  const draw = useCommentSquares((s) => s.draw)
  useEffect(() => {
    if (hushed) return draw(null)
    const cited = said ? citedShapes(markers, said) : []
    draw(arrowSan ? [...withoutPlayableArrows(cited, fen), ...moveArrow(fen, arrowSan)] : cited)
  }, [draw, hushed, said, markers, arrowSan, fen])
  useEffect(() => () => draw(null), [draw])

  const played = line.slice(0, index + 1).filter((move) => !move.isOpponentResponse).length
  const reminded = useIdle(currentNodeId, turn)
  const refused = comment.kind !== 'text' && (comment.key === 'followArrow' || comment.key === 'alsoFollow')
  const aside = !turn ? null : streak > PLAYED_FOR_ME ? m.yours : here && ((!startNodeId && played < TURNS_TOLD) || reminded) ? m.turn : null
  const back = previousStop({ exerciseMoves, startNodeId }, currentNodeId) !== null

  const onward = status === 'completed' ? onRecall : playNextMove
  const theirs = playerColor === 'white' ? m.theirs.black : m.theirs.white

  return (
    <LessonSheet
      place={place}
      page={landedId}
      hushed={hushed}
      onType={turn ? (first) => setPen({ at: currentNodeId, first }) : undefined}
      foot={
        writing ? (
          <TypedMove key={currentNodeId} first={writing.first} onClose={() => setPen(null)} />
        ) : (
          <>
            <button type="button" className="ls-button" data-square data-back disabled={!back} onClick={playPreviousMove} aria-label={m.back}>
              <ChevronLeft aria-hidden />
            </button>
            {/* One button whose words change, so whoever uses the keyboard never loses it. */}
            <button type="button" className="ls-button" data-onward data-go={turn ? undefined : true} onClick={onward}>
              {turn ? m.forMe : next ? theirs : m.memory}
              {!turn && <ChevronRight aria-hidden />}
            </button>
            {turn && (
              <button type="button" className="ls-button" data-typed onClick={() => setPen({ at: currentNodeId, first: '' })}>
                {t.play.typed.label}
              </button>
            )}
          </>
        )
      }
    >
      {here ? (
        <div key={here.id}>
          <PlayedMove move={here} squares={lastMoveSquares(exerciseMoves, here.id, initialFen)} />
          {said && <Voice line={coachLine.text(said)} />}
          <MoveSource source={here.coachInsights?.source} />
        </div>
      ) : (
        next && turn && !hushed && <p className="ls-voice ls-enter">{format(m.first, { move: label(next) })}</p>
      )}
      {refused ? <Voice line={comment} aside /> : aside && <p className="ls-aside ls-enter">{aside}</p>}

      {here && (
        <>
          <button type="button" className="ls-more" aria-expanded={more} onClick={() => setOpenAt(more ? null : here.id)}>
            <ChevronRight aria-hidden />
            {more ? m.less : m.more}
          </button>
          {more && (
            <div className="ls-fold ls-enter">
              <h2>{m.soFar}</h2>
              <LineSoFar line={line.slice(0, index + 1)} />
              <DiagramCaption className="mt-2 text-[length:inherit]!" />
              <PositionText fen={here.fen} />
              <div className="ls-extras">
                <NotationToggle />
                {!demo && <PlayFromHere />}
              </div>
              <div className="flex flex-wrap">
                <button type="button" className="ls-link" onClick={onRecall}>
                  {t.play.open.known}
                </button>
                <button type="button" className="ls-link" data-soft onClick={restartExercise}>
                  {m.restart}
                </button>
              </div>
              {margin}
            </div>
          )}
        </>
      )}
      <Spoken here={here} said={said} turn={turn ? next : undefined} hushed={hushed} />
    </LessonSheet>
  )
}

// A move written for the student: numbered, in the course's letters, or in words.
export function useMoveLabel(): (move: Pick<ExerciseMove, 'san' | 'fen'>) => string {
  const courseLanguage = useCourseLanguage()
  const style = useNotationStyle()
  return (move) => formatMoves(moveLabel(move.san, move.fen, courseLanguage), style, courseLanguage)
}

const PIECE: Record<string, string> = { K: 'king', O: 'king', Q: 'queen', R: 'rook', B: 'bishop', N: 'knight' }

// The move on the board: its piece on the square it reached, and its name. The student's moves are
// written with the pen; the other side's are in print.
function PlayedMove({ move, squares }: { move: ExerciseMove; squares: ReturnType<typeof lastMoveSquares> }) {
  const label = useMoveLabel()
  const mine = !move.isOpponentResponse
  const to = squares?.[1] ?? 'a1'
  const light = ('abcdefgh'.indexOf(to[0]) + Number(to[1])) % 2 === 0
  const color = move.fen.split(' ')[1] === 'w' ? 'black' : 'white'
  return (
    <p className={cn('ls-move', !mine && 'ls-enter')} data-mine={mine || undefined} data-fresh>
      <span className="ls-tile" data-light={light || undefined} aria-hidden>
        {/* chessground's own <piece> element (fixed class names only), as in the MiniBoard. */}
        <span className="cg-wrap" dangerouslySetInnerHTML={{ __html: `<piece class="${PIECE[move.san[0]] ?? 'pawn'} ${color}"></piece>` }} />
      </span>
      <span className="ls-san">
        <span>{label(move)}</span>
      </span>
    </p>
  )
}

// One thing the page says, in the language and notation the student reads. A sentence of the course
// shows on the board the squares it cites.
function Voice({ line, aside = false }: { line: CoachLine; aside?: boolean }) {
  const { text, language } = useNarration(line)
  return (
    <p className={cn(aside ? 'ls-aside' : 'ls-voice', 'ls-enter')}>
      <GlossaryText text={text} language={language} onBoard={!aside} />
    </p>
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

// One short line for a screen reader: the move, its sentence and what to do. The arrow is only on
// the board, so its move is said.
function Spoken({ here, said, turn, hushed }: { here?: ExerciseMove; said: string | null; turn?: ExerciseMove; hushed: boolean }) {
  const { t } = useI18n()
  const label = useMoveLabel()
  const parts = hushed ? [] : [here && `${label(here)}.`, said, turn && format(t.play.playThis, { move: label(turn) })]
  return (
    <p className="sr-only" role="status">
      {parts.filter(Boolean).join(' ')}
    </p>
  )
}

// The node whose piece has already landed. The student's own move is there at once.
function useLanded(nodeId: string | null): string | null {
  const [landed, setLanded] = useState(nodeId)
  useEffect(() => {
    if (landed === nodeId) return
    const { exerciseMoves, streak } = useGameStore.getState()
    const move = exerciseMoves.find((m) => m.id === nodeId)
    const own = !!move && !move.isOpponentResponse && streak === 0 && move.parentId === landed
    const timer = setTimeout(() => setLanded(nodeId), prefersReducedMotion() ? 0 : own ? OWN_MOVE_LANDED_MS : LANDED_MS)
    return () => clearTimeout(timer)
  }, [landed, nodeId])
  return landed
}

// Whether the student has been still on this move for a while.
function useIdle(nodeId: string | null, turn: boolean): boolean {
  const [idleAt, setIdleAt] = useState<string | null>(null)
  useEffect(() => {
    if (!turn || !nodeId) return
    const timer = setTimeout(() => setIdleAt(nodeId), IDLE_REMINDER_MS)
    return () => clearTimeout(timer)
  }, [nodeId, turn])
  return !!nodeId && idleAt === nodeId
}
