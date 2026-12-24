import { BookCover } from '@/components/notebook';
import type { Locale } from '@/i18n/locales';
import type { Messages } from '@/i18n/messages';
import { bookLines } from '@/lib/arrival-text';
import { clothFor } from '@/lib/bookshelf';
import { COURSE_LANGUAGE_BADGE } from '@/lib/course-cover';
import type { ArrivalBook, LoadedArrival } from '@/lib/load-arrival';

interface ArrivalBookProps {
  kind: LoadedArrival['kind'];
  book: ArrivalBook;
  locale: Locale;
  t: Messages;
}

const coverBoard = ({ cover }: ArrivalBook) => (cover ? { fen: cover.fen, orientation: cover.player, label: '' } : null);

// The course the visitor was opening, standing on the shelf of the panel beside the form. The
// cover says the name, the side and the lessons; the words around it say only what it does not.
export function ArrivalBookPanel({ kind, book, locale, t }: ArrivalBookProps) {
  const { name, subtitle, side, lessons, details } = bookLines(book, locale, t.home.shelf);
  return (
    <div className="flex flex-1 flex-col justify-end gap-8">
      <div className="text-on-wood">
        <p className="text-body text-on-wood-muted">{t.auth.arrival[kind]}</p>
        <p lang={book.language} className={subtitle ? 'font-display text-title font-medium leading-[1.1]' : 'sr-only'}>
          <span className="sr-only">{`${name}. ${details}. `}</span>
          {subtitle}
        </p>
      </div>
      <BookCover
        large
        name={name}
        language={book.language}
        cloth={clothFor(book)}
        side={side}
        badge={book.language === locale ? null : COURSE_LANGUAGE_BADGE[book.language]}
        board={coverBoard(book)}
        lessons={lessons}
      />
    </div>
  );
}

// The same course on a screen without the panel: a small cover over the form.
export function ArrivalBookCard({ kind, book, locale, t }: ArrivalBookProps) {
  const { name, subtitle, lessons, details } = bookLines(book, locale, t.home.shelf);
  return (
    <section className="mb-5 flex items-center gap-4 min-[900px]:hidden">
      <BookCover
        small
        name={name}
        language={book.language}
        cloth={clothFor(book)}
        // Said beside the cover, which stays short enough for the form to show.
        side={null}
        badge={null}
        board={coverBoard(book)}
        lessons={lessons}
        className="shrink-0"
      />
      <div className="min-w-0">
        <p className="text-caption text-ink-600">{t.auth.arrival[kind]}</p>
        <p lang={book.language} className="mt-0.5 font-display text-title font-semibold leading-[1.08] text-ink-900 [overflow-wrap:anywhere]">
          {name}
        </p>
        {subtitle && (
          <p lang={book.language} className="text-body leading-snug text-ink-700">
            {subtitle}
          </p>
        )}
        <p className="mt-1.5 text-caption text-ink-600">{details}</p>
        {book.language !== locale && (
          <p lang={book.language} className="text-caption text-ink-600">
            {COURSE_LANGUAGE_BADGE[book.language]}
          </p>
        )}
      </div>
    </section>
  );
}
