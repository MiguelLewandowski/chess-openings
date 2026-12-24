import { boardFromFen, type PieceType } from './fen'

const ROLE: Record<PieceType, string> = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' }

// The pieces of a static board as one HTML string: chessground's own <piece> element (cburnett
// set), one per piece, each on its square of the 8x8 grid of `.mini-pieces`. The squares are that
// element's background (globals.css), so a board weighs what its pieces weigh: the landing shows
// a dozen of them, and copies them to turn the shelf. Only fixed names and numbers go in the string.
export function miniBoardPiecesHtml(fen: string, orientation: 'white' | 'black'): string {
  let html = ''
  boardFromFen(fen).forEach((rank, r) =>
    rank.forEach((piece, f) => {
      if (!piece) return
      const [row, col] = orientation === 'black' ? [8 - r, 8 - f] : [r + 1, f + 1]
      html += `<piece class="${ROLE[piece.type]} ${piece.color === 'w' ? 'white' : 'black'}" style="grid-area:${row}/${col}"></piece>`
    }),
  )
  return html
}
