import { ApiProperty } from '@nestjs/swagger'
import { IsEmail, IsString } from 'class-validator'
import { NormalizedEmail } from '../../../common/normalized-email.decorator'

export class LoginDto {
  @ApiProperty({ example: 'student@example.com' })
  @NormalizedEmail()
  @IsEmail()
  email: string

  @ApiProperty({ example: 'securepass123' })
  @IsString()
  password: string
}
