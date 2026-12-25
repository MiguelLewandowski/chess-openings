'use client'

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { toOffer, useGameStore, type Deviation, type ExerciseMove, type GameState } from '@/store/GameStore'
import { walkPath, type LessonNext } from '@chess-openings/domain'
import { clearRun, pageCameBack, readOnce, readRun, saveRun, type LessonRun } from '@/lib/lesson-run'
import { browserSessionStorage, latchedReader, parsePendingReport, readPendingRaw, type PendingReport } from '@/lib/pending-completion'
import type { LessonIdeas } from '@/lib/lesson-closing'
import { mainLine } from '@/lib/lesson-reader'
import { alongPath, isApplied, knownInPractice, pathTo, type LessonStep } from '@/lib/lesson-steps'
import { KnownStart, LessonOpening, type LessonOpeningCopy } from './LessonOpening'
import { LessonSheet, type LessonPlace } from './LessonSheet'
import { PlayAlong } from './PlayAlong'
import { useOpponentReveal } from '@/hooks/useOpponentReveal'
import { usePracticeSounds } from '@/hooks/usePracticeSounds'
import { useI18n } from '@/i18n/client'
import { sounds } from '@/lib/sound'
import type { QuickReviewInvite, ReviewRun } from './LessonReader'
import type { LessonEndProps } from './LessonEnd'
import ProgressTracker from './ProgressTracker'
import type { TrailProgress } from '@chess-openings/domain'

const subscribeNothing = () => () => {}

// The page of memory and the lesson's end are needed only after the line is played, so they stay out
// of the first load: fetched as the lesson opens, they are here long before the student gets there.
// Only types may be imported from their files, here and in what the lesson opens with.
const loadReader = () => import('./LessonReader').then((file) => ({ Page: file.default, Offer: file.LessonOffer, OnceEnd: file.OnceEnd, PlanSheet: file.PlanSheet }))
type Reader = Awaited<ReturnType<typeof loadReader>>

export interface SessionExercise {
  id: string
  initialFen: string
  moves: ExerciseMove[]
  intro?: string | null
}

