'use client'

import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { toOffer, useGameStore, type ExerciseMove } from '@/store/GameStore'
import { useCommentSquares } from '@/store/CommentSquaresStore'
import { useI18n } from '@/i18n/client'
import { format } from '@/i18n/format'
import { useIdle } from '@/hooks/useIdle'
import { useNarration } from '@/hooks/useNarration'
import { citedShapes, moveArrow, withoutPlayableArrows } from '@/lib/board-shapes'
import { coachComment, coachLine, type CoachLine } from '@/lib/coach-message'
import { coachVoice } from '@/lib/coach-voice'
import { cn } from '@/lib/cn'
import { lastMoveSquares } from '@/lib/last-move'
import { mainLine } from '@/lib/lesson-reader'
import { isAsking, otherReplies, previousStop } from '@/lib/lesson-steps'
import { odds } from '@/lib/odds'
import { prefersReducedMotion } from '@/lib/reduced-motion'
import { IDLE_REMINDER_MS, LANDED_MS, OWN_MOVE_LANDED_MS } from '@/lib/timing'
import { WriteButton, useAnswering } from './Answering'
import DiagramCaption from './DiagramCaption'
import { GlossaryText } from './GlossaryText'
import { PositionText } from './KeyboardMove'
import { QuestionSlip, useQuestion, useSpokenQuestion } from './LessonQuestion'
import { LessonSheet, type LessonPlace } from './LessonSheet'
import { MoveSource } from './MoveSource'
import { NotationToggle } from './NotationToggle'
import { PlayFromHere } from './PlayFromHere'
import { useMoveLabel } from '@/hooks/useMoveLabel'

// The first moves say what to do in words; after this many the arrow alone does.
const TURNS_TOLD = 3
// Moves in a row played by the button before the page asks the student to play one.
const PLAYED_FOR_ME = 2

// The line played along the arrow: the move on the board, one sentence about it and one thing to
// do. The board draws only what that sentence is about; everything else waits under "Ver mais".
// At the moves worth thinking about there is no arrow: the page asks, and the sentence comes after.
// Another reply of the other side is played the same way, under its own name.
export function PlayAlong({ place, margin, demo = false, applied = false, onRecall }: { place: LessonPlace; margin?: ReactNode; demo?: boolean; applied?: boolean; onRecall: () => void }) {
  const { status, step, aside: left, comment, streak, found, resumedAt, exerciseMoves, currentNodeId, startNodeId, initialFen, playerColor, playNextMove, playPreviousMove, restartExercise, backToLine } = useGameStore()
  const offered = useGameStore(toOffer)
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
  const asking = useGameStore(isAsking)
  const answering = useAnswering()
  const question = useQuestion()
  const spokenQuestion = useSpokenQuestion(question, answering)
  const turn = answering.turn && !asking

  const [openAt, setOpenAt] = useState<string | null>(null)
  const more = !!here && openAt === here.id

  const full = here ? coachComment(here) : null
  const said = full ? (more ? full : coachVoice(full).said) : null
  const markers = here?.visualMarkers ?? null
  const arrowSan = turn ? next.san : null
  useDrawnSentence({ said, markers, arrowSan, hidden: hushed || asking })

  const played = line.slice(0, index + 1).filter((move) => !move.isOpponentResponse).length
  const reminded = useIdle(turn ? currentNodeId : null, IDLE_REMINDER_MS)
  const refused = comment.kind !== 'text' && (comment.key === 'followArrow' || comment.key === 'alsoFollow')
  const resumed = resumedAt !== null && resumedAt === landedId
  // The other side's reply is what the question is about; an answer worth telling how rare it is, is.
  const rare = found && here ? odds(here.share) : null
  const also = comment.kind === 'move' && comment.key === 'alsoGood'
  const aside = turn && streak > PLAYED_FOR_ME ? m.yours : resumed ? t.play.resumed : turn && here && ((!startNodeId && played < TURNS_TOLD) || reminded) ? m.turn : null
  const back = previousStop({ exerciseMoves, startNodeId }, currentNodeId) !== null

  const branch = step === 'branch'
  const [onward, onwardLabel] =
    status !== 'completed' ? [playNextMove, null]
    : branch && left ? [backToLine, m.toLine]
    : !branch && offered ? [playNextMove, m.go]
    : [onRecall, applied ? m.apply : m.memory]
  const reply = branch ? line[line.findIndex((move) => move.id === startNodeId) + 1] : undefined
  const theirs = playerColor === 'white' ? m.theirs.black : m.theirs.white

  return (
    <LessonSheet
      place={reply ? { ...place, title: format(t.play.offer.title, { move: label(reply) }) } : place}
      page={landedId}
      hushed={hushed}
      onType={answering.onType}
      onNothing={asking ? answering.onNothing : undefined}
      foot={
        answering.pen ?? (asking ? answering.foot : (
          <>
            <button type="button" className="ls-button" data-square data-back disabled={!back} onClick={playPreviousMove} aria-label={m.back}>
              <ChevronLeft aria-hidden />
            </button>
            {/* One button whose words change, so whoever uses the keyboard never loses it. */}
            <button key="main" type="button" className="ls-button" data-onward data-go={turn ? undefined : true} onClick={onward}>
              {onwardLabel ?? (turn ? m.forMe : theirs)}
              {!turn && <ChevronRight aria-hidden />}
            </button>
            {turn && <WriteButton key="typed" onClick={() => answering.onType?.('')} />}
          </>
        ))
      }
    >
      {asking && !hushed ? (
        <QuestionSlip key={currentNodeId} question={question} answers={answering.answers} />
      ) : here ? (
        <div key={here.id}>
          <PlayedMove move={here} squares={lastMoveSquares(exerciseMoves, here.id, initialFen)} />
          {said && <Voice line={coachLine.text(said)} />}
          <MoveSource source={here.coachInsights?.source} />
        </div>
      ) : (
        next && turn && !hushed && <p className="ls-voice ls-enter">{format(m.first, { move: label(next) })}</p>
      )}
      {refused || also ? (
        <Voice line={comment} aside />
      ) : rare ? (
        <p className="ls-aside ls-enter">{format(rare.k === 1 ? t.play.ask.foundOne : t.play.ask.foundMany, rare)}</p>
      ) : asking ? null : aside && <p className="ls-aside ls-enter">{aside}</p>}

      {here && !asking && !rare && (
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
              {!branch && here.isOpponentResponse && <OtherReplies reply={here} />}
              <div className="ls-extras">
                <NotationToggle />
                {!demo && <PlayFromHere />}
              </div>
              {!branch && (
                <div className="flex flex-wrap">
                  <button type="button" className="ls-link" onClick={onRecall}>
                    {t.play.open.known}
                  </button>
                  <button type="button" className="ls-link" data-soft onClick={restartExercise}>
                    {m.restart}
                  </button>
                </div>
              )}
              {margin}
            </div>
          )}
        </>
      )}
      <Spoken here={here} said={said} turn={turn ? next : undefined} hushed={hushed} instead={asking ? spokenQuestion : null} />
    </LessonSheet>
  )
}

