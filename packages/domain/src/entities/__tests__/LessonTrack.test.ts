import { describe, it, expect } from 'vitest'
import { courseLength, lessonTrack, nextLessonAfter, welcomeLessonId } from '../LessonTrack'

const lesson = (id: string, order: number, branch: string | null) => ({ id, title: `Lição ${id}`, order, branch })

// Lessons ordered by frequency, as the draft writes them: the branches interleave.
const BISHOP = [
  lesson('bc5', 1, '2...Bc5'),
  lesson('cf6-a', 2, '2...Cf6'),
  lesson('cc6-a', 3, '2...Cc6'),
  lesson('cf6-b', 4, '2...Cf6'),
  lesson('cf6-trap', 5, '2...Cf6'),
  lesson('cc6-b', 6, '2...Cc6'),
]

// The same course with its first four lessons as the quick start.
const QUICK = BISHOP.map((l) => ({ ...l, quickStart: l.order <= 4 }))

// A course written as one story: the quick start, then lessons that lean on the ones before them.
const STORY = ['2...Cf6', '2...Bc5', '2...Cc6', '2...Cf6', '2...Cf6', '2...d6', '2...Df6', '2...Cc6', '2...Cc6', '2...Cc6', '2...Cf6', '2...d6'].map((branch, i) => ({
  ...lesson(`s${i + 1}`, i + 1, branch),
  quickStart: i < 4,
}))

const shape = (track: ReturnType<typeof lessonTrack>) =>
  track.branches.map((b) => [b.branch, b.lessons.map((l) => `${l.id}:${l.state}`)])

describe('lessonTrack', () => {
  it('should group the lessons by branch, in the order of the first lesson of each branch', () => {
    const track = lessonTrack([...BISHOP].reverse(), [])
    expect(track.branches.map((b) => [b.branch, b.lessons.map((l) => l.id)])).toEqual([
      ['2...Bc5', ['bc5']],
      ['2...Cf6', ['cf6-a', 'cf6-b', 'cf6-trap']],
      ['2...Cc6', ['cc6-a', 'cc6-b']],
    ])
  })

  it('should open the first lesson of every branch and lock the rest, suggesting the first branch', () => {
    const track = lessonTrack(BISHOP, [])
    expect(shape(track)).toEqual([
      ['2...Bc5', ['bc5:OPEN']],
      ['2...Cf6', ['cf6-a:OPEN', 'cf6-b:LOCKED', 'cf6-trap:LOCKED']],
      ['2...Cc6', ['cc6-a:OPEN', 'cc6-b:LOCKED']],
    ])
    expect(track.nextLessonId).toBe('bc5')
  })

  it('should unlock the next lesson of a branch once the previous one is done', () => {
    const track = lessonTrack(BISHOP, ['cf6-a'])
    expect(shape(track)[1]).toEqual(['2...Cf6', ['cf6-a:DONE', 'cf6-b:OPEN', 'cf6-trap:LOCKED']])
    expect(track.nextLessonId).toBe('bc5')
  })

  it('should suggest the next lesson walking the branches in order', () => {
    expect(lessonTrack(BISHOP, ['bc5']).nextLessonId).toBe('cf6-a')
    expect(lessonTrack(BISHOP, ['bc5', 'cf6-a']).nextLessonId).toBe('cf6-b')
    expect(lessonTrack(BISHOP, ['cc6-a']).nextLessonId).toBe('bc5')
    expect(lessonTrack(BISHOP, BISHOP.map((l) => l.id)).nextLessonId).toBeNull()
  })

  it('should keep a lesson open when the one before it is done, even if an earlier one is not', () => {
    const track = lessonTrack(BISHOP, ['cf6-b'])
    expect(shape(track)[1]).toEqual(['2...Cf6', ['cf6-a:OPEN', 'cf6-b:DONE', 'cf6-trap:OPEN']])
  })

  it('should open the whole quick start, and suggest it in the course order', () => {
    const track = lessonTrack(QUICK, [])
    expect(shape(track)[1]).toEqual(['2...Cf6', ['cf6-a:OPEN', 'cf6-b:OPEN', 'cf6-trap:LOCKED']])
    expect(shape(track)[2]).toEqual(['2...Cc6', ['cc6-a:OPEN', 'cc6-b:LOCKED']])
    expect(lessonTrack(QUICK, ['bc5', 'cf6-a']).nextLessonId).toBe('cc6-a')
    expect(lessonTrack(QUICK, ['bc5', 'cf6-a', 'cc6-a', 'cf6-b']).nextLessonId).toBe('cf6-trap')
  })

  it('should go on in the course order after the quick start, always to an open lesson', () => {
    const done: string[] = []
    for (const { id } of STORY) {
      const track = lessonTrack(STORY, done)
      expect(track.nextLessonId).toBe(id)
      expect(track.branches.flatMap((b) => b.lessons).find((l) => l.id === id)?.state).toBe('OPEN')
      done.push(id)
    }
    expect(lessonTrack(STORY, done).nextLessonId).toBeNull()
  })

  it('should make a single sequential branch of lessons without a branch, as the trail was before', () => {
    const track = lessonTrack([lesson('b', 2, null), lesson('a', 1, null), lesson('c', 3, null)], ['a'])
    expect(shape(track)).toEqual([[null, ['a:DONE', 'b:OPEN', 'c:LOCKED']]])
    expect(track.nextLessonId).toBe('b')
  })

  it('should return no branches for an opening without lessons', () => {
    expect(lessonTrack([], [])).toEqual({ branches: [], nextLessonId: null })
  })
})

