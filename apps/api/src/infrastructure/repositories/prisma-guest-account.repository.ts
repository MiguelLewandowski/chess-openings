import { Injectable } from '@nestjs/common'
import { Prisma } from '@prisma/client'
import { PrismaService } from '../prisma.service'
import {
  EmailTakenError,
  toPawnRank,
  type AccountIdentity,
  type AccountSnapshot,
  type CardMergePlan,
  type GuestConversion,
  type GuestMergePlan,
  type IGuestAccountRepository,
  type PlanMerge,
} from '@chess-openings/domain'

@Injectable()
export class PrismaGuestAccountRepository implements IGuestAccountRepository {
  constructor(private readonly prisma: PrismaService) {}

  findAccount(userId: string): Promise<AccountIdentity | null> {
    return this.prisma.user.findUnique({ where: { id: userId }, select: { id: true, email: true } })
  }

  async isEmailTaken(email: string): Promise<boolean> {
    return (await this.prisma.user.count({ where: { email } })) > 0
  }

  async convertGuest(userId: string, { email, passwordHash, name }: GuestConversion): Promise<void> {
    try {
      await this.prisma.user.update({ where: { id: userId }, data: { email, password: passwordHash, name, guestSeenAt: null } })
    } catch (error) {
      // Someone signed up with the same e-mail between the check and this write.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') throw new EmailTakenError()
      throw error
    }
  }

  async merge(guestId: string, accountId: string, planMerge: PlanMerge): Promise<boolean> {
    return this.prisma.$transaction(
      async (tx) => {
        // The lock every study write takes too: what a tab still open is earning lands before the
        // snapshot or waits for the merge. Always in id order, so two merges never wait on each other.
        await tx.$queryRaw`SELECT id FROM "User" WHERE id IN (${guestId}, ${accountId}) ORDER BY id FOR UPDATE`
        const guest = await loadSnapshot(tx, guestId)
        const account = await loadSnapshot(tx, accountId)
        const plan = guest && account && planMerge(guest, account)
        if (!plan) return false
        await applyMerge(tx, plan)
        return true
      },
      { timeout: 15_000 },
    )
  }
}

async function loadSnapshot(tx: Prisma.TransactionClient, userId: string): Promise<AccountSnapshot | null> {
  const lastAnswer = { select: { createdAt: true }, orderBy: { createdAt: 'desc' }, take: 1 } as const
  const user = await tx.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      xp: true,
      streak: true,
      lastStudyDate: true,
      bestStreak: true,
      frozenDays: true,
      dailyXp: true,
      dailyXpDate: true,
      dailyGoal: true,
      styleArchetype: true,
      ratingBand: true,
      ratingBandSource: true,
      puzzleProfile: { select: { rating: true, ratedAttempts: true, rushBest: true } },
      progress: { select: { exerciseId: true, updatedAt: true, rank: true } },
      gameMistakes: { select: { id: true, platform: true, gameId: true, ply: true, attempts: lastAnswer } },
      safetyCards: { select: { id: true, puzzleId: true, kind: true, attempts: lastAnswer } },
      repertoireMoves: { select: { id: true, color: true, positionKey: true, san: true, chosenAt: true, attempts: lastAnswer } },
      openingChoices: { select: { family: true } },
      courseAccesses: { select: { course: true } },
    },
  })
  if (!user) return null
  return {
    userId: user.id,
    email: user.email,
    xp: user.xp,
    streak: user.streak,
    lastStudyDate: user.lastStudyDate,
    best: user.bestStreak,
    restDays: user.frozenDays,
    dailyXp: user.dailyXp,
    dailyXpDate: user.dailyXpDate,
    dailyGoal: user.dailyGoal,
    styleArchetype: user.styleArchetype,
    ratingBand: user.ratingBand,
    ratingBandSource: user.ratingBandSource,
    puzzleProfile: user.puzzleProfile,
    progress: user.progress.map((p) => ({ ...p, rank: toPawnRank(p.rank) })),
    mistakeCards: user.gameMistakes.map((c) => ({
      id: c.id,
      key: `${c.platform}/${c.gameId}/${c.ply}`,
      answeredAt: c.attempts[0]?.createdAt ?? null,
    })),
    safetyCards: user.safetyCards.map((c) => ({ id: c.id, key: `${c.puzzleId}/${c.kind}`, answeredAt: c.attempts[0]?.createdAt ?? null })),
    repertoireMoves: user.repertoireMoves.map((m) => ({
      id: m.id,
      key: `${m.color}/${m.positionKey}`,
      san: m.san,
      chosenAt: m.chosenAt,
      answeredAt: m.attempts[0]?.createdAt ?? null,
    })),
    choiceFamilies: user.openingChoices.map((c) => c.family),
    courses: user.courseAccesses.map((a) => a.course),
  }
}

