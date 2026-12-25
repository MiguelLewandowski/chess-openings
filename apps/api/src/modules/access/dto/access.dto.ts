import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Type } from 'class-transformer'
import { IsDate, IsEmail, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator'
import { ACCESS_MODES, MAX_ACCESS_CODE_BATCH, type AccessCodeStatus, type AccessMode } from '@chess-openings/domain'
import { NormalizedEmail } from '../../../common/normalized-email.decorator'

export class RedeemAccessCodeDto {
  @ApiProperty({ example: 'ABCD-EFGH-JKMN', description: 'As typed: case, spaces and hyphens do not matter.' })
  @IsString()
  @MinLength(1)
  @MaxLength(40)
  code: string
}

export class RedeemAccessCodeResponseDto {
  @ApiProperty({ example: 'defesa-siciliana', description: 'The course: a family slug, or an opening slug.' }) course: string
  @ApiProperty({ example: 'Defesa Siciliana' }) courseName: string
  @ApiProperty({ description: 'True when the student already had the course: no use of the code was spent.' })
  alreadyHadAccess: boolean
}

export class AccessCodePreviewDto {
  @ApiProperty({ example: 'defesa-siciliana', description: 'The course: a family slug, or an opening slug.' }) course: string
  @ApiProperty({ enum: ['ready', 'expired', 'used', 'refunded'] }) status: AccessCodeStatus
}

export class GenerateAccessCodesDto {
  @ApiProperty({ example: 'defesa-siciliana' })
  @IsString()
  @MinLength(1)
  course: string

  @ApiProperty({ example: 100, minimum: 1, maximum: MAX_ACCESS_CODE_BATCH })
  @IsInt()
  @Min(1)
  @Max(MAX_ACCESS_CODE_BATCH)
  count: number

  @ApiProperty({ example: 1, minimum: 1, description: 'How many students each code can unlock.' })
  @IsInt()
  @Min(1)
  @Max(100_000)
  maxUses: number

  @ApiPropertyOptional({ example: '2027-01-31T23:59:59Z', description: 'Codes stop working after this moment.' })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  expiresAt?: Date

  @ApiPropertyOptional({ example: 'lote Gumroad do criador X' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  note?: string
}

export class AccessCodeDto {
  @ApiProperty({ example: 'ABCD-EFGH-JKMN' }) code: string
  @ApiProperty() course: string
  @ApiProperty() maxUses: number
  @ApiProperty() usedCount: number
  @ApiProperty({ nullable: true, type: String, format: 'date-time' }) expiresAt: Date | null
  @ApiProperty({ nullable: true, type: String }) note: string | null
  @ApiProperty({ type: String, format: 'date-time' }) createdAt: Date
  @ApiProperty({ type: [String], description: 'E-mails of the students who redeemed it.' }) redeemedBy: string[]
}

export class ListAccessCodesQueryDto {
  @ApiProperty({ example: 'defesa-siciliana' })
  @IsString()
  @MinLength(1)
  course: string
}

export class CourseAccessModeDto {
  @ApiProperty({ enum: ACCESS_MODES })
  @IsIn(ACCESS_MODES)
  mode: AccessMode

  @ApiPropertyOptional({ example: 2, description: 'Lessons open to everyone in a paid course.' })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  freeLessonCount?: number
}

export class CourseAccessGrantDto {
  @ApiProperty({ example: 'aluno@example.com' })
  @NormalizedEmail()
  @IsEmail()
  email: string

  @ApiProperty({ example: 'defesa-siciliana' })
  @IsString()
  @MinLength(1)
  course: string
}
