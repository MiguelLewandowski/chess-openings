import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const APP = path.join(__dirname, '..', '..', 'app')

function pagesIn(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) return pagesIn(full)
    return entry.name === 'page.tsx' ? [full] : []
  })
}

function loadingAbove(page: string): string | null {
  for (let dir = path.dirname(page); dir.startsWith(APP); dir = path.dirname(dir)) {
    if (existsSync(path.join(dir, 'loading.tsx'))) return path.relative(APP, dir)
  }
  return null
}

// A loading.tsx makes the page stream. A redirect() decided after that reaches the browser as a
// client navigation in the middle of the first render: React error #310, and the visitor sees "This
// page couldn't load". The screens behind the login are out: their guard is the group's layout.
describe('public pages that redirect', () => {
  const redirecting = pagesIn(APP).filter((page) => !page.includes('(app)') && /\bredirect\(/.test(readFileSync(page, 'utf8')))

  it('finds the pages this rule is about', () => {
    expect(redirecting.length).toBeGreaterThan(1)
  })

  it.each(redirecting.map((page) => [path.relative(APP, page), page]))('%s has no loading screen', (_name, page) => {
    expect(loadingAbove(page)).toBeNull()
  })
})
