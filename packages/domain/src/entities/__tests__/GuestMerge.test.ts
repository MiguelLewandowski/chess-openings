import { describe, it, expect } from 'vitest'
import { planGuestMerge, type AccountSnapshot } from '../GuestMerge'

const NOW = new Date('2026-12-14T15:00:00Z')
const day = (iso: string) => new Date(`${iso}T12:00:00Z`)

const snapshot = (overrides: Partial<AccountSnapshot> = {}): AccountSnapshot => ({
  userId: 'acc',
  xp: 0,
  streak: 0,
  lastStudyDate: null,
  styleArchetype: null,
  progress: [],
  submissionAttemptIds: [],
  choiceFamilies: [],
  courses: [],
  ...overrides,
})

describe('planGuestMerge', () => {
  it('adds up the XP of both accounts', () => {
    const plan = planGuestMerge(snapshot({ userId: 'g', xp: 30 }), snapshot({ xp: 100 }), NOW)
    expect(plan.user.xp).toBe(130)
    expect(plan).toMatchObject({ guestId: 'g', accountId: 'acc' })
  })

  it('keeps the most recent SM-2 state of each exercise and brings the ones the account lacks', () => {
    const guest = snapshot({
      userId: 'g',
      progress: [
        { exerciseId: 'only-guest', updatedAt: day('2026-12-14') },
        { exerciseId: 'newer-in-guest', updatedAt: day('2026-12-14') },
        { exerciseId: 'older-in-guest', updatedAt: day('2026-12-01') },
      ],
    })
    const account = snapshot({
      progress: [
        { exerciseId: 'newer-in-guest', updatedAt: day('2026-12-10') },
        { exerciseId: 'older-in-guest', updatedAt: day('2026-12-10') },
        { exerciseId: 'only-account', updatedAt: day('2026-12-10') },
      ],
    })

    const plan = planGuestMerge(guest, account, NOW)

    expect(plan.progressFromGuest.sort()).toEqual(['newer-in-guest', 'only-guest'])
  })

  it('keeps the longer live streak and the latest study date, never inventing days', () => {
    const guest = snapshot({ userId: 'g', streak: 1, lastStudyDate: day('2026-12-14') })
    const account = snapshot({ streak: 5, lastStudyDate: day('2026-12-13') })

    const plan = planGuestMerge(guest, account, NOW)

    expect(plan.user.streak).toBe(5)
    expect(plan.user.lastStudyDate).toEqual(day('2026-12-14'))
  })

  it('ignores a streak that already broke', () => {
    const guest = snapshot({ userId: 'g', streak: 1, lastStudyDate: day('2026-12-14') })
    const account = snapshot({ streak: 9, lastStudyDate: day('2026-12-01') })

    expect(planGuestMerge(guest, account, NOW).user.streak).toBe(1)
  })

  it('lets the account win on path choices, courses and style, filling only what it lacks', () => {
    const guest = snapshot({
      userId: 'g',
      styleArchetype: 'tactical',
      choiceFamilies: ['bispo', 'caro-kann'],
      courses: ['siciliana', 'francesa'],
      submissionAttemptIds: ['a1', 'a2'],
    })
    const account = snapshot({
      styleArchetype: 'positional',
      choiceFamilies: ['bispo'],
      courses: ['siciliana'],
      submissionAttemptIds: ['a1'],
    })

    const plan = planGuestMerge(guest, account, NOW)

    expect(plan.user.styleArchetype).toBe('positional')
    expect(plan.choicesFromGuest).toEqual(['caro-kann'])
    expect(plan.coursesFromGuest).toEqual(['francesa'])
    expect(plan.submissionsFromGuest).toEqual(['a2'])
  })

  it('takes the guest style when the account has none', () => {
    const plan = planGuestMerge(snapshot({ userId: 'g', styleArchetype: 'tactical' }), snapshot(), NOW)
    expect(plan.user.styleArchetype).toBe('tactical')
  })
})
