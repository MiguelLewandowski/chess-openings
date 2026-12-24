// How long a lesson takes, from what is in it: nobody timed the students yet, so it is an estimate
// the page calls "about". What is read once at a book's pace, every move of the demonstration and
// of the practice, and a minute to settle in. Checked against the beginner trail, whose minutes
// were set by hand: 3 for a lesson of the tutorials.
const WORDS_PER_MINUTE = 200
const SECONDS_PER_MOVE = 6
const SETTLING_MINUTES = 1

export interface LessonLoad {
  // The comments along the main lines and the cards.
  words: number
  moves: number
  lessons: number
}

/** The minutes of one lesson of the course, on average. Null for a course without lessons. */
export function minutesPerLesson({ words, moves, lessons }: LessonLoad): number | null {
  if (lessons === 0) return null
  return Math.ceil(SETTLING_MINUTES + (words / WORDS_PER_MINUTE + (moves * SECONDS_PER_MOVE) / 60) / lessons)
}
