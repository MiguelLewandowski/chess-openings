import { ApiProperty } from '@nestjs/swagger'
import { Matches } from 'class-validator'
import type { CourseMonth, SaleTally } from '@chess-openings/domain'

const FEW = 'null: from 1 to 4 people, too few to tell.'

export class MonthQueryDto {
  @ApiProperty({ example: '2026-12' })
  @Matches(/^20\d{2}-(0[1-9]|1[0-2])$/)
  month: string
}

export class LessonMonthDto {
  @ApiProperty() title: string
  @ApiProperty({ type: Number, nullable: true, description: FEW }) started: number | null
  @ApiProperty({ type: Number, nullable: true, description: FEW }) completed: number | null
}

export class CourseFileDto {
  @ApiProperty() slug: string
  @ApiProperty() name: string
}

export class SaleTallyDto implements SaleTally {
  @ApiProperty({ description: 'Purchases approved in the month, refunded since or not.' }) sales: number
  @ApiProperty({ description: 'Of those sales, the ones refunded since.' }) refunds: number
  @ApiProperty({ description: 'What is left: sales without the refunds.' }) kept: number
}

export class CourseMonthDto extends SaleTallyDto implements CourseMonth {
  @ApiProperty() name: string
  @ApiProperty({ type: Number, nullable: true, description: `Visitors of the course page, one a day each. ${FEW}` }) viewers: number | null
  @ApiProperty({ type: Number, nullable: true, description: `Visitors who touched Buy. ${FEW}` }) buyers: number | null
  @ApiProperty() redemptions: number
  @ApiProperty({ type: Number, nullable: true, description: FEW }) students: number | null
  @ApiProperty({ type: Number, nullable: true, description: FEW }) lessonsDone: number | null
  @ApiProperty({ type: [LessonMonthDto] }) lessons: LessonMonthDto[]
  @ApiProperty({ type: [CourseFileDto], description: 'One PGN for each path of the course.' }) files: CourseFileDto[]
}

export class CoursePgnDto {
  @ApiProperty() pgn: string
}
