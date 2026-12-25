import type { RatingBand, RatingBandSource } from '../entities/RatingBand'
import type { MoveFact } from '../entities/RepertoireAnswer'
import type { RatingRead, RepeatedMove } from '../entities/OwnGames'
import type { ClimbedGap } from '../entities/RepertoireClimb'
import type { DataVolume } from '../entities/RepertoireGap'
import type { PieceColor } from '../services/IGameHistorySource'
import type { GameMistakeAttemptOutcome } from './game-mistake.read-model'

// A lesson of the house that plays the move.
export interface TaughtBy {
  lessonId: string
  title: string
  courseName: string
  courseSlug: string
  // Only for who has the course.
  locked: boolean
}

export interface OfferedAnswer {
  san: string
  // How often players of the band choose it here, 0–1.
  share: number
  loss: number | null
  facts: MoveFact[]
  taughtBy: TaughtBy | null
  // The student already plays it in positions like this one. `courseName`: where it comes from, null
  // for a move of their own.
  setup: { courseName: string | null } | null
  // The commonest reply that lands in a position the student already has an answer for.
  joins: { san: string; courseName: string | null } | null
}

export interface RepertoireGapDetail {
  // SAN from the first move.
  line: string[]
  // Which move of the student's is missing: 1 is the first.
  moveNumber: number
  reach: number
  // Whether players of the band meet it often (see ESSENTIAL_MIN_REACH).
  essential: boolean
  games: number
  volume: DataVolume
  answers: OfferedAnswer[]
  // Every move somebody evaluated here, to judge the student's own at once.
  checked: CheckedMove[]
}

export interface CheckedMove {
  san: string
  loss: number
  // The move that makes it cost; null when there is no single one.
  reply: string | null
}

export interface RepertoireSide {
  color: PieceColor
  // ready[n]: the part of the games in which the first n moves have an answer.
  ready: number[]
  // The position worth an answer next; null when none is common enough.
  gap: RepertoireGapDetail | null
  // Gaps of the band still open, this one included.
  essentialGaps: number
  // The student plays a course or a move of their own with this side.
  started: boolean
}

export interface RepertoirePage {
  band: RatingBand
  // Null: nobody said it yet, the page starts from a guess.
  bandSource: RatingBandSource | null
  // The side to open the page on.
  side: PieceColor
  white: RepertoireSide
  black: RepertoireSide
  // Answers chosen today, both sides: the page stops at a few a day.
  chosenToday: number
  // When the games were counted, ISO; null when nothing was counted yet.
  readAt: string | null
}

// What the student's public games say. Nothing of it is stored.
export interface RepertoireGames {
  games: number
  // The platform sent only a part of them in time.
  partial: boolean
  // Null: too few games, so the student is asked.
  rating: RatingRead | null
  // Moves to confirm one by one. `checked`: empty when nobody evaluated the move.
  moves: (RepeatedMove & { checked: CheckedMove[] })[]
}

// What became common for who moved up to a band, and still has no answer.
export interface RepertoireClimb {
  from: RatingBand
  band: RatingBand
  became: ClimbedGap[]
}

export interface KeptMove {
  id: string
  san: string
  // When it is asked for the first time, ISO.
  nextReview: string
}

// A move of the student's to play again, with the way to it.
export interface RepertoireCard {
  id: string
  color: PieceColor
  // SAN from the first move up to the position.
  line: string[]
  san: string
}

export interface RepertoireNext {
  card: RepertoireCard | null
  // Cards still due today after this one.
  dueLeft: number
}

// Scored like a card from the student's own games.
export type RepertoireAttemptOutcome = GameMistakeAttemptOutcome
