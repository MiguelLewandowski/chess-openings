import { Body, Controller, Get, HttpCode, Param, Post, Request, Res, UseGuards } from '@nestjs/common'
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger'
import { Throttle } from '@nestjs/throttler'
import type { Response } from 'express'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { AssistantKeyGuard } from './assistant-key.guard'
import { AssistantService } from './assistant.service'
import { AskAssistantDto } from './dto/ask-assistant.dto'

interface AuthenticatedRequest {
  user: { userId: string; role: string }
}

@ApiTags('course assistant')
@ApiBearerAuth()
@Controller('assistant')
@UseGuards(AssistantKeyGuard, JwtAuthGuard)
export class AssistantController {
  constructor(private readonly assistant: AssistantService) {}

  @Get('lessons/:lessonId')
  @ApiOperation({ summary: 'Whether the lesson offers the course assistant now' })
  @ApiResponse({ status: 200, description: '{ available }: off for the course, or past its monthly ceiling, is false.' })
  @ApiResponse({ status: 404, description: 'No such lesson, or no assistant in this environment.' })
  async availability(@Param('lessonId') lessonId: string, @Request() req: AuthenticatedRequest): Promise<{ available: boolean }> {
    return { available: await this.assistant.isAvailable(lessonId, req.user) }
  }

  // Each question costs money: the limits of the day and of the month are in the use case.
  @Post('ask')
  @HttpCode(200)
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @ApiOperation({
    summary: 'Ask about the position on the board',
    description: 'Answers one JSON per line: { type: "preview" } with what the engine knows, at once, and then { type: "answer" }. Past the limit of questions, a single { type: "limit" }.',
  })
  @ApiResponse({ status: 200, description: 'application/x-ndjson' })
  @ApiResponse({ status: 400, description: 'Invalid question, or moves that are not possible.' })
  @ApiResponse({ status: 403, description: 'COURSE_LOCKED: a lesson the student has not unlocked.' })
  @ApiResponse({ status: 404, description: 'No such exercise, or the course has no assistant now.' })
  async ask(@Body() dto: AskAssistantDto, @Request() req: AuthenticatedRequest, @Res() res: Response): Promise<void> {
    const send = (line: object) => {
      if (!res.headersSent) res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8')
      res.write(`${JSON.stringify(line)}\n`)
    }
    try {
      send(await this.assistant.ask(dto, req.user, (preview) => send({ type: 'preview', ...preview })))
    } catch (error) {
      // Before the first line it is an ordinary error, with its status.
      if (!res.headersSent) throw error
      send({ type: 'error' })
    }
    res.end()
  }
}
