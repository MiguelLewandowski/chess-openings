import { describe, it, expect } from 'vitest'
import type { ContinueLesson, LessonPawn, Notebook } from '@chess-openings/domain'
import type { DueReview } from '@/lib/api-client'
import { messagesFor } from '@/i18n/messages'
import type { Locale } from '@/i18n/locales'
import { daysOffBefore, deskBook, reviewMinutes, reviewsByCourse, reviewsToday, splitSession, tallyGroups, todayPage, type TodayInput } from '../today-plan'
import { todayWords } from '../today-words'

const now = new Date('2026-12-14T13:00:00Z')
const daysAgo = (days: number) => new Date(now.getTime() - days * 86_400_000).toISOString()

function review(id: string, slug: string, name: string, card = false): DueReview {
  return {
    nextReview: daysAgo(1),
    easinessFactor: 2.5,
    daysAway: 6,
    exercise: {
      id,
      title: `Exercise ${id}`,
      cardKind: card ? 'CRITICAL' : null,
      studentMoves: 6,
      lesson: { id: `lesson-${id}`, title: `Lesson ${id}`, order: 1, opening: { name, slug, language: 'pt' } },
    },
  } as DueReview
}
const bispo = (id: string, card = false) => review(id, 'bispo', 'Abertura do Bispo', card)
const londres = (id: string, card = false) => review(id, 'londres', 'Sistema Londres', card)

const lesson: ContinueLesson = {
  lessonId: 'l8',
  lessonTitle: 'O golpe 7.b4',
  lessonOrder: 8,
  openingName: 'Caro-Kann',
  openingSlug: 'caro-kann',
  openingLanguage: 'pt',
  fen: '8/8/8/8/8/8/8/8 w - - 0 1',
  hasProgress: false,
  remainingLessons: 11,
}

// A notebook where the lines of these reviews have a pawn that can walk.
const boards = (...reviews: DueReview[]): Pick<Notebook, 'pawns'>[] => [
  { pawns: reviews.map((r) => ({ lessonId: r.exercise.lesson.id, canWalk: true }) as LessonPawn) },
]

const input = (overrides: Partial<TodayInput> = {}): TodayInput => ({
  streak: 3,
  bestStreak: 5,
  lastStudyDate: daysAgo(1),
  scheduledReviews: 12,
  continueLesson: lesson,
  notebooks: [],
  due: [],
  now,
  ...overrides,
})

const words = (overrides: Partial<TodayInput> = {}, { locale = 'pt' as Locale, backTomorrow = 0, nextReview = null as string | null } = {}) => {
  const data = input(overrides)
  return todayWords(messagesFor(locale).today, locale, todayPage(data), { dueNow: data.due.length, backTomorrow, nextReview }, now)
}

describe('reviewMinutes', () => {
  it('should never promise less than one minute, and round up at 45 seconds per review', () => {
    expect([0, 1, 4, 7].map((count) => reviewMinutes(count))).toEqual([0, 1, 3, 6])
  })
})

describe('reviewsByCourse', () => {
  it('should count the reviews of each course, the biggest first, ties by name', () => {
    expect(reviewsByCourse([bispo('a'), londres('b'), londres('c')]).map(({ slug, count }) => [slug, count])).toEqual([['londres', 2], ['bispo', 1]])
    expect(reviewsByCourse([londres('b'), bispo('a')]).map((c) => c.slug)).toEqual(['bispo', 'londres'])
  })
})

