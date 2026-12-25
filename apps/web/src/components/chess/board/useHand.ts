import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState, type MouseEvent, type PointerEvent } from 'react'
import { flushSync } from 'react-dom'
import { handOf, letGo, touch, type Grip, type Moves } from '@/lib/board/hand'
import type { PieceCode } from '@/lib/board/scene'
import { cellOf, isArrowKey, squareBeside, squareUnder, type Point, type Side, type Square } from '@/lib/board/squares'
import { prefersReducedMotion } from '@/lib/reduced-motion'

export type HandEvent =
  | { kind: 'picked'; piece: PieceCode; from: Square; to: readonly Square[] }
  | { kind: 'played'; piece: PieceCode; from: Square; to: Square }
  | { kind: 'put-back' }

interface HandProps {
  position: ReadonlyMap<Square, PieceCode>
  fen: string
  side: Side
  moves: Moves
  onMove?: (from: Square, to: Square) => void
  onRefused?: (from: Square, to: Square) => void
  onEvent: (event: HandEvent) => void
}

// How far the pointer goes before a tap becomes a drag, in pixels: a finger is never still.
const DRAG_AFTER = { mouse: 3, pen: 5, touch: 7 }
// A finger covers its square: the piece it carries is bigger and rides above it.
const FINGER = { scale: 1.7, above: 0.75 }
const LANDING_MS = 90
const RETURN_MS = 160

const slide = (x: number, y: number) => `translate(${x * 100}%, ${y * 100}%)`

function placeOf(square: Square, side: Side): string {
  const { column, row } = cellOf(square, side)
  return slide(column, row)
}

