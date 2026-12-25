import type { MoveSummary } from '@chess-openings/domain'
import type { Drawing, Ink } from './board/drawing'
import type { Square } from './board/squares'
import { ChessWrapper } from './chess'

const INK_BY_CODE: Record<string, Ink> = { G: 'green', R: 'red', B: 'blue', Y: 'yellow' }

function inkOf(code: string): Ink {
  return INK_BY_CODE[code.toUpperCase()] ?? 'green'
}

// Converts Lichess PGN annotations into the board's drawings.
// Arrows are 5 chars (color + from + to, e.g. "Gc4f7") or 4 chars (from + to).
// Circles are 3 chars (color + square) or 2 chars (square); default ink is green.
export function toBoardShapes(markers: MoveSummary['visualMarkers']): Drawing[] {
  if (!markers) return []
  const shapes: Drawing[] = []

  for (const arrow of markers.arrows ?? []) {
    if (arrow.length === 5) {
      shapes.push({ from: arrow.slice(1, 3) as Square, to: arrow.slice(3, 5) as Square, ink: inkOf(arrow[0]) })
    } else if (arrow.length === 4) {
      shapes.push({ from: arrow.slice(0, 2) as Square, to: arrow.slice(2, 4) as Square, ink: 'green' })
    }
  }

  for (const circle of markers.circles ?? []) {
    if (circle.length === 3) {
      shapes.push({ from: circle.slice(1, 3) as Square, ink: inkOf(circle[0]) })
    } else if (circle.length === 2) {
      shapes.push({ from: circle.slice(0, 2) as Square, ink: 'green' })
    }
  }

  return shapes
}

// While the student follows the arrow of the move to play, an author's arrow that is itself a
// possible move would read as another one to play. Threats, plans and circles stay.
export function withoutPlayableArrows(shapes: Drawing[], fen: string): Drawing[] {
  const legal = ChessWrapper.getLegalMovesMap(fen)
  return shapes.filter(({ from, to }) => !to || !legal.get(from)?.includes(to))
}

// Practice hint: level 1 marks the piece that moves, level 2 draws the whole move. Yellow keeps
// it apart from the lesson's own (green/red/blue) annotations.
export function hintShapes(fen: string, san: string | undefined, level: 0 | 1 | 2): Drawing[] {
  if (level === 0 || !san) return []
  const move = ChessWrapper.playMove(fen, san)?.moveDetails
  if (!move) return []
  return [{ from: move.from, ...(level === 2 && { to: move.to }), ink: 'yellow' }]
}

// The arrow of a move to play, in the green of "go".
export function moveArrow(fen: string, san: string): Drawing[] {
  return hintShapes(fen, san, 2).map((shape) => ({ ...shape, ink: 'green' }))
}

// The author's drawings the sentence on the page is about: a square it names, an arrow to a square
// it names, along a file it names or, when it speaks of a diagonal, across one.
export function citedShapes(markers: MoveSummary['visualMarkers'], sentence: string): Drawing[] {
  const file = (letter: string) => new RegExp(`\\b(?:coluna|columna) ${letter}\\b|\\b${letter}-file\\b`, 'i').test(sentence)
  return toBoardShapes(markers).filter(({ from, to }) => {
    if (!to) return sentence.includes(from)
    if (sentence.includes(to)) return true
    if (from[0] === to[0]) return file(from[0])
    return from[1] !== to[1] && /diagonal/i.test(sentence)
  })
}
