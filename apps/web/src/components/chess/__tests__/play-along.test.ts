import { createElement, type ComponentProps, type ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Chess } from 'chess.js'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '@/i18n/client'
import { messagesFor } from '@/i18n/messages'
import { useGameStore, type ExerciseMove } from '@/store/GameStore'
import LessonReader from '../LessonReader'
import type { SessionExercise } from '../LessonSession'
import { PlayAlong } from '../PlayAlong'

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

const open = (exercise: SessionExercise, step: 'play' | 'recall' = 'play') => store().setupExercise(exercise.initialFen, exercise.moves, { step })

const render = (screen: ReactElement) =>
  renderToStaticMarkup(createElement(I18nProvider, { locale: 'pt', messages: t } as ComponentProps<typeof I18nProvider>, screen))
const page = (demo = false, applied = false) => render(createElement(PlayAlong, { place: { title: 'Lição' }, demo, applied, onRecall: () => {}, onKnown: () => {} }))
const memory = () => render(createElement(LessonReader, { place: { title: 'Lição' }, nextLessonUrl: '/x', nextLabel: 'x', reviewable: true }))

// The page's own words, without tags.
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
const greens = (html: string) => html.split('data-go="true"').length - 1

afterEach(() => useGameStore.setState(initial, true))

describe('the line played along the arrow', () => {
  it('opens on what to play, with no green button: the hand is on the board', () => {
    open(LONDON)
    const html = page()
    expect(text(html)).toContain('Comece por 1.d4. Siga a seta.')
    expect(html).toContain(t.play.along.forMe)
    expect(greens(html)).toBe(0)
  })

  it('says one thing about the move and offers the reply on the green button', () => {
    open(LONDON)
    store().handlePlayerMove('d2', 'd4')
    const html = page()
    expect(html.split('class="ls-voice').length - 1).toBe(1)
    expect(text(html)).toContain('sobre d4')
    expect(text(html)).toContain(t.play.along.theirs.black)
    expect(greens(html)).toBe(1)
  })

  it('goes on to the memory at the end of the line', () => {
    open(LONDON)
    LONDON.moves.forEach(() => store().playNextMove())
    const html = page()
    expect(text(html)).toContain(t.play.along.memory)
    expect(greens(html)).toBe(1)
    // Before a position the line never showed there is nothing to remember.
    expect(text(page(false, true))).toContain(t.play.along.apply)
    expect(text(page(false, true))).not.toContain(t.play.along.memory)
  })

  it('works on an endgame that starts from its own position', () => {
    open(LADDER)
    expect(store().handlePlayerMove('g2', 'g3')).toBe(true)
    store().playNextMove()
    expect(store().handlePlayerMove('h1', 'h4')).toBe(true)
    expect(store().status).toBe('completed')
  })

  it('names the other side by its color', () => {
    open(FRENCH)
    store().commitOpponentMove()
    store().handlePlayerMove('e7', 'e6')
    expect(text(page())).toContain(t.play.along.theirs.white)
  })

  it('tells a screen reader the move, its sentence and what the arrow shows', () => {
    open(LONDON)
    store().playNextMove()
    store().playNextMove()
    const status = page().match(/role="status">([^<]*)</)?.[1]
    expect(status).toBe('1...d5. sobre d5 Sua vez: jogue 2.Bf4.')
  })

  it('can be played by typing the move', () => {
    open(LONDON)
    expect(page()).toContain('data-typed')
    store().handlePlayerMove('d2', 'd4')
    expect(page()).not.toContain('data-typed')
  })
})

