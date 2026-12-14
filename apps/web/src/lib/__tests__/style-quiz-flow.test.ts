import { describe, expect, it } from 'vitest'
import { firstSkipped, nextQuestion, quizTally } from '../style-quiz-flow'

const ids = ['q1', 'q2', 'q3', 'q4', 'q5']

describe('quizTally', () => {
  // Audit 14/12, U10: 8 of 12 skipped showed "2 de 12: Guardião" next to "suas 4 respostas".
  it('counts against the answers given, not the size of the quiz', () => {
    expect(quizTally(4, 12)).toEqual({ answered: 4, skipped: 8, provisional: true })
  })

  it('calls a result provisional below six answers, while there are questions left', () => {
    expect(quizTally(5, 12).provisional).toBe(true)
    expect(quizTally(6, 12).provisional).toBe(false)
    expect(quizTally(12, 12).provisional).toBe(false)
    // A quiz shorter than the threshold, answered in full, is as complete as it gets.
    expect(quizTally(4, 4).provisional).toBe(false)
  })
})

describe('nextQuestion', () => {
  it('goes through the questions in order on the first pass', () => {
    expect(nextQuestion(0, {}, ids, false)).toBe(1)
    expect(nextQuestion(4, {}, ids, false)).toBeNull()
  })

  it('jumps over the answered ones when going back for the skipped', () => {
    const answers = { q1: 'a', q2: 'b', q4: 'c' }
    expect(firstSkipped(answers, ids)).toBe(2)
    expect(nextQuestion(2, answers, ids, true)).toBe(4)
    expect(nextQuestion(4, { ...answers, q3: 'x' }, ids, true)).toBeNull()
  })

  it('has nothing to go back to when every question was answered', () => {
    expect(firstSkipped({ q1: 'a', q2: 'a', q3: 'a', q4: 'a', q5: 'a' }, ids)).toBeNull()
  })
})
