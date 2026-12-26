import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { BookAbout } from '@/components/book/BookAbout'
import { BookContents } from '@/components/book/BookContents'
import { BookOpening } from '@/components/book/BookOpening'
import { BookRest, BookSale } from '@/components/book/BookSale'
import { CourseViewBeacon } from '@/components/metrics/CourseViewBeacon'
import { PlayLesson } from '@/components/book/PlayLesson'
import { GuestEntryButton } from '@/components/GuestButton'
import { buttonClasses } from '@/components/ui'
import { PublicHeader, publicHeaderLink } from '@/components/layout/PublicHeader'
import { CourseColophon } from '@/components/legal/CourseColophon'
import { LegalLinks } from '@/components/legal/LegalLinks'
import { format } from '@/i18n/format'
import { getI18n } from '@/i18n/server'
import { localizedPath } from '@/i18n/negotiate'
import { apiClient } from '@/lib/api-client'
import { bookPreview } from '@/lib/arrival-text'
import { bookOffer } from '@/lib/book-offer'
import { isOpeningBook } from '@/lib/bookshelf'
import { courseSale } from '@/lib/course-sale'
import { unlockSample } from '@/lib/course-access'
import { courseFacts } from '@/lib/course-facts'
import { teachesWholeOpening } from '@/lib/course-index'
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

// A course for someone without a session, served at /openings/<slug> (see lib/public-page-path):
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
  const sale = course.closed > 0 && detail ? courseSale(detail, 'curso', locale) : null
  const signIn = { label: t.home.header.login, href: `/login?next=${encodeURIComponent(`/openings/${course.slug}`)}` }

  const free = course.lessons - course.closed
  const aboutLines = isOpeningBook({ isTutorial: book.isTutorial, startFen: book.startFen, side: book.cover?.player ?? null })

  return (
    <div className="min-h-dvh bg-surface-app font-body text-ink-900">
      <CourseViewBeacon course={course.slug} />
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
          promise={book.description ?? t.book[teachesWholeOpening(course.index) ? 'wholePromise' : 'promise']}
          moves={aboutLines ? (book.cover?.moves ?? null) : null}
          facts={courseFacts({ audience: detail?.audience ?? null, minutesPerLesson: detail?.minutesPerLesson ?? null, author: offer?.author?.name ?? null }, t.book.facts)}
          author={offer?.author ?? null}
          by={t.book.by}
          sale={sale && <BookSale course={course.slug} sale={sale} author={offer?.author?.name ?? null} lessons={course.lessons} lead={!course.firstLesson} locale={locale} title={t.book.whole} t={t} />}
        >
          {course.firstLesson && course.first ? (
            <>
              <div className="flex flex-col gap-x-5 gap-y-2 sm:flex-row sm:items-center">
                <GuestEntryButton
                  label={
                    <PlayLesson name={course.first.label} language={course.language}>
                      {format(course.closed > 0 ? t.book.playFree : t.book.playFirst, { number: course.first.number })}
                    </PlayLesson>
                  }
                  variant="primary"
                  size="name"
                  next={course.firstLesson}
                  className="md:shrink-0"
                  buttonClassName="w-full sm:w-auto"
                />
                {!sale && (
                  <p className="text-center text-body text-ink-600 sm:text-left">
                    {course.closed > 0 ? unlockSample(t.access.unlock, free, course.lessons) : t.home.hero.free}
                  </p>
                )}
              </div>
              {course.welcome && (
                <GuestEntryButton
                  label={format(t.book.welcome, { number: course.welcome.number })}
                  variant="ghost"
                  size="sm"
                  next={`/lessons/${course.welcome.id}`}
                  className="mt-2 items-start"
                  buttonClassName="min-h-11 px-0! text-left text-body! font-normal! text-accent! underline underline-offset-4 hover:bg-transparent! hover:text-accent-hover!"
                />
              )}
            </>
          ) : (
            !sale && (
              <Link href={signIn.href} className={buttonClasses({ size: 'lg' })}>
                {signIn.label}
              </Link>
            )
          )}
        </BookOpening>
        <BookAbout outcomes={detail?.outcomes ?? []} author={offer?.author ?? null} language={course.language} t={t} />
        <BookContents
          groups={course.index}
          language={course.language}
          locale={locale}
          t={t}
          foot={sale && <BookRest course={course.slug} sale={sale} free={free} total={course.lessons} t={t.access} />}
        />
        <p className="text-center">
          <Link href="/#estante" className="inline-block py-2 font-display text-body font-semibold text-accent underline underline-offset-4 hover:text-accent-hover">
            {t.book.shelf}
          </Link>
        </p>
        <footer className="space-y-3 border-t border-border-subtle pt-5">
          <CourseColophon
            course={courseName(book.name)}
            author={offer?.author?.name ?? null}
            opening={aboutLines}
            t={t.legal}
          />
          <LegalLinks t={t} />
        </footer>
      </main>
    </div>
  )
}