describe('nextLessonAfter (the end of a lesson leads to the one after it, never back)', () => {
  it('goes through the quick start before following a branch', () => {
    expect(nextLessonAfter(QUICK, 'cf6-a')?.id).toBe('cc6-a')
    expect(nextLessonAfter(QUICK, 'cf6-b')?.id).toBe('cf6-trap')
  })

  it('follows the course order to its end when the course is one story', () => {
    STORY.slice(0, -1).forEach(({ id }, i) => expect(nextLessonAfter(STORY, id)?.id).toBe(STORY[i + 1].id))
    expect(nextLessonAfter(STORY, 's12')).toBeUndefined()
  })

  const lessons = [
    lesson('a1', 1, '2...Cf6'),
    lesson('b1', 2, '2...Bc5'),
    lesson('a2', 3, '2...Cf6'),
    lesson('b2', 4, '2...Bc5'),
  ]
  const course = Array.from({ length: 10 }, (_, i) => lesson(`l${i + 1}`, i + 1, null))

  it('leads from lesson 7 to lesson 8 even with lesson 3 still pending', () => {
    // The course's "continue" would be lesson 3; the end of lesson 7 never goes back to it.
    expect(lessonTrack(course, ['l1', 'l2', 'l7']).nextLessonId).toBe('l3')
    expect(nextLessonAfter(course, 'l7')?.id).toBe('l8')
  })

  it('leads from lesson 5 to lesson 6 with only lessons 1 and 2 done', () => {
    expect(nextLessonAfter(course, 'l5')?.id).toBe('l6')
  })

  it('has no next lesson after the last one of the course', () => {
    expect(nextLessonAfter(course, 'l10')).toBeUndefined()
  })

  it('skips lessons of other branches and returns the next one of the same branch', () => {
    expect(nextLessonAfter(lessons, 'a1')?.id).toBe('a2')
    expect(nextLessonAfter(lessons, 'b1')?.id).toBe('b2')
  })

  it('goes on to the next lesson of the course once the branch is over, and to none after the last one', () => {
    expect(nextLessonAfter(lessons, 'a2')?.id).toBe('b2')
    expect(nextLessonAfter(lessons, 'b2')).toBeUndefined()
  })

  // The London System as imported: 15 lessons, branches interleaved by frequency.
  it('walks the London System: 3 to 5 in its branch, 4 to 5 and 9 to 10 when the branch ends, 15 to the end', () => {
    const branches = ['1...d5', '1...d5', '1...d5', '1...e6', '1...d5', '1...d5', '1...d5', '1...d5', '1...e5', '1...d5', '1...d5', '1...d5', '1...d5', '1...Cf6', '1...Cf6']
    const london = branches.map((branch, i) => lesson(`ld${i + 1}`, i + 1, branch))
    expect(nextLessonAfter(london, 'ld3')?.id).toBe('ld5')
    expect(nextLessonAfter(london, 'ld4')?.id).toBe('ld5')
    expect(nextLessonAfter(london, 'ld9')?.id).toBe('ld10')
    expect(nextLessonAfter(london, 'ld13')?.id).toBe('ld14')
    expect(nextLessonAfter(london, 'ld15')).toBeUndefined()
  })

  it('follows the lesson order, not the array order', () => {
    const shuffled = [lessons[2], lessons[0], lessons[3], lessons[1]]
    expect(nextLessonAfter(shuffled, 'a1')?.id).toBe('a2')
  })

  it('has none for a lesson that is not in the list', () => {
    expect(nextLessonAfter(lessons, 'missing')).toBeUndefined()
  })
})

