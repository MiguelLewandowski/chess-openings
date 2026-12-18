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
const HEADING = '<h2>Abertura do Bispo</h2>'

function demonstration(compactPhone?: boolean) {
  useGameStore.getState().setupExercise(ChessWrapper.STARTING_FEN, demoLine(t.home.demo.comments), { mode: 'watch' })
  useGameStore.getState().playNextMove()
  return renderToStaticMarkup(
    createElement(
      I18nProvider,
      { locale: 'pt', messages: t } as ComponentProps<typeof I18nProvider>,
      createElement(LessonReader, {
        heading: createElement('h2', null, 'Abertura do Bispo'),
        nextLessonUrl: '/x',
        nextLabel: 'x',
        reviewable: true,
        compactPhone,
      }),
    ),
  )
}

describe('the lesson page on a phone, compact (the landing)', () => {
  afterEach(() => useGameStore.setState(initial, true))

  it('keeps the lesson page as it is by default: the name row and "Ver mais" with the line', () => {
    const html = demonstration()
    expect(html.split(HEADING).length - 1).toBe(2)
    expect(html).toMatch(/<details data-lesson-more="true" class="group mt-5 border-t border-paper-edge pt-3">/)
    expect(html).toContain(`aria-label="${t.lesson.reader.line}"`)
  })

  it('stops at the comment on a phone, keeping the line and "play from here" beside the board', () => {
    const html = demonstration(true)
    expect(html.split(HEADING).length - 1).toBe(1)
    // The line and "play from here" live in "Ver mais", which the compact phone page leaves out.
    const fold = html.slice(html.indexOf('<details data-lesson-more'), html.indexOf('</details>'))
    expect(fold).toMatch(/^<details data-lesson-more="true" class="[^"]*hidden @4xl:block"/)
    expect(fold).toContain(`aria-label="${t.lesson.reader.line}"`)
    expect(fold).toMatch(/<a [^>]*href="\/play\?/)
  })
})
