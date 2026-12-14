import type { CSSProperties } from 'react'
import Link from 'next/link'
import type { OpeningSummary } from '@chess-openings/domain'
import { MiniBoard } from '@/components/chess/MiniBoard'
import { BrandSymbol } from '@/components/ui'
import { ShelfCarousel } from './ShelfCarousel'
import { cn } from '@/lib/cn'
import { bookCover, clothFor, type Shelf } from '@/lib/bookshelf'
import { COURSE_LANGUAGE_BADGE, type CourseCover } from '@/lib/course-cover'
import { courseName } from '@/lib/course-name'
import { format, plural } from '@/i18n/format'
import type { Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'

type ShelfText = Messages['home']['shelf']

// The catalog as a shelf of cloth-bound books, every one facing out with its cover. Each book is
// a link to its course; a visitor goes through the login page, which offers to enter as a guest
// and comes back to the course. Under the pointer or the keyboard focus the book squares up, its
// cover swings open and a few leaves turn to the title page ("Começar"). The books are rendered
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
      {/* The wall starts a little below the tops of the books: 44px of controls, the row's top padding, then 24px. */}
      <div aria-hidden className="absolute inset-x-0 top-[92px] sm:top-[100px] bottom-[22px] sm:bottom-[26px] bg-(--wall-back) border-t border-(--wall-rule)" />
      <ShelfCarousel label={t.label} carousel={t.carousel} previous={t.previous} next={t.next} pause={t.pause} resume={t.resume}>
        {shelf.books.map((course) => (
          <Book key={course.id} course={course} cover={bookCover(course, covers.get(course.id))} locale={locale} t={t} />
        ))}
      </ShelfCarousel>
      <div aria-hidden className="plank relative z-[3] h-[22px] sm:h-[26px]" />
    </div>
  )
}

function Book({ course, cover, locale, t }: { course: OpeningSummary; cover: CourseCover | null; locale: Locale; t: ShelfText }) {
  const [name, subtitle] = courseName(course.name).split(/:\s*/, 2)
  const lessons = plural(locale, course.lessons.length, t.lessons)
  const side = course.isTutorial ? t.tutorial : cover ? (cover.player === 'white' ? t.white : t.black) : null
  const badge = course.language !== locale ? COURSE_LANGUAGE_BADGE[course.language] : null
  const long = name.length > 18
  const cloth = `cloth-${clothFor(course.slug, course.isTutorial)}`

  return (
    <li className="shelf-book">
      <span aria-hidden className="shelf-shadow" />
      <Link
        href={`/openings/${course.slug}`}
        draggable={false}
        // A visitor is redirected to the login page; prefetching those redirects made Next reuse
        // one course's redirect for another (Enter on one book opened the login for another).
        prefetch={false}
        // Read by screen readers: "Abertura do Bispo, de brancas, 15 lições".
        aria-label={[name, side?.toLowerCase(), lessons, badge].filter(Boolean).join(', ')}
        className={cn('book', cloth)}
      >
        <div className="book-3d">
          {/* The book's body behind the front board: drawn in 3D, decorative. */}
          <span aria-hidden className="book-face face-back" />
          <span aria-hidden className="book-face face-spine" />
          <span aria-hidden className="book-face face-top" />
          <span aria-hidden className="book-face face-pages" />
          {/* The title page, shown once the cover is open: the course in its own language, the
              invitation in the visitor's. */}
          <span aria-hidden className="title-page">
            <span className="tp-imprint">Casa Philidor</span>
            <span className="tp-rule" />
            <span className="tp-name" lang={course.language}>
              {name}
            </span>
            {(subtitle || side) && (
              <span className="tp-side" lang={subtitle ? course.language : undefined}>
                {subtitle ?? side?.toLowerCase()}
              </span>
            )}
            <span className="tp-go">
              <small>{lessons}</small>
              {t.start} <span aria-hidden>&rarr;</span>
            </span>
          </span>
          {/* The leaves that turn on the way to the title page. */}
          <span aria-hidden className="leaf" style={{ '--k': 3 } as CSSProperties} />
          <span aria-hidden className="leaf" style={{ '--k': 2 } as CSSProperties} />
          <span aria-hidden className="leaf" style={{ '--k': 1 } as CSSProperties} />
          <div className="front-board">
            <span aria-hidden className="front-inside" />
            <div className="front-cover">
              {(side || badge) && (
                <span className="flex items-start justify-between gap-1.5 font-body text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.04em] text-(--gold)">
                  <span>{side}</span>
                  {badge && (
                    <span lang={course.language} className="lang-badge">
                      {badge}
                    </span>
                  )}
                </span>
              )}
              <h3
                lang={course.language}
                className={cn(
                  'mt-1 sm:mt-2.5 font-display font-medium leading-[1.04] text-(--cover-ink)',
                  long ? 'text-[16px] sm:text-[22px]' : 'text-[19px] sm:text-[27px]',
                )}
              >
                {name}
              </h3>
              <div className="mt-auto">
                {cover ? (
                  <MiniBoard
                    fen={cover.fen}
                    orientation={cover.player}
                    label={cover.moves ? format(t.position, { name, moves: cover.moves }) : name}
                    className="w-full rounded-none border-black/35 border-2 sm:border-[3px] shadow-none"
                  />
                ) : (
                  <span aria-hidden className="block aspect-square w-full border-2 border-(--gold)/40" />
                )}
                <span className="mt-2 sm:mt-2.5 flex items-center justify-between font-body text-[10.5px] sm:text-[11.5px] font-medium text-(--gold)">
                  <span aria-hidden className="[&_path]:fill-(--gold) [&_svg]:h-3.5 [&_svg]:w-3.5 sm:[&_svg]:h-4 sm:[&_svg]:w-4">
                    <BrandSymbol label="" />
                  </span>
                  <span aria-hidden>{lessons}</span>
                </span>
              </div>
              <span aria-hidden className="book-face face-sheen" />
              <span aria-hidden className="book-face face-bevel" />
              <span aria-hidden className="book-face face-corner face-corner-t" />
              <span aria-hidden className="book-face face-corner face-corner-b" />
            </div>
          </div>
        </div>
      </Link>
    </li>
  )
}
