import { createElement, type ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '@/i18n/client'
import { messagesFor } from '@/i18n/messages'
import { ChessWrapper } from '@/lib/chess'
import { useGameStore } from '@/store/GameStore'
import { demoLine } from '../demo-line'
import LessonReader from '../LessonReader'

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

const store = () => useGameStore.getState()

function page() {
  return renderToStaticMarkup(
    createElement(
      I18nProvider,
      { locale: 'pt', messages: t } as ComponentProps<typeof I18nProvider>,
      createElement(LessonReader, { place: { title: 'Abertura do Bispo' }, nextLessonUrl: '/x', nextLabel: 'Próximo cartão', reviewable: true }),
    ),
  )
}

describe("an author's card", () => {
  beforeEach(() => store().setupExercise(ChessWrapper.STARTING_FEN, demoLine(t.home.demo.comments).slice(0, 3), { card: true, coached: true, intro: 'O tabuleiro está arrumado. Como as brancas começam?' }))
  afterEach(() => useGameStore.setState(initial, true))

  it('asks its question on the slip, with the hint in the foot', () => {
    const html = page()
    expect(html).toMatch(/<h2 class="ls-question">(<[^>]+>)*Como as brancas começam\?/)
    expect(html.slice(html.indexOf('data-lesson-actions'))).toContain(t.play.ask.hint)
  })

  it('stays on the move found until the student asks for the reply', () => {
    store().handlePlayerMove('e2', 'e4')
    const html = page()
    expect(html).not.toContain('ls-question')
    expect(html).toContain(t.play.along.theirs.black)
  })

  it('ends with the day it comes back and one way on', () => {
    useGameStore.setState({ status: 'completed', currentNodeId: store().exerciseMoves[0].id, completionStatus: 'saved', completion: { quality: 5, xpEarned: 0, intervalDays: 1, nextReview: '2026-12-26T12:00:00.000Z', pawn: null } })
    const html = page()
    expect(html.split('data-go=')).toHaveLength(2)
    expect(html).toContain('Próximo cartão')
    expect(html).toMatch(/Volta (hoje|amanhã|em)/)
  })

  it('says it when the result was not saved, and offers to try again', () => {
    useGameStore.setState({ status: 'completed', currentNodeId: store().exerciseMoves[0].id, completionStatus: 'failed' })
    const html = page()
    expect(html).toContain(t.play.close.retry)
    expect(html).toContain(t.play.close.offline)
  })
})
