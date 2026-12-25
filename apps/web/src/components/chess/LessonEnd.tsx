'use client'

import Link from 'next/link'
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { lessonVerdict, reviewQuality, studentMoveCount, type TrailProgress } from '@chess-openings/domain'
import { PhaseClosedNote, SeeTrailLink, TrailNextButton, useTrailAdvance } from '@/components/trail/TrailNext'
import { useNarration } from '@/hooks/useNarration'
import { useI18n } from '@/i18n/client'
import { format, plural } from '@/i18n/format'
import { coachLine } from '@/lib/coach-message'
import { closingInvite, mateWords, type LessonIdeas } from '@/lib/lesson-closing'
import { mainLine } from '@/lib/lesson-reader'
import { closingRows, failedMoves, memoryRows, moveMark } from '@/lib/memory-page'
import { pawnClosing } from '@/lib/pawn'
import {
  browserLocalStorage,
  decideQuickReview,
  quickReviewDecisionFor,
  quickReviewSnapshot,
  quickReviewStart,
  subscribeQuickReview,
} from '@/lib/quick-review'
import { reviewedTodayCookie } from '@/lib/review-session'
import { sounds } from '@/lib/sound'
import { practiceFinishSound } from '@/lib/sound-cues'
import { TRAIL_PATH, trailEndAction } from '@/lib/trail'
import { useGameStore, type ExerciseMove } from '@/store/GameStore'
import { GlossaryText } from './GlossaryText'
import { LessonSheet, type LessonPlace } from './LessonSheet'
import type { QuickReviewInvite, ReviewRun } from './LessonReader'
import { MemoryPage, bareLabel } from './MemorySheet'
import { Otherwise } from './Otherwise'
import { PawnWalk, usePawnLanding } from './PawnWalk'
import { useMoveLabel } from '@/hooks/useMoveLabel'
import { retryRecording } from './ProgressTracker'

// As many rows as the pawn's file has squares.
const ROWS = 7
const LONG = 110

export interface LessonEndProps {
  place: LessonPlace
  // The lesson's cards, video and report, inside the details.
  margin?: ReactNode
  nextUrl: string
  nextLabel: string
  reviewable: boolean
  // See isApplied.
  applied?: boolean
  hasPawn: boolean
  ideas?: LessonIdeas
  review?: ReviewRun
  // What the page may invite to, already in the interface's language (see closingInvite).
  invites?: { email?: ReactNode; account?: ReactNode }
  quickReview?: QuickReviewInvite
  // The rest of a paid course, after its last free lesson: it brings its own button and takes the
  // place of the way on, which would be a closed door, and of any other invitation.
  offer?: ReactNode
  // Starts a game of the course's opening; absent for a course that has no opening to play.
  playHref?: string | null
  trail?: TrailProgress | null
  trailStep: string | null
  onRestart: () => void
  onRewatch?: () => void
  // The way back to the day's page; off for the landing's visitor, who has none.
  backToToday: boolean
}

