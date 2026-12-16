import { Injectable } from '@nestjs/common'
import { Chess } from 'chess.js'
import type { ISparringReplayer, ReplayedSparringGame } from '@chess-openings/domain'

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
    let studentMoves = 0
    for (const uci of moves) {
      const match = UCI.exec(uci)
      if (!match || game.isGameOver()) return null
      if (game.turn() === studentSide) studentMoves++
      try {
        game.move({ from: match[1], to: match[2], promotion: match[3] })
      } catch {
        return null
      }
    }
    return { studentMoves, ending: this.ending(game) }
  }

  private ending(game: Chess): ReplayedSparringGame['ending'] {
    if (game.isCheckmate()) return 'checkmate'
    if (game.isStalemate()) return 'stalemate'
    if (game.isDraw()) return 'draw'
    return 'ongoing'
  }
}