describe('a move off the arrow', () => {
  it('points back to the arrow, with no verdict and no hint to ask for', () => {
    open(LONDON)
    store().handlePlayerMove('a2', 'a3')
    const html = page()
    expect(html).toContain(t.chess.narration.followArrow)
    expect(html).not.toContain(t.chess.coach.wrong)
    expect(html).not.toContain('data-hint')
  })

  it('that is as good as the book\'s keeps the line where the arrow is', () => {
    const [first, ...rest] = LONDON.moves
    open({ ...LONDON, moves: [{ ...first, alternatives: { also: [{ san: 'Nf3', share: 0.2 }], miss: [] } }, ...rest] })
    store().handlePlayerMove('g1', 'f3')
    expect(store().comment).toMatchObject({ kind: 'move', key: 'alsoFollow', san: 'Nf3' })
    expect(store()).toMatchObject({ currentNodeId: null, status: 'idle', mistakes: 0 })
  })

  it('is still judged from memory', () => {
    open(LONDON, 'recall')
    store().handlePlayerMove('a2', 'a3')
    expect(text(memory())).toContain('1.a3 não é o lance da lição.')
  })
})

describe('a question in the line', () => {
  const [first, second, third] = LONDON.moves
  const ASKED = {
    ...LONDON,
    moves: [first, second, { ...third, share: 0.33, alternatives: { also: [], miss: [{ san: 'Nh3', share: 0.1, loss: 90, line: ['Bxh3'], why: 'o cavalo cai de graça.' }] } }],
  }
  const reach = (questions: Record<string, string | null>) => {
    store().setupExercise(ASKED.initialFen, ASKED.moves, { step: 'play', coached: true, questions })
    store().playNextMove()
    store().playNextMove()
  }

  it('asks how to answer the reply, with no arrow and no green button', () => {
    reach({ [third.fen]: null })
    const html = page()
    expect(text(html)).toContain('Como você responde a 1...d5?')
    expect(html).toContain('ls-card')
    expect(html).toContain('data-hint')
    expect(greens(html)).toBe(0)
  })

  it('uses the words of the author when there is a card', () => {
    reach({ [third.fen]: 'O bispo ainda está em casa. Onde ele fica melhor?' })
    expect(page()).toMatch(/<h2 class="ls-question">(<[^>]+>)*Onde ele fica melhor\?/)
  })

  it('says why when the move leaves nothing to answer, and keeps it on a small phone', () => {
    const moves = [first, second, { ...third, alternatives: { also: [], miss: [{ san: 'Nh3', share: 0, loss: 10, line: [], why: 'Afoga o rei preto: é empate.' }] } }]
    store().setupExercise(ASKED.initialFen, moves, { step: 'play', coached: true, questions: { [third.fen]: null } })
    store().playNextMove()
    store().playNextMove()
    store().handlePlayerMove('g1', 'h3')
    const html = page()
    expect(text(html)).toContain('2.Ch3 Afoga o rei preto: é empate.')
    expect(text(html)).not.toContain('respondem')
    expect(html).not.toContain('ls-why')
    expect(text(html)).toContain(t.play.ask.again)
  })

  it('says what the other side answers to a move that does not work, and why', () => {
    reach({ [third.fen]: null })
    store().handlePlayerMove('g1', 'h3')
    const html = page()
    expect(html).toContain('<s>2.Ch3</s>')
    expect(text(html)).toContain('As pretas respondem 2...Bxh3. o cavalo cai de graça.')
    expect(text(html)).toContain(t.play.ask.again)
    expect(html).not.toContain('data-typed')
    expect(greens(html)).toBe(1)
  })

  it('does not make a slower move sound like a losing one', () => {
    const slip = [{ san: 'c4', share: 0.1, loss: 0.4, line: ['e6'] }]
    const moves = [first, second, { ...third, alternatives: { also: [], miss: [], slip } }]
    store().setupExercise(LONDON.initialFen, moves, { step: 'play', coached: true, questions: { [third.fen]: null } })
    store().playNextMove()
    store().playNextMove()
    store().handlePlayerMove('c2', 'c4')
    expect(text(page())).toContain(`As pretas respondem 2...e6. ${t.play.ask.mild}`)
  })

  it('tells how rare the move found is', () => {
    reach({ [third.fen]: null })
    store().handlePlayerMove('c1', 'f4')
    const html = page()
    expect(text(html)).toContain('sobre Bf4')
    expect(text(html)).toContain('Em partidas online, 1 em cada 3 acha este lance.')
  })
})