// History that moves as it is, with the column that is unique per user. A row the account already
// has (the same send, repeated after signing in) stays behind and goes with the guest.
const HISTORY = [
  ['PracticeSubmission', 'attemptId'],
  ['PuzzleAttempt', 'attemptId'],
  ['PuzzleServe', 'puzzleId'],
  ['PuzzleRushRun', 'id'],
  ['SparringGame', 'gameId'],
  ['CoordinateRound', 'roundId'],
  ['PomodoroSession', 'startedAt'],
  ['UserAchievement', 'key'],
  ['GameMistakeAttempt', 'attemptId'],
  ['SafetyAttempt', 'attemptId'],
  ['RepertoireAttempt', 'attemptId'],
] as const

async function applyMerge(tx: Prisma.TransactionClient, plan: GuestMergePlan): Promise<void> {
  const { guestId, accountId } = plan
  for (const [table, key] of HISTORY) {
    const [t, k] = [Prisma.raw(`"${table}"`), Prisma.raw(`"${key}"`)]
    await tx.$executeRaw`
      UPDATE ${t} AS g SET "userId" = ${accountId}
      WHERE g."userId" = ${guestId}
        AND NOT EXISTS (SELECT 1 FROM ${t} a WHERE a."userId" = ${accountId} AND a.${k} = g.${k})`
  }
  await moveCards(tx, plan, plan.mistakeCards, { cards: 'GameMistake', answers: 'GameMistakeAttempt', cardId: 'mistakeId' })
  await moveCards(tx, plan, plan.safetyCards, { cards: 'SafetyCard', answers: 'SafetyAttempt', cardId: 'cardId' })
  await moveCards(tx, plan, plan.repertoireMoves, { cards: 'RepertoireMove', answers: 'RepertoireAttempt', cardId: 'moveId' })
  for (const { guestCardId, accountCardId } of plan.repertoireMoves.takeMove) {
    await tx.$executeRaw`
      UPDATE "RepertoireMove" AS a
      SET "san" = g."san", "nextKey" = g."nextKey", "line" = g."line", "source" = g."source", "chosenAt" = g."chosenAt"
      FROM "RepertoireMove" AS g WHERE a.id = ${accountCardId} AND g.id = ${guestCardId}`
  }

  // The account's row for an exercise the guest studied later gives way to the guest's.
  await tx.userProgress.deleteMany({ where: { userId: accountId, exerciseId: { in: plan.progressFromGuest } } })
  // Plain SQL here and below: a merge is not a practice, so `updatedAt` stays.
  await tx.$executeRaw`
    UPDATE "UserProgress" SET "userId" = ${accountId}
    WHERE "userId" = ${guestId} AND "exerciseId" = ANY(${plan.progressFromGuest})`
  for (const { exerciseId, rank } of plan.pawns) {
    await tx.$executeRaw`UPDATE "UserProgress" SET rank = ${rank} WHERE "userId" = ${accountId} AND "exerciseId" = ${exerciseId}`
  }
  await tx.userOpeningChoice.updateMany({
    where: { userId: guestId, family: { in: plan.choicesFromGuest } },
    data: { userId: accountId },
  })
  await tx.courseAccess.updateMany({
    where: { userId: guestId, course: { in: plan.coursesFromGuest } },
    data: { userId: accountId },
  })
  await tx.courseRequest.updateMany({ where: { userId: guestId }, data: { userId: accountId } })
  // The guest's lesson starts are the account's now (their dedupe key keeps the guest's id: harmless).
  await tx.productEvent.updateMany({ where: { userId: guestId, type: { in: ['LESSON_START', 'SESSION_DONE'] } }, data: { userId: accountId } })
  if (plan.puzzleProfile) {
    await tx.puzzleProfile.upsert({
      where: { userId: accountId },
      create: { userId: accountId, ...plan.puzzleProfile },
      update: plan.puzzleProfile,
    })
  }
  const { best, restDays, ...user } = plan.user
  await tx.user.update({ where: { id: accountId }, data: { ...user, bestStreak: best, frozenDays: restDays } })
  // Whatever was not moved (older SM-2 rows, duplicates) goes with the guest.
  await tx.user.delete({ where: { id: guestId } })
}

async function moveCards(
  tx: Prisma.TransactionClient,
  { accountId }: GuestMergePlan,
  { move, fold }: CardMergePlan,
  names: { cards: string; answers: string; cardId: string },
): Promise<void> {
  const [cards, answers, cardId] = [names.cards, names.answers, names.cardId].map((name) => Prisma.raw(`"${name}"`))
  await tx.$executeRaw`UPDATE ${cards} SET "userId" = ${accountId} WHERE id = ANY(${move}::text[])`
  for (const { guestCardId, accountCardId, takeSchedule } of fold) {
    await tx.$executeRaw`UPDATE ${answers} SET ${cardId} = ${accountCardId} WHERE ${cardId} = ${guestCardId}`
    if (!takeSchedule) continue
    await tx.$executeRaw`
      UPDATE ${cards} AS a
      SET "easinessFactor" = g."easinessFactor", "interval" = g."interval", "repetitions" = g."repetitions", "nextReview" = g."nextReview"
      FROM ${cards} AS g WHERE a.id = ${accountCardId} AND g.id = ${guestCardId}`
  }
}
