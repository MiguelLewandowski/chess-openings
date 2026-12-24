import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// The letters and numbers of the board must fall inside their own square at any width. chessground
// pushes them by fixed pixels (24 px to the right, 20 px up), which on a phone put the "a" under
// the b-file. The real measure is the browser check in
// docs/testes-e2e/2026-12-23-tabuleiro-letras-e-destaques/medir-tabuleiro.cjs; this resolves the
// stylesheets' rules for the coordinates and does the same sum, so the defect fails here first.

const globals = readFileSync(join(__dirname, '../../app/globals.css'), 'utf8')
const base = readFileSync(join(__dirname, '../../../node_modules/chessground/assets/chessground.base.css'), 'utf8')

// The declarations `selector` ends up with, the later rule winning (they all weigh the same).
function declarations(css: string, selector: string): Record<string, string> {
  const found: Record<string, string> = {}
  const rules = css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)
  for (const [, selectors, body] of rules) {
    if (!selectors.split(',').some((s) => s.trim() === selector)) continue
    for (const declaration of body.split(';')) {
      const at = declaration.indexOf(':')
      if (at > 0) found[declaration.slice(0, at).trim()] = declaration.slice(at + 1).trim()
    }
  }
  return found
}

function px(value: string | undefined, whole: number): number {
  if (!value || value === 'none' || value === 'auto') return 0
  return value.endsWith('%') ? (parseFloat(value) / 100) * whole : parseFloat(value)
}

// Where the box of the i-th letter (from the left) and of the i-th number (from the top) starts,
// in squares: a whole number equal to i when the box is exactly its square.
function boxStarts(css: string, square: number): { files: number[]; ranks: number[] } {
  const board = square * 8
  const all = declarations(css, '.cg-wrap coords')
  const files = { ...all, ...declarations(css, '.cg-wrap coords.files') }
  const ranks = { ...all, ...declarations(css, '.cg-wrap coords.ranks') }
  const shift = /translateY\((\d+)%\)/.exec(declarations(css, '.cg-wrap coords.ranks coord').transform ?? '')
  const indexes = Array.from({ length: 8 }, (_, i) => i)
  return {
    files: indexes.map((i) => (px(files.left, board) + i * square) / square),
    ranks: indexes.map((i) => (px(ranks.top, board) + i * square + (shift ? (Number(shift[1]) / 100) * square : 0)) / square),
  }
}

const SQUARES = [29, 38, 42.5, 43.5, 48, 64, 73, 93]
const own = [0, 1, 2, 3, 4, 5, 6, 7]

describe('the checker (golden case)', () => {
  it('flags chessground alone: on a phone the letters sit half a square to the right', () => {
    expect(boxStarts(base, 43.5).files[0]).toBeCloseTo(0.55, 2)
    expect(boxStarts(base, 29).ranks[0]).not.toBeCloseTo(0, 1)
  })
})

describe('the coordinates of the board', () => {
  it.each(SQUARES)('fall on their own square of %d px', (square) => {
    const { files, ranks } = boxStarts(`${base}\n${globals}`, square)
    expect(files).toEqual(own)
    expect(ranks).toEqual(own)
  })

  it('give each letter and number exactly one square, whatever the width of the glyph', () => {
    expect(declarations(globals, '.cg-wrap coords coord').flex).toBe('0 0 12.5%')
  })

  it('sit inside the board, not under its bottom edge', () => {
    const files = declarations(`${base}\n${globals}`, '.cg-wrap coords.files')
    expect(parseFloat(files.bottom)).toBeGreaterThanOrEqual(0)
  })
})

describe('the strip left when the board is rounded to whole pixels', () => {
  it('is split evenly around the board and shows the frame, not a light paper', () => {
    const container = declarations(globals, '.cg-wrap cg-container')
    expect(container).toMatchObject({ inset: '0', margin: 'auto' })
    expect(readFileSync(join(__dirname, '../../components/chess/Board.tsx'), 'utf8')).not.toMatch(/bg-surface/)
  })
})
