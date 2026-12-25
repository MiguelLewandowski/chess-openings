// "From zero to 1000": the beginner's trail, in the five phases of the study report (docs/estudio/
// reports/Do zero aos 1000 de rating.md). Static and versioned here, pointing only at content the
// app already has: the two tutorial courses (see TrailLessons), the coordinate drill, the puzzle themes, the safety drill, the bots and the
// own-mistakes drill.
// Every step is measured from data the app already stores; none is ticked by hand.
// The progress is a read (CQRS-lite): the API gathers TrailFacts, this turns them into the view.

import { FIRST_STEPS_SLUG, FUNDAMENTALS_SLUG } from './TutorialSequence'
import { FIRST_STEPS as pp, FUNDAMENTALS as fu, trailLessonFinder, type TrailLessonFact, type TrailLessonRef } from './TrailLessons'
import { puzzleTrains, type PuzzleTheme } from './PuzzleTheme'
import { PAWN_HOME, PAWN_QUEEN } from './LessonPawn'
import { LIGHT_BENTO, opponentOf } from './GameLadder'
import { isOddsStart, isStartingPosition } from './GameStart'
import { isFullGame, isUnaidedGame, sparringOutcome, type GameHelp, type SparringRecord } from './SparringGame'
import type { KnowsMoves, TrailPawnRank, TrailPhaseState, TrailPhaseView, TrailProgress, TrailStepView } from '../read-models/trail.read-model'

export type TrailPhaseKey = 'rules' | 'no-blunders' | 'first-strike' | 'opening-traps' | 'close-door'

export type TrailCheck =
  // Done when every lesson is done (a lesson is done once its main exercise has progress).
  | { kind: 'lessons'; lessons: readonly TrailLessonRef[] }
  // Puzzles of the theme right at the first try, without a hint: `target` of some BLOCK in a row.
  | { kind: 'puzzles'; theme: PuzzleTheme; target: number }
  // Coordinate rounds finished (the warmup or the full drill), whatever the score: never a gate.
  | { kind: 'coordinates'; target: number }
  // Safety-drill answers marked right.
  | { kind: 'safety'; target: number }
  // Finished games against this bot or a stronger one, any result; or a win where the bot gave
  // pieces away.
  | { kind: 'bot-game'; level: string; target: number }
  // Games won, without help, against this bot or a stronger one.
  | { kind: 'bot-win'; level: string; target: number }
  // Lessons done in opening courses (not the tutorials).
  | { kind: 'opening-lessons'; target: number }
  // Cards of the own-mistakes drill answered right, or games of the app reviewed: the drill needs
  // an account elsewhere, the review does not.
  | { kind: 'mistakes'; target: number; reviews: number }

export interface TrailStep {
  key: string
  // About how long the step takes, for the "5 min" beside it: a rough guide, not a deadline.
  minutes: number
  check: TrailCheck
  // Added to a phase after the trail went live: someone who had already closed the phase sees it
  // open again until they do this step, and closing it then is no new milestone.
  addedLater?: boolean
}

export interface TrailPhase {
  key: TrailPhaseKey
  // The usual rating (Chess.com rapid) on leaving the phase; null for the rules, before any rating.
  // A typical range, never a promise: the report warns against "X hours = +Y points".
  rating: { from: number; to: number } | null
  steps: readonly TrailStep[]
}

// A block of 12 positions of the same theme, as in the Steps method the report follows. It passes
// with at most two misses: 12 right among 50 tries is luck, not a habit.
const BLOCK = 12
const BLOCK_RIGHT = 10
// Until this day a block closed with 12 puzzles solved, whatever the misses. Who closed one then
// keeps it: the trail never takes a step back.
export const TRAIL_BLOCK_SINCE = new Date('2026-12-26T03:00:00.000Z')

