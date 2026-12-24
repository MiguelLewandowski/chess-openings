import { describe, expect, it, vi } from 'vitest'
import { FinishCoordinateRound, InvalidCoordinateRoundError } from '../FinishCoordinateRound'
import { COORD_DAILY_XP_CAP, WARMUP_XP, buildCoordinateRound, buildWarmupRound, type CoordinateAnswer, type CoordinateXpEntry } from '../../entities/CoordinateDrill'
import type { ICoordinateRoundRepository } from '../../repositories/ICoordinateRoundRepository'
import type { IUserRepository } from '../../repositories/IUserRepository'

const now = new Date('2026-12-18T15:00:00Z')
const yesterday = new Date('2026-12-17T15:00:00Z')

function make(xpToday: CoordinateXpEntry[] = []) {
  const rounds: ICoordinateRoundRepository = { xpSince: vi.fn().mockResolvedValue(xpToday) }
  const userRepo: IUserRepository = {
    findStreak: vi.fn().mockResolvedValue({ streak: 4, lastStudyDate: yesterday, bestStreak: 0, frozenDays: [], xp: 100, dailyXp: 0, dailyXpDate: null, dailyGoal: 20 }),
    updateProgress: vi.fn(),
    saveDailyGoal: vi.fn(),
  }
  return new FinishCoordinateRound(rounds, userRepo)
}

const warmup = (misses = 0): CoordinateAnswer[] => buildWarmupRound(() => 0.3).map((question) => ({ question, answer: question.target, ms: 2000, misses }))
const full = (): CoordinateAnswer[] =>
  buildCoordinateRound(() => 0.3).map((question) => ({ question, answer: question.kind === 'square' ? question.target : question.kind === 'file' ? `${question.target}1` : `a${question.target}`, ms: 1000 }))

describe('FinishCoordinateRound', () => {
  it('pays the warmup its small XP and counts the study day, even with misses', async () => {
    const r = await make().execute({ userId: 'u', round: { kind: 'warmup', mode: 'find', side: 'white', answers: warmup(3) } }, now)
    expect(r).toMatchObject({ correct: 0, total: 5, xpEarned: WARMUP_XP, dailyCapReached: false, dailyXp: WARMUP_XP })
    expect(r.streak.streak).toBe(5)
    expect(r.levelAfter).toBeDefined()
  })

  it('grades a full round again from the answers and pays its combo', async () => {
    const r = await make().execute({ userId: 'u', round: { kind: 'full', mode: 'find', side: 'black', answers: full() } }, now)
    expect(r).toMatchObject({ correct: 10, total: 10, bestCombo: 10, xpEarned: 7 })
  })

  it('stops paying at the daily cap, and says so', async () => {
    const r = await make([{ at: now, xp: COORD_DAILY_XP_CAP - 1 }]).execute({ userId: 'u', round: { kind: 'full', mode: 'find', side: 'white', answers: full() } }, now)
    expect(r.xpEarned).toBe(1)
    expect(r.dailyCapReached).toBe(true)
  })

  it('refuses a round the app could not have played', async () => {
    await expect(make().execute({ userId: 'u', round: { kind: 'warmup', mode: 'find', side: 'white', answers: warmup().slice(2) } }, now)).rejects.toThrow(InvalidCoordinateRoundError)
  })
})
