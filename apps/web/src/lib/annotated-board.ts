import { boardFromFen, type PieceType } from './fen'

// The diagram of the diagnosis, as a chess book prints it: White at the bottom (or Black, for a
// position seen from Black's side, like the style card of a Black move), the square the
// player's piece leaves tinted, a dashed dark arrow for the player's move and a green one for
// the course's. A plain SVG string, so the page and the share image (next/og) draw the same.

const ROLE: Record<PieceType, string> = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' }

export const BOARD_COLORS = {
  light: '#ecdcbc',
  dark: '#b98b5b',
  coordOnLight: '#9c7046',
  coordOnDark: '#f3e6cc',
  // Dark ink, not red: leaving the book is where the player goes another way, not a mistake.
  played: '#33251a',
  course: '#0f8460',
}

// The same diagram in ink: dark squares hatched at 45 degrees, a double rule around the board and
// the coordinates in the margin between them.
const PRINT = { paper: '#fbf6ea', ink: '#2a2118', hatch: '#9a8362', coord: '#6e5a40', played: '#2a2118', course: '#1f5a43' }

type PieceSource = (color: 'w' | 'b', role: string) => string

interface BoardOptions {
  fen: string
  size: number
  label: string
  // Without them (no course to compare with) the diagram is just the position.
  played?: { from: string; to: string }
  course?: { from: string; to: string }
  coordFont?: string
  // The share image has no font for text inside an SVG: it leaves the coordinates out.
  coords?: boolean
  // The side at the bottom; White by default.
  orientation?: 'white' | 'black'
  // Printed in a book instead of made of wood.
  print?: boolean
}

// A page links each piece, a file the browser caches. The share image carries the drawing itself
// (the inside of the 45x45 file): its renderer ignores images nested in an SVG.
export type AnnotatedBoard = BoardOptions & ({ pieceHref: PieceSource } | { pieceArt: PieceSource })

const round = (n: number) => Math.round(n * 10) / 10

// Column and row on screen of a square (file 0-7 from a, rank 1-8), from the side at the bottom.
function cell(file: number, rank: number, flip: boolean): [number, number] {
  return flip ? [7 - file, rank - 1] : [file, 8 - rank]
}

function center(square: string, s: number, flip: boolean): [number, number] {
  const [col, row] = cell(square.charCodeAt(0) - 97, Number(square[1]), flip)
  return [col * s + s / 2, row * s + s / 2]
}

// A pen stroke: a slight bow and an open head of two strokes.
function handArrow(from: string, to: string, s: number, flip: boolean, opts: { color: string; width: number; bow: number; dashed: boolean; cls: string }) {
  const [x1, y1] = center(from, s, flip)
  const [x2, y2] = center(to, s, flip)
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

// The hatching of the dark squares as one path, so the drawing needs no pattern id (two diagrams
// on a page would share it).
function hatching(s: number): string {
  const step = s / 6
  let d = ''
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      if ((r + f) % 2 === 0) continue
      for (let k = step / 2; k < 2 * s; k += step) {
        // From the left or bottom edge up to the top or right one.
        const [x1, y1] = k <= s ? [0, k] : [k - s, s]
        const [x2, y2] = k <= s ? [k, 0] : [s, k - s]
        d += `M${round(f * s + x1)} ${round(r * s + y1)}L${round(f * s + x2)} ${round(r * s + y2)}`
      }
    }
  }
  return d
}

