import type { OpeningSummary } from '@chess-openings/domain'
import { MiniBoard } from '@/components/chess/MiniBoard'
import { ShelfBook } from '@/components/shelf/ShelfBook'
import { ShelfCarousel } from './ShelfCarousel'
import { bookCover, clothFor, type Shelf } from '@/lib/bookshelf'
import { COURSE_LANGUAGE_BADGE, type CourseCover } from '@/lib/course-cover'
import { courseName } from '@/lib/course-name'
import { format, plural } from '@/i18n/format'
import type { Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'

type ShelfText = Messages['home']['shelf']

// The catalog as a shelf of cloth-bound books, every one facing out with its cover. Each book is
// a link to its course; a visitor goes through the login page, which offers to enter as a guest
// and comes back to the course. The books (ShelfBook, shared with the library) are rendered
// here, on the server; ShelfCarousel only moves the row.
export function Bookshelf({
  shelf,
  covers,
  locale,
  t,
}: {
  shelf: Shelf<OpeningSummary>
  covers: Map<string, CourseCover | null>
  locale: Locale
  t: ShelfText
}) {
  return (
    <div className="relative mt-1 sm:mt-5">
      {/* The back of the walnut bookcase starts a little below the tops of the books: 44px of
          controls, the row's top padding, then 24px. The lamp lights its upper right corner. */}
      <div aria-hidden className="shelf-cabinet absolute inset-x-0 top-[92px] sm:top-[100px] bottom-[22px] sm:bottom-[26px]" />
      <ShelfCarousel label={t.label} carousel={t.carousel} previous={t.previous} next={t.next} pause={t.pause} resume={t.resume}>
        {shelf.books.map((course) => (
          <Book key={course.id} course={course} cover={bookCover(course, covers.get(course.id))} locale={locale} t={t} />
        ))}
      </ShelfCarousel>
      <div aria-hidden className="plank relative z-[3] h-[22px] sm:h-[26px]" />
    </div>
  )
}

// One course as a book of the shelf. `compact` is the small book beside the landing's lesson
// (?hero=c): the cover keeps only the name and the board, at legible sizes, and `pageAction`
// replaces the title page's invitation (the book whose lesson opens right there).
export function Book({
  course,
  cover,
  locale,
  t,
  compact = false,
  pageAction,
}: {
  course: OpeningSummary
  cover: CourseCover | null
  locale: Locale
  t: ShelfText
  compact?: boolean
  pageAction?: string
}) {
  const [name, subtitle] = courseName(course.name).split(/:\s*/, 2)
  const lessons = plural(locale, course.lessons.length, t.lessons)
  const side = course.isTutorial ? t.tutorial : cover ? (cover.player === 'white' ? t.white : t.black) : null
  const badge = course.language !== locale ? COURSE_LANGUAGE_BADGE[course.language] : null
  const boardLabel = cover?.moves ? format(t.position, { name, moves: cover.moves }) : name

  return (
    <ShelfBook
      href={`/openings/${course.slug}`}
      // A visitor is redirected to the login page; prefetching those redirects made Next reuse
      // one course's redirect for another (Enter on one book opened the login for another).
      prefetch={false}
      name={name}
      subtitle={subtitle}
      language={course.language}
      cloth={clothFor(course.slug, course.isTutorial)}
      cover={cover}
      side={side}
      badge={badge}
      boardLabel={boardLabel}
      footer={lessons}
      pageNote={lessons}
      pageAction={pageAction ?? t.start}
      // Read by screen readers: "Abertura do Bispo, de brancas, 15 lições".
      ariaLabel={[name, side?.toLowerCase(), lessons, badge].filter(Boolean).join(', ')}
      coverContent={
        compact ? (
          <>
            <span lang={course.language} className="font-display font-medium text-caption leading-[1.1] text-(--cover-ink)">
              {name}
            </span>
            {cover && (
              <MiniBoard
                fen={cover.fen}
                orientation={cover.player}
                label={boardLabel}
                className="mt-auto w-full rounded-none border-2 border-black/35 shadow-none"
              />
            )}
          </>
        ) : undefined
      }
    />
  )
}
