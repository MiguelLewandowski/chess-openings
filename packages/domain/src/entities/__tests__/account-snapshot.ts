import type { AccountSnapshot } from '../GuestMerge'

// An empty account, to fill in with what a test is about.
export const accountSnapshot = (overrides: Partial<AccountSnapshot> = {}): AccountSnapshot => ({
  userId: 'acc',
  email: 'ana@example.com',
  xp: 0,
  streak: 0,
  lastStudyDate: null,
  freezes: 0,
  frozenDays: [],
  dailyXp: 0,
  dailyXpDate: null,
  dailyGoal: null,
  styleArchetype: null,
  puzzleProfile: null,
  progress: [],
  mistakeCards: [],
  safetyCards: [],
  choiceFamilies: [],
  courses: [],
  ...overrides,
})
