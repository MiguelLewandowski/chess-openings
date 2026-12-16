import { exchangeGain, judgeSafetyTargets, SAFETY_MIN_GAIN, type SafetyColor, type SafetyKind } from '../entities/SafetyDrill'
import type { BoardMove, IBoardSafety, SquareExchange } from '../services/IBoardSafety'
import type { SafetySource } from '../repositories/ISafetyDrillRepository'
import type { SafetyPieceVerdict } from '../read-models/safety.read-model'

export interface SafetyDrill {
  kind: SafetyKind
  studentColor: SafetyColor
  // The position shown, and the opponent's move that led to it (threat only).
  fen: string
  lastMove: BoardMove | null
  // The squares to tap, sorted.
  answer: string[]
  pieces: SafetyPieceVerdict[]
}

// illegal: the puzzle does not replay. check: a king in check (the question would be "get out of
// check"). empty / crowded: nothing, or too much, in danger. promotion: an exchange promotes a
// pawn. unclear: the static count may not be the truth (see below).
export type SafetyRejection = 'illegal' | 'check' | 'empty' | 'crowded' | 'promotion' | 'unclear'

export type SafetyBuild = { drill: SafetyDrill } | { rejected: SafetyRejection }

const other = (color: SafetyColor): SafetyColor => (color === 'w' ? 'b' : 'w')

function verdicts(exchanges: readonly SquareExchange[], color: SafetyColor): SafetyPieceVerdict[] {
  return exchanges
    .map((e) => {
      const gain = exchangeGain(
        e.target.piece,
        e.captures.map((c) => c.piece),
      )
      return {
        square: e.target.square,
        piece: e.target.piece,
        color,
        inDanger: gain >= SAFETY_MIN_GAIN,
        gain,
        attackers: e.attackers,
        defenders: e.defenders,
        retakers: e.captures.filter((_, i) => i % 2 === 1).length,
        attacker: e.captures[0] ?? null,
        defender: e.captures[1] ?? null,
        blocker: e.captures.length === 0 ? (e.blocker ?? null) : null,
      }
    })
    .sort((a, b) => a.square.localeCompare(b.square))
}

const inDanger = (pieces: readonly SafetyPieceVerdict[]) => pieces.filter((p) => p.inDanger).map((p) => p.square)

// Turns a Lichess puzzle into one question of the safety drill, or says why it cannot. The answer
// is computed from the position; a position where the static count could mislead is dropped.
export class BuildSafetyDrill {
  constructor(private readonly board: IBoardSafety) {}

  execute(kind: SafetyKind, source: SafetySource): SafetyBuild {
    const opponent = this.board.sideToMove(source.fen)
    if (!opponent || source.moves.length < 2) return { rejected: 'illegal' }
    const student = other(opponent)
    const after = this.board.play(source.fen, source.moves[0])
    if (!after) return { rejected: 'illegal' }

    let fen: string
    let lastMove: BoardMove | null = null
    let exchanges: SquareExchange[] | null
    let victim: SafetyColor
    let answer: (pieces: SafetyPieceVerdict[]) => string[] | 'unclear' = inDanger

    if (kind === 'win') {
      // After the opponent's move, the student to move: what can they take?
      if (this.board.inCheck(after.fen)) return { rejected: 'check' }
      fen = after.fen
      victim = opponent
      exchanges = this.board.exchanges(after.fen, opponent)
      // The puzzle's own solution must take one of them; otherwise there is something better
      // (a mate, a fork) and "take the loose piece" is not the lesson of this position.
      const solution = this.board.play(after.fen, source.moves[1])
      answer = (pieces) => {
        const squares = inDanger(pieces)
        return solution && squares.includes(solution.to) ? squares : 'unclear'
      }
    } else if (kind === 'protect') {
      // Before the opponent's move, the opponent to move: which of the student's pieces can they take?
      if (this.board.inCheck(source.fen)) return { rejected: 'check' }
      fen = source.fen
      victim = student
      exchanges = this.board.exchanges(source.fen, student)
    } else {
      // The opponent just moved: what does the move threaten? Only a position where nothing of
      // the student's was in danger before, so the answer is the move's doing alone.
      if (this.board.inCheck(after.fen)) return { rejected: 'check' }
      fen = after.fen
      lastMove = after
      victim = student
      // The position before is the cheaper question and drops most candidates: ask it first.
      const before = this.board.exchanges(source.fen, student)
      if (!before) return { rejected: 'illegal' }
      if (inDanger(verdicts(before, student)).length > 0) return { rejected: 'unclear' }
      exchanges = this.board.exchanges(after.fen, student)
    }

    // En passant takes a pawn off another square: the exchange on one square would miss it.

    if (this.board.enPassant(fen)) return { rejected: 'unclear' }
    if (!exchanges) return { rejected: 'check' }
    if (exchanges.some((e) => e.promotes)) return { rejected: 'promotion' }
    const pieces = verdicts(exchanges, victim)
    const squares = answer(pieces)
    if (squares === 'unclear') return { rejected: 'unclear' }
    const verdict = judgeSafetyTargets(squares)
    if (verdict !== 'ok') return { rejected: verdict }
    return { drill: { kind, studentColor: student, fen, lastMove, answer: [...squares].sort(), pieces } }
  }
}
