import type { Prisma } from '@prisma/client'

const lesson = { select: { id: true, title: true, opening: { select: { name: true, slug: true } } } } as const
const exercise = { select: { title: true, cardKind: true, lesson } } as const
const puzzle = { select: { lichessId: true } } as const
const oldestFirst = { createdAt: 'asc' } as const
const schedule = { easinessFactor: true, interval: true, repetitions: true, nextReview: true } as const

// What "download my data" hands over: every column and relation about the person, with the names of
// the lessons beside them. A column added to User has to enter here or in NOT_EXPORTED: a test
// compares both with the schema.
export const ACCOUNT_DATA = {
  id: true,
  email: true,
  name: true,
  role: true,
  createdAt: true,
  guestSeenAt: true,
  styleArchetype: true,
  studyReminders: true,
  remindersAskedAt: true,
  knowsMoves: true,
  ratingBand: true,
  ratingBandSource: true,
  xp: true,
  streak: true,
  bestStreak: true,
  lastStudyDate: true,
  frozenDays: true,
  dailyGoal: true,
  dailyXp: true,
  dailyXpDate: true,
  progress: { select: { exercise, rank: true, ...schedule, leftBookAt: true, updatedAt: true }, orderBy: { updatedAt: 'asc' } },
  practiceSubmissions: {
    select: { exercise, quality: true, xpEarned: true, seconds: true, missedMoves: true, helpedMoves: true, path: true, shown: true, createdAt: true },
    orderBy: oldestFirst,
  },
  achievements: { select: { key: true, unlockedAt: true, context: true }, orderBy: { unlockedAt: 'asc' } },
  pomodoros: { select: { startedAt: true, endedAt: true, xpEarned: true }, orderBy: { startedAt: 'asc' } },
  sparringGames: {
    select: { startFen: true, moves: true, player: true, level: true, ending: true, hints: true, undos: true, evalShown: true, xpEarned: true, reviewedAt: true, reviewXp: true, createdAt: true },
    orderBy: oldestFirst,
  },
  openingChoices: { select: { family: true, style: true, updatedAt: true } },
  coursePurchases: {
    select: { course: true, email: true, amount: true, currency: true, country: true, presale: true, paidAt: true, disputed: true, returnReason: true, returnState: true },
    orderBy: { paidAt: 'asc' },
  },
  courseAccesses: { select: { course: true, source: true, grantedAt: true } },
  courseRequests: { select: { family: true, color: true, platform: true, language: true, day: true }, orderBy: oldestFirst },
  puzzleProfile: { select: { rating: true, ratedAttempts: true, rushBest: true, updatedAt: true } },
  puzzleAttempts: {
    select: { puzzle, result: true, rated: true, ratingBefore: true, ratingAfter: true, xpEarned: true, source: true, createdAt: true },
    orderBy: oldestFirst,
  },
  puzzleRushRuns: { select: { startedAt: true, finishedAt: true, score: true, xpEarned: true }, orderBy: { startedAt: 'asc' } },
  puzzleServes: { select: { puzzle, servedAt: true, source: true }, orderBy: { servedAt: 'asc' } },
  gameMistakes: {
    select: {
      platform: true,
      gameUrl: true,
      ply: true,
      fen: true,
      playedSan: true,
      bestSan: true,
      kind: true,
      ...schedule,
      createdAt: true,
      attempts: { select: { result: true, quality: true, xpEarned: true, createdAt: true }, orderBy: oldestFirst },
    },
    orderBy: oldestFirst,
  },
  safetyCards: {
    select: {
      puzzle,
      kind: true,
      ...schedule,
      createdAt: true,
      attempts: { select: { result: true, quality: true, squares: true, xpEarned: true, createdAt: true }, orderBy: oldestFirst },
    },
    orderBy: oldestFirst,
  },
  repertoireMoves: {
    select: {
      color: true,
      line: true,
      san: true,
      source: true,
      ...schedule,
      chosenAt: true,
      attempts: { select: { result: true, quality: true, xpEarned: true, createdAt: true }, orderBy: oldestFirst },
    },
    orderBy: { chosenAt: 'asc' },
  },
  coordinateRounds: {
    select: { kind: true, mode: true, side: true, correct: true, total: true, bestCombo: true, xpEarned: true, createdAt: true },
    orderBy: oldestFirst,
  },
  assistantUsage: { select: { day: true, count: true }, orderBy: { day: 'asc' } },
  productEvents: { select: { type: true, day: true, lessonId: true, createdAt: true }, orderBy: oldestFirst },
  studyRemindersSent: { select: { day: true }, orderBy: { day: 'asc' } },
} satisfies Prisma.UserSelect

// The purchases made with the account's e-mail, or whose code the account used.
export const purchasesOf = (userId: string, email: string): Prisma.CourseSaleWhereInput => ({
  OR: [{ email: { equals: email, mode: 'insensitive' } }, { code: { accesses: { some: { userId } } } }],
})

export const NOT_EXPORTED: Record<string, string> = {
  password: 'a secret, stored scrambled',
  sessionVersion: 'internal counter of the sessions',
  streakFreezes: 'unused since the days off',
  passwordResetTokens: 'a secret, stored scrambled, valid for one hour',
  gameMistakeAttempts: 'inside gameMistakes',
  safetyAttempts: 'inside safetyCards',
  repertoireAttempts: 'inside repertoireMoves',
  accessCodes: "an administrator's work, not a student's data",
  classroomsManaged: 'planned, no screen writes it',
  enrollments: 'planned, no screen writes it',
}
