import { isInternalAccount } from './ProductEvent'

// What the author of a course gets each month. Never who: only how many.
export interface CourseMonth {
  sales: number
  // Of those sales, the ones refunded since.
  refunds: number
  redemptions: number
  // null in all of these: from 1 to 4 people, too few to tell without pointing at someone.
  students: number | null
  lessonsDone: number | null
  // In the order of the course. Who opened the lesson and did not play it to the end stopped there.
  lessons: { title: string; started: number | null; completed: number | null }[]
}

export const SMALLEST_GROUP = 5

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/
export const isMonth = (value: string): boolean => MONTH.test(value)

// The month on the Brasília calendar, end not included.
export function monthRange(month: string): { from: Date; to: Date } {
  const [year, number] = month.split('-').map(Number)
  const midnight = (monthIndex: number) => new Date(Date.UTC(year, monthIndex, 1, 3))
  return { from: midnight(number - 1), to: midnight(number) }
}

export interface CourseMonthInput {
  sales: number
  refunds: number
  redemptions: number
  lessons: { id: string; title: string }[]
  accounts: { id: string; email: string; role: string }[]
  excludedEmails?: readonly string[]
  // Lessons opened, and main lines played to the end, in the month.
  starts: { userId: string; lessonId: string }[]
  practices: { userId: string; lessonId: string }[]
}

const unlessFew = (people: number, value = people): number | null => (people > 0 && people < SMALLEST_GROUP ? null : value)

export function courseMonth({ lessons, accounts, excludedEmails, starts, practices, ...counts }: CourseMonthInput): CourseMonth {
  const students = new Set(accounts.filter((account) => !isInternalAccount(account, excludedEmails)).map((account) => account.id))
  const peopleIn = (rows: { userId: string; lessonId: string }[], lessonId: string) =>
    new Set(rows.filter((row) => row.lessonId === lessonId && students.has(row.userId)).map((row) => row.userId))

  const active = new Set<string>()
  let done = 0
  const perLesson = lessons.map(({ id, title }) => {
    const completed = peopleIn(practices, id)
    // A practice counts as a start: the event of opening the lesson may have been lost.
    const started = new Set([...peopleIn(starts, id), ...completed])
    started.forEach((userId) => active.add(userId))
    done += completed.size
    return { title, started: unlessFew(started.size), completed: unlessFew(started.size, completed.size) }
  })
  return { ...counts, students: unlessFew(active.size), lessonsDone: unlessFew(active.size, done), lessons: perLesson }
}