// One lesson run: it opens by its end, the student plays the line along the arrow (watch) and then
// from memory (practice). A card has only its question; a review starts from memory.
export default function LessonSession({
  opening,
  knownMoves = 0,
  questions,
  deviation,
  fromMemory = false,
  once,
  next,
  watch,
  practice,
  nextUrl,
  nextLabel,
  reviewable = true,
  hasPawn = false,
  ideas,
  review,
  place,
  margin,
  invites,
  offer,
  playHref,
  trail,
  trailStep = null,
  quickReview,
  tracker = <ProgressTracker />,
  backToToday = true,
  demo = false,
  loading,
}: {
  // The page's heading, and the notes drawn by the server for its margin.
  place: LessonPlace
  margin?: ReactNode
  // What the lesson promises before it begins; the landing's starts at the first move.
  opening?: LessonOpeningCopy
  // Half-moves from the start already practised in another lesson: they play by themselves.
  knownMoves?: number
  // The moves the line asks for instead of showing (see GameStore).
  questions?: Record<string, string | null>
  // The other side's reply to offer after the line: a way through the lesson the student has not seen.
  deviation?: Deviation | null
  // A line on its day, or an exercise asked for by its address: memory first.
  fromMemory?: boolean
  // The lesson is played once, along the arrow, and ends with a sentence: nothing is asked from memory
  // (see isPlayedOnce). Its run is recorded under the practice, which `watch` then shares the id of.
  once?: { takeaway: string | null }
  // What to play once the line is over, said between its last move and the memory.
  next?: LessonNext | null
  watch: SessionExercise | null
  practice: SessionExercise
  nextUrl: string
  nextLabel: string
  // False for a tutorial lesson, which never comes back as a review.
  reviewable?: boolean
  // See LessonReader.
  hasPawn?: boolean
  ideas?: LessonIdeas
  // Set when this run is a review of the day's session (see review-session).
  review?: ReviewRun
  // What the lesson's end may invite to (see LessonEnd).
  invites?: LessonEndProps['invites']
  offer?: ReactNode
  playHref?: string | null
  // Opened as a step of the beginner trail: the trail as the lesson opened, so its end leads
  // straight to the next step.
  trail?: TrailProgress | null
  // The trail step this lesson belongs to (see trailStepOfLesson), for a click before the re-read.
  trailStep?: string | null
  // The cards due today a lesson's end may offer as a quick review (see quick-review).
  quickReview?: QuickReviewInvite
  // What records a finished practice run: the server's ProgressTracker; the landing's lesson,
  // played without an account, passes its own (see HeroLesson).
  tracker?: ReactNode
  // The end screen's way back to the day's page (see LessonReader); off on the landing.
  backToToday?: boolean
  // On the landing, whose visitor has no game to open from here (see PlayAlong).
  demo?: boolean
  // What the server draws in the reader's place, until the script opens the exercise.
  loading?: ReactNode
}) {
  // A practice run finished on this tab whose result never reached the server (a deploy came
  // in mid-lesson, the network dropped): the page opens at its end and records it again. The
  // first report seen is kept for the life of the page: once it is saved it leaves storage,
  // and the page must not fall back to the demonstration when the Server Action refreshes it.
  const readPending = useMemo(() => latchedReader(() => readPendingRaw(browserSessionStorage(), practice.id)), [practice.id])
  const pendingRaw = useSyncExternalStore(subscribeNothing, readPending, () => null)
  const pending = useMemo(() => parsePendingReport(pendingRaw, practice.id), [pendingRaw, practice.id])
  // Where a reload left the student, read once: from here on the tab's copy follows the lesson.
  const readKept = useMemo(
    () => readOnce(() => (demo ? null : keptRun({ watch: fromMemory ? null : watch, practice }))),
    // The page hands over new objects when it refreshes; the lesson is still the same.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [practice.id, demo],
  )
  const kept = useSyncExternalStore(subscribeNothing, readKept, () => null)
  // The part of the lesson chosen by a button. Saving the run refreshes the page, which then sees a
  // line no longer due: how the lesson opened is the one of when it opened.
  const [chosen, setChosen] = useState<LessonStep | null>(null)
  // Why memory comes without the arrow first (see GameStore.after): a review, or a student who says
  // they know the line.
  const [after, setAfter] = useState<GameState['after']>(review ? 'review' : null)
  const [firstStep] = useState<LessonStep>(!watch || fromMemory ? 'recall' : opening ? 'open' : 'play')
  // Saving the review refreshes the page, and the refreshed page no longer sees the line as due:
  // the way on is the one computed when the review opened.
  const [reviewWay] = useState(() => (review ? { review, nextUrl, nextLabel } : null))
  const playedOnce = once !== undefined
  // A lesson played once has no memory for a run to be in.
  const partOfRun = (run: PendingReport | LessonRun) => (playedOnce ? 'play' : partOf(run))
  const step: LessonStep = chosen ?? (pending ? partOfRun(pending) : kept ? partOfRun(kept) : firstStep)
  const { t } = useI18n()
  const setupExercise = useGameStore((s) => s.setupExercise)
  const resumeRun = useGameStore((s) => s.resumeRun)
  const declineOffer = useGameStore((s) => s.declineOffer)
  useOpponentReveal()
  usePracticeSounds()
  const initializedFor = useRef<string | null>(null)
  const restored = useRef(false)

  const exercise = step !== 'recall' && watch ? watch : practice

  useEffect(() => {
    // Only (re)initialize when the exercise or the stage changes. Recording a completion runs
    // a Server Action that refreshes the page and hands us new prop references; without this
    // guard they would reset the board right after the result screen appears.
    const key = `${step}:${exercise.id}`
    if (initializedFor.current === key) return
    initializedFor.current = key
    // What was shown along the arrow is reported with the line from memory.
    const before = useGameStore.getState()
    const shown = before.exerciseId === practice.id || (watch && before.exerciseId === watch.id) ? before.shown : []
    // Read here, not from `pending`: a page that opens straight in practice (a review) gets here
    // while that still holds the server's null, and the guard above lets this run only once.
    const report = parsePendingReport(readPending(), practice.id)
    const left = report ?? readKept()
    const run = left && (playedOnce ? 'play' : partOf(left)) === step && !restored.current ? left : null
    const recalling = step === 'recall'
    const way = recalling && run ? wayOf(run) : undefined
    const moves = way ? alongPath(exercise.moves, way) : exercise.moves
    const known = recalling ? knownInPractice(watch, { ...practice, moves }, knownMoves) : knownMoves
    setupExercise(exercise.initialFen, moves, { exerciseId: exercise.id, intro: exercise.intro, step, knownMoves: known, questions, deviation, shown, after: recalling ? after : null, coached: true, card: watch === null, once: playedOnce })
    if (run) {
      restored.current = true
      resumeRun(run)
    }
  }, [step, exercise, knownMoves, watch, questions, deviation, after, playedOnce, setupExercise, readPending, readKept, practice, resumeRun])

  const watchId = watch?.id
  useEffect(() => {
    if (demo) return
    const storage = browserSessionStorage()
    const keep = (state: GameState) => {
      if (state.exerciseId !== practice.id && state.exerciseId !== watchId) return
      const run = runOf(state, practice.id)
      if (run) saveRun(storage, run)
    }
    keep(useGameStore.getState())
    const stop = useGameStore.subscribe(keep)
    return () => {
      stop()
      // Leaving a recorded lesson by the app's own links closes it; a reload never gets here.
      if (useGameStore.getState().completionStatus === 'saved') clearRun(storage, practice.id)
    }
  }, [demo, practice.id, watchId])

  // Until the effect above runs, the store still holds its defaults (or the previous
  // exercise), and rendering the console from it would flash the wrong stage.
  const ready = useGameStore((s) => s.exerciseId === exercise.id && (s.step === 'recall' || s.step === 'train' || s.todo !== null) === (step === 'recall'))
  const part = useGameStore((s) => s.step)
  // The page on what to play next, over the end of the line.
  const [planning, setPlanning] = useState(false)
  // A line that ends in mate has nothing to play next: it goes on to the memory.
  const plan = next?.steps.length ? next : null
  const lineOver = useGameStore((s) => s.step === 'play' && s.status === 'completed')
  const offered = useGameStore((s) => toOffer(s) !== null)
  const playNextMove = useGameStore((s) => s.playNextMove)
  // Drawn from here, never through a lazy component, whose first drawing always blinks.
  const [reader, setReader] = useState<Reader | null>(null)
  // To the route's error page, which offers to try again.
  const fail = (error: unknown) => setChosen(() => { throw error })
  const needed = firstStep === 'recall' || part === 'offer' || part === 'close' || planning
  useEffect(() => {
    // Fetched early for a student who is still playing the line: a failure is only told when the
    // page is needed (see toMemory). A review and an offer need it now.
    loadReader().then(setReader, needed ? fail : () => {})
  }, [needed])
  // On a network slower than the student, the page stays as it is until the next one can be drawn.
  const toMemory = (why: GameState['after']) => () => {
    const turn = () => {
      sounds.page()
      setAfter(why)
      setChosen('recall')
    }
    if (reader) return turn()
    loadReader().then((loaded) => {
      setReader(loaded)
      turn()
    }, fail)
  }
  const onRecall = toMemory(null)
  const onKnown = toMemory('known')
  const rewatch = () => {
    setPlanning(false)
    setChosen('play')
  }
  const applied = isApplied(watch, practice)
  const line = useMemo(() => (watch ? mainLine(watch.moves) : []), [watch])
  // The board changes part in the effect above: until then the page is still the one before.
  const leaving = chosen === 'recall' && !ready ? part : null
  // The opening needs nothing from the store: the server already draws it.
  if (opening && (leaving === 'open' || (step === 'open' && (!ready || part === 'open')))) return <LessonOpening place={place} opening={opening} line={line} applied={applied} onRecall={opening.again ? onRecall : onKnown} />
  if (part === 'known' && ready) return <KnownStart place={place} />
  if (once && part === 'close' && ready && reader) {
    return (
      <>
        {tracker}
        <reader.OnceEnd place={place} takeaway={once.takeaway} nextUrl={nextUrl} nextLabel={nextLabel} invite={invites?.account} offer={offer} trail={trail} trailStep={trailStep} />
      </>
    )
  }
  if (plan && planning && lineOver && reader && (ready || leaving === 'play')) {
    const along = t.play.along
    return (
      <reader.PlanSheet
        place={place}
        next={plan}
        onwardLabel={offered ? along.go : applied ? along.apply : along.memory}
        onBack={() => setPlanning(false)}
        onOnward={offered ? playNextMove : onRecall}
      />
    )
  }
  const offering = part === 'offer' && (leaving !== null || ready)
  // Once the line was played from memory, what is offered comes before the lesson's end, and the run
  // is still being recorded.
  const recalled = step === 'recall' && leaving === null
  const recorder = recalled && ready ? tracker : null
  if (offering && reader) {
    return (
      <>
        {recorder}
        <reader.Offer place={place} onDecline={recalled ? declineOffer : onRecall} />
      </>
    )
  }
  if (!offering && part !== 'close' && (leaving === 'play' || leaving === 'branch' || (ready && (!recalled || part === 'branch')))) {
    return (
      <>
        {recorder}
        <PlayAlong place={place} margin={margin} demo={demo} applied={applied} onRecall={onRecall} onPlan={plan ? () => setPlanning(true) : undefined} onKnown={playedOnce ? undefined : onKnown} />
      </>
    )
  }
  if (!ready || !reader) {
    if (loading) return loading
    return (
      <LessonSheet place={place} page={null} foot={null}>
        <p className="ls-voice" role="status">
          {t.lesson.loading}
        </p>
      </LessonSheet>
    )
  }

  return (
    <>
      {recorder}
      <reader.Page
        place={place}
        margin={margin}
        nextLessonUrl={reviewWay?.nextUrl ?? nextUrl}
        nextLabel={reviewWay?.nextLabel ?? nextLabel}
        reviewable={reviewable}
        applied={applied}
        hasPawn={hasPawn}
        ideas={ideas}
        review={reviewWay?.review}
        invites={invites}
        offer={offer}
        playHref={playHref}
        trail={trail}
        trailStep={trailStep}
        quickReview={quickReview}
        onRewatch={watch ? rewatch : undefined}
        backToToday={backToToday}
      />
    </>
  )
}

