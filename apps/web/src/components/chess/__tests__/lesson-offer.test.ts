import { createElement, type ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '@/i18n/client'
import { messagesFor } from '@/i18n/messages'
import { ChessWrapper } from '@/lib/chess'
import { useGameStore, type ExerciseMove } from '@/store/GameStore'
import { demoLine } from '../demo-line'
import { LessonOffer } from '../LessonOffer'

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

const t = messagesFor('pt')
const initial = useGameStore.getState()

function page(share: number | null) {
  const line = demoLine(t.home.demo.comments)
  const other: ExerciseMove = { ...line[1], id: 'other', san: 'c5', share }
  useGameStore.getState().setupExercise(ChessWrapper.STARTING_FEN, [...line, other], { step: 'play', deviation: { path: [line[0].san, 'c5'], reply: 2 } })
  return drawn()
}

const drawn = () =>
  renderToStaticMarkup(
    createElement(I18nProvider, { locale: 'pt', messages: t } as ComponentProps<typeof I18nProvider>, createElement(LessonOffer, { place: { title: 'Abertura do Bispo' }, onDecline: () => {} })),
  )

describe('the reply offered after the line', () => {
  afterEach(() => useGameStore.setState(initial, true))

  it('asks with the move of the other side, how often it comes and one green button', () => {
    const html = page(0.25)
    expect(html).toContain('E se as pretas jogarem 1...c5?')
    expect(html).toContain('Acontece em 1 de cada 4 partidas.')
    expect(html.split('data-go=')).toHaveLength(2)
    expect(html).toContain(t.play.offer.no)
  })

  it('is marked as new after memory, where a question that got away may come first', () => {
    expect(page(0.25)).not.toContain('Novo')
    const { exerciseMoves } = useGameStore.getState()
    useGameStore.setState({ step: 'offer', todo: [{ ask: exerciseMoves[2].id }] })
    expect(drawn()).toContain('O lance 2 escapou. Tentar de novo?')
    useGameStore.setState({ todo: [{ path: [exerciseMoves[0].san, 'c5'], reply: 2 }] })
    expect(drawn()).toContain('Novo')
    expect(drawn()).toContain('E se as pretas jogarem 1...c5?')
  })

  it('says nothing of how often when it is rare or unknown', () => {
    for (const share of [0.03, null]) expect(page(share)).not.toContain('Acontece')
  })
})
