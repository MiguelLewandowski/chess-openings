'use client'

import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react'
import type { Drawing } from '@/lib/board/drawing'
import type { Moves } from '@/lib/board/hand'
import { nextScene, readPosition, setScene, type StandingPiece } from '@/lib/board/scene'
import { cellOf, squareAt, type Side, type Square } from '@/lib/board/squares'
import { format } from '@/i18n/format'
import { useI18n } from '@/i18n/client'
import { Drawings } from './Drawings'
import { useHand, type HandEvent } from './useHand'
import { usePen } from './usePen'
import './chess-board.css'
import './pieces.css'

const EIGHT = [0, 1, 2, 3, 4, 5, 6, 7]
const NO_MOVES: Moves = new Map()
const NO_DRAWINGS: readonly Drawing<string>[] = []

interface ChessBoardProps {
  fen: string
  // Who sits at the bottom.
  side: Side
  // Where the student may move now; none, and the board is only to look at.
  moves?: Moves
  // A move made by hand. The board always shows `fen`: if this does not change it, the piece goes back.
  onMove?: (from: Square, to: Square) => void
  // The student tried to go to a square that is not in `moves`.
  onRefused?: (from: Square, to: Square) => void
  // The piece in the student's hand, or null once it is put down.
  onPick?: (square: Square | null) => void
  lastMove?: readonly Square[] | null
  // The side to move is in check.
  check?: boolean
  // Squares set apart by the screen; the names are the ones chess-board.css draws.
  marks?: ReadonlyMap<Square, string>
  drawings?: readonly Drawing<string>[]
  // The student may draw with the right button.
  drawable?: boolean
  label?: string
}

const place = ({ column, row }: { column: number; row: number }) => ({ '--c': column, '--r': row }) as CSSProperties

// The board of every screen. It draws the position it is given and tells what the hand did; it
// knows no rule of chess.
export function ChessBoard({ fen, side, moves = NO_MOVES, onMove, onRefused, onPick, lastMove, check = false, marks, drawings = NO_DRAWINGS, drawable = false, label }: ChessBoardProps) {
  const t = useI18n().t.board
  const [said, setSaid] = useState('')

  const [kept, keep] = useState(() => setScene(fen, side))
  const scene = kept.fen === fen && kept.side === side ? kept : nextScene(kept, fen, side)
  if (scene !== kept) keep(scene)
  const position = useMemo(() => readPosition(fen), [fen])

  const tell = useCallback(
    (event: HandEvent) => {
      if (event.kind === 'put-back') return setSaid(t.putBack)
      const piece = t.pieces[event.piece]
      if (event.kind === 'played') return setSaid(format(t.played, { piece, from: event.from, to: event.to }))
      setSaid(format(event.to.length ? t.pickedUp : t.noMoves, { piece, square: event.from, squares: event.to.join(', ') }))
    },
    [t],
  )
  const { face, under, color, picked, cursor, on } = useHand({ position, fen, side, moves, onMove, onRefused, onEvent: tell })
  const pen = usePen(fen, drawable)
  useEffect(() => onPick?.(picked), [onPick, picked])

  const targets = picked ? (moves.get(picked) ?? []) : []
  const checked = check ? `${fen.split(' ')[1]}k` : null
  // One stop for the Tab key; the arrows walk from there.
  const stop = cursor ?? squareAt(4, 4, side)

  function describe(square: Square): string {
    const code = position.get(square)
    return [
      code ? format(t.occupied, { piece: t.pieces[code], square }) : format(t.empty, { square }),
      square === picked && t.picked,
      targets.includes(square) && t.canGo,
      lastMove?.includes(square) && t.lastMove,
      code === checked && code && t.check,
    ]
      .filter(Boolean)
      .join(', ')
  }

  const standing = ({ id, code, square, moved }: StandingPiece) => (
    <span key={id} className="board-piece" data-piece={code} data-at={square} data-moved={moved || undefined} style={place(cellOf(square, side))} />
  )

  return (
    <div className="board">
      <div
        ref={face}
        className="board-face"
        role="grid"
        aria-label={label ?? (color ? t.howTo : t.label)}
        aria-readonly={!color}
        data-playable={color ? '' : undefined}
        {...on}
        onPointerDown={(event) => {
          pen.press(event, under(event))
          on.onPointerDown(event)
        }}
        onPointerMove={(event) => {
          pen.move(event, under)
          on.onPointerMove(event)
        }}
        onPointerUp={(event) => {
          pen.end(event, under(event))
          on.onPointerUp(event)
        }}
        onPointerCancel={(event) => {
          pen.end(event, null)
          on.onPointerCancel(event)
        }}
        onMouseDown={(event) => event.preventDefault()}
        onContextMenu={(event) => (drawable || color) && event.preventDefault()}
      >
        {EIGHT.map((row) => (
          <div key={row} role="row" className="board-row">
            {EIGHT.map((column) => {
              const square = squareAt(column, row, side)!
              const code = position.get(square)
              return (
                <div
                  key={column}
                  role="gridcell"
                  className="board-cell"
                  aria-label={describe(square)}
                  aria-selected={color ? square === picked : undefined}
                  tabIndex={square === stop ? 0 : undefined}
                  data-square={square}
                  data-lit={square === picked ? 'from' : lastMove?.includes(square) ? 'last' : undefined}
                  data-to={targets.includes(square) ? (code ? 'taken' : 'free') : undefined}
                  data-own={color && code?.[0] === color ? '' : undefined}
                  data-check={(code && code === checked) || undefined}
                  data-mark={marks?.get(square)}
                />
              )
            })}
          </div>
        ))}
        {picked && <span aria-hidden className="board-piece board-ghost" data-piece={position.get(picked)} style={place(cellOf(picked, side))} />}
        {scene.pieces.map(standing)}
        {scene.taken.map(({ id, code, square }) => (
          <span key={id} aria-hidden className="board-piece board-taken" data-piece={code} style={place(cellOf(square, side))} />
        ))}
        <Drawings drawings={pen.drawings.length ? [...drawings, ...pen.drawings] : drawings} side={side} />
        <div aria-hidden className="board-names board-ranks">{EIGHT.map((row) => <span key={row}>{squareAt(0, row, side)![1]}</span>)}</div>
        <div aria-hidden className="board-names board-files">{EIGHT.map((column) => <span key={column}>{squareAt(column, 7, side)![0]}</span>)}</div>
      </div>
      <span role="status" className="sr-only">{said}</span>
    </div>
  )
}
