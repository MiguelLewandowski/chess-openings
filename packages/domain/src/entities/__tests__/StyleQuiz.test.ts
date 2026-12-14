import { describe, it, expect } from 'vitest'
import {
  ARCHETYPE_PATH,
  ARCHETYPE_TRAITS,
  STYLE_ARCHETYPES,
  STYLE_CARD_POSITIONS,
  STYLE_QUIZ,
  isStyleArchetype,
  optionOrder,
  primaryStyle,
  quizMoveLabel,
  revealAnswer,
  scoreStyleQuiz,
  signatureOf,
  type BoardQuestion,
  type QuizQuestion,
  type StyleArchetype,
} from '../StyleQuiz'

const boards = STYLE_QUIZ.filter((q): q is BoardQuestion => q.kind === 'board')
const preferences = STYLE_QUIZ.filter((q) => q.kind === 'preference')
const optionOf = (q: QuizQuestion, style: StyleArchetype) => q.options.find((o) => primaryStyle(o.weights) === style)!.id

// The option of each question whose main style is the given one.
function answersFor(style: StyleArchetype, questions: readonly QuizQuestion[] = STYLE_QUIZ): Record<string, string> {
  return Object.fromEntries(questions.map((q) => [q.id, optionOf(q, style)]))
}

describe('STYLE_QUIZ', () => {
  it('has twelve questions: four on the board from real games, eight of taste', () => {
    expect(STYLE_QUIZ).toHaveLength(12)
    expect(boards).toHaveLength(4)
    expect(preferences).toHaveLength(8)
    for (const q of boards) {
      expect(q.game.year).toBeGreaterThan(1800)
      expect(q.options.some((o) => o.san === q.masterMove)).toBe(true)
    }
  })

  it('never puts two boards in a row, and opens with a question of taste', () => {
    expect(STYLE_QUIZ[0].kind).toBe('preference')
    for (let i = 1; i < STYLE_QUIZ.length; i++) {
      expect(STYLE_QUIZ[i].kind === 'board' && STYLE_QUIZ[i - 1].kind === 'board', STYLE_QUIZ[i].id).toBe(false)
    }
  })

  it('has no right answer: every question offers exactly one option per archetype', () => {
    const ids = STYLE_QUIZ.map((q) => q.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const q of STYLE_QUIZ) {
      expect(new Set(q.options.map((o) => o.id)).size, q.id).toBe(q.options.length)
      expect(q.options.map((o) => primaryStyle(o.weights)).sort(), q.id).toEqual([...STYLE_ARCHETYPES].sort())
    }
  })

  it('gives every archetype the same maximum score', () => {
    const max = STYLE_ARCHETYPES.map((style) => scoreStyleQuiz(answersFor(style)).scores[style])
    expect(new Set(max).size).toBe(1)
  })

  it('marks every move on the board as playable, with no duplicated move', () => {
    for (const q of boards) {
      expect(new Set(q.options.map((o) => o.san)).size, q.id).toBe(q.options.length)
      for (const o of q.options) expect(o.playable, `${q.id} ${o.san}`).toBe(true)
    }
  })

  it('lets every archetype be reached', () => {
    for (const style of STYLE_ARCHETYPES) expect(scoreStyleQuiz(answersFor(style)).archetype).toBe(style)
  })
})

describe('optionOrder', () => {
  it('shuffles the options of a question, the same way on every call (server and browser agree)', () => {
    for (const q of STYLE_QUIZ) {
      const order = optionOrder(q)
      expect([...order].map((o) => o.id).sort()).toEqual(q.options.map((o) => o.id).sort())
      expect(optionOrder(q).map((o) => o.id)).toEqual(order.map((o) => o.id))
    }
  })

  it('does not keep the written order everywhere', () => {
    expect(STYLE_QUIZ.some((q) => optionOrder(q).map((o) => o.id).join() !== q.options.map((o) => o.id).join())).toBe(true)
  })

  it('does not let one archetype sit always on top: no style is first in more than four questions', () => {
    const first = STYLE_QUIZ.map((q) => primaryStyle(optionOrder(q)[0].weights))
    for (const style of STYLE_ARCHETYPES) expect(first.filter((s) => s === style).length, style).toBeLessThanOrEqual(4)
  })
})

