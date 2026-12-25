import type { Language } from '../entities/Language'

// Read model for the profile screen: the gamification state the platform persists (XP,
// streak, study style) plus aggregates of the user's SM-2 progress. Dates are ISO strings
// because this shape crosses HTTP.

import type { LevelProgress } from '../entities/Level'
import type { DailyGoalProgress } from '../entities/DailyGoal'
import type { AchievementKey, AchievementProgress } from '../entities/Achievement'

export interface UnlockedAchievement {
  key: AchievementKey
  unlockedAt: string
}

// The day at a glance, small enough to load on every page of the app (the goal ring at the top).
export interface TodaySummary {
  dailyGoal: DailyGoalProgress
  // False while the student is on the default goal.
  goalChosen: boolean
  streak: number
  // Days off still to use this week without breaking the run (see Streak).
  streakFreezes: number
  // Focus blocks counted today.
  pomodorosToday: number
}

// What the shell around every page shows: the day, the level and how many cards are due now (the
// same count as ReviewStats.due), without loading the profile and its catalog.
export interface ShellSummary extends TodaySummary {
  // ISO; null before the first study day.
  lastStudyDate: string | null
  due: number
  // Moves of the repertoire due now, besides those cards.
  ownMovesDue: number
  // False until the games the repertoire is measured against are imported: without them there is no page.
  repertoireOpen: boolean
  xp: number
  level: LevelProgress
}

// The answer to a finished focus block.
export interface PomodoroOutcome {
  counted: boolean
  xpEarned: number
  // Why it did not count (see PomodoroRefusal).
  reason: string | null
  today: TodaySummary
  newAchievements: AchievementKey[]
}

export interface OpeningProgress {
  id: string
  name: string
  slug: string
  styleTags: string[]
  // The language the course is written in (its moves are shown in that notation).
  language: Language
  // The tutorial (how the pieces move): shown apart from the openings, and never reviewed.
  isTutorial: boolean
  completedLessons: number
  totalLessons: number
  // When the student last recorded progress in this course (ISO); null when never.
  lastStudiedAt: string | null
}

export interface ReviewStats {
  // Practice exercises whose next review date has already passed.
  due: number
  // Practice exercises attempted at least once, i.e. with an SM-2 review schedule.
  scheduled: number
  // Practice exercises whose review interval reached MATURE_INTERVAL_DAYS.
  mastered: number
  nextReview: string | null
}

// The lesson the user should open next, never one already done: the first unfinished lesson of
// the book on the library's desk (see deskBook).
export interface ContinueLesson {
  lessonId: string
  lessonTitle: string
  // Its number in the course ("lesson 8").
  lessonOrder: number
  openingName: string
  openingSlug: string
  openingLanguage: Language
  // Position at the end of the lesson's practice line.
  fen: string
  // Whether the user already attempted any exercise of this lesson (one of its cards).
  hasProgress: boolean
  remainingLessons: number
}

export interface UserProfile {
  name: string | null
  email: string
  styleArchetype: string | null
  memberSince: string
  xp: number
  level: LevelProgress
  // Effective streak (see currentStreak): 0 once a day was missed.
  streak: number
  // Length of the last run of consecutive study days, ending on lastStudyDate. Unlike
  // `streak` it survives a missed day, which lets the UI redraw the days of that run.
  lastRunLength: number
  // The longest run ever.
  bestStreak: number
  lastStudyDate: string | null
  // Days off (YYYY-MM-DD, Brasília): inside the run, but not studied.
  frozenDays: string[]
  lessonsCompleted: number
  totalLessons: number
  reviews: ReviewStats
  today: TodaySummary
  achievements: UnlockedAchievement[]
  nextAchievement: AchievementProgress | null
  // The locked milestones closest to done (see achievementsInProgress), at most three.
  upcomingAchievements: AchievementProgress[]
  continueLesson: ContinueLesson | null
  openings: OpeningProgress[]
}
