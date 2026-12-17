import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const css = readFileSync(join(__dirname, '../../app/globals.css'), 'utf8')

// The block of a top-level at-rule or rule that starts at `start`, braces balanced.
function blockAt(source: string, start: number): string {
  const open = source.indexOf('{', start)
  let depth = 0
  for (let i = open; i < source.length; i++) {
    if (source[i] === '{') depth++
    if (source[i] === '}' && --depth === 0) return source.slice(start, i + 1)
  }
  return source.slice(start)
}

function customVariant(name: string): string {
  const start = css.indexOf(`@custom-variant ${name} {`)
  return start < 0 ? '' : blockAt(css, start)
}

// The reader picks System, Light or Dark (lib/theme-preference). The server writes the choice on
// <html data-theme>; with System there is no attribute and the operating system decides.
describe('globals.css theme', () => {
  it('has no colour rule that only listens to the system, outside the two theme variants', () => {
    const outside = css.replace(customVariant('dark'), '').replace(customVariant('light'), '')
    expect(outside).not.toMatch(/prefers-color-scheme/)
  })

  it('turns dark on the choice, or on the system when the reader did not pick light', () => {
    const dark = customVariant('dark')
    expect(dark).toContain('[data-theme=dark]')
    expect(dark).toMatch(/@media \(prefers-color-scheme: dark\)[\s\S]*:not\(\[data-theme=light\]\)/)
  })

  it('turns light on the choice, or on the system when the reader did not pick dark', () => {
    const light = customVariant('light')
    expect(light).toContain('[data-theme=light]')
    expect(light).toMatch(/@media not \(prefers-color-scheme: dark\)[\s\S]*:not\(\[data-theme=dark\]\)/)
  })

  it('switches the native colour scheme (scrollbars, fields) with the palette', () => {
    expect(css).toMatch(/:root \{\s*color-scheme: light;/)
    expect(css).toMatch(/:root \{\s*@variant dark \{\s*color-scheme: dark;/)
  })
})
