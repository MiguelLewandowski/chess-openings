import { isGameStart } from './GameStart'

// A free game against the in-browser engine. Playing is practice, so a finished game pays a
// little XP, and looking back at its mistakes pays a little more. The result and the bot's
// level never change the reward: beating the easiest bot over and over earns nothing extra.

export const SPARRING_GAME_XP = 5
export const SPARRING_REVIEW_XP = 3
// Fewer moves than this is a quick resign or a fast loss: not enough play to call it practice. A
// win by mate is a win in any number of moves (see gaveMate).
export const MIN_STUDENT_MOVES_FOR_XP = 10
// Games paid per day (and, separately, reviews): past it, games still count for achievements.
// Two of each is at most 16 XP, under the default daily goal of 20: playing moves the day's
// ring, but closing it at the default goal still takes an exercise. The other way out, keeping
// the games off the daily goal, would make an hour of practice games look like nothing that day.
export const SPARRING_DAILY_LIMIT = 2
export const MAX_SPARRING_XP_PER_DAY = SPARRING_DAILY_LIMIT * (SPARRING_GAME_XP + SPARRING_REVIEW_XP)

// How the game ended, as the server replays it; "resigned" is the student giving up.
export type SparringEnding = 'checkmate' | 'stalemate' | 'draw' | 'resigned' | 'ongoing'

// "unknown-start": the game began neither at the start nor on a line of a lesson the student can
// open, so anyone could post a made-up position that ends in a quick mate.
export type SparringRefusal = 'unfinished' | 'too-short' | 'unknown-start' | 'daily-limit' | 'already-reviewed'

export type SparringVerdict = { counted: true; xp: number } | { counted: false; xp: 0; reason: SparringRefusal }

const refuse = (reason: SparringRefusal): SparringVerdict => ({ counted: false, xp: 0, reason })

// A finished game as stored, with its moves counted rather than listed.
export interface SparringRecord {
  startFen: string
  moveCount: number
  player: 'white' | 'black' | string
  ending: SparringEnding
  studentMoves: number
}

// The student mated the bot. Only from a start the server knows: a position redone, or the end of a
// lesson, can be one move away from mate.
export function gaveMate(game: Omit<SparringRecord, 'studentMoves'>): boolean {
  return game.ending === 'checkmate' && isGameStart(game.startFen) && sparringOutcome(game) === 'win'
}

// A game played to the end with enough moves of the student, or won by mate in fewer: what pays XP
// and what the trail counts.
export function isFullGame(game: SparringRecord): boolean {
  return game.ending !== 'ongoing' && (game.studentMoves >= MIN_STUDENT_MOVES_FOR_XP || gaveMate(game))
}

// A mark ("first game") is for a game that was played, not for one given up early: a resign needs
// this many moves of the student before it. A mate or a draw needs only a full game.
export const MIN_STUDENT_MOVES_BEFORE_RESIGN = 20

export function earnsGameMark(game: SparringRecord): boolean {
  if (game.ending === 'resigned') return game.studentMoves >= MIN_STUDENT_MOVES_BEFORE_RESIGN
  return isFullGame(game)
}

// The help a student took during a game, as the browser counted it. Null in the games stored
// before it was counted: nothing is known against them, so what they already earned stays.
export interface GameHelp {
  hints: number | null
  undos: number | null
  // The evaluation bar was on at some moment: it gives every blunder away as it happens.
  evalShown: boolean | null
}

// One undo forgives a slip of the mouse; more than that is trying moves until one works.
export const MAX_UNDOS_UNAIDED = 1

export function isUnaidedGame({ hints, undos, evalShown }: GameHelp): boolean {
  return !hints && (undos ?? 0) <= MAX_UNDOS_UNAIDED && !evalShown
}

export function judgeSparringGame({ game, knownStart, paidToday }: { game: SparringRecord; knownStart: boolean; paidToday: number }): SparringVerdict {
  if (game.ending === 'ongoing') return refuse('unfinished')
  if (!isFullGame(game)) return refuse('too-short')
  if (!knownStart) return refuse('unknown-start')
  if (paidToday >= SPARRING_DAILY_LIMIT) return refuse('daily-limit')
  return { counted: true, xp: SPARRING_GAME_XP }
}

export interface ReviewableGame extends SparringRecord {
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
