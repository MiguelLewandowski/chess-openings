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

  it('marks the player\'s move with a dashed dark arrow and the course\'s with a solid green one', () => {
    const arrows = svg.match(/<g class="arrow-(played|course)"[\s\S]*?<\/g>/g) ?? []
    expect(arrows).toHaveLength(2)
    expect(arrows[0]).toContain('stroke-dasharray')
    expect(arrows[1]).not.toContain('stroke-dasharray')
    expect(svg).toContain('role="img"')
    expect(svg).toContain('aria-label="Depois de 1.e4 e6 2.d4 d5 3.e5"')
  })

  // Audit 14/12: the style card of a position where Black is to move showed White at the bottom.
  it('turns the board for Black, pieces and arrows alike', () => {
    const black = annotatedBoardSvg({
      fen: FRENCH,
      size: 520,
      label: 'x',
      course: { from: 'c7', to: 'c5' },
      pieceHref: (color, role) => `/pieces/cburnett/${color}${role}.svg`,
      orientation: 'black',
    })
    // The black bishop on c8 is now in the sixth column of the bottom row.
    expect(black).toContain('href="/pieces/cburnett/bbishop.svg" x="327.6" y="457.6"')
    // The white king on e1 sits on the top row, fourth column.
    expect(black).toContain('href="/pieces/cburnett/wking.svg" x="197.6" y="2.6"')
    // The arrow c7-c5 starts low and points up the board.
    const path = black.match(/<g class="arrow-course"[^>]*><path d="M([\d.]+) ([\d.]+) Q[\d. ]+ ([\d.]+) ([\d.]+)"/)
    expect(path).not.toBeNull()
    expect(Number(path![2])).toBeGreaterThan(Number(path![4]))
    expect(Number(path![1])).toBeGreaterThan(260)
    // Files read h to a along the bottom edge.
    expect(black.indexOf('>h</text>')).toBeLessThan(black.indexOf('>a</text>'))
  })
})
