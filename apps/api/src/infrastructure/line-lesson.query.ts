import type { Prisma } from '@prisma/client'

// isPlayedOnce (domain) as a filter: the lessons it is false for, the lines of an opening.
export const LINE_LESSON = { part: 'LINES', opening: { isTutorial: false } } as const satisfies Prisma.LessonWhereInput
