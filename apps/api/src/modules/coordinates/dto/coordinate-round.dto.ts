import { ApiProperty } from '@nestjs/swagger'
import { Type } from 'class-transformer'
import { ArrayMaxSize, ArrayMinSize, IsArray, IsDefined, IsIn, IsInt, IsOptional, IsUUID, Matches, Max, Min, ValidateNested } from 'class-validator'
import { COORDINATE_MODES, COORDINATE_ROUND_KINDS, COORDINATE_SIDES, COORD_ROUND_SIZE } from '@chess-openings/domain'

export class CoordinateQuestionDto {
  @ApiProperty({ enum: ['file', 'rank', 'square'] })
  @IsIn(['file', 'rank', 'square'])
  kind: 'file' | 'rank' | 'square'

  @ApiProperty({ example: 'e4', description: "'e' for a column, '4' for a row, 'e4' for a square." })
  @Matches(/^([a-h]|[1-8]|[a-h][1-8])$/)
  target: string
}

export class CoordinateAnswerDto {
  @ApiProperty({ type: CoordinateQuestionDto })
  // ValidateNested lets a missing object through: without this an answer with no question
  // reached the domain and failed there (500) instead of a 400.
  @IsDefined()
  @ValidateNested()
  @Type(() => CoordinateQuestionDto)
  question: CoordinateQuestionDto

  @ApiProperty({ example: 'e4', description: 'find: the square tapped. name: the name chosen.' })
  @Matches(/^([a-h]|[1-8]|[a-h][1-8])$/)
  answer: string

  @ApiProperty({ description: 'Milliseconds from the question to the answer.' })
  @IsInt()
  @Min(0)
  ms: number

  @ApiProperty({ required: false, description: 'Warmup only: wrong taps before the right one.' })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(64)
  misses?: number
}

export class CoordinateRoundDto {
  @ApiProperty({ description: 'Names the round: a resend with the same id returns the first result.' })
  @IsUUID()
  roundId: string

  @ApiProperty({ enum: COORDINATE_ROUND_KINDS })
  @IsIn([...COORDINATE_ROUND_KINDS])
  kind: (typeof COORDINATE_ROUND_KINDS)[number]

  @ApiProperty({ enum: COORDINATE_MODES })
  @IsIn([...COORDINATE_MODES])
  mode: (typeof COORDINATE_MODES)[number]

  @ApiProperty({ enum: COORDINATE_SIDES })
  @IsIn([...COORDINATE_SIDES])
  side: (typeof COORDINATE_SIDES)[number]

  @ApiProperty({ type: [CoordinateAnswerDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(COORD_ROUND_SIZE)
  @ValidateNested({ each: true })
  @Type(() => CoordinateAnswerDto)
  answers: CoordinateAnswerDto[]
}
