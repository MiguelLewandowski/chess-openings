import { ApiProperty, ApiPropertyOptional, OmitType } from '@nestjs/swagger'
import { Type } from 'class-transformer'
import { ArrayMaxSize, IsArray, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, ValidateNested } from 'class-validator'
import {
  GAME_MISTAKE_KINDS,
  GAME_MISTAKE_PIECES,
  GAME_PLATFORMS,
  type GameMistakeKind,
  type GameMistakePiece,
  type GamePlatform,
} from '@chess-openings/domain'
import { PuzzleAttemptDto } from '../../puzzle/dto/puzzle.dto'

// The browser analyses at most a few dozen games; more than this in one request is not a student.
const MAX_FOUND = 120

export class MistakeGamesQueryDto {
  @ApiProperty({ enum: GAME_PLATFORMS, example: 'lichess' })
  @IsIn(GAME_PLATFORMS)
  platform: GamePlatform

  // Both platforms use letters, digits, "_" and "-" (as in the diagnosis).
  @ApiProperty({ example: 'someone', description: 'Public username on the platform.' })
  @Matches(/^[A-Za-z0-9_-]{2,30}$/, { message: 'Invalid username.' })
  username: string
}

export class FoundGameMistakeDto {
  @ApiProperty({ example: 'aBcD1234', description: 'The game id on the platform (as the games endpoint returned it).' })
  @IsString()
  @MaxLength(64)
  gameId: string

  @ApiProperty({ minimum: 0, example: 23, description: 'Ply of the student\'s move, 0-based from the initial position.' })
  @IsInt()
  @Min(0)
  @Max(600)
  ply: number

  @ApiProperty({ example: 'd1h5', description: 'The engine\'s better move, UCI.' })
  @Matches(/^[a-h][1-8][a-h][1-8][qrbn]?$/)
  bestMove: string

  @ApiProperty({ enum: GAME_MISTAKE_KINDS })
  @IsIn(GAME_MISTAKE_KINDS)
  kind: GameMistakeKind

  @ApiPropertyOptional({ enum: GAME_MISTAKE_PIECES, nullable: true })
  @IsOptional()
  @IsIn(GAME_MISTAKE_PIECES)
  piece?: GameMistakePiece | null
}

export class SaveGameMistakesDto extends MistakeGamesQueryDto {
  @ApiProperty({ type: [FoundGameMistakeDto] })
  @IsArray()
  @ArrayMaxSize(MAX_FOUND)
  @ValidateNested({ each: true })
  @Type(() => FoundGameMistakeDto)
  found: FoundGameMistakeDto[]
}

// The same report as a puzzle answer: what happened on the board.
export class GameMistakeAttemptDto extends OmitType(PuzzleAttemptDto, ['source'] as const) {}
