import Link from 'next/link'
import type { OpeningSummary } from '@chess-openings/domain'
import { MiniBoard } from '@/components/chess/MiniBoard'
import { BrandSymbol } from '@/components/ui'
import { ShelfCarousel } from './ShelfCarousel'
import { cn } from '@/lib/cn'
import { clothFor, type Shelf } from '@/lib/bookshelf'
import { COURSE_LANGUAGE_BADGE, type CourseCover } from '@/lib/course-cover'
import { courseName } from '@/lib/course-name'
import { format, plural } from '@/i18n/format'
import type { Locale } from '@/i18n/locales'
import { messagesFor, type Messages } from '@/i18n/messages'

type ShelfText = Messages['home']['shelf']

// The catalog as a shelf of cloth-bound books. Every book is a link to its course; a visitor
// goes through the login page, which offers to enter as a guest and comes back to the course.
// The row scrolls sideways when the books do not fit, and arrows appear then. A cover stands
// turned to show its spine and squares up under the pointer or the keyboard focus.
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
      {/* The wall starts a little below the tops of the books: 44px of arrows, the row's top padding, then 24px. */}
      <div aria-hidden className="absolute inset-x-0 top-[92px] sm:top-[100px] bottom-[22px] sm:bottom-[26px] bg-(--wall-back) border-t border-(--wall-rule)" />
      <ShelfCarousel label={t.label} previous={t.previous} next={t.next}>
        {shelf.before.map((course) => (
          <Spine key={course.id} course={course} detail={plural(course.language, course.lessons.length, messagesFor(course.language).home.shelf.lessons)} />
        ))}
        {shelf.covers.map((course) => (
          <Cover key={course.id} course={course} cover={covers.get(course.id) ?? null} locale={locale} t={t} />
        ))}
        {shelf.after.map((course) => (
          <Spine key={course.id} course={course} detail={COURSE_LANGUAGE_BADGE[course.language]} />
        ))}
      </ShelfCarousel>
      <div aria-hidden className="plank relative z-[3] h-[22px] sm:h-[26px]" />
    </div>
  )
}

function Cover({ course, cover, locale, t }: { course: OpeningSummary; cover: CourseCover | null; locale: Locale; t: ShelfText }) {
  const name = courseName(course.name)
  const lessons = plural(locale, course.lessons.length, t.lessons)
  const side = cover ? (cover.player === 'white' ? t.white : t.black) : null
  const long = name.length > 18

  return (
    <li className="shelf-book snap-start shrink-0">
      <Link
        href={`/openings/${course.slug}`}
        // Read by screen readers: "Abertura do Bispo, de brancas, 15 lições".
        aria-label={[name, side?.toLowerCase(), lessons].filter(Boolean).join(', ')}
        className={cn(
          'book book-cover relative flex flex-col text-left no-underline text-(--cover-ink)',
          'w-[156px] h-[228px] pt-3.5 pr-3 pb-3 pl-[18px] sm:w-[236px] sm:h-[340px] sm:pt-[22px] sm:pr-5 sm:pb-[18px] sm:pl-[26px]',
          'rounded-[2px_6px_6px_2px]',
          `cloth-${clothFor(course.slug)}`,
        )}
      >
        {side && <span className="font-body text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.04em] text-(--gold)">{side}</span>}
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
              label={format(t.position, { name, moves: cover.moves })}
              className="w-full rounded-none border-black/35 border-2 sm:border-[3px] shadow-none"
            />
          ) : (
            <div aria-hidden className="aspect-square w-full border-2 border-(--gold)/40" />
          )}
          <div className="mt-2 sm:mt-2.5 flex items-center justify-between font-body text-[10.5px] sm:text-[11.5px] font-medium text-(--gold)">
            <span aria-hidden className="[&_path]:fill-(--gold) [&_svg]:h-3.5 [&_svg]:w-3.5 sm:[&_svg]:h-4 sm:[&_svg]:w-4">
              <BrandSymbol label="" />
            </span>
            <span aria-hidden>{lessons}</span>
          </div>
        </div>
        {/* The book's other faces, drawn in 3D; inside the link, so a click anywhere opens the course. */}
        <span aria-hidden className="book-face face-spine" />
        <span aria-hidden className="book-face face-top" />
        <span aria-hidden className="book-face face-pages" />
        <span aria-hidden className="book-face face-back" />
        <span aria-hidden className="book-face face-sheen" />
        <span aria-hidden className="book-face face-bevel" />
        <span aria-hidden className="book-face face-corner face-corner-t" />
        <span aria-hidden className="book-face face-corner face-corner-b" />
      </Link>
    </li>
  )
}

// A book standing by its spine: the tutorial, or a course in another language. Its words are in
// the book's own language.
function Spine({ course, detail }: { course: OpeningSummary; detail: string }) {
  const name = courseName(course.name).split(':')[0]
  return (
    <li className="snap-start shrink-0">
      <Link
        href={`/openings/${course.slug}`}
        lang={course.language}
        aria-label={`${name}, ${detail}`}
        className={cn(
          'book book-spine flex items-center justify-center no-underline text-(--cover-ink)',
          'w-[44px] h-[200px] sm:w-[48px] sm:h-[326px] rounded-[2px_2px_0_0]',
          `cloth-${clothFor(course.slug, course.isTutorial)}`,
        )}
      >
        <span aria-hidden className="spine-text flex max-h-[88%] items-center gap-2.5 whitespace-nowrap">
          <span className="min-h-0 overflow-hidden text-ellipsis font-display font-medium text-[14px] sm:text-[16px]">{name}</span>
          <span className="shrink-0 font-body text-[10px] tracking-[0.02em] opacity-85">{detail}</span>
        </span>
      </Link>
    </li>
  )
}
