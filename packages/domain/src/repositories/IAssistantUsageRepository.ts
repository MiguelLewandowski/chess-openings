import type { AssistantOrigin, AssistantSettings } from '../entities/CourseAssistant'

// What stays of a question, for the teacher's report. There is no student in it, and no hour: with
// few students, the hour would tell who asked.
export interface AskedQuestion {
  course: string
  lessonId: string
  day: string
  fen: string
  question: string
  // refused: not about chess, or an order. It never reaches the report.
  origin: AssistantOrigin | 'refused'
  excerptIds: string[]
  barredRules: string[]
  durationMs: number
  costMicros: number
}

export type QuestionAllowance = 'allowed' | 'day_limit' | 'month_limit'

export interface IAssistantUsageRepository {
  // Null: the course never had an assistant.
  settings(course: string): Promise<AssistantSettings | null>
  // Millionths of a dollar spent by the course in the month ("2026-12").
  spentInMonth(course: string, month: string): Promise<number>
  // Counts the question before the model is called; two at once never pass the limit together.
  consume(studentId: string, day: string, limits: { perDay: number; perMonth: number }): Promise<QuestionAllowance>
  record(question: AskedQuestion): Promise<void>
}
