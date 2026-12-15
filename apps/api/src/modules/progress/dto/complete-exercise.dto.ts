import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsDateString, IsIn, IsInt, IsOptional, IsUUID, Min, Max } from 'class-validator'
import { DAILY_GOAL_OPTIONS, type CompletionCelebration } from '@chess-openings/domain'

// The client reports what happened in the run; the domain turns it into the SM-2 quality and
// the XP, so the scoring rule lives in one place. The upper bound only rejects nonsense.
export class CompleteExerciseDto {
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

  @ApiPropertyOptional({
    description: 'Id the client gives the finished run. A resend with the same id returns the first answer and records nothing.',
    format: 'uuid',
    example: '3f2b8c1e-6d4a-4f7b-9a1c-2e5d8b7f0a11',
  })
  @IsOptional()
  @IsUUID()
  attemptId?: string
}

export class ExerciseCompletionDto {
  @ApiProperty({ description: 'SM-2 quality derived from the run, 0 (forgotten) to 5 (perfect).', example: 4 })
  quality: number

  @ApiProperty({ description: 'XP added to the user.', example: 8 })
  xpEarned: number

  @ApiProperty({ description: 'Days until the next review; null for a tutorial, which is never reviewed.', example: 6, nullable: true, type: Number })
  intervalDays: number | null

  @ApiProperty({ description: 'Next review date (ISO 8601); null for a tutorial.', example: '2026-10-03T12:00:00.000Z', nullable: true, type: String })
  nextReview: string | null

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
