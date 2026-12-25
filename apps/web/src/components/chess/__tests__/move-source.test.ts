import { createElement, type ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { I18nProvider } from '@/i18n/client'
import { messagesFor } from '@/i18n/messages'
import type { Locale } from '@/i18n/locales'
import { MoveSource } from '../MoveSource'

const render = (source: unknown, locale: Locale = 'pt') =>
  renderToStaticMarkup(createElement(I18nProvider, { locale, messages: messagesFor(locale) } as ComponentProps<typeof I18nProvider>, createElement(MoveSource, { source })))
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()

const VIDEO = { url: 'https://www.youtube.com/watch?v=aaaaaaaaaaa', start: 246 }

describe('MoveSource', () => {
  it('draws nothing for a move without a video, nor for one it cannot read', () => {
    for (const source of [undefined, null, {}, { url: 'javascript:alert(1)', start: 1 }]) expect(render(source)).toBe('')
  })

  it('is one line with the minute, in each language', () => {
    expect(text(render(VIDEO))).toBe('Ouça na aula, 4:06')
    expect(text(render(VIDEO, 'en'))).toBe('Hear it in the video, 4:06')
    expect(text(render(VIDEO, 'es'))).toBe('Escúchalo en la clase, 4:06')
  })

  it('carries the teacher’s sentence when there is one', () => {
    expect(render({ ...VIDEO, quote: 'O bispo mira h7.' })).toContain('<q class="ls-quote" lang="pt">O bispo mira h7.</q>')
  })

  it('asks nothing of another site before the tap', () => {
    const html = render({ ...VIDEO, quote: 'O bispo mira h7.' })
    expect(html).toContain('<button')
    expect(html).not.toMatch(/iframe|<img|youtube|https?:\/\/(?!www\.w3\.org)/)
  })

  it('opens a site without a player of ours in another tab', () => {
    const html = render({ url: 'https://video.exemplo.com/watch?v=abc', start: 246 })
    expect(html).toMatch(/<a [^>]*href="https:\/\/video\.exemplo\.com\/watch\?v=abc" target="_blank" rel="noopener"/)
    expect(text(html)).toBe('Ouça na aula, 4:06 (abre em outra aba)')
  })
})