// Which of the two exercises a run left by a reload was in. A report not yet sent is the one from memory.
const partOf = (run: PendingReport | LessonRun): 'play' | 'recall' => ('step' in run && run.step !== 'recall' ? 'play' : 'recall')

// The line it was asking for. The refreshed page may have drawn another one for the next review: this
// run keeps its own.
const wayOf = (run: PendingReport | LessonRun) => ('step' in run && run.way) || run.path

// The lesson as the tab should remember it: nothing before the first move is worth keeping. Another
// reply opened in the middle of the line comes back to the line, and one seen after memory, to the end.
function runOf(s: GameState, exerciseId: string): LessonRun | null {
  if (s.step === 'open' || s.step === 'known' || s.step === 'train' || s.startedAt === null) return null
  if (s.step === 'branch' && !s.aside && (s.rewind || s.currentNodeId === s.startNodeId)) return null
  const step = s.aside?.step ?? (s.step === 'offer' ? (s.todo ? 'recall' : 'play') : s.step === 'close' ? 'play' : s.step)
  const { mistakes, pieceHints, revealedMoves, missed, helped, combo, bestCombo, hintLevel, startedAt, seconds, attemptId, completion, shown } = s
  const { exerciseMoves, currentNodeId } = s.aside ?? s
  const path = pathTo(exerciseMoves, currentNodeId)
  const way = step === 'recall' ? { way: mainLine(exerciseMoves).map((move) => move.san), after: s.after } : null
  return { exerciseId, step, path, ...way, mistakes, pieceHints, revealedMoves, missed, helped, combo, bestCombo, hintLevel, startedAt, completion, shown, ...(seconds !== null && { seconds }), ...(attemptId && { attemptId }) }
}

// The run this tab was in, when the lesson still has its moves. A recorded one only comes back with
// the page itself.
function keptRun({ watch, practice }: { watch: SessionExercise | null; practice: SessionExercise }): LessonRun | null {
  const run = readRun(browserSessionStorage(), practice.id, Date.now())
  const moves = run && (run.step === 'recall' ? practice : watch)?.moves
  if (!run || !moves || walkPath(moves, run.path).length < run.path.length) return null
  return run.completion && !pageCameBack() ? null : run
}
