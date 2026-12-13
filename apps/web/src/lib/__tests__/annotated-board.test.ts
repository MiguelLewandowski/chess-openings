import { describe, it, expect } from 'vitest'
import { annotatedBoardSvg } from '../annotated-board'

const FRENCH = 'rnbqkbnr/ppp2ppp/4p3/3pP3/3P4/8/PPP2PPP/RNBQKBNR b KQkq - 0 3'
const svg = annotatedBoardSvg({
  fen: FRENCH,
  size: 520,
  label: 'Depois de 1.e4 e6 2.d4 d5 3.e5',
  played: { from: 'c8', to: 'd7' },
  course: { from: 'c7', to: 'c5' },
  pieceHref: (color, role) => `/pieces/cburnett/${color}${role}.svg`,
})

describe('annotatedBoardSvg', () => {
  it('draws 64 squares and every piece of the position, from White\'s side like a book diagram', () => {
    expect(svg.match(/<rect [^>]*class="sq"/g)).toHaveLength(64)
    expect(svg.match(/<image /g)).toHaveLength(32)
    // The black bishop on c8: file c (third column), rank 8 (top row).
    expect(svg).toContain('href="/pieces/cburnett/bbishop.svg" x="132.6" y="2.6"')
  })

  it('marks the player\'s move with a dashed red arrow and the course\'s with a solid green one', () => {
    const arrows = svg.match(/<g class="arrow-(played|course)"[\s\S]*?<\/g>/g) ?? []
    expect(arrows).toHaveLength(2)
    expect(arrows[0]).toContain('stroke-dasharray')
    expect(arrows[1]).not.toContain('stroke-dasharray')
    expect(svg).toContain('role="img"')
    expect(svg).toContain('aria-label="Depois de 1.e4 e6 2.d4 d5 3.e5"')
  })
})
