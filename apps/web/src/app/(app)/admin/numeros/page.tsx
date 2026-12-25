import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { METRICS_PERIODS } from '@chess-openings/domain'
import { PageBody, PageHeader, PageTitle } from '@/components/layout/Page'
import { CourseLadders } from '@/components/metrics/CourseLadders'
import { CoursesTable, DailyTable, DropOffTable, Funnel, RetentionTable, SourcesTable, StatTile, dayLabel } from '@/components/metrics/MetricsSections'
import { apiClient } from '@/lib/api-client'
import { getSession } from '@/lib/session'
import { biggestDrop, parsePeriod } from '@/lib/metrics-view'
import { cn } from '@/lib/cn'
import { getI18n } from '@/i18n/server'
import { format, formatNumber } from '@/i18n/format'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n()
  return { title: t.admin.metrics.title }
}

const CARD = 'rounded-[14px] border border-border-default bg-surface-card shadow-sm'

// The owner's numbers: the funnel first, the rest below. The API checks the role again.
export default async function MetricsPage({ searchParams }: { searchParams: Promise<{ dias?: string | string[] }> }) {
  const [session, { t, locale }, query] = await Promise.all([getSession(), getI18n(), searchParams])
  // The admin layout redirects too, but layout and page render in parallel: without this the
  // page's 403 could win the race and show the error screen instead of the redirect.
  if (session?.role !== 'ADMIN') redirect('/painel')
  const text = t.admin.metrics
  const days = parsePeriod(query.dias)
  const [metrics, ladders] = await Promise.all([apiClient.admin.metrics(days, session.apiToken), apiClient.admin.courseLadders(days, session.apiToken)])
  const tracking = metrics.trackingSince.visits

  return (
    <div className="flex-1">
      <PageHeader>
        <PageTitle subtitle={t.common.nav.admin}>{text.title}</PageTitle>
      </PageHeader>

      <PageBody className="mx-auto w-full max-w-5xl space-y-8">
        <div className="space-y-3">
          <p className="max-w-2xl text-caption text-ink-700 leading-relaxed">{text.intro}</p>
          <nav aria-label={text.period} className="inline-flex rounded-full border border-border-default bg-surface-card p-1">
            {METRICS_PERIODS.map((option) => (
              <Link
                key={option}
                href={`/admin/numeros?dias=${option}`}
                aria-current={option === days ? 'page' : undefined}
                className={cn(
                  'rounded-full px-3.5 py-1.5 text-caption font-semibold transition-colors',
                  option === days ? 'bg-accent text-on-accent' : 'text-ink-700 hover:bg-surface-sunken',
                )}
              >
                {format(text.lastDays, { days: option })}
              </Link>
            ))}
          </nav>
          <p className="text-caption text-ink-500">
            {tracking ? format(text.trackingSince, { date: dayLabel(locale, tracking) }) : text.notTrackingYet}
          </p>
        </div>

        <section aria-labelledby="funil" className={cn(CARD, 'p-5 sm:p-7 space-y-5')}>
          <div className="space-y-1">
            <h2 id="funil" className="font-display text-sub sm:text-sub font-semibold text-ink-900">{text.funnelTitle}</h2>
            <p className="text-caption text-ink-600 max-w-2xl">{text.funnelNote}</p>
          </div>
          <Funnel funnel={metrics.funnel} worst={biggestDrop(metrics.funnel)} text={text} locale={locale} />
          <p className="border-t border-border-subtle pt-4 text-caption text-ink-800">
            {format(text.registration, { registered: formatNumber(locale, metrics.registration.registered), accounts: formatNumber(locale, metrics.registration.accounts) })}
          </p>
        </section>

        <CourseLadders ladders={ladders} t={t.admin} locale={locale} />

        <section aria-labelledby="dia-a-dia" className="space-y-3">
          <h2 id="dia-a-dia" className="font-display text-sub font-semibold text-ink-900">{text.dailyTitle}</h2>
          <div className="grid grid-cols-2 gap-3 @2xl:grid-cols-3 @4xl:grid-cols-4">
            <StatTile label={text.totalVisitors} field="visitors" daily={metrics.daily} total={metrics.totals.visitors} locale={locale} />
            <StatTile label={text.totalDemos} field="demosDone" daily={metrics.daily} total={metrics.totals.demosDone} locale={locale} />
            <StatTile label={text.totalDiagnoses} field="diagnoses" daily={metrics.daily} total={metrics.totals.diagnoses} locale={locale} />
            <StatTile label={text.totalGuestAccounts} field="guestAccounts" daily={metrics.daily} total={metrics.totals.guestAccounts} locale={locale} />
            <StatTile label={text.totalSignups} field="signups" daily={metrics.daily} total={metrics.totals.signups} locale={locale} />
            <StatTile label={text.totalLessonsCompleted} field="lessonsCompleted" daily={metrics.daily} total={metrics.totals.lessonsCompleted} locale={locale} />
            <StatTile label={text.totalReviews} field="reviews" daily={metrics.daily} total={metrics.totals.reviews} locale={locale} />
          </div>
          <details className={cn(CARD, 'overflow-hidden')}>
            <summary className="cursor-pointer px-4 py-3 text-caption font-semibold text-ink-800">
              {format(text.dailyCaption, { label: text.dailyTitle, from: dayLabel(locale, metrics.from), to: dayLabel(locale, metrics.to) })}
            </summary>
            <DailyTable daily={metrics.daily} text={text} locale={locale} />
          </details>
        </section>

        <section aria-labelledby="origem" className="max-w-xl space-y-3">
          <h2 id="origem" className="font-display text-sub font-semibold text-ink-900">{text.sourcesTitle}</h2>
          <div className={cn(CARD, 'overflow-hidden')}>
            <SourcesTable sources={metrics.sources} text={text} locale={locale} />
          </div>
        </section>

        <section aria-labelledby="retencao" className="space-y-3">
          <h2 id="retencao" className="font-display text-sub font-semibold text-ink-900">{text.retentionTitle}</h2>
          <p className="text-caption text-ink-600 max-w-2xl">{text.retentionIntro}</p>
          <div className={cn(CARD, 'p-2 sm:p-3')}>
            <RetentionTable retention={metrics.retention} text={text} locale={locale} />
          </div>
        </section>

        <div className="grid gap-8 @4xl:grid-cols-[3fr_2fr]">
          <section aria-labelledby="onde-param" className="space-y-3 min-w-0">
            <h2 id="onde-param" className="font-display text-sub font-semibold text-ink-900">{text.dropOffTitle}</h2>
            <p className="text-caption text-ink-600">{text.dropOffIntro}</p>
            <div className={cn(CARD, 'overflow-hidden')}>
              <DropOffTable rows={metrics.dropOff} text={text} locale={locale} />
            </div>
          </section>
          <section aria-labelledby="cursos" className="space-y-3 min-w-0">
            <h2 id="cursos" className="font-display text-sub font-semibold text-ink-900">{text.coursesTitle}</h2>
            <div className={cn(CARD, 'overflow-hidden')}>
              <CoursesTable rows={metrics.courses} text={text} locale={locale} />
            </div>
          </section>
        </div>

        <details className={cn(CARD, 'p-4 sm:p-5')}>
          <summary className="cursor-pointer text-caption font-semibold text-ink-800">{text.definitionsTitle}</summary>
          <ul className="mt-3 space-y-2 text-caption text-ink-700 leading-relaxed list-disc pl-5">
            {[text.defVisitors, text.defVisitorEvents, text.defSources, text.defStarted, text.defCompleted, text.defRegistered, text.defReturned, text.defReviews, text.defExcluded].map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </details>
      </PageBody>
    </div>
  )
}
