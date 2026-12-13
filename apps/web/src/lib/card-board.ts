import { Chess } from 'chess.js'
import type { OpeningStat } from '@chess-openings/domain'
import { familyKey } from './diagnosis'

// The moves that make an opening what it is, for a family whose games share no line (the
// diagnosis's typical line is empty). Keys as `familyKey` writes them.
export const DEFINING_MOVES: Record<string, string[]> = {
  'sicilian defense': ['e4', 'c5'],
  'french defense': ['e4', 'e6'],
  'caro kann defense': ['e4', 'c6'],
  'scandinavian defense': ['e4', 'd5'],
  'pirc defense': ['e4', 'd6', 'd4', 'Nf6'],
  'modern defense': ['e4', 'g6'],
  'alekhine defense': ['e4', 'Nf6'],
  'alekhines defense': ['e4', 'Nf6'],
  'owen defense': ['e4', 'b6'],
  'owens defense': ['e4', 'b6'],
  'nimzowitsch defense': ['e4', 'Nc6'],
  'kings pawn game': ['e4', 'e5'],
  'kings pawn opening': ['e4', 'e5'],
  'petrovs defense': ['e4', 'e5', 'Nf3', 'Nf6'],
  'russian game': ['e4', 'e5', 'Nf3', 'Nf6'],
  'philidor defense': ['e4', 'e5', 'Nf3', 'd6'],
  'italian game': ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'],
  'giuoco piano': ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5'],
  'two knights defense': ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6'],
  'evans gambit': ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'b4'],
  'ruy lopez': ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'],
  'ruy lopez opening': ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'],
  'scotch game': ['e4', 'e5', 'Nf3', 'Nc6', 'd4'],
  'ponziani opening': ['e4', 'e5', 'Nf3', 'Nc6', 'c3'],
  'four knights game': ['e4', 'e5', 'Nf3', 'Nc6', 'Nc3', 'Nf6'],
  'three knights opening': ['e4', 'e5', 'Nf3', 'Nc6', 'Nc3'],
  'vienna game': ['e4', 'e5', 'Nc3'],
  'bishops opening': ['e4', 'e5', 'Bc4'],
  'center game': ['e4', 'e5', 'd4', 'exd4', 'Qxd4'],
  'danish gambit': ['e4', 'e5', 'd4', 'exd4', 'c3'],
  'kings gambit': ['e4', 'e5', 'f4'],
  'elephant gambit': ['e4', 'e5', 'Nf3', 'd5'],
  'latvian gambit': ['e4', 'e5', 'Nf3', 'f5'],
  'queens pawn game': ['d4'],
  'queens pawn opening': ['d4'],
  'queens gambit': ['d4', 'd5', 'c4'],
  'queens gambit declined': ['d4', 'd5', 'c4', 'e6'],
  'queens gambit accepted': ['d4', 'd5', 'c4', 'dxc4'],
  'slav defense': ['d4', 'd5', 'c4', 'c6'],
  'semi slav defense': ['d4', 'd5', 'c4', 'c6', 'Nc3', 'Nf6', 'Nf3', 'e6'],
  'tarrasch defense': ['d4', 'd5', 'c4', 'e6', 'Nc3', 'c5'],
  'albin countergambit': ['d4', 'd5', 'c4', 'e5'],
  'london system': ['d4', 'd5', 'Bf4'],
  'jobava london system': ['d4', 'd5', 'Nc3', 'Nf6', 'Bf4'],
  'colle system': ['d4', 'd5', 'Nf3', 'Nf6', 'e3'],
  'trompowsky attack': ['d4', 'Nf6', 'Bg5'],
  'torre attack': ['d4', 'Nf6', 'Nf3', 'e6', 'Bg5'],
  'richter veresov attack': ['d4', 'd5', 'Nc3', 'Nf6', 'Bg5'],
  'blackmar diemer gambit': ['d4', 'd5', 'e4', 'dxe4', 'Nc3'],
  'indian defense': ['d4', 'Nf6'],
  'indian game': ['d4', 'Nf6'],
  'kings indian defense': ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6'],
  'queens indian defense': ['d4', 'Nf6', 'c4', 'e6', 'Nf3', 'b6'],
  'nimzo indian defense': ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4'],
  'bogo indian defense': ['d4', 'Nf6', 'c4', 'e6', 'Nf3', 'Bb4+'],
  'grunfeld defense': ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'd5'],
  'benoni defense': ['d4', 'Nf6', 'c4', 'c5'],
  'benko gambit': ['d4', 'Nf6', 'c4', 'c5', 'd5', 'b5'],
  'budapest defense': ['d4', 'Nf6', 'c4', 'e5'],
  'old indian defense': ['d4', 'Nf6', 'c4', 'd6'],
  'catalan opening': ['d4', 'Nf6', 'c4', 'e6', 'g3'],
  'dutch defense': ['d4', 'f5'],
  'englund gambit': ['d4', 'e5'],
  'english opening': ['c4'],
  'reti opening': ['Nf3', 'd5', 'c4'],
  'zukertort opening': ['Nf3'],
  'kings indian attack': ['Nf3', 'd5', 'g3'],
  'bird opening': ['f4'],
  'polish opening': ['b4'],
  'hungarian opening': ['g3'],
  'grob opening': ['g4'],
  'van geet opening': ['Nc3'],
  'nimzo larsen attack': ['b3'],
  'nimzowitsch larsen attack': ['b3'],
}

export const definingMoves = (family: string): string[] | null => DEFINING_MOVES[familyKey(family)] ?? null

export interface CardBoard {
  fen: string
  // The SAN moves that lead to the position (only the legal prefix of what came in).
  line: string[]
  // Where the position comes from: the player's games, the opening's name, or nothing at all.
  source: 'typical' | 'defining' | 'start'
  // The player's last move of the line (the green arrow), when asked for.
  ownMove: { from: string; to: string; san: string; ply: number } | null
}

/**
 * The board of the share card when there is no lesson to draw: the position the player's games
 * usually reach in the headline's opening, else the position after the moves that define it,
 * else the starting position. Never nothing, so the card keeps its layout.
 */
export function cardBoard(
  stat: Pick<OpeningStat, 'family' | 'color' | 'typicalLine'> | null,
  { markOwnMove }: { markOwnMove: boolean },
): CardBoard {
  const typical = stat?.typicalLine ?? []
  const defining = stat ? definingMoves(stat.family) : null
  const [wanted, source]: [string[], CardBoard['source']] =
    typical.length > 0 ? [typical, 'typical'] : defining ? [defining, 'defining'] : [[], 'start']

  const chess = new Chess()
  const line: string[] = []
  let ownMove: CardBoard['ownMove'] = null
  const ownParity = stat?.color === 'black' ? 1 : 0
  for (const san of wanted) {
    let move
    try {
      move = chess.move(san)
    } catch {
      break
    }
    if (markOwnMove && line.length % 2 === ownParity) ownMove = { from: move.from, to: move.to, san: move.san, ply: line.length }
    line.push(move.san)
  }
  return { fen: chess.fen(), line, source: line.length > 0 ? source : 'start', ownMove }
}
