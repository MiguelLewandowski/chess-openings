import { studyDaysBetween } from './StudyDay'

// Reading the board: the coordinate drill, after Lichess's (lichess.org/training/coordinate).
// Who never played cannot follow "the pawn on f4" yet. Two rounds:
// - warmup: the beginner's trail, right after the first piece moved. Five whole squares, the
//   easy ones (near the student's side) first; the student tries until right and the square
//   blinks after two misses. It is never failed: finishing it is the step.
// - full: the optional training. Ten questions, two columns, two rows, then six squares (the
//   name in the order it is read: letter, then number); one try each, quick answers build a
//   combo. The app names a square and the student taps it ("find"), or a square lights up and
//   the student picks its name ("name"), from either side of the board.
// The rounds run in the browser, so their result is the client's word: the XP they buy is
// small and capped per day, like the quick puzzle run.

export const BOARD_FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const
export const BOARD_RANKS = ['1', '2', '3', '4', '5', '6', '7', '8'] as const

export const COORDINATE_MODES = ['find', 'name'] as const
export type CoordinateMode = (typeof COORDINATE_MODES)[number]
export const COORDINATE_SIDES = ['white', 'black'] as const
export type CoordinateSide = (typeof COORDINATE_SIDES)[number]

export const COORDINATE_ROUND_KINDS = ['warmup', 'full'] as const
export type CoordinateRoundKind = (typeof COORDINATE_ROUND_KINDS)[number]

export type CoordinateQuestionKind = 'file' | 'rank' | 'square'

export interface CoordinateQuestion {
  kind: CoordinateQuestionKind
  // 'e' for a column, '4' for a row, 'e4' for a square.
  target: string
}

export interface CoordinateAnswer {
  question: CoordinateQuestion
  // find: the square tapped. name: the name chosen ('e', '4' or 'e4').
  answer: string
  // From the question shown to the answer.
  ms: number
  // Warmup only: the wrong taps before the right one (the warmup goes on until right).
  misses?: number
}

export const COORD_ROUND_SIZE = 10
export const COORD_ROUND_PLAN: readonly CoordinateQuestionKind[] = ['file', 'file', 'rank', 'rank', 'square', 'square', 'square', 'square', 'square', 'square']
export const WARMUP_SIZE = 5
// The rows each warmup square is drawn from: the student's own two rows, then the next two,
// then anywhere. Seen from the student's side, the near rows are the easy ones.
const WARMUP_ROWS: readonly (readonly string[])[] = [['1', '2'], ['1', '2'], ['3', '4'], ['3', '4'], BOARD_RANKS]
// After this many wrong taps on the same square, the right one blinks.
export const WARMUP_HINT_AFTER = 2
// Finishing the warmup is the step: a flat, small reward, whatever the taps.
export const WARMUP_XP = 2
const MAX_MISSES = 64
// A right answer under this keeps the combo going (a beginner reads a square in 2 to 3 s).
export const COORD_FAST_MS = 4000
// No answer takes longer than this; above it the round is forged.
const COORD_MAX_MS = 10 * 60 * 1000
// Two rounds' worth a day: the drill is a warm-up, not where the day's XP comes from.
export const COORD_DAILY_XP_CAP = 15

const isFile = (value: string) => /^[a-h]$/.test(value)
const isRank = (value: string) => /^[1-8]$/.test(value)
export const isBoardSquare = (value: string) => /^[a-h][1-8]$/.test(value)

export function isCoordinateMode(value: unknown): value is CoordinateMode {
  return typeof value === 'string' && (COORDINATE_MODES as readonly string[]).includes(value)
}

export function isCoordinateSide(value: unknown): value is CoordinateSide {
  return typeof value === 'string' && (COORDINATE_SIDES as readonly string[]).includes(value)
}

// a1 is dark; the corner at each player's right hand (h1, a8) is light.
export function isDarkSquare(square: string): boolean {
  const file = BOARD_FILES.indexOf(square[0] as (typeof BOARD_FILES)[number])
  const rank = Number(square[1])
  return (file + rank) % 2 === 1
}

const mirrorFile = (file: string) => BOARD_FILES[7 - BOARD_FILES.indexOf(file as (typeof BOARD_FILES)[number])]
const mirrorRank = (rank: string) => String(9 - Number(rank))