export const BEGINNER_TRAIL: readonly TrailPhase[] = [
  {
    key: 'rules',
    rating: null,
    steps: [
      // The first minute is a win: a pawn moved. Then the names of the squares the student just
      // saw, so "the pawn on f4" makes sense before the other pieces.
      { key: 'first-piece', minutes: 3, check: { kind: 'lessons', lessons: [pp.pawn] } },
      { key: 'read-board', minutes: 2, check: { kind: 'coordinates', target: 1 }, addedLater: true },
      { key: 'pieces-lines', minutes: 9, check: { kind: 'lessons', lessons: [pp.rook, pp.bishop, pp.queen] } },
      { key: 'pieces-jumps', minutes: 6, check: { kind: 'lessons', lessons: [pp.knight, pp.king] } },
      { key: 'special-moves', minutes: 9, check: { kind: 'lessons', lessons: [pp.castling, pp.enPassant, pp.promotion] } },
      { key: 'check-and-mate', minutes: 6, check: { kind: 'lessons', lessons: [pp.checkmate, fu.answeringCheck] } },
      { key: 'first-game', minutes: 10, check: { kind: 'bot-game', level: 'l400', target: 1 } },
    ],
  },
  {
    key: 'no-blunders',
    rating: { from: 400, to: 600 },
    steps: [
      { key: 'piece-values', minutes: 6, check: { kind: 'lessons', lessons: [fu.pieceValues, fu.trades] } },
      { key: 'hanging-pieces', minutes: 10, check: { kind: 'puzzles', theme: 'hangingPiece', target: BLOCK_RIGHT } },
      { key: 'mate-in-one', minutes: 8, check: { kind: 'puzzles', theme: 'mateIn1', target: BLOCK_RIGHT } },
      { key: 'safety-check', minutes: 10, check: { kind: 'safety', target: BLOCK } },
      { key: 'beat-bento', minutes: 30, check: { kind: 'bot-win', level: 'l400', target: 3 } },
    ],
  },
  {
    key: 'first-strike',
    rating: { from: 600, to: 800 },
    steps: [
      { key: 'double-attacks', minutes: 6, check: { kind: 'lessons', lessons: [fu.knightFork, fu.queenFork] } },
      { key: 'basic-mates', minutes: 10, check: { kind: 'lessons', lessons: [fu.backRankMate, fu.ladderMate, fu.queenMate] } },
      { key: 'forks', minutes: 10, check: { kind: 'puzzles', theme: 'fork', target: BLOCK_RIGHT } },
      { key: 'back-rank', minutes: 10, check: { kind: 'puzzles', theme: 'backRankMate', target: BLOCK_RIGHT } },
      { key: 'safety-habit', minutes: 25, check: { kind: 'safety', target: 3 * BLOCK } },
      { key: 'beat-clara', minutes: 15, check: { kind: 'bot-win', level: 'l600', target: 1 } },
    ],
  },
  {
    key: 'opening-traps',
    rating: { from: 800, to: 1000 },
    steps: [
      { key: 'golden-rules', minutes: 9, check: { kind: 'lessons', lessons: [fu.centre, fu.development, fu.earlyQueen] } },
      { key: 'opening-traps', minutes: 9, check: { kind: 'lessons', lessons: [fu.scholarsMate, fu.foolsMate, fu.legalTrap] } },
      { key: 'pins-and-skewers', minutes: 9, check: { kind: 'lessons', lessons: [fu.pin, fu.skewer, fu.discoveredAttack] } },
      { key: 'pins', minutes: 10, check: { kind: 'puzzles', theme: 'pin', target: BLOCK_RIGHT } },
      { key: 'mate-in-two', minutes: 12, check: { kind: 'puzzles', theme: 'mateIn2', target: BLOCK_RIGHT } },
      { key: 'beat-davi', minutes: 15, check: { kind: 'bot-win', level: 'l800', target: 1 } },
    ],
  },
  {
    key: 'close-door',
    rating: { from: 1000, to: 1000 },
    steps: [
      { key: 'pawn-endings', minutes: 6, check: { kind: 'lessons', lessons: [fu.opposition, fu.squareRule] } },
      { key: 'own-mistakes', minutes: 15, check: { kind: 'mistakes', target: 10, reviews: 3 } },
      { key: 'discovered', minutes: 10, check: { kind: 'puzzles', theme: 'discoveredAttack', target: BLOCK_RIGHT } },
      { key: 'skewers', minutes: 10, check: { kind: 'puzzles', theme: 'skewer', target: BLOCK_RIGHT } },
      // An opening course only at the end: below 1000 tactics decide games, not memorised lines.
      { key: 'study-opening', minutes: 3, check: { kind: 'lessons', lessons: [fu.studyingOpenings] } },
      { key: 'opening-course', minutes: 15, check: { kind: 'opening-lessons', target: 3 } },
      { key: 'beat-elisa', minutes: 15, check: { kind: 'bot-win', level: 'l1000', target: 1 } },
    ],
  },
]

