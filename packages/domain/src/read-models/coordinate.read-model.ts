import type { DailyGoalProgress } from '../entities/DailyGoal'
import type { CoordinateMode, CoordinateRoundKind, CoordinateSide } from '../entities/CoordinateDrill'

// A coordinate round as POST /coordinates/rounds answers it. No pass mark: the round is practice.
export interface CoordinateRoundOutcome {
  kind: CoordinateRoundKind
  // Right answers (warmup: right at the first tap) out of total.
  correct: number
  total: number
  bestCombo: number
  xpEarned: number
  // The day's coordinate XP was already used up: the round counts, it just pays nothing.
  dailyCapReached: boolean
  dailyGoal: DailyGoalProgress
  streak: number
}

export interface CoordinateRoundSummary {
  kind: CoordinateRoundKind
  mode: CoordinateMode
  side: CoordinateSide
  correct: number
  total: number
  bestCombo: number
  at: string
}

// GET /coordinates/overview: how many rounds, and the last few to show the student is improving.
export interface CoordinateOverview {
  rounds: number
  recent: CoordinateRoundSummary[]
}
