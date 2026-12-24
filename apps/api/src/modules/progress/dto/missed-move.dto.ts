import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsOptional, IsString, MaxLength } from 'class-validator'
import { LANGUAGES, type Language, type MissedMoveEntry } from '@chess-openings/domain'

export class MissedMovesQueryDto {
  @ApiPropertyOptional({ description: 'Only the moves of this lesson (its line and its cards).' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  lessonId?: string
}

export class MissedMoveEntryDto implements MissedMoveEntry {
  @ApiProperty({ description: "Which of the student's moves of the line, from 1.", example: 3 }) move: number
  @ApiProperty({ description: 'The position on the board, with the student to move.' }) fen: string
  @ApiProperty({ description: "The line's move, in SAN.", example: 'c3' }) expected: string
  @ApiProperty({ description: 'What the student played instead, in SAN.', example: 'Nc3' }) played: string
  @ApiProperty() exerciseId: string
  @ApiProperty({ enum: ['CRITICAL', 'TRAP'], nullable: true, description: 'Null for the line of the lesson.' }) cardKind: 'CRITICAL' | 'TRAP' | null
  @ApiProperty() lessonId: string
  @ApiProperty() lessonTitle: string
  @ApiProperty() openingName: string
  @ApiProperty() openingSlug: string
  @ApiProperty({ enum: LANGUAGES }) openingLanguage: Language
  @ApiProperty({ description: 'When the practice was finished (ISO 8601).' }) at: string
}
