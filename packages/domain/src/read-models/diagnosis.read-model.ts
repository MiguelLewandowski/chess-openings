// The opening diagnosis: what a public game history says about the player's openings.

import type { ChanceVerdict } from '../entities/ChanceRuler'
import type { Language } from '../entities/Language'
import type { OpeningStyle } from '../entities/OpeningStyle'
import type { GamePlatform, GameSpeed, PieceColor } from '../services/IGameHistorySource'

// A course as the diagnosis names it: enough to link it and to say its language before the click.
export interface CourseRef {
  slug: string
  name: string
  // Family slug when the course is one path of a family; the link then goes to the family.
  family: string | null
  style: OpeningStyle | null
  language: Language
}

export interface LessonRef {
  id: string
  // Its place in the course, from 1.
  number: number
  title: string
}

export interface CatalogLesson extends LessonRef {
  // Every line the lesson teaches, in SAN from the initial position.
  lines: string[][]
  // Open to everyone (all of them in a free course). The diagnosis is public, so it only sends
  // to these lessons and only quotes their moves.
  open: boolean
}

// A course of the catalog, as the diagnosis needs it: who it is for and the lines it teaches.
export interface CatalogCourse extends CourseRef {
  studentColor: PieceColor
  // In the course's order.
  lessons: CatalogLesson[]
}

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
  // Whether the gap is beyond luck, judged with every other opening of the player (ChanceRuler).
  // Anything said for or against an opening depends on this, never on the size of the gap alone.
  verdict: ChanceVerdict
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
  // The open lesson that teaches the first of `courseMoves` in this very position.
  lesson: LessonRef
}

export interface CourseRecommendation extends CourseRef {
  // Games of the opening that follow the course's opening moves.
  coveredGames: number
  deviation: CourseDeviation | null
}

// Why a course of another opening still helps (see COURSE_KINSHIPS in DiagnoseOpenings):
// reversed-carlsbad = the Carlsbad pawn structure of the exchange Queen's Gambit Declined,
// which the Caro-Kann Exchange reaches with the colors reversed; caro-slav = the Caro-Kann
// sets up the Slav's pawns (c6 and d5) against 1.e4.
export type CourseKinship = 'reversed-carlsbad' | 'caro-slav'

// A course of another opening that shares something real and explainable with this one.
export interface RelatedCourse extends CourseRef {
  kinship: CourseKinship
}

export interface DiagnosedOpening extends OpeningStat {
  // null = the catalog has no course for this opening yet.
  course: CourseRecommendation | null
  // Only without a course of its own, and only for a true kinship; null otherwise.
  relatedCourse: RelatedCourse | null
}

// The opening the reading opens with: a proven weakness, else a proven strength, else the most
// played one, told as a plain fact ("53 games, 45%").
export interface DiagnosisLead {
  kind: 'weakness' | 'strength' | 'fact'
  opening: DiagnosedOpening
}

// Why this course is the next step, from the closest reason to the loosest.
export type NextStepReason =
  // The lesson of the position where the player leaves the course of the lead opening.
  | { kind: 'deviation' }
  // The course of the lead opening itself.
  | { kind: 'same-opening'; games: number; of: number }
  | { kind: 'kinship'; kinship: CourseKinship }
  // Another opening the player has, with a course.
  | { kind: 'also-played'; family: string; color: PieceColor; games: number }
  // The course starts with the first move the player makes as White, or answers the one they
  // face as Black.
  | { kind: 'first-move'; move: string; color: PieceColor; games: number; of: number }
  | { kind: 'catalog' }

// Something to play here, always: the course, the lesson to open and the reason.
export interface NextStep {
  course: CourseRef
  // null when no lesson of the course is open to everyone: the course page is the door then.
  lesson: LessonRef | null
  reason: NextStepReason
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
  // Up to three openings below the expected score by more than chance, the costliest first.
  weaknesses: DiagnosedOpening[]
  // Up to three openings above the expected score by more than chance, the best first.
  strengths: OpeningStat[]
  // null only without games.
  lead: DiagnosisLead | null
  // null only without games or with an empty catalog.
  nextStep: NextStep | null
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
