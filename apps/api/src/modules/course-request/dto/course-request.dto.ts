import { ApiProperty } from '@nestjs/swagger'
import { IsIn, IsString, Matches, MaxLength } from 'class-validator'
import {
  COURSE_REQUEST_FAMILY_MAX,
  GAME_PLATFORMS,
  LANGUAGES,
  type GamePlatform,
  type Language,
  type PieceColor,
} from '@chess-openings/domain'

export class CreateCourseRequestDto {
  // The family as the diagnosis received it from the platform (letters, digits, spaces and the
  // punctuation opening names use).
  @ApiProperty({ example: 'English Opening', maxLength: COURSE_REQUEST_FAMILY_MAX })
  @IsString()
  @MaxLength(COURSE_REQUEST_FAMILY_MAX)
  @Matches(/^(?=.*[\p{L}\p{N}])[\p{L}\p{N} '’.,:()-]+$/u, { message: 'Invalid opening family.' })
  family: string

  @ApiProperty({ enum: ['white', 'black'], description: "The player's color in those games." })
  @IsIn(['white', 'black'])
  color: PieceColor

  @ApiProperty({ enum: GAME_PLATFORMS })
  @IsIn(GAME_PLATFORMS)
  platform: GamePlatform

  @ApiProperty({ enum: LANGUAGES, description: 'Interface language: the language the course is wanted in.' })
  @IsIn(LANGUAGES)
  language: Language
}

export class CourseRequestResultDto {
  @ApiProperty({ description: 'False when the same person already asked for it today: nothing new was counted.' })
  created: boolean
}

export class CourseRequestRankingDto {
  @ApiProperty({ example: 'English Opening' }) family: string
  @ApiProperty({ enum: ['white', 'black'] }) color: PieceColor
  @ApiProperty() total: number
  @ApiProperty() last30Days: number
  @ApiProperty({ description: 'Distinct signed-in players who asked (they can be told when it is out).' }) signedInPlayers: number
  @ApiProperty() lastRequestedAt: string
}
