'use client'

import { useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { boardFromFen, type BoardPiece } from '@/lib/fen'
import { boardSquares, squareCenter, stepSquare, type BoardArrow, type Orientation } from '@/lib/safety-board'
import { useI18n } from '@/i18n/client'
import { format } from '@/i18n/format'
import { cn } from '@/lib/cn'

const ROLE: Record<BoardPiece['type'], string> = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' }
const FILES = 'abcdefgh'

export type SquareMark = 'found' | 'missed' | 'extra'

function pieceAt(rows: (BoardPiece | null)[][], square: string): BoardPiece | null {
  return rows[8 - Number(square[1])]?.[FILES.indexOf(square[0])] ?? null
}

// The board of the safety drill: 64 real buttons, so a finger, the keyboard (arrows to walk,
// Enter or space to mark) and a screen reader ("e5, Cavalo das pretas, marcada") all work. The
// pieces are chessground's cburnett set, as on the other boards; the arrows are a plain SVG on top.
export function SafetyBoard({
  fen,
  orientation,
  selected,
  onToggle,
  disabled,
  lastMove,
  marks,
  arrows,
}: {
  fen: string
  orientation: Orientation
  selected: ReadonlySet<string>
  onToggle: (square: string) => void
  disabled: boolean
  lastMove: { from: string; to: string } | null
  marks: ReadonlyMap<string, SquareMark>
  arrows: readonly BoardArrow[]
}) {
  const { t } = useI18n()
  const s = t.safety
  const rows = useMemo(() => boardFromFen(fen), [fen])
  const squares = useMemo(() => boardSquares(orientation), [orientation])
  const [focus, setFocus] = useState(() => (orientation === 'white' ? 'e4' : 'd5'))
  const buttons = useRef(new Map<string, HTMLButtonElement>())

  const label = (square: string) => {
    const piece = pieceAt(rows, square)
    const parts = [piece ? `${square}, ${s.pieces[piece.type]} ${s.sides[piece.color]}` : format(s.empty, { square })]
    if (selected.has(square)) parts.push(s.markedSquare)
    const mark = marks.get(square)
    if (mark) parts.push(mark === 'found' ? s.found : mark === 'missed' ? s.missed : s.extra)
    if (lastMove && (square === lastMove.from || square === lastMove.to)) parts.push(s.lastMove)
    return parts.join(', ')
  }

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, square: string) => {
    const next = stepSquare(square, event.key, orientation)
    if (next === square) return
    event.preventDefault()
    setFocus(next)
    buttons.current.get(next)?.focus()
  }

  return (
    <div className="relative rounded-[10px] bg-(--board-frame) p-1 sm:p-1.5 shadow-(--shadow-board)">
      <div role="group" aria-label={s.board} className="relative grid aspect-square w-full grid-cols-8 grid-rows-8 overflow-hidden rounded-[7px] [container-type:inline-size]">
        {squares.map((square, i) => {
          const piece = pieceAt(rows, square)
          const dark = (Math.floor(i / 8) + (i % 8)) % 2 === 1
          const isSelected = selected.has(square)
          const mark = marks.get(square)
          const moved = lastMove && (square === lastMove.from || square === lastMove.to)
          return (
            <button
              key={square}
              ref={(el) => {
                if (el) buttons.current.set(square, el)
                else buttons.current.delete(square)
              }}
              type="button"
              tabIndex={square === focus ? 0 : -1}
              aria-label={label(square)}
              aria-pressed={piece ? isSelected : undefined}
              aria-disabled={disabled || !piece}
              onFocus={() => setFocus(square)}
              onKeyDown={(event) => onKeyDown(event, square)}
              onClick={() => {
                if (!disabled && piece) onToggle(square)
              }}
              className={cn(
                'relative block min-h-0 min-w-0 focus-visible:z-10 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-(--focus)',
                dark ? 'bg-(--board-dark)' : 'bg-(--board-light)',
                piece && !disabled && 'cursor-pointer',
              )}
            >
              {moved && <span aria-hidden className="absolute inset-0 bg-(--move-last)" />}
              {piece && (
                // chessground's own <piece> element (fixed class names only), as in the MiniBoard.
                <span
                  className="cg-wrap square-piece"
                  aria-hidden
                  dangerouslySetInnerHTML={{ __html: `<piece class="${ROLE[piece.type]} ${piece.color === 'w' ? 'white' : 'black'}"></piece>` }}
                />
              )}
              {isSelected && !mark && <span aria-hidden className="absolute inset-[6%] rounded-full border-[0.9cqi] border-accent bg-accent/15" />}
              {mark === 'found' && <span aria-hidden className="absolute inset-[6%] rounded-full border-[0.9cqi] border-accent" />}
              {mark === 'missed' && <span aria-hidden className="absolute inset-[6%] rounded-full border-[0.9cqi] border-dashed border-margin-ink" />}
              {mark === 'extra' && <span aria-hidden className="absolute inset-[6%] rounded-full border-[0.6cqi] border-ink-500 opacity-80" />}
            </button>
          )
        })}
        {arrows.length > 0 && <Arrows arrows={arrows} orientation={orientation} />}
      </div>
    </div>
  )
}

const TONE: Record<BoardArrow['tone'], string> = { act: 'text-accent', danger: 'text-margin-ink', defend: 'text-ink-600' }

function Arrows({ arrows, orientation }: { arrows: readonly BoardArrow[]; orientation: Orientation }) {
  return (
    <svg aria-hidden viewBox="0 0 8 8" className="pointer-events-none absolute inset-0 h-full w-full">
      <defs>
        {(['act', 'danger', 'defend'] as const).map((tone) => (
          <marker key={tone} id={`safety-head-${tone}`} viewBox="0 0 4 4" refX="2.2" refY="2" markerWidth="4" markerHeight="4" orient="auto" className={TONE[tone]}>
            <path d="M0,0 L4,2 L0,4 Z" fill="currentColor" />
          </marker>
        ))}
      </defs>
      {arrows.map((arrow) => {
        const from = squareCenter(arrow.from, orientation)
        const to = squareCenter(arrow.to, orientation)
        // Stop short of the centre so the head does not cover the piece.
        const dx = to.x - from.x
        const dy = to.y - from.y
        const length = Math.hypot(dx, dy) || 1
        const end = { x: to.x - (dx / length) * 0.42, y: to.y - (dy / length) * 0.42 }
        return (
          <line
            key={`${arrow.from}-${arrow.to}-${arrow.tone}`}
            x1={from.x}
            y1={from.y}
            x2={end.x}
            y2={end.y}
            className={TONE[arrow.tone]}
            stroke="currentColor"
            strokeWidth={0.16}
            strokeLinecap="round"
            strokeDasharray={arrow.tone === 'defend' ? '0.25 0.18' : undefined}
            opacity={0.85}
            markerEnd={`url(#safety-head-${arrow.tone})`}
          />
        )
      })}
    </svg>
  )
}
