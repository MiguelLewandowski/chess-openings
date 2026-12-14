import { boardFromFen, type PieceType } from './fen'

const ROLE: Record<PieceType, string> = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' }

// The 64 squares of a static board as one HTML string: each square a grid cell, each piece
// chessground's own <piece> element (cburnett set) inside a `.cg-wrap.mini-piece`. The landing
// shows about 18 of these boards; as React elements they were ~2,000 nodes for React to
// serialize, send and hydrate, all for markup that never changes. As a string the browser gets
// the same DOM, and React sees one node per board. Only fixed class names go in the string.
export function miniBoardSquaresHtml(fen: string, orientation: 'white' | 'black'): string {
  const ranks = boardFromFen(fen)
  const board = orientation === 'black' ? ranks.map((rank) => [...rank].reverse()).reverse() : ranks
  let html = ''
  board.forEach((rank, r) =>
    rank.forEach((piece, f) => {
      const square = (r + f) % 2 === 0 ? 'bg-(--board-light)' : 'bg-(--board-dark)'
      const content = piece
        ? `<span class="cg-wrap mini-piece" aria-hidden="true"><piece class="${ROLE[piece.type]} ${piece.color === 'w' ? 'white' : 'black'}"></piece></span>`
        : ''
      html += `<div class="relative ${square}">${content}</div>`
    }),
  )
  return html
}
