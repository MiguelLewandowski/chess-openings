import { ApiProperty } from '@nestjs/swagger'

class ReviewOpeningDto {
  @ApiProperty() name: string
  @ApiProperty() slug: string
}

class ReviewLessonDto {
  @ApiProperty() id: string
  @ApiProperty() title: string
  @ApiProperty() order: number
  @ApiProperty({ type: ReviewOpeningDto }) opening: ReviewOpeningDto
}

class ReviewExerciseDto {
  @ApiProperty() id: string
  @ApiProperty() title: string
  @ApiProperty({ enum: ['CRITICAL', 'TRAP'], nullable: true, description: 'Set for the short drills attached to a lesson.' })
  cardKind: 'CRITICAL' | 'TRAP' | null
  @ApiProperty({ description: 'Moves the student plays from memory.' }) studentMoves: number
  @ApiProperty({ type: ReviewLessonDto }) lesson: ReviewLessonDto
}

export class DueReviewDto {
  @ApiProperty({ type: String, format: 'date-time' }) nextReview: string
  @ApiProperty({ example: 2.36, description: 'SM-2 easiness factor: below the initial 2.5 once an answer was imperfect.' })
  easinessFactor: number
  @ApiProperty({ example: 6, description: 'Days it was away: its interval, or the days since the last practice when a game brought it back.' }) daysAway: number
  @ApiProperty({ type: ReviewExerciseDto }) exercise: ReviewExerciseDto
}

class ReviewKindCountDto {
  @ApiProperty() total: number
  @ApiProperty() due: number
}

class ReviewKindsDto {
  @ApiProperty({ type: ReviewKindCountDto, description: "A lesson's main line." }) LINE: ReviewKindCountDto
  @ApiProperty({ type: ReviewKindCountDto }) TRAP: ReviewKindCountDto
}

class ReviewDeckCourseDto {
  @ApiProperty() slug: string
  @ApiProperty() name: string
  @ApiProperty({ enum: ['pt', 'en', 'es'] }) language: 'pt' | 'en' | 'es'
  @ApiProperty() total: number
  @ApiProperty() due: number
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) nextReview: string | null
  @ApiProperty({ type: ReviewKindsDto }) kinds: ReviewKindsDto
}

export class ReviewDeckDto {
  @ApiProperty() total: number
  @ApiProperty() due: number
  @ApiProperty({ type: String, format: 'date-time', nullable: true, description: 'The next card not due yet.' }) nextReview: string | null
  @ApiProperty({ type: [ReviewDeckCourseDto] }) courses: ReviewDeckCourseDto[]
}