// What stays when the lesson ends: the page the student wrote, the pawn that walked with it, one way
// on and one invitation. Everything else waits in the details.
export function LessonEnd(props: LessonEndProps) {
  const { place, nextUrl, nextLabel, reviewable, applied, hasPawn, ideas, review, invites, offer, playHref, trail, trailStep } = props
  const { t, locale } = useI18n()
  const c = t.play.close
  const label = useMoveLabel()
  const run = useGameStore()
  const { completion, completionStatus } = run
  const failed = completionStatus === 'failed' && !completion
  const { onTrail, read: trailRead, refresh: readTrail } = useTrailAdvance(trail)
  const [details, setDetails] = useState(false)
  const [opened, setOpened] = useState(false)
  const line = useMemo(() => mainLine(run.exerciseMoves), [run.exerciseMoves])

  // Known before the server answers, by the rule it will use, so the title never changes under the
  // reader's eyes. A tutorial teaches the rules: how long its line is does not matter.
  const quality = completion?.quality ?? reviewQuality(run, reviewable ? studentMoveCount(run.exerciseMoves) : undefined)
  const verdict = lessonVerdict({ quality, revealedMoves: run.revealedMoves }, { isTutorial: !reviewable })
  // One thing to take home: the moves that got away, while they wait to be trained; then the lesson's idea.
  const toTrain = useMemo(() => failedMoves(run.exerciseMoves, run).filter((move) => !run.trained.includes(move.id)), [run])
  const shown = toTrain[0]?.id ?? null
  const last = line.at(-1)
  const mate = last !== undefined && practiceFinishSound(last) === 'mate'
  // The board goes back to what got away, unless the page is telling the mate that is on it.
  const { lookAt } = run
  const seen = mate ? null : shown
  useEffect(() => {
    lookAt(seen)
    return () => lookAt(null)
  }, [lookAt, seen])
  const pawn = completion && pawnClosing(t.pawn, locale, completion)
  // The idea is the sign to look for; this is for a game where it never comes.
  const otherwise = !offer && (mate || !shown) ? ideas?.otherwise : null
  // Why it is mate is worth more than the lesson's idea. With a move to train there is room for one
  // of the two, and the title already says it is mate.
  const why = mate ? !(otherwise && shown) && mateWords(last) : !offer && !shown ? ideas?.idea : null
  const landed = usePawnLanding(hasPawn ? completion : null, !mate, run.closed)
  const queen = Boolean(pawn?.promoted) && landed

  // The page turns. Without a pawn to walk, the chord closes the lesson at once.
  useEffect(() => {
    // Back from the training the lesson had already closed.
    if (useGameStore.getState().closed) return
    sounds.page()
    if (hasPawn || mate) return
    const chord = window.setTimeout(sounds.complete, 260)
    return () => window.clearTimeout(chord)
  }, [hasPawn, mate])

  // Playing from the keyboard, the field the student typed in is gone, or the focus is on the whole lesson: take it to the verdict,
  // so the screen reader reads it and Tab goes on from here instead of from the top of the page.
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    const focused = document.activeElement
    if (!focused || focused.contains(heading.current)) heading.current?.focus({ preventScroll: true })
  }, [])

  const saved = completion !== null
  useEffect(() => {
    if (onTrail && saved) void readTrail()
  }, [onTrail, saved, readTrail])

  // A saved review counts in today's tally (a cookie that dies at midnight, see review-session).
  useEffect(() => {
    if (!review || !saved) return
    document.cookie = reviewedTodayCookie(document.cookie, review.userId, review.exerciseId, new Date())
  }, [review, saved])

  const quick = useQuickReview(props.quickReview, saved)
  // A review goes on to the next one and the trail to its next step: no fork there but to keep the progress.
  const lessonOnly = !review && !onTrail
  const invite = failed || offer
    ? null
    : closingInvite({ email: Boolean(invites?.email), quick: quick !== null, account: Boolean(invites?.account), play: lessonOnly && Boolean(playHref) })

  if (details) return <ClosingDetails {...props} line={line} onTrail={onTrail} onClose={() => setDetails(false)} />

  const rows = closingRows(memoryRows({ line, startNodeId: run.startNodeId, currentNodeId: run.currentNodeId }, run), ROWS)
  return (
    <LessonSheet
      place={place}
      page="closing"
      foot={
        <div data-closing-actions className="contents">
          {failed ? (
            <button type="button" className="ls-button" data-go data-onward onClick={retryRecording}>
              {c.retry}
            </button>
          ) : offer ? (
            offer
          ) : onTrail && trailEndAction(completion ? 'saved' : 'saving') === 'next' ? (
            <TrailNextButton read={trailRead} from={trailStep} className="ls-button h-auto! min-h-12 whitespace-normal!" />
          ) : (
            <Link href={onTrail ? TRAIL_PATH : nextUrl} className="ls-button" data-go data-onward>
              {onTrail ? t.trail.seeTrail : nextLabel}
              <ChevronRight aria-hidden />
            </Link>
          )}
          <div className="ls-second" data-invite={invite ?? undefined}>
            {failed && (
              <Link href={nextUrl} className="ls-link" data-soft>
                {nextLabel}
              </Link>
            )}
            {invite === 'email' && invites?.email}
            {invite === 'account' && invites?.account}
            {invite === 'quick' && quick && (
              <Link href={quick.href} className="ls-link" data-quick-review>
                {plural(locale, quick.size, t.lesson.reader.quick.play)}
              </Link>
            )}
            {invite === 'play' && playHref && (
              // A plain link: the address is a redirect made on the server, not a page of the app.
              <a href={playHref} className="ls-link">
                {t.chess.sparring.playOpening}
              </a>
            )}
            <button
              type="button"
              className="ls-link"
              data-soft
              data-end
              autoFocus={opened}
              onClick={() => {
                setOpened(true)
                setDetails(true)
              }}
            >
              {c.details}
            </button>
          </div>
        </div>
      }
    >
      <section className="ls-close ls-enter" aria-labelledby="chapter-closing">
        <h2 id="chapter-closing" ref={heading} tabIndex={-1} className="ls-title">
          {queen ? t.pawn.queen.title : mate ? c.mate : { ...t.chess.result.verdict, ...(applied && c.applied) }[verdict]}
        </h2>
        {queen ? (
          <p className="ls-voice">
            {pawn?.headline} {t.pawn.queen.kept}
          </p>
        ) : (
          // The offer of the course needs this room; the whole plan is still in the details.
          <>
            {why && <Said text={why} />}
            {otherwise && <Otherwise text={otherwise} />}
          </>
        )}
        {shown && (
          <button type="button" className="ls-again" onClick={run.train}>
            <small>
              {c.slipped}: <i>{toTrain.map(label).join(', ')}</i>
            </small>{' '}
            <b>
              {toTrain.length > 1 ? format(c.trainMany, { n: toTrain.length }) : format(c.train, { move: label(toTrain[0]) })}
              <ChevronRight aria-hidden />
            </b>
          </button>
        )}
        <div className="ls-stays" data-alone={!hasPawn || undefined}>
          <MemoryPage rows={rows} label={c.sheet} />
          {hasPawn && !failed && <PawnWalk completion={completion} side={run.playerColor} still={run.closed} />}
        </div>
        <p className="ls-tidings" role="status">
          {failed ? (
            c.offline
          ) : (
            pawn && (
              <>
                {!queen && <b>{pawn.headline}</b>} {pawn.back}
              </>
            )
          )}
        </p>
        <PhaseClosedNote read={trailRead} />
      </section>
    </LessonSheet>
  )
}

