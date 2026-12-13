import type { OpeningStat } from '@chess-openings/domain'
import { cn } from '@/lib/cn'
import { chartGroups, formatPoints, pointsText, type ChartRow } from '@/lib/diagnosis-visual'
import { format, plural } from '@/i18n/format'
import type { Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'

const TONE_BAR: Record<ChartRow['tone'], string> = {
  below: 'bg-chart-below',
  above: 'bg-chart-above',
  chance: 'bg-chart-chance',
}
const TONE_BAND: Record<ChartRow['tone'], string> = {
  below: 'bg-chart-below/15',
  above: 'bg-chart-above/15',
  chance: 'bg-chart-chance/30',
}

/**
 * Points made minus points the ratings predicted, per opening and color: a bar from zero and,
 * behind it, the 95% interval. Openings whose gap fits in chance are drawn gray.
 */
export function PointsChart({ openings, t, locale }: { openings: OpeningStat[]; t: Messages['diagnosis']; locale: Locale }) {
  const { groups, scaleMax } = chartGroups(openings, t, locale)
  const signed = (points: number) => formatPoints(points, locale, { signed: true })
  if (groups.length === 0) return null
  const at = (points: number) => 50 + (Math.max(-scaleMax, Math.min(scaleMax, points)) / scaleMax) * 50

  return (
    <figure className="mt-10">
      <figcaption>
        <p className="font-display font-semibold text-[22px] sm:text-[26px] leading-tight text-ink-900">
          {t.visual.chartTitle}
        </p>
        <p className="mt-2 max-w-2xl text-[14px] text-ink-500 leading-relaxed">
          {t.visual.chartHelp}
        </p>
      </figcaption>

      <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-8">
        {groups.map((group) => (
          <section key={group.color} aria-label={group.title}>
            <h3 className="text-[15px] font-semibold text-ink-800">{group.title}</h3>
            <ul className="mt-3 space-y-3.5">
              {group.rows.map((row) => (
                <li
                  key={row.key}
                  title={format(t.visual.chartRowTitle, {
                    opening: row.label,
                    points: pointsText(row.diff, t, locale, { signed: true }),
                    games: plural(locale, row.games, t.sentences.games),
                    low: signed(row.low),
                    high: signed(row.high),
                  })}
                >
                  <div className="flex items-baseline justify-between gap-3 text-[14px]">
                    <span className="min-w-0 truncate text-ink-800">
                      {row.label} <span className="text-ink-400">· {row.games}</span>
                    </span>
                    <span className="font-display oldstyle-nums text-[18px] leading-none text-ink-900 shrink-0">
                      {signed(row.diff)}
                    </span>
                  </div>
                  <div className="relative mt-1.5 h-4" aria-hidden="true">
                    <div className="absolute inset-y-0 left-1/2 w-px bg-border-strong" />
                    <div
                      className={cn('absolute top-1/2 -translate-y-1/2 h-4 rounded-[4px]', TONE_BAND[row.tone])}
                      style={{ left: `${at(row.low)}%`, width: `${at(row.high) - at(row.low)}%` }}
                    />
                    <div
                      className={cn(
                        'absolute top-1/2 -translate-y-1/2 h-2',
                        TONE_BAR[row.tone],
                        row.diff < 0 ? 'rounded-l-[4px]' : 'rounded-r-[4px]',
                      )}
                      style={{ left: `${Math.min(50, at(row.diff))}%`, width: `${Math.max(0.6, Math.abs(at(row.diff) - 50))}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
            <div className="mt-2 flex justify-between text-[12px] text-ink-400 oldstyle-nums" aria-hidden="true">
              <span>{signed(-scaleMax)}</span>
              <span>{t.visual.chartAxis}</span>
              <span>{signed(scaleMax)}</span>
            </div>
          </section>
        ))}
      </div>
    </figure>
  )
}
