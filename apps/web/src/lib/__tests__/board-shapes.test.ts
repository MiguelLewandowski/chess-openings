import { describe, expect, it } from 'vitest'
import { citedShapes, hintShapes, moveArrow, planArrows, toBoardShapes, withoutPlayableArrows } from '@/lib/board-shapes'

describe('toBoardShapes', () => {
  it('returns no shapes when there are no markers', () => {
    expect(toBoardShapes(null)).toEqual([])
    expect(toBoardShapes({})).toEqual([])
  })

  it('parses a colored arrow (5 chars)', () => {
    expect(toBoardShapes({ arrows: ['Gc4f7'] })).toEqual([{ from: 'c4', to: 'f7', ink: 'green' }])
    expect(toBoardShapes({ arrows: ['Rc4f7'] })).toEqual([{ from: 'c4', to: 'f7', ink: 'red' }])
  })

  it('parses a plain arrow (4 chars) as green', () => {
    expect(toBoardShapes({ arrows: ['c4f7'] })).toEqual([{ from: 'c4', to: 'f7', ink: 'green' }])
  })

  it('parses colored and plain circles', () => {
    expect(toBoardShapes({ circles: ['Bd4'] })).toEqual([{ from: 'd4', ink: 'blue' }])
    expect(toBoardShapes({ circles: ['d4'] })).toEqual([{ from: 'd4', ink: 'green' }])
  })

  it('falls back to green for an unknown color code', () => {
    expect(toBoardShapes({ arrows: ['Xc4f7'] })).toEqual([{ from: 'c4', to: 'f7', ink: 'green' }])
  })
})

describe('planArrows', () => {
  const step = (way: string) => ({ from: way.slice(0, 2), to: way.slice(2) })
  const aside = (...ways: string[]) => planArrows(ways.map(step)).map((arrow) => arrow.aside)

  it('numbers the moves in order', () => {
    expect(planArrows([step('g1f3'), step('d2d4')])).toEqual([
      { from: 'g1', to: 'f3', ink: 'green', mark: '1', aside: false },
      { from: 'd2', to: 'd4', ink: 'green', mark: '2', aside: false },
    ])
  })

  it('sets apart only the arrows that share a stretch of the same line', () => {
    expect(aside('e1g1', 'f1e1', 'd2d4')).toEqual([true, true, false])
    expect(aside('d1b3', 'b3f7')).toEqual([false, false])
    expect(aside('e2e3', 'e3e4')).toEqual([false, false])
    expect(aside('a1a4', 'b1b4')).toEqual([false, false])
  })
})

describe('hintShapes', () => {
  const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

  it('should draw nothing without a hint or a move', () => {
    expect(hintShapes(start, 'e4', 0)).toEqual([])
    expect(hintShapes(start, undefined, 2)).toEqual([])
  })

  it('should mark only the piece at level 1', () => {
    expect(hintShapes(start, 'Nf3', 1)).toEqual([{ from: 'g1', ink: 'yellow' }])
  })

  it('should draw the whole move at level 2', () => {
    expect(hintShapes(start, 'Nf3', 2)).toEqual([{ from: 'g1', to: 'f3', ink: 'yellow' }])
  })

  it('should draw nothing for a move that is not legal in the position', () => {
    expect(hintShapes(start, 'Nf6', 2)).toEqual([])
  })
})

describe('moveArrow', () => {
  it('is the move to play, in the green of "go"', () => {
    expect(moveArrow('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 'Nf3')).toEqual([{ from: 'g1', to: 'f3', ink: 'green' }])
  })
})

// The board draws only what the sentence on the page is about.
describe('citedShapes', () => {
  const markers = { arrows: ['Gd3h7', 'Gh1h8', 'Rc6d4'], circles: ['Rh7', 'Ye5'] }
  const drawn = (sentence: string) => citedShapes(markers, sentence).map(({ from, to }) => from + (to ?? ''))

  it('keeps the square and the arrow to a square the sentence names', () => {
    expect(drawn('O bispo mira h7.')).toEqual(['d3h7', 'h7'])
    expect(drawn('O cavalo ataca o d4 e olha para e5.')).toEqual(['c6d4', 'e5'])
  })

  it('keeps the arrow along the file it names, in the three languages', () => {
    for (const sentence of ['A coluna h se abre.', 'Se abre la columna h.', 'The h-file opens.']) expect(drawn(sentence)).toEqual(['h1h8'])
    expect(drawn('A coluna d se abre.')).toEqual([])
  })

  it('keeps the arrows across a diagonal when it speaks of one', () => {
    expect(drawn('O bispo segue na mesma diagonal.')).toEqual(['d3h7', 'c6d4'])
  })

  it('draws nothing for a sentence about none of them', () => {
    expect(drawn('As pretas querem o centro.')).toEqual([])
    expect(citedShapes(null, 'O bispo mira h7.')).toEqual([])
  })
})

describe('withoutPlayableArrows', () => {
  // French, Advance, after 5...Bd7 6.Bb5: ...Nxe5 is possible, ...Bxb5 only once the
  // knight on c6 leaves.
  const fen = 'r2qkbnr/pp1b1ppp/2n1p3/1BppP3/3P4/2P2N2/PP3PPP/RNBQK2R b KQkq - 4 6'

  it('drops an arrow the student could play instead of the one to follow', () => {
    expect(withoutPlayableArrows(toBoardShapes({ arrows: ['Gc6e5', 'Gd7b5'] }), fen)).toEqual(toBoardShapes({ arrows: ['Gd7b5'] }))
  })

  it('keeps threats, plans that are not a move yet, and circles', () => {
    const shapes = toBoardShapes({ arrows: ['Rb5c6'], circles: ['Yd7'] })
    expect(withoutPlayableArrows(shapes, fen)).toEqual(shapes)
  })
})
