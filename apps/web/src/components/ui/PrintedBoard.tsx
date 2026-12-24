import { useId, type CSSProperties, type ReactNode } from 'react'
import { PAWN_HOME, PAWN_QUEEN, isQueen, type PawnRank, type TrailPawnRank } from '@chess-openings/domain'
import { GhostDrawing, PieceDrawing, type EngravedSide } from './EngravedPiece'

// The board the pawns walk on, as a chess book prints a diagram: blank light squares, dark ones
// hatched at 45 degrees, a thick and a thin rule around. Never wood and never green: that is the
// board one plays on. Shared by PawnFile (one lesson) and PawnBoard (a whole notebook), which add
// the words and the links; on its own it is decoration.

const RANKS = [8, 7, 6, 5, 4, 3, 2] as const
export const BOARD_RANKS = RANKS.length
// The frame around the squares, on each side.
export const FRAME = 5

export interface PrintedFile {
  key: string
  rank: TrailPawnRank
  // The square to light up; null for none.
  lit: PawnRank | null
  // The day of this square has just been answered: its light goes off as the board appears.
  goesOff?: boolean
  // Where the pawn was before the last run: it walks from there as the board appears.
  from?: TrailPawnRank
  // A pawn of another colour than the board's (the day's pawns come from several courses).
  side?: EngravedSide
}

// The squares a pawn stops on between two ranks: from home the first step is the pawn's own
// double step, so nobody sees it stop on the third rank.
export function stopsBetween(from: TrailPawnRank, to: TrailPawnRank): TrailPawnRank[] {
  const stops: TrailPawnRank[] = [from]
  if (to <= from) return stops
  if (from === PAWN_HOME) stops.push(4)
  for (let rank = stops[stops.length - 1] + 1; rank <= to; rank++) stops.push(rank as PawnRank)
  return stops
}

// The walk's clock, shared with whoever plays the sounds: when each step lands, counted from the
// moment the board appears.
export const WALK_START_MS = 380
const STEP_MS = 240
const PAUSE_MS = 90
export function landingTimes(from: TrailPawnRank, to: TrailPawnRank): number[] {
  return stopsBetween(from, to).slice(1).map((_, i) => WALK_START_MS + (i + 1) * STEP_MS + i * PAUSE_MS)
}

interface PrintedBoardProps {
  files: PrintedFile[]
  side: EngravedSide
  // The square's size in CSS pixels at full width; the drawing shrinks with its box.
  square: number
  // The dots of the way the pawn came.
  path?: boolean
  // The pencilled queen on the last square of a pawn on its way.
  goal?: boolean
  className?: string
  style?: CSSProperties
}

export function PrintedBoard(props: PrintedBoardProps) {
  return <BoardDrawing {...props} id={useId()} />
}

// The same without hooks, for an image drawn on the server.
export function BoardDrawing({ id, files, side, square, path = false, goal = false, className, style }: PrintedBoardProps & { id: string }) {
  const hatch = `${id}h`
  const width = files.length * square
  const height = BOARD_RANKS * square
  const y = (rank: number) => (PAWN_QUEEN - rank) * square
  return (
    <svg viewBox={`${-FRAME} ${-FRAME} ${width + 2 * FRAME} ${height + 2 * FRAME}`} className={className} style={style} aria-hidden>
      <defs>
        <pattern id={hatch} width="4.2" height="4.2" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <path d="M0 0V4.2" stroke="var(--engrave-hatch)" strokeWidth="1.5" />
        </pattern>
      </defs>
      <rect x={1 - FRAME} y={1 - FRAME} width={width + 2 * FRAME - 2} height={height + 2 * FRAME - 2} fill="var(--engrave-sheet)" stroke="var(--color-ink-900)" strokeWidth="2" />
      {files.map((file, i) =>
        RANKS.map((rank) => (
          <g key={`${file.key}-${rank}`}>
            {/* a1 is dark, so the first file starts light on its second rank. */}
            {(i + rank) % 2 === 1 && <rect x={i * square} y={y(rank)} width={square} height={square} fill={`url(#${hatch})`} />}
            {file.lit === rank && <rect x={i * square} y={y(rank)} width={square} height={square} fill="var(--engrave-lit)" className={file.goesOff ? 'pawn-lit-off' : undefined} />}
          </g>
        )),
      )}
      <rect width={width} height={height} fill="none" stroke="var(--color-ink-900)" strokeWidth="0.9" />
      {files.map((file, i) => (
        <g key={file.key} transform={`translate(${i * square} 0)`}>
          {goal && !isQueen(file.rank) && (
            <Placed x={square * 0.1} y={square * 0.08} size={square * 0.8}>
              <GhostDrawing kind="queen" />
            </Placed>
          )}
          {path && <Path from={file.from ?? file.rank} to={file.rank} square={square} />}
          <Pawn file={file} side={file.side ?? side} square={square} clip={`${id}${i}`} />
        </g>
      ))}
    </svg>
  )
}

