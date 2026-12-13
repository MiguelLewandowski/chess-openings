import { boardFromFen, type PieceType } from './fen'

// The diagram of the diagnosis, as a chess book prints it: White at the bottom, the square the
// player's piece leaves tinted, a dashed red arrow for the player's move and a green one for
// the course's. A plain SVG string, so the page and the share image (next/og) draw the same.

const ROLE: Record<PieceType, string> = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' }

export const BOARD_COLORS = {
  light: '#ecdcbc',
  dark: '#b98b5b',
  coordOnLight: '#9c7046',
  coordOnDark: '#f3e6cc',
  loss: '#a8402e',
  course: '#0f8460',
}

export interface AnnotatedBoard {
  fen: string
  size: number
  label: string
  // Without them (no course to compare with) the diagram is just the position.
  played?: { from: string; to: string }
  course?: { from: string; to: string }
  pieceHref: (color: 'w' | 'b', role: string) => string
  coordFont?: string
  // The share image has no font for text inside an SVG: it leaves the coordinates out.
  coords?: boolean
}

const round = (n: number) => Math.round(n * 10) / 10

function center(square: string, s: number): [number, number] {
  const file = square.charCodeAt(0) - 97
  const rank = Number(square[1])
  return [file * s + s / 2, (8 - rank) * s + s / 2]
}

// A pen stroke: a slight bow and an open head of two strokes.
function handArrow(from: string, to: string, s: number, opts: { color: string; width: number; bow: number; dashed: boolean; cls: string }) {
  const [x1, y1] = center(from, s)
  const [x2, y2] = center(to, s)
  const ang = Math.atan2(y2 - y1, x2 - x1)
  const len = Math.hypot(x2 - x1, y2 - y1)
  const bow = opts.bow * len
  const sx = x1 + Math.cos(ang) * s * 0.28
  const sy = y1 + Math.sin(ang) * s * 0.28
  const ex = x2 - Math.cos(ang) * s * 0.12
  const ey = y2 - Math.sin(ang) * s * 0.12
  const mx = (sx + ex) / 2 + Math.cos(ang + Math.PI / 2) * bow
  const my = (sy + ey) / 2 + Math.sin(ang + Math.PI / 2) * bow
  const end = Math.atan2(ey - my, ex - mx)
  const head = s * 0.34
  const h1 = [ex - Math.cos(end - 0.5) * head, ey - Math.sin(end - 0.5) * head]
  const h2 = [ex - Math.cos(end + 0.42) * head * 0.92, ey - Math.sin(end + 0.42) * head * 0.92]
  const dash = opts.dashed ? ` stroke-dasharray="${round(opts.width * 2.2)} ${round(opts.width * 1.6)}"` : ''
  return (
    `<g class="${opts.cls}" fill="none" stroke="${opts.color}" stroke-linecap="round" stroke-linejoin="round" opacity="0.95">` +
    `<path d="M${round(sx)} ${round(sy)} Q${round(mx)} ${round(my)} ${round(ex)} ${round(ey)}" stroke-width="${round(opts.width)}"${dash}/>` +
    `<path d="M${round(h1[0])} ${round(h1[1])} L${round(ex)} ${round(ey)} L${round(h2[0])} ${round(h2[1])}" stroke-width="${round(opts.width * 1.05)}"/></g>`
  )
}

export function annotatedBoardSvg(board: AnnotatedBoard): string {
  const { size } = board
  const s = size / 8
  const c = BOARD_COLORS
  const font = board.coordFont ?? 'monospace'
  const coord = round(size / 46)
  let out = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-label="${board.label}">`

  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      out += `<rect class="sq" x="${round(f * s)}" y="${round(r * s)}" width="${round(s)}" height="${round(s)}" fill="${(r + f) % 2 === 0 ? c.light : c.dark}"/>`
    }
  }
  if (board.played) {
    const [hx, hy] = center(board.played.from, s)
    out += `<rect x="${round(hx - s / 2)}" y="${round(hy - s / 2)}" width="${round(s)}" height="${round(s)}" fill="${c.loss}" opacity="0.22"/>`
  }

  for (let i = 0; board.coords !== false && i < 8; i++) {
    out += `<text x="${round(i * s + s - 4)}" y="${round(size - 5)}" text-anchor="end" font-family="${font}" font-size="${coord}" fill="${i % 2 === 0 ? c.coordOnDark : c.coordOnLight}">${'abcdefgh'[i]}</text>`
    out += `<text x="4" y="${round(i * s + coord + 2)}" font-family="${font}" font-size="${coord}" fill="${i % 2 === 0 ? c.coordOnLight : c.coordOnDark}">${8 - i}</text>`
  }

  const pad = s * 0.04
  boardFromFen(board.fen).forEach((rank, r) =>
    rank.forEach((piece, f) => {
      if (!piece) return
      out += `<image href="${board.pieceHref(piece.color, ROLE[piece.type])}" x="${round(f * s + pad)}" y="${round(r * s + pad)}" width="${round(s - 2 * pad)}" height="${round(s - 2 * pad)}"/>`
    }),
  )

  if (board.played) {
    out += handArrow(board.played.from, board.played.to, s, { color: c.loss, width: size / 70, bow: -0.18, dashed: true, cls: 'arrow-played' })
  }
  if (board.course) {
    out += handArrow(board.course.from, board.course.to, s, { color: c.course, width: size / 80, bow: 0.1, dashed: false, cls: 'arrow-course' })
  }
  return `${out}</svg>`
}
