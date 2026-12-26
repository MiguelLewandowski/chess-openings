import type { BranchReplies } from '../entities/CourseSheet'
// Read models (query side / CQRS-lite): shapes returned by read endpoints.
// Reads query the database directly; only commands go through use cases + repositories.

import type { Language } from '../entities/Language'
import type { LessonPart } from '../entities/LessonPart'
import type { OpeningStyle } from '../entities/OpeningStyle'
import type { Notebook } from './pawn.read-model'
import type { AccessMode, CourseStatus } from '../entities/CourseAccess'
import type { PriceNow } from '../entities/CoursePrice'

export interface LessonSummary {
  id: string
  title: string
  order: number
  // The opponent move that opens the lesson's branch of the trail ("2...Cf6"); null when the
  // opening's lessons form a single branch (and in openings imported before branches).
  branch: string | null
  // Part of the course's quick start: open from the start, whatever its branch.
  quickStart?: boolean
  // Absent: a line (see LessonPart).
  part?: LessonPart
}

// DONE: completed · OPEN: can be studied (quick start, first of its branch, or the lesson before
// it in the branch is done, or not a line) · LOCKED: the lesson before it in the branch is not done yet.
export type LessonState = 'DONE' | 'OPEN' | 'LOCKED'

export interface TrackLesson extends LessonSummary {
  state: LessonState
  // An offer for who is starting out (welcomeLessonId): open, never suggested, never missing.
  optional?: boolean
}

export interface TrackBranch {
  part: LessonPart
  // Same as the branch of its lessons; null for the single branch of an opening without them, and
  // outside the lines.
  branch: string | null
  lessons: TrackLesson[]
}

// The trail of an opening as a two-level tree: branches in the order of their first lesson,
// lessons of a branch in order. The student picks the branch; `nextLessonId` is the one the
// interface suggests (the first lesson not done, walking the branches in order).
export interface LessonTrack {
  branches: TrackBranch[]
  nextLessonId: string | null
}

export interface OpeningSummary {
  id: string
  name: string
  slug: string
  // The course's promise in one sentence, whom it is for and what the student takes from it (see
  // CourseSheet); empty for a course nobody has written a sheet for.
  description: string | null
  audience: string | null
  outcomes: string[]
  // How often each branch's reply is played, by branch label; empty when nobody measured it.
  replies: BranchReplies
  styleTags: string[]
  // Shown in the catalog like an opening, but its lessons stay out of the reviews.
  isTutorial: boolean
  // The language the course is written in; the catalog shows the student's language first.
  language: Language
  // Slug of the family this opening is a path of, and which path; both null for an opening
  // without paths.
  family: string | null
  style: OpeningStyle | null
  lessons: LessonSummary[]
  // The family's paths, from the calmest to the sharpest; empty for an opening without paths.
  paths: OpeningPathSummary[]
  // The path the logged-in student chose in the family; null without a choice or a student.
  chosenStyle: OpeningStyle | null
  access: CourseAccessView
}

// Who can open the course's lessons (see canOpenLesson): a FREE course opens everything; a
// PAID one opens its free sample, and the rest only when `granted` (the logged-in student has
// the course: bought, redeemed a code or got it from an admin).
export interface CourseAuthor {
  name: string
  // A small picture, as a data: address: the page loads nothing from another site.
  photo: string | null
  bio: string | null
  links: string[]
}

// Who wrote a course and where the author sells it, outside the app. A house course has none.
export interface CourseOffer {
  author: CourseAuthor | null
  buyUrl: string | null
  priceText: string | null
}

export interface CourseAccessView {
  // A DRAFT only reaches who holds an access to it (see visibleTo in the API).
  status: CourseStatus
  mode: AccessMode
  freeLessonCount: number
  granted: boolean
}

// The catalog and the family slug show a family as one entry: name and slug are the family's,
// and the rest (id, style, lessons...) describes its active path, which is the chosen one or,
// without a choice, the first of `paths`.
export interface OpeningPathSummary {
  id: string
  name: string
  slug: string
  style: OpeningStyle
  lessons: LessonSummary[]
}

// The opening page: the summary plus the trail of its (active) path, with the logged-in
// student's progress; without a student nothing is done.
export interface OpeningDetail extends OpeningSummary {
  track: LessonTrack
  // The plans of the lessons the logged-in student completed, in lesson order; empty for a
  // visitor, a student who completed none, or lessons without a plan.
  notes: LessonNote[]
  // The board of the course's pawns; without a student every pawn is at home. Null for a tutorial.
  notebook: Notebook | null
  // The same line GET /openings/covers gives, and the only way to a draft's.
  cover: OpeningCover | null
  offer: CourseOffer | null
  // What the house itself charges today; null when this reader cannot buy it here.
  price: PriceNow | null
  // How long one of its lessons takes, on average (see minutesPerLesson).
  minutesPerLesson: number | null
}

// A completed lesson's plan (see lessonPlanOf) and the position where it applies: the end of the
// line the lesson teaches.
export interface LessonNote {
  lessonId: string
  plan: string
  fen: string
}

export interface OpeningChoice {
  family: string
  style: OpeningStyle
}

// A move of the main line that draws a course's cover.
export interface CoverMoveSummary {
  id: string
  san: string
  fen: string
  parentId: string | null
  isOpponentResponse: boolean
}

// What a visitor may see of a course before entering, from which the shelf draws the cover
// position: the line of the course's sheet or, without one, the main line of its first lesson's
// theory (the first reply at every node). Public, so a paid course without a free sample only has
// the sheet's.
export interface OpeningCover {
  openingId: string
  initialFen: string | null
  // The line comes from the sheet: its last position is the cover.
  chosen: boolean
  // The first lesson's branch ("2...Cf6"): a cover that was not chosen stops right before it.
  branch: string | null
  moves: CoverMoveSummary[]
}

// What the secret link of a draft opens.
export interface CoursePreview {
  course: string
  status: CourseStatus
  // The draft, as its own page shows it; null once the course is published and has a page of its own.
  book: OpeningDetail | null
}
