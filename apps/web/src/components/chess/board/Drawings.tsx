import { CIRCLE, arrowCore, arrowOutline, toPoints, type Drawing } from '@/lib/board/drawing'
import { centreOf, type Side } from '@/lib/board/squares'

// The arrows and circles over a position, in a square of 8 by 8. Red has a pale line along its
// middle: whoever does not tell it from green by the colour does by the double line.
export function Drawings({ drawings, side }: { drawings: readonly Drawing<string>[]; side: Side }) {
  if (drawings.length === 0) return null
  return (
    <svg className="board-drawings" viewBox="0 0 8 8" aria-hidden>
      {drawings.map(({ from, to, ink }, index) => {
        const centre = centreOf(from, side)
        const circle = { cx: centre.x, cy: centre.y, r: CIRCLE.radius }
        const target = to && to !== from ? centreOf(to, side) : null
        return (
          <g key={`${from}${to ?? ''}${ink}${index}`} data-ink={ink}>
            {target ? (
              <>
                <polygon points={toPoints(arrowOutline(centre, target))} />
                {ink === 'red' && <polyline points={toPoints(arrowCore(centre, target))} />}
              </>
            ) : (
              <>
                <circle {...circle} className="board-edge" />
                <circle {...circle} />
                {ink === 'red' && <circle {...circle} className="board-core" />}
              </>
            )}
          </g>
        )
      })}
    </svg>
  )
}
