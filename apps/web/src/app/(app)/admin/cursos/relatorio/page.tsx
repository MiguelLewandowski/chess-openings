import type { Metadata } from 'next'
import Link from 'next/link'
import { PageBody, PageHeader, PageTitle } from '@/components/layout/Page'
import { AssistantSettings, CourseQuestions } from '@/components/admin/CourseQuestions'
import { CourseTabs } from '@/components/admin/CourseTabs'
import { apiClient } from '@/lib/api-client'
import { reportMonth, shiftMonth, stopped } from '@/lib/course-month'
import { getSession } from '@/lib/session'
import { getI18n } from '@/i18n/server'
import { formatDate, formatNumber, type DateOptions } from '@/i18n/format'
import { CourseFiles, PrintAndCsv } from './ReportActions'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n()
  return { title: t.courses.report.title }
}

const MONTH: DateOptions = { month: 'long', year: 'numeric', timeZone: 'UTC' }
const linkClass = 'text-body font-semibold text-accent hover:underline underline-offset-4'

// What the author of a course gets each month: a sheet to print or send, and the course itself.
// The admin layout lets only admins in; the API checks the role again.
export default async function CourseReportPage({ searchParams }: { searchParams: Promise<{ curso?: string; mes?: string }> }) {
  const [{ curso, mes }, session, { t, locale }] = await Promise.all([searchParams, getSession(), getI18n()])
  const text = t.courses.report
  const token = session?.apiToken ?? ''
  const now = new Date()
  const month = reportMonth(mes, now)
  const next = shiftMonth(month, 1)
  const courses = (await apiClient.admin.courses(token)).filter((course) => !course.isTutorial)
  const selected = courses.find((course) => course.course === curso) ?? courses[0]
  const [report, questions] = selected
    ? await Promise.all([apiClient.admin.courseMonth(selected.course, month, token), apiClient.admin.courseQuestions(selected.course, month, token)])
    : [null, null]

  const monthName = (value: string) => formatDate(locale, `${value}-01T12:00:00Z`, MONTH)
  const monthLink = (value: string) => `/admin/cursos/relatorio?${new URLSearchParams({ curso: selected?.course ?? '', mes: value }).toString()}`
  const shown = (value: number | null) => (value === null ? text.few : formatNumber(locale, value))

  return (
    <div className="flex-1">
      <PageHeader>
        <PageTitle subtitle={t.common.nav.admin}>{text.title}</PageTitle>
      </PageHeader>

      <PageBody className="mx-auto w-full max-w-3xl space-y-8">
        <CourseTabs
          label={t.courses.admin.title}
          basePath="/admin/cursos/relatorio"
          selected={selected?.course}
          courses={courses.map(({ course, name, status }) => ({ course, name, note: status === 'DRAFT' ? t.courses.admin.draft : t.courses.admin.published }))}
        />

        {!selected || !report || !questions ? (
          <p className="text-body text-ink-700">{t.courses.admin.empty}</p>
        ) : (
          <>
            <nav aria-label={text.month} className="flex justify-between gap-4 print:hidden">
              <Link href={monthLink(shiftMonth(month, -1))} className={linkClass}>
                {monthName(shiftMonth(month, -1))}
              </Link>
              {reportMonth(next, now) === next && (
                <Link href={monthLink(next)} className={linkClass}>
                  {monthName(next)}
                </Link>
              )}
            </nav>

            <article className="print-sheet rounded-[2px] border border-border-default bg-surface-card p-5 sm:p-8 shadow-sm">
              <h2 className="font-display text-title font-semibold leading-tight text-ink-900">{report.name}</h2>
              <p className="mt-1 text-body text-ink-600">{monthName(month)}</p>

              <dl className="mt-6 divide-y divide-border-subtle border-y border-border-subtle">
                {([
                  [text.sales, report.sales],
                  [text.refunds, report.refunds],
                  [text.kept, report.kept],
                  [text.viewers, report.viewers],
                  [text.buyers, report.buyers],
                  [text.redemptions, report.redemptions],
                  [text.students, report.students],
                  [text.lessonsDone, report.lessonsDone],
                ] as const).map(([label, value]) => (
                  <div key={label} className="flex items-baseline justify-between gap-4 py-2 text-body">
                    <dt className="text-ink-700">{label}</dt>
                    <dd className="font-display oldstyle-nums font-semibold text-ink-900">{shown(value)}</dd>
                  </div>
                ))}
              </dl>

              <h3 className="mt-8 font-display text-sub font-semibold text-ink-900">{text.lessonsTitle}</h3>
              <table className="mt-2 w-full text-left text-body">
                <thead>
                  <tr className="border-b border-border-default align-bottom text-caption text-ink-600">
                    <th scope="col" className="py-2 pr-3 font-semibold">{text.lesson}</th>
                    <th scope="col" className="px-1.5 py-2 text-right font-semibold sm:px-3">{text.started}</th>
                    <th scope="col" className="px-1.5 py-2 text-right font-semibold sm:px-3">{text.completed}</th>
                    <th scope="col" className="py-2 pl-1.5 text-right font-semibold sm:pl-3">{text.stopped}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {report.lessons.map((lesson, i) => (
                    <tr key={`${i}-${lesson.title}`} className="break-inside-avoid">
                      <th scope="row" className="py-2 pr-3 font-normal text-ink-900 [overflow-wrap:anywhere]">{lesson.title}</th>
                      {lesson.started === null ? (
                        <td colSpan={3} className="py-2 text-right text-ink-600">{text.few}</td>
                      ) : (
                        <>
                          <td className="px-1.5 py-2 text-right lining-nums tabular-nums text-ink-900 sm:px-3">{shown(lesson.started)}</td>
                          <td className="px-1.5 py-2 text-right lining-nums tabular-nums text-ink-900 sm:px-3">{shown(lesson.completed)}</td>
                          <td className="py-2 pl-1.5 text-right lining-nums tabular-nums text-ink-900 sm:pl-3">{shown(stopped(lesson))}</td>
                        </>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-6 text-caption leading-relaxed text-ink-600">{text.note}</p>
            </article>

            <CourseQuestions questions={questions} />

            <PrintAndCsv course={selected.course} month={month} report={report} />

            <AssistantSettings course={selected.course} questions={questions} />

            <section className="border-t border-border-subtle pt-6 print:hidden">
              <h2 className="font-display text-sub font-semibold text-ink-900">{text.fileTitle}</h2>
              <p className="mt-1 text-body text-ink-700">{text.fileIntro}</p>
              <CourseFiles files={report.files} />
            </section>
          </>
        )}
      </PageBody>
    </div>
  )
}
