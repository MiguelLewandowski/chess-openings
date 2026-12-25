import { boardFromFen } from './fen'

// The pieces of a static board as one HTML string: one element per piece (components/chess/board/
// pieces.css draws it), each on its square of the 8x8 grid of `.mini-pieces`. The squares are that
// element's background (globals.css), so a board weighs what its pieces weigh: the landing shows
// a dozen of them, and copies them to turn the shelf. Only fixed names and numbers go in the string.
export function miniBoardPiecesHtml(fen: string, orientation: 'white' | 'black'): string {
  let html = ''
  boardFromFen(fen).forEach((rank, r) =>
    rank.forEach((piece, f) => {
      if (!piece) return
      const [row, col] = orientation === 'black' ? [8 - r, 8 - f] : [r + 1, f + 1]
      html += `<i data-piece="${piece.color}${piece.type}" style="grid-area:${row}/${col}"></i>`
    }),
  )
  return html
}
