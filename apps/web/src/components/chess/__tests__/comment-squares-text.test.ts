import { createElement, type ComponentProps, type ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it } from 'vitest'
import { allMentions, useCommentSquares } from '@/store/CommentSquaresStore'
import { I18nProvider } from '@/i18n/client'
import { messagesFor } from '@/i18n/messages'
import { GlossaryText } from '../GlossaryText'

const render = (element: ReactElement) =>
  renderToStaticMarkup(
    createElement(I18nProvider, { locale: 'pt', messages: messagesFor('pt') } as ComponentProps<typeof I18nProvider>, element),
  )

describe('GlossaryText on the board', () => {
  it('marks the cited squares and moves, keeping the words as they are', () => {
    const html = render(
      createElement(GlossaryText, { text: 'Nada muda no plano: o cavalo vai a f3, reforça o d4 e vigia e5.', language: 'pt', onBoard: true }),
    )
    expect(html.match(/data-square="(\w+)"/g)).toEqual(['data-square="f3"', 'data-square="d4"', 'data-square="e5"'])
    expect(html.replace(/<[^>]+>/g, '')).toBe('Nada muda no plano: o cavalo vai a f3, reforça o d4 e vigia e5.')
  })

  it('marks nothing outside a board comment (a glossary card, a title)', () => {
    const html = render(createElement(GlossaryText, { text: 'O peão de e4.', language: 'pt' }))
    expect(html).not.toContain('data-square')
  })
})

describe('CommentSquaresStore', () => {
  beforeEach(() => useCommentSquares.setState({ sources: {}, focused: null }))

  it('keeps the squares of each text on screen until it leaves', () => {
    const { show, hide } = useCommentSquares.getState()
    show('a', [{ kind: 'square', squares: ['e4'] }])
    show('b', [{ kind: 'square', squares: ['d5'] }])
    expect(allMentions(useCommentSquares.getState().sources).flatMap((m) => m.squares)).toEqual(['e4', 'd5'])
    hide('a')
    expect(allMentions(useCommentSquares.getState().sources).flatMap((m) => m.squares)).toEqual(['d5'])
  })

  it('drops the pointed square when its text leaves, and only its own text can release it', () => {
    const { show, hide, focus, blur } = useCommentSquares.getState()
    show('a', [{ kind: 'square', squares: ['e4'] }])
    focus('a', ['e4'])
    blur('b')
    expect(useCommentSquares.getState().focused).toEqual({ source: 'a', squares: ['e4'] })
    hide('a')
    expect(useCommentSquares.getState().focused).toBeNull()
  })
})
