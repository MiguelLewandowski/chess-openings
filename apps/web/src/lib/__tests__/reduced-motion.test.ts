import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// Who asks the system for less movement keeps the answer (the colour) and loses the movement. It
// was the other way round: the ring and the glow vanished and the pieces kept sliding. The real
// measure is docs/testes-e2e/2026-12-23-tabuleiro-letras-e-destaques/provar-lance.cjs.

const read = (path: string) => readFileSync(join(__dirname, '../..', path), 'utf8')
const css = read('app/globals.css')

// The bodies of the `@media (prefers-reduced-motion: reduce)` blocks, joined.
function reducedRules(source: string): string {
  return source
    .split('@media (prefers-reduced-motion: reduce) {')
    .slice(1)
    .map((rest) => {
      let depth = 1
      for (let i = 0; i < rest.length; i++) {
        if (rest[i] === '{') depth++
        if (rest[i] === '}' && --depth === 0) return rest.slice(0, i)
      }
      return rest
    })
    .join('\n')
}

describe('reduced motion', () => {
  it('keeps the ring around the board as a still colour, long enough to be seen', () => {
    const ring = /\.board-flash \{([^}]*)\}/.exec(reducedRules(css))?.[1] ?? ''
    expect(ring).not.toMatch(/opacity: 0/)
    expect(Number(/(\d+)ms/.exec(ring)?.[1])).toBeGreaterThanOrEqual(300)
  })

  it('keeps the warm flash of "Certo!", which does not move', () => {
    expect(reducedRules(css)).not.toMatch(/habit-glow/)
    // A class that reduced motion switches off would take the flash with it.
    expect(read('components/chess/LessonReader.tsx')).not.toMatch(/habit-pop habit-glow/)
  })

  it('puts the pieces on their square without sliding', () => {
    const still = reducedRules(read('components/chess/board/chess-board.css'))
    expect(still).toMatch(/\.board-piece \{ transition: none; \}/)
    expect(still).toMatch(/\.board-taken \{ animation: none; \}/)
  })
})
