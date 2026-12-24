import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Transform, Type } from 'class-transformer'
import { ArrayNotEmpty, IsArray, IsIn, IsInt, IsOptional, Matches, Max, Min } from 'class-validator'
import { GAME_PLATFORMS, GAME_SPEEDS, LANGUAGES, type GamePlatform, type GameSpeed, type Language } from '@chess-openings/domain'

export const DEFAULT_MAX_GAMES = 200

export class DiagnosisQueryDto {
  @ApiProperty({ enum: GAME_PLATFORMS, example: 'lichess' })
  @IsIn(GAME_PLATFORMS)
  platform: GamePlatform

  // Both platforms use letters, digits, "_" and "-"; anything else would only reach their 404.
  @ApiProperty({ example: 'DrNykterstein', description: 'Public username on the platform.' })
  @Matches(/^[A-Za-z0-9_-]{2,30}$/, { message: 'Invalid username.' })
  username: string

  @ApiPropertyOptional({ minimum: 20, maximum: 300, default: DEFAULT_MAX_GAMES, description: 'How many recent games to read.' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(20)
  @Max(300)
  maxGames?: number

  @ApiPropertyOptional({ enum: GAME_SPEEDS, isArray: true, description: 'Comma-separated. Default: all three.', example: 'blitz,rapid' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.split(',').filter(Boolean) : value))
  @IsArray()
  @ArrayNotEmpty()
  @IsIn(GAME_SPEEDS, { each: true })
  speeds?: GameSpeed[]

  @ApiPropertyOptional({ enum: LANGUAGES, description: 'Between two courses that fit the same, the one in this language comes first.' })
  @IsOptional()
  @IsIn(LANGUAGES)
  language?: Language
}