const allChecks = BEGINNER_TRAIL.flatMap((phase) => phase.steps.map((step) => step.check))

export const TRAIL_COURSES: readonly string[] = [FIRST_STEPS_SLUG, FUNDAMENTALS_SLUG]
export const TRAIL_PUZZLE_THEMES: readonly PuzzleTheme[] = [
  ...new Set(allChecks.flatMap((check) => (check.kind === 'puzzles' ? [check.theme] : []))),
]

// What the API reads for the trail; nothing else is needed.
export interface TrailFacts {
  // The lessons of TRAIL_COURSES present in the library, done or not.
  lessons: readonly TrailLessonFact[]
  // Per theme, the first answer to each puzzle, oldest first: right without a hint, or not.
  answersByTheme: Readonly<Record<string, readonly boolean[]>>
  // Per theme, the distinct puzzles solved before TRAIL_BLOCK_SINCE.
  solvedBefore: Readonly<Record<string, number>>
  safetySolved: number
  // Coordinate rounds finished, of any kind.
  coordinateRounds: number
  // One entry per finished game against a bot; `odds`: he gave pieces away.
  botGames: readonly { level: string | null; won: boolean; odds?: boolean }[]
  openingLessonsDone: number
  mistakesSolved: number
  // Full games against a bot, reviewed with the coach.
  gamesReviewed: number
}

export function emptyTrailFacts(): TrailFacts {
  return { lessons: [], answersByTheme: {}, solvedBefore: {}, safetySolved: 0, coordinateRounds: 0, botGames: [], openingLessonsDone: 0, mistakesSolved: 0, gamesReviewed: 0 }
}

// An answer to a puzzle as stored, with the tags of the puzzle and the theme the student was
// training (null for the puzzle of the day and the adaptive training).
export interface RecordedPuzzleAnswer {
  puzzleId: string
  right: boolean
  at: Date
  theme: string | null
  tags: readonly string[]
}

// What the trail counts of the puzzles, from the answers oldest first. A puzzle carries many
// tags, and until TRAIL_BLOCK_SINCE one answer counted in every step it had a tag of. Since then
// it counts in one only: the theme the student chose, or else the first of the trail.
export function trailPuzzleFacts(answers: readonly RecordedPuzzleAnswer[]): Pick<TrailFacts, 'answersByTheme' | 'solvedBefore'> {
  const answersByTheme: Record<string, boolean[]> = {}
  const solvedBefore: Record<string, number> = {}
  const answered = new Set<string>()
  const solved = new Set<string>()
  for (const { puzzleId, right, at, theme, tags } of answers) {
    const early = at < TRAIL_BLOCK_SINCE
    if (!answered.has(puzzleId)) {
      for (const counted of early ? tags : stepThemeOf(theme, tags)) (answersByTheme[counted] ??= []).push(right)
      answered.add(puzzleId)
    }
    if (early && right && !solved.has(puzzleId)) {
      for (const tag of tags) solvedBefore[tag] = (solvedBefore[tag] ?? 0) + 1
      solved.add(puzzleId)
    }
  }
  return { answersByTheme, solvedBefore }
}

