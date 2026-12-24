import type { Metadata } from 'next'
import { PageBody, PageHeader, PageTitle } from '@/components/layout/Page'
import { apiClient } from '@/lib/api-client'
import { getSession } from '@/lib/session'
import { openingTitle } from '@/lib/diagnosis'
import { getI18n } from '@/i18n/server'
import { formatDate, formatNumber, type DateOptions } from '@/i18n/format'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n()
  return { title: t.admin.requests.title }
}

const DATE: DateOptions = { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }

// "I want this course" votes from the diagnosis: which course to write next. The admin layout
// lets only admins in; the API checks the role again.
export default async function CourseRequestsPage() {
  const [session, { t, locale }] = await Promise.all([getSession(), getI18n()])
  const text = t.admin.requests
  const ranking = await apiClient.admin.courseRequests(session?.apiToken ?? '')

  return (
    <div className="flex-1">
      <PageHeader>
        <PageTitle subtitle={t.common.nav.admin}>{text.title}</PageTitle>
      </PageHeader>

      <PageBody className="mx-auto w-full max-w-3xl space-y-6">
        <p className="text-caption text-ink-700 leading-relaxed">{text.intro}</p>

        <section className="rounded-[14px] border border-border-default bg-surface-card shadow-sm overflow-hidden">
          {ranking.length === 0 ? (
            <p className="p-5 sm:p-6 text-caption text-ink-600">{text.empty}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-caption">
                <thead className="bg-surface-sunken text-caption text-ink-600">
                  <tr>
                    <th className="px-4 sm:px-5 py-3 font-semibold">{text.opening}</th>
                    <th className="px-3 py-3 font-semibold text-right">{text.last30}</th>
                    <th className="px-3 py-3 font-semibold text-right">{text.total}</th>
                    <th className="px-3 py-3 font-semibold text-right">{text.players}</th>
                    <th className="px-4 sm:px-5 py-3 font-semibold text-right">{text.last}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {ranking.map((row) => (
                    <tr key={`${row.family}-${row.color}`}>
                      <td className="px-4 sm:px-5 py-3 text-ink-900">{openingTitle(row.family, row.color, t.diagnosis.sentences, locale)}</td>
                      <td className="px-3 py-3 font-display oldstyle-nums text-body text-right text-ink-900">{formatNumber(locale, row.last30Days)}</td>
                      <td className="px-3 py-3 font-display oldstyle-nums text-body text-right text-ink-700">{formatNumber(locale, row.total)}</td>
                      <td className="px-3 py-3 font-display oldstyle-nums text-body text-right text-ink-700">{formatNumber(locale, row.signedInPlayers)}</td>
                      <td className="px-4 sm:px-5 py-3 text-right text-ink-600 whitespace-nowrap">{formatDate(locale, row.lastRequestedAt, DATE)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </PageBody>
    </div>
  )
}
