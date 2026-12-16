// A free game against the in-browser engine. Playing is practice, so a finished game pays a
// little XP, and looking back at its mistakes pays a little more. The result and the bot's
// level never change the reward: beating the easiest bot over and over earns nothing extra.

export const SPARRING_GAME_XP = 5
export const SPARRING_REVIEW_XP = 3
// Fewer moves than this is a quick resign or a fast mate: not enough play to call it practice.
export const MIN_STUDENT_MOVES_FOR_XP = 10
// Games paid per day (and, separately, reviews): past it, games still count for achievements,
// but the XP of the day comes from study, not from a pile of short games.
export const SPARRING_DAILY_LIMIT = 5

// How the game ended, as the server replays it; "resigned" is the student giving up.
export type SparringEnding = 'checkmate' | 'stalemate' | 'draw' | 'resigned' | 'ongoing'

export type SparringRefusal = 'unfinished' | 'too-short' | 'daily-limit' | 'already-reviewed'

export type SparringVerdict = { counted: true; xp: number } | { counted: false; xp: 0; reason: SparringRefusal }

const refuse = (reason: SparringRefusal): SparringVerdict => ({ counted: false, xp: 0, reason })

// A game played to the end with enough moves of the student: what pays XP and what the
// achievements count.
export function isFullGame({ ending, studentMoves }: { ending: SparringEnding; studentMoves: number }): boolean {
  return ending !== 'ongoing' && studentMoves >= MIN_STUDENT_MOVES_FOR_XP
}

export function judgeSparringGame({ ending, studentMoves, paidToday }: { ending: SparringEnding; studentMoves: number; paidToday: number }): SparringVerdict {
  if (ending === 'ongoing') return refuse('unfinished')
  if (studentMoves < MIN_STUDENT_MOVES_FOR_XP) return refuse('too-short')
  if (paidToday >= SPARRING_DAILY_LIMIT) return refuse('daily-limit')
  return { counted: true, xp: SPARRING_GAME_XP }
}

export interface ReviewableGame {
  ending: SparringEnding
  studentMoves: number
  reviewed: boolean
}

// A short game is worth reviewing too (a quick mate is exactly the one to look at), so only a
// game with no move of the student has nothing to review.
export function judgeSparringReview({ game, paidToday }: { game: ReviewableGame; paidToday: number }): SparringVerdict {
  if (game.reviewed) return refuse('already-reviewed')
  if (game.ending === 'ongoing') return refuse('unfinished')
  if (game.studentMoves < 1) return refuse('too-short')
  if (paidToday >= SPARRING_DAILY_LIMIT) return refuse('daily-limit')
  return { counted: true, xp: SPARRING_REVIEW_XP }
}
