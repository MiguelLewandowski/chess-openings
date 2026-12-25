import { STARTING_FEN } from './LessonBranch'

// The positions a game may begin from without coming from a lesson: the usual one, and the ones
// where the opponent gives pieces away (see GameLadder). Fixed here, so the server knows them and
// refuses a position made up by the browser.

export const ODDS_STARTS = {
  // Queen, two rooks, bishop and two pawns against a king and two pawns.
  firstWin: '4k3/3pp3/8/8/8/8/3PP3/R2QKB1R w KQ - 0 1',
  pawns: '4k3/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQ - 0 1',
  minorPieces: '1nb1kbn1/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQ - 0 1',
  noQueen: 'rnb1kbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
} as const

// Placement, side to move, castling and en passant: the move counters do not change the position.
export function positionKey(fen: string): string {
  return fen.trim().split(/\s+/).slice(0, 4).join(' ')
}

const STARTING_KEY = positionKey(STARTING_FEN)
const ODDS_KEYS: ReadonlySet<string> = new Set(Object.values(ODDS_STARTS).map(positionKey))

export function isStartingPosition(fen: string): boolean {
  return positionKey(fen) === STARTING_KEY
}

export function isOddsStart(fen: string): boolean {
  return ODDS_KEYS.has(positionKey(fen))
}

export function isGameStart(fen: string): boolean {
  return isStartingPosition(fen) || isOddsStart(fen)
}
