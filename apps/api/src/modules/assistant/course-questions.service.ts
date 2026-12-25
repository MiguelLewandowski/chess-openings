import { Injectable, NotFoundException } from '@nestjs/common'
import { ASSISTANT_DEFAULT_CEILING_CENTS, assistantMonth, boardKey, MICROS_PER_CENT } from '@chess-openings/domain'
import { getAnthropicApiKey } from '../../common/env'
import { PrismaService } from '../../infrastructure/prisma.service'
import { PrismaAssistantUsageRepository } from '../../infrastructure/repositories/prisma-assistant-usage.repository'
import { courseWhere } from '../../infrastructure/repositories/prisma-course-access.repository'
import type { AskedPositionDto, AssistantSettingsDto, CourseQuestionsDto } from './dto/admin-assistant.dto'

const POSITIONS = 5
const QUESTIONS_OF_A_POSITION = 3
const WITHOUT_LECTURE = 20
// The model did not answer: it says nothing about what the classes cover.
const FAILED = ['no_answer', 'broken']

// What the students asked, for the author of the course, and the course's own switch. Nobody's
// name is here because none was ever stored.
@Injectable()
export class CourseQuestionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly usage: PrismaAssistantUsageRepository,
  ) {}

  async month(course: string, month: string): Promise<CourseQuestionsDto> {
    await this.assertCourse(course)
    const [settings, spent, asked, firstMove] = await Promise.all([
      this.usage.settings(course),
      this.usage.spentInMonth(course, month),
      this.prisma.assistantQuestion.findMany({
        where: { course, day: { startsWith: month }, origin: { not: 'refused' } },
        orderBy: { day: 'desc' },
        select: { fen: true, question: true, excerptIds: true, barredRules: true },
      }),
      this.prisma.move.findFirst({
        where: { parentId: null, exercise: { type: 'PRACTICE', initialFen: null, retiredAt: null, lesson: { retiredAt: null, opening: courseWhere(course) } } },
        select: { isOpponentResponse: true },
      }),
    ])
    const withoutLecture = asked.filter(({ excerptIds, barredRules }) => excerptIds.length === 0 && !barredRules.some((rule) => FAILED.includes(rule))).map(({ question }) => question)
    return {
      enabled: settings?.enabled ?? false,
      ceilingCents: settings?.ceilingCents ?? ASSISTANT_DEFAULT_CEILING_CENTS,
      hasKey: getAnthropicApiKey() !== null,
      spentCents: Math.ceil(spent / MICROS_PER_CENT),
      asked: asked.length,
      side: firstMove?.isOpponentResponse ? 'black' : 'white',
      positions: mostAsked(asked),
      withoutLecture: unique(withoutLecture).slice(0, WITHOUT_LECTURE),
    }
  }

  async setSettings(course: string, { enabled, ceilingCents }: AssistantSettingsDto): Promise<CourseQuestionsDto> {
    await this.assertCourse(course)
    await this.prisma.courseAssistant.upsert({ where: { course }, create: { course, enabled, ceilingCents }, update: { enabled, ceilingCents } })
    return this.month(course, assistantMonth(new Date()))
  }

  private async assertCourse(course: string): Promise<void> {
    if ((await this.prisma.opening.count({ where: courseWhere(course) })) === 0) {
      throw new NotFoundException({ code: 'COURSE_NOT_FOUND', message: `O curso '${course}' não existe.` })
    }
  }
}

// The same question written twice is one item.
function unique(questions: string[]): string[] {
  return [...new Map(questions.map((question) => [question.trim().toLowerCase(), question])).values()]
}

// The same board reached by another order of moves is the same position.
function mostAsked(asked: { fen: string; question: string }[]): AskedPositionDto[] {
  const boards = new Map<string, { fen: string; questions: string[] }>()
  for (const { fen, question } of asked) {
    const board = boards.get(boardKey(fen))
    if (board) board.questions.push(question)
    else boards.set(boardKey(fen), { fen, questions: [question] })
  }
  return [...boards.values()]
    .sort((a, b) => b.questions.length - a.questions.length)
    .slice(0, POSITIONS)
    .map(({ fen, questions }) => ({ fen, count: questions.length, questions: unique(questions).slice(0, QUESTIONS_OF_A_POSITION) }))
}
