import type { PieceColor } from '../services/IGameHistorySource'
import { BAND_DEPTH, type RatingBand } from './RatingBand'
import { buildRepertoire, type OwnMove, type RepertoireLesson } from './Repertoire'
import { readRepertoire, readyOpponents, type PositionFrequency } from './RepertoireGap'

// Out of the next OPPONENTS, how many find the student with an answer to each of their first moves
// (BAND_DEPTH of the band).
export interface CourseReadiness {
  now: number
  withCourse: number
}

// What a course would add to a repertoire, one side at a time. Who has nothing yet leaves out
// `lessons` and `own`. The course comes in as one started today: its moves replace the ones chosen before.
export function readinessWithCourse({ color, band, frequencies, course, lessons = [], own = [] }: {
  color: PieceColor
  band: RatingBand
  frequencies: ReadonlyMap<string, PositionFrequency>
  course: readonly Omit<RepertoireLesson, 'startedAt'>[]
  lessons?: readonly RepertoireLesson[]
  own?: readonly OwnMove[]
}): CourseReadiness {
  const startedLast = new Date(8.64e15)
  const count = (all: readonly RepertoireLesson[]) => readyOpponents(readRepertoire({ color, depth: BAND_DEPTH[band], frequencies, answers: buildRepertoire(all, own) }).ready)
  return { now: count(lessons), withCourse: count([...lessons, ...course.map((lesson) => ({ ...lesson, startedAt: startedLast }))]) }
}
