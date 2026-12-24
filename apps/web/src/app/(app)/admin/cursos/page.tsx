import type { Metadata } from 'next'
import Link from 'next/link'
import { PageBody, PageHeader, PageTitle } from '@/components/layout/Page'
import { CourseTabs } from '@/components/admin/CourseTabs'
import { apiClient } from '@/lib/api-client'
import { getSession } from '@/lib/session'
import { getI18n } from '@/i18n/server'
import { plural } from '@/i18n/format'
import { CourseState } from './CourseState'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n()
  return { title: t.courses.admin.title }
}

const linkClass = 'text-caption font-semibold text-accent hover:underline underline-offset-4'

// Every course, drafts included. The admin layout lets only admins in; the API checks the role again.
export default async function CoursesPage({ searchParams }: { searchParams: Promise<{ curso?: string }> }) {
  const [{ curso }, session, { t, locale }] = await Promise.all([searchParams, getSession(), getI18n()])
  const text = t.courses.admin
  const courses = (await apiClient.admin.courses(session?.apiToken ?? '')).filter((course) => !course.isTutorial)
  const selected = courses.find((course) => course.course === curso) ?? courses.find((course) => course.status === 'DRAFT') ?? courses[0]

  return (
    <div className="flex-1">
      <PageHeader>
        <PageTitle subtitle={t.common.nav.admin}>{text.title}</PageTitle>
      </PageHeader>

      <PageBody className="mx-auto w-full max-w-3xl space-y-8">
        <p className="text-caption text-ink-700 leading-relaxed">{selected ? text.intro : text.empty}</p>

        <CourseTabs
          label={text.title}
          basePath="/admin/cursos"
          selected={selected?.course}
          courses={courses.map(({ course, name, status }) => ({ course, name, note: status === 'DRAFT' ? text.draft : text.published }))}
        />

        {selected && (
          <section className="rounded-[14px] border border-border-default bg-surface-card p-5 sm:p-6 shadow-sm">
            <h2 className="font-display font-semibold text-sub text-ink-900">{selected.name}</h2>
            <p className="mt-1 text-caption text-ink-600">
              {plural(locale, selected.lessonCount, text.lessons)}, {selected.holders === 0 ? text.noHolders : plural(locale, selected.holders, text.holders)}
            </p>
            <CourseState key={selected.course} course={selected.course} status={selected.status} previewKey={selected.previewKey} />
            <p className="mt-6 flex flex-wrap gap-x-6 gap-y-2 border-t border-border-subtle pt-4">
              {/* An admin opens a draft by its link, like everyone. */}
              <Link href={selected.status === 'DRAFT' && selected.previewKey ? `/previa/${selected.previewKey}` : `/openings/${selected.course}`} className={linkClass}>
                {text.openCourse}
              </Link>
              <Link href={`/admin/codigos?curso=${encodeURIComponent(selected.course)}`} className={linkClass}>
                {text.manageAccess}
              </Link>
            </p>
          </section>
        )}
      </PageBody>
    </div>
  )
}
