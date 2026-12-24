import { ApiProperty } from '@nestjs/swagger'
import { LANGUAGES, type Language, type MarkPosition, type MateMark, type MistakeMark, type PuzzleStrength, type QueenMark, type StudentRecord } from '@chess-openings/domain'

class PuzzleStrengthDto implements PuzzleStrength {
  @ApiProperty({ type: Number, nullable: true, description: 'Null until there are ten rated answers.' }) rating: number | null
  @ApiProperty({ description: 'Rated answers so far.' }) ratedAttempts: number
  @ApiProperty({ type: Number, nullable: true, description: 'The rating 30 days ago, when it already had ten rated answers.' }) monthAgo: number | null
}

class SquaresDto {
  @ApiProperty() from: string
  @ApiProperty() to: string
}

class MarkPositionDto implements MarkPosition {
  @ApiProperty() fen: string
  @ApiProperty({ enum: ['white', 'black'], description: 'The side the student plays.' }) side: 'white' | 'black'
  @ApiProperty({ type: SquaresDto, nullable: true, description: 'The move that reached the position.' }) move: SquaresDto | null
}

class QueenMarkDto implements QueenMark {
  @ApiProperty({ type: String, format: 'date-time', nullable: true, description: 'Null when the pawn was a queen before the days were kept.' }) at: string | null
  @ApiProperty() lessonId: string
  @ApiProperty() lessonTitle: string
  @ApiProperty() name: string
  @ApiProperty({ enum: LANGUAGES }) language: Language
  @ApiProperty({ type: MarkPositionDto }) position: MarkPositionDto
}

class MistakeMarkDto implements MistakeMark {
  @ApiProperty({ format: 'date-time' }) at: string
  @ApiProperty() played: string
  @ApiProperty() best: string
  @ApiProperty({ type: MarkPositionDto }) position: MarkPositionDto
}

class MateMarkDto implements MateMark {
  @ApiProperty({ format: 'date-time' }) at: string
  @ApiProperty({ type: String, nullable: true, description: 'The bot, l400 to l1600.' }) level: string | null
  @ApiProperty({ type: MarkPositionDto }) position: MarkPositionDto
}

class StudentMarksDto {
  @ApiProperty({ type: QueenMarkDto, nullable: true }) queen: QueenMarkDto | null
  @ApiProperty({ type: MistakeMarkDto, nullable: true }) mistake: MistakeMarkDto | null
  @ApiProperty({ type: MateMarkDto, nullable: true }) mate: MateMarkDto | null
}

export class StudentRecordDto implements StudentRecord {
  @ApiProperty({ type: PuzzleStrengthDto }) strength: PuzzleStrengthDto
  @ApiProperty({ type: StudentMarksDto }) marks: StudentMarksDto
}
