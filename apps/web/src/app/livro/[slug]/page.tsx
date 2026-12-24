import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { BookContents } from '@/components/book/BookContents'
import { BookOpening } from '@/components/book/BookOpening'
import { PublicHeader, publicHeaderLink } from '@/components/layout/PublicHeader'
import { getI18n } from '@/i18n/server'
import { localizedPath } from '@/i18n/negotiate'
import { apiClient } from '@/lib/api-client'
import { bookPreview } from '@/lib/arrival-text'
import { bookOffer } from '@/lib/book-offer'
import { loadBook } from '@/lib/load-arrival'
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
          moves={book.cover?.moves ?? null}
          firstLesson={course.firstLesson}
          play={t.book.play}
          free={t.home.hero.free}
          signIn={signIn}
        />
        <BookContents groups={course.index} language={course.language} t={t.openings} />
        <p className="text-center">
          <Link href="/#estante" className="inline-block py-2 font-display text-body font-semibold text-accent underline underline-offset-4 hover:text-accent-hover">
            {t.book.shelf}
          </Link>
        </p>
      </main>
    </div>
  )
}
