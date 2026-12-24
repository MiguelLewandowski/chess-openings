import { createElement, type ComponentProps } from 'react'
import { renderToReadableStream } from 'react-dom/server.edge'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider, useI18n } from '../client'
import { messagesFor } from '../messages'

// A page that forgot an area: the screen comes out whole, in its own language, and says so in the log.
const provider = (props: Partial<ComponentProps<typeof I18nProvider>>, child: React.ReactNode) =>
  createElement(I18nProvider, props as ComponentProps<typeof I18nProvider>, child)

function Reader() {
  const { t } = useI18n()
  return createElement('p', null, `${t.common.meta.title}|${t.settings.title}`)
}

async function html(element: React.ReactElement): Promise<string> {
  const stream = await renderToReadableStream(element)
  await stream.allReady
  return new Response(stream).text()
}

describe('a text the page does not carry', () => {
  afterEach(() => vi.restoreAllMocks())

  it('comes from the whole catalog, in the language of the page', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const es = messagesFor('es')
    const page = await html(provider({ locale: 'es', messages: { common: es.common } }, createElement(Reader)))
    expect(page).toContain(`${es.common.meta.title}|${es.settings.title}`)
    expect(log).toHaveBeenCalledWith(expect.stringContaining('"settings"'))
  })

  it('of a course in another language never comes from the interface around it', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const [pt, en] = [messagesFor('pt'), messagesFor('en')]
    const page = await html(
      provider({ locale: 'pt', messages: { common: pt.common, settings: pt.settings } }, provider({ locale: 'en', messages: { common: en.common } }, createElement(Reader))),
    )
    expect(page).toContain(`${en.common.meta.title}|${en.settings.title}`)
  })

  it('is not looked for when the page carries what it reads', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const pt = messagesFor('pt')
    const page = await html(provider({ locale: 'pt', messages: { common: pt.common } }, provider({ locale: 'pt', messages: { settings: pt.settings } }, createElement(Reader))))
    expect(page).toContain(pt.settings.title)
    expect(log).not.toHaveBeenCalled()
  })
})