// The square in the same spot of the board seen from the other side: reading the board upside
// down is the beginner's classic slip when playing Black.
export function flipSquare(square: string): string {
  return `${mirrorFile(square[0])}${mirrorRank(square[1])}`
}

const ALL_SQUARES: readonly string[] = BOARD_FILES.flatMap((f) => BOARD_RANKS.map((r) => `${f}${r}`))

function valuesOf(kind: CoordinateQuestionKind): readonly string[] {
  return kind === 'file' ? BOARD_FILES : kind === 'rank' ? BOARD_RANKS : ALL_SQUARES
}

function pick(values: readonly string[], random: () => number): string {
  return values[Math.min(values.length - 1, Math.floor(random() * values.length))]
}

// The questions of one round, in the plan's order; never the same target twice in a row.
export function buildCoordinateRound(random: () => number = Math.random): CoordinateQuestion[] {
  const questions: CoordinateQuestion[] = []
  for (const kind of COORD_ROUND_PLAN) {
    const values = valuesOf(kind)
    let target = pick(values, random)
    const previous = questions[questions.length - 1]
    if (previous?.kind === kind && previous.target === target) target = values[(values.indexOf(target) + 1) % values.length]
    questions.push({ kind, target })
  }
  return questions
}

// The trail's warmup: five squares, near the student's side first, never the same twice in a row.
// White's rows; the page turns them for a student on the Black side.
export function buildWarmupRound(random: () => number = Math.random, side: CoordinateSide = 'white'): CoordinateQuestion[] {
  const questions: CoordinateQuestion[] = []
  for (const rows of WARMUP_ROWS) {
    const squares = BOARD_FILES.flatMap((f) => rows.map((r) => `${f}${side === 'white' ? r : mirrorRank(r)}`))
    let target = pick(squares, random)
    if (questions.some((q) => q.target === target)) target = squares.find((s) => !questions.some((q) => q.target === s)) ?? target
    questions.push({ kind: 'square', target })
  }
  return questions
}

// The warmup's hint: the right square blinks once the student missed it this many times.
export function warmupShowsHint(misses: number): boolean {
  return misses >= WARMUP_HINT_AFTER
}

// Right when it names the asked column, row or square. In "find" a column or a row is any of its
// squares; in "name" it is the letter or the number itself.
export function isCoordinateHit(question: CoordinateQuestion, answer: string): boolean {
  if (question.kind === 'square') return answer === question.target
  if (answer === question.target) return true
  if (!isBoardSquare(answer)) return false
  return question.kind === 'file' ? answer[0] === question.target : answer[1] === question.target
}

// The four names offered in the "name" mode: the right one, the one read from the other side of
// the board and, for a square, the two half-right ones (right letter or right number only).
export function coordinateChoices(question: CoordinateQuestion, random: () => number = Math.random, count = 4): string[] {
  const { kind, target } = question
  const near =
    kind === 'file'
      ? [mirrorFile(target)]
      : kind === 'rank'
        ? [mirrorRank(target)]
        : [flipSquare(target), `${target[0]}${mirrorRank(target[1])}`, `${mirrorFile(target[0])}${target[1]}`]
  const choices = [target, ...near.filter((c) => c !== target)]
  const values = valuesOf(kind)
  const start = Math.floor(random() * values.length)
  for (let i = 0; choices.length < count && i < values.length; i++) {
    const candidate = values[(start + i * 3) % values.length]
    if (!choices.includes(candidate)) choices.push(candidate)
  }
  for (let i = 0; choices.length < count && i < values.length; i++) {
    if (!choices.includes(values[i])) choices.push(values[i])
  }
  const shown = choices.slice(0, count)
  for (let i = shown.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(random() * (i + 1)))
    ;[shown[i], shown[j]] = [shown[j], shown[i]]
  }
  return shown
}

// Quick right answers in a row: the current run and the best of the round.
export function coordinateCombo(results: readonly { hit: boolean; ms: number }[]): { combo: number; best: number } {
  let combo = 0
  let best = 0
  for (const { hit, ms } of results) {
    combo = hit && ms <= COORD_FAST_MS ? combo + 1 : 0
    best = Math.max(best, combo)
  }
  return { combo, best }
}

