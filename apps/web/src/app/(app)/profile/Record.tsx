import type { ReactNode } from 'react'
import Link from 'next/link'
import { PUZZLE_RATING_SHOWN_FROM, opponentOf, type MarkPosition, type PuzzleStrength, type StudentRecord, type UserProfile } from '@chess-openings/domain'
import { sanToLanguage } from '@/lib/notation-words'
import { MiniBoard } from '@/components/chess/MiniBoard'
import { MoveText } from '@/components/chess/MoveText'
import { CheckBox } from '@/components/notebook'
import { cn } from '@/lib/cn'
import { lessonTitleParts } from '@/lib/lesson-title'
import { weekActivity } from '@/lib/profile'
import { BOT_LEVELS } from '@/lib/sparring-bot'
import { format, formatNumber, plural } from '@/i18n/format'
import { formatStudyDate } from '@/lib/study-date'
import type { Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'

type T = Messages['profile']

// Above the halo of what follows it (nb-clear), which would fade its feet.
const HEADING = 'relative z-[1] font-display text-[20px] font-semibold leading-9 text-ink-900'

// The puzzle rating as a stroke from 30 days ago to today. Before it means something, ten boxes
// to tick.
export function Strength({ strength, locale, t }: { strength: PuzzleStrength; locale: Locale; t: T['strength'] }) {
  const { rating, ratedAttempts, monthAgo } = strength
  return (
    <section aria-labelledby="forca" className="nb-clear">
      <h2 id="forca" className={HEADING}>{t.title}</h2>
      {rating === null ? (
        <>
          <p role="img" aria-label={format(t.done, { done: ratedAttempts, total: PUZZLE_RATING_SHOWN_FROM })} className="flex h-9 items-center gap-1.5 sm:gap-2">
            {Array.from({ length: PUZZLE_RATING_SHOWN_FROM }, (_, i) => <CheckBox key={i} done={i < ratedAttempts} />)}
          </p>
          <p className="text-body leading-9 text-ink-700">{plural(locale, PUZZLE_RATING_SHOWN_FROM - ratedAttempts, t.missing)}</p>
        </>
      ) : (
        <div className="flex items-center gap-4 sm:gap-5">
          {monthAgo !== null && <Stroke from={monthAgo} to={rating} />}
          <div>
            <p className="text-body leading-9 text-ink-700">
              <span className="font-display text-[28px] font-semibold text-ink-900">{formatNumber(locale, rating)}</span> {t.puzzles}
            </p>
            {monthAgo !== null && <p className="text-body leading-9 text-ink-700">{format(t.monthAgo, { rating: formatNumber(locale, monthAgo) })}</p>}
          </div>
        </div>
      )}
    </section>
  )
}

// 150 points take the whole height: a week of luck is a slope, not a leap.
const FULL_HEIGHT = 150
function Stroke({ from, to }: { from: number; to: number }) {
  const lean = Math.max(-1, Math.min(1, (to - from) / FULL_HEIGHT)) * 24
  const [start, end] = [36 + lean, 36 - lean]
  return (
    <svg aria-hidden viewBox="0 0 132 72" className="h-[72px] w-[92px] shrink-0 sm:w-[132px]" fill="none" stroke="var(--color-pen)" strokeWidth="2.5" strokeLinecap="round">
      <path d={`M10 ${start}C46 ${start + 3} 78 ${end + lean * 0.5} 120 ${end}`} />
      <circle cx="10" cy={start} r="4" fill="var(--color-paper)" />
      <circle cx="120" cy={end} r="4.5" fill="var(--color-pen)" />
    </svg>
  )
}

// The seven days as boxes ticked in pen; a day off keeps a dash, because it is not a miss.
export function Week({ profile, now, locale, t: messages }: { profile: UserProfile; now: Date; locale: Locale; t: Messages }) {
  const t = messages.profile.week
  const { streak, lastStudyDate, lastRunLength, frozenDays } = profile
  const week = weekActivity(lastStudyDate, lastRunLength, locale, now, frozenDays)
  return (
    <section aria-labelledby="semana" className="nb-clear">
      <h2 id="semana" className={HEADING}>{t.title}</h2>
      <ol aria-label={t.list} className="flex gap-3 sm:gap-4">
        {week.map((day) => (
          <li key={day.name} className="flex w-[22px] flex-col items-center">
            <span className="flex h-9 items-center">
              <CheckBox done={day.studied} className={cn(day.frozen && 'border-dashed', day.isFuture && 'opacity-40')} />
            </span>
            <span aria-hidden className={cn('text-body leading-9', day.isToday ? 'font-bold text-ink-900' : 'text-ink-600')}>{day.label}</span>
            <span className="sr-only">{`${day.name}: ${day.studied ? t.studied : day.frozen ? t.frozen : day.isFuture ? t.future : t.notStudied}`}</span>
          </li>
        ))}
      </ol>
      <p className="nb-ink text-[18px] leading-9">{streak > 0 ? plural(locale, streak, messages.today.days.count) : lastStudyDate ? t.again : t.empty}</p>
    </section>
  )
}

// Three firsts, each on the board it happened on. One not reached yet keeps its place, with what
// it takes.
export function Marks({ marks: { queen, mistake, mate }, locale, t }: { marks: StudentRecord['marks']; locale: Locale; t: T['marks'] }) {
  const bot = BOT_LEVELS.find((level) => level.key === opponentOf(mate?.level ?? null))?.name
  const san = (move: string) => sanToLanguage(move, locale)
  // Three blank boards need less room than one that has something on it.
  const size = queen || mistake || mate ? 'h-[108px] w-[108px] sm:h-[144px] sm:w-[144px]' : 'h-[108px] w-[108px]'
  return (
    <section aria-labelledby="marcas" className="mt-9">
      <h2 id="marcas" className={HEADING}>{t.title}</h2>
      <ul className="grid gap-x-10 gap-y-9 sm:grid-cols-3">
        <Mark name={t.queen} ahead={t.queenAhead} mark={queen} size={size} locale={locale} t={t}>
          {queen && (
            <Link href={`/lessons/${queen.lessonId}`} lang={queen.language} className="link-pen line-clamp-2">
              <MoveText text={lessonTitleParts(queen.lessonTitle, queen.name).name} language={queen.language} />
            </Link>
          )}
        </Mark>
        <Mark name={t.mistake} ahead={t.mistakeAhead} mark={mistake} size={size} locale={locale} t={t}>
          {mistake && <MoveText text={format(t.instead, { best: san(mistake.best), played: san(mistake.played) })} />}
        </Mark>
        <Mark name={mate ? (bot ? format(t.mate, { bot }) : t.mateAny) : t.mateAny} ahead={t.mateAhead} mark={mate} size={size} locale={locale} t={t}>
          {t.unaided}
        </Mark>
      </ul>
    </section>
  )
}

function Mark({ name, ahead, mark, size, locale, t, children }: { name: string; ahead: string; size: string; mark: { at: string | null; position: MarkPosition } | null; locale: Locale; t: T['marks']; children: ReactNode }) {
  return (
    <li className="nb-clear flex min-w-0 gap-4 sm:flex-col sm:gap-0">
      {mark ? (
        <MiniBoard fen={mark.position.fen} orientation={mark.position.side} label={format(t.picture, { mark: name })} className={cn('shrink-0', size)} />
      ) : (
        <PencilledBoard className={cn('shrink-0', size)} />
      )}
      <div className="min-w-0">
        <h3 className={cn('font-display text-[18px] font-semibold leading-6 py-1.5', mark ? 'text-ink-900' : 'text-ink-600')}>{name}</h3>
        <p className="text-body leading-6 text-ink-700">{mark ? children : ahead}</p>
        {mark?.at && <p className="nb-ink text-body leading-9">{formatStudyDate(locale, mark.at, { day: 'numeric', month: 'long' })}</p>}
      </div>
    </li>
  )
}

// A board ruled in pencil, waiting for its position.
function PencilledBoard({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 82 82" className={className} fill="none" stroke="var(--color-ink-300)">
      <rect x="1" y="1" width="80" height="80" strokeWidth="1.2" />
      {Array.from({ length: 64 }, (_, i) => [i % 8, Math.floor(i / 8)])
        .filter(([file, row]) => (file + row) % 2 === 1)
        .map(([file, row]) => (
          <path key={`${file}${row}`} strokeWidth="0.55" transform={`translate(${1 + file * 10} ${1 + row * 10})`} d="M0 4L4 0M0 8L8 0M2 10L10 2M6 10L10 6" />
        ))}
    </svg>
  )
}
