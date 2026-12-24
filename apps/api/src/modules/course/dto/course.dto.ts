import { ApiProperty } from '@nestjs/swagger'
import { IsIn, IsString, MaxLength, MinLength } from 'class-validator'
import { ACCESS_MODES, COURSE_STATUSES, LANGUAGES, type AccessMode, type CourseStatus, type Language } from '@chess-openings/domain'

export class CourseStatusDto {
  @ApiProperty({ enum: COURSE_STATUSES })
  @IsIn(COURSE_STATUSES)
  status: CourseStatus
}

export class CourseDraftStateDto extends CourseStatusDto {
  @ApiProperty({ example: 'defesa-siciliana', description: 'The course: a family slug, or an opening slug.' }) course: string
  @ApiProperty({ nullable: true, type: String, description: 'The secret of the preview link; null in a course that never was a draft.' })
  previewKey: string | null
}

export class AdminCourseDto extends CourseDraftStateDto {
  @ApiProperty() name: string
  @ApiProperty({ enum: LANGUAGES }) language: Language
  @ApiProperty() isTutorial: boolean
  @ApiProperty() lessonCount: number
  @ApiProperty({ enum: ACCESS_MODES }) mode: AccessMode
  @ApiProperty() freeLessonCount: number
  @ApiProperty({ description: 'Accounts holding the course (previews by the secret link not counted).' }) holders: number
}

export class PreviewKeyDto {
  @ApiProperty({ description: 'The secret, as it came in the link.' })
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  key: string
}

export class CoursePreviewDto extends CourseStatusDto {
  @ApiProperty({ example: 'defesa-siciliana' }) course: string
  @ApiProperty() name: string
  @ApiProperty({ enum: LANGUAGES }) language: Language
  @ApiProperty() lessonCount: number
}
