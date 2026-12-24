import { practiceQuality } from '@chess-openings/domain'
import { reviewSchedule } from '@/lib/review-schedule'
import { format, plural } from '@/i18n/format'
import type { Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'

type SlipText = Messages['home']['schedule']

// Every stamp is the real SM-2 of the domain: the intervals of a line played with no mistakes, and
// what one mistake plus one revealed move does.
const PERFECT = reviewSchedule(5, 3)
const [AFTER_BAD_RUN] = reviewSchedule(practiceQuality({ mistakes: 1, pieceHints: 0, revealedMoves: 1 }), 1)

// How the memory works, as a library's return slip: how the line was played stamps the day it
// comes back.
export function ReturnSlip({ book, locale, t }: { book: string | null; locale: Locale; t: SlipText }) {
  const rows = [
    ...PERFECT.map((interval, index) => ({ how: index === 0 ? t.firstTime : t.again, interval })),
    { how: t.mistakeAndRevealed, interval: AFTER_BAD_RUN },
  ]
  return (
    <figure className="relative mx-auto w-full max-w-[430px] rotate-1 motion-reduce:rotate-0 rounded-[3px] bg-(--slip) px-5 sm:px-8 py-6 text-left shadow-xl">
      <figcaption className="text-center">
        <span className="smallcaps-garamond block text-body text-(--slip-ink)">{t.slip}</span>
        <span className="mt-1 block font-display font-medium text-sub leading-tight text-ink-900">{book ? format(t.book, { name: book }) : t.bookFallback}</span>
      </figcaption>
      <table className="mt-4 w-full border-collapse font-body">
        <thead>
          <tr className="border-b-[1.5px] border-(--slip-ink)/50 text-left text-caption font-semibold text-(--slip-ink)">
            <th scope="col" className="py-2 pr-2">{t.howYouPlayed}</th>
            <th scope="col" className="py-2 pl-2">{t.nextReview}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ how, interval }, index) => (
            <tr key={index} className="border-b border-(--slip-rule)">
              <td className="h-12 pr-2 text-caption leading-tight text-ink-700">{how}</td>
              <td className="h-12 pl-2">
                <span className="stamp">{interval === 1 ? t.tomorrow : plural(locale, interval, t.inDays)}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  )
}