// The one theme an answer counts for, or none.
function stepThemeOf(chosen: string | null, tags: readonly string[]): readonly PuzzleTheme[] {
  const trained = TRAIL_PUZZLE_THEMES.filter((theme) => puzzleTrains(theme, tags))
  return chosen === null ? trained.slice(0, 1) : trained.filter((theme) => theme === chosen)
}

export interface RecordedBotGame extends SparringRecord, GameHelp {
  level: string | null
}

// What the trail counts of a game: a full one from the starting position, whatever the result, or a
// win where the bot gave pieces away (a loss there is one more try at the same step). A game from a
// set-up position ("Play from here" on a lesson, "Redo from this move", /play?fen=...) can start a
// move from mate, and a resign on move 0 is no game: neither beats a bot. Null when the game does
// not count. A win with help (a hint, the evaluation bar, more than one undo) is a game played, not
// a bot beaten.
export function trailBotGame(game: RecordedBotGame): TrailFacts['botGames'][number] | null {
  const outcome = sparringOutcome(game)
  if (outcome === null || !isFullGame(game)) return null
  const counted = { level: opponentOf(game.level), won: outcome === 'win' && isUnaidedGame(game) }
  if (isStartingPosition(game.startFen)) return counted
  return isOddsStart(game.startFen) && outcome === 'win' ? { ...counted, odds: true } : null
}

// "l600" -> 600; anything else (an older game without level, an engine key) -> null.
export function botLevelRating(level: string | null): number | null {
  const match = level ? /^l(\d+)$/.exec(level) : null
  return match ? Number(match[1]) : null
}

// Right answers in the last block, or the whole target once any block of the past reached it: a
// passed block stays passed, however the next answers go.
function blockRight(theme: string, target: number, facts: TrailFacts): number {
  const answers = facts.answersByTheme[theme] ?? []
  const rightIn = (end: number) => answers.slice(Math.max(0, end - BLOCK), end).filter(Boolean).length
  if ((facts.solvedBefore[theme] ?? 0) >= BLOCK || answers.some((_, i) => rightIn(i + 1) >= target)) return target
  return rightIn(answers.length)
}

type Measure = Pick<TrailStepView, 'current' | 'target' | 'counts' | 'to'>

// Null when every lesson the step asks for left its course: nothing is left to do in it.
function measure(check: TrailCheck, facts: TrailFacts, findLesson: ReturnType<typeof trailLessonFinder>): Measure | null {
  switch (check.kind) {
    case 'lessons': {
      const asked = check.lessons.map(findLesson).filter((l) => l !== undefined)
      if (asked.length === 0) return null
      const present = asked.filter((l) => l !== null)
      const firstMissing = present.find((l) => !l.completed) ?? present[0]
      return {
        current: present.filter((l) => l.completed).length,
        target: asked.length,
        to: { kind: 'lesson', lessonId: firstMissing?.id ?? null },
      }
    }
    case 'puzzles':
      return { current: blockRight(check.theme, check.target, facts), target: check.target, to: { kind: 'puzzles', theme: check.theme } }
    case 'coordinates':
      return { current: facts.coordinateRounds, target: check.target, to: { kind: 'coordinates' } }
    case 'safety':
      return { current: facts.safetySolved, target: check.target, to: { kind: 'safety' } }
    case 'bot-game':
    case 'bot-win': {
      const floor = botLevelRating(check.level) ?? Infinity
      const games = facts.botGames.filter((g) => (botLevelRating(g.level) ?? -1) >= floor && (check.kind === 'bot-game' || (g.won && !g.odds)))
      // The first game is the one the student can win: the first rung of the ladder.
      return { current: games.length, target: check.target, to: { kind: 'bot', level: check.kind === 'bot-game' ? LIGHT_BENTO : check.level } }
    }
    case 'opening-lessons':
      return { current: facts.openingLessonsDone, target: check.target, to: { kind: 'library' } }
    case 'mistakes':
      if (facts.gamesReviewed > 0 && (facts.mistakesSolved === 0 || (facts.gamesReviewed >= check.reviews && facts.mistakesSolved < check.target)))
        return { current: facts.gamesReviewed, target: check.reviews, counts: 'reviews', to: { kind: 'mistakes' } }
      return { current: facts.mistakesSolved, target: check.target, to: { kind: 'mistakes' } }
  }
}

