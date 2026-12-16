// The rules of chess the "learn from your mistakes" import needs on the server: replaying a game
// to the position of a move, and checking a move in a position. The domain only asks; the
// adapter knows the rules.

export interface PlayedPosition {
  // The position before the move (FEN) and the move played from it.
  fen: string
  uci: string
  san: string
}

export interface IGamePositions {
  // The position before ply `ply` (0-based) of a game given in SAN from the initial position, and
  // the move played there. Null when the moves do not replay or the game is shorter.
  positionBefore(sanMoves: readonly string[], ply: number): PlayedPosition | null
  // `uci` played from `fen`: its SAN, or null when it is not a legal move there.
  legalMove(fen: string, uci: string): { uci: string; san: string } | null
}
