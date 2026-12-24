import { BookCover } from '@/components/notebook';
import { getI18n } from '@/i18n/server';
import { bookLines } from '@/lib/arrival-text';
import { clothFor } from '@/lib/bookshelf';
import { COURSE_LANGUAGE_BADGE } from '@/lib/course-cover';
import type { ArrivalBook, LoadedArrival } from '@/lib/load-arrival';

// The course the visitor was opening, with the cover it has in the library, over the form.
export async function ArrivalBookCard({ kind, book }: { kind: LoadedArrival['kind']; book: ArrivalBook }) {
  const { t, locale } = await getI18n();
  const { name, subtitle, side, lessons, details } = bookLines(book, locale, t.home.shelf);
  return (
    <section className="mb-5 flex items-center gap-4">
      <BookCover
        small
        name={name}
        language={book.language}
        cloth={clothFor(book.slug, book.isTutorial)}
        side={side}
        badge={null}
        board={book.cover ? { fen: book.cover.fen, orientation: book.cover.player, label: '' } : null}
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
