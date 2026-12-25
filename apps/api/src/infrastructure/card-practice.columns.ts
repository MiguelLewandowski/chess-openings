import type { Prisma } from '@prisma/client'
import type { CardPractice } from '@chess-openings/domain'
import { streakColumns } from './streak.columns'

// What an answered card (a mistake, a safety question, a move of the repertoire) stores and tells.

export function cardColumns({ sm2 }: CardPractice) {
  const { easinessFactor, interval, repetitions, nextReview } = sm2
  // One answer per serve: a second one needs the card handed out again.
  return { easinessFactor, interval, repetitions, nextReview, servedAt: null }
}

export function studentColumns({ streak, xpEarned, dailyXp, dailyXpDate }: CardPractice) {
  return { ...streakColumns(streak), lastStudyDate: dailyXpDate, xp: { increment: xpEarned }, dailyXp, dailyXpDate } satisfies Prisma.UserUpdateInput
}

export function cardOutcome({ xpEarned, dailyCapReached, sm2, dailyGoal, streak, levelAfter }: CardPractice) {
  return { xpEarned, dailyCapReached, nextReview: sm2.nextReview.toISOString(), intervalDays: sm2.interval, dailyGoal, streak: streak.streak, levelAfter }
}
