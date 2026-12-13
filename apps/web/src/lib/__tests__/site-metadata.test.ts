import { describe, expect, it } from 'vitest'
import { siteMetadata } from '../site-metadata'

describe('siteMetadata', () => {
  it('names the app Casa Philidor in the tab, the page template and the link preview', () => {
    expect(siteMetadata.title).toEqual({
      default: expect.stringMatching(/^Casa Philidor · /),
      template: '%s · Casa Philidor',
    })
    expect(siteMetadata.applicationName).toBe('Casa Philidor')
    expect(siteMetadata.openGraph?.siteName).toBe('Casa Philidor')
  })

  it('previews links with the Casa Philidor card from the brand kit (1200x630)', () => {
    expect(siteMetadata.openGraph?.images).toEqual([
      expect.objectContaining({ url: '/og-image.png', width: 1200, height: 630 }),
    ])
    expect(siteMetadata.twitter).toEqual(
      expect.objectContaining({ card: 'summary_large_image', images: ['/og-image.png'] }),
    )
  })

  it('no longer shows the old name anywhere', () => {
    expect(JSON.stringify(siteMetadata)).not.toMatch(/chess openings/i)
  })
})
