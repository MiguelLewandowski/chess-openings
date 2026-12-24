import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsIn, IsInt, IsOptional, IsString, IsUUID, Max, Min } from 'class-validator'
import { PUZZLE_THEMES, RUSH_MAX_SCORE, type PuzzleSource } from '@chess-openings/domain'

const SOURCES: PuzzleSource[] = ['adaptive', 'theme', 'openings', 'daily']

export class NextPuzzleQueryDto {
  @ApiPropertyOptional({ enum: SOURCES, description: 'Where the puzzle comes from (default: adaptive).' })
  @IsOptional()
  @IsIn(SOURCES)
  source?: PuzzleSource

  @ApiPropertyOptional({ enum: PUZZLE_THEMES, description: 'The theme, with source=theme.' })
  @IsOptional()
  @IsString()
  theme?: string

  @ApiPropertyOptional({ description: 'The puzzle just left: never the one returned.' })
  @IsOptional()
  @IsString()
  after?: string
}

// The client reports what happened on the board; the domain turns it into the result, the
// rating and the XP.
export class PuzzleAttemptDto {
  @ApiProperty({ format: 'uuid', description: 'Id the client gives the answer. A resend with the same id returns the first answer.' })
  @IsUUID()
  attemptId: string

  @ApiProperty({ minimum: 0, example: 0, description: 'Legal moves that were not the solution.' })
  @IsInt()
  @Min(0)
  @Max(100)
  mistakes: number

  @ApiProperty({ minimum: 0, example: 0, description: 'Hints that showed which piece to move.' })
  @IsInt()
  @Min(0)
  @Max(100)
  pieceHints: number

  @ApiProperty({ minimum: 0, example: 0, description: 'Hints that showed the whole move.' })
  @IsInt()
  @Min(0)
  @Max(100)
  revealedMoves: number

  @ApiPropertyOptional({ enum: SOURCES, description: 'Where the puzzle came from (default: adaptive).' })
  @IsOptional()
  @IsIn(SOURCES)
  source?: PuzzleSource
}

export class PuzzleRushDto {
  @ApiProperty({ minimum: 0, maximum: RUSH_MAX_SCORE, example: 12, description: 'Puzzles solved in the run.' })
  @IsInt()
  @Min(0)
  @Max(RUSH_MAX_SCORE)
  score: number
}