describe('scoreStyleQuiz', () => {
  it('adds the weights of each answer per archetype', () => {
    const result = scoreStyleQuiz(answersFor('Aggressive', boards.slice(0, 2)))
    expect(result.scores.Aggressive).toBe(4)
    expect(result.scores.Positional).toBe(0)
    expect(result.archetype).toBe('Aggressive')
  })

  it('counts a move on the board for more than a preference', () => {
    const result = scoreStyleQuiz({ [preferences[0].id]: optionOf(preferences[0], 'Aggressive'), [boards[0].id]: optionOf(boards[0], 'Positional') })
    expect(result.archetype).toBe('Positional')
  })

  it('lists the main style of each answer in quiz order, skipping unanswered questions', () => {
    const [a, b] = boards
    const result = scoreStyleQuiz({ [b.id]: optionOf(b, 'Solid'), [a.id]: optionOf(a, 'Aggressive') })
    expect(result.picks).toEqual(['Aggressive', 'Solid'])
  })

  it('recommends the path of the archetype', () => {
    for (const style of STYLE_ARCHETYPES) {
      expect(scoreStyleQuiz({ [boards[0].id]: optionOf(boards[0], style) }).path).toBe(ARCHETYPE_PATH[style])
    }
  })

  it('breaks a tie of points by the number of answers, then by a fixed order', () => {
    const [a, b] = boards
    // Same points (2 each) and one answer each: the fixed order puts Universal first.
    expect(scoreStyleQuiz({ [a.id]: optionOf(a, 'Aggressive'), [b.id]: optionOf(b, 'Universal') }).archetype).toBe('Universal')
    // Same points: two preferences (1+1) against one board answer (2): more answers wins.
    const solid = answersFor('Solid', preferences.slice(0, 2))
    expect(scoreStyleQuiz({ ...solid, [a.id]: optionOf(a, 'Aggressive') }).archetype).toBe('Solid')
    // Fixed order after Universal: Positional, Solid, Aggressive (the calmer style first).
    expect(scoreStyleQuiz({ [a.id]: optionOf(a, 'Aggressive'), [b.id]: optionOf(b, 'Solid') }).archetype).toBe('Solid')
  })

  it('falls back to the balanced archetype with no answers', () => {
    const result = scoreStyleQuiz({})
    expect(result.archetype).toBe('Universal')
    expect(result.picks).toEqual([])
  })

  it('rejects an unknown question or option', () => {
    expect(() => scoreStyleQuiz({ nope: 'x' })).toThrow()
    expect(() => scoreStyleQuiz({ [boards[0].id]: 'Qh5xyz' })).toThrow()
  })
})

describe('revealAnswer', () => {
  it('says when the player found the master move', () => {
    expect(revealAnswer(boards[0], boards[0].masterMove)).toEqual({ matchesMaster: true, bothPlayable: false })
  })

  it('says both moves are playable when the other one is too', () => {
    const other = boards[0].options.find((o) => o.san !== boards[0].masterMove)!
    expect(revealAnswer(boards[0], other.san)).toEqual({ matchesMaster: false, bothPlayable: true })
  })
})

describe('quizMoveLabel', () => {
  it('numbers the move as a book does, with dots for Black', () => {
    const karpov = STYLE_CARD_POSITIONS.find((q) => q.id === 'karpov')!
    const fischer = STYLE_CARD_POSITIONS.find((q) => q.id === 'fischer')!
    expect(quizMoveLabel(karpov, 'Ba7')).toBe('24.Ba7')
    expect(quizMoveLabel(fischer, 'Na4')).toBe('11...Na4')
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

  it('keeps the card positions of each archetype (the card does not change with the questions)', () => {
    const moves = Object.fromEntries(STYLE_ARCHETYPES.map((style) => [style, `${signatureOf(style).question.id} ${signatureOf(style).option.san}`]))
    expect(moves).toEqual({ Aggressive: 'fischer Na4', Positional: 'karpov Ba7', Solid: 'petrosian Nf6', Universal: 'morphy Bxf6' })
    for (const style of STYLE_ARCHETYPES) {
      const { question, option } = signatureOf(style)
      expect(question.options).toContain(option)
      expect(primaryStyle(option.weights)).toBe(style)
    }
  })

  it('prints on the card, for each archetype but one, a move its master really played', () => {
    // The Universal card shows the Opera Game with the archetype's own choice (10.Bxf6), not
    // Morphy's (10.Nxb5): the caption has to say so, and it can tell by this flag.
    const played = Object.fromEntries(STYLE_ARCHETYPES.map((style) => [style, signatureOf(style).playedInGame]))
    expect(played).toEqual({ Aggressive: true, Positional: true, Solid: true, Universal: false })
  })

  it('recognizes the stored keys only', () => {
    expect(isStyleArchetype('Solid')).toBe(true)
    expect(isStyleArchetype('O Guardião')).toBe(false)
    expect(isStyleArchetype(null)).toBe(false)
  })
})