describe('the day with reviews', () => {
  it('says how many pawns can walk, where, and what else there is', () => {
    const pawns = [bispo('a'), bispo('b'), londres('c')]
    const due = [...pawns, ...['d', 'e', 'f', 'g', 'h', 'i'].map((id) => bispo(id, true))]
    expect(words({ due, notebooks: boards(...pawns) })).toEqual({
      title: 'Três peões podem andar hoje.',
      detail: 'Dois em Abertura do Bispo e um em Sistema Londres. Mais seis cartões e, se der tempo, a lição 8.',
      note: 'uns 7 min',
      action: { label: 'Começar', href: '/lessons/lesson-a?exercise=a' },
    })
    expect(words({ due, notebooks: boards(...pawns) }, { locale: 'en' }).title).toBe('Three pawns can move today.')
    expect(words({ due, notebooks: boards(...pawns) }, { locale: 'es' }).detail).toBe('Dos en Abertura do Bispo y uno en Sistema Londres. Y seis tarjetas más. Si hay tiempo, la lección 8.')
  })

  it('writes one pawn in the singular and names its course', () => {
    expect(words({ due: [bispo('a')], notebooks: boards(bispo('a')) })).toMatchObject({ title: 'Um peão pode andar hoje.', detail: 'Em Abertura do Bispo. Se der tempo, a lição 8.' })
  })

  it('names two courses and counts the pawns of the others', () => {
    const due = [bispo('a'), bispo('b'), londres('c'), review('d', 'caro', 'Caro-Kann'), review('e', 'zeta', 'Zeta')]
    expect(words({ due, notebooks: boards(...due), continueLesson: null }).detail).toBe('Dois em Abertura do Bispo, um em Caro-Kann e dois em outros cadernos.')
  })

  it('speaks of cards when no pawn can walk', () => {
    expect(words({ due: [bispo('a', true)], continueLesson: null })).toMatchObject({ title: 'Um cartão volta hoje.', detail: null })
    expect(words({ due: [bispo('a', true), bispo('b')] })).toMatchObject({ title: 'Dois cartões voltam hoje.', detail: 'Se der tempo, a lição 8.' })
  })

  it("keeps to the day's session: the rest waits, without a number and without a lesson on top", () => {
    const due = Array.from({ length: 30 }, (_, i) => bispo(`r${i}`, true))
    expect(words({ due })).toMatchObject({ title: '20 cartões voltam hoje.', detail: 'O resto fica para os próximos dias.' })
    expect(words({ due, reviewedToday: 15 }).title).toBe('Cinco cartões voltam hoje.')
  })
})

describe('the day with moves of the repertoire', () => {
  it('plays them first, and says so before the lessons', () => {
    expect(words({ due: [bispo('a', true), bispo('b', true)], ownMovesDue: 2, continueLesson: null })).toMatchObject({
      title: 'Dois cartões voltam hoje.',
      detail: 'Primeiro, dois lances do seu repertório.',
      note: 'uns 3 min',
      action: { label: 'Começar', href: '/repertorio/treinar' },
    })
  })

  it('is a day of its own when nothing else is due', () => {
    expect(words({ ownMovesDue: 1, continueLesson: null }, { locale: 'en' })).toMatchObject({ title: 'One move of your repertoire comes back today.', detail: null })
  })

  it('shares the limit of the day with the lessons', () => {
    expect(splitSession({ lessons: 30, ownMoves: 3 }, 0)).toMatchObject({ ownMoves: 3, lessons: 17 })
    expect(splitSession({ lessons: 30, ownMoves: 3 }, 18)).toMatchObject({ ownMoves: 2, lessons: 0 })
  })

  it('reaches who never opened a lesson, and who comes back with only them due', () => {
    expect(todayPage(input({ streak: 0, bestStreak: 0, lastStudyDate: null, scheduledReviews: 0, ownMovesDue: 1 })).kind).toBe('reviews')
    expect(todayPage(input({ streak: 0, lastStudyDate: daysAgo(10), ownMovesDue: 1 })).kind).toBe('reviews')
    expect(todayPage(input({ streak: 0, lastStudyDate: daysAgo(10), ownMovesDue: 1, due: [bispo('a')] })).kind).toBe('comeback')
  })
})

describe('the day without reviews', () => {
  it('opens the next lesson, or the one left halfway', () => {
    expect(words()).toMatchObject({ title: 'Hoje tem lição nova.', detail: 'Lição 8 de Caro-Kann: O golpe 7.b4', detailLanguage: 'pt', action: { label: 'Abrir a lição', href: '/lessons/l8' } })
    expect(words({ continueLesson: { ...lesson, hasProgress: true } }).title).toBe('A lição 8 ficou pela metade.')
  })

  it('leads to the library when every lesson was read', () => {
    expect(words({ continueLesson: null })).toMatchObject({ title: 'Nada volta hoje.', action: { href: '/openings' } })
  })

  it('goes back to the book a new student opened and left', () => {
    const fresh = { streak: 0, bestStreak: 0, lastStudyDate: null, scheduledReviews: 0 }
    expect(words({ ...fresh, continueLesson: { ...lesson, lessonOrder: 1, hasProgress: true } })).toMatchObject({ title: 'O livro ficou aberto na lição 1.', action: { label: 'Voltar à lição', href: '/lessons/l8' } })
  })

  it('opens the first book for who never studied', () => {
    expect(words({ streak: 0, bestStreak: 0, lastStudyDate: null, scheduledReviews: 0 })).toMatchObject({ title: 'Abra o primeiro livro.', action: { label: 'Começar', href: '/lessons/l8' } })
  })
})

