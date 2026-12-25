import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min } from 'class-validator'

// The browser reports the game as it was played; the server replays it (see ISparringReplayer).
export class RecordSparringGameDto {
  @ApiProperty({ description: 'Id the browser gives the game. A resend with the same id records nothing.', format: 'uuid' })
  @IsUUID()
  gameId: string

  @ApiProperty({ description: 'Position the game started from (FEN).', example: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1' })
  @IsString()
  @MaxLength(100)
  startFen: string

  @ApiProperty({ description: 'Moves in UCI, both sides, in order.', example: ['e2e4', 'e7e5'], type: [String] })
  @IsArray()
  @ArrayMaxSize(600)
  @Matches(/^[a-h][1-8][a-h][1-8][qrbn]?$/, { each: true })
  moves: string[]

  @ApiProperty({ description: 'Side the student played.', enum: ['white', 'black'] })
  @IsIn(['white', 'black'])
  player: 'white' | 'black'

  @ApiProperty({ description: 'The student gave up (only counts when the board has not ended the game).' })
  @IsBoolean()
  resigned: boolean

  @ApiPropertyOptional({ description: 'Bot level key (l300, the light Bento, to l1600). Stored for the numbers; never changes the XP.', example: 'l600' })
  @IsOptional()
  @Matches(/^l\d{3,4}$/)
  level?: string

  @ApiPropertyOptional({ description: 'Hints asked during the game. A win with help does not count for the beginner trail.', example: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1000)
  hints?: number

  @ApiPropertyOptional({ description: 'Moves taken back during the game.', example: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1000)
  undos?: number

  @ApiPropertyOptional({ description: 'The evaluation bar was on at some moment of the game.' })
  @IsOptional()
  @IsBoolean()
  evalShown?: boolean

  @ApiPropertyOptional({ description: 'The lesson the game was opened from.' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  lessonId?: string
}

export class SparringRewardDto {
  @ApiProperty({ description: 'Whether XP was paid.' })
  counted: boolean

  @ApiProperty({ description: 'XP added to the user.', example: 5 })
  xpEarned: number

  @ApiProperty({ description: 'Why nothing was paid (unfinished, too-short, daily-limit, already-reviewed).', nullable: true, type: String })
  reason: string | null

  @ApiProperty({ description: 'The day summary after this game.', type: Object })
  today: object

  @ApiProperty({ description: 'Milestones unlocked now.', type: [String] })
  newAchievements: string[]
}
