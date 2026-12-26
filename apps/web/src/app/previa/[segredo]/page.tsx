import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { AuthScreen } from '@/components/auth/AuthScreen'
import { BookAbout } from '@/components/book/BookAbout'
import { BookContents } from '@/components/book/BookContents'
import { BookOpening } from '@/components/book/BookOpening'
import { PlayLesson } from '@/components/book/PlayLesson'
import { PreviewStrip } from '@/components/course/PreviewStrip'
import { PublicHeader } from '@/components/layout/PublicHeader'
import { CourseColophon } from '@/components/legal/CourseColophon'
import { buttonClasses } from '@/components/ui'
import { apiClient } from '@/lib/api-client'
import { openingBook } from '@/lib/book-offer'
import { bookCover, isOpeningBook, shelfCover } from '@/lib/bookshelf'
import { courseFacts } from '@/lib/course-facts'
import { teachesWholeOpening } from '@/lib/course-index'
import { courseName } from '@/lib/course-name'
import { publicCourse } from '@/lib/public-course'
import { getSession } from '@/lib/session'
import { format } from '@/i18n/format'
import { getI18n } from '@/i18n/server'
import { OpenButton, PreviewForm } from './PreviewForm'

// The address is the secret: it stays out of the search engines, and the course's name out of the
// card a shared link shows.
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n()
  return { title: t.courses.preview.title, robots: { index: false, follow: false } }
}

// The secret link of a draft, sent to its author: the course's own page, every lesson open, with no
// account. No loading.tsx: a published course redirects.
export default async function PreviewPage({ params }: { params: Promise<{ segredo: string }> }) {
  const [{ segredo }, { t, locale }, session] = await Promise.all([params, getI18n(), getSession()])
  const text = t.courses.preview
  const preview = await apiClient.previews.look(segredo)

  if (!preview) {
    return (
      <AuthScreen title={text.invalidTitle} lead={text.invalid}>
        <Link href="/" className={buttonClasses({ variant: 'secondary' })}>
          {text.home}
        </Link>
      </AuthScreen>
    )
  }
  const { book } = preview
  const course = book && publicCourse([book], book.slug)
  // The same link after the course is out: its ordinary page. And whoever has already opened the
  // draft goes back to it where they stopped.
  if (!book || !course || (session && (await alreadyOpen(preview.course, session.apiToken)))) redirect(`/openings/${preview.course}`)

  const author = book.offer?.author ?? null
  const cover = bookCover(book, shelfCover(book.cover, book.language))
  const aboutLines = isOpeningBook({ isTutorial: book.isTutorial, startFen: book.cover?.initialFen ?? null, side: cover?.player ?? null })
  const { first } = course

  return (
    <div className="min-h-dvh bg-surface-app font-body text-ink-900">
      <PreviewStrip>{text.strip}</PreviewStrip>
      <PublicHeader homeLabel={t.home.header.home} />
      <main className="mx-auto max-w-5xl space-y-7 px-4 pb-16 pt-6 sm:space-y-8 sm:px-6 sm:pt-8 lg:px-8">
        <PreviewForm previewKey={segredo}>
          <BookOpening
            grand
            book={openingBook(book, locale, t)}
            promise={book.description ?? t.book[teachesWholeOpening(course.index) ? 'wholePromise' : 'promise']}
            moves={aboutLines ? (cover?.moves ?? null) : null}
            facts={courseFacts({ audience: book.audience, minutesPerLesson: book.minutesPerLesson, author: author?.name ?? null }, t.book.facts)}
            author={author}
            by={t.book.by}
          >
            <div className="flex flex-col gap-x-5 gap-y-2 sm:flex-row sm:items-center">
              {/* With paths to choose from, the choice comes first, on the course's page. */}
              {first && book.paths.length < 2 ? (
                <OpenButton lesson={first.id}>
                  <PlayLesson name={first.label} language={book.language}>
                    {format(t.book.playFirst, { number: first.number })}
                  </PlayLesson>
                </OpenButton>
              ) : (
                <OpenButton>{text.open}</OpenButton>
              )}
              <p className="text-center text-body text-ink-600 sm:text-left">{text.noAccount}</p>
            </div>
          </BookOpening>
          <BookAbout outcomes={book.outcomes} author={author} language={book.language} t={t} />
          <BookContents groups={course.index} language={book.language} locale={locale} rows="submit" t={t} />
        </PreviewForm>
        <footer className="border-t border-border-subtle pt-5">
          <CourseColophon course={courseName(book.name)} author={author?.name ?? null} draft opening={aboutLines} t={t.legal} />
        </footer>
      </main>
    </div>
  )
}

const alreadyOpen = (course: string, token: string) => apiClient.openings.findBySlug(course, token).then((found) => found !== null, () => false)
