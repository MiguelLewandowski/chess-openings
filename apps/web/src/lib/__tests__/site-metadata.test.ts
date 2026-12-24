import { describe, expect, it } from 'vitest'
import { siteMetadata } from '../site-metadata'
import { messagesFor } from '@/i18n/messages'

const pt = siteMetadata({ locale: 'pt', pathname: '/', meta: messagesFor('pt').common.meta })
const en = siteMetadata({ locale: 'en', pathname: '/diagnostico', meta: messagesFor('en').common.meta })
const es = siteMetadata({ locale: 'es', pathname: '/', meta: messagesFor('es').common.meta })

describe('siteMetadata', () => {
  it('names the app Casa Philidor in the tab, the page template and the link preview, in every language', () => {
    for (const metadata of [pt, en, es]) {
      expect(metadata.title).toEqual({
        default: expect.stringMatching(/^Casa Philidor · /),
        template: '%s · Casa Philidor',
      })
      expect(metadata.applicationName).toBe('Casa Philidor')
      expect(metadata.openGraph?.siteName).toBe('Casa Philidor')
    }
  })

  it('writes the title, the description and the preview locale in the language of the page', () => {
    expect(en.title).toEqual(expect.objectContaining({ default: 'Casa Philidor · Chess openings that stick' }))
    expect(en.description).toMatch(/comes back on the day/)
    expect(JSON.stringify([pt, en, es])).not.toMatch(/SM-2|spaced|espaçada|espaciada/)
    expect(en.openGraph).toEqual(expect.objectContaining({ locale: 'en_US', description: en.description }))
    expect(es.openGraph).toEqual(expect.objectContaining({ locale: 'es_LA' }))
    expect(pt.openGraph).toEqual(expect.objectContaining({ locale: 'pt_BR' }))
  })

  it('points to the same page in the other languages, Portuguese without prefix', () => {
    expect(en.alternates).toEqual({
      canonical: '/en/diagnostico',
      languages: { 'pt-BR': '/diagnostico', en: '/en/diagnostico', 'es-419': '/es/diagnostico', 'x-default': '/diagnostico' },
    })
    expect(pt.alternates?.canonical).toBe('/')
    expect(es.alternates?.canonical).toBe('/es')
  })

  it('previews links with the picture of the landing, in the language of the page (1200x630)', () => {
    expect(pt.openGraph?.images).toEqual([
      expect.objectContaining({ url: '/imagem', width: 1200, height: 630 }),
    ])
    expect(pt.twitter).toEqual(
      expect.objectContaining({ card: 'summary_large_image', images: ['/imagem'] }),
    )
    expect(en.twitter).toEqual(expect.objectContaining({ images: ['/en/imagem'] }))
  })

  // The old brand, as a name: the English tagline says "chess openings" in plain words.
  it('no longer shows the old name anywhere', () => {
    expect(JSON.stringify([pt, en, es])).not.toMatch(/Chess Openings|chess-openings/)
  })
})