function stepView(step: TrailStep, measured: Measure): TrailStepView {
  const { current, target, counts, to } = measured
  return { key: step.key, minutes: step.minutes, done: current >= target, current: Math.min(current, target), target, ...(counts && { counts }), to }
}

export interface TrailOptions {
  // "I already know how the pieces move": the way on starts at phase 1. The rules stay open.
  // Whoever studies an opening and never touched the rules answered it by doing.
  skipRules?: boolean
  // The same answer as kept in the account.
  knowsMoves?: KnowsMoves | null
}

// Linear: one way on, the first step not done in order (past the rules when they are skipped).
// Nothing is ever locked, though: a phase further on is shown as "next up" (ahead) until the
// student gets there or already did something in it (someone who already plays).
export function beginnerTrailProgress(facts: TrailFacts, trail: readonly TrailPhase[] = BEGINNER_TRAIL, options: TrailOptions = {}): TrailProgress {
  const named = trail.flatMap((phase) => phase.steps.flatMap((step) => (step.check.kind === 'lessons' ? step.check.lessons : [])))
  const findLesson = trailLessonFinder(named, facts.lessons)
  const views = trail.map((phase) => {
    const steps = phase.steps.flatMap((step) => {
      const measured = measure(step.check, facts, findLesson)
      return measured ? [stepView(step, measured)] : []
    })
    return { phase, steps, doneSteps: steps.filter((s) => s.done).length }
  })

  const touched = (key: TrailPhaseKey) => views.some((v) => v.phase.key === key && v.steps.some((s) => s.current > 0))
  const studiesOpenings = facts.openingLessonsDone > 0
  const playsAlready = studiesOpenings && !touched('rules')
  const knowsMoves = options.knowsMoves ?? null
  const skipRules = (options.skipRules ?? false) || knowsMoves !== null || playsAlready

  let next: TrailProgress['next'] = null
  for (const { phase, steps } of views) {
    if (skipRules && phase.key === 'rules') continue
    const step = steps.find((s) => !s.done)
    if (step) {
      next = { phase: phase.key, step: step.key, to: step.to }
      break
    }
  }
  const phases: TrailPhaseView[] = views.map(({ phase, steps, doneSteps }) => {
    const state: TrailPhaseState =
      doneSteps === steps.length ? 'done' : phase.key === next?.phase || steps.some((s) => s.current > 0) ? 'open' : 'ahead'
    return { key: phase.key, rating: phase.rating, state, doneSteps, totalSteps: steps.length, steps }
  })
  const doneSteps = phases.reduce((sum, p) => sum + p.doneSteps, 0)
  const totalSteps = phases.reduce((sum, p) => sum + p.totalSteps, 0)
  // The dashboard card is for a beginner: started as soon as anything of the first two phases
  // counts (one lesson of a step of four), not only a whole step. Progress further on (a fork
  // puzzle, an opening lesson) is what someone who already plays does. So is an opening course
  // with nothing of the rules done, even with a mate-in-one puzzle solved.
  const started = (touched('rules') || touched('no-blunders')) && !playsAlready
  return { phases, next, pawn: trailPawn(views.map((v) => v.phase), phases, skipRules), doneSteps, totalSteps, started, studiesOpenings, knowsMoves }
}

