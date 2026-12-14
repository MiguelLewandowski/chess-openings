import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common'
import { Prisma } from '@prisma/client'
import { PrismaService } from '../../infrastructure/prisma.service'
import { PrismaUserProgressRepository } from '../../infrastructure/repositories/prisma-user-progress.repository'
import { PrismaUserRepository } from '../../infrastructure/repositories/prisma-user.repository'
import {
  CompleteExercise,
  MATURE_INTERVAL_DAYS,
  activePaths,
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

  constructor(
    private readonly prisma: PrismaService,
    progressRepo: PrismaUserProgressRepository,
    userRepo: PrismaUserRepository,
  ) {
    this.completeExercise = new CompleteExercise(progressRepo, userRepo)
  }

  // With an attemptId the call is idempotent: the web resends a run whose answer was lost, and
  // a run already recorded returns its first answer without touching SM-2, XP or streak.
  async complete(userId: string, exerciseId: string, attempt: PracticeAttempt, attemptId?: string): Promise<ExerciseCompletion> {
    if (attemptId) {
      const recorded = await this.findSubmission(userId, attemptId, exerciseId)
      if (recorded) return recorded
    }

    const [{ quality, xpEarned, sm2Result, newStreak }, exercise] = await Promise.all([
      this.completeExercise.execute({ userId, exerciseId, attempt }),
      this.prisma.exercise.findUnique({
        where: { id: exerciseId },
        select: { lesson: { select: { opening: { select: { isTutorial: true } } } } },
      }),
    ])
    // The SM-2 row is still written: it is what marks the lesson as completed. A tutorial just
    // never comes back as a review (see findDueReviews), so there is no date to show.
    const reviewable = !exercise?.lesson.opening.isTutorial

    const completion: ExerciseCompletion = {
      quality,
      xpEarned,
      intervalDays: reviewable ? sm2Result.interval : null,
      nextReview: reviewable ? sm2Result.nextReview.toISOString() : null,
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
          data: { streak: newStreak, lastStudyDate: new Date(), xp: { increment: xpEarned } },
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

  async findDueReviews(userId: string) {
    const paths = await this.findActivePaths(userId)
    return this.prisma.userProgress.findMany({
      where: {
        userId,
        nextReview: { lte: new Date() },
        // No repetitions filter: a lapsed card (SM-2 resets repetitions to 0 on
        // a failure) must still resurface once its 1-day interval elapses. Rows
        // only exist after a real attempt, so there are no untouched cards to leak.
        exercise: {
          type: 'PRACTICE',
          lesson: {
            opening: {
              isTutorial: false,
              // Only the active path of each family (see activePaths): mixing paths would drill
              // contradictory moves in the same position.
              OR: [{ family: null }, ...paths.map(({ family, style }) => ({ family, style }))],
            },
          },
        },
      },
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
    const [user, openings, progress, paths] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { name: true, email: true, styleArchetype: true, createdAt: true, xp: true, streak: true, lastStudyDate: true },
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

    return {
      name: user.name,
      email: user.email,
      styleArchetype: user.styleArchetype,
      memberSince: user.createdAt.toISOString(),
      xp: user.xp,
      level: levelFromXp(user.xp),
      streak: currentStreak(user.lastStudyDate, user.streak),
      lastRunLength: user.streak,
      lastStudyDate: user.lastStudyDate?.toISOString() ?? null,
      lessonsCompleted: openingProgress.reduce((sum, o) => sum + o.completedLessons, 0),
      totalLessons: openingProgress.reduce((sum, o) => sum + o.totalLessons, 0),
      reviews: {
        due: practice.filter((p) => p.nextReview <= now).length,
        scheduled: practice.length,
        mastered: practice.filter((p) => p.interval >= MATURE_INTERVAL_DAYS).length,
        nextReview: upcoming[0]?.toISOString() ?? null,
      },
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
  private async findActivePaths(userId: string) {
    const [chosen, practiced] = await Promise.all([
      this.prisma.userOpeningChoice.findMany({ where: { userId }, select: { family: true, style: true } }),
      this.prisma.opening.findMany({
        where: {
          family: { not: null },
          style: { not: null },
          lessons: { some: { exercises: { some: { progress: { some: { userId } } } } } },
        },
        select: { family: true, style: true },
      }),
    ])
    return activePaths(
      chosen,
      practiced.flatMap(({ family, style }) => (family !== null && style !== null ? [{ family, style }] : [])),
    )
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

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002'
}