// The quick review, decided once per saved run: the effect writes the decision (in this browser's
// storage) and the page reads it back as a snapshot, so rendering stays pure.
function useQuickReview(offer: QuickReviewInvite | undefined, saved: boolean): { href: string; size: number } | null {
  const attemptId = useGameStore((s) => s.attemptId)
  const lessonId = useGameStore((s) => s.exerciseId)
  const user = offer?.userId ?? null
  const stored = useSyncExternalStore(
    subscribeQuickReview,
    () => (user ? quickReviewSnapshot(browserLocalStorage(), user) : null),
    () => null,
  )
  useEffect(() => {
    if (!offer || !saved || !attemptId || !lessonId) return
    decideQuickReview(browserLocalStorage(), offer.userId, { runId: attemptId, lessonId }, offer.dueToday)
  }, [offer, saved, attemptId, lessonId])
  const decision = offer ? quickReviewDecisionFor(stored, attemptId) : null
  return offer && decision?.show ? { href: quickReviewStart(offer.first, decision.size, offer.back), size: decision.size } : null
}

function Said({ text, className = 'ls-voice' }: { text: string; className?: string }) {
  const said = useNarration(coachLine.text(text))
  return (
    <p className={className} data-long={said.text.length > LONG || undefined}>
      <GlossaryText text={said.text} language={said.language} />
    </p>
  )
}

// What got away and why, the plan whole, the cards and the ways back.
function ClosingDetails({
  place,
  margin,
  ideas,
  review,
  nextUrl,
  onRestart,
  onRewatch,
  backToToday,
  line,
  onTrail,
  onClose,
}: LessonEndProps & { line: ExerciseMove[]; onTrail: boolean; onClose: () => void }) {
  const { t } = useI18n()
  const c = t.play.close
  const label = useMoveLabel()
  const missed = useGameStore((s) => s.missed)
  const helped = useGameStore((s) => s.helped)
  const slips = line
    .filter((move) => !move.isOpponentResponse)
    .map((move, index) => ({ move, number: index + 1, mark: moveMark({ missed, helped }, index + 1) }))
    .filter(({ mark }) => mark !== 'ink')
  const why = (move: ExerciseMove, number: number) => {
    const tries = missed.filter((m) => m.move === number).map((m) => bareLabel(label({ san: m.played, fen: move.fen })))
    const help = helped.filter((h) => h.move === number).map((h) => h.help)
    return [
      tries.length > 0 && format(c.youPlayed, { moves: tries.join(', ') }),
      help.includes('answer') ? c.shown : help.includes('piece') && c.hinted,
    ]
      .filter(Boolean)
      .join('; ')
  }

  return (
    <LessonSheet
      place={place}
      page="details"
      foot={
        <button type="button" className="ls-button" data-back data-onward autoFocus onClick={onClose}>
          {c.back}
        </button>
      }
    >
      <div className="ls-fold ls-enter" data-closing-details>
        <h2>{c.slipped}</h2>
        {slips.length > 0 ? (
          <ul className="ls-slips">
            {slips.map(({ move, number, mark }) => (
              <li key={move.id} data-mark={mark}>
                <b>{label(move)}</b> <span>{why(move, number)}</span>
                {mark === 'failed' && ideas?.reasons[move.fen] && <Said text={ideas.reasons[move.fen]} className="text-ink-700" />}
              </li>
            ))}
          </ul>
        ) : (
          <p>{c.allInk}</p>
        )}
        {ideas?.plan && (
          <>
            <h2>{c.plan}</h2>
            <Said text={ideas.plan} className="" />
          </>
        )}
        <div className="ls-extras">
          <button type="button" className="ls-link" onClick={onRestart}>
            {t.chess.result.restart}
          </button>
          {onRewatch && (
            <button type="button" className="ls-link" data-soft onClick={onRewatch}>
              {t.chess.result.rewatch}
            </button>
          )}
          {onTrail ? (
            <SeeTrailLink className="ls-link" />
          ) : (
            backToToday &&
            nextUrl !== '/painel' && (
              <Link href="/painel" className="ls-link" data-soft>
                {t.lesson.reader.backToToday}
              </Link>
            )
          )}
          {review && review.paths.total > 1 && <span className="text-ink-600">{format(t.play.recall.paths, { ...review.paths })}</span>}
        </div>
        {margin}
      </div>
    </LessonSheet>
  )
}
