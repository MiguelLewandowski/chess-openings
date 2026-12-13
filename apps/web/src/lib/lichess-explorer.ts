import type { PieceColor } from '@chess-openings/domain'
import { fenAfterMoves } from './diagnosis'

/**
 * The Lichess analysis board at the position after these moves, with the opening explorer
 * open: free help for an opening we have no course for. Format checked in lila's source:
 * /analysis/standard/<FEN> (UserAnalysis.parseArg; Fen.clean turns "_" back into spaces),
 * ?color= turns the board, and the #explorer hash opens the explorer (explorerCtrl.checkHash).
 */
export function lichessExplorerUrl(moves: string[], playerColor: PieceColor): string {
  const fen = fenAfterMoves(moves).replace(/ /g, '_')
  const query = playerColor === 'black' ? '?color=black' : ''
  return `https://lichess.org/analysis/standard/${fen}${query}#explorer`
}
