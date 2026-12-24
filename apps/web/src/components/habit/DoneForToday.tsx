'use client'

import { useEffect } from 'react'
import { isQueen, type PawnWalkedToday } from '@chess-openings/domain'
import { recordSessionDone } from '@/app/actions/metrics.actions'
import { PrintedBoard, landingTimes } from '@/components/ui/PrintedBoard'
import { useI18n } from '@/i18n/client'
import { format, plural } from '@/i18n/format'
import { formatStudyDate } from '@/lib/study-date'
import { cn } from '@/lib/cn'
import { courseName } from '@/lib/course-name'
import { dayDoneCookie } from '@/lib/day-done'
import { sounds } from '@/lib/sound'

const SQUARE = 37
// Past this many the board would not fit beside its list; the day's last ones stay.
const MAX_FILES = 8
const TEXT_FONT = 'text-body leading-7 text-ink-700'

// The end of the day: the pawns that moved, side by side, each walking its own way, and then the
// date stamped on the page with the day's one sound. `seen` is the page opened again: everything
// is already in place, in silence.
export function DoneForToday({ walks, userId, seen }: { walks: PawnWalkedToday[]; userId: string; seen: boolean }) {
  const { t, locale } = useI18n()
  const words = t.today.done
  const shown = walks.slice(-MAX_FILES)
  const last = Math.max(...shown.map((w) => landingTimes(w.from, w.to).at(-1) ?? 0))
  const stampAt = last + 120

  useEffect(() => {
    if (seen) return
    document.cookie = dayDoneCookie(userId, new Date())
    void recordSessionDone()
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const id = window.setTimeout(sounds.queen, still ? 0 : stampAt)
    return () => window.clearTimeout(id)
    // Once, as the page opens: the cookie makes the next render `seen`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // The courses of the day, in the order they were played.
  const courses = [...new Map(shown.map((w) => [w.slug, w])).values()]
  // On a phone the date falls in the room beside the board, so it is seen without scrolling.
  const stamp = (className: string) => (
    <p className={cn(seen ? '' : 'stamp-down', className)} style={seen ? undefined : { animationDelay: `${stampAt}ms` }}>
      <span className="nb-stamp text-center text-[17px] leading-tight sm:text-[21px]">{formatStudyDate(locale, new Date(), { day: 'numeric', month: 'long' })}</span>
    </p>
  )
  return (
    <>
      <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-3 max-sm:w-full">
        <div role="img" aria-label={plural(locale, walks.length, words.walked)}>
          <PrintedBoard
            square={SQUARE}
            side={shown[0].side}
            files={shown.map((w) => ({ key: w.lessonId, side: w.side, rank: w.to, lit: null, from: seen ? undefined : w.from }))}
            path
            className="block h-auto max-w-full"
            style={{ width: `calc(${shown.length * SQUARE + 10}px * var(--board-scale, 1))` }}
          />
        </div>
        {stamp('min-w-[112px] flex-1 text-center sm:hidden')}
      </div>
      <div className="nb-clear min-w-[220px]">
        {courses.map((course) => (
          <div key={course.slug} className="mb-3">
            <h2 lang={course.language} className="font-display text-[21px] font-semibold leading-snug text-ink-900">{courseName(course.name)}</h2>
            <ul>
              {shown.filter((w) => w.slug === course.slug).map((w) => (
                <li key={w.lessonId} className={TEXT_FONT}>
                  {format(isQueen(w.to) ? words.queen : words.walk, { order: w.order, from: w.from, to: w.to })}
                </li>
              ))}
            </ul>
          </div>
        ))}
        {stamp('mt-6 max-sm:hidden')}
      </div>
    </>
  )
}
