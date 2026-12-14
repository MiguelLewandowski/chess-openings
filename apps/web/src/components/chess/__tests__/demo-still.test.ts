import { createElement, type ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { I18nProvider } from '@/i18n/client'
import { messagesFor } from '@/i18n/messages'
import DemoLesson from '../DemoLesson'
import DemoSection, { DemoStill } from '../DemoSection'

const t = messagesFor('pt')
const actions = createElement('a', { href: '/register' }, 'Criar conta')

const render = (node: Parameters<typeof renderToStaticMarkup>[0]) =>
  renderToStaticMarkup(createElement(I18nProvider, { locale: 'pt', messages: t } as ComponentProps<typeof I18nProvider>, node))

// The landing shows DemoStill until the board comes near the screen, then swaps in DemoLesson.
// The swap must not change a pixel: DemoLesson's first frame (no store set up yet, so the
// coach's waiting card) is exactly DemoStill.
describe('DemoStill', () => {
  it.each([
    ['with a caption', 'Abertura do Bispo, como na lição.'],
    ['without a caption', undefined],
  ])('is the markup of DemoLesson at rest, %s', (_name, caption) => {
    const live = render(createElement(DemoLesson, { actions, caption }))
    const still = render(createElement(DemoStill, { actions, caption }))
    expect(still).toBe(live)
    expect(still).toContain('aria-busy="true"')
  })

  it('is what the server sends for the demo section', () => {
    const html = render(createElement(DemoSection, { intro: createElement('h2', null, 'Demo'), actions, caption: 'Legenda' }))
    expect(html).toContain(render(createElement(DemoStill, { actions, caption: 'Legenda' })))
    expect(html).toContain('id="demo"')
  })
})
