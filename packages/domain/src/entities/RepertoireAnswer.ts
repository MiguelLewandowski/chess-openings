import { ALSO_GOOD_MAX_LOSS, MISS_MIN_LOSS } from './MoveAlternatives'

// The answers offered for a gap, and what is said about each one. Nothing here is written on the
// spot: a fact is something the board shows, checked by a program before it is stored.

export const FACT_PIECES = ['p', 'n', 'b', 'r', 'q'] as const
export type FactPiece = (typeof FACT_PIECES)[number]

// Each language has its own sentence for each kind. The square is always the one the sentence names.
export type MoveFact =
  | { kind: 'castles' }
  // A pawn stands on d4, e4, d5 or e5.
  | { kind: 'claims-center' }
  // `square`: where the other bishop, still at home, can now come out from.
  | { kind: 'frees-bishop'; square: string }
  | { kind: 'develops'; piece: 'n' | 'b' }
  // A pawn that comes to this central square can be taken.
  | { kind: 'guards'; square: string }
  // What the other side could take there can now be taken back.
  | { kind: 'holds'; square: string }
  // A pawn faces the pawn on this square.
  | { kind: 'challenges'; square: string }
  | { kind: 'attacks'; piece: FactPiece; square: string }
  | { kind: 'takes'; piece: FactPiece; square: string }

const NEEDS: Readonly<Record<MoveFact['kind'], readonly ('piece' | 'square')[]>> = {
  castles: [],
  'claims-center': [],
  'frees-bishop': ['square'],
  develops: ['piece'],
  guards: ['square'],
  holds: ['square'],
  challenges: ['square'],
  attacks: ['piece', 'square'],
  takes: ['piece', 'square'],
}

// A sentence says two things at most.
export const FACTS_SHOWN = 2

// What the database (a free JSON column) or a file handed over; null when it does not read.
export function parseMoveFacts(value: unknown): MoveFact[] | null {
  return Array.isArray(value) && value.every(isMoveFact) ? value : null
}

function isMoveFact(value: unknown): value is MoveFact {
  if (typeof value !== 'object' || value === null) return false
  const { kind, piece, square } = value as Record<string, unknown>
  const needs = typeof kind === 'string' && Object.keys(NEEDS).includes(kind) ? NEEDS[kind as MoveFact['kind']] : null
  if (!needs) return false
  if (needs.includes('piece') && !(FACT_PIECES as readonly unknown[]).includes(piece)) return false
  return !needs.includes('square') || (typeof square === 'string' && /^[a-h][1-8]$/.test(square))
}

// The move of a system the student already plays (2.Bf4 for who plays the London) may cost a
// little more than the others: it is one thing less to learn.
export const SETUP_MAX_LOSS = 0.5
export const ANSWERS_OFFERED = 3
// Something hardly anybody plays is not a suggestion, however much the engine likes it.
export const OFFERED_MIN_SHARE = 0.03

export interface AnswerCandidate {
  san: string
  // How often players of the band choose it here, 0–1.
  share: number
  // Pawns it gives away against the best move; null when nobody evaluated it.
  loss: number | null
  // A lesson of the house answers the position with it; `locked`: only for who has the course.
  taught: 'open' | 'locked' | null
  // The student already plays it in positions like this one.
  setup: boolean
  // It may lead to a position the student already has an answer for.
  joins: boolean
}

export function offerAnswers<T extends AnswerCandidate>(candidates: readonly T[]): T[] {
  const good = candidates.filter(({ taught, loss, setup, share }) => taught !== null || (loss !== null && loss <= (setup ? SETUP_MAX_LOSS : ALSO_GOOD_MAX_LOSS) && (setup || share >= OFFERED_MIN_SHARE)))
  const rank = ({ taught, setup, joins }: T) => (taught === 'open' ? 0 : taught === 'locked' ? 1 : setup || joins ? 2 : 3)
  const ordered = [...good].sort((a, b) => rank(a) - rank(b) || b.share - a.share)
  const offered = ordered.slice(0, ANSWERS_OFFERED)
  // A lesson for sale is never the only way out.
  if (offered.length > 0 && offered.every(({ taught }) => taught === 'locked')) {
    const free = ordered.find(({ taught }) => taught !== 'locked')
    return free ? [...offered.slice(0, ANSWERS_OFFERED - 1), free] : []
  }
  return offered
}

// What the page offers there with no lesson and no repertoire to look at: the paths a table has to follow.
export function offeredMoves({ games, moves }: { games: number; moves: readonly { san: string; games: number }[] }, losses: ReadonlyMap<string, number>): string[] {
  return offerAnswers(moves.map((m) => ({ san: m.san, share: m.games / games, loss: losses.get(m.san) ?? null, taught: null, setup: false, joins: false }))).map(({ san }) => san)
}

// Whether to ask before keeping the student's own move, with the reason at hand.
export const isCostlyMove = (loss: number): boolean => loss >= MISS_MIN_LOSS

// Each new answer comes back for review: too many in a day become a pile the week after.
export const NEW_ANSWERS_PER_DAY = 3
