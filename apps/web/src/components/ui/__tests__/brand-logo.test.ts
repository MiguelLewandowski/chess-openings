import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import manifest from '@/app/manifest'
import { BrandLogo } from '../BrandLogo'
import { BrandSymbol } from '../BrandSymbol'
import { SYMBOL_PATH, SYMBOL_SMALL_PATH } from '../brand-paths'

const webRoot = join(__dirname, '..', '..', '..', '..')

describe('the Porta-livro logo', () => {
  it('draws the seal and the name in one ink that follows the theme: ink on paper, cream on walnut', () => {
    const paper = renderToStaticMarkup(createElement(BrandLogo))
    const wood = renderToStaticMarkup(createElement(BrandLogo, { tone: 'wood' }))
    expect(paper).toContain('aria-label="Casa Philidor"')
    expect(paper).toContain(SYMBOL_PATH)
    expect(paper).toContain('fill-ink-900')
    expect(wood).toContain('fill-on-wood')
    // the old CP monogram had a green C
    expect(paper + wood).not.toMatch(/fill-brand|fill-brass-light/)
  })

  it('uses the small cut (bigger book) where the seal is tiny, and hides it from screen readers when decorative', () => {
    const tiny = renderToStaticMarkup(createElement(BrandSymbol, { label: '', small: true }))
    expect(tiny).toContain(SYMBOL_SMALL_PATH)
    expect(tiny).toContain('aria-hidden="true"')
    expect(tiny).not.toContain('role="img"')
    expect(renderToStaticMarkup(createElement(BrandSymbol))).toContain(SYMBOL_PATH)
  })

  it('serves the small cut as the tab icon, in ink on light tabs and cream on dark tabs', () => {
    const icon = readFileSync(join(webRoot, 'src', 'app', 'icon.svg'), 'utf8')
    expect(icon).toContain(SYMBOL_SMALL_PATH)
    expect(icon).toMatch(/prefers-color-scheme:dark\)\{path\{fill:#F3E7D0/)
  })

  it('offers the home-screen icons as maskable too (the seal sits inside the safe circle)', () => {
    const icons = manifest().icons ?? []
    expect(icons.filter((i) => i.purpose === 'maskable').map((i) => i.sizes)).toEqual(['192x192', '512x512'])
  })
})
