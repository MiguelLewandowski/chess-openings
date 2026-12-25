import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Transform } from 'class-transformer'
import { ArrayMaxSize, IsArray, IsIn, IsOptional, IsString, IsUrl, Matches, MaxLength, MinLength, ValidateIf } from 'class-validator'
import { CourseOfferDto, OpeningDetailDto } from '../../opening/dto/opening-response.dto'
import { ACCESS_MODES, COURSE_STATUSES, LANGUAGES, MAX_PREVIEW_NOTE, type AccessMode, type CourseStatus, type Language } from '@chess-openings/domain'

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

// Only https: the address becomes a link of the page. A blank field clears it.
const HTTPS = { protocols: ['https'], require_protocol: true }
const filled = (_: object, value: unknown) => value !== undefined && value !== ''

export class EditOfferDto {
  @ApiPropertyOptional({ example: 'Professor Exemplo' }) @IsOptional() @IsString() @MaxLength(80) authorName?: string

  @ApiPropertyOptional({ description: 'A small picture as a data: address (the admin page shrinks it).' })
  @ValidateIf(filled)
  @MaxLength(40_000)
  @Matches(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/)
  authorPhoto?: string

  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(400) authorBio?: string

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(4)
  @IsUrl(HTTPS, { each: true })
  @MaxLength(300, { each: true })
  authorLinks?: string[]

  @ApiPropertyOptional({ example: 'https://loja.exemplo.com/curso' }) @ValidateIf(filled) @IsUrl(HTTPS) @MaxLength(500) buyUrl?: string
  @ApiPropertyOptional({ example: 'R$ 10' }) @IsOptional() @IsString() @MaxLength(40) priceText?: string
}

export class LessonVideoDto {
  @ApiProperty({ description: 'Address of the video; blank removes it.' }) @ValidateIf(filled) @IsUrl(HTTPS) @MaxLength(500) videoUrl: string
}

export class LessonWithVideoDto {
  @ApiProperty() id: string
  @ApiProperty() title: string
  @ApiProperty({ type: String, nullable: true }) videoUrl: string | null
}

export class CourseContentDto {
  @ApiProperty({ type: CourseOfferDto, nullable: true }) offer: CourseOfferDto | null
  @ApiProperty({ type: [LessonWithVideoDto] }) lessons: LessonWithVideoDto[]
}

export class CoursePreviewDto extends CourseStatusDto {
  @ApiProperty({ example: 'defesa-siciliana' }) course: string
  @ApiProperty({ type: OpeningDetailDto, nullable: true, description: 'The draft, as its own page shows it; null once published.' })
  book: OpeningDetailDto | null
}

export class PreviewNoteDto {
  @ApiProperty() @IsString() @MaxLength(60) lessonId: string
  @ApiPropertyOptional({ example: '4.Cf3', description: 'The move on the board, as the page writes it.' }) @IsOptional() @IsString() @MaxLength(20) move?: string
  @ApiPropertyOptional({ description: 'The position on the board, to quote what the lesson says there.' }) @IsOptional() @IsString() @MaxLength(100) fen?: string
  @ApiProperty() @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value)) @IsString() @MinLength(1) @MaxLength(MAX_PREVIEW_NOTE) text: string
}
