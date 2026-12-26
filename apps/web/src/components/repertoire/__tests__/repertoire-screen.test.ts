import { createElement, type ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { OfferedAnswer, RepertoireGapDetail, RepertoirePage } from '@chess-openings/domain'
import { I18nProvider } from '@/i18n/client'
import { messagesFor } from '@/i18n/messages'
import { RepertoireScreen } from '../RepertoireScreen'

vi.mock('@/app/actions/repertoire.actions', () => ({ chooseBandAction: vi.fn(), climbAction: vi.fn(), keepAnswerAction: vi.fn(), readGamesAction: vi.fn() }))

const t = messagesFor('en')
const d5: OfferedAnswer = { san: 'd5', share: 0.4, loss: 0, facts: [], taughtBy: null, setup: null, joins: null }

function drawn(answers: OfferedAnswer[], over: Partial<RepertoireGapDetail> = {}, band: RepertoirePage['band'] = 'FROM_1000') {
  const gap: RepertoireGapDetail = { line: ['d4'], moveNumber: 1, reach: 0.217, essential: true, games: 5000, volume: 'enough', answers, checked: [], ...over }
  const side = { ready: [1, 0, 0, 0, 0], essentialGaps: 1, started: false }
  const page: RepertoirePage = { band, bandSource: null, side: 'black', white: { ...side, color: 'white', gap: null }, black: { ...side, color: 'black', gap }, chosenToday: 0, readAt: '2026-12-25T00:00:00Z' }
  return renderToStaticMarkup(
    createElement(I18nProvider, { locale: 'en', messages: t } as ComponentProps<typeof I18nProvider>, createElement(RepertoireScreen, { initial: page, signedIn: true })),
  )
}

describe('a gap nobody checked an answer to', () => {
  it('sends the student to the board, with no empty list and no button that does nothing', () => {
    const html = drawn([])
    expect(html).toContain(t.repertoire.answers.none)
    expect(html).not.toContain('role="radiogroup"')
    expect(html).not.toContain(t.repertoire.keep.choose)
    expect(html).not.toContain(t.repertoire.own.play)
  })
})

describe('a gap with answers', () => {
  it('lists them, with the way to another move', () => {
    const html = drawn([d5])
    expect(html).toContain('role="radiogroup"')
    expect(html).toContain(t.repertoire.keep.choose)
    expect(html).toContain(t.repertoire.own.play)
    expect(html).not.toContain(t.repertoire.answers.none)
    expect(html).not.toContain(t.repertoire.answers.few)
  })

  it('says why there is no percentage', () => {
    expect(drawn([d5], { games: 300, volume: 'few' })).toContain(t.repertoire.answers.few)
  })
})

it('names the band in the numbers of both sites, and only of Lichess where nobody measured', () => {
  expect(drawn([d5])).toMatch(/Lichess 1000 to 1400<\/span><span[^>]*>Chess\.com ~500 to 950</)
  expect(drawn([d5], {}, 'UP_TO_1000')).toContain('Lichess up to 1000</span></span>')
})