// Everything the student's hand does on the board: tap and tap, drag, or the keyboard. While a
// piece is carried nothing renders; its element follows the pointer directly.
export function useHand({ position, fen, side, moves, onMove, onRefused, onEvent }: HandProps) {
  const face = useRef<HTMLDivElement>(null)
  // Kept with the position it belongs to: a new position lets the piece go by itself.
  const [held, setHeld] = useState<{ fen: string; square: Square } | null>(null)
  const [cursor, setCursor] = useState<Square | null>(null)
  const grip = useRef<(Grip & { pointer: number; start: Point }) | null>(null)
  // This press was for the board: the click that ends it must not also reach what is around it.
  const spent = useRef(false)

  const color = useMemo(() => handOf(moves, position), [moves, position])
  const picked = held && held.fen === fen && color !== null && position.get(held.square)?.[0] === color ? held.square : null

  const pieceOn = (square: Square) => face.current?.querySelector<HTMLElement>(`[data-at='${square}']`) ?? null
  const point = (event: PointerEvent): Point => ({ x: event.clientX, y: event.clientY })
  const under = (event: PointerEvent) => (face.current ? squareUnder(point(event), face.current.getBoundingClientRect(), side) : null)

  function light(square: Square | null) {
    for (const cell of face.current?.querySelectorAll('[data-over]') ?? []) cell.removeAttribute('data-over')
    if (square) face.current?.querySelector(`[data-square='${square}']`)?.setAttribute('data-over', '')
  }

  function carry(piece: HTMLElement, at: Point, finger: boolean) {
    const board = face.current!.getBoundingClientRect()
    const unit = board.width / 8
    // In parts of a square, so that it stays right if the board changes size meanwhile.
    const x = (at.x - board.left) / unit - 0.5
    const y = (at.y - board.top) / unit - 0.5
    // Not above the board, whose frame would cut it.
    const lifted = finger ? Math.max(Math.min(y, 0), y - FINGER.above) : y
    piece.style.transform = slide(x, lifted) + (finger ? ` scale(${FINGER.scale})` : '')
  }

  // The piece goes from `start` to the square where the position has it.
  function settle(piece: HTMLElement, start: string, duration: number) {
    piece.style.transform = ''
    // Read while still `data-carried`, which has no transition: only the movement below is seen.
    piece.getBoundingClientRect()
    delete piece.dataset.carried
    if (!prefersReducedMotion()) piece.animate([{ transform: start, offset: 0 }], { duration, easing: 'ease-out' })
  }

  function endGrip() {
    const ended = grip.current
    grip.current = null
    light(null)
    if (face.current) delete face.current.dataset.carrying
    return ended
  }

  // The piece in the hand goes back to its square.
  function giveUp() {
    const ended = endGrip()
    const piece = ended?.carried ? pieceOn(ended.from) : null
    if (piece) settle(piece, piece.style.transform, RETURN_MS)
  }

  function putBack() {
    giveUp()
    if (picked) onEvent({ kind: 'put-back' })
    setHeld(null)
  }

  function pick(square: Square) {
    setHeld({ fen, square })
    onEvent({ kind: 'picked', piece: position.get(square)!, from: square, to: moves.get(square) ?? [] })
  }

  function play(from: Square, to: Square) {
    const piece = pieceOn(from)
    const code = position.get(from)
    const dropped = piece?.style.transform ?? ''
    endGrip()
    // The screen decides, now: the position it leaves says whether the move stood.
    flushSync(() => {
      setHeld(null)
      onMove?.(from, to)
    })
    const refused = piece !== null && piece.isConnected && piece.dataset.at === from
    if (!refused && code) onEvent({ kind: 'played', piece: code, from, to })
    if (!piece?.isConnected) return
    if (dropped) settle(piece, dropped, refused ? RETURN_MS : LANDING_MS)
    // Tapped, not carried: it goes there and comes back, so the student sees which move was refused.
    else if (refused) settle(piece, placeOf(to, side), RETURN_MS)
  }

  function press(event: PointerEvent) {
    spent.current = false
    if (!event.isPrimary || event.button !== 0 || grip.current) return
    const square = under(event)
    const kind = square ? touch(square, picked, moves, position) : 'none'
    if (kind === 'none') {
      setHeld(null)
      if (picked && square) onRefused?.(picked, square)
      return
    }
    spent.current = true
    if (kind === 'play') return play(picked!, square!)
    grip.current = { from: square!, again: picked === square, carried: false, pointer: event.pointerId, start: point(event) }
    face.current?.setPointerCapture(event.pointerId)
    if (picked !== square) pick(square!)
  }

  function move(event: PointerEvent) {
    const now = grip.current
    if (!now || event.pointerId !== now.pointer) return
    // Released where the page could not see it, or the other button pressed meanwhile.
    if (event.buttons !== 1) return putBack()
    const at = point(event)
    const type = event.pointerType as keyof typeof DRAG_AFTER
    if (!now.carried && Math.hypot(at.x - now.start.x, at.y - now.start.y) < (DRAG_AFTER[type] ?? DRAG_AFTER.mouse)) return
    const piece = pieceOn(now.from)
    if (!piece) return
    if (!now.carried) {
      now.carried = true
      piece.dataset.carried = ''
      face.current!.dataset.carrying = type
    }
    carry(piece, at, type === 'touch')
    const over = under(event)
    light(over && moves.get(now.from)?.includes(over) ? over : null)
  }

  function release(event: PointerEvent) {
    const now = grip.current
    if (!now || event.pointerId !== now.pointer) return
    const over = under(event)
    const outcome = letGo(now, over, moves)
    if (outcome.kind === 'play') return play(now.from, outcome.to)
    if (outcome.kind === 'keep') return giveUp()
    putBack()
    // Without carrying, it was a second tap on the same piece.
    if (now.carried && over) onRefused?.(now.from, over)
  }

  function lose(event: PointerEvent) {
    if (grip.current?.pointer === event.pointerId) putBack()
  }

  // Touching a square without a pointer: Enter on it, or the click a screen reader makes.
  function activate(square: Square) {
    const kind = touch(square, picked, moves, position)
    if (kind === 'play') play(picked!, square)
    else if (kind === 'pick' && square !== picked) pick(square)
    else {
      putBack()
      if (picked && square !== picked) onRefused?.(picked, square)
    }
  }

  function click(event: MouseEvent) {
    // A screen reader clicks without a pointer.
    const square = (event.target as HTMLElement).dataset.square as Square | undefined
    if (event.detail === 0 && square && color !== null) activate(square)
    else if (!spent.current) return
    spent.current = false
    event.stopPropagation()
  }

  const letFall = useEffectEvent(giveUp)
  // A new position, or a board that no longer waits for the student, empties the hand.
  useLayoutEffect(() => () => letFall(), [fen, side, color])

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    const square = (event.target as HTMLElement).dataset.square as Square | undefined
    if (!square || event.altKey || event.ctrlKey || event.metaKey) return
    if (isArrowKey(event.key)) {
      const next = squareBeside(square, event.key, side)
      flushSync(() => setCursor(next))
      face.current?.querySelector<HTMLElement>(`[data-square='${next}']`)?.focus()
    } else if ((event.key === 'Enter' || event.key === ' ') && color !== null) activate(square)
    else if (event.key === 'Escape' && picked) putBack()
    else return
    event.preventDefault()
    event.stopPropagation()
  })
  // On the element itself, not through React, which listens at the document: a screen that also
  // listens there (the arrows that walk through a game) must not get the keys used here.
  useEffect(() => {
    const node = face.current
    const listen = (event: KeyboardEvent) => onKey(event)
    node?.addEventListener('keydown', listen)
    return () => node?.removeEventListener('keydown', listen)
  }, [])

  return {
    face,
    color,
    picked,
    cursor,
    under,
    on: { onClick: click, onPointerDown: press, onPointerMove: move, onPointerUp: release, onPointerCancel: lose, onLostPointerCapture: lose },
  }
}
