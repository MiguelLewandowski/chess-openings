import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { BookContents } from '@/components/book/BookContents'
import { BookOpening } from '@/components/book/BookOpening'
import { BookSale, SALE_ID } from '@/components/book/BookSale'
import { CourseAuthor } from '@/components/course/CourseAuthor'
import { PublicHeader, publicHeaderLink } from '@/components/layout/PublicHeader'
import { CourseColophon } from '@/components/legal/CourseColophon'
import { LegalLinks } from '@/components/legal/LegalLinks'
import { plural } from '@/i18n/format'
import { getI18n } from '@/i18n/server'
import { localizedPath } from '@/i18n/negotiate'
import { apiClient } from '@/lib/api-client'
import { bookPreview } from '@/lib/arrival-text'
import { bookOffer } from '@/lib/book-offer'
import { isOpeningBook } from '@/lib/bookshelf'
import { unlockSample } from '@/lib/course-access'
import { courseName } from '@/lib/course-name'
import { loadBook } from '@/lib/load-arrival'
import { lineToLanguage } from '@/lib/notation-words'
import { ownDescription } from '@/lib/opening-blurb'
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
  // Who wrote it and where it is sold come with the course itself, not with the shelf. Without
  // them the page still opens the first lesson.
  const offer = (await apiClient.openings.findBySlug(course.slug).catch(() => null))?.offer ?? null
  const { unlock, buy, author } = t.access
  const signIn = { label: t.home.header.login, href: `/login?next=${encodeURIComponent(`/openings/${course.slug}`)}` }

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
      <main className="mx-auto max-w-5xl space-y-8 px-4 pb-16 pt-6 sm:space-y-10 sm:px-6 sm:pt-10 lg:px-8">
        <BookOpening
          book={bookOffer(book, locale, t)}
          promise={ownDescription(book.description) ?? t.book.promise}
          moves={book.cover && !book.startFen ? lineToLanguage(book.cover.moves, course.language) : null}
          firstLesson={course.firstLesson}
          play={t.book.play}
          note={course.closed > 0 ? unlockSample(unlock, course.lessons - course.closed, course.lessons) : t.home.hero.free}
          sale={course.closed > 0 && offer?.buyUrl ? SALE_ID : null}
          signIn={signIn}
        />
        <CourseAuthor author={offer?.author ?? null} language={course.language} t={author} />
        <BookContents groups={course.index} language={course.language} t={t.openings} />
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
            opening={isOpeningBook({ isTutorial: book.isTutorial, startFen: book.startFen, side: book.cover?.player ?? null })}
            t={t.legal}
          />
          <LegalLinks t={t} />
        </footer>
      </main>
    </div>
  )
}
