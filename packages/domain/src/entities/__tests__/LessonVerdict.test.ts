import { describe, expect, it } from 'vitest'
import { lessonVerdict, type LessonVerdict } from '../LessonVerdict'
import { walkPawn } from '../LessonPawn'
import { reviewQuality, type PracticeAttempt } from '../PracticeScore'

const attempt = (mistakes = 0, pieceHints = 0, revealedMoves = 0): PracticeAttempt => ({ mistakes, pieceHints, revealedMoves })
const verdict = (run: PracticeAttempt, studentMoves = 8, isTutorial = false) =>
  lessonVerdict({ quality: reviewQuality(run, studentMoves), revealedMoves: run.revealedMoves }, { isTutorial })

describe('lessonVerdict', () => {
  it.each<[string, PracticeAttempt, LessonVerdict]>([
    ['no point', attempt(), 'fromMemory'],
    ['one mistake', attempt(1), 'remembered'],
    ['one hint of the piece', attempt(0, 1), 'remembered'],
    ['a mistake and a hint', attempt(1, 1), 'remembered'],
    ['three points', attempt(2, 1), 'almost'],
    ['a move shown, though the grade passes', attempt(0, 0, 1), 'almost'],
  ])('%s', (_name, run, expected) => {
    expect(verdict(run)).toBe(expected)
  })

  it('should take one mistake for almost in a line of up to two moves', () => {
    expect(verdict(attempt(1), 2)).toBe('almost')
    expect(verdict(attempt(1), 3)).toBe('remembered')
    expect(verdict(attempt(0, 1), 2)).toBe('remembered')
  })

  it('should not speak of memory in a tutorial', () => {
    expect(verdict(attempt(), 8, true)).toBe('lessonDone')
    expect(verdict(attempt(1), 8, true)).toBe('lessonDone')
    expect(verdict(attempt(3), 8, true)).toBe('almost')
  })

  it('should never say the line was remembered while the pawn stands still, nor the other way round', () => {
    for (const studentMoves of [1, 2, 3, 10]) {
      for (let mistakes = 0; mistakes <= 6; mistakes++) {
        for (let pieceHints = 0; pieceHints <= 6; pieceHints++) {
          for (let revealedMoves = 0; revealedMoves <= 3; revealedMoves++) {
            const run = attempt(mistakes, pieceHints, revealedMoves)
            const walked = walkPawn(4, { quality: reviewQuality(run, studentMoves), revealedMoves, before: null }) > 4
            expect(verdict(run, studentMoves) !== 'almost').toBe(walked)
          }
        }
      }
    }
  })
})
