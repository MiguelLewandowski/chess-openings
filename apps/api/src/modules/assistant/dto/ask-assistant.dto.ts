import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Transform, Type, type TransformFnParams } from 'class-transformer'
import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsInt, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min, ValidateNested } from 'class-validator'
import { ASSISTANT_QUESTION_MAX_LENGTH, LANGUAGES, type Language } from '@chess-openings/domain'

const SAN_MAX_LENGTH = 10
const trimmed = ({ value }: TransformFnParams): unknown => (typeof value === 'string' ? value.trim() : value)

export class QuickEvaluationDto {
  @ApiProperty({ description: "Centipawns from White's side, by the engine in the student's browser." })
  @IsInt()
  @Min(-10_000)
  @Max(10_000)
  cp!: number

  @ApiProperty({ type: [String], description: 'The best line, in SAN, from the position of the question.' })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(12)
  @IsString({ each: true })
  @MaxLength(SAN_MAX_LENGTH, { each: true })
  san!: string[]
}

export class AskAssistantDto {
  @ApiProperty({ description: 'The exercise (theory, practice or card) on the board.' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  exerciseId!: string

  @ApiProperty({ type: [String], description: "Moves from the exercise's first position to the one of the question, in SAN. Replayed here: an impossible one is refused." })
  @IsArray()
  @ArrayMaxSize(200)
  @IsString({ each: true })
  @MaxLength(SAN_MAX_LENGTH, { each: true })
  moves!: string[]

  @ApiProperty({ maxLength: ASSISTANT_QUESTION_MAX_LENGTH })
  @Transform(trimmed)
  @IsString()
  @IsNotEmpty()
  @MaxLength(ASSISTANT_QUESTION_MAX_LENGTH)
  question!: string

  @ApiProperty({ enum: LANGUAGES, description: 'The language of the screen, and of the answer.' })
  @IsIn(LANGUAGES)
  language!: Language

  @ApiPropertyOptional({ type: QuickEvaluationDto, description: 'Used only when the course has not measured the position, and said to be a quick calculation.' })
  @IsOptional()
  @ValidateNested()
  @Type(() => QuickEvaluationDto)
  quick?: QuickEvaluationDto
}
