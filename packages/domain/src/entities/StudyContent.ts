import type { CoachInsight } from '../services/ICoachService'
import type { VisualMarkers } from '../services/IPgnParser'
import type { Challenge } from './Challenge'
import type { Language } from './Language'
import type { LessonNext } from './LessonNext'
import type { LessonPart } from './LessonPart'
import type { MoveAlternatives } from './MoveAlternatives'
import type { MoveSource } from './MoveSource'
import type { OpeningStyle } from './OpeningStyle'

export interface IngestMoveNode {
  san: string
  fen: string
  isOpponentResponse: boolean
  absoluteCp?: number | null
  complexity?: string | null
  coachInsights?: (CoachInsight & { source?: MoveSource }) | null
  visualMarkers?: VisualMarkers | null
  // Only on the student's moves (see MoveAlternatives).
  alternatives?: MoveAlternatives | null
  // See MoveShare.
  share?: number | null
  children: IngestMoveNode[]
}

export type CardKind = 'CRITICAL' | 'TRAP'

export interface IngestExerciseData {
  title: string
  type: 'THEORY' | 'PRACTICE'
  // Set on the short drills attached to a lesson; null for its theory and main practice.
  cardKind: CardKind | null
  description: string | null
  initialFen: string
  moves: IngestMoveNode[]
  // The practice of a lesson made of challenges, in order; it has no moves of its own.
  challenges?: Challenge[] | null
}

export interface IngestLessonData {
  // Names the lesson from one version of the course to the next, whatever its title and order.
  sourceKey: string
  title: string
  order: number
  // The opponent move that opens the lesson's branch of the trail (see branchOf); null when
  // the lessons form a single branch.
  branch: string | null
  // One of the first lessons of the course, open to every student from the start.
  quickStart: boolean
  part: LessonPart
  // See LessonPromise: undefined when the study does not say.
  promise?: string | null
  // See LessonNext: undefined when the study does not say.
  next?: LessonNext | null
  initialFen: string
  exercises: IngestExerciseData[]
}

export interface IngestStudyData {
  openingName: string
  openingSlug: string
  styleTags: string[]
  isTutorial: boolean
  // The language the course is written in.
  language: Language
  // Slug of the family this opening is a path of, and which path; both null for an opening
  // without paths.
  family: string | null
  style: OpeningStyle | null
  // A partner teacher's course: created as a paid draft. A house course is created free and published.
  authored: boolean
  lessons: IngestLessonData[]
}
