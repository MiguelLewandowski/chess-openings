import {
  MATURE_INTERVAL_DAYS,
  PRACTICE_PENALTY,
  practiceQuality,
} from '@chess-openings/domain'
import { cn } from '@/lib/cn'
import { listText } from '@/lib/course-cover'
import { formatDayList, reviewDays, reviewSchedule, reviewsToMaster } from '@/lib/review-schedule'
import { format, formatNumber, plural } from '@/i18n/format'
import type { Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'

type ScheduleText = Messages['home']['schedule']

// Every stamp is the real SM-2 of the domain: the intervals of a line played with no mistakes,
// the review where it counts as mastered, and what one mistake plus one revealed move does.
const REVIEWS = 4
const PERFECT = reviewSchedule(5, REVIEWS)
const ONE_MISTAKE = reviewSchedule(practiceQuality({ mistakes: 1, pieceHints: 0, revealedMoves: 0 }), REVIEWS)
const MASTERED_AT = reviewsToMaster(5)
const BAD_RUN = practiceQuality({ mistakes: 1, pieceHints: 0, revealedMoves: 1 })

const numbers = (locale: Locale, list: number[]) => listText(locale, list.map((n) => formatNumber(locale, n)))

// How the memory works, as a library's return slip: the grade of each practice run stamps the
// date the line comes back.
export function ReturnSlipSection({ book, locale, t }: { book: string | null; locale: Locale; t: ScheduleText }) {
  const badRunInterval = reviewSchedule(BAD_RUN, 1)[0]

  return (
    <section aria-labelledby="memoria" className="below-fold border-t border-(--wall-rule)">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-20 sm:py-28 grid grid-cols-1 lg:grid-cols-[1fr_470px] gap-x-16 gap-y-12 items-center">
        <div>
          <h2 id="memoria" className="font-display font-medium text-[34px] sm:text-[46px] leading-[1.08] text-ink-900">
            {t.title}
          </h2>
          <p className="mt-5 text-[17px] sm:text-[19px] text-ink-700 leading-relaxed font-display">
            {format(t.library, { days: formatDayList(PERFECT.slice(1), locale, t.days) })}
          </p>
          <p className="mt-4 text-[17px] sm:text-[19px] text-ink-700 leading-relaxed font-display">{t.earlier}</p>
          <p className="mt-4 text-[15px] text-ink-500 leading-relaxed">
            {format(t.rules, {
              mistake: formatNumber(locale, PRACTICE_PENALTY.mistake),
              pieceHint: formatNumber(locale, PRACTICE_PENALTY.pieceHint),
              revealed: formatNumber(locale, PRACTICE_PENALTY.revealedMove),
              mature: formatNumber(locale, MATURE_INTERVAL_DAYS),
            })}
          </p>
        </div>

        <figure className="relative mx-auto w-full max-w-[470px] rotate-1 sm:rotate-2 motion-reduce:rotate-0 rounded-[3px] bg-(--slip) px-5 sm:px-8 pt-7 pb-7 shadow-xl">
          <div aria-hidden className="absolute -top-4 left-1/2 h-8 w-28 -translate-x-1/2 -rotate-2 bg-(--wall-back)/80 shadow-sm" />
          <figcaption className="text-center">
            <span className="block font-body text-[12.5px] font-semibold uppercase tracking-[0.04em] text-(--slip-ink)">{t.slip}</span>
            <span className="mt-2 block font-display font-medium text-[22px] sm:text-[24px] leading-tight text-ink-900">
              {book ? format(t.book, { name: book }) : t.bookFallback}
            </span>
          </figcaption>
          <table className="mt-5 w-full border-collapse font-body">
            <thead>
              <tr className="border-b-[1.5px] border-(--slip-ink)/50 text-left text-[11.5px] font-semibold text-(--slip-ink)">
                <th scope="col" className="py-2 pr-2">{t.howYouPlayed}</th>
                <th scope="col" className="py-2 pl-2">{t.nextReview}</th>
              </tr>
            </thead>
            <tbody>
              {PERFECT.map((interval, index) => {
                const mastered = MASTERED_AT === index + 1
                return (
                  <tr key={index} className="border-b border-(--slip-rule)">
                    <td className="h-12 pr-2 text-[14px] text-ink-700">{index === 0 ? t.firstTime : t.again}</td>
                    <td className="h-12 pl-2">
                      <span className={cn('stamp', mastered && 'stamp-ok')}>
                        {plural(locale, interval, t.days)}
                        {mastered && ` · ${t.mastered}`}
                      </span>
                    </td>
                  </tr>
                )
              })}
              <tr className="border-b border-(--slip-rule)">
                <td className="h-12 pr-2 text-[14px] text-ink-700">{t.mistakeAndRevealed}</td>
                <td className="h-12 pl-2">
                  <span className="stamp">{BAD_RUN < 3 ? t.tomorrow : plural(locale, badRunInterval, t.days)}</span>
                </td>
              </tr>
            </tbody>
          </table>
          <p className="mt-4 font-body text-[12.5px] leading-relaxed text-(--slip-ink)">
            {format(t.footnote, { days: numbers(locale, reviewDays(PERFECT)), intervals: numbers(locale, ONE_MISTAKE) })}
          </p>
        </figure>
      </div>
    </section>
  )
}
