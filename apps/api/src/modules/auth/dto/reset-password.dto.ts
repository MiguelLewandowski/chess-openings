import { ApiProperty } from '@nestjs/swagger'
import { IsString, MaxLength, MinLength } from 'class-validator'
import { MIN_PASSWORD_LENGTH } from '@chess-openings/domain'

export class ResetPasswordDto {
  @ApiProperty({ description: 'The token from the link in the e-mail' })
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  token: string

  @ApiProperty({ example: 'securepass123', minLength: MIN_PASSWORD_LENGTH })
  @IsString()
  @MinLength(MIN_PASSWORD_LENGTH, { message: `Password must be at least ${MIN_PASSWORD_LENGTH} characters long.` })
  password: string
}
