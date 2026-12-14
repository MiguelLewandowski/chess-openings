import { ApiProperty } from '@nestjs/swagger'
import { IsEmail, IsIn, IsOptional } from 'class-validator'
import { LANGUAGES, type Language } from '@chess-openings/domain'

export class ForgotPasswordDto {
  @ApiProperty({ example: 'student@example.com' })
  @IsEmail({}, { message: 'Enter a valid e-mail address.' })
  email: string

  // The interface language of the page that asked: the e-mail goes out in it.
  @ApiProperty({ enum: LANGUAGES, required: false, default: 'pt' })
  @IsOptional()
  @IsIn(LANGUAGES)
  language?: Language
}
