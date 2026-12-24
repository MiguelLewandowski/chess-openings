import Link from 'next/link'
import { PAWN_QUEEN, type TrailPawnRank, type TrailProgress } from '@chess-openings/domain'
import { PawnFile } from '@/components/ui'
import { FILE_ROWS } from '@/components/ui/PawnFile'
import { cn } from '@/lib/cn'
import { trailPawnLabel } from '@/lib/pawn'
import { trailPhasePath } from '@/lib/trail'
import type { Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'

// The student as a pawn on the trail's file: beside each square, the phase that takes the pawn to
// it. The names are the way to the other phases; nothing else of them shows. Each square is one line
// of the sheet (two when `large`), so the names are written on the rules.
export function TrailFile({ trail, shown, locale, t, large = false }: { trail: TrailProgress; shown: string | null; locale: Locale; t: Messages; large?: boolean }) {
  const first = PAWN_QUEEN - trail.phases.length + 1
  return (
    <nav aria-label={t.trail.phasesLabel}>
      <PawnFile rank={trail.pawn} side="white" label={trailPawnLabel(t, locale, trail.pawn)} className={cn('-mt-[5px] mb-[-6px] h-[263px] w-[300px] max-w-full', large && 'lg:mt-[7px] lg:mb-[7px] lg:h-[526px]')}>
        <ol className="grid min-w-0 flex-1" style={{ gridTemplateRows: FILE_ROWS }}>
          {trail.phases.map((phase, i) => {
            const rank = (first + i) as TrailPawnRank
            const current = phase.key === shown
            return (
              <li key={phase.key} style={{ gridRow: PAWN_QUEEN - rank + 2 }} className="flex items-center">
                <Link
                  href={trailPhasePath(phase.key)}
                  aria-current={current ? 'true' : undefined}
                  className={cn(
                    'block leading-9 underline-offset-4 hover:underline',
                    current ? 'font-display text-[20px] font-semibold text-ink-900' : 'text-body text-ink-600',
                  )}
                >
                  {t.trail.phases[phase.key as keyof Messages['trail']['phases']].name}
                  {trail.pawn >= rank && <span className="sr-only"> ({t.trail.phaseClosedLabel})</span>}
                </Link>
              </li>
            )
          })}
        </ol>
      </PawnFile>
    </nav>
  )
}