// One XP per two right answers, and one more per five quick ones in a row: at most 7.
export function coordinateXp(correct: number, bestCombo: number): number {
  return Math.floor(Math.max(0, correct) / 2) + Math.floor(Math.max(0, bestCombo) / 5)
}

// No pass mark: a round is a practice, never a verdict. correct: right answers (in the warmup,
// right at the first tap, since every warmup square ends right).
export interface CoordinateRoundScore {
  correct: number
  total: number
  bestCombo: number
  xp: number
}

export function scoreCoordinateRound(answers: readonly CoordinateAnswer[], kind: CoordinateRoundKind = 'full'): CoordinateRoundScore {
  const results = answers.map((a) => ({ hit: isCoordinateHit(a.question, a.answer) && (kind === 'full' || (a.misses ?? 0) === 0), ms: a.ms }))
  const correct = results.filter((r) => r.hit).length
  const { best } = coordinateCombo(results)
  return { correct, total: answers.length, bestCombo: best, xp: kind === 'warmup' ? WARMUP_XP : coordinateXp(correct, best) }
}

export interface CoordinateXpEntry {
  at: Date
  xp: number
}

// On the Brasília calendar, like the rest of the day (see StudyDay).
export function capCoordinateXp(earned: number, entries: readonly CoordinateXpEntry[], now: Date): number {
  const today = entries.filter((e) => studyDaysBetween(e.at, now) === 0).reduce((sum, e) => sum + e.xp, 0)
  return Math.max(0, Math.min(earned, COORD_DAILY_XP_CAP - today))
}

export interface CoordinateRoundInput {
  kind?: CoordinateRoundKind
  mode: CoordinateMode
  side: CoordinateSide
  answers: readonly CoordinateAnswer[]
}

export type CoordinateRoundVerdict = 'ok' | 'kind' | 'mode' | 'side' | 'size' | 'plan' | 'target' | 'answer' | 'time'

// A round the app could have built and played: the plan's kinds in order, names on the board,
// answers of the mode's form and human times.
export function judgeCoordinateRound({ kind = 'full', mode, side, answers }: CoordinateRoundInput): CoordinateRoundVerdict {
  if (!(COORDINATE_ROUND_KINDS as readonly string[]).includes(kind)) return 'kind'
  if (!isCoordinateMode(mode)) return 'mode'
  if (!isCoordinateSide(side)) return 'side'
  if (kind === 'warmup') return judgeWarmup(mode, answers)
  if (answers.length !== COORD_ROUND_SIZE) return 'size'
  for (let i = 0; i < answers.length; i++) {
    const { question, answer, ms } = answers[i]
    if (question.kind !== COORD_ROUND_PLAN[i]) return 'plan'
    const validTarget = question.kind === 'file' ? isFile(question.target) : question.kind === 'rank' ? isRank(question.target) : isBoardSquare(question.target)
    if (!validTarget) return 'target'
    const validAnswer =
      mode === 'find' ? isBoardSquare(answer) : question.kind === 'file' ? isFile(answer) : question.kind === 'rank' ? isRank(answer) : isBoardSquare(answer)
    if (!validAnswer) return 'answer'
    if (!Number.isInteger(ms) || ms < 0 || ms > COORD_MAX_MS) return 'time'
    const previous = answers[i - 1]?.question
    if (previous && previous.kind === question.kind && previous.target === question.target) return 'plan'
  }
  return 'ok'
}

// The warmup: five squares to find, each ended on the right one after some misses.
function judgeWarmup(mode: CoordinateMode, answers: readonly CoordinateAnswer[]): CoordinateRoundVerdict {
  if (mode !== 'find') return 'mode'
  if (answers.length !== WARMUP_SIZE) return 'size'
  for (let i = 0; i < answers.length; i++) {
    const { question, answer, ms, misses = 0 } = answers[i]
    if (question.kind !== 'square') return 'plan'
    if (!isBoardSquare(question.target)) return 'target'
    if (answer !== question.target) return 'answer'
    if (!Number.isInteger(ms) || ms < 0 || ms > COORD_MAX_MS) return 'time'
    if (!Number.isInteger(misses) || misses < 0 || misses > MAX_MISSES) return 'answer'
    if (answers.slice(0, i).some((a) => a.question.target === question.target)) return 'plan'
  }
  return 'ok'
}
