'use client'

import { useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { useIdle } from '@/hooks/useIdle'
import { useNarration } from '@/hooks/useNarration'
import { useI18n } from '@/i18n/client'
import { format, plural } from '@/i18n/format'
import { ChessWrapper } from '@/lib/chess'
import { cn } from '@/lib/cn'
import { coachComment, coachLine } from '@/lib/coach-message'
import { mainLine } from '@/lib/lesson-reader'
import { isApplied, knownInPractice, startOf } from '@/lib/lesson-steps'
import { memoryRows, type PageCell, type PageRow } from '@/lib/memory-page'
import { useNotationStyle } from '@/lib/notation-preference'
import { WANT_HINT_MS } from '@/lib/timing'
import { hintedPiece } from '@/lib/typed-move'
import { useGameStore, type ExerciseMove } from '@/store/GameStore'
import { GlossaryText } from './GlossaryText'
import { LessonSheet, type LessonPlace } from './LessonSheet'
import type { ReviewRun } from './LessonReader'
import type { SessionExercise } from './LessonSession'
import { useMoveLabel } from './PlayAlong'
import { TypedMove } from './TypedMove'

// On a phone only the end of the page fits between the board and the buttons.
const PHONE_ROWS = 4
// Fewer rows under an instruction, which needs the room.
const PHONE_ROWS_INSTRUCTED = 2

// A line played from memory is a page the student writes: ink for what they remembered, pencil for
// what took a hint, a red ring for what got away. Nothing else is said of the moves: the board draws
// only the hint that was asked for.
// `instructed`: a lesson on the rules, where the author's words before a move are the task itself
// ("take the rook"): they stay above the page. What the author says after it stays hidden.
// `applied`: the position is a new one (see isApplied), and what to do in it stays above the page to the
// end. What the author says of each reply often names the next move, so it is left out.
// `review`: days since the line was last played, and how many of its paths were already seen.
export function MemorySheet({ place, instructed = false, applied = false, review }: { place: LessonPlace; instructed?: boolean; applied?: boolean; review?: Pick<ReviewRun, 'daysAway' | 'paths'> }) {
  const { fen, status, comment, resumedAt, hintLevel, mistakes, missed, helped, intro, exerciseMoves, startNodeId, currentNodeId, requestHint, playNextMove } = useGameStore()
  const { t, locale } = useI18n()
  const a = t.play.ask
  const r = t.play.recall
  const label = useMoveLabel()
  const line = useMemo(() => mainLine(exerciseMoves), [exerciseMoves])
  const rows = memoryRows({ line, startNodeId, currentNodeId }, { missed, helped })

  const at = line.findIndex((move) => move.id === currentNodeId)
  const next = line[at + 1]
  const turn = !!next && !next.isOpponentResponse && (status === 'idle' || status === 'error')
  // The student's moves are numbered from the start of the line, as the run's detail counts them.
  const number = line.slice(0, at + 2).filter((move) => !move.isOpponentResponse).length
  const missedHere = turn ? missed.filter((m) => m.move === number).map((m) => m.played) : []
  const first = !line.slice(line.findIndex((move) => move.id === startNodeId) + 1, at + 1).some((move) => !move.isOpponentResponse)

  const [pen, setPen] = useState<{ at: string | null; first: string } | null>(null)
  const writing = turn && pen?.at === currentNodeId ? pen : null
  // What is on screen while the student thinks: a new try, a hint or a new move starts it over.
  const here = `${currentNodeId}:${mistakes}:${hintLevel}`
  const [nudged, setNudged] = useState<string | null>(null)
  const wantsHint = useIdle(turn && hintLevel === 0 ? here : null, WANT_HINT_MS)

  const piece = turn ? hintedPiece(fen, next.san) : null
  const named = (san: string) => {
    const played = ChessWrapper.playMove(fen, san)
    return played ? label({ san, fen: played.newFen }) : san
  }
  const answers: string[] = []
  if (turn && piece) {
    const also = comment.kind === 'move' && comment.key === 'alsoServes' ? comment : null
    if (also && hintLevel === 2) answers.push(format(a.alsoFollow, { move: named(also.san), book: label(next) }))
    else {
      if (hintLevel === 1) answers.push(format(a.piece, { piece: t.play.pieces[piece.piece], square: piece.square }))
      if (hintLevel === 2) answers.push(format(a.move, { move: label(next) }))
      if (also) answers.push(format(a.also, { move: named(also.san), piece: t.play.pieces[piece.piece] }))
      else if (nudged === here) answers.push(a.nudge)
      else if (missedHere.length > 0) answers.push(format(a.off, { move: named(missedHere[missedHere.length - 1]) }))
    }
  }
  const asked = line.slice(0, at + 1).findLast((move) => move.isOpponentResponse)
  const task = useNarration(coachLine.text(taskText({ instructed, applied, asked, intro })))
  const read = applied && !!task.text && (!first || answers.length > 0)
  const resumed = resumedAt !== null && resumedAt === currentNodeId
  const opening = answers.length > 0 ? null : resumed ? t.play.resumed : first && !task.text ? (review ? plural(locale, review.daysAway, r.review) : r.intro) : null
  const said = opening ? [opening] : answers

  const open = rows.filter((row) => !row.ahead).length
  const shown = task.text ? PHONE_ROWS_INSTRUCTED : PHONE_ROWS
  const top = Math.max(0, open - shown)

  return (
    <LessonSheet
      place={place}
      page="memory"
      onType={turn ? (key) => setPen({ at: currentNodeId, first: key }) : undefined}
      onNothing={turn && hintLevel < 2 ? () => setNudged(here) : undefined}
      foot={
        writing ? (
          <TypedMove key={currentNodeId} first={writing.first} onClose={() => setPen(null)} />
        ) : (
          <>
            {/* One button whose words change, so whoever uses the keyboard never loses it. */}
            <button
              type="button"
              className="ls-button"
              data-hint={hintLevel < 2 || undefined}
              data-onward={hintLevel === 2 || undefined}
              data-call={wantsHint || undefined}
              onClick={hintLevel === 2 ? playNextMove : requestHint}
            >
              {hintLevel === 2 ? t.play.along.forMe : hintLevel === 1 ? a.show : wantsHint ? a.wantHint : a.hint}
            </button>
            {turn && (
              <button type="button" className="ls-button" data-typed onClick={() => setPen({ at: currentNodeId, first: '' })}>
                {t.play.typed.label}
              </button>
            )}
            {review && <Paths {...review.paths} />}
          </>
        )
      }
    >
      <Written task={task} read={read} said={said}>
        <MemoryPage rows={rows} label={r.sheet} missedHere={missedHere} freshId={status === 'thinking' || status === 'completed' ? currentNodeId : null} near={(index) => (index < top ? 'old' : index === top && open >= shown ? (read ? 'before' : task.text ? undefined : 'fourth') : undefined)} />
      </Written>
      {/* The arrow and the marked square are only on the board: here they are words. */}
      <p className="sr-only" role="status">
        {[status === 'idle' && at >= 0 && answers.length === 0 && `${label(line[at])}.`, answers.length === 0 && (instructed || first) && task.text, ...said, turn && t.play.recall.yourTurn].filter(Boolean).join(' ')}
      </p>
    </LessonSheet>
  )
}

// The memory page as the server draws it, before the script opens the exercise: the same first
// sentence, the same blank and the hint's button in its place, so nothing moves when it arrives.
export function MemoryStart({ place, watch, practice, knownMoves, instructed, review }: { place: LessonPlace; watch: SessionExercise | null; practice: SessionExercise; knownMoves: number; instructed: boolean; review?: Pick<ReviewRun, 'daysAway' | 'paths'> }) {
  const { t, locale } = useI18n()
  const r = t.play.recall
  const line = mainLine(practice.moves)
  const at = startOf(line, knownInPractice(watch, practice, knownMoves))
  const asked = line.findLast((move) => move.id === at && move.isOpponentResponse)
  const task = useNarration(coachLine.text(taskText({ instructed, applied: isApplied(watch, practice), asked, intro: practice.intro })))
  return (
    <LessonSheet
      place={place}
      page={null}
      foot={
        <>
          <button type="button" className="ls-button" disabled>
            {t.play.ask.hint}
          </button>
          {review && <Paths {...review.paths} />}
        </>
      }
    >
      <Written task={task} said={task.text ? [] : [review ? plural(locale, review.daysAway, r.review) : r.intro]}>
        <MemoryPage rows={memoryRows({ line, startNodeId: at, currentNodeId: at }, {})} label={r.sheet} />
      </Written>
    </LessonSheet>
  )
}

// The author's words that stand above the page, or none.
function taskText({ instructed, applied, asked, intro }: { instructed: boolean; applied: boolean; asked: ExerciseMove | undefined; intro?: string | null }): string {
  if (instructed && asked) return coachComment(asked) ?? ''
  return ((instructed || applied) && intro) || ''
}

function Paths({ seen, total }: ReviewRun['paths']) {
  const { paths } = useI18n().t.play.recall
  return total > 1 && <span className="ls-paths">{format(paths, { seen, total })}</span>
}

// The page between the instruction, when the lesson gives one, and what is answered below.
// `read`: the instruction has served its first move, and on a short phone it gives room to the answers.
function Written({ task, read = false, said, children }: { task: ReturnType<typeof useNarration>; read?: boolean; said: string[]; children: ReactNode }) {
  const { white, black } = useI18n().t.play.recall
  return (
    <div className="ls-memory">
      {task.text && (
        <p key={task.text} className="ls-voice ls-task ls-enter" data-read={read || undefined}>
          <GlossaryText text={task.text} language={task.language} />
        </p>
      )}
      <div className="ls-sides" aria-hidden>
        <span />
        <span>{white}</span>
        <span>{black}</span>
      </div>
      {children}
      <div className="ls-answer">
        {said.map((text, index) => (
          <p key={text} className={cn(index === 0 ? 'ls-voice' : 'ls-aside', 'ls-enter')}>
            {text}
          </p>
        ))}
      </div>
    </div>
  )
}

const RING = 'M17 3.2C9 1.8 2.4 7 2.6 13.4c.2 6.4 7 9.8 14 9.2 6.8-.6 11.2-4.8 10.8-10C27 7 21.4 3.6 13.6 4.8'

// The page itself, as a list: each move of the student says aloud what its colour shows.
export function MemoryPage({
  rows,
  label,
  missedHere = [],
  freshId = null,
  near,
  className,
}: {
  rows: PageRow[]
  label: string
  missedHere?: string[]
  // The move just played, written as the student watches.
  freshId?: string | null
  near?: (index: number) => string | undefined
  className?: string
}) {
  const words = useNotationStyle() === 'words'
  return (
    <ol className={cn('ls-page', className)} style={{ '--l': rows.length } as CSSProperties} aria-label={label} data-words={words || undefined}>
      {rows.map((row, index) => (
        // `data-gap`: at the lesson's end the page is cut, and the margin says that moves were left out.
        <li key={row.number} data-near={row.ahead ? 'ahead' : near?.(index)} data-gap={(index > 0 && row.number > rows[index - 1].number + 1) || undefined} aria-hidden={row.ahead || undefined}>
          <span className="ls-number">
            {[row.white, row.black].some((cell) => cell?.state === 'failed') && (
              <svg className="ls-ring" viewBox="0 0 30 26" aria-hidden>
                <path d={RING} />
              </svg>
            )}
            {row.number}
          </span>
          {(['white', 'black'] as const).map((side) => (
            <span key={side}>
              {row[side] && <WrittenMove cell={row[side]} fresh={row[side].move.id === freshId} />}
              {row.waiting === side && <Waiting missed={missedHere} />}
            </span>
          ))}
        </li>
      ))}
    </ol>
  )
}

// The move without its number, which the page's margin already gives.
export const bareLabel = (label: string) => label.replace(/^\d+\.+\s*/, '')

function WrittenMove({ cell: { move, state }, fresh }: { cell: PageCell; fresh: boolean }) {
  const { marks } = useI18n().t.play.recall
  const label = useMoveLabel()
  const own = state === 'ink' || state === 'pencil' || state === 'failed'
  return (
    <span className="ls-written" data-state={state} data-fresh={(fresh && own) || undefined}>
      <b>{bareLabel(label(move))}</b>
      {own && <span className="sr-only">, {marks[state]}</span>}
    </span>
  )
}

// The student's next move: the last two that were not it, struck through, and the blank to fill.
function Waiting({ missed }: { missed: string[] }) {
  const { yourTurnHere } = useI18n().t.play.recall
  const fen = useGameStore((s) => s.fen)
  const label = useMoveLabel()
  return (
    <>
      {missed.slice(-2).map((san, index) => (
        <s key={`${san}-${index}`}>{bareLabel(label({ san, fen }))}</s>
      ))}
      <span className="ls-blank">
        <i>{yourTurnHere}</i>
      </span>
    </>
  )
}
