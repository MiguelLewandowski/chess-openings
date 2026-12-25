import { createElement, type ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { CheckedMove } from '@chess-openings/domain'
import { buttonClasses } from '@/components/ui'
import { I18nProvider } from '@/i18n/client'
import { messagesFor } from '@/i18n/messages'
import { MoveToConfirm } from '../GamesReading'

vi.mock('@/app/actions/repertoire.actions', () => ({ chooseBandAction: vi.fn(), climbAction: vi.fn(), keepAnswerAction: vi.fn(), openGapAction: vi.fn(), readGamesAction: vi.fn() }))

const t = messagesFor('en')

function drawn(checked: CheckedMove[]) {
  const moves = [{ color: 'black' as const, line: ['e4', 'e5', 'Nf3'], san: 'f6', times: 16, met: 16, checked }]
  const props: ComponentProps<typeof MoveToConfirm> = { step: { moves, at: 0 }, busy: false, error: null, onKeep: vi.fn(), onSkip: vi.fn() }
  const html = renderToStaticMarkup(createElement(I18nProvider, { locale: 'en', messages: t } as ComponentProps<typeof I18nProvider>, createElement(MoveToConfirm, props)))
  return { html, recommended: html.includes(buttonClasses({ size: 'lg' })) }
}

describe('a move found in the games', () => {
  it('is offered in green only when it was checked and holds', () => {
    const { html, recommended } = drawn([{ san: 'f6', loss: 0.2, reply: null }])
    expect(recommended).toBe(true)
    expect(html).toContain(t.repertoire.own.sound)
    expect(html).toContain('Keep 2...f6')
  })

  it('says what a bad one costs', () => {
    const { html, recommended } = drawn([{ san: 'f6', loss: 1.96, reply: 'Nxe5' }])
    expect(recommended).toBe(false)
    expect(html).toContain('It is about 2 pawns worse than the best move. The reply is 3.Nxe5.')
    expect(html).toContain('2...f6 anyway')
  })

  it('says when nobody checked it', () => {
    const { html, recommended } = drawn([])
    expect(recommended).toBe(false)
    expect(html).toContain(t.repertoire.own.unknown)
    expect(html).toContain('2...f6 anyway')
  })
})
