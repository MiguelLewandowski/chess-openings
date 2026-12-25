import { CIRCLE, arrowOutline, toPoints, type Drawing } from '@/lib/board/drawing'
import { centreOf, type Side } from '@/lib/board/squares'

// The arrows and circles over a position, in a square of 8 by 8.
export function Drawings({ drawings, side }: { drawings: readonly Drawing<string>[]; side: Side }) {
  if (drawings.length === 0) return null
  return (
    <svg className="board-drawings" viewBox="0 0 8 8" aria-hidden>
      {drawings.map(({ from, to, ink }, index) => {
        const centre = centreOf(from, side)
        return to && to !== from ? (
          <polygon key={index} data-ink={ink} points={toPoints(arrowOutline(centre, centreOf(to, side)))} />
        ) : (
          <circle key={index} data-ink={ink} cx={centre.x} cy={centre.y} r={CIRCLE.radius} strokeWidth={CIRCLE.line} />
        )
      })}
    </svg>
  )
}
