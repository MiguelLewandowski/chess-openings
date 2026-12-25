import { createElement, type ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '@/i18n/client'
import { messagesFor } from '@/i18n/messages'
import type { DueReview } from '@/lib/api-client'
import { useGameStore } from '@/store/GameStore'
import LessonReader, { type QuickReviewInvite } from '../LessonReader'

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

function closing(quickReview: QuickReviewInvite | undefined, { attemptId = 'run-1', ...more }: { attemptId?: string } & Partial<ComponentProps<typeof LessonReader>> = {}) {
  useGameStore.setState({
    step: 'recall',
    status: 'completed',
    todo: [],
    attemptId,
    completion: { quality: 5, xpEarned: 15, intervalDays: 1, nextReview: '2026-12-18T12:00:00.000Z', pawn: null },
    completionStatus: 'saved',
  })
  return renderToStaticMarkup(
    createElement(
      I18nProvider,
      { locale: 'pt', messages: t } as ComponentProps<typeof I18nProvider>,
      createElement(LessonReader, { place: { title: 'Lição' }, nextLessonUrl: '/lessons/next', nextLabel: 'Próxima lição', reviewable: true, hasPawn: true, playHref: '/jogar', quickReview, ...more }),
    ),
  )
}

describe('the quick review at the end of a lesson', () => {
  beforeEach(() => vi.stubGlobal('window', { localStorage: memory(), matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) }))
  afterEach(() => {
    vi.unstubAllGlobals()
    useGameStore.setState(initial, true)
  })

  const offer = { userId: 'u1', dueToday: 5, first, back: '/lessons/next' }

  // Rendering only reads: the decision is written after the run is saved, in an effect.
  it('renders the end screen without deciding or writing anything', () => {
    const storage = memory()
    vi.stubGlobal('window', { localStorage: storage, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) })
    const html = closing(offer)
    expect(html).not.toContain('data-quick-review')
    expect(html).toContain('href="/lessons/next"')
    expect(storage.getItem('quick-review:u1')).toBeNull()
  })

  it('leaves one thing to press and one invitation at most', () => {
    const html = closing(undefined)
    expect(html.split('data-go=')).toHaveLength(2)
    expect(html.split('data-invite=')).toHaveLength(2)
    expect(html).toContain('data-invite="play"')
    expect(html).toContain('href="/jogar"')
  })

  it('gives way, with every other invitation, to the rest of a paid course', () => {
    const html = closing(undefined, { offer: createElement('a', { href: '/curso' }, 'Ver o curso') })
    expect(html).toContain('Ver o curso')
    expect(html).not.toContain('href="/lessons/next"')
    expect(html).not.toContain('data-invite=')
  })

  it('never says a position seen for the first time was remembered', () => {
    expect(closing(undefined)).toContain(t.chess.result.verdict.fromMemory)
    const html = closing(undefined, { applied: true })
    expect(html).toContain(t.play.close.applied.fromMemory)
    expect(html).not.toContain(t.chess.result.verdict.fromMemory)
  })

  it('names the mate and says why, in a lesson of the rules too', () => {
    const line = [{ id: 'm1', parentId: null, san: 'Ra8#', fen: 'R5k1/5ppp/8/8/8/8/8/6K1 b - - 1 1', isOpponentResponse: false, coachInsights: { comment: 'Xeque-mate! Os próprios peões pretos prendem o rei.' } }]
    useGameStore.setState({ exerciseMoves: line as never })
    for (const hasPawn of [true, false]) {
      const html = closing(undefined, { hasPawn, reviewable: hasPawn })
      expect(html).toContain(t.play.close.mate)
      expect(html).toContain('Os próprios peões pretos prendem o rei.')
      expect(html).not.toContain(t.chess.result.verdict.fromMemory)
    }
  })

  it('puts what got away first, without a second green button', () => {
    const moves = ['e4', 'e5', 'Nf3'].map((san, i) => ({ id: `m${i}`, parentId: i ? `m${i - 1}` : null, san, fen: `8/8/8/8/8/8/8/8 ${i % 2 ? 'w' : 'b'} - - 0 ${i > 0 ? 2 : 1}`, isOpponentResponse: i === 1 }))
    useGameStore.setState({ exerciseMoves: moves as never, missed: [{ move: 1, played: 'd4' }, { move: 2, played: 'd3' }] as never })
    const html = closing(undefined)
    expect(html).toContain('Treinar os 2 lances de novo')
    expect(html).toContain('1.e4, 2.Cf3')
    expect(html.split('data-go=')).toHaveLength(2)
  })

  it('stays away when nothing is due: the next lesson as always', () => {
    const html = closing(undefined)
    expect(html).not.toContain('data-quick-review')
    expect(html).toContain('href="/lessons/next"')
  })
})
