import type { DrawShape } from 'chessground/draw'
import type { Key } from 'chessground/types'
import type { MoveSummary } from '@chess-openings/domain'
import { ChessWrapper } from './chess'

const BRUSH_BY_CODE: Record<string, string> = { G: 'green', R: 'red', B: 'blue', Y: 'yellow' }

function brush(code: string): string {
  return BRUSH_BY_CODE[code.toUpperCase()] ?? 'green'
}

// Converts Lichess PGN annotations into Chessground shapes.
// Arrows are 5 chars (color + from + to, e.g. "Gc4f7") or 4 chars (from + to).
// Circles are 3 chars (color + square) or 2 chars (square); default brush is green.
export function toBoardShapes(markers: MoveSummary['visualMarkers']): DrawShape[] {
  if (!markers) return []
  const shapes: DrawShape[] = []

  for (const arrow of markers.arrows ?? []) {
    if (arrow.length === 5) {
      shapes.push({ orig: arrow.slice(1, 3) as Key, dest: arrow.slice(3, 5) as Key, brush: brush(arrow[0]) })
    } else if (arrow.length === 4) {
      shapes.push({ orig: arrow.slice(0, 2) as Key, dest: arrow.slice(2, 4) as Key, brush: 'green' })
    }
  }

  for (const circle of markers.circles ?? []) {
    if (circle.length === 3) {
      shapes.push({ orig: circle.slice(1, 3) as Key, brush: brush(circle[0]) })
    } else if (circle.length === 2) {
      shapes.push({ orig: circle.slice(0, 2) as Key, brush: 'green' })
    }
  }

  return shapes
}

// While the student follows the arrow of the move to play, an author's arrow that is itself a
// possible move would read as another one to play. Threats, plans and circles stay.
export function withoutPlayableArrows(shapes: DrawShape[], fen: string): DrawShape[] {
  const legal = ChessWrapper.getLegalMovesMap(fen)
  return shapes.filter(({ orig, dest }) => !dest || !legal.get(orig)?.includes(dest))
}

// Practice hint: level 1 marks the piece that moves, level 2 draws the whole move. Yellow keeps
// it apart from the lesson's own (green/red/blue) annotations.
export function hintShapes(fen: string, san: string | undefined, level: 0 | 1 | 2): DrawShape[] {
  if (level === 0 || !san) return []
  const move = ChessWrapper.playMove(fen, san)?.moveDetails
  if (!move) return []
  const from = move.from as Key
  return level === 1 ? [{ orig: from, brush: 'yellow' }] : [{ orig: from, dest: move.to as Key, brush: 'yellow' }]
}

// The arrow of a move to play, in the green of "go".
export function moveArrow(fen: string, san: string): DrawShape[] {
  return hintShapes(fen, san, 2).map((shape) => ({ ...shape, brush: 'green' }))
}

// The author's drawings the sentence on the page is about: a square it names, an arrow to a square
// it names, along a file it names or, when it speaks of a diagonal, across one.
export function citedShapes(markers: MoveSummary['visualMarkers'], sentence: string): DrawShape[] {
  const file = (letter: string) => new RegExp(`\\b(?:coluna|columna) ${letter}\\b|\\b${letter}-file\\b`, 'i').test(sentence)
  return toBoardShapes(markers).filter(({ orig, dest }) => {
    if (!dest) return sentence.includes(orig)
    if (sentence.includes(dest)) return true
    if (orig[0] === dest[0]) return file(orig[0])
    return orig[1] !== dest[1] && /diagonal/i.test(sentence)
  })
}
