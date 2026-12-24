import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Type } from 'class-transformer'
import { IsIn, IsInt, IsOptional, IsString, MaxLength } from 'class-validator'
import { METRICS_PERIODS, type MetricsPeriod } from '@chess-openings/domain'

// What the web may report. The sign-up is recorded by the API itself, never sent by a client.
export const REPORTABLE_EVENTS = ['visit', 'lesson_start', 'session_done'] as const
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

  @ApiPropertyOptional({ description: "For visit: the visitor's browser, only to compute the day's hash. Not stored." })
  @IsOptional()
  @IsString()
  @MaxLength(512)
  userAgent?: string
}

export class MetricsQueryDto {
  @ApiPropertyOptional({ enum: METRICS_PERIODS, default: 30 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsIn(METRICS_PERIODS)
  days?: MetricsPeriod
}
