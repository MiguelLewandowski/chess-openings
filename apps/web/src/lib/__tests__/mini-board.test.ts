import { createElement, type ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { boardFromFen, type PieceType } from '@/lib/fen'
import { miniBoardSquaresHtml } from '@/lib/mini-board'

const ROLE: Record<PieceType, string> = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' }

// The squares as the MiniBoard used to render them, one React element per square and piece.
// The string version must give the browser exactly the same markup.
function reactSquares(fen: string, orientation: 'white' | 'black'): string {
  const ranks = boardFromFen(fen)
  const board = orientation === 'black' ? ranks.map((rank) => [...rank].reverse()).reverse() : ranks
  const cells: ReactElement[] = board.flatMap((rank, r) =>
    rank.map((piece, f) =>
      createElement(
        'div',
        { key: `${r}-${f}`, className: ['relative', (r + f) % 2 === 0 ? 'bg-(--board-light)' : 'bg-(--board-dark)'].join(' ') },
        piece &&
          createElement('span', {
            className: 'cg-wrap mini-piece',
            'aria-hidden': true,
            dangerouslySetInnerHTML: { __html: `<piece class="${ROLE[piece.type]} ${piece.color === 'w' ? 'white' : 'black'}"></piece>` },
          }),
      ),
    ),
  )
  return renderToStaticMarkup(createElement('div', null, cells)).slice('<div>'.length, -'</div>'.length)
}

const START = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'
const MIDDLEGAME = 'r2q1rk1/1p4bp/p1npb1p1/3Npp1n/2P1P3/3BBP2/PP1Q2PP/2KR2NR w - - 2 13'

describe('miniBoardSquaresHtml', () => {
  it.each([
    ['the starting position, from White', START, 'white'],
    ['the starting position, from Black', START, 'black'],
    ['a middlegame, from White', MIDDLEGAME, 'white'],
    ['a middlegame, from Black', MIDDLEGAME, 'black'],
    ['an empty board', '8/8/8/8/8/8/8/8 w - - 0 1', 'white'],
  ] as const)('matches the per-element markup: %s', (_name, fen, orientation) => {
    expect(miniBoardSquaresHtml(fen, orientation)).toBe(reactSquares(fen, orientation))
  })

  it('draws 64 squares and one piece per occupied square', () => {
    const html = miniBoardSquaresHtml(START, 'white')
    expect(html.match(/<div class="relative /g)).toHaveLength(64)
    expect(html.match(/<piece /g)).toHaveLength(32)
  })

  it('puts a8 at the top left from White and h1 there from Black', () => {
    const corner = 'r7/8/8/8/8/8/8/7K w - - 0 1'
    expect(miniBoardSquaresHtml(corner, 'white').startsWith('<div class="relative bg-(--board-light)"><span class="cg-wrap mini-piece" aria-hidden="true"><piece class="rook black">')).toBe(true)
    expect(miniBoardSquaresHtml(corner, 'black').startsWith('<div class="relative bg-(--board-light)"><span class="cg-wrap mini-piece" aria-hidden="true"><piece class="king white">')).toBe(true)
  })
})
