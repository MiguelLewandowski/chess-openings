import { createElement, type ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { readRating } from '@chess-openings/domain'
import { I18nProvider } from '@/i18n/client'
import { messagesFor } from '@/i18n/messages'
import { BandForm } from '../GamesReading'

vi.mock('@/app/actions/repertoire.actions', () => ({ chooseBandAction: vi.fn(), climbAction: vi.fn(), keepAnswerAction: vi.fn(), openGapAction: vi.fn(), readGamesAction: vi.fn() }))

const t = messagesFor('en')
const { ask, unsure } = t.repertoire.games.band

function drawn(chesscom: number) {
  const rating = readRating(Array.from({ length: 20 }, () => ({ speed: 'blitz' as const, playerRating: chesscom })), 'chesscom', null)
  const props: ComponentProps<typeof BandForm> = { rating, busy: false, onChoose: vi.fn(), back: null }
  return renderToStaticMarkup(createElement(I18nProvider, { locale: 'en', messages: t } as ComponentProps<typeof I18nProvider>, createElement(BandForm, props)))
}

describe('the band read from Chess.com games', () => {
  it('is a guess only under what was measured', () => {
    expect(drawn(400)).toContain(unsure)
  })

  it.each([900, 3000, 3431])('is not a guess at %i', (rating) => {
    expect(drawn(rating)).toContain(ask)
    expect(drawn(rating)).not.toContain(unsure)
  })
})
