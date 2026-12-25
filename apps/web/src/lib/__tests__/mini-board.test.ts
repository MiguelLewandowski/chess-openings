import { describe, expect, it } from 'vitest'
import { miniBoardPiecesHtml } from '@/lib/mini-board'

const START = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'

// What the browser places: { 'row/column': 'piece' }.
function placed(fen: string, orientation: 'white' | 'black'): Record<string, string> {
  const pieces = [...miniBoardPiecesHtml(fen, orientation).matchAll(/<i data-piece="(\w\w)" style="grid-area:(\d\/\d)"><\/i>/g)]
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
    expect(placed(corner, 'white')).toEqual({ '1/1': 'br', '8/8': 'wk' })
    expect(placed(corner, 'black')).toEqual({ '1/1': 'wk', '8/8': 'br' })
  })

  it('keeps each piece on its own square: 1.e4 is the fifth column, fifth row', () => {
    expect(placed(START, 'white')['5/5']).toBe('wp')
    expect(placed(START, 'white')['7/5']).toBeUndefined()
    expect(placed(START, 'black')['4/4']).toBe('wp')
  })
})
