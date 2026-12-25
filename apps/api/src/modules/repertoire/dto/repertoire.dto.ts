import { ApiProperty, ApiPropertyOptional, OmitType } from '@nestjs/swagger'
import { ArrayMaxSize, IsArray, IsIn, IsOptional, IsString, Matches, MaxLength } from 'class-validator'
import {
  GAME_PLATFORMS,
  LANGUAGES,
  RATING_BANDS,
  RATING_BAND_SOURCES,
  REPERTOIRE_MOVE_SOURCES,
  type GamePlatform,
  type Language,
  type PieceColor,
  type RatingBand,
  type RatingBandSource,
  type RepertoireMoveSource,
} from '@chess-openings/domain'
import { PuzzleAttemptDto } from '../../puzzle/dto/puzzle.dto'

const COLORS: readonly PieceColor[] = ['white', 'black']
// Twelve moves each: twice as deep as the page looks.
const MAX_PLIES = 24

export class RepertoireQueryDto {
  @ApiPropertyOptional({ enum: RATING_BANDS, description: "Whose games to measure against, in Lichess ratings (default: the student's)." })
  @IsOptional()
  @IsIn(RATING_BANDS)
  band?: RatingBand

  @ApiPropertyOptional({ example: 'e4 e5 f4', description: 'The hole to open on, by the moves to it (SAN); ignored when it is not a hole.' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  at?: string

  @ApiProperty({ enum: LANGUAGES, description: 'Only lessons in this language are pointed at.' })
  @IsIn(LANGUAGES)
  language: Language
}

export class RatingBandDto {
  @ApiProperty({ enum: RATING_BANDS })
  @IsIn(RATING_BANDS)
  band: RatingBand

  @ApiPropertyOptional({ enum: RATING_BAND_SOURCES, description: 'GAMES: the student confirmed what their games say (default: CHOSEN).' })
  @IsOptional()
  @IsIn(RATING_BAND_SOURCES)
  source?: RatingBandSource
}

export class RepertoireGamesQueryDto {
  @ApiProperty({ enum: GAME_PLATFORMS })
  @IsIn(GAME_PLATFORMS)
  platform: GamePlatform

  @ApiProperty({ description: 'Public username on the platform.' })
  @Matches(/^[A-Za-z0-9_-]{2,30}$/, { message: 'Invalid username.' })
  username: string
}

export class RepertoireClimbQueryDto {
  @ApiProperty({ enum: RATING_BANDS, description: 'The band the student was in.' })
  @IsIn(RATING_BANDS)
  from: RatingBand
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
