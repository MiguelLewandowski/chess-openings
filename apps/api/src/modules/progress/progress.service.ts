import { BadRequestException, ConflictException, Injectable, UnauthorizedException } from '@nestjs/common'
import { Prisma } from '@prisma/client'
import { PrismaService } from '../../infrastructure/prisma.service'
import { PrismaUserProgressRepository } from '../../infrastructure/repositories/prisma-user-progress.repository'
import { PrismaUserRepository } from '../../infrastructure/repositories/prisma-user.repository'
import { dueReviewsWhere, findActivePaths } from '../../infrastructure/due-reviews.query'
import { PrismaPomodoroRepository } from '../../infrastructure/repositories/prisma-pomodoro.repository'
import {
  ACHIEVEMENTS,
  CompleteExercise,
  CompletePomodoro,
  InvalidDailyGoalError,
  calendarDaysBetween,
  type PomodoroOutcome,
  MATURE_INTERVAL_DAYS,
  SetDailyGoal,
  dailyGoalProgress,
  effectiveDailyGoal,
  isAchievementKey,
  nextAchievement,
  reachedAchievements,
  xpEarnedToday,
  type AchievementKey,
  type AchievementStats,
  type TodaySummary,
  type UnlockedAchievement,
  currentStreak,
  lessonTrack,
  levelFromXp,
  mainLine,
  openingFirstMoves,
  type ContinueLesson,
  type Language,
  type ExerciseCompletion,
  type LineNode,
  type PracticeAttempt,
  type UserProfile,
} from '@chess-openings/domain'

const STARTING_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
// Plies of the first lesson shown on each opening card ("1.c4 e5 2.Nc3 Nf6").
const OPENING_PREVIEW_PLIES = 4

interface ProfileOpening {
  name: string
  slug: string
  language: Language
  lessons: {
    id: string
    title: string
    order: number
    branch: string | null
    exercises: { initialFen: string | null; moves: LineNode[] }[]
  }[]
}

@Injectable()
export class ProgressService {
  private readonly completeExercise: CompleteExercise
  private readonly setDailyGoal: SetDailyGoal
  private readonly completePomodoro: CompletePomodoro

  constructor(
    private readonly prisma: PrismaService,
    progressRepo: PrismaUserProgressRepository,
    userRepo: PrismaUserRepository,
    pomodoroRepo: PrismaPomodoroRepository,
  ) {
    this.completeExercise = new CompleteExercise(progressRepo, userRepo)
    this.setDailyGoal = new SetDailyGoal(userRepo)
    this.completePomodoro = new CompletePomodoro(pomodoroRepo, userRepo)
  }

  // A focus block the browser says is over. A counted one is stored with its XP in one
  // transaction; the unique start makes a second tab's claim of the same block a no-op.
  async finishPomodoro(userId: string, startedAt: Date, endedAt: Date): Promise<PomodoroOutcome> {
    const now = new Date()
    const [result, unlockedBefore, pomodorosBefore] = await Promise.all([
      this.completePomodoro.execute({ userId, startedAt, endedAt }, now),
      this.prisma.userAchievement.findMany({ where: { userId }, select: { key: true } }),
      this.prisma.pomodoroSession.count({ where: { userId } }),
    ])
    const { verdict } = result
    let newAchievements: AchievementKey[] = []

    if (verdict.counted) {
      const before = new Set(unlockedBefore.map((a) => a.key))
      newAchievements = reachedAchievements({
        lessonsCompleted: 0,
        streak: 0,
        perfectRuns: 0,
        goalsReached: result.dailyGoal.reached ? 1 : 0,
        coursesFinished: 0,
        level: result.levelAfter.level,
        pomodoros: pomodorosBefore + 1,
      }).filter((key) => !before.has(key))
      try {
        await this.prisma.$transaction([
          this.prisma.pomodoroSession.create({ data: { userId, startedAt, endedAt, xpEarned: verdict.xp } }),
          this.prisma.user.update({
            where: { id: userId },
            data: { xp: { increment: verdict.xp }, dailyXp: result.dailyXp, dailyXpDate: result.dailyXpDate },
          }),
          this.prisma.userAchievement.createMany({ data: newAchievements.map((key) => ({ userId, key })), skipDuplicates: true }),
        ])
      } catch (error) {
        if (!isUniqueViolation(error)) throw error
        // Already claimed (another tab): nothing new to pay.
        return { counted: false, xpEarned: 0, reason: 'overlap', today: await this.findToday(userId, now), newAchievements: [] }
      }
    }

    return {
      counted: verdict.counted,
      xpEarned: verdict.xp,
      reason: verdict.counted ? null : verdict.reason,
      today: await this.findToday(userId, now),
      newAchievements,
    }
  }

