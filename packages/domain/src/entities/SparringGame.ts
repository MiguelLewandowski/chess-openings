// A free game against the in-browser engine. Playing is practice, so a finished game pays a
// little XP, and looking back at its mistakes pays a little more. The result and the bot's
// level never change the reward: beating the easiest bot over and over earns nothing extra.

export const SPARRING_GAME_XP = 5
export const SPARRING_REVIEW_XP = 3
// Fewer moves than this is a quick resign or a fast mate: not enough play to call it practice.
export const MIN_STUDENT_MOVES_FOR_XP = 10
// Games paid per day (and, separately, reviews): past it, games still count for achievements.
// Two of each is at most 16 XP, under the default daily goal of 20: playing moves the day's
// ring, but closing it at the default goal still takes an exercise. The other way out, keeping
// the games off the daily goal, would make an hour of practice games look like nothing that day.
export const SPARRING_DAILY_LIMIT = 2
export const MAX_SPARRING_XP_PER_DAY = SPARRING_DAILY_LIMIT * (SPARRING_GAME_XP + SPARRING_REVIEW_XP)

// How the game ended, as the server replays it; "resigned" is the student giving up.
export type SparringEnding = 'checkmate' | 'stalemate' | 'draw' | 'resigned' | 'ongoing'

// "unknown-start": the game began neither at the start nor at the end of a lesson the student
// finished (and can open), so anyone could post a made-up position that ends in a quick mate.
export type SparringRefusal = 'unfinished' | 'too-short' | 'unknown-start' | 'daily-limit' | 'already-reviewed'

export type SparringVerdict = { counted: true; xp: number } | { counted: false; xp: 0; reason: SparringRefusal }

const refuse = (reason: SparringRefusal): SparringVerdict => ({ counted: false, xp: 0, reason })

// A game played to the end with enough moves of the student: what pays XP and what the
// achievements count.
export function isFullGame({ ending, studentMoves }: { ending: SparringEnding; studentMoves: number }): boolean {
  return ending !== 'ongoing' && studentMoves >= MIN_STUDENT_MOVES_FOR_XP
}

export function judgeSparringGame({
  ending,
  studentMoves,
  knownStart,
  paidToday,
}: {
  ending: SparringEnding
  studentMoves: number
  knownStart: boolean
  paidToday: number
}): SparringVerdict {
  if (ending === 'ongoing') return refuse('unfinished')
  if (studentMoves < MIN_STUDENT_MOVES_FOR_XP) return refuse('too-short')
  if (!knownStart) return refuse('unknown-start')
  if (paidToday >= SPARRING_DAILY_LIMIT) return refuse('daily-limit')
  return { counted: true, xp: SPARRING_GAME_XP }
}

export interface ReviewableGame {
  ending: SparringEnding
  studentMoves: number
  reviewed: boolean
}

// Only a full game's review pays: a quick resign and a click on "review" would be cheap XP.
export function judgeSparringReview({ game, knownStart, paidToday }: { game: ReviewableGame; knownStart: boolean; paidToday: number }): SparringVerdict {
  if (game.reviewed) return refuse('already-reviewed')
  if (game.ending === 'ongoing') return refuse('unfinished')
  if (!isFullGame(game)) return refuse('too-short')
  if (!knownStart) return refuse('unknown-start')
  if (paidToday >= SPARRING_DAILY_LIMIT) return refuse('daily-limit')
  return { counted: true, xp: SPARRING_REVIEW_XP }
}

const STARTING_POSITION = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -'

// Placement, side to move, castling and en passant: the move counters do not change the position.
export function positionKey(fen: string): string {
  return fen.trim().split(/\s+/).slice(0, 4).join(' ')
}

export function isStartingPosition(fen: string): boolean {
  return positionKey(fen) === STARTING_POSITION
}

export type SparringOutcome = 'win' | 'loss' | 'draw'

// How a finished game went for the student. A mate belongs to whoever made the last move (the
// side to move at the start, then alternating); a resign is always the student's. Only the number
// of moves matters, so a reader can count them in the database instead of loading them.
export function sparringOutcome({
  startFen,
  moveCount,
  ending,
  player,
}: {
  startFen: string
  moveCount: number
  ending: SparringEnding
  player: 'white' | 'black' | string
}): SparringOutcome | null {
  if (ending === 'ongoing') return null
  if (ending === 'resigned') return 'loss'
  if (ending !== 'checkmate') return 'draw'
  const firstToMove = startFen.split(' ')[1] === 'b' ? 'black' : 'white'
  const lastMover = moveCount % 2 === 1 ? firstToMove : firstToMove === 'white' ? 'black' : 'white'
  return lastMover === player ? 'win' : 'loss'
}
