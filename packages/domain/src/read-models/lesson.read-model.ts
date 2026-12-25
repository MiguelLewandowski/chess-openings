import type { PracticeXpBreakdown } from '../entities/PracticeScore'
import type { LevelProgress } from '../entities/Level'
import type { DailyGoalProgress } from '../entities/DailyGoal'
import type { PawnRank } from '../entities/LessonPawn'
import type { AchievementKey } from '../entities/Achievement'
import type { Challenge } from '../entities/Challenge'
import type { Language } from '../entities/Language'
import type { LessonNext } from '../entities/LessonNext'
import type { LessonPart } from '../entities/LessonPart'
import type { MoveAlternatives } from '../entities/MoveAlternatives'
import type { MoveSource } from '../entities/MoveSource'
import type { PracticePaths } from '../entities/PracticePath'
import type { CourseAccessView, LessonSummary } from './opening.read-model'

export interface MoveSummary {
  id: string
  san: string
  fen: string
  parentId: string | null
  isOpponentResponse: boolean
  // `source`: where the teacher says it in a video.
  coachInsights?: { comment?: string; theme?: string; source?: MoveSource } | null
  visualMarkers?: { arrows?: string[]; circles?: string[] } | null
  // Engine evaluation of the position after the move, in centipawns from White's point of
  // view. Null when the import had none (older openings, or a mate the cloud reported).
  absoluteCp?: number | null
  // On the student's moves: the others that are as good and the popular mistakes.
  alternatives?: MoveAlternatives | null
  // How often players of the course's level play it here, 0–1; absent when nobody measured it.
  share?: number | null
}

export interface ExerciseSummary {
  id: string
  title: string
  type: 'THEORY' | 'PRACTICE'
  // Short drills attached to the lesson; null for its theory and main practice.
  cardKind: 'CRITICAL' | 'TRAP' | null
  // For a card, the question shown before the student moves.
  description: string | null
  initialFen: string | null
  // The reader has finished it at least once.
  played: boolean
  moves: MoveSummary[]
  // The lesson is this series, on a screen of its own; null for an exercise played as a line.
  challenges?: Challenge[] | null
}

export interface LessonDetail {
  id: string
  title: string
  order: number
  part: LessonPart
  // The author's video of this lesson, on another site.
  videoUrl: string | null
  // What the student takes from the lesson, in one sentence; null when nobody wrote it.
  promise: string | null
  // What to do once the line is over; null when nobody wrote it (see LessonNext).
  next: LessonNext | null
  // How many moves from the start of the line the student already practised in another lesson of
  // the course (see knownStretch).
  knownMoves: number
  // How many ways of the lesson the student has seen, the one for the next practice and the next
  // deviation to show. Null for what is played once and for a lesson whose practice is not its line.
  paths: PracticePaths | null
  // The student practised this lesson, its line changed since and they have not played the new one yet:
  // it is shown again before being asked from memory.
  changed: boolean
  // The course's assistant takes questions now. Absent while it is off: the lesson is then the same as ever.
  assistant?: true
  opening: {
    id: string
    name: string
    slug: string
    // A tutorial's lessons are never brought back for review.
    isTutorial: boolean
    // The language the course is written in: its comments, notation and glossary.
    language: Language
    // With their branches, so the next lesson can be the next one of the same branch.
    lessons: LessonSummary[]
    // What this reader can open of the course: the end of the lesson leads to one that opens.
    access: CourseAccessView
  }
  exercises: ExerciseSummary[]
}

// Returned when a practice run is recorded, so the completion screen can show what it earned.
// `nextReview` is an ISO string because this shape crosses HTTP; it and `intervalDays` are null
// for what never comes back for review: a tutorial and a Critical card (see comesBackForReview).
// What the result screen celebrates, beyond the XP: where the points came from, the level, the
// daily goal, the streak, milestones reached and how far the course is.
export interface CompletionCelebration {
  xpBreakdown: PracticeXpBreakdown
  earlyPractice: boolean
  levelBefore: LevelProgress
  levelAfter: LevelProgress
  dailyGoal: DailyGoalProgress
  streak: number
  // Days off still to use this week, and the ones taken since the last study day (see Streak).
  streakFreezes: number
  earnedFreeze: boolean
  usedFreezes: number
  // Unlocked by this run, in the order of ACHIEVEMENTS.
  newAchievements: AchievementKey[]
  // Lessons of this exercise's course done after this run.
  course: { completedLessons: number; totalLessons: number }
}

export interface ExerciseCompletion {
  quality: number
  xpEarned: number
  intervalDays: number | null
  nextReview: string | null
  // Where this run took the lesson's pawn (see LessonPawn). Null for what has none: a card, a
  // tutorial, or a run recorded before pawns existed.
  pawn: { from: PawnRank; to: PawnRank; daysAway: number | null } | null
  // Only on the first answer: a resend of a run already recorded returns the stored result
  // without it (the moment has passed, and recomputing it would read a later state).
  celebration?: CompletionCelebration
}
