import { ApiProperty } from '@nestjs/swagger'
import { IsEmail, IsOptional, IsString, MaxLength, MinLength } from 'class-validator'
import { MAX_NAME_LENGTH } from '@chess-openings/domain'
import { NormalizedEmail } from '../../../common/normalized-email.decorator'

export class RegisterDto {
  @ApiProperty({ example: 'student@example.com' })
  @NormalizedEmail()
  @IsEmail({}, { message: 'Enter a valid e-mail address.' })
  email: string

  // 8 characters keeps accounts from being trivially guessable; the reset flow uses the same floor.
  @ApiProperty({ example: 'securepass123', minLength: 8 })
  @IsString()
  @MinLength(8, { message: 'Password must be at least 8 characters long.' })
  password: string

  // Documented as optional and typed as optional, but @IsString() alone rejected a missing
  // name — registering without one returned 400.
  @ApiProperty({ example: 'João Silva', required: false })
  @IsOptional()
  @IsString()
  @MaxLength(MAX_NAME_LENGTH)
  name?: string
}
