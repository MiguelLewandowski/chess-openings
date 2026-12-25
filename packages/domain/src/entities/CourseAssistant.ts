import { metricsDay } from '../metrics/ProductEvent'

// "Ask the course assistant": what goes in, what comes out, and the rules that need no chess board.
// Code gathers the facts and checks the answer; the model only writes.

export const ASSISTANT_QUESTIONS_PER_DAY = 10
export const ASSISTANT_QUESTIONS_PER_MONTH = 60
export const ASSISTANT_QUESTION_MAX_LENGTH = 300
export const ASSISTANT_ANSWER_MAX_WORDS = 60
// What a course may spend with the model in a month, in US cents, until somebody changes it.
export const ASSISTANT_DEFAULT_CEILING_CENTS = 500
// The whole answer, retry included. Past it the student gets the one written by code.
export const ASSISTANT_TIME_LIMIT_MS = 25_000
// A second draft needs at least this much of the time left.
export const ASSISTANT_RETRY_MIN_MS = 6_000

export type Side = 'w' | 'b'
export type AssistantRefusal = 'none' | 'off_topic' | 'person' | 'identity' | 'order'
// general: common chess knowledge, neither the classes nor the engine said it.
export type AssistantOrigin = 'lecture' | 'engine' | 'both' | 'general'

export const ASSISTANT_REFUSALS: readonly AssistantRefusal[] = ['none', 'off_topic', 'person', 'identity', 'order']
export const ASSISTANT_ORIGINS: readonly AssistantOrigin[] = ['lecture', 'engine', 'both', 'general']

export interface AssistantSettings {
  enabled: boolean
  ceilingCents: number
  instructionsVersion: string
}

// Money is counted in millionths of a dollar: one answer costs a fraction of a cent.
export const MICROS_PER_CENT = 10_000
// A call that never answered may still be charged: the ceiling counts it as a dear one (2 cents).
export const LOST_CALL_COST_MICROS = 20_000

// Off by default, and off again when the month's money is gone.
export function assistantIsOn(settings: AssistantSettings | null, spentMicros: number): boolean {
  return !!settings?.enabled && spentMicros < settings.ceilingCents * MICROS_PER_CENT
}

// The month in Brasília, "2026-12": the prefix of every day in it.
export const assistantMonth = (now: Date): string => metricsDay(now).slice(0, 7)

export interface EngineNote {
  san: string[]
  // Centipawns from White's side; a mate counts as 10000.
  cp: number
  mate: number | null
}

export interface EngineLine extends EngineNote {
  // Material White wins (+) or loses (-) by the end of the line.
  material: number
}

export interface AssistantGame {
  // Every position, first to last; sans[i] was played on fens[i].
  fens: string[]
  sans: string[]
}

export interface MentionedMove {
  san: string
  // The board where the move is legal.
  fen: string
  // As the lesson prints it: "5.b3", "5...Nc6".
  label: string
  // now: legal in the question's position. before: an earlier position. threat: the other side's.
  when: 'now' | 'before' | 'threat'
}

export interface JudgedMove extends MentionedMove {
  line: EngineLine
  // The best line of the same board, to compare with.
  best: EngineLine
}

export interface PopularMove {
  san: string
  share: number
}

// One word of a class: when it was said, the word, and whether it is sure enough to be quoted.
export interface SpokenWord {
  at: number
  word: string
  sure: boolean
}

export interface LectureExcerpt {
  id: string
  title: string
  url: string
  startsAt: number
  text: string
  boards: string[]
  words: SpokenWord[]
}

export type BoardMatch = 'same' | 'near' | 'structure' | null

export interface FoundExcerpt {
  excerpt: LectureExcerpt
  // The part the model reads: a long excerpt is cut around what matched.
  shown: string
  match: BoardMatch
}

export interface AssistantFacts {
  game: AssistantGame
  student: Side
  // Up to three lines of the question's position, best first. Empty: nobody measured it.
  best: EngineLine[]
  // The number came from the student's browser, not from the course's notes.
  quick: boolean
  mentioned: MentionedMove[]
  judged: JudgedMove[]
  // Moves the student named that are not possible anywhere in the game.
  illegal: string[]
  popular: PopularMove[]
  excerpts: FoundExcerpt[]
  // "What does he want?": the moves of the answer are the opponent's.
  aboutOpponent: boolean
  // What a term means, how two names differ, how to study: the only questions common knowledge answers.
  concept: boolean
  // What the model reads.
  text: string
}

