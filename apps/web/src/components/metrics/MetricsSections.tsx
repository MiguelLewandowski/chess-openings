import type { ProductMetrics, DailyMetrics, FunnelStep, FunnelStepKey, LessonDropOff, CourseUsage, RetentionCohort } from '@chess-openings/domain'
import type { Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'
import { format, formatDate, formatNumber, type DateOptions } from '@/i18n/format'
import { Badge } from '@/components/ui'
import { barShare, retentionShare } from '@/lib/metrics-view'
import { cn } from '@/lib/cn'

type Text = Messages['admin']['metrics']

const DAY: DateOptions = { day: 'numeric', month: 'short', timeZone: 'UTC' }
// Days are calendar days (YYYY-MM-DD): read at noon UTC so no time zone moves them.
export const dayLabel = (locale: Locale, day: string) => formatDate(locale, `${day}T12:00:00Z`, DAY)
const percent = (locale: Locale, rate: number) => formatNumber(locale, rate, { style: 'percent', maximumFractionDigits: 0 })

const STEP_LABEL: Record<FunnelStepKey, Extract<keyof Text, `step${string}`>> = {
  visitors: 'stepVisitors',
  startedLesson: 'stepStartedLesson',
  completedLesson: 'stepCompletedLesson',
  returnedDay1: 'stepReturnedDay1',
  returnedWeek1: 'stepReturnedWeek1',
}

const CARD = 'rounded-[14px] border border-border-default bg-surface-card shadow-sm'

// The funnel: one bar per step, one hue, the count at the tip and the share of the previous
// step under it. The step that loses the most is marked with a word, not only a color.
export function Funnel({ funnel, worst, text, locale }: { funnel: FunnelStep[]; worst: FunnelStepKey | null; text: Text; locale: Locale }) {
  const counts = funnel.map((step) => step.count)
  return (
    <ol className="space-y-4">
      {funnel.map((step, index) => {
        const label = text[STEP_LABEL[step.key]]
        const share = barShare(step.count, counts)
        return (
          <li key={step.key} className="grid gap-1.5">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-caption sm:text-caption text-ink-800">
                <span className="text-ink-500 tabular-nums mr-2">{index + 1}</span>
                {label}
              </span>
              {step.key === worst ? <Badge tone="warning">{text.biggestDrop}</Badge> : null}
            </div>
            <div className="flex items-center gap-3">
              <div className="relative h-6 flex-1 bg-surface-sunken/70 rounded-r-[4px]" role="img" aria-label={`${label}: ${formatNumber(locale, step.count)}`}>
                <div
                  className="absolute inset-y-0 left-0 rounded-r-[4px] bg-accent transition-[width]"
                  style={{ width: `${Math.max(share * 100, step.count > 0 ? 1 : 0)}%` }}
                  title={`${label}: ${formatNumber(locale, step.count)}`}
                />
              </div>
              <span className="w-14 text-right text-body font-semibold text-ink-900">{formatNumber(locale, step.count)}</span>
            </div>
            {step.rateFromPrevious !== null ? (
              <span className="text-caption text-ink-600">{format(text.ofPrevious, { rate: percent(locale, step.rateFromPrevious) })}</span>
            ) : index > 0 && step.count > funnel[index - 1].count ? (
              <span className="text-caption text-ink-600">{text.moreThanVisits}</span>
            ) : null}
          </li>
        )
      })}
    </ol>
  )
}

type DailyField = Exclude<keyof DailyMetrics, 'day'>

// A stat tile: the period's total and a column per day (the last one in the accent), so the
// trend reads at a glance. Every value is also in the day-by-day table below.
export function StatTile({ label, field, daily, total, locale }: { label: string; field: DailyField; daily: DailyMetrics[]; total: number; locale: Locale }) {
  const values = daily.map((row) => row[field])
  const max = Math.max(1, ...values)
  return (
    <div className={cn(CARD, 'p-4 flex flex-col gap-2 min-w-0')}>
      <span className="text-caption text-ink-600">{label}</span>
      <span className="text-title leading-none font-semibold text-ink-900">{formatNumber(locale, total)}</span>
      <div className="flex h-8 items-end gap-px" aria-hidden>
        {daily.map((row, index) => (
          <div
            key={row.day}
            title={`${dayLabel(locale, row.day)}: ${formatNumber(locale, row[field])}`}
            className={cn('flex-1 rounded-t-[2px]', index === daily.length - 1 ? 'bg-accent' : 'bg-ink-300')}
            style={{ height: `${row[field] > 0 ? Math.max((row[field] / max) * 100, 8) : 0}%` }}
          />
        ))}
      </div>
    </div>
  )
}

export function DailyTable({ daily, text, locale }: { daily: DailyMetrics[]; text: Text; locale: Locale }) {
  const columns: [DailyField, string][] = [
    ['visitors', text.totalVisitors],
    ['demosDone', text.totalDemos],
    ['diagnoses', text.totalDiagnoses],
    ['guestAccounts', text.totalGuestAccounts],
    ['signups', text.totalSignups],
    ['lessonsCompleted', text.totalLessonsCompleted],
    ['reviews', text.totalReviews],
  ]
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] text-left text-caption">
        <thead className="bg-surface-sunken text-caption text-ink-600">
          <tr>
            <th className="px-4 py-2.5 font-semibold" />
            {columns.map(([field, label]) => (
              <th key={field} className="px-3 py-2.5 font-semibold text-right">{label}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border-subtle">
          {[...daily].reverse().map((row) => (
            <tr key={row.day}>
              <td className="px-4 py-2 text-ink-700 whitespace-nowrap">{dayLabel(locale, row.day)}</td>
              {columns.map(([field]) => (
                <td key={field} className="px-3 py-2 text-right tabular-nums text-ink-900">{formatNumber(locale, row[field])}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// Where the visitors came from: a list, with the share of the visits whose origin is known.
export function SourcesTable({ sources, text, locale }: { sources: ProductMetrics['sources']; text: Text; locale: Locale }) {
  if (sources.length === 0) return <p className="p-5 text-caption text-ink-600">{text.sourcesEmpty}</p>
  const total = sources.reduce((sum, row) => sum + row.visitors, 0)
  return (
    <table className="w-full text-left text-caption">
      <thead className="bg-surface-sunken text-ink-600">
        <tr>
          <th className="px-4 py-2.5 font-semibold">{text.source}</th>
          <th className="px-3 py-2.5 text-right font-semibold">{text.totalVisitors}</th>
          <th className="px-4 py-2.5 text-right font-semibold">%</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-border-subtle">
        {sources.map((row) => (
          <tr key={row.source}>
            <td className="px-4 py-2 text-ink-900">{text.sources[row.source]}</td>
            <td className="px-3 py-2 text-right tabular-nums text-ink-900">{formatNumber(locale, row.visitors)}</td>
            <td className="px-4 py-2 text-right tabular-nums text-ink-700">{percent(locale, row.visitors / total)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

// Weekly cohorts as a heat table: one hue, lighter = fewer came back. The share is printed in
// every cell that has one, so the color never carries the number alone.
export function RetentionTable({ retention, text, locale }: { retention: RetentionCohort[]; text: Text; locale: Locale }) {
  const columns = retention[0]?.weeks.length ?? 0
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[520px] text-caption border-separate border-spacing-[2px]">
        <thead className="text-caption text-ink-600">
          <tr>
            <th className="px-2 py-2 text-left font-semibold">{text.cohort}</th>
            <th className="px-2 py-2 text-right font-semibold">{text.people}</th>
            {Array.from({ length: columns }, (_, i) => (
              <th key={i} className="px-2 py-2 text-center font-semibold">{format(text.weekN, { n: i + 1 })}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {[...retention].reverse().map((cohort) => (
            <tr key={cohort.weekStart}>
              <td className="px-2 py-2 text-ink-700 whitespace-nowrap">{dayLabel(locale, cohort.weekStart)}</td>
              <td className="px-2 py-2 text-right tabular-nums text-ink-900">{formatNumber(locale, cohort.size)}</td>
              {cohort.weeks.map((cell, i) => {
                const share = retentionShare(cell)
                if (share === null || !cell) return <td key={i} className="rounded-[4px] bg-surface-sunken/60" aria-label="—" />
                const strong = share >= 0.5
                return (
                  <td
                    key={i}
                    title={format(text.retentionCell, { returned: formatNumber(locale, cell.returned), eligible: formatNumber(locale, cell.eligible) })}
                    className={cn('rounded-[4px] px-2 py-2 text-center tabular-nums font-semibold', strong ? 'text-on-accent' : 'text-ink-900')}
                    style={{ backgroundColor: `color-mix(in oklab, var(--color-accent) ${Math.round(12 + share * 88)}%, var(--color-surface-card))` }}
                  >
                    {percent(locale, share)}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function DropOffTable({ rows, text, locale }: { rows: LessonDropOff[]; text: Text; locale: Locale }) {
  if (rows.length === 0) return <p className="p-5 text-caption text-ink-600">{text.dropOffEmpty}</p>
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[480px] text-left text-caption">
        <thead className="bg-surface-sunken text-caption text-ink-600">
          <tr>
            <th className="px-4 py-2.5 font-semibold">{text.lesson}</th>
            <th className="px-3 py-2.5 font-semibold text-right">{text.stopped}</th>
            <th className="px-3 py-2.5 font-semibold text-right">{text.leftAfter}</th>
            <th className="px-3 py-2.5 font-semibold text-right">{text.started}</th>
            <th className="px-4 py-2.5 font-semibold text-right">{text.completed}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border-subtle">
          {rows.map((row) => (
            <tr key={row.lessonId}>
              <td className="px-4 py-2.5">
                <span className="block text-ink-900">{row.lessonTitle}</span>
                <span className="block text-caption text-ink-500">{row.course}</span>
              </td>
              <td className="px-3 py-2.5 text-right tabular-nums font-semibold text-ink-900">
                {formatNumber(locale, row.stopped)}
                {row.started > 0 ? <span className="ml-1 font-normal text-caption text-ink-500">({percent(locale, row.stopped / row.started)})</span> : null}
              </td>
              <td className="px-3 py-2.5 text-right tabular-nums text-ink-700">{formatNumber(locale, row.leftAfter)}</td>
              <td className="px-3 py-2.5 text-right tabular-nums text-ink-700">{formatNumber(locale, row.started)}</td>
              <td className="pl-3 pr-4 py-2.5 text-right tabular-nums text-ink-700">{formatNumber(locale, row.completed)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function CoursesTable({ rows, text, locale }: { rows: CourseUsage[]; text: Text; locale: Locale }) {
  if (rows.length === 0) return <p className="p-5 text-caption text-ink-600">{text.coursesEmpty}</p>
  const max = Math.max(1, ...rows.map((row) => row.learners))
  return (
    <ul className="divide-y divide-border-subtle">
      {rows.map((row) => (
        <li key={row.course} className="px-4 py-3 grid gap-1.5">
          <div className="flex items-baseline justify-between gap-3 text-caption">
            <span className="text-ink-900 min-w-0 truncate">{row.course}</span>
            <span className="tabular-nums text-ink-900 font-semibold whitespace-nowrap">
              {formatNumber(locale, row.learners)} <span className="font-normal text-ink-500">{text.learners.toLowerCase()}</span>
            </span>
          </div>
          <div className="h-2 rounded-full bg-surface-sunken" aria-hidden>
            <div className="h-2 rounded-full bg-accent" style={{ width: `${(row.learners / max) * 100}%` }} />
          </div>
          <span className="text-caption text-ink-500">{formatNumber(locale, row.practices)} {text.practices.toLowerCase()}</span>
        </li>
      ))}
    </ul>
  )
}
