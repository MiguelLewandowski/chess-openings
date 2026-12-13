import type { Metadata } from 'next'
import Link from 'next/link'
import { PageBody, PageHeader, PageTitle } from '@/components/layout/Page'
import { apiClient } from '@/lib/api-client'
import { getSession } from '@/lib/session'
import { cn } from '@/lib/cn'
import { getI18n } from '@/i18n/server'
import { format, formatDate } from '@/i18n/format'
import { AccessModeForm, CodesCsvButton, CourseAccessForm, GenerateCodesForm } from './AccessAdmin'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n()
  return { title: t.access.admin.title }
}

// The admin layout already lets only admins in; the API checks the role again on every call.
export default async function AccessCodesPage({ searchParams }: { searchParams: Promise<{ curso?: string }> }) {
  const [{ curso }, session, { t, locale }] = await Promise.all([searchParams, getSession(), getI18n()])
  const { admin } = t.access
  const token = session?.apiToken ?? ''

  // The catalog shows a family as one entry whose slug is the family: exactly the course key.
  const courses = (await apiClient.openings.findAll(token)).filter((opening) => !opening.isTutorial)
  const selected = courses.find((course) => course.slug === curso) ?? courses[0]
  const codes = selected ? await apiClient.admin.listCodes(selected.slug, token) : []

  return (
    <div className="flex-1">
      <PageHeader>
        <PageTitle subtitle={t.common.nav.admin}>{admin.title}</PageTitle>
      </PageHeader>

      <PageBody className="mx-auto w-full max-w-3xl space-y-8">
        <p className="text-[15px] text-ink-700 leading-relaxed">{admin.intro}</p>

        <nav aria-label={admin.course} className="flex flex-wrap gap-2">
          {courses.map((course) => (
            <Link
              key={course.slug}
              href={`/admin/codigos?curso=${encodeURIComponent(course.slug)}`}
              aria-current={course.slug === selected?.slug ? 'page' : undefined}
              className={cn(
                'inline-flex items-center gap-2 h-9 px-3.5 rounded-full border text-[13px] font-semibold transition-colors',
                course.slug === selected?.slug
                  ? 'border-accent bg-accent-soft text-accent'
                  : 'border-border-default bg-surface-card text-ink-700 hover:border-border-strong',
              )}
            >
              {course.name}
              <span className="font-normal text-ink-500">{course.access.mode === 'PAID' ? admin.paid : admin.free}</span>
            </Link>
          ))}
        </nav>

        {selected && (
          <>
            <section className="rounded-[14px] border border-border-default bg-surface-card p-5 sm:p-6 shadow-sm">
              <h2 className="font-display font-semibold text-[24px] text-ink-900">{selected.name}</h2>
              <AccessModeForm
                key={selected.slug}
                course={selected.slug}
                mode={selected.access.mode}
                freeLessonCount={selected.access.freeLessonCount}
              />
            </section>

            <section className="rounded-[14px] border border-border-default bg-surface-card p-5 sm:p-6 shadow-sm">
              <h2 className="font-display font-semibold text-[22px] text-ink-900">{admin.generateTitle}</h2>
              <GenerateCodesForm key={selected.slug} course={selected.slug} />
            </section>

            <section className="rounded-[14px] border border-border-default bg-surface-card p-5 sm:p-6 shadow-sm">
              <div className="flex flex-wrap items-baseline justify-between gap-3">
                <h2 className="font-display font-semibold text-[22px] text-ink-900">{admin.listTitle}</h2>
                {codes.length > 0 && <CodesCsvButton codes={codes} fileName={`codigos-${selected.slug}.csv`} />}
              </div>
              {codes.length === 0 ? (
                <p className="mt-3 text-[14px] text-ink-600">{admin.empty}</p>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full min-w-[600px] text-left text-[14px]">
                    <thead className="text-[12px] text-ink-500">
                      <tr className="border-b border-border-subtle">
                        <th className="py-2 pr-4 font-semibold">{admin.code}</th>
                        <th className="py-2 pr-4 font-semibold">Usos</th>
                        <th className="py-2 pr-4 font-semibold">{admin.expires}</th>
                        <th className="py-2 font-semibold">Nota</th>
                      </tr>
                    </thead>
                    <tbody>
                      {codes.map((code) => (
                        <tr key={code.code} className="border-b border-border-subtle last:border-0 align-top">
                          <td className="py-2.5 pr-4 font-mono text-ink-900 whitespace-nowrap">{code.code}</td>
                          <td className="py-2.5 pr-4 text-ink-700 whitespace-nowrap">
                            {format(admin.used, { used: code.usedCount, max: code.maxUses })}
                            {code.redeemedBy.length > 0 && <span className="block text-[12px] text-ink-500">{code.redeemedBy.join(', ')}</span>}
                          </td>
                          <td className="py-2.5 pr-4 text-ink-700 whitespace-nowrap">{code.expiresAt ? formatDate(locale, code.expiresAt, { timeZone: 'UTC' }) : admin.never}</td>
                          <td className="py-2.5 text-ink-600">{code.note}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="rounded-[14px] border border-border-default bg-surface-card p-5 sm:p-6 shadow-sm">
              <h2 className="font-display font-semibold text-[22px] text-ink-900">{admin.grantTitle}</h2>
              <CourseAccessForm key={selected.slug} course={selected.slug} />
            </section>
          </>
        )}
      </PageBody>
    </div>
  )
}
