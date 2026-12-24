import { createElement } from 'react'
import { ImageResponse } from 'next/og'
import { describe, it, expect } from 'vitest'
import { annotatedBoardSvg } from '../annotated-board'
import { dataUri, ogPieces } from '../og-assets'

const SIZE = 200

async function rendered(fen: string): Promise<Buffer> {
  const board = annotatedBoardSvg({ fen, size: SIZE, label: 'x', coords: false, pieceArt: await ogPieces() })
  const image = new ImageResponse(createElement('img', { src: dataUri(board), width: SIZE, height: SIZE }), { width: SIZE, height: SIZE })
  return Buffer.from(await image.arrayBuffer())
}

// The renderer of next/og ignores images nested in an SVG (since the 16.3 line) without any error:
// the share cards came out with an empty board. Only the real renderer shows it.
describe('board of the share images', () => {
  it('comes out of the renderer with its pieces', async () => {
    const [empty, start] = await Promise.all([rendered('8/8/8/8/8/8/8/8 w - - 0 1'), rendered('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1')])

    expect(start.equals(empty)).toBe(false)
    expect(start.length).toBeGreaterThan(empty.length * 2)
  }, 30_000)
})