const PIECE: Record<string, string> = { K: 'king', O: 'king', Q: 'queen', R: 'rook', B: 'bishop', N: 'knight' }

// The move on the board: its piece on the square it reached, and its name. The student's moves are
// written with the pen; the other side's are in print.
export function PlayedMove({ move, squares }: { move: ExerciseMove; squares: ReturnType<typeof lastMoveSquares> }) {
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
export function Voice({ line, aside = false }: { line: CoachLine; aside?: boolean }) {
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

// One short line for a screen reader: the move, its sentence and what to do. The arrow is only on
// the board, so its move is said. `instead`: what a question says of itself.
function Spoken({ here, said, turn, hushed, instead }: { here?: ExerciseMove; said: string | null; turn?: ExerciseMove; hushed: boolean; instead: string | null }) {
  const { t } = useI18n()
  const label = useMoveLabel()
  const parts = hushed ? [] : instead !== null ? [instead] : [here && `${label(here)}.`, said, turn && format(t.play.playThis, { move: label(turn) })]
  return (
    <p className="sr-only" role="status">
      {parts.filter(Boolean).join(' ')}
    </p>
  )
}

// While a sentence is on the page the board draws what it cites, and the arrow of the move to play.
export function useDrawnSentence({ said, markers, arrowSan = null, hidden = false }: { said: string | null; markers: ExerciseMove['visualMarkers']; arrowSan?: string | null; hidden?: boolean }) {
  const fen = useGameStore((s) => s.fen)
  const draw = useCommentSquares((s) => s.draw)
  useEffect(() => {
    if (hidden) return draw(null)
    const cited = said ? citedShapes(markers, said) : []
    draw(arrowSan ? [...withoutPlayableArrows(cited, fen), ...moveArrow(fen, arrowSan)] : cited)
  }, [draw, hidden, said, markers, arrowSan, fen])
  useEffect(() => () => draw(null), [draw])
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
