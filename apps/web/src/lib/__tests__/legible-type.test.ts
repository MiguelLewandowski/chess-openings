import { readdirSync, readFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

// The owner's rule (16/12/2026, "tem muita letra pequena e difícil de ver"): no readable text
// under 16 px, and small capitals (drawn at about the x-height) at 18 px or more. The real measure
// is the browser audit in docs/testes-e2e/2026-12-16-letra-legivel/medir-letra.cjs; this locks the
// classes that cause it, so a new text-[13px] or text-xs fails here before it reaches a screen.

const SRC = fileURLToPath(new URL('../..', import.meta.url))

// Allowed on purpose, each with its reason.
const ALLOWED: { file: string; token: string; why: string }[] = [
  // Counters in a badge (digits only): 13 px is the floor for them.
  { file: 'components/layout/AppShell.tsx', token: 'text-[13px]', why: 'badge counter' },
  // The compact style card is a thumbnail of the whole card, marked data-thumbnail.
  { file: 'components/chess/StyleCard.tsx', token: 'text-[8px]', why: 'card thumbnail' },
  { file: 'components/chess/StyleCard.tsx', token: 'text-[9px]', why: 'card thumbnail' },
]

const SMALL_CLASS = /(?<![\w-])(?:[\w-]+:)*text-(?:xs|sm|\[(\d+(?:\.\d+)?)px\])(?![\w-])/g
const SMALLCAPS_SIZE = /\bsmallcaps(?:-garamond)?\b[^"'`]*?\btext-(caption|\[(\d+(?:\.\d+)?)px\])/g

function smallTextClasses(source: string): string[] {
  const found: string[] = []
  for (const m of source.matchAll(SMALL_CLASS)) {
    const px = m[1] === undefined ? 0 : Number(m[1])
    if (m[0].includes('text-xs') || m[0].includes('text-sm') || px < 16) found.push(m[0].replace(/^(?:[\w-]+:)+/, ''))
  }
  return found
}

function smallSmallCaps(source: string): string[] {
  const found: string[] = []
  for (const m of source.matchAll(SMALLCAPS_SIZE)) {
    const px = m[1] === 'caption' ? 16 : Number(m[2])
    if (px < 18) found.push(m[0].slice(-24))
  }
  return found
}

// font-size (or the font shorthand) in px under 16 in a stylesheet, outside the board's coordinates.
function smallCssSizes(css: string): string[] {
  const found: string[] = []
  for (const line of css.split('\n')) {
    if (/coords/.test(line)) continue
    const m = /font(?:-size)?\s*:\s*(?:[^;]*?\s)?(\d+(?:\.\d+)?)px/.exec(line)
    if (m && Number(m[1]) < 16) found.push(line.trim())
  }
  return found
}

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return entry.name === '__tests__' ? [] : sources(path)
    return /\.tsx?$/.test(entry.name) ? [path] : []
  })
}

const posix = (path: string) => relative(SRC, path).split(sep).join('/')

describe('the detectors (golden cases)', () => {
  it('catch the small classes that were on the screens', () => {
    expect(smallTextClasses('<p className="text-[13px] text-ink-600">')).toEqual(['text-[13px]'])
    expect(smallTextClasses("cn('px-1 text-xs', a && 'sm:text-[15px]')")).toEqual(['text-xs', 'text-[15px]'])
    expect(smallTextClasses('text-sm font-semibold')).toEqual(['text-sm'])
    expect(smallTextClasses('text-caption text-[16px] text-[22px] text-ink-500 text-small-thing')).toEqual([])
  })

  it('catch small capitals under 18 px', () => {
    expect(smallSmallCaps('className="smallcaps px-2.5 text-[15px] text-brass-light"')).toHaveLength(1)
    expect(smallSmallCaps('className="smallcaps-garamond block text-caption"')).toHaveLength(1)
    expect(smallSmallCaps('className="smallcaps text-[20px]"')).toEqual([])
  })

  it('catch small font sizes in the stylesheet', () => {
    expect(smallCssSizes('  font: 700 11px/1 var(--font-body);\n  font-size: 9.5px;\n  font-size: 16px;')).toHaveLength(2)
    expect(smallCssSizes('.cg-wrap coords { font-size: clamp(9px, 1.6cqi, 12px); }')).toEqual([])
  })
})

describe('legible type across apps/web', () => {
  it('has no text class under 16 px outside the allowed list', () => {
    const offenders: string[] = []
    for (const file of sources(SRC)) {
      const rel = posix(file)
      for (const token of smallTextClasses(readFileSync(file, 'utf8'))) {
        if (!ALLOWED.some((a) => a.file === rel && a.token === token)) offenders.push(`${rel}: ${token}`)
      }
    }
    expect(offenders).toEqual([])
  })

  it('draws small capitals at 18 px or more', () => {
    const offenders: string[] = []
    for (const file of sources(SRC)) {
      const rel = posix(file)
      // The covers on the shelf keep their gilt lettering at 16 px (the cover is the design).
      if (rel === 'components/shelf/ShelfBook.tsx') continue
      for (const hit of smallSmallCaps(readFileSync(file, 'utf8'))) offenders.push(`${rel}: ${hit}`)
    }
    expect(offenders).toEqual([])
  })

  it('has no font size under 16 px in globals.css', () => {
    expect(smallCssSizes(readFileSync(join(SRC, 'app/globals.css'), 'utf8'))).toEqual([])
  })
})
