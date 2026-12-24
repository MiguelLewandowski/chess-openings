import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Type } from 'class-transformer'
import { ArrayMaxSize, IsArray, IsDateString, IsIn, IsInt, IsOptional, IsUUID, Matches, Max, Min, ValidateBy, ValidateNested } from 'class-validator'
import {
  DAILY_GOAL_OPTIONS,
  PRACTICE_DETAIL_MAX_MOVES,
  PRACTICE_DETAIL_MAX_SECONDS,
  PRACTICE_PATH_MAX_MOVES,
  PRACTICE_SHOWN_MAX_PATHS,
  type CompletionCelebration,
  type ExerciseCompletion,
  type MoveHelp,
  type PracticeAttempt,
  type PracticeDetail,
} from '@chess-openings/domain'

const SAN = /^(O-O(-O)?|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](=[QRBN])?)[+#]?$/

// `each` of class-validator goes one list deep, and this is a list of lists.
const isSanPath = (value: unknown): boolean =>
  Array.isArray(value) && value.length > 0 && value.length <= PRACTICE_PATH_MAX_MOVES && value.every((san) => typeof san === 'string' && SAN.test(san))

const AreSanPaths = () =>
  ValidateBy(
    { name: 'areSanPaths', validator: { validate: isSanPath, defaultMessage: () => `each $property must be a list of 1 to ${PRACTICE_PATH_MAX_MOVES} moves in SAN` } },
    { each: true },
  )

export class MissedMoveDto {
  @ApiProperty({ description: "Which of the student's moves of the line, from 1.", minimum: 1, example: 3 })
  @IsInt()
  @Min(1)
  @Max(500)
  move: number

  @ApiProperty({ description: 'What the student played instead, in SAN.', example: 'Nc3' })
  @Matches(SAN)
  played: string
}

export class HelpedMoveDto {
  @ApiProperty({ description: "Which of the student's moves of the line, from 1.", minimum: 1, example: 5 })
  @IsInt()
  @Min(1)
  @Max(500)
  move: number

  @ApiProperty({ enum: ['piece', 'answer'], description: 'piece: the piece to move was marked; answer: the whole move was shown.' })
  @IsIn(['piece', 'answer'])
  help: MoveHelp
}

// The client reports what happened in the run; the domain turns it into the SM-2 quality and
// the XP, so the scoring rule lives in one place. The upper bound only rejects nonsense.
export class CompleteExerciseDto implements PracticeAttempt, PracticeDetail {
  @ApiProperty({ description: 'Legal moves that were not the line.', minimum: 0, example: 1 })
  @IsInt()
  @Min(0)
  @Max(500)
  mistakes: number

  @ApiProperty({ description: 'Hints that showed only which piece to move.', minimum: 0, example: 0 })
  @IsInt()
  @Min(0)
  @Max(500)
  pieceHints: number

  @ApiProperty({ description: 'Hints that showed the whole move.', minimum: 0, example: 0 })
  @IsInt()
  @Min(0)
  @Max(500)
  revealedMoves: number

  // Optional so a page built by an older deploy, which never sends one, keeps working.
  @ApiPropertyOptional({ description: 'Longest run of correct moves in a row (combo); pays a small capped bonus.', minimum: 0, example: 6 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(500)
  bestCombo?: number

  // The five below are kept with the run and never change its grade or XP.
  @ApiPropertyOptional({ type: [MissedMoveDto], description: 'The moves missed, in the order they happened.' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(PRACTICE_DETAIL_MAX_MOVES)
  @ValidateNested({ each: true })
  @Type(() => MissedMoveDto)
  missed?: MissedMoveDto[]

  @ApiPropertyOptional({ type: [HelpedMoveDto], description: 'The moves played with a hint.' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(PRACTICE_DETAIL_MAX_MOVES)
  @ValidateNested({ each: true })
  @Type(() => HelpedMoveDto)
  helped?: HelpedMoveDto[]

  @ApiPropertyOptional({ description: 'Seconds from the start of the practice to its last move.', minimum: 0, maximum: PRACTICE_DETAIL_MAX_SECONDS, example: 48 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(PRACTICE_DETAIL_MAX_SECONDS)
  seconds?: number

  @ApiPropertyOptional({
    type: [String],
    description: 'The moves of the lesson the run went through, both sides, in SAN. Without it the run is taken as the main line.',
    example: ['e4', 'e5', 'Bc4', 'd6', 'Nf3'],
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(PRACTICE_PATH_MAX_MOVES)
  @Matches(SAN, { each: true })
  path?: string[]

  @ApiPropertyOptional({
    type: 'array',
    items: { type: 'array', items: { type: 'string' } },
    maxItems: PRACTICE_SHOWN_MAX_PATHS,
    description: 'The deviations shown with arrows, each one written like path. Sent again with the same attemptId, they are added to the ones already kept.',
    example: [['e4', 'e5', 'Bc4', 'd6', 'Nf3']],
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(PRACTICE_SHOWN_MAX_PATHS)
  @AreSanPaths()
  shown?: string[][]

  @ApiPropertyOptional({
    description: 'Id the client gives the finished run. A resend with the same id returns the first answer and only adds what shown brings.',
    format: 'uuid',
    example: '3f2b8c1e-6d4a-4f7b-9a1c-2e5d8b7f0a11',
  })
  @IsOptional()
  @IsUUID()
  attemptId?: string
}

export class ExerciseCompletionDto implements ExerciseCompletion {
  @ApiProperty({ description: 'SM-2 quality derived from the run, 0 (forgotten) to 5 (perfect).', example: 4 })
  quality: number

  @ApiProperty({ description: 'XP added to the user.', example: 8 })
  xpEarned: number

  @ApiProperty({ description: 'Days until the next review; null for a tutorial, which is never reviewed.', example: 6, nullable: true, type: Number })
  intervalDays: number | null

  @ApiProperty({ description: 'Next review date (ISO 8601); null for a tutorial.', example: '2026-10-03T12:00:00.000Z', nullable: true, type: String })
  nextReview: string | null

  @ApiProperty({
    description: "Where the run took the lesson's pawn: from and to (2 at home, 4 to 7, 8 a queen) and how many days the line had been away. Null for a card or a tutorial.",
    example: { from: 5, to: 6, daysAway: 1 },
    nullable: true,
    type: Object,
  })
  pawn: ExerciseCompletion['pawn']

  @ApiPropertyOptional({
    description: 'What the result screen celebrates (XP parts, level before/after, daily goal, streak, new milestones, course progress). Absent on a resend of a recorded run.',
    type: Object,
  })
  celebration?: CompletionCelebration
}

export class DailyGoalDto {
  @ApiProperty({ description: 'XP to aim for each day.', enum: DAILY_GOAL_OPTIONS, example: 20 })
  @IsIn(DAILY_GOAL_OPTIONS)
  goal: number
}

export class FinishPomodoroDto {
  @ApiProperty({ description: 'When the focus block started (ISO 8601).', example: '2026-12-15T10:00:00.000Z' })
  @IsDateString()
  startedAt: string

  @ApiProperty({ description: 'When the focus block ended (ISO 8601).', example: '2026-12-15T10:25:00.000Z' })
  @IsDateString()
  endedAt: string
}
