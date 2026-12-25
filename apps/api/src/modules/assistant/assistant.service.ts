import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'
import {
  AskCreatorAssistant,
  assistantIsOn,
  assistantMonth,
  courseKeyOf,
  mainLine,
  sideToMove,
  type AssistantAnswer,
  type AssistantPreview,
  type Side,
} from '@chess-openings/domain'
import { AnswerCheckerService } from '../../infrastructure/assistant/answer-checker.service'
import { ClaudeAssistantService } from '../../infrastructure/assistant/claude-assistant.service'
import { PositionReaderService } from '../../infrastructure/assistant/position-reader.service'
import { ChessWrapper } from '../../infrastructure/chess'
import { assertCanOpenLesson, type LessonReader } from '../../infrastructure/lesson-access.query'
import { PrismaService } from '../../infrastructure/prisma.service'
import { PrismaAssistantUsageRepository } from '../../infrastructure/repositories/prisma-assistant-usage.repository'
import { PrismaLessonMaterialRepository } from '../../infrastructure/repositories/prisma-lesson-material.repository'
import type { AskAssistantDto } from './dto/ask-assistant.dto'

export type AssistantReply = { type: 'limit'; text: string } | { type: 'answer'; answer: AssistantAnswer }

const OPENING = {
  select: {
    name: true, slug: true, family: true, language: true, status: true, accessMode: true, freeLessonCount: true,
    lessons: { where: { retiredAt: null }, select: { id: true, order: true } },
  },
} as const

@Injectable()
export class AssistantService {
  private readonly askAssistant: AskCreatorAssistant

  constructor(
    private readonly prisma: PrismaService,
    private readonly usage: PrismaAssistantUsageRepository,
    reader: PositionReaderService,
    writer: ClaudeAssistantService,
    checker: AnswerCheckerService,
    material: PrismaLessonMaterialRepository,
  ) {
    this.askAssistant = new AskCreatorAssistant({ reader, writer, checker, material, usage })
  }

  // Whether the lesson shows the field.
  async isAvailable(lessonId: string, reader: LessonReader): Promise<boolean> {
    const lesson = await this.prisma.lesson.findUnique({ where: { id: lessonId, retiredAt: null }, select: { opening: OPENING } })
    if (!lesson) throw new NotFoundException(`Lesson '${lessonId}' not found.`)
    await assertCanOpenLesson(this.prisma, lessonId, lesson.opening, reader)
    const course = courseKeyOf(lesson.opening)
    const settings = await this.usage.settings(course)
    return settings !== null && settings.enabled && assistantIsOn(settings, await this.usage.spentInMonth(course, assistantMonth(new Date())))
  }

  async ask({ exerciseId, moves, question, language, quick }: AskAssistantDto, reader: LessonReader, onPreview: (preview: AssistantPreview) => void): Promise<AssistantReply> {
    const exercise = await this.prisma.exercise.findUnique({
      where: { id: exerciseId, retiredAt: null, lesson: { retiredAt: null } },
      select: { initialFen: true, moves: { select: { id: true, parentId: true, isOpponentResponse: true }, orderBy: { id: 'asc' } }, lesson: { select: { id: true, opening: OPENING } } },
    })
    if (!exercise) throw new NotFoundException(`Exercise '${exerciseId}' not found.`)
    const { id: lessonId, opening } = exercise.lesson
    await assertCanOpenLesson(this.prisma, lessonId, opening, reader)
    const course = courseKeyOf(opening)
    const offer = await this.prisma.courseOffer.findUnique({ where: { course }, select: { authorName: true } })

    const result = await this.askAssistant.execute(
      {
        studentId: reader.userId,
        course,
        lessonId,
        startFen: exercise.initialFen,
        moves,
        question,
        student: studentSide(exercise),
        language,
        teacherNames: offer?.authorName ? [offer.authorName] : [],
        quick: quick ? { ...quick, mate: null } : null,
      },
      onPreview,
    )
    if (result.status === 'off') throw new NotFoundException('This course has no assistant now.')
    if (result.status === 'bad_position') throw new BadRequestException('The moves are not possible from the first position of the exercise.')
    return result.status === 'limit' ? { type: 'limit', text: result.text } : { type: 'answer', answer: result.answer }
  }
}

function studentSide({ initialFen, moves }: { initialFen: string | null; moves: { id: string; parentId: string | null; isOpponentResponse: boolean }[] }): Side {
  const first = sideToMove(initialFen ?? ChessWrapper.STARTING_FEN)
  if (!mainLine(moves)[0]?.isOpponentResponse) return first
  return first === 'w' ? 'b' : 'w'
}
