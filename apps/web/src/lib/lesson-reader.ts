import type { Language } from '@chess-openings/domain'
import type { ExerciseMove, SessionMode } from '@/store/GameStore'
import { moveLabel } from './coach-message'
import type { Evaluation } from './eval-bar'

// The lesson read as a page of a book: the line, where the student is in it, the caption of the
// diagram and the engine's verdict in words.

// The line the lesson teaches: the first reply at every move (side branches are cards).
export function mainLine(moves: ExerciseMove[]): ExerciseMove[] {
  const line: ExerciseMove[] = []
  let parentId: string | null = null
  for (;;) {
    const next = moves.find((m) => m.parentId === parentId)
    if (!next) return line
    line.push(next)
    parentId = next.id
  }
}

// "lance 7 de 22": moves on the board out of the whole line. Zero before the first move.
export function linePosition(line: ExerciseMove[], currentNodeId: string | null): { current: number; total: number } {
  return { current: line.findIndex((m) => m.id === currentNodeId) + 1, total: line.length }
}

// "Diagrama 7 · depois de 4.Bd3". Null on the starting position, which has no move to name.
export function diagramCaption(line: ExerciseMove[], currentNodeId: string | null, language: Language): { number: number; move: string } | null {
  const index = line.findIndex((m) => m.id === currentNodeId)
  if (index < 0) return null
  const current = line[index]
  return { number: index + 1, move: moveLabel(current.san, current.fen, language) }
}

export type LineMoveState = 'played' | 'current' | 'upcoming'

export interface LineMove {
  id: string
  label: string
  state: LineMoveState
}

// The line as a book prints it ("1.e4 e5 2.Cf3"), with the move on the board marked. In
// practice the moves still to play are left out (`hidden` counts them): the list must not
// give the answer away.
export function lineMoves(
  line: ExerciseMove[],
  currentNodeId: string | null,
  mode: SessionMode,
  language: Language,
): { moves: LineMove[]; hidden: number } {
  const currentIndex = line.findIndex((m) => m.id === currentNodeId)
  const shown = mode === 'practice' ? line.slice(0, currentIndex + 1) : line
  const moves = shown.map((m, index) => {
    const full = moveLabel(m.san, m.fen, language)
    // A Black move right after White's reads without its number, like in print.
    const label = index > 0 ? full.replace(/^\d+\.\.\./, '') : full
    const state: LineMoveState = index < currentIndex ? 'played' : index === currentIndex ? 'current' : 'upcoming'
    return { id: m.id, label, state }
  })
  return { moves, hidden: line.length - shown.length }
}

// How the engine sees the position, as words a beginner can read. Thresholds in pawns, on
// whichever side is better: up to 0.3 balanced, up to 1 a small edge, up to 2.5 clearly better,
// beyond that decisive.
export type EvaluationLevel = 'equal' | 'slight' | 'clear' | 'decisive' | 'mate' | 'mated'

export interface EvaluationWords {
  level: EvaluationLevel
  side: 'white' | 'black' | null
  // The number in the locale's writing ("+0,6", "−1.5"); for a mate, the moves left or the result.
  value: string
}

const COMMA_DECIMALS: readonly Language[] = ['pt', 'es']

export function evaluationWords(evaluation: Evaluation, locale: Language): EvaluationWords {
  if (evaluation.kind === 'mate') {
    if (evaluation.moves === 0) return { level: 'mated', side: evaluation.winner, value: evaluation.winner === 'white' ? '1-0' : '0-1' }
    return { level: 'mate', side: evaluation.winner, value: String(evaluation.moves) }
  }

  const pawns = Math.round(Math.abs(evaluation.cp) / 10) / 10
  const number = pawns.toFixed(1)
  const written = COMMA_DECIMALS.includes(locale) ? number.replace('.', ',') : number
  const sign = pawns === 0 ? '' : evaluation.cp > 0 ? '+' : '−'
  const value = `${sign}${written}`

  if (pawns <= 0.3) return { level: 'equal', side: null, value }
  const side = evaluation.cp > 0 ? 'white' : 'black'
  const level: EvaluationLevel = pawns <= 1 ? 'slight' : pawns <= 2.5 ? 'clear' : 'decisive'
  return { level, side, value }
}

// The arrow keys turn the page, except where they move a text cursor or pick an option.
export function isTypingTarget(target: { tagName?: string; isContentEditable?: boolean } | null): boolean {
  if (!target) return false
  if (target.isContentEditable) return true
  return target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT'
}
