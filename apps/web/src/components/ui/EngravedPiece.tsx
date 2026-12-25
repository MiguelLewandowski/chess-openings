import { useId } from 'react'
import { cn } from '@/lib/cn'

// A chess piece as an old book prints it: a cut outline, a few shading lines, flat ink. It is the
// piece of the pawns that become queens (PawnFile, PawnBoard), never of a playing board.
//
//   <EngravedPiece kind="queen" side="white" size={132} />   a big one, with fine shading
//   <EngravedPiece kind="pawn" side={notebook.side} size={26} />   beside a line of text
//
// Like a type cutter's sizes, the drawing changes with the size: the smaller the piece, the
// heavier its outline and the fewer its lines, and under 44 px it carries a thin margin of paper
// so the hatching of a dark square never touches it. Colours: --engrave-* in globals.css.

export type EngravedKind = 'pawn' | 'queen'
export type EngravedSide = 'white' | 'black'

// Drawn on a 48-unit square, standing on y = 42.6.
const SHAPES: Record<EngravedKind, { paths: string[]; balls: [number, number][] }> = {
  pawn: {
    paths: [
      'M24 6.6a6.3 6.3 0 0 1 4.1 11.1h1.6c1.1 0 1.9.8 1.9 1.7s-.8 1.7-1.9 1.7h-1.9c.2 6.2 2.5 10.4 6.6 13.7H13.6c4.1-3.3 6.4-7.5 6.6-13.7h-1.9c-1.1 0-1.9-.8-1.9-1.7s.8-1.7 1.9-1.7h1.6A6.3 6.3 0 0 1 24 6.6Z',
      'M12.6 34.8h22.8c1.2 0 2 .8 2 1.9v2.5H10.6v-2.5c0-1.1.8-1.9 2-1.9Z',
      'M8.8 39.2h30.4v3.4H8.8z',
    ],
    balls: [],
  },
  queen: {
    paths: [
      'M9.2 14.6 14.9 29h18.2l5.7-14.4-7.6 8.1.2-11.9-6.4 10.4L24 9.4l-1 11.8-6.4-10.4.2 11.9Z',
      'M14.6 29h18.8c1 0 1.7.7 1.7 1.6s-.7 1.6-1.7 1.6h-1.5c.2 1.6.9 2.6 2.2 3.4H13.9c1.3-.8 2-1.8 2.2-3.4h-1.5c-1 0-1.7-.7-1.7-1.6s.7-1.6 1.7-1.6Z',
      'M12.6 35.6h22.8c1.2 0 2 .7 2 1.7v1.9H10.6v-1.9c0-1 .8-1.7 2-1.7Z',
      'M8.8 39.2h30.4v3.4H8.8z',
    ],
    balls: [[8.2, 12.6], [16.4, 8.8], [24, 7.2], [31.6, 8.8], [39.8, 12.6]],
  },
}

type Cut = 'small' | 'middle' | 'big'
const cutFor = (size: number): Cut => (size < 44 ? 'small' : size < 90 ? 'middle' : 'big')

const OUTLINE: Record<Cut, number> = { small: 2.7, middle: 1.9, big: 1.35 }
// Where the shading lines fall: the light comes from the left, so a white piece is shaded on its
// right and a black one catches the light on its left.
const SHADE: Record<EngravedSide, Record<Cut, number[]>> = {
  white: {
    small: [28.6, 31.4, 34.2],
    middle: [27, 29.2, 31.2, 33, 34.8, 36.6, 38.2],
    big: [24.4, 26.2, 27.8, 29.2, 30.5, 31.7, 32.8, 33.9, 35, 36.1, 37.2, 38.3],
  },
  black: { small: [15.5, 18.5], middle: [13.4, 15.2, 17, 18.8, 20.6], big: [11.6, 12.9, 14.3, 15.8, 17.4, 19.1, 20.9] },
}
const SHADE_WIDTH: Record<Cut, number> = { small: 1.15, middle: 0.8, big: 0.5 }

// The bare outline, in the ink its parent gives it: for pawns too many and too small for shading.
export function Shape({ kind }: { kind: EngravedKind }) {
  const { paths, balls } = SHAPES[kind]
  return (
    <>
      {paths.map((d) => <path key={d} d={d} />)}
      {balls.map(([cx, cy]) => <circle key={cx} cx={cx} cy={cy} r={2.1} />)}
    </>
  )
}

// The drawing alone, for an <svg> of its own or nested in a board's. `size` is the size it is
// printed at, in CSS pixels: it picks the cut. `clip` is an id of the page's own; the drawing asks
// for it, instead of making one, so that an image on the server can draw it without hooks.
export function PieceDrawing({ kind, side, size, clip }: { kind: EngravedKind; side: EngravedSide; size: number; clip: string }) {
  const cut = cutFor(size)
  const white = side === 'white'
  return (
    <>
      <defs>
        <clipPath id={clip}>
          <Shape kind={kind} />
        </clipPath>
      </defs>
      {cut === 'small' && (
        <g fill="var(--engrave-sheet)" stroke="var(--engrave-sheet)" strokeWidth={8.5} strokeLinejoin="round">
          <Shape kind={kind} />
        </g>
      )}
      <g
        fill={white ? 'var(--engrave-white)' : 'var(--engrave-black)'}
        stroke={white ? 'var(--engrave-white-edge)' : 'var(--engrave-black-edge)'}
        strokeWidth={white ? OUTLINE[cut] : OUTLINE[cut] * 0.8}
        strokeLinejoin="round"
      >
        <Shape kind={kind} />
      </g>
      {/* On dark paper a white piece is all light, its outline included, and only the seams between
          its parts are cut. On white paper the seams are the outline itself. */}
      {white && (
        <g fill="none" stroke="var(--engrave-white-line)" strokeWidth={OUTLINE[cut] / 2}>
          {SHAPES[kind].paths.map((d) => <path key={d} d={d} />)}
        </g>
      )}
      <g clipPath={`url(#${clip})`} stroke={white ? 'var(--engrave-white-line)' : 'var(--engrave-black-light)'} opacity={0.85}>
        {SHADE[side][cut].map((x, i) => (
          <path key={x} d={`M${x} 3V46`} strokeWidth={cut === 'big' ? SHADE_WIDTH.big * (0.75 + i * 0.07) : SHADE_WIDTH[cut]} />
        ))}
      </g>
    </>
  )
}

// The queen a pawn still has to become, pencilled on the last square: only its outline, in thin
// strokes, so the pawn on its way stays the darkest thing on the file.
export function GhostDrawing({ kind }: { kind: EngravedKind }) {
  return (
    <g fill="var(--engrave-sheet)" stroke="var(--color-ink-300)" strokeWidth={1.7} strokeLinejoin="round">
      <Shape kind={kind} />
    </g>
  )
}

export function EngravedPiece({
  kind,
  side = 'white',
  size = 48,
  label,
  className,
  delay,
}: {
  kind: EngravedKind
  side?: EngravedSide
  // In CSS pixels.
  size?: number
  // What a screen reader says; without it the piece is decoration, beside words that say it.
  label?: string
  className?: string
  // Holds the piece's own animation (a stamp) until this many milliseconds.
  delay?: number
}) {
  const clip = useId()
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} style={delay ? { animationDelay: `${delay}ms` } : undefined} className={cn('shrink-0', className)} {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}>
      <PieceDrawing kind={kind} side={side} size={size} clip={clip} />
    </svg>
  )
}
