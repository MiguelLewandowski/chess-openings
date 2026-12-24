import { Controller, Post, Get, Patch, Param, Body, Query, UseGuards, Request, HttpCode } from '@nestjs/common'
import { Throttle } from '@nestjs/throttler'
import { ApiTags, ApiOperation, ApiParam, ApiResponse, ApiBearerAuth } from '@nestjs/swagger'
import { ProgressService } from './progress.service'
import { CompleteExerciseDto, DailyGoalDto, ExerciseCompletionDto, FinishPomodoroDto } from './dto/complete-exercise.dto'
import { DueReviewDto, ReviewDeckDto } from './dto/due-review.dto'
import { ShellSummaryDto, UserProfileDto } from './dto/user-profile.dto'
import { NotebookDto, StudyDayReportDto } from './dto/notebook.dto'
import { StudentRecordDto } from './dto/student-record.dto'
import { ProfileQueryDto } from './dto/profile-query.dto'
import { MissedMoveEntryDto, MissedMovesQueryDto } from './dto/missed-move.dto'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'

interface AuthenticatedRequest extends Request {
  user: { userId: string; email: string; role: string }
}

@ApiTags('progress')
@Controller('progress')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class ProgressController {
  constructor(private readonly progressService: ProgressService) {}

  // Declared before ':exerciseId' routes so the static paths win.
  @Get('today')
  @ApiOperation({ summary: 'What the menu shows on every page', description: 'The day (XP against the daily goal, streak and its days off), the level and how many cards are due. Never reads the catalog: cheap enough for every page.' })
  @ApiResponse({ status: 200, description: 'Shell summary.', type: ShellSummaryDto })
  @ApiResponse({ status: 401, description: 'Unauthorized.' })
  today(@Request() req: AuthenticatedRequest) {
    return this.progressService.findShell(req.user.userId)
  }

  @Patch('daily-goal')
  @HttpCode(200)
  @ApiOperation({ summary: 'Choose the daily goal', description: 'One of 10, 20, 30 or 50 XP a day. Returns the updated day summary.' })
  @ApiResponse({ status: 200, description: 'Goal saved.' })
  @ApiResponse({ status: 400, description: 'Not one of the offered goals.' })
  @ApiResponse({ status: 401, description: 'Unauthorized.' })
  dailyGoal(@Body() dto: DailyGoalDto, @Request() req: AuthenticatedRequest) {
    return this.progressService.chooseDailyGoal(req.user.userId, dto.goal)
  }

  @Post('pomodoro')
  @HttpCode(200)
  // A focus lasts 15 minutes at least: more than a few claims a minute is a script, not a student.
  @Throttle({ default: { ttl: 60_000, limit: 6 } })
  @ApiOperation({
    summary: 'Finish a focus block (pomodoro)',
    description: 'Pays a small XP bonus when the block lasted at least 15 minutes, is over and had an exercise finished in it. Otherwise counted is false with the reason.',
  })
  @ApiResponse({ status: 200, description: 'Outcome of the block.' })
  @ApiResponse({ status: 400, description: 'Invalid dates.' })
  @ApiResponse({ status: 401, description: 'Unauthorized.' })
  pomodoro(@Body() dto: FinishPomodoroDto, @Request() req: AuthenticatedRequest) {
    return this.progressService.finishPomodoro(req.user.userId, new Date(dto.startedAt), new Date(dto.endedAt))
  }

  @Post(':exerciseId')
  @ApiOperation({
    summary: 'Record exercise completion',
    description:
      'Scores the practice run (mistakes and hints), updates the SM-2 state and adds the XP it earned. With an attemptId, a resend of the same run returns the first answer and changes nothing, except that the deviations in shown are added to the ones the run already has.',
  })
  @ApiParam({ name: 'exerciseId', description: 'Exercise CUID identifier' })
  @ApiResponse({ status: 201, description: 'Progress recorded.', type: ExerciseCompletionDto })
  @ApiResponse({ status: 401, description: 'Unauthorized.' })
  @ApiResponse({ status: 403, description: 'The exercise is in a paid course the student cannot open (COURSE_LOCKED).' })
  @ApiResponse({ status: 409, description: 'The attemptId was already used for another exercise.' })
  complete(
    @Param('exerciseId') exerciseId: string,
    @Body() dto: CompleteExerciseDto,
    @Request() req: AuthenticatedRequest,
  ) {
    const { attemptId, missed, helped, seconds, path, shown, ...attempt } = dto
    return this.progressService.complete(req.user.userId, exerciseId, attempt, attemptId, { missed, helped, seconds, path, shown })
  }

  @Get('missed-moves')
  @ApiOperation({
    summary: 'The moves the student missed lately',
    description: 'From the latest practices, newest first, at most 50: the position, the move of the line and what was played instead.',
  })
  @ApiResponse({ status: 200, description: 'Missed moves.', type: [MissedMoveEntryDto] })
  @ApiResponse({ status: 401, description: 'Unauthorized.' })
  missedMoves(@Request() req: AuthenticatedRequest, @Query() query: MissedMovesQueryDto) {
    return this.progressService.findMissedMoves(req.user.userId, query.lessonId)
  }

  @Get('reviews/due')
  @ApiOperation({
    summary: 'List exercises due for review',
    description: 'Returns PRACTICE exercises whose SM-2 nextReview date has passed.',
  })
  @ApiResponse({ status: 200, description: 'Due reviews.', type: [DueReviewDto] })
  @ApiResponse({ status: 401, description: 'Unauthorized.' })
  dueReviews(@Request() req: AuthenticatedRequest) {
    return this.progressService.findDueReviews(req.user.userId)
  }

  @Get('reviews/deck')
  @ApiOperation({
    summary: "The student's whole review deck",
    description: 'Every PRACTICE exercise that comes back for review (lines and lesson cards), due or not, grouped by course and kind.',
  })
  @ApiResponse({ status: 200, description: 'Review deck.', type: ReviewDeckDto })
  @ApiResponse({ status: 401, description: 'Unauthorized.' })
  reviewDeck(@Request() req: AuthenticatedRequest) {
    return this.progressService.findReviewDeck(req.user.userId)
  }

  @Get('notebooks')
  @ApiOperation({
    summary: "The student's courses as boards of pawns",
    description: 'One board per course with a line already played, one pawn per lesson: its square, the day the line comes back and whether it can walk today (same filter as the review queue).',
  })
  @ApiResponse({ status: 200, description: 'Notebooks.', type: [NotebookDto] })
  @ApiResponse({ status: 401, description: 'Unauthorized.' })
  notebooks(@Request() req: AuthenticatedRequest) {
    return this.progressService.findNotebooks(req.user.userId)
  }

  @Get('day')
  @ApiOperation({ summary: 'What today moved', description: 'The pawns that walked today and how many lines and cards come back tomorrow.' })
  @ApiResponse({ status: 200, description: 'The day of study.', type: StudyDayReportDto })
  @ApiResponse({ status: 401, description: 'Unauthorized.' })
  day(@Request() req: AuthenticatedRequest) {
    return this.progressService.findStudyDay(req.user.userId)
  }

  @Get('record')
  @ApiOperation({
    summary: 'The strength and the marks of the profile',
    description: 'The puzzle rating now and 30 days ago, and three firsts with their position: the first line that became a queen, the first own mistake answered right and the first mate on a bot without help.',
  })
  @ApiResponse({ status: 200, description: 'The record.', type: StudentRecordDto })
  @ApiResponse({ status: 401, description: 'Unauthorized.' })
  record(@Request() req: AuthenticatedRequest) {
    return this.progressService.findStudentRecord(req.user.userId)
  }

  @Get('profile')
  @ApiOperation({
    summary: 'Get the gamified profile of the authenticated user',
    description: 'XP, effective streak, study style, aggregates of the SM-2 progress and the next lesson to read (the book on the library desk).',
  })
  @ApiResponse({ status: 200, description: 'User profile.', type: UserProfileDto })
  @ApiResponse({ status: 401, description: 'Unauthorized.' })
  profile(@Request() req: AuthenticatedRequest, @Query() query: ProfileQueryDto) {
    return this.progressService.findProfile(req.user.userId, { knowsMoves: query.skip === 'rules', locale: query.locale })
  }

  @Get('openings/:openingId/completed-lessons')
  @ApiOperation({
    summary: 'List completed lesson ids for an opening',
    description: 'Returns lesson ids the user has practised at least once within the opening.',
  })
  @ApiParam({ name: 'openingId', description: 'Opening CUID identifier' })
  @ApiResponse({ status: 200, description: 'Completed lesson ids.', type: [String] })
  @ApiResponse({ status: 401, description: 'Unauthorized.' })
  completedLessons(
    @Param('openingId') openingId: string,
    @Request() req: AuthenticatedRequest,
  ) {
    return this.progressService.findCompletedLessonIds(req.user.userId, openingId)
  }
}
