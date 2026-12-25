import type { ExerciseMove } from '@/store/GameStore'
import type { Drawing } from './board/drawing'
import type { Square } from './board/squares'
import { toBoardShapes } from './board-shapes'
import { findSquareMentions } from './comment-squares'

// The square a lesson's promise is about: the first one it names. The page circles it in the
// sentence and on the board.
export function promisedSquare(promise: string): { square: string; start: number; end: number } | null {
  const mention = findSquareMentions(promise).find(({ kind }) => kind === 'square')
  return mention ? { square: mention.squares[0], start: mention.start, end: mention.end } : null
}

// What the final position shows: that square circled and, when the author drew one, the arrow that
// reaches it from a piece still standing there.
export function promiseShapes(line: ExerciseMove[], promise: string): Drawing[] {
  const promised = promisedSquare(promise)
  const last = line[line.length - 1]
  if (!promised || !last) return []
  const standing = occupiedSquares(last.fen)
  const arrow = line
    .toReversed()
    .flatMap((move) => toBoardShapes(move.visualMarkers))
    .find(({ from, to }) => to === promised.square && standing.has(from))
  return [{ from: promised.square as Square, ink: 'red' }, ...(arrow ? [{ ...arrow, ink: 'green' as const }] : [])]
}

function occupiedSquares(fen: string): Set<string> {
  const squares = new Set<string>()
  fen.split(' ')[0].split('/').forEach((row, index) => {
    let file = 0
    for (const char of row) {
      if (/\d/.test(char)) file += Number(char)
      else squares.add(`${'abcdefgh'[file++]}${8 - index}`)
    }
  })
  return squares
}
