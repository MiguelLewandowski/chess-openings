import { Chess, type Move, type PieceSymbol, type Square } from 'chess.js'
import { FACTS_SHOWN, type FactPiece, type MoveFact } from '@chess-openings/domain'

// What a move does, as facts the board can prove. Each one is checked by playing it out under the
// rules, never by the name of the move: a pinned knight "looks at" e4 and guards nothing.

type Side = 'w' | 'b'

const CENTER: readonly Square[] = ['d4', 'e4', 'd5', 'e5']
const VALUE: Readonly<Record<PieceSymbol, number>> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 }
const HOME: Readonly<Record<Side, Partial<Record<Square, PieceSymbol>>>> = {
  w: { b1: 'n', g1: 'n', c1: 'b', f1: 'b' },
  b: { b8: 'n', g8: 'n', c8: 'b', f8: 'b' },
}

// The strongest first: that is the order they are told in, FACTS_SHOWN at most.
export function moveFacts(fen: string, san: string): MoveFact[] {
  const board = new Chess(fen)
  const before = new Chess(fen)
  const move = board.move(san)
  const after = board.fen()
  const facts: MoveFact[] = []

  if (move.captured) facts.push({ kind: 'takes', piece: move.captured as FactPiece, square: move.to })
  if (move.isKingsideCastle() || move.isQueensideCastle()) facts.push({ kind: 'castles' })
  facts.push(...attacks(after, move), ...holds(before, after, move))
  if (move.piece === 'p' && CENTER.includes(move.to)) facts.push({ kind: 'claims-center' })
  facts.push(...guards(after, move))
  if (HOME[move.color][move.from] === move.piece) facts.push({ kind: 'develops', piece: move.piece as 'n' | 'b' })
  facts.push(...freesBishop(before, after, move))
  return facts.slice(0, FACTS_SHOWN)
}

// The same position with the other side to move; null when that is not a position (somebody would
// be left in check).
function asIfToMove(fen: string, side: Side): Chess | null {
  const fields = fen.split(' ')
  if (fields[1] === side) return new Chess(fen)
  fields[1] = side
  fields[3] = '-'
  const turned = new Chess(fields.join(' '))
  const [king] = turned.findPiece({ type: 'k', color: side === 'w' ? 'b' : 'w' })
  return king && turned.isAttacked(king, side) ? null : turned
}

const other = (side: Side): Side => (side === 'w' ? 'b' : 'w')

// What the moved piece could take next: worth taking, because it is worth more or nobody guards it.
// A pawn against a pawn is a challenge, whoever guards it.
function attacks(after: string, move: Move): MoveFact[] {
  const next = asIfToMove(after, move.color)
  if (!next) return []
  const targets = next.moves({ square: move.to, verbose: true }).filter((m) => m.captured)
  const found: MoveFact[] = []
  for (const { captured, to } of targets) {
    if (!captured || captured === 'k') continue
    if (move.piece === 'p' && captured === 'p') {
      if (CENTER.includes(to)) found.push({ kind: 'challenges', square: to })
    } else if (VALUE[captured] > VALUE[move.piece] || next.attackers(to, other(move.color)).length === 0) {
      found.push({ kind: 'attacks', piece: captured as FactPiece, square: to })
    }
  }
  const worth = (fact: MoveFact) => ('piece' in fact ? VALUE[fact.piece] : 0)
  return found.sort((a, b) => worth(b) - worth(a)).slice(0, 1)
}

// A pawn or piece of ours the other side can take, which nothing of ours could take back before.
function holds(before: Chess, after: string, move: Move): MoveFact[] {
  const enemy = new Chess(after)
  for (const threat of enemy.moves({ verbose: true })) {
    if (!threat.captured || threat.to === move.to) continue
    const stood = before.get(threat.to)
    if (!stood || stood.color !== move.color || before.attackers(threat.to, move.color).includes(move.from)) continue
    if (canTakeOn(enemy, threat, move.to)) return [{ kind: 'holds', square: threat.to }]
  }
  return []
}

// A central square an enemy pawn can step on now, and where the moved piece would take it.
function guards(after: string, move: Move): MoveFact[] {
  const enemy = new Chess(after)
  const steps = enemy.moves({ verbose: true }).filter((m) => m.piece === 'p' && !m.captured && CENTER.includes(m.to))
  const taken = steps.filter((step) => canTakeOn(enemy, step, move.to)).map((step) => step.to)
  // The square on the other side of the board says more: the one the enemy wants to reach.
  const far = move.color === 'w' ? '5' : '4'
  const [square] = [...new Set(taken)].sort((a, b) => Number(b[1] === far) - Number(a[1] === far))
  return square ? [{ kind: 'guards', square }] : []
}

function canTakeOn(position: Chess, step: Move, from: Square): boolean {
  position.move(step)
  const takes = position.moves({ square: from, verbose: true }).some((m) => m.to === step.to)
  position.undo()
  return takes
}

// A bishop at home that had no move and now has one.
function freesBishop(before: Chess, after: string, move: Move): MoveFact[] {
  if (move.piece !== 'p') return []
  const next = asIfToMove(after, move.color)
  if (!next) return []
  const homes = (Object.entries(HOME[move.color]) as [Square, PieceSymbol][]).filter(([, piece]) => piece === 'b').map(([square]) => square)
  const freed = homes.find((square) => {
    const piece = before.get(square)
    if (piece?.type !== 'b' || piece.color !== move.color) return false
    return before.moves({ square }).length === 0 && next.moves({ square }).length > 0
  })
  return freed ? [{ kind: 'frees-bishop', square: freed }] : []
}
