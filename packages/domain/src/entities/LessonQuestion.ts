import { STARTING_FEN } from './LessonBranch'
import { hasOneAnswer, otherGoodMoves, ONE_ANSWER_MAX_ALSO, type MoveAlternatives } from './MoveAlternatives'
import { mainLine } from './MoveLine'
import { positionKey } from './GameStart'

export const LESSON_QUESTIONS_MAX = 3
// A whole game, played once.
export const GAME_QUESTIONS_MAX = 6
// Below it, most players do not find the move by themselves.
const HARD_TO_FIND_SHARE = 0.5

export interface QuestionMove {
  id: string
  parentId: string | null
  fen: string
  isOpponentResponse: boolean
  share?: number | null
  alternatives?: MoveAlternatives | null
}

export interface QuestionCard {
  cardKind: 'CRITICAL' | 'TRAP' | null
  initialFen: string | null
}

export interface LessonQuestionsInput<M, C> {
  // The moves of the lesson, variations included, and the position they start from.
  moves: M[]
  initialFen: string | null
  // Moves of the line that play by themselves (see knownStretch).
  knownMoves: number
  // The lesson's exercises: only the critical cards count.
  cards: readonly C[]
  // The lesson is played once (see isPlayedOnce): its cards are its questions, and nothing else is.
  playedOnce?: boolean
}

export interface LessonQuestion<M, C> {
  // The answer.
  move: M
  // The author's card about this position, with the text of the question.
  card: C | null
}

// The student's moves that the lesson asks for instead of showing, in the order of the line. Only
// where the position has one answer; where nobody measured it, only where the author wrote a card.
// The first move the student plays is shown, unless the lesson started by the moves they know and
// most players miss it. When there are too many, the ones with a card stay, then the ones fewer
// players find.
export function lessonQuestions<M extends QuestionMove, C extends QuestionCard>(
  { moves, initialFen, knownMoves, cards, playedOnce = false }: LessonQuestionsInput<M, C>,
): LessonQuestion<M, C>[] {
  const cardAt = new Map(cards.filter((card) => card.cardKind === 'CRITICAL').map((card) => [positionKey(card.initialFen ?? STARTING_FEN), card]))
  const line = mainLine(moves)
  const asked = line
    .map((move, ply) => ({ move, ply, card: cardAt.get(positionKey(line[ply - 1]?.fen ?? initialFen ?? STARTING_FEN)) ?? null }))
    .filter(({ move, ply }) => ply >= knownMoves && !move.isOpponentResponse)
  if (playedOnce) {
    return asked.filter(({ card }) => card !== null).slice(0, GAME_QUESTIONS_MAX).map(({ move, card }) => ({ move, card }))
  }
  return asked
    .filter(({ move }, i) => i > 0 || (knownMoves > 0 && typeof move.share === 'number' && move.share < HARD_TO_FIND_SHARE))
    .filter(({ move, card }) => isWorthAsking(move, card !== null))
    .sort((a, b) => Number(b.card !== null) - Number(a.card !== null) || (a.move.share ?? 1) - (b.move.share ?? 1))
    .slice(0, LESSON_QUESTIONS_MAX)
    .sort((a, b) => a.ply - b.ply)
    .map(({ move, card }) => ({ move, card }))
}

function isWorthAsking({ share, alternatives }: QuestionMove, hasCard: boolean): boolean {
  if (typeof share === 'number' && alternatives) return hasOneAnswer(share, alternatives)
  return hasCard && (!alternatives || otherGoodMoves(alternatives) <= ONE_ANSWER_MAX_ALSO)
}
