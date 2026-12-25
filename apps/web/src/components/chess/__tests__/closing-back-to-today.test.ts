import { createElement, type ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '@/i18n/client'
import { messagesFor } from '@/i18n/messages'
import { useGameStore } from '@/store/GameStore'
import LessonReader from '../LessonReader'

// A server render reads the store's initial state; this hook reads its current one, so the test
// can set up the end of a run and render it.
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

// The end of an author's card; a lesson keeps this way back in its details.
function closing(backToToday?: boolean, more: Partial<ComponentProps<typeof LessonReader>> = {}) {
  useGameStore.setState({
    card: true,
    step: 'recall',
    status: 'completed',
    completion: { quality: 5, xpEarned: 30, intervalDays: 1, nextReview: '2026-12-18T12:00:00.000Z', pawn: null },
    completionStatus: 'saved',
  })
  return renderToStaticMarkup(
    createElement(
      I18nProvider,
      { locale: 'pt', messages: t } as ComponentProps<typeof I18nProvider>,
      createElement(LessonReader, { place: { title: 'Lição' }, nextLessonUrl: '/lessons/next', nextLabel: 'Próxima lição', reviewable: true, backToToday, ...more }),
    ),
  )
}

describe('the end screen\'s way back to the day\'s page', () => {
  afterEach(() => useGameStore.setState(initial, true))

  it('is there for a student, as before', () => {
    const html = closing()
    expect(html).toContain('data-closing-actions')
    expect(html).toContain('href="/painel"')
    expect(html).toContain(t.lesson.reader.backToToday)
  })

  it("is not repeated after the day's last review, when the main button closes the day there", () => {
    const review = { userId: 'u1', exerciseId: 'ex-1', left: 0, daysAway: 3, paths: { seen: 1, total: 1 } }
    const html = closing(true, { review, nextLessonUrl: '/painel', nextLabel: t.lesson.reader.closeDay })
    expect(html).toContain('Fechar o dia')
    expect(html.split('href="/painel"')).toHaveLength(2)
  })

  it('is gone for the landing\'s visitor, who has no day\'s page', () => {
    const html = closing(false)
    expect(html).toContain('data-closing-actions')
    expect(html).not.toContain('href="/painel"')
    expect(html).toContain('href="/lessons/next"')
  })
})
