import { describe, it, expect } from 'vitest'
import {
  ARCHETYPE_PATH,
  ARCHETYPE_TRAITS,
  STYLE_ARCHETYPES,
  STYLE_QUIZ,
  isStyleArchetype,
  primaryStyle,
  quizMoveLabel,
  revealAnswer,
  scoreStyleQuiz,
  signatureOf,
  type BoardQuestion,
  type StyleArchetype,
} from '../StyleQuiz'

const board = (id: string) => STYLE_QUIZ.find((q): q is BoardQuestion => q.kind === 'board' && q.id === id)!

// The option of each question whose main style is the given one.
function answersFor(style: StyleArchetype): Record<string, string> {
  const answers: Record<string, string> = {}
  for (const question of STYLE_QUIZ) {
    const option = question.options.find((o) => primaryStyle(o.weights) === style)
    if (option) answers[question.id] = option.id
  }
  return answers
}

describe('STYLE_QUIZ', () => {
  it('has eight questions, at least three of them on the board from real games', () => {
    expect(STYLE_QUIZ).toHaveLength(8)
    const boards = STYLE_QUIZ.filter((q) => q.kind === 'board')
    expect(boards.length).toBeGreaterThanOrEqual(3)
    for (const q of boards) {
      expect(q.game.year).toBeGreaterThan(1800)
      expect(q.options.some((o) => o.san === q.masterMove)).toBe(true)
    }
  })

  it('gives every question unique option ids and an option for more than one style', () => {
    const ids = STYLE_QUIZ.map((q) => q.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const q of STYLE_QUIZ) {
      expect(new Set(q.options.map((o) => o.id)).size).toBe(q.options.length)
      expect(new Set(q.options.map((o) => primaryStyle(o.weights))).size).toBeGreaterThan(1)
    }
  })

  it('lets every archetype be reached', () => {
    for (const style of STYLE_ARCHETYPES) expect(scoreStyleQuiz(answersFor(style)).archetype).toBe(style)
  })
})

describe('scoreStyleQuiz', () => {
  it('adds the weights of each answer per archetype', () => {
    const result = scoreStyleQuiz({ morphy: 'Nxb5', fischer: 'Na4' })
    expect(result.scores.Aggressive).toBe(4)
    expect(result.scores.Positional).toBe(0)
    expect(result.archetype).toBe('Aggressive')
  })

  it('counts a move on the board for more than a preference', () => {
    const tal = STYLE_QUIZ.find((q) => q.kind === 'preference')!
    const aggressive = tal.options.find((o) => primaryStyle(o.weights) === 'Aggressive')!
    const result = scoreStyleQuiz({ [tal.id]: aggressive.id, karpov: 'Ba7' })
    expect(result.archetype).toBe('Positional')
  })

  it('lists the main style of each answer in quiz order, skipping unanswered questions', () => {
    const result = scoreStyleQuiz({ karpov: 'Nh2', morphy: 'Nxb5' })
    expect(result.picks).toEqual(['Aggressive', 'Solid'])
  })

  it('recommends the path of the archetype', () => {
    expect(scoreStyleQuiz({ karpov: 'Ba7' }).path).toBe('POSITIONAL')
    expect(scoreStyleQuiz({ morphy: 'Nxb5' }).path).toBe('TACTICAL')
    expect(scoreStyleQuiz({ karpov: 'Nh2' }).path).toBe('POSITIONAL')
    expect(scoreStyleQuiz({ karpov: 'Bh6' }).path).toBe('BALANCED')
  })

  it('breaks a tie of points by the number of answers, then by a fixed order', () => {
    // Same points (2 each) and one answer each: the fixed order puts Universal first.
    expect(scoreStyleQuiz({ morphy: 'Nxb5', karpov: 'Bh6' }).archetype).toBe('Universal')
    // Same points: two preferences (1+1) against one board answer (2): more answers wins.
    const prefs = STYLE_QUIZ.filter((q) => q.kind === 'preference')
    const solid = Object.fromEntries(prefs.slice(0, 2).map((q) => [q.id, q.options.find((o) => primaryStyle(o.weights) === 'Solid')!.id]))
    expect(scoreStyleQuiz({ ...solid, morphy: 'Nxb5' }).archetype).toBe('Solid')
    // The same answers in any order give the same result.
    expect(scoreStyleQuiz({ karpov: 'Bh6', morphy: 'Nxb5' }).archetype).toBe('Universal')
    // Fixed order after Universal: Positional, Solid, Aggressive (the calmer style first).
    expect(scoreStyleQuiz({ karpov: 'Nh2', morphy: 'Nxb5' }).archetype).toBe('Solid')
  })

  it('falls back to the balanced archetype with no answers', () => {
    const result = scoreStyleQuiz({})
    expect(result.archetype).toBe('Universal')
    expect(result.picks).toEqual([])
  })

  it('rejects an unknown question or option', () => {
    expect(() => scoreStyleQuiz({ nope: 'Nxb5' })).toThrow()
    expect(() => scoreStyleQuiz({ morphy: 'Qh5' })).toThrow()
  })
})

describe('revealAnswer', () => {
  it('says when the player found the master move', () => {
    expect(revealAnswer(board('morphy'), 'Nxb5')).toEqual({ matchesMaster: true, bothPlayable: false })
  })

  it('says both moves are playable when the other one is too', () => {
    expect(revealAnswer(board('morphy'), 'Bd3')).toEqual({ matchesMaster: false, bothPlayable: true })
  })
})

describe('quizMoveLabel', () => {
  it('numbers the move as a book does, with dots for Black', () => {
    expect(quizMoveLabel(board('morphy'), 'Nxb5')).toBe('10.Nxb5')
    expect(quizMoveLabel(board('fischer'), 'Na4')).toBe('11...Na4')
  })
})

describe('archetype data', () => {
  it('maps the archetypes to the three paths', () => {
    expect(ARCHETYPE_PATH).toEqual({ Aggressive: 'TACTICAL', Positional: 'POSITIONAL', Solid: 'POSITIONAL', Universal: 'BALANCED' })
  })

  it('fills four traits from 1 to 5 for each archetype', () => {
    for (const style of STYLE_ARCHETYPES) {
      const traits = Object.values(ARCHETYPE_TRAITS[style])
      expect(traits).toHaveLength(4)
      for (const v of traits) expect(v >= 1 && v <= 5).toBe(true)
    }
  })

  it('gives each archetype a quiz position whose move is its own', () => {
    for (const style of STYLE_ARCHETYPES) {
      const { question, option } = signatureOf(style)
      expect(question.options).toContain(option)
      expect(primaryStyle(option.weights)).toBe(style)
    }
  })

  it('recognizes the stored keys only', () => {
    expect(isStyleArchetype('Solid')).toBe(true)
    expect(isStyleArchetype('O Guardião')).toBe(false)
    expect(isStyleArchetype(null)).toBe(false)
  })
})
