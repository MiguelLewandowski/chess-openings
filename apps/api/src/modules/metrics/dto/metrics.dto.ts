import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Type } from 'class-transformer'
import { IsIn, IsInt, IsOptional, IsString, MaxLength } from 'class-validator'
import { BUY_PLACES, METRICS_PERIODS, VISIT_SOURCES, VISITOR_EVENTS, type MetricsPeriod, type VisitSource } from '@chess-openings/domain'

// What the web may report. The sign-up is recorded by the API itself, never sent by a client.
export const REPORTABLE_EVENTS = [...VISITOR_EVENTS, 'lesson_start', 'session_done'] as const
export type ReportableEvent = (typeof REPORTABLE_EVENTS)[number]

export class RecordEventDto {
  @ApiProperty({ enum: REPORTABLE_EVENTS })
  @IsIn(REPORTABLE_EVENTS)
  type!: ReportableEvent

  @ApiPropertyOptional({ description: 'For lesson_start: the lesson opened.' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  lessonId?: string

  @ApiPropertyOptional({ description: "For a visitor event: the visitor's browser, only to compute the day's hash. Not stored." })
  @IsOptional()
  @IsString()
  @MaxLength(512)
  userAgent?: string

  @ApiPropertyOptional({ enum: VISIT_SOURCES, description: 'For visit and course_view: where it came from, one word of the list.' })
  @IsOptional()
  @IsIn(VISIT_SOURCES)
  source?: VisitSource

  @ApiPropertyOptional({ description: 'For course_view and buy_click: the slug of the course or of one of its paths.' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  course?: string

  @ApiPropertyOptional({ enum: BUY_PLACES, description: 'For buy_click: where the link was.' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  place?: string
}

export class MetricsQueryDto {
  @ApiPropertyOptional({ enum: METRICS_PERIODS, default: 30 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsIn(METRICS_PERIODS)
  days?: MetricsPeriod
}
