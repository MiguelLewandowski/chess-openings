import { MOVE_RULES, SQUARE_RULES, type MoveRule, type PositionStatus, type SquareRule } from '@chess-openings/domain'
import { Chess, type Move, type Square } from 'chess.js'
import { isSquare, squaresAttackedFrom } from '../chess/facts'
import { worthOf } from '../reasons'

// The rules of a challenge, read off the board a second time. The importer has its own reading
// (ChessChallengeBoard, in the api) and this one does not share it on purpose: a slip there would
// be confirmed here.

export const statusOf = (fen: string): PositionStatus => {
  const chess = new Chess(fen)
  if (chess.isCheckmate()) return 'mate'
  if (chess.isStalemate()) return 'stalemate'
  return chess.inCheck() ? 'check' : 'quiet'
}

export const legalMoves = (fen: string): Move[] => new Chess(fen).moves({ verbose: true })

// Null for what is not a move rule: the SAN of an accepted move, say.
export function moveRule(text: string): MoveRule | null {
  if (text.startsWith('to:')) return `to:${text.slice(3).replaceAll(' ', '')}`
  return MOVE_RULES.find((rule) => rule === text) ?? null
}

export function obeys(rule: MoveRule, move: Move): boolean {
  const inCheck = new Chess(move.before).inCheck()
  switch (rule) {
    case 'mate':
      return statusOf(move.after) === 'mate'
    case 'check':
      return new Chess(move.after).inCheck()
    case 'capture':
      return move.captured !== undefined
    case 'safe-capture':
      return captureGain(move) > 0
    case 'flee':
      return inCheck && move.piece === 'k'
    case 'block':
      return inCheck && move.piece !== 'k' && move.captured === undefined
    default:
      return rule.slice(3).split(',').includes(move.to)
  }
}

// What the capture wins once the exchange on its square is over.
export function captureGain(move: Move): number {
  if (!move.captured) return 0
  return worthOf(move.captured) + (move.promotion ? worthOf(move.promotion) - 1 : 0) - exchangeOn(move.after, move.to)
}

// Each side takes with its cheapest piece, and stops when going on would lose more.
function exchangeOn(fen: string, square: Square): number {
  const takers = legalMoves(fen).filter((m) => m.captured && m.to === square)
  if (takers.length === 0) return 0
  const cheapest = takers.reduce((a, b) => (worthOf(b.piece) < worthOf(a.piece) ? b : a))
  return Math.max(0, captureGain(cheapest))
}

export function squareRule(text: string): SquareRule | null {
  if (text.startsWith('attacked-by:')) return `attacked-by:${text.slice('attacked-by:'.length).trim()}`
  return SQUARE_RULES.find((rule) => rule === text) ?? null
}

export function squaresBy(rule: SquareRule, fen: string): string[] {
  const chess = new Chess(fen)
  const turn = chess.turn()
  switch (rule) {
    case 'king-flights':
      return unique(legalMoves(fen).filter((m) => m.piece === 'k' && !m.san.startsWith('O-O')).map((m) => m.to))
    case 'hanging':
      return unique(legalMoves(fen).filter((m) => captureGain(m) > 0).map((m) => m.to))
    case 'checker':
      return chess.inCheck() ? chess.attackers(chess.findPiece({ type: 'k', color: turn })[0], turn === 'w' ? 'b' : 'w') : []
    default: {
      const from = rule.slice('attacked-by:'.length)
      const piece = isSquare(from) ? chess.get(from) : undefined
      if (!isSquare(from) || !piece) return []
      return squaresAttackedFrom(chess, from).filter((to) => chess.get(to as Square)?.color !== piece.color)
    }
  }
}

const unique = (squares: string[]): string[] => [...new Set(squares)].sort()

// --- What the request says, in words ----------------------------------------------------------

