import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { BookContents } from '@/components/book/BookContents'
import { BookOpening } from '@/components/book/BookOpening'
import { BookOutcomes } from '@/components/book/BookOutcomes'
import { BookPawns } from '@/components/book/BookPawns'
import { BookSale, SALE_ID } from '@/components/book/BookSale'
import { GuestEntryButton } from '@/components/GuestButton'
import { buttonClasses } from '@/components/ui'
import { CourseAuthor } from '@/components/course/CourseAuthor'
import { PublicHeader, publicHeaderLink } from '@/components/layout/PublicHeader'
import { CourseColophon } from '@/components/legal/CourseColophon'
import { LegalLinks } from '@/components/legal/LegalLinks'
import { format, plural } from '@/i18n/format'
import { getI18n } from '@/i18n/server'
import { localizedPath } from '@/i18n/negotiate'
import { apiClient } from '@/lib/api-client'
import { bookPreview } from '@/lib/arrival-text'
import { bookOffer } from '@/lib/book-offer'
import { isOpeningBook } from '@/lib/bookshelf'
import { unlockSample } from '@/lib/course-access'
import { courseFacts } from '@/lib/course-facts'
import { courseName } from '@/lib/course-name'
import { loadBook } from '@/lib/load-arrival'
import { publicCourse } from '@/lib/public-course'

type Params = Promise<{ slug: string }>

// The same catalog for the page, its preview and the sitemap; the API client asks for it once.
async function read(params: Params) {
  const { slug } = await params
  const [catalog, book] = await Promise.all([apiClient.openings.findAll(), loadBook(slug)])
  const course = publicCourse(catalog, slug)
  return course && book ? { course, book } : null
}

// One address per book, in the language it is written in, whatever the language of the menus.
export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const [found, { t, locale }] = await Promise.all([read(params), getI18n()])
  if (!found) return {}
  const { course, book } = found
  return bookPreview({ book, canonical: localizedPath(`/openings/${course.slug}`, course.language), locale, t })
}

// A course for someone without a session, served at /openings/<slug> (see lib/public-course-path):
// the cover, what the book does, the first lesson one click away and the index. No loading.tsx:
// with one, a course that does not exist would answer 200 instead of 404.
export default async function PublicCoursePage({ params }: { params: Params }) {
  const [found, { t, locale }] = await Promise.all([read(params), getI18n()])
  if (!found) notFound()
  const { course, book } = found
  // Its pawns, how long a lesson takes, who wrote it and where it is sold come with the course
  // itself, not with the shelf. Without them the page still opens the first lesson.
  const detail = await apiClient.openings.findBySlug((await params).slug).catch(() => null)
  const offer = detail?.offer ?? null
  const { unlock, buy, author } = t.access
  const signIn = { label: t.home.header.login, href: `/login?next=${encodeURIComponent(`/openings/${course.slug}`)}` }

  const note = course.closed > 0 ? unlockSample(unlock, course.lessons - course.closed, course.lessons) : t.home.hero.free
  const aboutLines = isOpeningBook({ isTutorial: book.isTutorial, startFen: book.startFen, side: book.cover?.player ?? null })
  const outcomes = detail && <BookOutcomes outcomes={detail.outcomes} language={course.language} title={t.book.outcomes} />

  return (
    <div className="min-h-dvh bg-surface-app font-body text-ink-900">
      <PublicHeader homeLabel={t.home.header.home}>
        <Link href="/#estante" className={`${publicHeaderLink} max-sm:hidden`}>
          {t.home.header.shelf}
        </Link>
        <Link href={signIn.href} className={`${publicHeaderLink} font-semibold`}>
          {signIn.label}
        </Link>
      </PublicHeader>
      <main className="mx-auto max-w-5xl space-y-7 px-4 pb-16 pt-6 sm:space-y-8 sm:px-6 sm:pt-8 lg:px-8">
        <BookOpening
          book={bookOffer(book, locale, t)}
          promise={book.description ?? t.book.promise}
          moves={aboutLines ? (book.cover?.moves ?? null) : null}
          facts={courseFacts({ audience: detail?.audience ?? null, minutesPerLesson: detail?.minutesPerLesson ?? null, author: offer?.author?.name ?? null }, t.book.facts)}
        >
          {course.firstLesson && course.firstLabel ? (
            <div className="flex flex-col gap-x-5 gap-y-2 sm:flex-row sm:items-center">
              <GuestEntryButton
                label={format(t.book.start, { lesson: course.firstLabel })}
                variant="primary"
                size="name"
                next={course.firstLesson}
                guided
                className="md:shrink-0"
                buttonClassName="w-full sm:w-auto"
              />
              <p className="text-center text-body text-ink-600 sm:text-left">
                {course.closed > 0 && offer?.buyUrl ? (
                  <a href={`#${SALE_ID}`} className="underline decoration-border-default underline-offset-4 hover:text-ink-900">
                    {note}
                  </a>
                ) : (
                  note
                )}
              </p>
            </div>
          ) : (
            <Link href={signIn.href} className={buttonClasses({ size: 'lg' })}>
              {signIn.label}
            </Link>
          )}
        </BookOpening>
        {detail?.notebook ? (
          <BookPawns notebook={detail.notebook} t={t} locale={locale}>
            {outcomes}
          </BookPawns>
        ) : (
          outcomes
        )}
        <CourseAuthor author={offer?.author ?? null} language={course.language} t={author} />
        <BookContents groups={course.index} language={course.language} locale={locale} t={t} />
        {course.closed > 0 && (
          <BookSale offer={offer} title={t.book.whole} includes={[plural(locale, course.lessons, buy.lessons), buy.reviews]} t={buy} />
        )}
        <p className="text-center">
          <Link href="/#estante" className="inline-block py-2 font-display text-body font-semibold text-accent underline underline-offset-4 hover:text-accent-hover">
            {t.book.shelf}
          </Link>
        </p>
        <footer className="space-y-3 border-t border-border-subtle pt-5">
          <CourseColophon
            course={courseName(book.name)}
            byHouse={!offer?.author}
            opening={aboutLines}
            t={t.legal}
          />
          <LegalLinks t={t} />
        </footer>
      </main>
    </div>
  )
}
