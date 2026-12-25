import type { AchievementKey } from '../entities/Achievement'
import type { BookDeparture } from '../entities/GameBook'
import type { LadderPlace } from '../entities/GameLadder'
import type { TodaySummary } from './profile.read-model'

// Where a game against the engine can start: the end of a lesson the student already finished,
// with the side they study in it. Grouped by course.
export interface SparringStart {
  lessonId: string
  lessonTitle: string
  order: number
  fen: string
  color: 'white' | 'black'
}

export interface SparringCourse {
  openingName: string
  openingSlug: string
  starts: SparringStart[]
}

// The next game to offer (see findNextOpponent).
export interface NextOpponent {
  // Who to play away from the ladder, by the name the student knows: never the light Bento.
  level: string
  ladder: LadderPlace
}

// The answer to a finished game or to a finished review.
export interface SparringReward {
  counted: boolean
  xpEarned: number
  // Why it paid nothing (see SparringRefusal).
  reason: string | null
  today: TodaySummary
  newAchievements: AchievementKey[]
  // A recorded game the beginner trail counts (a full game from the starting position, see
  // trailBotGame): its end leads to the next step instead of saying it did not count.
  countsForTrail: boolean
  // Where the student left the book of the openings they study; null when they did not.
  book: GameBookNote | null
  // The rung before this game and the place after it: the end of the game says when it changed.
  // Null when nothing was recorded now.
  ladder: { from: number; place: LadderPlace } | null
}

// See BookDeparture. Moves in SAN.
export interface GameBookNote {
  kind: BookDeparture['kind']
  // Index in the game's moves, to play again from there.
  ply: number
  number: number
  played: string
  book: string
  lessonOrder: number
  // The day the line comes back because of this game (ISO); null when the schedule did not change.
  returns: string | null
}
