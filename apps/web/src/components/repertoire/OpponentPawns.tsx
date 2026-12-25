import { useId, type CSSProperties } from 'react'
import { OPPONENTS, gapPawns, opponentPawns, type RepertoireGapDetail } from '@chess-openings/domain'
import { Shape } from '@/components/ui/EngravedPiece'

// The square's side: the pawn is drawn on 48 units.
const SQUARE = 48
// The pawn fills its square: on a phone a square is 16 px wide.
const PAWN = `translate(${SQUARE / 2} ${SQUARE / 2}) scale(1.12) translate(-${SQUARE / 2} -24.6)`

const LOW_HEIGHT = 115

// The next 20 opponents as pawns on a printed board, one each: a pawn climbs one square for each of
// the student's first moves that already has an answer against that opponent. Lit: the squares the
// gap on the page would give.
export function OpponentPawns({ ready, gap, label }: { ready: readonly number[]; gap: Pick<RepertoireGapDetail, 'moveNumber' | 'reach'> | null; label: string }) {
  const hatch = useId()
  const top = ready.length - 1
  const pawns = opponentPawns(ready)
  const waiting = new Set(gap ? gapPawns(ready, gap).pawns : [])
  const y = (climbed: number) => (top - climbed) * SQUARE

  return (
    <div
      role="img"
      aria-label={label}
      // On a low screen a wide column would make the board as tall as the answers under it.
      style={{ '--low': `${(LOW_HEIGHT * OPPONENTS) / (top + 1)}px` } as CSSProperties}
      className="border-2 border-ink-900 bg-paper p-0.5 short-phone:w-[70%] short-phone:self-center short-desk:w-[min(100%,var(--low))]"
    >
      <svg viewBox={`0 0 ${OPPONENTS * SQUARE} ${(top + 1) * SQUARE}`} aria-hidden className="block h-auto w-full border border-ink-900">
        <defs>
          <pattern id={hatch} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <path d="M0 0V7" stroke="var(--engrave-hatch)" strokeWidth="2.2" />
          </pattern>
        </defs>
        {pawns.flatMap((_, file) =>
          Array.from({ length: top + 1 }, (_, climbed) => {
            const lit = waiting.has(file) && climbed === pawns[file] + 1
            if (!lit && (file + climbed) % 2 === 1) return null
            return <rect key={`${file}-${climbed}`} x={file * SQUARE} y={y(climbed)} width={SQUARE} height={SQUARE} fill={lit ? 'var(--color-highlight)' : `url(#${hatch})`} />
          }),
        )}
        {pawns.map((climbed, file) => (
          <g key={file} style={{ transform: `translate(${file * SQUARE}px, ${y(climbed)}px)` }} className="transition-transform duration-[420ms] ease-(--ease-out) motion-reduce:transition-none">
            <g transform={PAWN} strokeLinejoin="round">
              {/* The outline under the paper, so the seams between the pawn's parts do not fill it. */}
              <g className={waiting.has(file) ? 'stroke-ribbon-ink stroke-[7]' : climbed > 0 ? 'stroke-paper stroke-1' : 'stroke-ink-500 stroke-[5]'}>
                <Shape kind="pawn" />
              </g>
              <g className={waiting.has(file) || climbed === 0 ? 'fill-paper' : climbed === top ? 'fill-ink-900' : 'fill-ink-500'}>
                <Shape kind="pawn" />
              </g>
            </g>
          </g>
        ))}
      </svg>
    </div>
  )
}
