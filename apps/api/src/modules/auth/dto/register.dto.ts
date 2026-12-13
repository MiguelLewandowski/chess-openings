import { ApiProperty } from '@nestjs/swagger'
import { IsEmail, IsOptional, IsString, MinLength } from 'class-validator'

export class RegisterDto {
  @ApiProperty({ example: 'student@example.com' })
  @IsEmail({}, { message: 'Enter a valid e-mail address.' })
  email: string

  // There is no password recovery flow yet, so the floor is 8 characters to keep accounts
  // from being trivially guessable while testers cannot reset on their own.
  @ApiProperty({ example: 'securepass123', minLength: 8 })
  @IsString()
  @MinLength(8, { message: 'Password must be at least 8 characters long.' })
  password: string

  // Documented as optional and typed as optional, but @IsString() alone rejected a missing
  // name — registering without one returned 400.
  @ApiProperty({ example: 'João Silva', required: false })
  @IsOptional()
  @IsString()
  name?: string
}
