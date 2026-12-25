import { ApiProperty } from '@nestjs/swagger'
import { LANGUAGES, type AchievementProgress, type DailyGoalProgress, type TodaySummary, type UnlockedAchievement, type ContinueLesson, type Language, type LevelProgress, type OpeningProgress, type ReviewStats, type ShellSummary, type UserProfile } from '@chess-openings/domain'

class OpeningProgressDto implements OpeningProgress {
  @ApiProperty() id: string
  @ApiProperty() name: string
  @ApiProperty() slug: string
  @ApiProperty({ type: [String] }) styleTags: string[]
  @ApiProperty({ enum: LANGUAGES, description: 'The language the course is written in.' }) language: Language
  @ApiProperty({ description: 'The tutorial (how the pieces move) rather than an opening.' }) isTutorial: boolean
  @ApiProperty() completedLessons: number
  @ApiProperty() totalLessons: number
  @ApiProperty({ type: String, format: 'date-time', nullable: true, description: 'Last progress recorded in this course.' }) lastStudiedAt: string | null
}

class ReviewStatsDto implements ReviewStats {
  @ApiProperty({ description: 'Practice exercises due for review now.' }) due: number
  @ApiProperty({ description: 'Practice exercises with an SM-2 review schedule (attempted at least once).' }) scheduled: number
  @ApiProperty({ description: 'Practice exercises whose review interval reached 21 days.' }) mastered: number
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) nextReview: string | null
}

class LevelProgressDto implements LevelProgress {
  @ApiProperty({ description: 'Derived from XP; each level costs 100 XP more than the previous.' }) level: number
  @ApiProperty() xpIntoLevel: number
  @ApiProperty() xpForNextLevel: number
}

class ContinueLessonDto implements ContinueLesson {
  @ApiProperty() lessonId: string
  @ApiProperty() lessonTitle: string
  @ApiProperty({ description: 'Its number in the course.' }) lessonOrder: number
  @ApiProperty() openingName: string
  @ApiProperty() openingSlug: string
  @ApiProperty({ enum: LANGUAGES }) openingLanguage: Language
  @ApiProperty({ description: 'Position at the end of the lesson practice line.' }) fen: string
  @ApiProperty() hasProgress: boolean
  @ApiProperty() remainingLessons: number
}

export class UserProfileDto implements UserProfile {
  @ApiProperty({ nullable: true }) name: string | null
  @ApiProperty() email: string
  @ApiProperty({ nullable: true }) styleArchetype: string | null
  @ApiProperty({ type: String, format: 'date-time' }) memberSince: string
  @ApiProperty() xp: number
  @ApiProperty({ type: LevelProgressDto }) level: LevelProgressDto
  @ApiProperty({ description: 'Study days of the current run; 0 once the days missed no longer fit the two days off of their week.' }) streak: number
  @ApiProperty({ description: 'Length of the last run of study days, ending on lastStudyDate.' }) lastRunLength: number
  @ApiProperty({ description: 'Length of the longest run ever.' }) bestStreak: number
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) lastStudyDate: string | null
  @ApiProperty({ type: [String], description: 'Days (YYYY-MM-DD, Brasília) taken off inside the run.' }) frozenDays: string[]
  @ApiProperty() lessonsCompleted: number
  @ApiProperty() totalLessons: number
  @ApiProperty({ type: ReviewStatsDto }) reviews: ReviewStatsDto
  @ApiProperty({ type: Object, description: "The day's goal, streak and days off left (same as GET /progress/today)." }) today: TodaySummary
  @ApiProperty({ type: [Object], description: 'Milestones reached, oldest first.' }) achievements: UnlockedAchievement[]
  @ApiProperty({ type: Object, nullable: true, description: 'The locked milestone closest to done.' }) nextAchievement: AchievementProgress | null
  @ApiProperty({ type: [Object], description: 'The locked milestones closest to done, at most three.' }) upcomingAchievements: AchievementProgress[]
  @ApiProperty({ type: ContinueLessonDto, nullable: true }) continueLesson: ContinueLessonDto | null
  @ApiProperty({ type: [OpeningProgressDto] }) openings: OpeningProgressDto[]
}

export class ShellSummaryDto implements ShellSummary {
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) lastStudyDate: string | null
  @ApiProperty({ type: Object, description: 'XP earned today against the daily goal.' }) dailyGoal: DailyGoalProgress
  @ApiProperty({ description: 'False while the student is on the default goal.' }) goalChosen: boolean
  @ApiProperty({ description: 'Consecutive study days; 0 once a day was missed.' }) streak: number
  @ApiProperty() streakFreezes: number
  @ApiProperty({ description: 'Focus blocks counted today.' }) pomodorosToday: number
  @ApiProperty({ description: 'Cards due for review now, as in the profile and in GET /progress/reviews/due.' }) due: number
  @ApiProperty({ description: 'Moves of the repertoire due now, besides those cards.' }) ownMovesDue: number
  @ApiProperty({ description: 'False until the games the repertoire is measured against are imported.' }) repertoireOpen: boolean
  @ApiProperty() xp: number
  @ApiProperty({ type: LevelProgressDto }) level: LevelProgressDto
}
