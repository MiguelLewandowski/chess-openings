import type { OpeningSummary } from '@chess-openings/domain'
import { ShelfBook } from '@/components/shelf/ShelfBook'
import { ShelfCarousel } from './ShelfCarousel'
import { bookCover, clothFor, coverSide, type Shelf } from '@/lib/bookshelf'
import type { CourseCover } from '@/lib/course-cover'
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
          controls, the row's top padding, then 24px; it ends where the books stand. The lamp
          lights its upper right corner. */}
      <div aria-hidden className="shelf-cabinet absolute inset-x-0 top-[92px] sm:top-[100px] h-[204px] sm:h-[316px]" />
      <ShelfCarousel label={t.label} carousel={t.carousel} previous={t.previous} next={t.next} pause={t.pause} resume={t.resume}>
        {shelf.books.map((course) => (
          <Book key={course.id} course={course} cover={bookCover(course, covers.get(course.id))} startFen={startFens.get(course.id) ?? null} locale={locale} t={t} />
        ))}
      </ShelfCarousel>
      {/* Under the feet of the books, over the names of the row. */}
      <div aria-hidden className="plank pointer-events-none absolute inset-x-0 top-[296px] sm:top-[416px] z-[3] h-[22px] sm:h-[26px]" />
    </div>
  )
}

function Book({ course, cover, startFen, locale, t }: { course: OpeningSummary; cover: CourseCover | null; startFen: string | null; locale: Locale; t: ShelfText }) {
  const name = courseName(course.name).split(':')[0]
  const lessons = plural(locale, course.lessons.length, t.lessons)
  const side = coverSide(course, cover, startFen, t)
  const note = [course.language !== locale && t.inLanguage[course.language], side?.toLowerCase(), lessons].filter(Boolean).join(', ')

  return (
    <ShelfBook
      href={`/openings/${course.slug}`}
      // A visitor is redirected to the login page; prefetching those redirects made Next reuse
      // one course's redirect for another (Enter on one book opened the login for another).
      prefetch={false}
      name={name}
      language={course.language}
      cloth={clothFor(course)}
      cover={cover}
      boardLabel={cover?.moves ? format(t.position, { name, moves: cover.moves }) : name}
      note={note}
      pageAction={t.start}
      // Read by screen readers: "Abertura do Bispo, de brancas, 15 lições".
      ariaLabel={`${name}, ${note}`}
    />
  )
}
