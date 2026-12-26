import { describe, expect, it } from 'vitest'
import { arrowCore, arrowOutline, setAside, toggleDrawing, toPoints, type Drawing } from '../drawing'
import { centreOf } from '../squares'

const distance = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y)

describe('the arrow', () => {
  it('leaves room for one that comes the other way along the same squares', () => {
    const [castle] = setAside(centreOf('e1', 'white'), centreOf('g1', 'white'))
    const [rook] = setAside(centreOf('f1', 'white'), centreOf('e1', 'white'))
    expect(Math.abs(castle.y - rook.y)).toBeCloseTo(0.4)
  })

  it('ends in the centre of its square and leaves its own piece in view', () => {
    const from = centreOf('e2', 'white')
    const to = centreOf('e4', 'white')
    const outline = arrowOutline(from, to)
    expect(outline.reduce((tip, p) => (p.y < tip.y ? p : tip))).toEqual(to)
    for (const point of outline) expect(distance(point, from)).toBeGreaterThan(0.29)
  })

  it('has the same shape in every direction', () => {
    const lengths = (from: 'b1' | 'e2', to: 'c3' | 'g3') => {
      const outline = arrowOutline(centreOf(from, 'white'), centreOf(to, 'black'))
      return outline.map((p, i) => distance(p, outline[(i + 1) % outline.length]))
    }
    // The head and the width of the shaft; only its length depends on the squares.
    const [a, b] = [lengths('b1', 'c3'), lengths('e2', 'g3')]
    for (const side of [1, 2, 3, 4, 6]) expect(a[side]).toBeCloseTo(b[side], 6)
  })

  it('turns with the board', () => {
    const white = arrowOutline(centreOf('g1', 'white'), centreOf('f3', 'white'))
    const black = arrowOutline(centreOf('g1', 'black'), centreOf('f3', 'black'))
    white.forEach((p, i) => {
      expect(black[i].x).toBeCloseTo(8 - p.x, 6)
      expect(black[i].y).toBeCloseTo(8 - p.y, 6)
    })
  })

  it('is nothing between a square and itself', () => {
    expect(arrowOutline({ x: 1, y: 1 }, { x: 1, y: 1 })).toEqual([])
  })

  it('is written short, for the page that brings it', () => {
    expect(toPoints([{ x: 1.23456, y: 2 }, { x: 3.5, y: 0.1 + 0.2 }])).toBe('1.235,2 3.5,0.3')
  })
})

describe('the drawings of the student', () => {
  const arrow: Drawing = { from: 'e2', to: 'e4', ink: 'green' }

  it('come, go when drawn again and change ink', () => {
    expect(toggleDrawing([], arrow)).toEqual([arrow])
    expect(toggleDrawing([arrow], { ...arrow })).toEqual([])
    expect(toggleDrawing([arrow], { ...arrow, ink: 'red' })).toEqual([{ ...arrow, ink: 'red' }])
  })

  it('do not confuse a circle with an arrow from the same square', () => {
    const circle: Drawing = { from: 'e2', ink: 'green' }
    expect(toggleDrawing([arrow], circle)).toEqual([arrow, circle])
  })
})

describe('the line along the middle of an arrow', () => {
  it('runs inside the shaft, from the edge of the piece to the neck', () => {
    expect(arrowCore({ x: 0.5, y: 0.5 }, { x: 3.5, y: 0.5 })).toEqual([{ x: 0.8, y: 0.5 }, { x: 3.04, y: 0.5 }])
  })

  it('is nothing when the arrow has no length', () => {
    expect(arrowCore({ x: 1, y: 1 }, { x: 1, y: 1 })).toEqual([])
  })
})
