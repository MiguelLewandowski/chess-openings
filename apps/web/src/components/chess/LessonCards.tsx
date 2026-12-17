import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import type { ExerciseSummary } from '@chess-openings/domain'
import type { Messages } from '@/i18n/messages'
import { cn } from '@/lib/cn'
import { MoveText } from './MoveText'

// The importer marks a card by a Portuguese prefix in every course language ("Crítica: after
// 5.Nf3"); the kind is shown apart, in the course language (`t` is the course's).
const CARD_PREFIX = /^(Crítica|Armadilha):\s*/i

// The short drills attached to a lesson, as notes in the page's margin. Each one is its own
// spaced-repetition item, so it also shows up in the reviews on its own schedule. A trap is a
// stamp in the margin's ink: something to watch for, not an error.
export function LessonCards({ lessonId, cards, activeId, t }: { lessonId: string; cards: ExerciseSummary[]; activeId: string; t: Messages }) {
  if (cards.length === 0) return null

  return (
    <section aria-labelledby="lesson-cards" className="mt-7 border-t border-paper-edge pt-4">
      <h2 id="lesson-cards" className="text-caption font-semibold uppercase tracking-[0.08em]">
        <span className="nb-label">{t.lesson.cards.title}</span>
      </h2>
      <p className="mt-1 text-caption text-ink-500">{t.lesson.cards.subtitle}</p>
      <ul className="mt-2 flex flex-col">
        {cards.map((card) => {
          const active = card.id === activeId
          return (
            <li key={card.id}>
              <Link
                href={`/lessons/${lessonId}?exercise=${card.id}`}
                aria-current={active ? 'page' : undefined}
                className="group flex min-h-12 items-center gap-3 border-b border-dashed border-paper-edge py-2 last:border-b-0"
              >
                <span className={cn('moves min-w-0 flex-1 truncate text-[17px]', active ? 'nb-highlight font-semibold text-ink-900' : 'text-ink-800 group-hover:text-ink-900')}>
                  <MoveText text={card.title.replace(CARD_PREFIX, '')} />
                </span>
                {card.cardKind === 'TRAP' ? (
                  <span className="nb-stamp shrink-0">{t.chess.cardKind.TRAP}</span>
                ) : card.cardKind ? (
                  <span className="nb-ink shrink-0 text-caption">{t.chess.cardKind[card.cardKind]}</span>
                ) : null}
                <ChevronRight className="w-4 h-4 shrink-0 text-ink-400 group-hover:text-ink-700" aria-hidden />
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
