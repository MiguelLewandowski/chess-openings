import { Injectable } from '@nestjs/common'
import { Chess } from 'chess.js'
import type { IGamePositions, PlayedPosition } from '@chess-openings/domain'

const UCI = /^([a-h][1-8])([a-h][1-8])([qrbn])?$/

const uciOf = (move: { from: string; to: string; promotion?: string }) => move.from + move.to + (move.promotion ?? '')

@Injectable()
export class ChessGamePositions implements IGamePositions {
  positionBefore(sanMoves: readonly string[], ply: number): PlayedPosition | null {
    if (!Number.isInteger(ply) || ply < 0 || ply >= sanMoves.length) return null
    const game = new Chess()
    try {
      for (let i = 0; i < ply; i++) game.move(sanMoves[i])
      const fen = game.fen()
      const played = game.move(sanMoves[ply])
      return { fen, uci: uciOf(played), san: played.san }
    } catch {
      return null
    }
  }

  replay(sanMoves: readonly string[]): { fen: string; moves: string[] } | null {
    const game = new Chess()
    try {
      for (const san of sanMoves) game.move(san)
      return { fen: game.fen(), moves: game.history() }
    } catch {
      return null
    }
  }

  // Every move of the side to play and the position each leads to.
  movesFrom(fen: string): { san: string; fen: string }[] {
    return new Chess(fen).moves({ verbose: true }).map(({ san, after }) => ({ san, fen: after }))
  }

  legalMove(fen: string, uci: string): { uci: string; san: string } | null {
    const match = UCI.exec(uci)
    if (!match) return null
    try {
      const move = new Chess(fen).move({ from: match[1], to: match[2], promotion: match[3] })
      return { uci: uciOf(move), san: move.san }
    } catch {
      return null
    }
  }
}
