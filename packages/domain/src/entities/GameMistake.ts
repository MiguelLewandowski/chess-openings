import type { PuzzleResult } from './PuzzleRating'
import { PUZZLE_HINT_XP, PUZZLE_SOLVED_XP } from './PuzzleRating'

// "Learn from your mistakes": the moves where the student lost a lot in their own games become
// "find the better move" exercises. Which moves qualify is decided here, in numbers; finding them
// (the engine) runs in the browser and naming the kind of mistake (the board rules) too.

// The kinds of mistake the board rules can name (the sparring review uses the same rules).
export const GAME_MISTAKE_KINDS = ['missed-mate', 'allowed-mate', 'hung-piece', 'missed-fork', 'missed-capture', 'inaccuracy'] as const
export type GameMistakeKind = (typeof GAME_MISTAKE_KINDS)[number]

export function isGameMistakeKind(value: string): value is GameMistakeKind {
  return (GAME_MISTAKE_KINDS as readonly string[]).includes(value)
}

export const GAME_MISTAKE_PIECES = ['p', 'n', 'b', 'r', 'q', 'k'] as const
export type GameMistakePiece = (typeof GAME_MISTAKE_PIECES)[number]

export function isGameMistakePiece(value: string): value is GameMistakePiece {
  return (GAME_MISTAKE_PIECES as readonly string[]).includes(value)
}

// An engine score from the point of view of the side to move: centipawns, or a mate in `mate`
// moves (positive: the side to move mates; negative: it gets mated).
export type MoverScore = { cp: number } | { mate: number }

const CP_LIMIT = 1000
const CP_SLOPE = 0.00368208

// The side to move's chances, 0 to 100, on Lichess's winning-chances curve (the one the eval bar
// and the sparring review use): from 0 to -2 pawns costs ~18 points, from +4 to +2 only ~15.
export function winChance(score: MoverScore): number {
  if ('mate' in score) return score.mate > 0 ? 100 : 0
  const cp = Math.max(-CP_LIMIT, Math.min(CP_LIMIT, score.cp))
  return 50 + 50 * (2 / (1 + Math.exp(-CP_SLOPE * cp)) - 1)
}

// Lichess calls a drop of 15 points (0.3 on its -1..1 scale) a blunder; around equality it is
// about two pawns. Smaller drops are not worth a card for a student under 1000.
export const MISTAKE_MIN_DROP = 15
// The better move must stand out: at least 15 points above the second best, so the card has one
// clear answer (Lichess's puzzle generator asks for an "only move" too). Without it a card would
// refuse a move just as good as the one we stored.
export const MISTAKE_MIN_GAP = 15
// A position already lost (under 10%) teaches little: any move loses.
export const MISTAKE_MIN_BEFORE = 10
// One bad game must not fill the deck, and one import stays a short session.
export const MISTAKES_PER_GAME = 2
export const MISTAKES_PER_IMPORT = 20
// The games read per import: enough to see a pattern, few enough to analyse in the browser.
export const MISTAKE_GAMES = 20

export interface MistakeEvaluation {
  // The student's chances (0–100) before the move, after the move they played, after the
  // engine's best move and after its second best. `second` is null with a single legal move.
  before: number
  played: number
  best: number
  second: number | null
  // The better move mates at once. The board then takes every mating move, so a second mate is
  // not a rival answer.
  bestMatesNow?: boolean
}

export type MistakeVerdict = 'trainable' | 'small' | 'already-lost' | 'no-clear-answer'

// Whether a move of the student's becomes a card: it lost a lot, from a position still alive, and
// the better move was the only good one. A single legal move is no question at all.
export function judgeMistake({ before, played, best, second, bestMatesNow = false }: MistakeEvaluation): MistakeVerdict {
  if (before < MISTAKE_MIN_BEFORE) return 'already-lost'
  if (best - played < MISTAKE_MIN_DROP) return 'small'
  if (bestMatesNow) return 'trainable'
  if (second === null || best - second < MISTAKE_MIN_GAP) return 'no-clear-answer'
  return 'trainable'
}

// Whether the drop alone (before the slower check of the best two moves) is worth a closer look.
export function isMistakeCandidate(before: number, played: number): boolean {
  return before >= MISTAKE_MIN_BEFORE && before - played >= MISTAKE_MIN_DROP
}

export interface FoundMistakeRef {
  gameId: string
  ply: number
  drop: number
}

// The cards of one import: the biggest drops of each game, at most MISTAKES_PER_GAME per game and
// MISTAKES_PER_IMPORT in all, the biggest first.
export function pickMistakes<T extends FoundMistakeRef>(found: readonly T[]): T[] {
  const perGame = new Map<string, number>()
  const picked: T[] = []
  for (const mistake of [...found].sort((a, b) => b.drop - a.drop || a.ply - b.ply)) {
    const count = perGame.get(mistake.gameId) ?? 0
    if (count >= MISTAKES_PER_GAME) continue
    perGame.set(mistake.gameId, count + 1)
    picked.push(mistake)
    if (picked.length >= MISTAKES_PER_IMPORT) break
  }
  return picked
}

// XP of a card, like a puzzle: the clean answer pays, a hint pays a little, a miss nothing. Only a
// card that is due pays: practising it again before its review is extra training. The day's cap
// is the puzzles' one (PuzzleLimits): the two are the same tactics training.
export function gameMistakeXp(result: PuzzleResult, due: boolean): number {
  if (!due) return 0
  if (result === 'solved') return PUZZLE_SOLVED_XP
  if (result === 'solved-with-hint') return PUZZLE_HINT_XP
  return 0
}

// SM-2 quality of a card. It is a single move, so a wrong move or the move shown is a miss (back
// tomorrow); the piece hint still passes, but the card comes back sooner than a clean answer.
export const GAME_MISTAKE_QUALITY: Record<PuzzleResult, number> = { solved: 5, 'solved-with-hint': 3, failed: 1 }
