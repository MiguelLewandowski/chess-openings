import type { MoveSummary } from './lesson.read-model'
import type { DailyGoalProgress } from '../entities/DailyGoal'
import type { PuzzleResult } from '../entities/PuzzleRating'
import type { PuzzleThemeDashboard } from '../entities/PuzzleTheme'
import type { LevelProgress } from '../entities/Level'

export type PuzzleMoveNode = Pick<MoveSummary, 'id' | 'san' | 'fen' | 'parentId' | 'isOpponentResponse'>

// Where the next puzzle comes from: near the student's rating (any theme), one theme, the
// openings the student studies, or the puzzle of the day.
export type PuzzleSource = 'adaptive' | 'theme' | 'openings' | 'daily'

export interface PuzzleCard {
  id: string
  lichessId: string
  // The position before the opponent's move (Lichess format); `moves` starts with that move.
  fen: string
  moves: PuzzleMoveNode[]
  playerColor: 'white' | 'black'
  rating: number
  themes: string[]
  openingTags: string[]
}

export interface PuzzlePlayerSummary {
  rating: number
  ratedAttempts: number
}

export interface PuzzleNext {
  puzzle: PuzzleCard | null
  player: PuzzlePlayerSummary
}

export interface PuzzleAttemptOutcome {
  result: PuzzleResult
  // Only a first try at a puzzle moves the rating.
  rated: boolean
  ratingBefore: number
  ratingAfter: number
  xpEarned: number
  // The day's puzzle XP cap held back part or all of what this answer would pay.
  dailyCapReached: boolean
  comboBonus: number
  solvedInARow: number
  dailyGoal: DailyGoalProgress
  streak: number
  levelAfter: LevelProgress
  newAchievements: string[]
}

export interface PuzzleRushStart {
  // The run the API opened: the finish names it and is checked against it.
  runId: string
  puzzles: PuzzleCard[]
  best: number
}

export interface PuzzleRushOutcome {
  score: number
  best: number
  newBest: boolean
  xpEarned: number
  dailyGoal: DailyGoalProgress
  streak: number
}

export interface PuzzleDaily {
  puzzle: PuzzleCard
  // The student's first answer today, null while not tried.
  result: PuzzleResult | null
}

export interface PuzzleOverview {
  player: PuzzlePlayerSummary
  solved: number
  attempts: number
  rushBest: number
  dashboard: PuzzleThemeDashboard
  // The opening families of the courses the student studies that have puzzles.
  openings: { name: string; puzzles: number }[]
}
