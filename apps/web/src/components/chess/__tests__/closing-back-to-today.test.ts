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

// The end screen of a practice run.
function closing(backToToday?: boolean) {
  useGameStore.setState({
    mode: 'practice',
    status: 'completed',
    completion: { quality: 5, xpEarned: 30, intervalDays: 1, nextReview: '2026-12-18T12:00:00.000Z' },
    completionStatus: 'saved',
  })
  return renderToStaticMarkup(
    createElement(
      I18nProvider,
      { locale: 'pt', messages: t } as ComponentProps<typeof I18nProvider>,
      createElement(LessonReader, { heading: null, nextLessonUrl: '/lessons/next', nextLabel: 'Próxima lição', reviewable: true, backToToday }),
    ),
  )
}

describe('the end screen\'s way back to the day\'s page', () => {
  afterEach(() => useGameStore.setState(initial, true))

  it('is there for a student, as before', () => {
    const html = closing()
    expect(html).toContain('id="chapter-closing"')
    expect(html).toContain('href="/painel"')
    expect(html).toContain(t.lesson.reader.backToToday)
  })

  it('is gone for the landing\'s visitor, who has no day\'s page', () => {
    const html = closing(false)
    expect(html).toContain('id="chapter-closing"')
    expect(html).not.toContain('href="/painel"')
    expect(html).toContain('href="/lessons/next"')
  })
})
