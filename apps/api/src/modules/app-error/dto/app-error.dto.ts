import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator'
import { ERROR_ORIGINS, type AppErrorList, type ErrorOrigin, type OpenAppError } from '@chess-openings/domain'

// The API's own failures do not come in by this door.
const WEB_ORIGINS = ERROR_ORIGINS.filter((origin) => origin !== 'api')

export class ReportFailureDto {
  @ApiProperty({ enum: WEB_ORIGINS })
  @IsIn(WEB_ORIGINS)
  origin: ErrorOrigin

  @ApiProperty({ example: '/lessons/[lessonId]', description: 'The route as the code writes it, or the name of the action.' })
  @IsString()
  @MaxLength(200)
  place: string

  @ApiProperty({ example: 'TypeError' })
  @IsString()
  @MaxLength(200)
  kind: string

  @ApiProperty({ description: 'Cleaned before it is kept: no e-mail, token, id nor quoted text.' })
  @IsString()
  @MaxLength(4_000)
  message: string

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(8_000)
  stack?: string

  @ApiPropertyOptional({ description: 'The commit the web server runs.' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  version?: string

  @ApiPropertyOptional({ description: 'To tell robots and people apart; not kept.' })
  @IsOptional()
  @IsString()
  @MaxLength(512)
  userAgent?: string
}

class OpenAppErrorDto implements OpenAppError {
  @ApiProperty() id: string
  @ApiProperty({ enum: ERROR_ORIGINS }) origin: ErrorOrigin
  @ApiProperty() place: string
  @ApiProperty() kind: string
  @ApiProperty() message: string
  @ApiProperty({ type: String, nullable: true }) trace: string | null
  @ApiProperty({ type: String, nullable: true }) version: string | null
  @ApiProperty() firstSeenAt: string
  @ApiProperty() lastSeenAt: string
  @ApiProperty() total: number
  @ApiProperty({ description: 'Times in the last 7 days.' }) lately: number
  @ApiProperty({ description: 'Different people in the last 7 days, counted once a day.' }) people: number
  @ApiProperty({ type: String, nullable: true }) returnedAt: string | null
}

export class AppErrorListDto implements AppErrorList {
  @ApiProperty({ type: [OpenAppErrorDto] }) errors: OpenAppErrorDto[]
  @ApiProperty() solved: number
}
