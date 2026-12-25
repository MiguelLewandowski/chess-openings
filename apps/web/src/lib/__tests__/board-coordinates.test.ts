import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// The letters and numbers of the board must fall inside their own square at any width. On a phone
// the "a" once stood under the b-file. The real measure is the browser check in
// docs/testes-e2e/2026-12-23-tabuleiro-letras-e-destaques/medir-tabuleiro.cjs; this resolves the
// stylesheet's rules for the coordinates and does the same sum, so the defect fails here first.

const board = readFileSync(join(__dirname, '../../components/chess/board/chess-board.css'), 'utf8')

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
  const side = square * 8
  const both = declarations(css, '.board-names')
  const files = { ...both, ...declarations(css, '.board-files') }
  const ranks = { ...both, ...declarations(css, '.board-ranks') }
  const box = px(/(\S+)$/.exec(declarations(css, '.board-names span').flex ?? '')?.[1], side)
  const indexes = Array.from({ length: 8 }, (_, i) => i)
  return {
    files: indexes.map((i) => (px(files.left, side) + i * box) / square),
    // From the bottom of the board, as tall as `height`.
    ranks: indexes.map((i) => (side - px(ranks.bottom, side) - px(ranks.height, side) + i * box) / square),
  }
}

const SQUARES = [29, 38, 42.5, 43.5, 48, 64, 73, 93]
const own = [0, 1, 2, 3, 4, 5, 6, 7]

describe('the checker (golden case)', () => {
  it('flags letters pushed by fixed pixels: on a phone they sit half a square to the right', () => {
    const pushed = '.board-names { left: 24px; bottom: 20px } .board-ranks { height: 100% } .board-names span { flex: 0 0 12.5% }'
    expect(boxStarts(pushed, 43.5).files[0]).toBeCloseTo(0.55, 2)
    expect(boxStarts(pushed, 29).ranks[0]).not.toBeCloseTo(0, 1)
  })
})

describe('the coordinates of the board', () => {
  it.each(SQUARES)('fall on their own square of %d px', (square) => {
    const { files, ranks } = boxStarts(board, square)
    expect(files).toEqual(own)
    expect(ranks).toEqual(own)
  })

  it('sit inside the board, not under its bottom edge', () => {
    expect(parseFloat(declarations(board, '.board-names').bottom)).toBeGreaterThanOrEqual(0)
  })
})

describe('the strip left when the board is rounded to whole pixels', () => {
  it('is split evenly around the board and shows the frame, not a light paper', () => {
    expect(declarations(board, '.board')['place-items']).toBe('center')
    expect(declarations(board, '.board').background).toBeUndefined()
    expect(readFileSync(join(__dirname, '../../components/chess/Board.tsx'), 'utf8')).not.toMatch(/bg-surface/)
  })
})