describe('a course in parts', () => {
  // What an opening is (a, b), the lines (two branches), and what comes after them.
  const PARTS = [
    { ...lesson('a', 1, null), part: 'START' as const },
    { ...lesson('b', 2, null), part: 'START' as const },
    { ...lesson('bc5', 3, '2...Bc5'), part: 'LINES' as const },
    { ...lesson('cf6-a', 4, '2...Cf6'), part: 'LINES' as const },
    { ...lesson('cf6-b', 5, '2...Cf6'), part: 'LINES' as const },
    { ...lesson('plan', 6, null), part: 'MIDDLEGAME' as const },
    { ...lesson('end', 7, null), part: 'ENDGAMES' as const },
    { ...lesson('game', 8, null), part: 'GAMES' as const },
  ]
  const next = (done: string[], lessons: Parameters<typeof lessonTrack>[0] = PARTS) => lessonTrack(lessons, done).nextLessonId

  it('should lock only a line, and only behind a line', () => {
    const track = lessonTrack(PARTS, [])
    expect(track.branches.map((b) => b.part)).toEqual(['START', 'LINES', 'LINES', 'MIDDLEGAME', 'ENDGAMES', 'GAMES'])
    expect(track.branches.flatMap((b) => b.lessons).filter((l) => l.state === 'LOCKED').map((l) => l.id)).toEqual(['cf6-b'])
  })

  it('should not make a line without a branch wait for a lesson of another part', () => {
    const single = PARTS.map((l) => ({ ...l, branch: null }))
    expect(lessonTrack(single, []).branches.flatMap((b) => b.lessons).find((l) => l.id === 'bc5')?.state).toBe('OPEN')
  })

  it('should only offer what an opening is, and suggest what this one wants first', () => {
    const quick = PARTS.map((l) => ({ ...l, quickStart: l.id === 'bc5' }))
    expect(next([], quick)).toBe('b')
    expect(next(['a'], quick)).toBe('b')
    expect(next(['b'], quick)).toBe('bc5')
    expect(next(['a', 'b'], quick)).toBe('bc5')
    expect(next(['bc5'])).toBe('cf6-a')
    expect(next(PARTS.slice(1).map((l) => l.id))).toBeNull()
  })

  it('should not count what an opening is against who is already past it', () => {
    // The welcome counts only for who played it.
    expect(courseLength(PARTS, [])).toBe(7)
    expect(courseLength(PARTS, ['a'])).toBe(8)
    // Skipped, or added to the course later.
    expect(courseLength(PARTS, ['bc5'])).toBe(6)
    expect(courseLength(PARTS, ['b', 'bc5'])).toBe(7)
    expect(courseLength(PARTS, PARTS.slice(2).map((l) => l.id))).toBe(6)
    expect(courseLength(PARTS, PARTS.map((l) => l.id))).toBe(8)
  })

  it('should mark the welcome alone as optional, and keep it open', () => {
    const lessons = lessonTrack(PARTS, []).branches.flatMap((b) => b.lessons)
    expect(lessons.filter((l) => l.optional).map((l) => `${l.id}:${l.state}`)).toEqual(['a:OPEN'])
  })

  it('should have no welcome in a course that starts at its lines, or whose only start is its own idea', () => {
    expect(welcomeLessonId(BISHOP)).toBeNull()
    expect(welcomeLessonId(PARTS.slice(1))).toBeNull()
    expect(next([], PARTS.slice(1))).toBe('b')
  })

  it('should go from one part to the next in the course order', () => {
    expect(PARTS.map((l) => nextLessonAfter(PARTS, l.id)?.id)).toEqual(['b', 'bc5', 'cf6-a', 'cf6-b', 'plan', 'end', 'game', undefined])
  })
})
