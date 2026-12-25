import type { Language } from '@chess-openings/domain'
import type { ExerciseMove } from '@/store/GameStore'
import type { Evaluation } from './eval-bar'

// The line of a lesson, where the student is in it and the engine's verdict in words.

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
