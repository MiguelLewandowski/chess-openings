// The title of the end of a lesson, from the line played from memory. A mistake or a hint of the
// piece costs one point, a move shown costs two (see PRACTICE_PENALTY), and the grade is 5 less the
// points (see reviewQuality, stricter in a line of up to two moves):
//
//   no point ............................ from memory
//   up to two points, no move shown ..... remembered
//   three or more, or a move shown ...... almost
//   the rules, unless almost ............ lesson done: nothing to remember yet
//
// The pawn asks here too (see walkPawn), so the title never says the line was remembered while the
// pawn stands still.
export type LessonVerdict = 'fromMemory' | 'remembered' | 'almost' | 'lessonDone'

export interface GradedRun {
  // SM-2 grade of the run, 0 to 5.
  quality: number
  revealedMoves: number
}

export function lessonVerdict({ quality, revealedMoves }: GradedRun, { isTutorial = false } = {}): LessonVerdict {
  if (quality < 3 || revealedMoves > 0) return 'almost'
  if (isTutorial) return 'lessonDone'
  return quality === 5 ? 'fromMemory' : 'remembered'
}
