import { createElement, type ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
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

function memory() {
  useGameStore.getState().setupExercise(ChessWrapper.STARTING_FEN, demoLine(t.home.demo.comments), { mode: 'practice' })
  return renderToStaticMarkup(
    createElement(
      I18nProvider,
      { locale: 'pt', messages: t } as ComponentProps<typeof I18nProvider>,
      createElement(LessonReader, { place: { title: 'Abertura do Bispo' }, nextLessonUrl: '/x', nextLabel: 'x', reviewable: true }),
    ),
  )
}

describe('the page from memory', () => {
  afterEach(() => useGameStore.setState(initial, true))

  it('has the name once, the hint in the foot and the line folded under "Ver mais"', () => {
    const html = memory()
    expect(html.split('>Abertura do Bispo<').length - 1).toBe(1)
    expect(html.slice(html.indexOf('data-lesson-actions'))).toContain(t.chess.coach.hintPiece)
    const fold = html.slice(html.indexOf('<details data-lesson-more')).split('</details>')[0]
    expect(fold).toContain(`aria-label="${t.lesson.reader.line}"`)
  })
})
