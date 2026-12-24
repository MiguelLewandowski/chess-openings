// The opening diagnosis: what a public game history says about the player's openings.

import type { OpeningStyle } from '../entities/OpeningStyle'
import type { GamePlatform, GameSpeed, PieceColor } from '../services/IGameHistorySource'

// A course of the catalog, as the diagnosis needs it: who it is for and the lines it teaches.
export interface CatalogCourse {
  slug: string
  name: string
  // Family slug when the course is one path of a family; the link then goes to the family.
  family: string | null
  style: OpeningStyle | null
  studentColor: PieceColor
  // Every line the course teaches, in SAN from the initial position.
  lines: string[][]
  // Those of the lessons open to everyone (all of them in a free course). The diagnosis is
  // public, so it only quotes moves from these.
  openLines: string[][]
}

// How sure the numbers are: the gap between score and expected score measured in standard
// deviations (|z| ≥ 2 high, ≥ 1 moderate, below that it may be chance).
export type DiagnosisConfidence = 'high' | 'moderate' | 'low'

export interface OpeningStat {
  family: string
  color: PieceColor
  games: number
  wins: number
  draws: number
  losses: number
  // Fractions from 0 to 1: the points made and the points the ratings predicted.
  score: number
  expectedScore: number
  // Points made minus points expected, over all the games (negative = below the ratings).
  pointsDiff: number
  // Half-width of the 95% interval of `score`, as a fraction.
  marginOfError: number
  zScore: number
  confidence: DiagnosisConfidence
  averageOpponentRating: number
  // Average engine evaluation after move 10, from the player's side; null with fewer than 3
  // analysed games.
  evaluation: { games: number; averageCp: number } | null
  // The moves most of these games share from the start (where the opening usually goes).
  typicalLine: string[]
  ecos: string[]
}

// Where the player's games leave the course: the first own move that is not in any of its lines.
export interface CourseDeviation {
  // SAN moves before the deviating one.
  line: string[]
  played: string
  courseMoves: string[]
  games: number
}

export interface CourseRecommendation {
  slug: string
  name: string
  family: string | null
  style: OpeningStyle | null
  // Games of the weakness that follow the course's opening moves.
  coveredGames: number
  deviation: CourseDeviation | null
}

// Why a course of another opening still helps (see COURSE_KINSHIPS in DiagnoseOpenings):
// reversed-carlsbad = the Carlsbad pawn structure of the exchange Queen's Gambit Declined,
// which the Caro-Kann Exchange reaches with the colors reversed; caro-slav = the Caro-Kann
// sets up the Slav's pawns (c6 and d5) against 1.e4.
export type CourseKinship = 'reversed-carlsbad' | 'caro-slav'

// A course of another opening that shares something real and explainable with this one.
export interface RelatedCourse {
  slug: string
  name: string
  family: string | null
  style: OpeningStyle | null
  kinship: CourseKinship
}

export interface OpeningWeakness extends OpeningStat {
  // null = the catalog has no course for this opening yet.
  course: CourseRecommendation | null
  // Only without a course of its own, and only for a true kinship; null otherwise.
  relatedCourse: RelatedCourse | null
}

export interface OpeningDiagnosis {
  platform: GamePlatform
  username: string
  speeds: GameSpeed[]
  gamesAnalyzed: number
  // The platform was too slow: the diagnosis uses only the games that arrived in time.
  partial: boolean
  firstGameAt: string | null
  lastGameAt: string | null
  minGames: number
  // The most played openings (by color), most played first.
  openings: OpeningStat[]
  // Up to three openings below the expected score, the costliest first.
  weaknesses: OpeningWeakness[]
  // Up to three openings above the expected score by more than chance, the best first.
  strengths: OpeningStat[]
}

// Admin ranking of the "I want this course" requests, one row per family and color.
export interface CourseRequestRanking {
  // The most common spelling of the family among the requests.
  family: string
  color: PieceColor
  total: number
  last30Days: number
  // Distinct signed-in players waiting for the course (they can be told when it is out).
  signedInPlayers: number
  lastRequestedAt: string
}
