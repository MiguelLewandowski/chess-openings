import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { CookieTable } from '@/components/legal/CookieTable'
import { LEGAL_PAGES } from '@/i18n/legal-pages'
import { LOCALES } from '@/i18n/locales'
import { SITE_COOKIES } from '../site-cookies'

// The privacy page says which cookies the site writes. This reads the code and fails when one is
// missing there, so the page cannot fall behind.

const SRC = fileURLToPath(new URL('../..', import.meta.url))

const sources = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
  .filter((file) => /\.tsx?$/.test(file) && !file.includes('__tests__'))
  .map((file) => readFileSync(join(SRC, file), 'utf8'))

const matches = (pattern: RegExp) => sources.flatMap((source) => [...source.matchAll(pattern)].map((m) => m[1]))

// `export const THEME_COOKIE = 'theme'`: the only way a cookie is named in this code.
const declared = matches(/\b[A-Z_]*COOKIE\s*=\s*['"]([^'"]+)['"]/g)
// A name written in place would go around the constants, and around this test.
const inPlace = [
  ...matches(/document\.cookie\s*=\s*[`'"]([\w-]+)=/g),
  ...matches(/\bcookie\w*(?:\(\)\))?\.set\(\s*['"]([\w-]+)['"]/gi),
]

describe('SITE_COOKIES', () => {
  it('finds the cookies of the code', () => {
    expect(declared).toContain('session')
    expect(declared.length).toBeGreaterThan(5)
  })

  it('lists every cookie the code names, and no other', () => {
    expect(SITE_COOKIES.map((cookie) => cookie.name).sort()).toEqual([...new Set(declared)].sort())
  })

  it('has no cookie named outside a constant', () => {
    expect(inPlace).toEqual([])
  })

  it.each(LOCALES)('shows them all on the page, with use and duration, in %s', (locale) => {
    const t = LEGAL_PAGES[locale].privacy.cookies
    const html = renderToStaticMarkup(createElement(CookieTable, { t }))
    for (const cookie of SITE_COOKIES) expect(html).toContain(`>${cookie.name}<`)
    expect(html.match(/<tr/g)).toHaveLength(SITE_COOKIES.length + 1)
  })
})