const DO = String.raw`(?<!\p{L})(?:dê|dar|ache|encontre|procure|faça|termine)(?!\p{L})[^.!?;]*?`
const TAKE = String.raw`(?<!\p{L})(?:re)?(?:capture|tome|pegue|ganhe)(?!\p{L})[^.!?;]*?`
// In order: "xeque-mate" is a mate, and a capture "de graça" is a safe one.
const REQUESTS: [RegExp, MoveRule][] = [
  // "Mate em 2" is not answered by one move.
  [new RegExp(`${DO}(?<!\\p{L})mate(?!\\p{L})(?! em (?!1|um))`, 'iu'), 'mate'],
  [new RegExp(`${DO}(?<!\\p{L})xeque(?![\\p{L}-])(?! mate)`, 'iu'), 'check'],
  [new RegExp(`${TAKE}(?:de graça|sem perder|sem defesa|indefes|solt[ao])`, 'iu'), 'safe-capture'],
  [new RegExp(`${TAKE}(?<!\\p{L})(?:[oa]s?|uma?|com|em)(?!\\p{L})`, 'iu'), 'capture'],
  [/(?<!\p{L})(?:fuja|(?:tire|mova|leve) o (?:seu )?rei)(?!\p{L})/iu, 'flee'],
  [/entre na frente|(?<!\p{L})(?:bloqueie|tape)(?!\p{L})|ponha [^.!?;]* na frente/iu, 'block'],
]
const REFUSED = /(?<!\p{L})(?:sem|não|antes de|evite)(?!\p{L})[^.!?;]*$/iu

const PIECES: Record<string, string> = { peão: 'p', cavalo: 'n', bispo: 'b', torre: 'r', dama: 'q', rei: 'k' }
export const PIECE_WORDS = Object.keys(PIECES).join('|')
export const pieceNamed = (word: string): string => PIECES[word.toLowerCase()]

export interface MoveAsked {
  rule: MoveRule
  // The request in a few words, for the report.
  what: string
  obeys: (move: Move) => boolean
}

const WITH = new RegExp(`(?<!\\p{L})com (?:o|a|seu|sua) (${PIECE_WORDS})(?!\\p{L})`, 'iu')
const TARGET = new RegExp(`(?<!\\p{L})(?:re)?(?:capture|tome|pegue|ganhe) (?:o|a|um|uma) (${PIECE_WORDS})(?!\\p{L})`, 'iu')

// "Dê o mate", "capture o cavalo com o bispo". Null when the words do not name something a rule can check.
export function requestedMove(ask: string, fen: string): MoveAsked | null {
  for (const [text, rule] of REQUESTS) {
    const found = text.exec(ask)
    if (!found || REFUSED.test(ask.slice(0, found.index))) continue
    if ((rule === 'flee' || rule === 'block') && !new Chess(fen).inCheck()) continue
    const by = WITH.exec(ask)?.[1]
    const target = rule === 'capture' || rule === 'safe-capture' ? TARGET.exec(ask)?.[1] : undefined
    return {
      rule,
      what: `${rule}${target ? ` de ${target}` : ''}${by ? ` com ${by}` : ''}`,
      obeys: (move) => obeys(rule, move) && (!by || move.piece === pieceNamed(by)) && (!target || move.captured === pieceNamed(target)),
    }
  }
  return null
}

export interface SquaresAsked {
  what: string
  squares: string[]
}

// "Para onde o rei pode ir?", "que casas o cavalo ataca?". A pawn goes to one square and attacks
// others, so the verb matters.
export function requestedSquares(ask: string, fen: string): SquaresAsked | null {
  if (/de graça|sem defesa|indefes/i.test(ask)) return { what: 'as peças de graça', squares: squaresBy('hanging', fen) }
  if (/(quem|que peça|qual peça|quais peças)[^.?!]*xeque/i.test(ask)) return { what: 'quem dá o xeque', squares: squaresBy('checker', fen) }
  const subject = new RegExp(`(?<!\\p{L})(${PIECE_WORDS})(?!\\p{L})`, 'iu').exec(ask)
  const goes = /pode (ir|fugir|andar|jogar)|foge|alcança|(?<!\p{L})anda(?!\p{L})/iu.test(ask)
  const attacks = /(?<!\p{L})ataca/iu.test(ask)
  if (!subject || goes === attacks) return null
  const chess = new Chess(fen)
  const [from, another] = chess.findPiece({ type: pieceNamed(subject[1]) as Move['piece'], color: chess.turn() })
  if (!from || another) return null
  if (attacks) return { what: `as casas que ${subject[1]} ataca`, squares: squaresBy(`attacked-by:${from}`, fen) }
  return { what: `as casas para onde ${subject[1]} pode ir`, squares: unique(legalMoves(fen).filter((m) => m.from === from && !m.san.startsWith('O-O')).map((m) => m.to)) }
}