  async chooseDailyGoal(userId: string, goal: number): Promise<TodaySummary> {
    try {
      await this.setDailyGoal.execute(userId, goal)
    } catch (error) {
      if (error instanceof InvalidDailyGoalError) throw new BadRequestException(error.message)
      throw error
    }
    return this.findToday(userId)
  }

  // The day at a glance for the top of every page: one row, no joins.
  async findToday(userId: string, now: Date = new Date()): Promise<TodaySummary> {
    const [user, pomodorosToday] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { streak: true, lastStudyDate: true, streakFreezes: true, dailyXp: true, dailyXpDate: true, dailyGoal: true },
      }),
      this.countPomodorosToday(userId, now),
    ])
    if (!user) throw new UnauthorizedException('User not found.')
    return todaySummary(user, now, pomodorosToday)
  }

  // Counted on the same calendar as the rest (calendarDaysBetween): the recent ones, filtered.
  private async countPomodorosToday(userId: string, now: Date): Promise<number> {
    const recent = await this.prisma.pomodoroSession.findMany({
      where: { userId, endedAt: { gte: new Date(now.getTime() - 36 * 3_600_000) } },
      select: { endedAt: true },
    })
    return recent.filter((p) => calendarDaysBetween(p.endedAt, now) === 0).length
  }

  // With an attemptId the call is idempotent: the web resends a run whose answer was lost, and
  // a run already recorded returns its first answer without touching SM-2, XP or streak.
  async complete(userId: string, exerciseId: string, attempt: PracticeAttempt, attemptId?: string): Promise<ExerciseCompletion> {
    if (attemptId) {
      const recorded = await this.findSubmission(userId, attemptId, exerciseId)
      if (recorded) return recorded
    }

    const [result, exercise, unlockedBefore, pomodoros] = await Promise.all([
      this.completeExercise.execute({ userId, exerciseId, attempt }),
      this.prisma.exercise.findUnique({
        where: { id: exerciseId },
        select: {
          cardKind: true,
          lessonId: true,
          lesson: { select: { opening: { select: { id: true, isTutorial: true, _count: { select: { lessons: true } } } } } },
        },
      }),
      this.prisma.userAchievement.findMany({ where: { userId }, select: { key: true } }),
      this.prisma.pomodoroSession.count({ where: { userId } }),
    ])
    const { quality, xpEarned, sm2Result, newStreak } = result
    // The SM-2 row is still written: it is what marks the lesson as completed. A tutorial just
    // never comes back as a review (see findDueReviews), so there is no date to show.
    const reviewable = !exercise?.lesson.opening.isTutorial

    // The lessons done once this run is recorded: a card does not complete its lesson.
    const completedLessons = await this.completedLessonSet(userId)
    if (exercise && exercise.cardKind === null) completedLessons.add(exercise.lessonId)
    const course = exercise ? await this.courseProgress(userId, exercise.lesson.opening.id, exercise.lesson.opening._count.lessons, completedLessons) : null

    const stats: AchievementStats = {
      lessonsCompleted: completedLessons.size,
      streak: newStreak,
      perfectRuns: quality === 5 ? 1 : 0,
      goalsReached: result.dailyGoal.reached ? 1 : 0,
      coursesFinished: course && course.totalLessons > 0 && course.completedLessons >= course.totalLessons ? 1 : 0,
      level: result.levelAfter.level,
      pomodoros,
    }
    // Monotonic counters (see AchievementStats) plus the stored rows: what is reached now and
    // was not before is new. A counter that only looks at this run (a perfect run) is safe
    // because the row, once written, is never removed.
    const before = new Set(unlockedBefore.map((a) => a.key))
    const newAchievements: AchievementKey[] = reachedAchievements(stats).filter((key) => !before.has(key))

    const completion: ExerciseCompletion = {
      quality,
      xpEarned,
      intervalDays: reviewable ? sm2Result.interval : null,
      nextReview: reviewable ? sm2Result.nextReview.toISOString() : null,
      celebration: {
        xpBreakdown: result.xpBreakdown,
        earlyPractice: result.earlyPractice,
        levelBefore: result.levelBefore,
        levelAfter: result.levelAfter,
        dailyGoal: result.dailyGoal,
        streak: newStreak,
        streakFreezes: result.streak.freezes,
        earnedFreeze: result.streak.earnedFreeze,
        usedFreezes: result.streak.usedFreezes,
        newAchievements,
        course: course ?? { completedLessons: 0, totalLessons: 0 },
      },
    }

    // The submission goes first: a concurrent send of the same run waits on its unique index
    // and fails there, before touching progress or XP, and the whole transaction rolls back.
    const submission = attemptId
      ? [
          this.prisma.practiceSubmission.create({
            data: {
              userId,
              attemptId,
              exerciseId,
              quality,
              xpEarned,
              intervalDays: completion.intervalDays,
              nextReview: completion.nextReview ? new Date(completion.nextReview) : null,
            },
          }),
        ]
      : []

    try {
      await this.prisma.$transaction([
        ...submission,
        this.prisma.userProgress.upsert({
          where: { userId_exerciseId: { userId, exerciseId } },
          create: { userId, exerciseId, ...sm2Result },
          update: { ...sm2Result },
        }),
        this.prisma.user.update({
          where: { id: userId },
          data: {
            streak: newStreak,
            streakFreezes: result.streak.freezes,
            lastStudyDate: result.dailyXpDate,
            xp: { increment: xpEarned },
            dailyXp: result.dailyXp,
            dailyXpDate: result.dailyXpDate,
          },
        }),
        this.prisma.userAchievement.createMany({
          data: newAchievements.map((key) => ({ userId, key })),
          skipDuplicates: true,
        }),
      ])
    } catch (error) {
      if (attemptId && isUniqueViolation(error)) {
        const recorded = await this.findSubmission(userId, attemptId, exerciseId)
        if (recorded) return recorded
      }
      throw error
    }

    return completion
  }

  private async findSubmission(userId: string, attemptId: string, exerciseId: string): Promise<ExerciseCompletion | null> {
    const row = await this.prisma.practiceSubmission.findUnique({
      where: { userId_attemptId: { userId, attemptId } },
      select: { exerciseId: true, quality: true, xpEarned: true, intervalDays: true, nextReview: true },
    })
    if (!row) return null
    if (row.exerciseId !== exerciseId) throw new ConflictException('This attemptId was already used for another exercise.')
    return {
      quality: row.quality,
      xpEarned: row.xpEarned,
      intervalDays: row.intervalDays,
      nextReview: row.nextReview?.toISOString() ?? null,
    }
  }

  // Lessons completed by the user, by the same rule as findCompletedLessonIds.
  private async completedLessonSet(userId: string): Promise<Set<string>> {
    const rows = await this.prisma.userProgress.findMany({
      where: { userId, exercise: { cardKind: null } },
      select: { exercise: { select: { lessonId: true } } },
    })
    return new Set(rows.map((r) => r.exercise.lessonId))
  }

  private async courseProgress(userId: string, openingId: string, totalLessons: number, completed: Set<string>) {
    const lessons = await this.prisma.lesson.findMany({ where: { openingId }, select: { id: true } })
    return { completedLessons: lessons.filter((l) => completed.has(l.id)).length, totalLessons }
  }

  async findDueReviews(userId: string) {
    const paths = await this.findActivePaths(userId)
    return this.prisma.userProgress.findMany({
      where: dueReviewsWhere(userId, paths, new Date()),
      select: {
        nextReview: true,
        easinessFactor: true,
        exercise: {
          select: {
            id: true,
            title: true,
            cardKind: true,
            lesson: {
              select: {
                id: true,
                title: true,
                order: true,
                opening: { select: { name: true, slug: true, language: true } },
              },
            },
          },
        },
      },
      orderBy: { nextReview: 'asc' },
    })
  }

  async findProfile(userId: string): Promise<UserProfile> {
    const [user, openings, progress, paths, pomodoros, pomodorosToday] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: userId },
        select: {
          name: true,
          email: true,
          styleArchetype: true,
          createdAt: true,
          xp: true,
          streak: true,
          lastStudyDate: true,
          streakFreezes: true,
          dailyXp: true,
          dailyXpDate: true,
          dailyGoal: true,
          achievements: { select: { key: true, unlockedAt: true }, orderBy: { unlockedAt: 'asc' } },
        },
      }),
      this.prisma.opening.findMany({
        select: {
          id: true,
          name: true,
          slug: true,
          styleTags: true,
          isTutorial: true,
          language: true,
          lessons: {
            select: {
              id: true,
              title: true,
              order: true,
              branch: true,
              // Practice exercises hold only the main line, so this stays small.
              exercises: {
                where: { type: 'PRACTICE', cardKind: null },
                select: { initialFen: true, moves: { select: { id: true, parentId: true, san: true, fen: true } } },
              },
            },
            orderBy: { order: 'asc' },
          },
        },
        // Same order as the catalog: the tutorial first, so a new user is pointed to it.
        orderBy: [{ isTutorial: 'desc' }, { name: 'asc' }],
      }),
      this.prisma.userProgress.findMany({
        where: { userId },
        select: {
          interval: true,
          nextReview: true,
          updatedAt: true,
          exercise: {
            select: {
              type: true,
              lessonId: true,
              cardKind: true,
              lesson: { select: { opening: { select: { isTutorial: true, family: true, style: true } } } },
            },
          },
        },
      }),
      this.findActivePaths(userId),
      this.prisma.pomodoroSession.count({ where: { userId } }),
      this.countPomodorosToday(userId, new Date()),
    ])
    if (!user) throw new UnauthorizedException('User not found.')

    // Same rule as findCompletedLessonIds.
    const completedLessonIds = new Set(
      progress.filter((p) => p.exercise.cardKind === null).map((p) => p.exercise.lessonId),
    )

    // Only PRACTICE exercises outside a tutorial, on the active path of their family, are
    // brought back for review (see findDueReviews), so the review stats count those alone.
    const now = new Date()
    const isActivePath = ({ family, style }: { family: string | null; style: string | null }) =>
      family === null || paths.some((p) => p.family === family && p.style === style)
    const practice = progress.filter(
      (p) => p.exercise.type === 'PRACTICE' && !p.exercise.lesson.opening.isTutorial && isActivePath(p.exercise.lesson.opening),
    )
    const upcoming = practice
      .map((p) => p.nextReview)
      .filter((date) => date > now)
      .sort((a, b) => a.getTime() - b.getTime())

    const openingProgress = openings.map((opening) => {
      const firstMoves = openingFirstMoves(
        { isTutorial: opening.isTutorial, practice: opening.lessons[0]?.exercises[0] },
        OPENING_PREVIEW_PLIES,
      )

      return {
        id: opening.id,
        name: opening.name,
        slug: opening.slug,
        styleTags: opening.styleTags,
        firstMoves,
        language: opening.language,
        isTutorial: opening.isTutorial,
        completedLessons: opening.lessons.filter((lesson) => completedLessonIds.has(lesson.id)).length,
        totalLessons: opening.lessons.length,
      }
    })

    const lessonsCompleted = openingProgress.reduce((sum, o) => sum + o.completedLessons, 0)
    const today = todaySummary(user, now, pomodorosToday)
    const level = levelFromXp(user.xp)
    // Oldest first; milestones of the same run in the order of ACHIEVEMENTS.
    const order = (key: string) => ACHIEVEMENTS.findIndex((a) => a.key === key)
    const achievements: UnlockedAchievement[] = user.achievements
      .flatMap(({ key, unlockedAt }) => (isAchievementKey(key) ? [{ key, unlockedAt: unlockedAt.toISOString() }] : []))
      .sort((a, b) => a.unlockedAt.localeCompare(b.unlockedAt) || order(a.key) - order(b.key))
    const unlockedKeys = achievements.map((a) => a.key)
    const stats: AchievementStats = {
      lessonsCompleted,
      streak: today.streak,
      perfectRuns: unlockedKeys.includes('perfect-run') ? 1 : 0,
      goalsReached: unlockedKeys.includes('daily-goal') ? 1 : 0,
      coursesFinished: openingProgress.filter((o) => o.totalLessons > 0 && o.completedLessons >= o.totalLessons).length,
      level: level.level,
      pomodoros,
    }

    return {
      name: user.name,
      email: user.email,
      styleArchetype: user.styleArchetype,
      memberSince: user.createdAt.toISOString(),
      xp: user.xp,
      level,
      streak: today.streak,
      lastRunLength: user.streak,
      lastStudyDate: user.lastStudyDate?.toISOString() ?? null,
      lessonsCompleted,
      totalLessons: openingProgress.reduce((sum, o) => sum + o.totalLessons, 0),
      reviews: {
        due: practice.filter((p) => p.nextReview <= now).length,
        scheduled: practice.length,
        mastered: practice.filter((p) => p.interval >= MATURE_INTERVAL_DAYS).length,
        nextReview: upcoming[0]?.toISOString() ?? null,
      },
      today,
      achievements,
      nextAchievement: nextAchievement(stats, unlockedKeys),
      continueLesson: this.pickContinueLesson(openings, progress, completedLessonIds),
      openings: openingProgress,
    }
  }

  // The lesson the trail suggests (see lessonTrack) in the opening the user touched most
  // recently; for a user with no progress, the first lesson of the catalog. When every lesson
  // of that opening is done, the most recently studied lesson is offered again as a review.
  private pickContinueLesson(
    openings: ProfileOpening[],
    progress: { updatedAt: Date; exercise: { lessonId: string } }[],
    completedLessonIds: Set<string>,
  ): ContinueLesson | null {
    const latest = progress.reduce<(typeof progress)[number] | null>(
      (acc, p) => (!acc || p.updatedAt > acc.updatedAt ? p : acc),
      null,
    )

    const opening = latest
      ? openings.find((o) => o.lessons.some((l) => l.id === latest.exercise.lessonId))
      : openings.find((o) => o.lessons.length > 0)
    if (!opening) return null

    const { nextLessonId } = lessonTrack(opening.lessons, completedLessonIds)
    const lesson =
      opening.lessons.find((l) => l.id === nextLessonId) ??
      opening.lessons.find((l) => l.id === latest?.exercise.lessonId) ??
      opening.lessons[0]

    const practiceExercise = lesson.exercises[0]
    const line = practiceExercise ? mainLine(practiceExercise.moves) : []
    const touchedLessonIds = new Set(progress.map((p) => p.exercise.lessonId))

    return {
      lessonId: lesson.id,
      lessonTitle: lesson.title,
      openingName: opening.name,
      openingSlug: opening.slug,
      openingLanguage: opening.language,
      fen: line[line.length - 1]?.fen ?? practiceExercise?.initialFen ?? STARTING_FEN,
      hasProgress: touchedLessonIds.has(lesson.id),
      remainingLessons: opening.lessons.filter((l) => !completedLessonIds.has(l.id)).length,
    }
  }

  // The chosen paths plus, in a family without a choice, its only practiced path.
  private findActivePaths(userId: string) {
    return findActivePaths(this.prisma, userId)
  }

  // A lesson is completed once its theory or its main practice was finished at least once
  // (a progress row is written only on completion). This deliberately ignores the SM-2
  // state: failing a later review resets repetitions, and that must send the exercise back
  // to review, not lock the rest of the trail again. Cards do not complete a lesson.
  async findCompletedLessonIds(userId: string, openingId: string): Promise<string[]> {
    const rows = await this.prisma.userProgress.findMany({
      where: {
        userId,
        exercise: { lesson: { openingId }, cardKind: null },
      },
      select: { exercise: { select: { lessonId: true } } },
    })
    return [...new Set(rows.map((r) => r.exercise.lessonId))]
  }
}

interface HabitRow {
  streak: number
  lastStudyDate: Date | null
  streakFreezes: number
  dailyXp: number
  dailyXpDate: Date | null
  dailyGoal: number | null
}

function todaySummary(user: HabitRow, now: Date, pomodorosToday: number): TodaySummary {
  return {
    dailyGoal: dailyGoalProgress(xpEarnedToday(user, now), effectiveDailyGoal(user.dailyGoal)),
    goalChosen: user.dailyGoal !== null,
    streak: currentStreak(user.lastStudyDate, user.streak, now, user.streakFreezes),
    streakFreezes: user.streakFreezes,
    pomodorosToday,
  }
}

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002'
}
