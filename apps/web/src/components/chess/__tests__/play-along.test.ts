import { createElement, type ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Chess } from 'chess.js'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '@/i18n/client'
import { messagesFor } from '@/i18n/messages'
import { coachLine } from '@/lib/coach-message'
import { useGameStore, type ExerciseMove } from '@/store/GameStore'
import LessonReader from '../LessonReader'
import { sessionSetup, type SessionExercise } from '../LessonSession'

// A server render reads the store's initial state; this hook reads its current one.
vi.mock('@/store/GameStore', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/store/GameStore')>()
  type State = ReturnType<typeof real.useGameStore.getState>
  const hook = (selector?: (s: State) => unknown) => {
    const state = real.useGameStore.getState()
    return selector ? selector(state) : state
  }
  return { ...real, useGameStore: Object.assign(hook, real.useGameStore) }
})
vi.mock('@/app/actions/progress.actions', () => ({ completeExerciseAction: vi.fn() }))

const t = messagesFor('pt')
const initial = useGameStore.getState()
const store = () => useGameStore.getState()

// The student has `student`; every move carries its own comment ("sobre d4").
function exerciseOf(sans: string[], student: 'w' | 'b', fen = new Chess().fen()): SessionExercise {
  const game = new Chess(fen)
  const moves = sans.map((san, i): ExerciseMove => {
    const opponent = game.turn() !== student
    game.move(san)
    return { id: `m${i}`, parentId: i === 0 ? null : `m${i - 1}`, san, fen: game.fen(), isOpponentResponse: opponent, coachInsights: { comment: `sobre ${san}` }, visualMarkers: null }
  })
  return { id: 'line', initialFen: fen, moves }
}

const LONDON = exerciseOf(['d4', 'd5', 'Bf4'], 'w')
const FRENCH = exerciseOf(['e4', 'e6', 'd4', 'd5'], 'b')
const LADDER = exerciseOf(['Rg3', 'Kd4', 'Rh4+'], 'w', '8/8/8/8/2k5/8/6R1/K6R w - - 0 1')

const open = (exercise: SessionExercise, mode: 'watch' | 'practice' = 'watch') =>
  store().setupExercise(exercise.initialFen, exercise.moves, sessionSetup(exercise, mode))

function page(compactPhone = false) {
  return renderToStaticMarkup(
    createElement(
      I18nProvider,
      { locale: 'pt', messages: t } as ComponentProps<typeof I18nProvider>,
      createElement(LessonReader, { heading: null, nextLessonUrl: '/x', nextLabel: 'x', reviewable: true, compactPhone }),
    ),
  )
}

afterEach(() => useGameStore.setState(initial, true))

describe('every lesson opens with the student playing along the arrow', () => {
  it('takes the move on the board and holds the reply until "next"', () => {
    open(LONDON)
    expect(store().comment).toEqual(coachLine.copy('guidedStepStart'))
    expect(store().handlePlayerMove('d2', 'd4')).toBe(true)
    expect(store().comment).toEqual(coachLine.text('sobre d4'))
    expect(store().status).toBe('idle')
    store().playNextMove()
    expect(store().comment).toEqual(coachLine.text('sobre d5'))
  })

  it('says who starts when the other side opens the line', () => {
    open(FRENCH)
    expect(store().comment).toEqual(coachLine.copy('guidedReplyStart'))
    expect(store().handlePlayerMove('e7', 'e6')).toBe(false)
    store().playNextMove()
    expect(store().handlePlayerMove('e7', 'e6')).toBe(true)
  })

  it('works on an endgame that starts from its own position', () => {
    open(LADDER)
    expect(store().handlePlayerMove('g2', 'g3')).toBe(true)
    store().playNextMove()
    expect(store().handlePlayerMove('h1', 'h4')).toBe(true)
    expect(store().status).toBe('completed')
  })

  it('still goes through to the end with "next" alone', () => {
    open(LONDON)
    LONDON.moves.forEach(() => store().playNextMove())
    expect(store().status).toBe('completed')
  })

  it('leaves the practice from memory', () => {
    open(LONDON, 'practice')
    expect(store()).toMatchObject({ guided: false, pausedReplies: false })
    store().handlePlayerMove('d2', 'd4')
    expect(store().status).toBe('thinking')
  })
})

describe('a move off the arrow', () => {
  it('points back to the arrow, with no verdict and no hint to ask for', () => {
    open(LONDON)
    store().handlePlayerMove('a2', 'a3')
    const html = page()
    expect(html).toContain(t.chess.narration.followArrow)
    expect(html).not.toContain(t.chess.coach.wrong)
    expect(html).not.toContain(t.lesson.reader.tryAgain)
  })

  it('is still judged in the practice', () => {
    open(LONDON, 'practice')
    store().handlePlayerMove('a2', 'a3')
    expect(page()).toContain(t.chess.coach.wrong)
  })

  it('that is as good as the book\'s keeps the line where the arrow is', () => {
    const [first, ...rest] = LONDON.moves
    open({ ...LONDON, moves: [{ ...first, alternatives: { also: [{ san: 'Nf3', share: 0.2 }], miss: [] } }, ...rest] })
    store().handlePlayerMove('g1', 'f3')
    expect(store().comment).toMatchObject({ kind: 'move', key: 'alsoFollow', san: 'Nf3' })
    expect(store()).toMatchObject({ currentNodeId: null, status: 'idle', mistakes: 0 })
  })
})

describe('typing the move along the arrow', () => {
  it('offers the field and says the move the arrow shows', () => {
    open(LONDON)
    const html = page()
    expect(html).toContain(t.chess.keyboard.field)
    expect(html).toContain('A seta mostra 1.d4.')
  })

  it('names the reply and the next arrow together', () => {
    open(LONDON)
    store().playNextMove()
    store().playNextMove()
    expect(page()).toContain('O adversário jogou 1...d5. Sua vez. A seta mostra 2.Bf4.')
  })

  it('stays out of the landing\'s demonstration and comes with its practice', () => {
    open(LONDON)
    expect(page(true)).not.toContain(t.chess.keyboard.field)
    open(LONDON, 'practice')
    expect(page(true)).toContain(t.chess.keyboard.field)
  })
})
