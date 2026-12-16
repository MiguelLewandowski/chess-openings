import { Chess } from 'chess.js'
import {
  isMistakeCandidate,
  judgeMistake,
  winChance,
  type FoundGameMistake,
  type MistakeSourceGame,
  type MoverScore,
  type PieceColor,
  type PlyEval,
} from '@chess-openings/domain'
import { whiteShare, type Evaluation } from './eval-bar'
import { classifyMistake } from './sparring-review'
import type { Candidate } from './sparring-bot'

// "Learn from your mistakes", the part that runs in the browser: which of the student's moves
// lost a lot (the platform's analysis when the game has one, else a quick Stockfish pass), then a
// closer look at those few (the best two moves) to keep only the ones with one clear answer, named
// by the sparring review's board rules. The thresholds live in the domain (GameMistake).

// Past 60 moves a game of a beginner is an endgame of checks; the cap keeps the analysis short.
export const MAX_PLIES_ANALYSED = 120

export interface GamePositions {
  // fens[k]: the position before ply k; fens[plies] the one after the last analysed move.
  fens: string[]
  ucis: string[]
  // The last analysed move gave checkmate (the position after it has no engine evaluation).
  endsInMate: boolean
}

export function gamePositions(moves: readonly string[], maxPlies = MAX_PLIES_ANALYSED): GamePositions | null {
  const game = new Chess()
  const fens = [game.fen()]
  const ucis: string[] = []
  try {
    for (const san of moves.slice(0, maxPlies)) {
      const move = game.move(san)
      ucis.push(move.from + move.to + (move.promotion ?? ''))
      fens.push(game.fen())
    }
  } catch {
    return null
  }
  return { fens, ucis, endsInMate: game.isCheckmate() }
}

// The student's chances (0–100) in a position evaluated from White's side.
export function studentChance(evaluation: Evaluation, color: PieceColor): number {
  const share = whiteShare(evaluation)
  return color === 'white' ? share : 100 - share
}

function fromPlatform(entry: PlyEval | undefined): Evaluation | null {
  if (!entry) return null
  if (entry.mate !== null) return { kind: 'mate', winner: entry.mate > 0 ? 'white' : 'black', moves: Math.abs(entry.mate) }
  if (entry.cp !== null) return { kind: 'cp', cp: entry.cp }
  return null
}

const MATE_DONE = (winner: 'white' | 'black'): Evaluation => ({ kind: 'mate', winner, moves: 0 })

// The evaluation of each position of the game (index k: before ply k) from the platform's
// analysis, where entry i is the position after ply i. Null when the game has none (or not for
// every analysed ply): the engine then evaluates it.
export function platformEvaluations(evals: readonly PlyEval[] | null, positions: GamePositions): (Evaluation | null)[] | null {
  if (!evals) return null
  const plies = positions.ucis.length
  const result: (Evaluation | null)[] = [{ kind: 'cp', cp: 20 }]
  for (let i = 0; i < plies; i++) result.push(fromPlatform(evals[i]))
  if (positions.endsInMate && result[plies] === null) result[plies] = MATE_DONE(plies % 2 === 1 ? 'white' : 'black')
  const known = result.filter((e) => e !== null).length
  // A game analysed only in part is evaluated again in full: holes would hide mistakes.
  return known >= plies ? result : null
}

export interface MistakeCandidate {
  ply: number
  before: number
  played: number
}

// The student's moves whose drop is worth a closer look.
export function candidatePlies(color: PieceColor, evaluations: readonly (Evaluation | null)[]): MistakeCandidate[] {
  const first = color === 'white' ? 0 : 1
  const found: MistakeCandidate[] = []
  for (let ply = first; ply + 1 < evaluations.length; ply += 2) {
    const before = evaluations[ply]
    const after = evaluations[ply + 1]
    if (!before || !after) continue
    const b = studentChance(before, color)
    const p = studentChance(after, color)
    if (isMistakeCandidate(b, p)) found.push({ ply, before: b, played: p })
  }
  return found
}

// scoreFromUci's encoding of "mate in 1" for the side to move.
const MATE_IN_ONE = 99_999

// A multipv candidate's score (the side to move's, mates encoded near ±100 000) as chances.
export function candidateChance(candidate: Candidate): number {
  const score: MoverScore = Math.abs(candidate.score) >= 50_000 ? { mate: Math.sign(candidate.score) } : { cp: candidate.score }
  return winChance(score)
}

export interface FoundMistake extends FoundGameMistake {
  drop: number
}

// The closer look at one candidate: the best two moves from the position before. A card only when
// the drop holds against the best move, that move is not the one played, and it stands out.
export function confirmMistake(
  game: Pick<MistakeSourceGame, 'id' | 'playerColor'>,
  positions: GamePositions,
  candidate: MistakeCandidate,
  best: readonly Candidate[],
): FoundMistake | null {
  const [first, second] = best
  const played = positions.ucis[candidate.ply]
  const fen = positions.fens[candidate.ply]
  if (!first || !played || !fen || first.move === played) return null
  const verdict = judgeMistake({
    before: candidate.before,
    played: candidate.played,
    best: candidateChance(first),
    second: second ? candidateChance(second) : null,
    bestMatesNow: first.score === MATE_IN_ONE,
  })
  if (verdict !== 'trainable') return null
  const mistake = classifyMistake(fen, played, first.move, game.playerColor)
  return {
    gameId: game.id,
    ply: candidate.ply,
    bestMove: first.move,
    kind: mistake.kind,
    piece: mistake.piece,
    drop: Math.round(candidateChance(first) - candidate.played),
  }
}
