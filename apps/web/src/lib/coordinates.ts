import { isCoordinateHit, type CoordinateQuestion, type CoordinateSide } from '@chess-openings/domain'

// The coordinate drill on the web side: the labels around the board, which squares a question
// lights up, and the four screens of the trail's introduction. The grading is the domain's.

const FILES = 'abcdefgh'

// The letters left to right and the numbers top to bottom, as the student sees the board.
export function edgeLabels(orientation: CoordinateSide): { files: string[]; ranks: string[] } {
  const files = [...FILES]
  const ranks = ['8', '7', '6', '5', '4', '3', '2', '1']
  return orientation === 'white' ? { files, ranks } : { files: files.reverse(), ranks: ranks.reverse() }
}

// A column, a row or a square lights up every square it names.
export function isLit(square: string, question: CoordinateQuestion | null | undefined): boolean {
  return question ? isCoordinateHit(question, square) : false
}

export type IntroKey = 'file' | 'rank' | 'square' | 'black'

export interface IntroScreen {
  key: IntroKey
  question: CoordinateQuestion
  orientation: CoordinateSide
}

// The letter, the number, the two together (on e4, where the first lesson's pawn went), and the
// same square seen from Black's side. Each proved with one tap, nothing to memorise.
export const INTRO_SCREENS: readonly IntroScreen[] = [
  { key: 'file', question: { kind: 'file', target: 'e' }, orientation: 'white' },
  { key: 'rank', question: { kind: 'rank', target: '4' }, orientation: 'white' },
  { key: 'square', question: { kind: 'square', target: 'e4' }, orientation: 'white' },
  { key: 'black', question: { kind: 'square', target: 'e4' }, orientation: 'black' },
]
