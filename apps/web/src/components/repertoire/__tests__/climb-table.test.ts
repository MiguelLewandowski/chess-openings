import { createElement, type ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import type { RepertoireClimb } from '@chess-openings/domain'
import { I18nProvider } from '@/i18n/client'
import { messagesFor } from '@/i18n/messages'
import { ClimbTable } from '../ClimbTable'

const t = messagesFor('en')
const climb: RepertoireClimb = {
  from: 'FROM_1000',
  band: 'FROM_1400',
  became: [{ color: 'white', line: ['d4', 'c5'], reach: { UP_TO_1000: 0, FROM_1000: 0.02, FROM_1400: 0.04, FROM_1800: 0.05 } }],
}
const html = renderToStaticMarkup(createElement(I18nProvider, { locale: 'en', messages: t } as ComponentProps<typeof I18nProvider>, createElement(ClimbTable, { climb })))

it('says how often the position comes up against each band', () => {
  const cells = [...html.matchAll(/<td[^>]*>([^<]*)</g)].map(([, text]) => text)
  expect(cells).toEqual(['rare', '1 in 50', '1 in 25', '1 in 20'])
  expect(html).toContain('1...c5')
  expect(html).toContain('With White, after 1.d4')
})

it('shows the student which column is theirs', () => {
  expect(html).toMatch(/1400 to 1800<small[^>]*>you are here/)
  expect(html.match(/you are here/g)).toHaveLength(1)
})
