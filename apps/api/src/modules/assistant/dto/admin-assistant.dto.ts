import { ApiProperty } from '@nestjs/swagger'
import { IsBoolean, IsInt, Matches, Max, Min } from 'class-validator'

export class AssistantSettingsDto {
  @ApiProperty({ description: 'Whether the lessons of the course show the field.' })
  @IsBoolean()
  enabled!: boolean

  @ApiProperty({ description: 'What the course may spend in a month, in US cents. Past it the field is gone until the month turns.', minimum: 0, maximum: 10_000 })
  @IsInt()
  @Min(0)
  @Max(10_000)
  ceilingCents!: number
}

export class AssistantMonthQueryDto {
  @ApiProperty({ example: '2026-12' })
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/)
  month!: string
}

export class AskedPositionDto {
  @ApiProperty() fen!: string
  @ApiProperty() count!: number
  @ApiProperty({ type: [String], description: 'Up to three of the questions, as they were written.' }) questions!: string[]
}

export class CourseQuestionsDto extends AssistantSettingsDto {
  @ApiProperty({ description: 'False: this environment has no key, and nothing turns it on from here.' }) hasKey!: boolean
  @ApiProperty({ description: 'Spent in the month, in US cents, rounded up.' }) spentCents!: number
  @ApiProperty({ description: 'Questions answered in the month.' }) asked!: number
  @ApiProperty({ enum: ['white', 'black'], description: 'The side the student plays in the course.' }) side!: 'white' | 'black'
  @ApiProperty({ type: [AskedPositionDto], description: 'The five positions with most questions.' }) positions!: AskedPositionDto[]
  @ApiProperty({ type: [String], description: 'Questions no class answered: what the next video could be about.' }) withoutLecture!: string[]
}
