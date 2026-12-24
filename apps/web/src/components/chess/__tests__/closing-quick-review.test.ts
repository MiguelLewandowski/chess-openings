import { createElement, type ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '@/i18n/client'
import { messagesFor } from '@/i18n/messages'
import type { DueReview } from '@/lib/api-client'
import { useGameStore } from '@/store/GameStore'
import LessonReader, { QuickReviewInterlude, type QuickReviewInvite } from '../LessonReader'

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

const first: DueReview = {
  nextReview: '2026-12-01T00:00:00.000Z',
  easinessFactor: 2.5,
  daysAway: 6,
  exercise: {
    id: 'ex-due',
    title: 'Linha',
    cardKind: null,
    studentMoves: 6,
    lesson: { id: 'lesson-due', title: 'Lição', order: 1, opening: { name: 'Caro-Kann', slug: 'caro-kann', language: 'pt' } },
  },
}

function memory(): Storage {
  const data = new Map<string, string>()
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
    clear: () => data.clear(),
    key: () => null,
    get length() {
      return data.size
    },
  }
}

function closing(quickReview: QuickReviewInvite | undefined, attemptId = 'run-1') {
  useGameStore.setState({
    mode: 'practice',
    status: 'completed',
    attemptId,
    completion: { quality: 5, xpEarned: 15, intervalDays: 1, nextReview: '2026-12-18T12:00:00.000Z', pawn: null },
    completionStatus: 'saved',
  })
  return renderToStaticMarkup(
    createElement(
      I18nProvider,
      { locale: 'pt', messages: t } as ComponentProps<typeof I18nProvider>,
      createElement(LessonReader, { place: { title: 'Lição' }, nextLessonUrl: '/lessons/next', nextLabel: 'Próxima lição', reviewable: true, quickReview }),
    ),
  )
}

function interlude(size: number) {
  return renderToStaticMarkup(
    createElement(
      I18nProvider,
      { locale: 'pt', messages: t } as ComponentProps<typeof I18nProvider>,
      createElement(QuickReviewInterlude, { invite: { userId: 'u1', dueToday: 5, first, back: '/lessons/next', size }, nextUrl: '/lessons/next', nextLabel: 'Próxima lição' }),
    ),
  )
}

describe('the quick review at the end of a lesson', () => {
  beforeEach(() => vi.stubGlobal('window', { localStorage: memory(), matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) }))
  afterEach(() => {
    vi.unstubAllGlobals()
    useGameStore.setState(initial, true)
  })

  it('offers the due cards with "play" and "skip"', () => {
    const html = interlude(3)
    expect(html).toContain('data-quick-review')
    expect(html).toContain('Revisar 3 cartões antes')
    expect(html).toContain('href="/lessons/lesson-due?exercise=ex-due&amp;relampago=3&amp;volta=%2Flessons%2Fnext"')
    expect(html).toContain('href="/lessons/next"')
    expect(html).toContain('Ou pule: Próxima lição')
  })

  it('says one card in the singular', () => {
    expect(interlude(1)).toContain('Revisar 1 cartão antes')
  })

  // Rendering only reads: the decision is written after the run is saved, in an effect.
  it('renders the end screen without deciding or writing anything', () => {
    const storage = memory()
    vi.stubGlobal('window', { localStorage: storage, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) })
    const html = closing({ userId: 'u1', dueToday: 5, first, back: '/lessons/next' })
    expect(html).not.toContain('data-quick-review')
    expect(html).toContain('href="/lessons/next"')
    expect(storage.getItem('quick-review:u1')).toBeNull()
  })

  it('stays away when nothing is due: the next lesson as always', () => {
    const html = closing(undefined)
    expect(html).not.toContain('data-quick-review')
    expect(html).toContain('href="/lessons/next"')
  })
})
