import type { Language } from '@chess-openings/domain'
import { format, formatNumber, plural, type PluralForms } from '@/i18n/format'
import type { Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'
import { courseName } from './course-name'
import { lessonTitleParts } from './lesson-title'
import { formatNextReview } from './profile'
import { quickReviewStart } from './quick-review'
import { DAILY_REVIEW_LIMIT } from './review-session'
import { reviewMinutes, type CourseCount, type TodayPage } from './today-plan'

type T = Messages['today']

// The sentence at the top of the dashboard, the line under it and its button, in words.
export interface TodayWords {
  title: string
  detail: string | null
  // The language of the detail when it quotes a lesson's title, which may carry moves.
  detailLanguage?: Language
  // Beside the button: how long the reviews take.
  note: string | null
  // `quiet`: the day is done, so the button is an offer and not the way.
  action: { label: string; href: string; quiet?: boolean } | null
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

export function todayWords(t: T, locale: Locale, page: TodayPage, next: { dueNow: number; backTomorrow: number; nextReview: string | null }, now: Date = new Date()): TodayWords {
  const word = (n: number) => t.numbers[n - 1] ?? formatNumber(locale, n)
  // plural() writes {count} as a digit; here it is a word, opening the sentence or inside it.
  const counted = (n: number, forms: PluralForms, values: Record<string, string | number> = {}) =>
    capital(plural(locale, n, { one: forms.one, other: forms.other.replace('{count}', word(n)) }, values))
  const lessonHref = (id: string) => `/lessons/${id}`

  switch (page.kind) {
    case 'first': {
      const { lesson } = page
      // A lesson opened and left unfinished is the book this student chose.
      const { title, label } = lesson?.hasProgress
        ? { title: format(t.first.opened, { order: lesson.lessonOrder }), label: t.first.resume }
        : { title: t.first.title, label: t.start }
      return lesson
        ? { title, ...lessonLine(t, lesson, lesson.hasProgress ? t.first.openedDetail : t.lesson.detail), note: null, action: { label, href: lessonHref(lesson.lessonId) } }
        : { title, detail: null, note: null, action: { label: t.free.action, href: '/openings' } }
    }
    case 'comeback': {
      const { lesson, first, reviews } = page
      const title = lesson ? format(t.comeback.title, { order: lesson.lessonOrder }) : t.comeback.titlePlain
      if (first) return { title, detail: plural(locale, reviewMinutes(reviews), t.comeback.reviews), note: null, action: { label: t.start, href: quickReviewStart(first, reviews, '/painel') } }
      return { title, detail: t.comeback.lesson, note: null, action: lesson && { label: t.lesson.action, href: lessonHref(lesson.lessonId) } }
    }
    case 'reviews': {
      const { ownMoves, pawns, walkers, cards, later, start, lesson } = page
      const values = { order: lesson?.lessonOrder ?? '' }
      const invites = lesson !== null && later === 0
      const lessons = pawns + cards
      const parts = ownMoves > 0 && lessons > 0 ? [counted(ownMoves, t.ownMoves.first)] : []
      if (pawns > 0) parts.push(whereTheyAre(t, word, walkers))
      if (pawns > 0 && cards > 0) parts.push(counted(cards, invites ? t.cards.moreAndLesson : t.cards.more, values))
      else if (invites) parts.push(format(t.ifTime, values))
      if (later > 0) parts.push(t.later)
      return {
        title: pawns > 0 ? counted(pawns, t.pawns.title) : cards > 0 ? counted(cards, t.cards.title) : counted(ownMoves, t.ownMoves.title),
        detail: parts.join(' ') || null,
        note: plural(locale, reviewMinutes(lessons, ownMoves), t.minutes),
        action: { label: t.start, href: start },
      }
    }
    case 'lesson': {
      const { lesson } = page
      const title = lesson.hasProgress ? format(t.lesson.halfway, { order: lesson.lessonOrder }) : t.lesson.title
      return { title, ...lessonLine(t, lesson), note: null, action: { label: t.lesson.action, href: lessonHref(lesson.lessonId) } }
    }
    case 'done': {
      // What waits from today comes back tomorrow too, up to a day's session.
      const tomorrow = Math.min(DAILY_REVIEW_LIMIT, next.dueNow + next.backTomorrow)
      const detail = tomorrow > 0 ? counted(tomorrow, t.done.tomorrow)
        : next.nextReview ? format(t.done.next, { when: formatNextReview(next.nextReview, locale, now) })
        : t.done.nothing
      return { title: t.done.title, detail, note: null, action: page.lesson && { label: format(t.done.lesson, { order: page.lesson.lessonOrder }), href: lessonHref(page.lesson.lessonId), quiet: true } }
    }
    case 'free':
      return { title: t.free.title, detail: t.free.detail, note: null, action: { label: t.free.action, href: '/openings' } }
  }
}

function lessonLine(t: T, lesson: Extract<TodayPage, { kind: 'lesson' }>['lesson'], line = t.lesson.detail): Pick<TodayWords, 'detail' | 'detailLanguage'> {
  const { name } = lessonTitleParts(lesson.lessonTitle, lesson.openingName)
  return { detail: format(line, { order: lesson.lessonOrder, course: courseName(lesson.openingName), lesson: name }), detailLanguage: lesson.openingLanguage }
}

// "Dois em Abertura do Bispo e um em Sistema Londres.": at most two courses by name.
function whereTheyAre(t: T, word: (n: number) => string, walkers: CourseCount[]): string {
  if (walkers.length === 1) return format(t.pawns.oneCourse, { course: courseName(walkers[0].name) })
  const named = walkers.slice(0, 2).map((c) => format(t.pawns.byCourse, { count: word(c.count), course: courseName(c.name) }))
  const others = walkers.slice(2).reduce((sum, c) => sum + c.count, 0)
  if (others > 0) named.push(format(t.pawns.others, { count: word(others) }))
  return capital(`${named.slice(0, -1).join(', ')}${t.pawns.join}${named[named.length - 1]}.`)
}
