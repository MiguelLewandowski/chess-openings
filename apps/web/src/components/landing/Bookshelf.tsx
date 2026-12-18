import type { OpeningSummary } from '@chess-openings/domain'
import { ShelfBook } from '@/components/shelf/ShelfBook'
import { ShelfCarousel } from './ShelfCarousel'
import { bookCover, clothFor, coverSide, type Shelf } from '@/lib/bookshelf'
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
  startFens,
  locale,
  t,
}: {
  shelf: Shelf<OpeningSummary>
  covers: Map<string, CourseCover | null>
  // Where each course's first lesson starts: a set-up position marks an endgame book.
  startFens: Map<string, string | null>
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
          <Book key={course.id} course={course} cover={bookCover(course, covers.get(course.id))} startFen={startFens.get(course.id) ?? null} locale={locale} t={t} />
        ))}
      </ShelfCarousel>
      <div aria-hidden className="plank relative z-[3] h-[22px] sm:h-[26px]" />
    </div>
  )
}

function Book({ course, cover, startFen, locale, t }: { course: OpeningSummary; cover: CourseCover | null; startFen: string | null; locale: Locale; t: ShelfText }) {
  const [name, subtitle] = courseName(course.name).split(/:\s*/, 2)
  const lessons = plural(locale, course.lessons.length, t.lessons)
  const side = coverSide(course, cover, startFen, t)
  const badge = course.language !== locale ? COURSE_LANGUAGE_BADGE[course.language] : null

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
      boardLabel={cover?.moves ? format(t.position, { name, moves: cover.moves }) : name}
      footer={lessons}
      pageNote={lessons}
      pageAction={t.start}
      // Read by screen readers: "Abertura do Bispo, de brancas, 15 lições".
      ariaLabel={[name, side?.toLowerCase(), lessons, badge].filter(Boolean).join(', ')}
    />
  )
}
