import { BadRequestException, ConflictException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common'
import { Prisma } from '@prisma/client'
import { visibleTo } from '../../infrastructure/course-visibility.query'
import { PrismaService } from '../../infrastructure/prisma.service'
import { PrismaUserProgressRepository } from '../../infrastructure/repositories/prisma-user-progress.repository'
import { PrismaUserRepository } from '../../infrastructure/repositories/prisma-user.repository'
import { dueReviewsWhere, findReviewScope } from '../../infrastructure/due-reviews.query'
import { findOwnMoves } from '../../infrastructure/student-repertoire.query'
import { courseLocked, findLockedLessonIds, opensCourse } from '../../infrastructure/lesson-access.query'
import { PrismaPomodoroRepository } from '../../infrastructure/repositories/prisma-pomodoro.repository'
import { sparringCounts } from '../../infrastructure/sparring.queries'
import { findNotebooks, playedBy } from '../../infrastructure/notebooks.query'
import { findStudentRecord } from '../../infrastructure/student-record.query'
import { findStudyDay } from '../../infrastructure/study-day.query'
import { playedSinceChange } from '../../infrastructure/line-change.query'
import { streakColumns } from '../../infrastructure/streak.columns'
import {
  ACHIEVEMENTS,
  comesBackForReview,
  isReviewDue,
  studentMoveCount,
  CompleteExercise,
  CompletePomodoro,
  InvalidDailyGoalError,
  studyDaysBetween,
  type PomodoroOutcome,
  MATURE_INTERVAL_DAYS,
  SetDailyGoal,
  dailyGoalProgress,
  effectiveDailyGoal,
  isAchievementKey,
  isPlayedOnce,
  nextAchievement,
  achievementsInProgress,
  reachedAchievements,
  xpEarnedToday,
  type AchievementKey,
  type AchievementStats,
  type ShellSummary,
  type TodaySummary,
  type UnlockedAchievement,
  currentStreak,
  restDaysLeft,
  type StoredStreak,
  byCatalogOrder,
  deskBook,
  lessonTrack,
  levelFromXp,
  mainLine,
  parseChallenges,
  shelfPath,
  studentSide,
  type ContinueLesson,
  type Language,
  type ExerciseCompletion,
  type LessonSummary,
  type LineNode,
  type OpeningStyle,
  type PathKey,
  type MissedMove,
  type MissedMoveEntry,
  type PracticeAttempt,
  type PracticeDetail,
  locatePracticeDetail,
  addShownPaths,
  daysAway,
  walkPath,
  PAWN_HOME,
  toPawnRank,
  type Notebook,
  type StudentRecord,
  type StudyDayReport,
  type UserProfile,
} from '@chess-openings/domain'

const STARTING_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

// How far back the missed moves go: practices read, and moves returned.
const MISSED_MOVES_RUNS = 50
const MISSED_MOVES_LIMIT = 50

// The achievements screen shows this many milestones "on the way".
const UPCOMING_ACHIEVEMENTS = 3

export interface ReaderOptions {
  // Answered that they already know how the pieces move (kept by the web).
  knowsMoves?: boolean
  // The language the reader uses the app in.
  locale?: Language
}

interface ProfileOpening {
  name: string
  slug: string
  isTutorial: boolean
  language: Language
  family: string | null
  style: OpeningStyle | null
  lessons: LessonSummary[]
}

// The moves of an exercise, and where they start.
interface PracticeLine {
  initialFen: string | null
  moves: (LineNode & { isOpponentResponse: boolean })[]
}

interface PracticeOfLesson {
  lessonId: string
  type: string
  cardKind: string | null
}

// Null when nothing of the reported path is in the lesson: it says nothing about the run.
const storedPath = (walked: { san: string }[]): string | null => walked.map((move) => move.san).join(' ') || null

@Injectable()
export class ProgressService {
  private readonly setDailyGoal: SetDailyGoal

  constructor(
    private readonly prisma: PrismaService,
    userRepo: PrismaUserRepository,
  ) {
    this.setDailyGoal = new SetDailyGoal(userRepo)
  }

  // A focus block the browser says is over. A counted one is stored with its XP in one
  // transaction; the unique start makes a second tab's claim of the same block a no-op.
  async finishPomodoro(userId: string, startedAt: Date, endedAt: Date): Promise<PomodoroOutcome> {
    const now = new Date()
    try {
      const outcome = await this.prisma.$transaction((tx) => this.claimPomodoro(tx, userId, startedAt, endedAt, now), { timeout: 15_000 })
      return { ...outcome, today: await this.findToday(userId, now) }
    } catch (error) {
      if (!isUniqueViolation(error)) throw error
      // Same start already stored (another tab got there first): nothing new to pay.
      return { counted: false, xpEarned: 0, reason: 'overlap', today: await this.findToday(userId, now), newAchievements: [] }
    }
  }

  // Under a lock on the student's row, like a practice run: parallel claims queue, so the overlap
  // check sees the focus another claim has just stored, and only one of them is paid.
  private async claimPomodoro(
    tx: Prisma.TransactionClient,
    userId: string,
    startedAt: Date,
    endedAt: Date,
    now: Date,
  ): Promise<Omit<PomodoroOutcome, 'today'>> {
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`
    const completePomodoro = new CompletePomodoro(new PrismaPomodoroRepository(tx), new PrismaUserRepository(tx))
    const result = await completePomodoro.execute({ userId, startedAt, endedAt }, now)
    const { verdict } = result
    if (!verdict.counted) return { counted: false, xpEarned: 0, reason: verdict.reason, newAchievements: [] }

    const unlockedBefore = await tx.userAchievement.findMany({ where: { userId }, select: { key: true } })
    const pomodorosBefore = await tx.pomodoroSession.count({ where: { userId } })
    const before = new Set(unlockedBefore.map((a) => a.key))
    const newAchievements = reachedAchievements({
      lessonsCompleted: 0,
      streak: 0,
      perfectRuns: 0,
      goalsReached: result.dailyGoal.reached ? 1 : 0,
      coursesFinished: 0,
      level: result.levelAfter.level,
      pomodoros: pomodorosBefore + 1,
      puzzlesSolved: 0,
      sparringGames: 0,
      gameReviews: 0,
    }).filter((key) => !before.has(key))

    await tx.pomodoroSession.create({ data: { userId, startedAt, endedAt, xpEarned: verdict.xp } })
    await tx.user.update({
      where: { id: userId },
      data: { xp: { increment: verdict.xp }, dailyXp: result.dailyXp, dailyXpDate: result.dailyXpDate },
    })
    await tx.userAchievement.createMany({ data: newAchievements.map((key) => ({ userId, key })), skipDuplicates: true })
    return { counted: true, xpEarned: verdict.xp, reason: null, newAchievements }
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

  // What the shell around every page shows. The profile answers it too, but reading the catalog.
  async findShell(userId: string, now: Date = new Date()): Promise<ShellSummary> {
    const [{ xp, lastStudyDate, today }, scope] = await Promise.all([this.readDay(userId, now), findReviewScope(this.prisma, userId)])
    const [due, ownMoves, counted] = await Promise.all([
      this.prisma.userProgress.count({ where: dueReviewsWhere(userId, scope, now) }),
      findOwnMoves(this.prisma, userId, now),
      this.prisma.positionFrequency.findFirst({ select: { key: true } }),
    ])
    return { ...today, xp, level: levelFromXp(xp), due, ownMovesDue: ownMoves.length, repertoireOpen: counted !== null, lastStudyDate: lastStudyDate?.toISOString() ?? null }
  }

  async findToday(userId: string, now: Date = new Date()): Promise<TodaySummary> {
    return (await this.readDay(userId, now)).today
  }

  // The day at a glance: one row, no joins.
  private async readDay(userId: string, now: Date): Promise<{ xp: number; lastStudyDate: Date | null; today: TodaySummary }> {
    const [user, pomodorosToday] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { xp: true, streak: true, bestStreak: true, frozenDays: true, lastStudyDate: true, dailyXp: true, dailyXpDate: true, dailyGoal: true },
      }),
      this.countPomodorosToday(userId, now),
    ])
    if (!user) throw new UnauthorizedException('User not found.')
    return { xp: user.xp, lastStudyDate: user.lastStudyDate, today: todaySummary(user, now, pomodorosToday) }
  }

  // Counted on the Brasília calendar, like the rest of the day (see StudyDay).
  private async countPomodorosToday(userId: string, now: Date): Promise<number> {
    const recent = await this.prisma.pomodoroSession.findMany({
      where: { userId, endedAt: { gte: new Date(now.getTime() - 36 * 3_600_000) } },
      select: { endedAt: true },
    })
    return recent.filter((p) => studyDaysBetween(p.endedAt, now) === 0).length
  }

  // With an attemptId the call is idempotent: the web resends a run whose answer was lost, and
  // a run already recorded returns its first answer without touching SM-2, XP or streak. All a
  // resend can do is add deviations to `shown`: the student accepts them after the run is recorded.
  // `detail` (which moves slipped) is kept with the run, so it needs the attemptId too.
  async complete(
    userId: string,
    exerciseId: string,
    attempt: PracticeAttempt,
    attemptId?: string,
    detail: PracticeDetail = {},
  ): Promise<ExerciseCompletion> {
    const findRecorded = async () => {
      const recorded = attemptId ? await this.findSubmission(this.prisma, userId, attemptId, exerciseId) : null
      if (attemptId && recorded && detail.shown?.length) {
        await this.prisma.$transaction((tx) => this.addShown(tx, userId, attemptId, detail.shown), { timeout: 15_000 })
      }
      return recorded
    }
    const recorded = await findRecorded()
    if (recorded) return recorded

    try {
      return await this.prisma.$transaction((tx) => this.recordRun(tx, userId, exerciseId, attempt, detail, attemptId), { timeout: 15_000 })
    } catch (error) {
      const recordedMeanwhile = isUniqueViolation(error) ? await findRecorded() : null
      if (recordedMeanwhile) return recordedMeanwhile
      throw error
    }
  }

  // Under the same lock as a run: two accepted deviations sent at once both stay.
  private async addShown(tx: Prisma.TransactionClient, userId: string, attemptId: string, shown: string[][] = []): Promise<void> {
    if (shown.length === 0) return
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`
    const run = await tx.practiceSubmission.findUniqueOrThrow({
      where: { userId_attemptId: { userId, attemptId } },
      select: { id: true, shown: true, exercise: { select: { lessonId: true, type: true, cardKind: true } } },
    })
    const paths = addShownPaths(await this.deviationsTree(tx, run.exercise), run.shown, shown)
    if (paths.length > 0) await tx.practiceSubmission.update({ where: { id: run.id }, data: { shown: paths } })
  }

  // One run, read and written under a lock on the student's row: two runs finishing at once (two
  // tabs, a resend) queue here instead of both reading the same daily XP and streak and
  // the last write winning.
  private async recordRun(
    tx: Prisma.TransactionClient,
    userId: string,
    exerciseId: string,
    attempt: PracticeAttempt,
    detail: PracticeDetail,
    attemptId?: string,
  ): Promise<ExerciseCompletion> {
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`
    const now = new Date()
    if (attemptId) {
      const recorded = await this.findSubmission(tx, userId, attemptId, exerciseId)
      if (recorded) {
        await this.addShown(tx, userId, attemptId, detail.shown)
        return recorded
      }
    }

    const exercise = await tx.exercise.findUnique({
      where: { id: exerciseId },
      select: {
        type: true,
        cardKind: true,
        lessonId: true,
        initialFen: true,
        challenges: true,
        moves: { select: { id: true, parentId: true, san: true, fen: true, isOpponentResponse: true } },
        lesson: {
          select: {
            lineChangedAt: true,
            part: true,
            opening: {
              select: {
                id: true,
                isTutorial: true,
                name: true,
                slug: true,
                family: true,
                language: true,
                status: true,
                accessMode: true,
                _count: { select: { lessons: { where: { retiredAt: null } } } },
              },
            },
          },
        },
      },
    })
    if (!exercise) throw new NotFoundException(`Exercise '${exerciseId}' not found.`)
    const { status, accessMode } = exercise.lesson.opening
    if ((status === 'DRAFT' || accessMode === 'PAID') && (await findLockedLessonIds(tx, userId, opensCourse)).has(exercise.lessonId)) {
      if (status === 'DRAFT') throw new NotFoundException(`Exercise '${exerciseId}' not found.`)
      throw courseLocked(exercise.lesson.opening)
    }
    const playedOnce = isPlayedOnce({ isTutorial: exercise.lesson.opening.isTutorial, part: exercise.lesson.part })
    const hasPawn = exercise.type === 'PRACTICE' && exercise.cardKind === null && !playedOnce
    const completeExercise = new CompleteExercise(new PrismaUserProgressRepository(tx), new PrismaUserRepository(tx))
    const result = await completeExercise.execute({
      userId,
      exerciseId,
      attempt,
      // In a series, each challenge is one thing asked.
      studentMoves: !playedOnce ? (parseChallenges(exercise.challenges)?.length ?? studentMoveCount(exercise.moves)) : undefined,
      hasPawn,
      lineChanged: hasPawn && !(await playedSinceChange(tx, { userId, exerciseId, lineChangedAt: exercise.lesson.lineChangedAt })),
    }, now)
    const unlockedBefore = await tx.userAchievement.findMany({ where: { userId }, select: { key: true } })
    const pomodoros = await tx.pomodoroSession.count({ where: { userId } })
    const sparring = await sparringCounts(tx, userId)
    const { quality, xpEarned, sm2Result, newStreak, pawn } = result
    // The SM-2 row is still written: it is what marks the lesson as completed. What is played once and
    // a Critical card just never come back as a review (see findDueReviews): no date to show.
    const reviewable = !playedOnce && comesBackForReview(exercise.cardKind)

    // The lessons done once this run is recorded: a card does not complete its lesson.
    const completedLessons = await this.completedLessonSet(tx, userId)
    if (exercise.cardKind === null) completedLessons.add(exercise.lessonId)
    const course = await this.courseProgress(tx, exercise.lesson.opening.id, exercise.lesson.opening._count.lessons, completedLessons)

    const stats: AchievementStats = {
      lessonsCompleted: completedLessons.size,
      streak: newStreak,
      perfectRuns: quality === 5 ? 1 : 0,
      goalsReached: result.dailyGoal.reached ? 1 : 0,
      coursesFinished: course && course.totalLessons > 0 && course.completedLessons >= course.totalLessons ? 1 : 0,
      level: result.levelAfter.level,
      pomodoros,
      puzzlesSolved: 0,
      ...sparring,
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
      pawn,
      celebration: {
        xpBreakdown: result.xpBreakdown,
        earlyPractice: result.earlyPractice,
        levelBefore: result.levelBefore,
        levelAfter: result.levelAfter,
        dailyGoal: result.dailyGoal,
        streak: newStreak,
        streakFreezes: restDaysLeft({ lastStudyDate: now, streak: newStreak, bestStreak: result.streak.best, frozenDays: result.streak.restDays }, now),
        earnedFreeze: false,
        usedFreezes: result.streak.newRestDays.length,
        newAchievements,
        course: course ?? { completedLessons: 0, totalLessons: 0 },
      },
    }

    // The submission goes first: a concurrent send of the same run fails on its unique index
    // before touching progress or XP, and the whole transaction rolls back.
    if (attemptId) {
      const line = await this.practicedLine(tx, exercise, detail.path)
      const shown = detail.shown?.length ? addShownPaths(await this.deviationsTree(tx, exercise), null, detail.shown) : []
      const located = locatePracticeDetail({ initialFen: line.initialFen ?? STARTING_FEN, moves: line.moves }, detail)
      await tx.practiceSubmission.create({
        data: {
          userId,
          attemptId,
          exerciseId,
          quality,
          xpEarned,
          intervalDays: completion.intervalDays,
          nextReview: completion.nextReview ? new Date(completion.nextReview) : null,
          rank: pawn?.to,
          missedMoves: asJson(located.missed),
          helpedMoves: asJson(located.helped),
          seconds: detail.seconds,
          path: detail.path ? storedPath(walkPath(line.moves, detail.path)) : null,
          shown: shown.length > 0 ? shown : undefined,
        },
      })
    }
    await tx.userProgress.upsert({
      where: { userId_exerciseId: { userId, exerciseId } },
      create: { userId, exerciseId, ...sm2Result, rank: pawn?.to },
      // Practised again: the game that brought the line back has had its answer.
      update: { ...sm2Result, rank: pawn?.to, leftBookAt: null },
    })
    await tx.user.update({
      where: { id: userId },
      data: {
        ...streakColumns(result.streak),
        lastStudyDate: result.dailyXpDate,
        xp: { increment: xpEarned },
        dailyXp: result.dailyXp,
        dailyXpDate: result.dailyXpDate,
      },
    })
    await tx.userAchievement.createMany({ data: newAchievements.map((key) => ({ userId, key })), skipDuplicates: true })

    return completion
  }

  // The main practice has only the main line: a run that took a deviation walked the lesson's theory.
  private async practicedLine(
    tx: Prisma.TransactionClient,
    exercise: PracticeLine & PracticeOfLesson,
    path?: string[],
  ): Promise<PracticeLine> {
    if (!path || walkPath(exercise.moves, path).length === path.length) return exercise
    const theory = await this.findTheory(tx, exercise)
    return theory && walkPath(theory.moves, path).length > walkPath(exercise.moves, path).length ? theory : exercise
  }

  // Where the deviations of a main practice are; nothing for a card.
  private async deviationsTree(tx: Prisma.TransactionClient, exercise: PracticeOfLesson): Promise<LineNode[]> {
    return (await this.findTheory(tx, exercise))?.moves ?? []
  }

  private async findTheory(tx: Prisma.TransactionClient, { lessonId, type, cardKind }: PracticeOfLesson): Promise<PracticeLine | null> {
    if (type !== 'PRACTICE' || cardKind !== null) return null
    return tx.exercise.findFirst({
      where: { lessonId, type: 'THEORY', retiredAt: null },
      select: { initialFen: true, moves: { select: { id: true, parentId: true, san: true, fen: true, isOpponentResponse: true } } },
    })
  }

  private async findSubmission(db: Prisma.TransactionClient, userId: string, attemptId: string, exerciseId: string): Promise<ExerciseCompletion | null> {
    const row = await db.practiceSubmission.findUnique({
      where: { userId_attemptId: { userId, attemptId } },
      select: { exerciseId: true, quality: true, xpEarned: true, intervalDays: true, nextReview: true, rank: true, createdAt: true },
    })
    if (!row) return null
    if (row.exerciseId !== exerciseId) throw new ConflictException('This attemptId was already used for another exercise.')
    return {
      quality: row.quality,
      xpEarned: row.xpEarned,
      intervalDays: row.intervalDays,
      nextReview: row.nextReview?.toISOString() ?? null,
      pawn: row.rank === null ? null : await this.storedWalk(db, userId, { exerciseId, rank: row.rank, createdAt: row.createdAt }),
    }
  }

  // The walk of a run recorded before: from where the run before it had left the pawn.
  private async storedWalk(
    db: Prisma.TransactionClient,
    userId: string,
    { exerciseId, rank, createdAt }: { exerciseId: string; rank: number; createdAt: Date },
  ): Promise<ExerciseCompletion['pawn']> {
    const previous = await db.practiceSubmission.findFirst({
      where: { userId, exerciseId, createdAt: { lt: createdAt } },
      select: { rank: true },
      orderBy: { createdAt: 'desc' },
    })
    const to = toPawnRank(rank)
    // A run from before pawns existed left no square: the pawn is shown standing where it is.
    return { from: previous ? toPawnRank(previous.rank ?? rank) : PAWN_HOME, to, daysAway: null }
  }

  async findMissedMoves(userId: string, lessonId?: string): Promise<MissedMoveEntry[]> {
    const locked = await findLockedLessonIds(this.prisma, userId)
    const runs = await this.prisma.practiceSubmission.findMany({
      where: {
        userId,
        // Neither unknown (an older page) nor a clean run.
        AND: [{ missedMoves: { not: Prisma.DbNull } }, { missedMoves: { not: [] } }],
        exercise: { retiredAt: null, lessonId: { equals: lessonId, notIn: [...locked] } },
      },
      select: {
        exerciseId: true,
        missedMoves: true,
        createdAt: true,
        exercise: {
          select: {
            cardKind: true,
            lesson: { select: { id: true, title: true, opening: { select: { name: true, slug: true, language: true } } } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: MISSED_MOVES_RUNS,
    })
    return runs
      .flatMap(({ exerciseId, missedMoves, createdAt, exercise: { cardKind, lesson } }) =>
        // Written by recordRun alone, from MissedMove[].
        (missedMoves as unknown as MissedMove[]).map((missed) => ({
          ...missed,
          exerciseId,
          cardKind,
          lessonId: lesson.id,
          lessonTitle: lesson.title,
          openingName: lesson.opening.name,
          openingSlug: lesson.opening.slug,
          openingLanguage: lesson.opening.language,
          at: createdAt.toISOString(),
        })),
      )
      .slice(0, MISSED_MOVES_LIMIT)
  }

  // Lessons completed by the user, by the same rule as findCompletedLessonIds.
  private async completedLessonSet(db: Prisma.TransactionClient, userId: string): Promise<Set<string>> {
    const rows = await db.userProgress.findMany({
      where: { userId, exercise: { cardKind: null } },
      select: { exercise: { select: { lessonId: true } } },
    })
    return new Set(rows.map((r) => r.exercise.lessonId))
  }

  private async courseProgress(db: Prisma.TransactionClient, openingId: string, totalLessons: number, completed: Set<string>) {
    const lessons = await db.lesson.findMany({ where: { openingId, retiredAt: null }, select: { id: true } })
    return { completedLessons: lessons.filter((l) => completed.has(l.id)).length, totalLessons }
  }

  async findDueReviews(userId: string, now: Date = new Date()) {
    const scope = await findReviewScope(this.prisma, userId)
    const rows = await this.prisma.userProgress.findMany({
      where: dueReviewsWhere(userId, scope, now),
      select: {
        nextReview: true,
        easinessFactor: true,
        interval: true,
        updatedAt: true,
        leftBookAt: true,
        exercise: {
          select: {
            id: true,
            title: true,
            cardKind: true,
            moves: { select: { id: true, parentId: true, isOpponentResponse: true } },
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
      // Everything of one day is due from the same instant: the one practised longest ago first.
      orderBy: [{ nextReview: 'asc' }, { updatedAt: 'asc' }],
    })
    return rows.map(({ exercise: { moves, ...exercise }, leftBookAt, interval, updatedAt, ...row }) => ({
      ...row,
      // Why the line is here before its day: the student left it in a game.
      leftBook: leftBookAt !== null,
      daysAway: daysAway({ interval, practicedAt: updatedAt, leftBookAt }, now),
      exercise: { ...exercise, studentMoves: studentMoveCount(moves) },
    }))
  }

  // The courses the student has played a line of, as boards of pawns: one per family, like on the shelf.
  async findNotebooks(userId: string): Promise<Notebook[]> {
    const [scope, visible] = await Promise.all([findReviewScope(this.prisma, userId), visibleTo(this.prisma, userId)])
    const families = await this.prisma.opening.findMany({ where: { AND: visible, family: { not: null } }, select: { id: true, family: true, style: true } })
    const offShelf = families.filter(({ id, family }) => {
      const active = scope.paths.find((p) => p.family === family)?.style ?? null
      return shelfPath(families.filter((o) => o.family === family), active)?.id !== id
    })
    return findNotebooks(this.prisma, { userId, scope, where: { AND: visible, id: { notIn: offShelf.map((o) => o.id) }, ...playedBy(userId) } })
  }

  async findStudyDay(userId: string): Promise<StudyDayReport> {
    return findStudyDay(this.prisma, userId, await findReviewScope(this.prisma, userId))
  }

  async findStudentRecord(userId: string): Promise<StudentRecord> {
    return findStudentRecord(this.prisma, userId, await findReviewScope(this.prisma, userId))
  }

  // The board of one course, for its page; null for a tutorial.
  async findNotebook(openingId: string, userId?: string): Promise<Notebook | null> {
    const scope = userId ? await findReviewScope(this.prisma, userId) : undefined
    const [notebook] = await findNotebooks(this.prisma, { userId, scope, where: { id: openingId } })
    return notebook ?? null
  }

  async findProfile(userId: string, reader: ReaderOptions = {}): Promise<UserProfile> {
    const visible = await visibleTo(this.prisma, userId)
    const [user, openings, progress, { paths, lockedLessonIds }, pomodoros, pomodorosToday, puzzlesSolved, sparring] = await Promise.all([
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
          bestStreak: true,
          dailyXp: true,
          dailyXpDate: true,
          dailyGoal: true,
          frozenDays: true,
          achievements: { select: { key: true, unlockedAt: true }, orderBy: { unlockedAt: 'asc' } },
        },
      }),
      this.prisma.opening.findMany({
        where: visible,
        select: {
          id: true,
          name: true,
          slug: true,
          styleTags: true,
          isTutorial: true,
          language: true,
          family: true,
          style: true,
          lessons: {
            where: { retiredAt: null },
            select: { id: true, title: true, order: true, branch: true, quickStart: true, part: true },
            orderBy: { order: 'asc' },
          },
        },
        // Same order as the catalog (re-sorted below): the tutorials first, so a new user is
        // pointed to them.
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
              retiredAt: true,
              lesson: { select: { part: true, opening: { select: { isTutorial: true, family: true, style: true } } } },
            },
          },
        },
      }),
      findReviewScope(this.prisma, userId),
      this.prisma.pomodoroSession.count({ where: { userId } }),
      this.countPomodorosToday(userId, new Date()),
      this.prisma.puzzleAttempt.count({ where: { userId, result: 'solved', rated: true } }),
      sparringCounts(this.prisma, userId),
    ])
    if (!user) throw new UnauthorizedException('User not found.')

    // Same rule as findCompletedLessonIds.
    const completedLessonIds = new Set(
      progress.filter((p) => p.exercise.cardKind === null).map((p) => p.exercise.lessonId),
    )

    // Only the lines and Traps of an opening, on the active path of their family and in a
    // course still open to the student, are brought back for review (see dueReviewsWhere), so the
    // review stats count those alone.
    const now = new Date()
    const isActivePath = ({ family, style }: { family: string | null; style: string | null }) =>
      family === null || paths.some((p) => p.family === family && p.style === style)
    const practice = progress.filter(
      ({ exercise: { type, cardKind, lessonId, lesson, retiredAt } }) =>
        type === 'PRACTICE' &&
        retiredAt === null &&
        comesBackForReview(cardKind) &&
        !isPlayedOnce({ isTutorial: lesson.opening.isTutorial, part: lesson.part }) &&
        isActivePath(lesson.opening) &&
        !lockedLessonIds.has(lessonId),
    )
    const upcoming = practice
      .map((p) => p.nextReview)
      .filter((date) => !isReviewDue(date, now))
      .sort((a, b) => a.getTime() - b.getTime())

    // The latest progress per lesson, for "studied 5 days ago" on a course.
    const lastByLesson = new Map<string, Date>()
    for (const p of progress) {
      const seen = lastByLesson.get(p.exercise.lessonId)
      if (!seen || p.updatedAt > seen) lastByLesson.set(p.exercise.lessonId, p.updatedAt)
    }

    const openingProgress = openings.map((opening) => ({
      id: opening.id,
      name: opening.name,
      slug: opening.slug,
      styleTags: opening.styleTags,
      language: opening.language,
      isTutorial: opening.isTutorial,
      completedLessons: opening.lessons.filter((lesson) => completedLessonIds.has(lesson.id)).length,
      totalLessons: opening.lessons.length,
      lastStudiedAt: latestOf(opening.lessons.map((lesson) => lastByLesson.get(lesson.id)))?.toISOString() ?? null,
    }))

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
      puzzlesSolved,
      ...sparring,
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
      bestStreak: Math.max(user.bestStreak, user.streak),
      lastStudyDate: user.lastStudyDate?.toISOString() ?? null,
      frozenDays: user.frozenDays,
      lessonsCompleted,
      totalLessons: openingProgress.reduce((sum, o) => sum + o.totalLessons, 0),
      reviews: {
        due: practice.filter((p) => isReviewDue(p.nextReview, now)).length,
        scheduled: practice.length,
        mastered: practice.filter((p) => p.interval >= MATURE_INTERVAL_DAYS).length,
        nextReview: upcoming[0]?.toISOString() ?? null,
      },
      today,
      achievements,
      nextAchievement: nextAchievement(stats, unlockedKeys),
      upcomingAchievements: achievementsInProgress(stats, unlockedKeys, UPCOMING_ACHIEVEMENTS),
      continueLesson: await this.pickContinueLesson(userId, [...openings].sort(byCatalogOrder), paths, progress, completedLessonIds, reader),
      openings: openingProgress,
    }
  }

  // The next lesson to read: the one the trail suggests (see lessonTrack) in the book that is on
  // the library's desk (see deskBook), so the dashboard and the library always point to the same
  // one. Null when every book was read: the plan of the day sends the student to the library.
  private async pickContinueLesson(
    userId: string,
    openings: ProfileOpening[],
    activePaths: PathKey[],
    progress: { updatedAt: Date; exercise: { lessonId: string } }[],
    completedLessonIds: Set<string>,
    { knowsMoves = false, locale }: ReaderOptions,
  ): Promise<ContinueLesson | null> {
    // Nothing finished yet: a lesson opened and left is where this student was, so its book (and
    // its path of the family) takes the desk instead of the suggested first book.
    const openedId = progress.length === 0 ? await this.findLastOpenedLesson(userId) : null
    const opened = openings.find((o) => o.lessons.some((l) => l.id === openedId)) ?? null
    // One book per family, as on the shelf.
    const onShelf = ({ family, slug }: ProfileOpening) => {
      if (!family) return true
      const active = activePaths.find((p) => p.family === family)?.style ?? (opened?.family === family ? opened.style : null)
      return shelfPath(openings.filter((o) => o.family === family), active)?.slug === slug
    }
    const touched = new Set([...progress.map((p) => p.exercise.lessonId), ...(openedId ? [openedId] : [])])
    const shelf = openings.filter((o) => o.lessons.length > 0 && onShelf(o))
    // The board of a book is known by its first line; the moves of the others are never read.
    const firstOf = ({ isTutorial, lessons }: ProfileOpening) => lessons.find(({ part }) => !isPlayedOnce({ isTutorial, part })) ?? lessons[0]
    const firstLines = await this.findPracticeLines(shelf.map((o) => firstOf(o).id))
    const books = shelf.map((opening) => {
      const first = firstLines.get(firstOf(opening).id)
      const nextId = lessonTrack(opening.lessons, completedLessonIds).nextLessonId
      return {
        slug: opening.slug,
        language: opening.language,
        isTutorial: opening.isTutorial,
        startFen: first?.initialFen ?? null,
        side: first ? studentSide(first.initialFen ?? STARTING_FEN, mainLine(first.moves)) : null,
        done: opening.lessons.filter((l) => completedLessonIds.has(l.id)).length,
        total: opening.lessons.length,
        opening,
        next: opening.lessons.find((l) => l.id === nextId) ?? null,
      }
    })

    // Reviews touch the progress too, so the last course touched only keeps the desk when its next
    // lesson was already opened and left halfway.
    const latest = progress.reduce<(typeof progress)[number] | null>((acc, p) => (!acc || p.updatedAt > acc.updatedAt ? p : acc), null)
    const lastId = latest?.exercise.lessonId ?? openedId
    const last = books.find((b) => b.opening.lessons.some((l) => l.id === lastId))
    const continueSlug = last?.next && touched.has(last.next.id) ? last.slug : null

    const book = deskBook(books, { continueSlug, knowsMoves, locale })
    if (!book?.next) return null
    const { opening, next: lesson } = book

    const practice = firstLines.get(lesson.id) ?? (await this.findPracticeLines([lesson.id])).get(lesson.id)
    const line = practice ? mainLine(practice.moves) : []

    return {
      lessonId: lesson.id,
      lessonTitle: lesson.title,
      lessonOrder: lesson.order,
      openingName: opening.name,
      openingSlug: opening.slug,
      openingLanguage: opening.language,
      fen: line[line.length - 1]?.fen ?? practice?.initialFen ?? STARTING_FEN,
      hasProgress: touched.has(lesson.id),
      remainingLessons: book.total - book.done,
    }
  }

  // The lesson page records its opening once a day (see ProductEvent); no lesson is a review here.
  private async findLastOpenedLesson(userId: string): Promise<string | null> {
    const event = await this.prisma.productEvent.findFirst({
      where: { userId, type: 'LESSON_START', lessonId: { not: null } },
      select: { lessonId: true },
      orderBy: { createdAt: 'desc' },
    })
    return event?.lessonId ?? null
  }

  // The main practice of each lesson: the first one written, as everywhere else.
  private async findPracticeLines(lessonIds: string[]): Promise<Map<string, PracticeLine>> {
    const rows = await this.prisma.exercise.findMany({
      where: { lessonId: { in: lessonIds }, type: 'PRACTICE', cardKind: null, retiredAt: null },
      orderBy: { id: 'desc' },
      select: { lessonId: true, initialFen: true, moves: { select: { id: true, parentId: true, san: true, fen: true, isOpponentResponse: true } } },
    })
    // Newest first, so the first one written is the one that stays in the map.
    return new Map(rows.map(({ lessonId, ...line }) => [lessonId, line]))
  }

  // A lesson is completed once its theory or its main practice was finished at least once
  // (a progress row is written only on completion). This deliberately ignores the SM-2
  // state: failing a later review resets repetitions, and that must send the exercise back
  // to review, not lock the rest of the trail again. Cards do not complete a lesson.
  async findCompletedLessonIds(userId: string, openingId: string): Promise<string[]> {
    const rows = await this.prisma.userProgress.findMany({
      where: {
        userId,
        exercise: { lesson: { openingId, retiredAt: null, opening: await visibleTo(this.prisma, userId) }, cardKind: null },
      },
      select: { exercise: { select: { lessonId: true } } },
    })
    return [...new Set(rows.map((r) => r.exercise.lessonId))]
  }
}

// A column left out stays null ("the page did not say"), apart from an empty list ("none").
const asJson = (moves: object[] | null): Prisma.InputJsonValue | undefined => (moves ? (moves as Prisma.InputJsonArray) : undefined)

interface HabitRow extends StoredStreak {
  dailyXp: number
  dailyXpDate: Date | null
  dailyGoal: number | null
}

function todaySummary(user: HabitRow, now: Date, pomodorosToday: number): TodaySummary {
  return {
    dailyGoal: dailyGoalProgress(xpEarnedToday(user, now), effectiveDailyGoal(user.dailyGoal)),
    goalChosen: user.dailyGoal !== null,
    streak: currentStreak(user, now),
    streakFreezes: restDaysLeft(user, now),
    pomodorosToday,
  }
}

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002'
}

function latestOf(dates: (Date | undefined)[]): Date | undefined {
  return dates.reduce<Date | undefined>((latest, date) => (date && (!latest || date > latest) ? date : latest), undefined)
}