// The model writes exactly this. Everything else on the screen is written by code.
export interface AssistantDraft {
  refusal: AssistantRefusal
  answer: string
  moves: string[]
  // `excerpt` is the number of the excerpt in the facts, from 1; `proof` is copied from it.
  sources: { excerpt: number; proof: string }[]
  origin: AssistantOrigin
}

export interface AssistantArrow {
  san: string
  from: string
  to: string
}

export interface AssistantLine {
  fen: string
  san: string[]
  label: string
}

export interface AssistantSource {
  title: string
  url: string
  second: number
  minute: string
  // The words of the class, only when the transcript is sure of every one.
  quote: string | null
  // The class shows this very position or names the same move. False: only something close.
  same: boolean
}

export interface AssistantAnswer {
  text: string
  origin: AssistantOrigin
  // The label on the screen says the engine's number is a quick one.
  quick: boolean
  refusal: AssistantRefusal
  source: AssistantSource | null
  arrow: AssistantArrow | null
  line: AssistantLine | null
  // code: the safe answer, after the model failed twice.
  author: 'model' | 'code'
}

// What the screen shows while the model is still writing.
export interface AssistantPreview {
  text: string
  arrow: AssistantArrow | null
}

export interface AnswerProblem {
  rule: string
  // What the model reads in the second try.
  reason: string
}

export const boardKey = (fen: string): string => fen.split(' ').slice(0, 4).join(' ')
export const sideToMove = (fen: string): Side => (fen.split(' ')[1] === 'b' ? 'b' : 'w')
export const moveLabel = (fen: string, san: string): string => `${fen.split(' ')[5] ?? '1'}${sideToMove(fen) === 'w' ? '.' : '...'}${san}`

export const questionBoard = ({ game }: Pick<AssistantFacts, 'game'>): string => game.fens[game.fens.length - 1]

// How much the side to move loses by playing this instead of the best, in centipawns.
export const priceOf = ({ fen, line, best }: Pick<JudgedMove, 'fen' | 'line' | 'best'>): number =>
  Math.max(0, sideToMove(fen) === 'w' ? best.cp - line.cp : line.cp - best.cp)

export type MoveVerdict = 'best' | 'fine' | 'worse' | 'mistake' | 'blunder'
export const BEST_MAX_PRICE = 15

export function verdictOf(price: number): MoveVerdict {
  if (price <= BEST_MAX_PRICE) return 'best'
  if (price < 50) return 'fine'
  if (price < 120) return 'worse'
  return price < 250 ? 'mistake' : 'blunder'
}

export type BalanceWord = 'equal' | 'slight' | 'better' | 'winning' | 'mate'

export function balanceOf(cp: number): { side: Side; word: BalanceWord } {
  const size = Math.abs(cp)
  const word = size >= 9000 ? 'mate' : size < 40 ? 'equal' : size < 90 ? 'slight' : size < 200 ? 'better' : 'winning'
  return { side: cp >= 0 ? 'w' : 'b', word }
}

// Common knowledge is the one origin only the model can tell, and code keeps it to questions about
// a concept: a plan, an advice or a move came from somewhere.
export const isGeneral = (draft: Pick<AssistantDraft, 'origin'>, facts: Pick<AssistantFacts, 'concept'>): boolean =>
  draft.origin === 'general' && facts.concept

// Read off the answer itself, never taken from the model's own label.
export function originOf(draft: AssistantDraft, facts: Pick<AssistantFacts, 'concept'>): AssistantOrigin {
  if (isGeneral(draft, facts)) return 'general'
  if (draft.sources.length === 0) return 'engine'
  return /\b(?:motor|engine)\b/i.test(draft.answer) ? 'both' : 'lecture'
}

export const EXCERPTS_BY_BOARD = 10
export const EXCERPTS_BY_WORDS = 5

// The board alone pushed the right speech out of a general question's list: the words get their
// own places.
export function mergeExcerpts(byBoard: readonly FoundExcerpt[], byWords: readonly FoundExcerpt[]): FoundExcerpt[] {
  const merged = new Map<string, FoundExcerpt>()
  for (const found of [...byBoard.slice(0, EXCERPTS_BY_BOARD), ...byWords.slice(0, EXCERPTS_BY_WORDS)]) {
    if (!merged.has(found.excerpt.id)) merged.set(found.excerpt.id, found)
  }
  return [...merged.values()]
}