function printedGround(size: number, margin: number, s: number, coords: { files: string; flip: boolean; font: string } | null): string {
  const inner = size - 2 * margin
  const thin = size / 400
  let out = `<rect width="${size}" height="${size}" fill="${PRINT.paper}"/>`
  out += `<rect x="${round(thin)}" y="${round(thin)}" width="${round(size - 2 * thin)}" height="${round(size - 2 * thin)}" fill="none" stroke="${PRINT.ink}" stroke-width="${round(2 * thin)}"/>`
  if (coords) {
    const font = round(margin * 0.62)
    for (let i = 0; i < 8; i++) {
      const at = margin + i * s + s / 2
      out += `<text x="${round(at)}" y="${round(size - margin * 0.3)}" text-anchor="middle" font-family="${coords.font}" font-size="${font}" fill="${PRINT.coord}">${coords.files[i]}</text>`
      out += `<text x="${round(margin / 2)}" y="${round(at + font * 0.34)}" text-anchor="middle" font-family="${coords.font}" font-size="${font}" fill="${PRINT.coord}">${coords.flip ? i + 1 : 8 - i}</text>`
    }
  }
  out += `<g transform="translate(${round(margin)} ${round(margin)})">`
  out += `<path class="hatch" d="${hatching(s)}" fill="none" stroke="${PRINT.hatch}" stroke-width="${round(s / 26)}"/>`
  return `${out}<rect width="${round(inner)}" height="${round(inner)}" fill="none" stroke="${PRINT.ink}" stroke-width="${round(1.4 * thin)}"/>`
}

function woodenGround(size: number, s: number, coords: { files: string; flip: boolean; font: string } | null): string {
  const c = BOARD_COLORS
  let out = ''
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      out += `<rect class="sq" x="${round(f * s)}" y="${round(r * s)}" width="${round(s)}" height="${round(s)}" fill="${(r + f) % 2 === 0 ? c.light : c.dark}"/>`
    }
  }
  if (!coords) return out
  const coord = round(size / 46)
  for (let i = 0; i < 8; i++) {
    out += `<text x="${round(i * s + s - 4)}" y="${round(size - 5)}" text-anchor="end" font-family="${coords.font}" font-size="${coord}" fill="${i % 2 === 0 ? c.coordOnDark : c.coordOnLight}">${coords.files[i]}</text>`
    out += `<text x="4" y="${round(i * s + coord + 2)}" font-family="${coords.font}" font-size="${coord}" fill="${i % 2 === 0 ? c.coordOnLight : c.coordOnDark}">${coords.flip ? i + 1 : 8 - i}</text>`
  }
  return out
}

export function annotatedBoardSvg(board: AnnotatedBoard): string {
  const { size } = board
  const flip = board.orientation === 'black'
  const coords = board.coords === false ? null : { files: flip ? 'hgfedcba' : 'abcdefgh', flip, font: board.coordFont ?? 'monospace' }
  const margin = board.print ? size * (coords ? 0.05 : 0.016) : 0
  const s = (size - 2 * margin) / 8
  const c = board.print ? PRINT : BOARD_COLORS
  let out = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-label="${board.label}">`
  out += board.print ? printedGround(size, margin, s, coords) : woodenGround(size, s, coords)

  if (board.played) {
    const [hx, hy] = center(board.played.from, s, flip)
    out += `<rect x="${round(hx - s / 2)}" y="${round(hy - s / 2)}" width="${round(s)}" height="${round(s)}" fill="${c.played}" opacity="0.22"/>`
  }

  const pad = s * 0.04
  // boardFromFen lists the ranks from the 8th down.
  boardFromFen(board.fen).forEach((rank, r) =>
    rank.forEach((piece, f) => {
      if (!piece) return
      const [col, row] = cell(f, 8 - r, flip)
      const role = ROLE[piece.type]
      const box = `x="${round(col * s + pad)}" y="${round(row * s + pad)}" width="${round(s - 2 * pad)}" height="${round(s - 2 * pad)}"`
      out +=
        'pieceArt' in board
          ? `<svg ${box} viewBox="0 0 45 45">${board.pieceArt(piece.color, role)}</svg>`
          : `<image href="${board.pieceHref(piece.color, role)}" ${box}/>`
    }),
  )

  if (board.played) {
    out += handArrow(board.played.from, board.played.to, s, flip, { color: c.played, width: size / 70, bow: -0.18, dashed: true, cls: 'arrow-played' })
  }
  if (board.course) {
    out += handArrow(board.course.from, board.course.to, s, flip, { color: c.course, width: size / 80, bow: 0.1, dashed: false, cls: 'arrow-course' })
  }
  return `${out}${board.print ? '</g>' : ''}</svg>`
}
