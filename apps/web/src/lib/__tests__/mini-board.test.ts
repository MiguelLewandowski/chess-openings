import { describe, expect, it } from 'vitest'
import { miniBoardPiecesHtml } from '@/lib/mini-board'

const START = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'

// What the browser places: { 'row/column': 'role color' }.
function placed(fen: string, orientation: 'white' | 'black'): Record<string, string> {
  const pieces = [...miniBoardPiecesHtml(fen, orientation).matchAll(/<piece class="([a-z ]+)" style="grid-area:(\d\/\d)"><\/piece>/g)]
  return Object.fromEntries(pieces.map(([, piece, area]) => [area, piece]))
}

describe('miniBoardPiecesHtml', () => {
  it('writes one element per piece and none per square', () => {
    const html = miniBoardPiecesHtml(START, 'white')
    expect(html.match(/<\w+/g)).toHaveLength(32)
    expect(Object.keys(placed(START, 'white'))).toHaveLength(32)
    expect(miniBoardPiecesHtml('8/8/8/8/8/8/8/8 w - - 0 1', 'white')).toBe('')
  })

  it('puts a8 at the top left from White, and h1 there from Black', () => {
    const corner = 'r7/8/8/8/8/8/8/7K w - - 0 1'
    expect(placed(corner, 'white')).toEqual({ '1/1': 'rook black', '8/8': 'king white' })
    expect(placed(corner, 'black')).toEqual({ '1/1': 'king white', '8/8': 'rook black' })
  })

  it('keeps each piece on its own square: 1.e4 is the fifth column, fifth row', () => {
    expect(placed(START, 'white')['5/5']).toBe('pawn white')
    expect(placed(START, 'white')['7/5']).toBeUndefined()
    expect(placed(START, 'black')['4/4']).toBe('pawn white')
  })
})
