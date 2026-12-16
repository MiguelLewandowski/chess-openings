import { Chess } from 'chess.js'
import type { GameMistakeCard, MoveSummary } from '@chess-openings/domain'

// The board's line for a card: one move to find. When the better move mates, every mating move
// is right (the selection let such a card through for that reason): they are siblings in the tree.
export function mistakeTree(card: Pick<GameMistakeCard, 'fen' | 'bestMove'>): MoveSummary[] {
  const game = new Chess(card.fen)
  const moves = game.moves({ verbose: true })
  const best = moves.find((m) => m.lan === card.bestMove || m.from + m.to + (m.promotion ?? '') === card.bestMove)
  if (!best) return []
  const node = (san: string, fen: string, index: number): MoveSummary => ({
    id: `m${index}`,
    san,
    fen,
    parentId: null,
    isOpponentResponse: false,
  })
  const tree = [node(best.san, best.after, 0)]
  if (best.san.endsWith('#')) {
    moves.filter((m) => m.san.endsWith('#') && m.san !== best.san).forEach((m, i) => tree.push(node(m.san, m.after, i + 1)))
  }
  return tree
}
