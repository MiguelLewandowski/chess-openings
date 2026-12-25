import { ApiProperty, ApiPropertyOptional, OmitType } from '@nestjs/swagger'
import { ArrayMaxSize, IsArray, IsIn, IsOptional, IsString, MaxLength } from 'class-validator'
import { LANGUAGES, RATING_BANDS, REPERTOIRE_MOVE_SOURCES, type Language, type PieceColor, type RatingBand, type RepertoireMoveSource } from '@chess-openings/domain'
import { PuzzleAttemptDto } from '../../puzzle/dto/puzzle.dto'

const COLORS: readonly PieceColor[] = ['white', 'black']
// Twelve moves each: twice as deep as the page looks.
const MAX_PLIES = 24

export class RepertoireQueryDto {
  @ApiPropertyOptional({ enum: RATING_BANDS, description: "Whose games to measure against, in Lichess ratings (default: the student's)." })
  @IsOptional()
  @IsIn(RATING_BANDS)
  band?: RatingBand

  @ApiProperty({ enum: LANGUAGES, description: 'Only lessons in this language are pointed at.' })
  @IsIn(LANGUAGES)
  language: Language
}

export class RatingBandDto {
  @ApiProperty({ enum: RATING_BANDS })
  @IsIn(RATING_BANDS)
  band: RatingBand
}

export class KeepMoveDto {
  @ApiProperty({ enum: COLORS })
  @IsIn(COLORS)
  color: PieceColor

  @ApiProperty({ type: [String], example: ['d4'], description: 'The game up to the position, SAN from the first move.' })
  @IsArray()
  @ArrayMaxSize(MAX_PLIES)
  @IsString({ each: true })
  @MaxLength(10, { each: true })
  line: string[]

  @ApiProperty({ example: 'd5', description: 'The move to play there from now on, SAN.' })
  @IsString()
  @MaxLength(10)
  move: string

  @ApiProperty({ enum: REPERTOIRE_MOVE_SOURCES })
  @IsIn(REPERTOIRE_MOVE_SOURCES)
  source: RepertoireMoveSource
}

export class RepertoireAttemptDto extends OmitType(PuzzleAttemptDto, ['source'] as const) {}
