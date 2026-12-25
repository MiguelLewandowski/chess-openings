import type { Metadata } from 'next'
import Link from 'next/link'
import { missingToSell } from '@chess-openings/domain'
import { PageBody, PageHeader, PageTitle } from '@/components/layout/Page'
import { CourseTabs } from '@/components/admin/CourseTabs'
import { apiClient } from '@/lib/api-client'
import { getSession } from '@/lib/session'
import { getI18n } from '@/i18n/server'
import { plural } from '@/i18n/format'
import { CourseState } from './CourseState'
import { OfferForm, VideosForm } from './OfferForm'
import { PriceForm } from './PriceForm'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n()
  return { title: t.courses.admin.title }
}

const linkClass = 'text-caption font-semibold text-accent hover:underline underline-offset-4'

// Every course, drafts included. The admin layout lets only admins in; the API checks the role again.
export default async function CoursesPage({ searchParams }: { searchParams: Promise<{ curso?: string }> }) {
  const [{ curso }, session, { t, locale }] = await Promise.all([searchParams, getSession(), getI18n()])
  const text = t.courses.admin
  const token = session?.apiToken ?? ''
  const courses = (await apiClient.admin.courses(token)).filter((course) => !course.isTutorial)
  const selected = courses.find((course) => course.course === curso) ?? courses.find((course) => course.status === 'DRAFT') ?? courses[0]
  const [content, checkout, prices] = await Promise.all([
    selected ? apiClient.admin.courseContent(selected.course, token) : null,
    apiClient.admin.checkout(token),
    apiClient.admin.checkoutPrices(token),
  ])
  // A purchase needs both: the key opens the page to pay, and the signed notice delivers the course.
  const mode = checkout.noticesReady ? checkout.mode : 'OFF'
  const price = prices.find(({ course }) => course === selected?.course) ?? null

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
            <CourseState key={selected.course} course={selected.course} status={selected.status} previewKey={selected.previewKey} missing={missingToSell(selected.mode, content?.offer ?? null, mode !== 'OFF' && price !== null && price.calledOffAt === null)} />
            <p className="mt-6 flex flex-wrap gap-x-6 gap-y-2 border-t border-border-subtle pt-4">
              {/* A draft by its link: what the teacher who gets it sees. */}
              <Link href={selected.status === 'DRAFT' && selected.previewKey ? `/previa/${selected.previewKey}` : `/openings/${selected.course}`} className={linkClass}>
                {text.openCourse}
              </Link>
              <Link href={`/admin/codigos?curso=${encodeURIComponent(selected.course)}`} className={linkClass}>
                {text.manageAccess}
              </Link>
              <Link href={`/admin/cursos/relatorio?curso=${encodeURIComponent(selected.course)}`} className={linkClass}>
                {t.courses.report.link}
              </Link>
            </p>
          </section>
        )}

        {selected && content && (
          <>
            <section className="rounded-[14px] border border-border-default bg-surface-card p-5 sm:p-6 shadow-sm">
              <h2 className="font-display font-semibold text-sub text-ink-900">{t.courses.offer.title}</h2>
              <p className="mt-1 text-caption text-ink-600">{t.courses.offer.intro}</p>
              <OfferForm key={selected.course} course={selected.course} offer={content.offer} />
            </section>

            {(mode !== 'OFF' || price) && (
              <section className="rounded-[14px] border border-border-default bg-surface-card p-5 sm:p-6 shadow-sm">
                <h2 className="font-display font-semibold text-sub text-ink-900">{t.checkoutAdmin.price.title}</h2>
                <p className="mt-1 text-caption text-ink-600">{t.checkoutAdmin.price.intro}</p>
                <PriceForm key={selected.course} course={selected.course} price={price} mode={mode} />
              </section>
            )}

            <details className="rounded-[14px] border border-border-default bg-surface-card p-5 sm:p-6 shadow-sm">
              <summary className="cursor-pointer font-display font-semibold text-sub text-ink-900">{t.courses.offer.videosTitle}</summary>
              <p className="mt-1 text-caption text-ink-600">{t.courses.offer.videosIntro}</p>
              <VideosForm key={selected.course} lessons={content.lessons} />
            </details>
          </>
        )}
      </PageBody>
    </div>
  )
}
