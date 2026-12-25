import { isMonth, metricsDay, type CourseMonth } from '@chess-openings/domain'
import { csv, type CsvValue } from './csv'

// The month the page is about: the one in the address, never a future one.
export function reportMonth(asked: string | undefined, now: Date): string {
  const current = metricsDay(now).slice(0, 7)
  return asked && isMonth(asked) && asked <= current ? asked : current
}

export function shiftMonth(month: string, by: number): string {
  const [year, number] = month.split('-').map(Number)
  return new Date(Date.UTC(year, number - 1 + by, 1)).toISOString().slice(0, 7)
}

// Who opened the lesson and did not get to its end; null when the group is too small to tell.
export const stopped = ({ started, completed }: CourseMonth['lessons'][number]): number | null =>
  started === null || completed === null ? null : started - completed

export interface CourseMonthLabels {
  course: string
  month: string
  sales: string
  refunds: string
  kept: string
  viewers: string
  buyers: string
  redemptions: string
  students: string
  lessonsDone: string
  lesson: string
  started: string
  completed: string
  stopped: string
  few: string
}

// The same numbers of the page, for a spreadsheet. The mark at the start tells Excel the text is
// UTF-8, and the semicolon is what it splits columns by in Portuguese and Spanish.
export function courseMonthCsv(report: CourseMonth & { name: string }, month: string, labels: CourseMonthLabels): string {
  const shown = (value: number | null): CsvValue => value ?? labels.few
  return (
    '\uFEFF' +
    csv(
      [
        [labels.course, report.name],
        [labels.month, month],
        [labels.sales, report.sales],
        [labels.refunds, report.refunds],
        [labels.kept, report.kept],
        [labels.viewers, shown(report.viewers)],
        [labels.buyers, shown(report.buyers)],
        [labels.redemptions, report.redemptions],
        [labels.students, shown(report.students)],
        [labels.lessonsDone, shown(report.lessonsDone)],
        [],
        [labels.lesson, labels.started, labels.completed, labels.stopped],
        ...report.lessons.map((lesson) => [lesson.title, shown(lesson.started), shown(lesson.completed), shown(stopped(lesson))]),
      ],
      ';',
    )
  )
}
