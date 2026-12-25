import { describe, it, expect } from 'vitest'
import { planGuestMerge } from '../GuestMerge'
import { accountSnapshot as snapshot } from './account-snapshot'

const day = (iso: string) => new Date(`${iso}T12:00:00Z`)

describe('planGuestMerge', () => {
  it('adds up the XP of both accounts', () => {
    const plan = planGuestMerge(snapshot({ userId: 'g', xp: 30 }), snapshot({ xp: 100 }))
    expect(plan.user.xp).toBe(130)
    expect(plan).toMatchObject({ guestId: 'g', accountId: 'acc' })
  })

  it('keeps the most recent SM-2 state of each exercise and brings the ones the account lacks', () => {
    const guest = snapshot({
      userId: 'g',
      progress: [
        { exerciseId: 'only-guest', updatedAt: day('2026-12-14'), rank: 5 },
        { exerciseId: 'newer-in-guest', updatedAt: day('2026-12-14'), rank: 5 },
        { exerciseId: 'older-in-guest', updatedAt: day('2026-12-01'), rank: 5 },
      ],
    })
    const account = snapshot({
      progress: [
        { exerciseId: 'newer-in-guest', updatedAt: day('2026-12-10'), rank: 5 },
        { exerciseId: 'older-in-guest', updatedAt: day('2026-12-10'), rank: 5 },
        { exerciseId: 'only-account', updatedAt: day('2026-12-10'), rank: 5 },
      ],
    })

    const plan = planGuestMerge(guest, account)

    expect(plan.progressFromGuest.sort()).toEqual(['newer-in-guest', 'only-guest'])
  })

  it('keeps the pawn that is further ahead, whichever schedule wins', () => {
    const plan = planGuestMerge(
      snapshot({
        progress: [
          { exerciseId: 'guest-newer', updatedAt: day('2026-12-14'), rank: 5 },
          { exerciseId: 'guest-older', updatedAt: day('2026-12-01'), rank: 7 },
          { exerciseId: 'same-square', updatedAt: day('2026-12-14'), rank: 6 },
          { exerciseId: 'only-guest', updatedAt: day('2026-12-14'), rank: 5 },
        ],
      }),
      snapshot({
        progress: [
          { exerciseId: 'guest-newer', updatedAt: day('2026-12-10'), rank: 8 },
          { exerciseId: 'guest-older', updatedAt: day('2026-12-10'), rank: 5 },
          { exerciseId: 'same-square', updatedAt: day('2026-12-10'), rank: 6 },
        ],
      }),
    )

    expect(plan.pawns).toEqual([
      { exerciseId: 'guest-newer', rank: 8 },
      { exerciseId: 'guest-older', rank: 7 },
    ])
  })

  describe('streak', () => {
    const merged = (guest: Parameters<typeof snapshot>[0], account: Parameters<typeof snapshot>[0]) =>
      planGuestMerge(snapshot({ userId: 'g', ...guest }), snapshot(account)).user

    it('counts the day studied as a guest once, right after the last day of the account', () => {
      expect(
        merged({ streak: 1, lastStudyDate: day('2026-12-14') }, { streak: 5, lastStudyDate: day('2026-12-13') }),
      ).toMatchObject({ streak: 6, lastStudyDate: day('2026-12-14') })
    })

    it('never counts a day twice: runs over the same days give the longer one', () => {
      expect(merged({ streak: 3, lastStudyDate: day('2026-12-14') }, { streak: 5, lastStudyDate: day('2026-12-14') }).streak).toBe(5)
      // The account has 10 to 13, the guest 12 to 14: five days in all.
      expect(merged({ streak: 3, lastStudyDate: day('2026-12-14') }, { streak: 4, lastStudyDate: day('2026-12-13') }).streak).toBe(5)
    })

    it('takes the day nobody studied as a day off, as studying after it would', () => {
      const user = merged(
        { streak: 1, lastStudyDate: day('2026-12-14') },
        { streak: 30, lastStudyDate: day('2026-12-12'), restDays: ['2026-12-01'] },
      )
      expect(user).toMatchObject({ streak: 31, best: 31, restDays: ['2026-12-01', '2026-12-13'] })
    })

    it('takes no day off where the guest studied', () => {
      const user = merged({ streak: 2, lastStudyDate: day('2026-12-14') }, { streak: 30, lastStudyDate: day('2026-12-12') })
      expect(user).toMatchObject({ streak: 32, restDays: [] })
    })

    it('starts over when the gap is longer than the days off, and keeps the best run', () => {
      const user = merged({ streak: 1, lastStudyDate: day('2026-12-14') }, { streak: 9, best: 12, lastStudyDate: day('2026-12-01') })
      expect(user).toMatchObject({ streak: 1, best: 12, restDays: [] })
    })

    it('leaves the account as it was when the guest never studied', () => {
      const habit = { streak: 30, best: 30, lastStudyDate: day('2026-12-12'), restDays: ['2026-12-01'] }
      expect(merged({}, habit)).toMatchObject(habit)
    })

    it('extends the guest run when the account is the one that studied last', () => {
      expect(
        merged({ streak: 2, lastStudyDate: day('2026-12-13') }, { streak: 1, lastStudyDate: day('2026-12-14') }),
      ).toMatchObject({ streak: 3, lastStudyDate: day('2026-12-14') })
    })
  })

  it('adds the XP of the day only when both studied on the same day', () => {
    const today = { dailyXp: 24, dailyXpDate: day('2026-12-14') }
    const sameDay = planGuestMerge(snapshot({ ...today }), snapshot({ dailyXp: 10, dailyXpDate: day('2026-12-14') }))
    const dayBefore = planGuestMerge(snapshot({ ...today }), snapshot({ dailyXp: 10, dailyXpDate: day('2026-12-13') }))
    expect(sameDay.user).toMatchObject({ dailyXp: 34, dailyXpDate: day('2026-12-14') })
    expect(dayBefore.user).toMatchObject(today)
    expect(planGuestMerge(snapshot(), snapshot(today)).user).toMatchObject(today)
  })

  it('keeps the puzzle rating of the account and the best quick run of the two', () => {
    const guest = snapshot({ puzzleProfile: { rating: 900, ratedAttempts: 3, rushBest: 12 } })
    const plan = (profile: { rating: number; ratedAttempts: number; rushBest: number } | null) =>
      planGuestMerge(guest, snapshot({ puzzleProfile: profile })).puzzleProfile

    expect(plan({ rating: 1200, ratedAttempts: 40, rushBest: 8 })).toEqual({ rating: 1200, ratedAttempts: 40, rushBest: 12 })
    expect(plan({ rating: 800, ratedAttempts: 0, rushBest: 20 })).toEqual({ rating: 900, ratedAttempts: 3, rushBest: 20 })
    expect(plan(null)).toEqual(guest.puzzleProfile)
  })

  it('moves the cards the account lacks and folds the ones it has, scheduled by the last answer', () => {
    const plan = planGuestMerge(
      snapshot({
        mistakeCards: [
          { id: 'g1', key: 'new', answeredAt: null },
          { id: 'g2', key: 'answered-later', answeredAt: day('2026-12-14') },
          { id: 'g3', key: 'answered-before', answeredAt: day('2026-12-01') },
          { id: 'g4', key: 'never-answered', answeredAt: null },
        ],
      }),
      snapshot({
        mistakeCards: [
          { id: 'a2', key: 'answered-later', answeredAt: day('2026-12-10') },
          { id: 'a3', key: 'answered-before', answeredAt: day('2026-12-10') },
          { id: 'a4', key: 'never-answered', answeredAt: null },
        ],
      }),
    )
    expect(plan.mistakeCards).toEqual({
      move: ['g1'],
      fold: [
        { guestCardId: 'g2', accountCardId: 'a2', takeSchedule: true },
        { guestCardId: 'g3', accountCardId: 'a3', takeSchedule: false },
        { guestCardId: 'g4', accountCardId: 'a4', takeSchedule: false },
      ],
    })
  })

  it('lets the account win on path choices, courses, style and goal, filling only what it lacks', () => {
    const guest = snapshot({
      userId: 'g',
      styleArchetype: 'tactical',
      dailyGoal: 50,
      choiceFamilies: ['bispo', 'caro-kann'],
      courses: ['siciliana', 'francesa'],
    })
    const account = snapshot({
      styleArchetype: 'positional',
      dailyGoal: 10,
      choiceFamilies: ['bispo'],
      courses: ['siciliana'],
    })

    const plan = planGuestMerge(guest, account)

    expect(plan.user).toMatchObject({ styleArchetype: 'positional', dailyGoal: 10 })
    expect(plan.choicesFromGuest).toEqual(['caro-kann'])
    expect(plan.coursesFromGuest).toEqual(['francesa'])
  })

  it('takes the guest style when the account has none', () => {
    const plan = planGuestMerge(snapshot({ userId: 'g', styleArchetype: 'tactical' }), snapshot())
    expect(plan.user.styleArchetype).toBe('tactical')
  })

  describe('the repertoire', () => {
    const move = (id: string, san: string, chosen: string, answered: string | null = null) => ({
      id, key: 'black/after 1.d4', san, chosenAt: day(chosen), answeredAt: answered ? day(answered) : null,
    })
    const merge = (guest: ReturnType<typeof move>, account?: ReturnType<typeof move>) =>
      planGuestMerge(snapshot({ userId: 'g', repertoireMoves: [guest] }), snapshot({ repertoireMoves: account ? [account] : [] })).repertoireMoves
    const pair = { guestCardId: 'g1', accountCardId: 'a1' }

    it('brings the moves the account lacks', () => {
      expect(merge(move('g1', 'd5', '2026-12-14'))).toEqual({ move: ['g1'], fold: [], takeMove: [] })
    })

    it('makes one card of the same move, with the schedule of who practised last', () => {
      expect(merge(move('g1', 'd5', '2026-12-01', '2026-12-14'), move('a1', 'd5', '2026-12-02', '2026-12-10'))).toEqual({ move: [], fold: [{ ...pair, takeSchedule: true }], takeMove: [] })
      // Chosen again as a guest, never practised there: the dates of the account stay.
      expect(merge(move('g1', 'd5', '2026-12-14'), move('a1', 'd5', '2026-12-02', '2026-12-10')).fold).toEqual([{ ...pair, takeSchedule: false }])
    })

    it('keeps the move chosen last when they differ', () => {
      expect(merge(move('g1', 'Nf6', '2026-12-14'), move('a1', 'd5', '2026-12-02', '2026-12-15'))).toEqual({ move: [], fold: [{ ...pair, takeSchedule: true }], takeMove: [pair] })
      expect(merge(move('g1', 'Nf6', '2026-12-01', '2026-12-15'), move('a1', 'd5', '2026-12-02'))).toEqual({ move: [], fold: [{ ...pair, takeSchedule: false }], takeMove: [] })
    })

    it("fills in the rating band only where the account has none", () => {
      const guest = snapshot({ userId: 'g', ratingBand: 'FROM_1400', ratingBandSource: 'GAMES' })
      expect(planGuestMerge(guest, snapshot()).user).toMatchObject({ ratingBand: 'FROM_1400', ratingBandSource: 'GAMES' })
      expect(planGuestMerge(guest, snapshot({ ratingBand: 'UP_TO_1000', ratingBandSource: 'CHOSEN' })).user).toMatchObject({ ratingBand: 'UP_TO_1000', ratingBandSource: 'CHOSEN' })
    })
  })
})