function Placed({ x, y, size, className, opacity, children }: { x: number; y: number; size: number; className?: string; opacity?: number; children: ReactNode }) {
  return (
    <svg x={x} y={y} width={size} height={size} viewBox="0 0 48 48" overflow="visible" className={className} opacity={opacity}>
      {children}
    </svg>
  )
}

function Pawn({ file, side, square, clip }: { file: PrintedFile; side: EngravedSide; square: number; clip: string }) {
  const { rank, from = rank } = file
  const at = (PAWN_QUEEN - rank) * square
  const queen = isQueen(rank)
  const promoted = queen && from < rank
  const piece = (kind: 'pawn' | 'queen', className?: string) => {
    const size = square * (kind === 'queen' ? 0.96 : 0.94)
    return (
      <Placed x={(square - size) / 2} y={at + (square - size) / 2} size={size} className={className} opacity={rank === PAWN_HOME ? 0.42 : undefined}>
        <PieceDrawing kind={kind} side={side} size={size} clip={`${clip}${kind}`} />
      </Placed>
    )
  }
  const landings = landingTimes(from, rank)
  const stops = stopsBetween(from, rank)
  // One group per step, each holding the pawn back by that step's squares until its turn.
  const walking = landings.reduceRight<ReactNode>(
    (inner, landing, i) => (
      <g className="pawn-step" style={{ '--pawn-step': `${(stops[i + 1] - stops[i]) * square}px`, animationDelay: `${landing - STEP_MS}ms` } as CSSProperties}>
        {inner}
      </g>
    ),
    promoted ? piece('pawn', 'pawn-promoted') : piece(queen ? 'queen' : 'pawn'),
  )
  if (!promoted) return walking
  const last = landings[landings.length - 1]
  return (
    <g style={{ '--pawn-last': `${last}ms` } as CSSProperties}>
      {walking}
      {piece('queen', 'pawn-queen')}
    </g>
  )
}

// Three dots a square, from home up to the pawn's feet; the ones of this walk come in behind it.
function Path({ from, to, square }: { from: TrailPawnRank; to: TrailPawnRank; square: number }) {
  if (to === PAWN_HOME) return null
  const landings = landingTimes(from, to)
  const stops = stopsBetween(from, to)
  const dots: ReactNode[] = []
  for (let third = 0; third < (to - PAWN_HOME) * 3; third++) {
    // Squares above home, at the dot's height.
    const above = third / 3
    const step = stops.findIndex((stop, i) => i > 0 && above < stop - PAWN_HOME && above >= stops[i - 1] - PAWN_HOME)
    dots.push(
      <circle
        key={third}
        cx={square / 2}
        cy={(PAWN_QUEEN - PAWN_HOME - above + 0.5) * square}
        r={square < 30 ? 0.75 : 0.9}
        fill="var(--color-ink-600)"
        className={step > 0 ? 'pawn-dot' : undefined}
        style={step > 0 ? { animationDelay: `${landings[step - 1] - STEP_MS / 2}ms` } : undefined}
      />,
    )
  }
  return <>{dots}</>
}
