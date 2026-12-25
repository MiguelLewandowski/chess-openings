import type { Metadata } from 'next'
import { whatWasGoingOn } from '@chess-openings/domain'
import { PageBody, PageHeader, PageTitle } from '@/components/layout/Page'
import { apiClient } from '@/lib/api-client'
import { getSession } from '@/lib/session'
import { getI18n } from '@/i18n/server'
import { format, formatDate, plural, type DateOptions } from '@/i18n/format'
import { SolveButton } from './SolveButton'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n()
  return { title: t.appErrors.title }
}

const MOMENT: DateOptions = { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }

const capital = (text: string) => text[0].toUpperCase() + text.slice(1)

// What broke for the people using the site. The admin layout lets only admins in; the API checks
// the role again.
export default async function ErrorsPage() {
  const [session, { t, locale }] = await Promise.all([getSession(), getI18n()])
  const text = t.appErrors
  const { errors, solved } = await apiClient.admin.errors(session?.apiToken ?? '')
  const moment = (date: string) => formatDate(locale, date, MOMENT)

  return (
    <div className="flex-1">
      <PageHeader>
        <PageTitle subtitle={t.common.nav.admin}>{text.title}</PageTitle>
      </PageHeader>

      <PageBody className="mx-auto w-full max-w-3xl space-y-6">
        {errors.length === 0 ? (
          <p className="text-body text-ink-700 leading-relaxed">{solved > 0 ? text.allSolved : text.empty}</p>
        ) : (
          <>
            <p className="text-body text-ink-700 leading-relaxed">{text.intro}</p>
            <ul className="space-y-4">
              {errors.map((error) => {
                // The owner reads what the person was doing; the site's words for it are in Portuguese.
                const what = locale === 'pt' ? capital(whatWasGoingOn(error.place)) : error.place
                return (
                  <li key={error.id} className="rounded-[14px] border border-border-default bg-surface-card p-5 shadow-sm">
                    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
                      <div className="min-w-0 flex-1 basis-64">
                        <h2 className="text-body font-semibold text-ink-900 [overflow-wrap:anywhere]">{what}</h2>
                        <p className="mt-1 text-body text-ink-800">
                          {format(text.reach, {
                            people: plural(locale, error.people, text.people),
                            times: plural(locale, error.lately, text.times),
                            last: moment(error.lastSeenAt),
                          })}
                        </p>
                        {error.returnedAt && <p className="text-body text-danger">{text.returned}</p>}
                      </div>
                      <SolveButton id={error.id} what={what} />
                    </div>
                    <details className="mt-3">
                      <summary className="cursor-pointer text-body text-ink-700">{text.details}</summary>
                      <div className="mt-3 space-y-2 text-body text-ink-800 [overflow-wrap:anywhere]">
                        <p>
                          {text.where[error.origin]}: {error.place}
                        </p>
                        <p>
                          {error.kind}: {error.message}
                        </p>
                        <p>
                          {format(text.first, { date: moment(error.firstSeenAt) })} {error.version && format(text.version, { version: error.version })}
                        </p>
                        {error.trace && (
                          <pre className="whitespace-pre-wrap rounded-[6px] bg-surface-app p-3 font-mono text-caption text-ink-700 [overflow-wrap:anywhere]">{error.trace}</pre>
                        )}
                      </div>
                    </details>
                  </li>
                )
              })}
            </ul>
          </>
        )}
      </PageBody>
    </div>
  )
}
