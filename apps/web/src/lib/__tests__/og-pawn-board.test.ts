import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { LessonPawn, Notebook } from '@chess-openings/domain'
import { describe, expect, it } from 'vitest'
import { PAWN_BOARD_PALETTE, pawnBoardImage, pieceImage } from '../og-pawn-board'

const pawn = (order: number, rank: number) => ({ lessonId: `l${order}`, order, rank }) as LessonPawn
const notebook = (ranks: number[]) => ({ side: 'white', pawns: ranks.map((rank, i) => pawn(i + 1, rank)) }) as Pick<Notebook, 'pawns' | 'side'>
const drawing = (src: string) => Buffer.from(src.split(',')[1], 'base64').toString('utf8')

describe('the board of the pawns as an image', () => {
  it('has the light colours of the stylesheet', () => {
    const css = readFileSync(join(process.cwd(), 'src', 'app', 'globals.css'), 'utf8')
    for (const [name, value] of Object.entries(PAWN_BOARD_PALETTE)) {
      // The first time a token is written is the light theme.
      expect(css.match(new RegExp(`${name}:\\s*([^;]+);`))?.[1], name).toBe(value)
    }
  })

  it('leaves no variable of the stylesheet in the drawing', async () => {
    const { src } = await pawnBoardImage(notebook([8, 5, 2]), { width: 852, height: 460 }, 64)
    expect(drawing(src)).not.toContain('var(')
    expect(drawing(await pieceImage('queen', 'black', 270))).not.toContain('var(')
  })

  it('fits the box, and a short course does not get giant squares', async () => {
    const long = await pawnBoardImage(notebook(Array(40).fill(2)), { width: 852, height: 460 }, 64)
    expect(long.width).toBeLessThanOrEqual(852)
    const short = await pawnBoardImage(notebook([2, 2, 2]), { width: 852, height: 460 }, 64)
    expect(short.width).toBe(3 * 64 + 10)
    expect(short.height).toBeLessThanOrEqual(460)
  })
})