// The student as a pawn: at home until the first lesson, on the 4th rank once the rules are known,
// then a square per phase closed, in order, and a queen past the last one. Steps added to a phase
// later do not count, so a phase that opens again never sends the pawn back.
function trailPawn(trail: readonly TrailPhase[], phases: readonly TrailPhaseView[], skipRules: boolean): TrailPawnRank {
  const addedLater = new Set(trail.flatMap((phase) => phase.steps.filter((step) => step.addedLater).map((step) => step.key)))
  const closed = phases.map((phase) => (skipRules && phase.key === 'rules') || phase.steps.every((step) => step.done || addedLater.has(step.key)))
  const firstOpen = closed.indexOf(false)
  if (firstOpen === 0) return phases[0].steps[0].done ? 3 : PAWN_HOME
  return (firstOpen < 0 ? PAWN_QUEEN : 3 + firstOpen) as TrailPawnRank
}


// What one action (a lesson, a game, a puzzle) changed on the trail, from two reads around it:
// the steps it finished, the phase it closed (null when none did, so a celebration shows once)
// and the next step to take.
export interface TrailAdvance {
  doneSteps: string[]
  closedPhase: string | null
  next: TrailProgress['next']
}

export function trailAdvance(before: TrailProgress, after: TrailProgress, trail: readonly TrailPhase[] = BEGINNER_TRAIL): TrailAdvance {
  const doneBefore = new Set(before.phases.flatMap((p) => p.steps.filter((s) => s.done).map((s) => s.key)))
  const closedBefore = new Set(before.phases.filter((p) => p.state === 'done').map((p) => p.key))
  const addedLater = new Set(trail.flatMap((p) => p.steps.filter((s) => s.addedLater).map((s) => s.key)))
  // A phase closed again only by a step added later was closed once already, before the step
  // existed (every original step was done): the milestone is celebrated the first time only.
  const reclosed = (phase: TrailProgress['phases'][number]) => {
    const justDone = phase.steps.filter((s) => !doneBefore.has(s.key))
    return justDone.length > 0 && justDone.every((s) => addedLater.has(s.key))
  }
  return {
    doneSteps: after.phases.flatMap((p) => p.steps.filter((s) => s.done && !doneBefore.has(s.key)).map((s) => s.key)),
    closedPhase: after.phases.find((p) => p.state === 'done' && !closedBefore.has(p.key) && !reclosed(p))?.key ?? null,
    next: nextAfterAction(before, after),
  }
}

// The step the action worked on is the one it moved (the first one, when it counts in several,
// as a won game does). An action that moved nothing (a lesson replayed) keeps the trail's "next".
function nextAfterAction(before: TrailProgress, after: TrailProgress): TrailProgress['next'] {
  const progressBefore = new Map(before.phases.flatMap((p) => p.steps.map((s) => [s.key, s.current] as const)))
  const worked = after.phases.flatMap((p) => p.steps).find((step) => step.current > (progressBefore.get(step.key) ?? 0))
  return trailNextFrom(after, worked?.key ?? null)
}

// The way on from a step: that step while it is still pending, else the first pending step after
// it; only when nothing is left after it, the first pending step before (the trail's own "next").
// Someone who opened a step further on is never sent back to an earlier one while there is a
// step ahead. An unknown step (or none) keeps the trail's "next".
export function trailNextFrom(trail: TrailProgress, stepKey: string | null): TrailProgress['next'] {
  const steps = trail.phases.flatMap((phase) => phase.steps.map((step) => ({ phase: phase.key, step })))
  const from = steps.findIndex(({ step }) => step.key === stepKey)
  if (from < 0) return trail.next
  const ahead = steps.slice(from).find(({ step }) => !step.done)
  return ahead ? { phase: ahead.phase, step: ahead.step.key, to: ahead.step.to } : trail.next
}

// The step a lesson opened from the trail belongs to: the one whose button leads to it.
export function trailStepOfLesson(trail: TrailProgress, lessonId: string): string | null {
  for (const phase of trail.phases) {
    for (const step of phase.steps) if (step.to.kind === 'lesson' && step.to.lessonId === lessonId) return step.key
  }
  return null
}
