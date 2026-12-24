import type { OpeningStat } from '@chess-openings/domain'
import { percent } from '@/lib/diagnosis'
import { marginPoints, pointsText } from '@/lib/diagnosis-visual'
import { format } from '@/i18n/format'
import type { Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'

type DiagnosisText = Messages['diagnosis']

// Color is a claim: only a gap beyond luck gets one.
const VERDICT_COLOR = { below: 'var(--diag-loss)', above: 'var(--diag-gain)', chance: 'var(--color-ink-700)' } as const

/** A template cut at {played} and {course}, the two moves set apart like in a chess book. */
export function WithMoves({ template, played, course }: { template: string; played: string; course: string }) {
  return (
    <>
      {template.split(/(\{played\}|\{course\})/).map((piece, index) => {
        if (piece === '{played}') return <b key={index} className="font-semibold whitespace-nowrap text-ink-900">{played}</b>
        if (piece === '{course}') return <b key={index} className="font-semibold whitespace-nowrap text-(--diag-gain)">{course}</b>
        return piece
      })}
    </>
  )
}

/** The points made against the points predicted, on a line from 0 to 100%, over the 95% band. */
export function ScoreRuler({ stat, t, locale }: { stat: OpeningStat; t: DiagnosisText; locale: Locale }) {
  const v = t.visual
  const at = (share: number) => Math.max(0, Math.min(100, share * 100))
  const score = percent(locale, stat.score)
  const expected = percent(locale, stat.expectedScore)
  const margin = pointsText(marginPoints(stat), t, locale)
  const low = at(stat.score - stat.marginOfError)
  const color = VERDICT_COLOR[stat.verdict]

  return (
    <div role="img" aria-label={format(v.rulerLabel, { score, expected, margin })}>
      <div aria-hidden>
        <div className="relative h-9">
          <div className="absolute top-1/2 h-4 -translate-y-1/2 bg-(--diag-band)" style={{ left: `${low}%`, width: `${at(stat.score + stat.marginOfError) - low}%` }} />
          <div className="absolute inset-x-0 top-1/2 h-px bg-ink-400" />
          {[0, 25, 50, 75, 100].map((p) => (
            <div key={p} className="absolute top-1/2 h-2.5 w-px -translate-x-1/2 -translate-y-1/2 bg-ink-400" style={{ left: `${p}%` }} />
          ))}
          <div className="absolute inset-y-0 w-[3px] -translate-x-1/2 border border-ink-900 bg-surface-card" style={{ left: `${at(stat.expectedScore)}%` }} />
          <div className="absolute inset-y-0 w-[5px] -translate-x-1/2" style={{ left: `${at(stat.score)}%`, background: color }} />
        </div>
        <p className="mt-1.5 flex flex-wrap items-center gap-x-5 gap-y-1 font-display text-body text-ink-700">
          <span className="flex items-center gap-2">
            <span className="h-4 w-[5px]" style={{ background: color }} />
            {format(v.rulerScored, { score })}
          </span>
          <span className="flex items-center gap-2">
            <span className="h-4 w-[5px] border border-ink-900 bg-surface-card" />
            {format(v.rulerExpected, { expected })}
          </span>
          <span className="flex items-center gap-2">
            <span className="h-3 w-5 bg-(--diag-band)" />
            {format(v.rulerMargin, { margin })}
          </span>
        </p>
      </div>
    </div>
  )
}
