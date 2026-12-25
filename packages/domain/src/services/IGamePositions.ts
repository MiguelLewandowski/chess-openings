// The rules of chess the server needs to trust nothing the browser says about a position: replaying a
// game to the position of a move, and checking a move in a position. The domain only asks; the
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
  // The position after a game given in SAN from the initial position, and its moves as SAN writes
  // them. Null when one of them is illegal.
  replay(sanMoves: readonly string[]): { fen: string; moves: string[] } | null
  // `uci` played from `fen`: its SAN, or null when it is not a legal move there.
  legalMove(fen: string, uci: string): { uci: string; san: string } | null
}
