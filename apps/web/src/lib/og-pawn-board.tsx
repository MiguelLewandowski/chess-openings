import type { ReactElement } from 'react'
import type { Notebook } from '@chess-openings/domain'
import { PieceDrawing, type EngravedKind, type EngravedSide } from '@/components/ui/EngravedPiece'
import { BOARD_RANKS, BoardDrawing, FRAME } from '@/components/ui/PrintedBoard'
import { dataUri } from './og-assets'

// The board of the pawns for an image drawn on the server: the page's own component, with the
// light palette written in (an <img> does not read the stylesheet). A test holds the two together.
export const PAWN_BOARD_PALETTE: Record<string, string> = {
  '--engrave-sheet': '#FFFCF4',
  '--engrave-hatch': '#8F7F66',
  '--engrave-lit': 'rgba(240,205,90,.62)',
  '--engrave-white': '#FFFCF4',
  '--engrave-white-edge': '#1F1A14',
  '--engrave-white-line': '#1F1A14',
  '--engrave-black': '#1F1A14',
  '--engrave-black-edge': '#1F1A14',
  '--engrave-black-light': '#FFFCF4',
  '--color-ink-900': '#1F1A14',
  '--color-ink-600': '#594D3F',
  '--color-ink-300': '#B6A383',
}

export interface BoardImage {
  src: string
  width: number
  height: number
}

/** The largest board of this notebook that fits the box, as the source of an <img>. */
export async function pawnBoardImage(notebook: Pick<Notebook, 'pawns' | 'side'>, box: { width: number; height: number }, largest: number): Promise<BoardImage> {
  const files = notebook.pawns.length
  const square = Math.min(largest, Math.floor((box.width - 2 * FRAME) / files), Math.floor((box.height - 2 * FRAME) / BOARD_RANKS))
  const width = files * square + 2 * FRAME
  const height = BOARD_RANKS * square + 2 * FRAME
  const src = await draw(
    <BoardDrawing id="b" files={notebook.pawns.map((pawn) => ({ key: pawn.lessonId, rank: pawn.rank, lit: null }))} side={notebook.side} square={square} />,
    width,
    height,
  )
  return { src, width, height }
}

/** One engraved piece, large, as the source of an <img>. */
export function pieceImage(kind: EngravedKind, side: EngravedSide, size: number): Promise<string> {
  return draw(
    <svg viewBox="0 0 48 48">
      <PieceDrawing kind={kind} side={side} size={size} clip="p" />
    </svg>,
    size,
    size,
  )
}

async function draw(drawing: ReactElement, width: number, height: number): Promise<string> {
  // Next refuses a static import of react-dom/server inside the app directory.
  const { renderToStaticMarkup } = await import('react-dom/server')
  return dataUri(
    renderToStaticMarkup(drawing)
      .replace('<svg ', `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" `)
      .replace(/var\((--[\w-]+)\)/g, (_, name: string) => PAWN_BOARD_PALETTE[name] ?? '#1F1A14'),
  )
}