describe('done for today', () => {
  const today = { lastStudyDate: daysAgo(0) }

  it('comes when the reviews of the day end, and says what comes back tomorrow', () => {
    expect(words({ ...today, reviewedToday: 4 }, { backTomorrow: 3 })).toMatchObject({
      title: 'Por hoje está feito.',
      detail: 'Amanhã voltam três cartões.',
      action: { label: 'Ler a lição 8', href: '/lessons/l8', quiet: true },
    })
  })

  it('counts for tomorrow what waits from today, up to a session', () => {
    const due = Array.from({ length: 30 }, (_, i) => bispo(`r${i}`, true))
    expect(words({ ...today, reviewedToday: 20, due }, { backTomorrow: 2 }).detail).toBe('Amanhã voltam 20 cartões.')
  })

  it('names the next day something comes back, when it is not tomorrow', () => {
    expect(words({ ...today, reviewedToday: 1 }, { nextReview: daysAgo(-4) }).detail).toBe('O próximo cartão volta em 4 dias.')
    expect(words({ ...today, reviewedToday: 1 }).detail).toBe('Nada volta amanhã.')
  })

  it('comes after a lesson too, but on the very first day the next lesson is still the way', () => {
    expect(todayPage(input(today)).kind).toBe('done')
    expect(todayPage(input({ ...today, streak: 1, bestStreak: 1 })).kind).toBe('lesson')
  })
})

describe('back after a week or more', () => {
  const due = Array.from({ length: 14 }, (_, i) => bispo(`r${i}`))
  const away = { streak: 0, lastStudyDate: daysAgo(10), due }

  it('opens where the notebook was left, with a short session and no overdue number', () => {
    const page = words(away)
    expect(page).toMatchObject({ title: 'O caderno ficou aberto na lição 8.', detail: '5 minutos de cartões bastam para hoje.' })
    expect(page.action?.href).toContain('/lessons/lesson-r0?exercise=r0')
    expect(JSON.stringify(page)).not.toContain('14')
    expect(reviewsToday({ lessons: 14, ownMoves: 0 }, 0, away.lastStudyDate, now)).toBe(6)
  })

  it('is enough for the day, as promised', () => {
    const after = { ...away, streak: 1, lastStudyDate: daysAgo(0), due: due.slice(6), reviewedToday: 6 }
    expect(todayPage(input(after)).kind).toBe('done')
    expect(todayPage(input({ ...after, reviewedToday: 5 })).kind).toBe('reviews')
  })

  it('leads to the lesson when nothing is due', () => {
    expect(words({ ...away, due: [] })).toMatchObject({ detail: 'Comece por ela, sem pressa.', action: { href: '/lessons/l8' } })
  })

  it('is a normal day at six days away', () => {
    expect(todayPage(input({ ...away, lastStudyDate: daysAgo(6) })).kind).toBe('reviews')
  })
})

describe('deskBook', () => {
  const books = [{ slug: 'finais' }, { slug: 'caro-kann' }, { slug: 'bispo' }]
  const page = (...due: DueReview[]) => todayPage({ streak: 3, bestStreak: 3, lastStudyDate: daysAgo(1), scheduledReviews: 9, continueLesson: lesson, notebooks: boards(...due), due, now })

  it('opens the book of the next lesson', () => {
    expect(deskBook(books, page(), 'caro-kann')).toEqual({ slug: 'caro-kann' })
    expect(deskBook(books, page(), undefined)).toEqual({ slug: 'finais' })
    expect(deskBook([], page(), 'caro-kann')).toBeNull()
  })

  it('opens the book whose pawns walk today, when none of the next lesson does', () => {
    expect(deskBook(books, page(bispo('1')), 'caro-kann')).toEqual({ slug: 'bispo' })
    expect(deskBook(books, page(bispo('1'), review('2', 'caro-kann', 'Caro-Kann')), 'caro-kann')).toEqual({ slug: 'caro-kann' })
  })
})

describe('daysOffBefore', () => {
  it('counts the days off right before today while the run holds', () => {
    expect([0, 1, 2, 3].map((d) => daysOffBefore(4, daysAgo(d), now))).toEqual([0, 0, 1, 2])
    expect(daysOffBefore(0, daysAgo(3), now)).toBe(0)
    expect(daysOffBefore(0, null, now)).toBe(0)
  })
})

describe('tallyGroups', () => {
  it('should bundle the days in fives, like marks on paper', () => {
    expect(tallyGroups(13)).toEqual({ groups: [5, 5, 3], hidden: 0 })
    expect(tallyGroups(0)).toEqual({ groups: [], hidden: 0 })
  })

  it('should stop drawing at the limit and count the rest', () => {
    expect(tallyGroups(47, 30)).toEqual({ groups: [5, 5, 5, 5, 5, 5], hidden: 17 })
  })
})
