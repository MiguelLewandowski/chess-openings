import { useRef, useState, type PointerEvent } from 'react'
import { toggleDrawing, type Drawing, type Ink } from '@/lib/board/drawing'
import type { Square } from '@/lib/board/squares'

const NOTHING: readonly Drawing[] = []

function inkOf(event: PointerEvent): Ink {
  if (event.shiftKey) return event.altKey ? 'yellow' : 'red'
  return event.altKey ? 'blue' : 'green'
}

// The student's own arrows and circles, drawn with the right button on the position in view: they
// go away with it, or with any other click on the board.
export function usePen(fen: string, enabled: boolean) {
  const [kept, setKept] = useState<{ fen: string; drawings: Drawing[] } | null>(null)
  const [draft, setDraft] = useState<Drawing | null>(null)
  const stroke = useRef<{ from: Square; ink: Ink; pointer: number } | null>(null)
  const drawings = kept?.fen === fen ? kept.drawings : NOTHING

  const drawingTo = (over: Square | null): Drawing | null => {
    if (!stroke.current || !over) return null
    const { from, ink } = stroke.current
    return over === from ? { from, ink } : { from, to: over, ink }
  }

  function press(event: PointerEvent, square: Square | null) {
    if (event.button === 0) return setKept(null)
    if (event.button !== 2 || !enabled || !square) return
    stroke.current = { from: square, ink: inkOf(event), pointer: event.pointerId }
    event.currentTarget.setPointerCapture(event.pointerId)
    setDraft(drawingTo(square))
  }

  function move(event: PointerEvent, under: (event: PointerEvent) => Square | null) {
    if (event.pointerId !== stroke.current?.pointer) return
    const next = drawingTo(under(event))
    if (next?.to !== draft?.to || !next !== !draft) setDraft(next)
  }

  function end(event: PointerEvent, over: Square | null) {
    if (event.pointerId !== stroke.current?.pointer) return
    const drawn = drawingTo(over)
    stroke.current = null
    setDraft(null)
    if (drawn) setKept({ fen, drawings: toggleDrawing(drawings, drawn) })
  }

  return { drawings: draft ? [...drawings, draft] : drawings, press, move, end }
}
