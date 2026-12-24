import { Injectable } from '@nestjs/common'
import { Chess } from 'chess.js'
import { positionKey, type GamePly, type ISparringReplayer, type ReplayedSparringGame } from '@chess-openings/domain'

const UCI = /^([a-h][1-8])([a-h][1-8])([qrbn])?$/

@Injectable()
export class SparringReplayerService implements ISparringReplayer {
  replay(startFen: string, moves: string[], player: 'white' | 'black'): ReplayedSparringGame | null {
    let game: Chess
    try {
      game = new Chess(startFen)
    } catch {
      return null
    }
    // Threefold repetition needs the positions of the whole game, which chess.js keeps itself.
    const studentSide = player === 'white' ? 'w' : 'b'
    const plies: GamePly[] = []
    for (const uci of moves) {
      const match = UCI.exec(uci)
      if (!match || game.isGameOver()) return null
      const before = game.fen()
      const byStudent = game.turn() === studentSide
      const number = game.moveNumber()
      try {
        const { san } = game.move({ from: match[1], to: match[2], promotion: match[3] })
        plies.push({ before: positionKey(before), after: positionKey(game.fen()), san, byStudent, number })
      } catch {
        return null
      }
    }
    return { studentMoves: plies.filter((p) => p.byStudent).length, ending: this.ending(game), plies }
  }

  private ending(game: Chess): ReplayedSparringGame['ending'] {
    if (game.isCheckmate()) return 'checkmate'
    if (game.isStalemate()) return 'stalemate'
    if (game.isDraw()) return 'draw'
    return 'ongoing'
  }
}
