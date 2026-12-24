import { ApiProperty } from '@nestjs/swagger'
import { IsBoolean, IsString, MaxLength, MinLength } from 'class-validator'

export class ReminderTokenDto {
  @ApiProperty({ description: 'The signed token from the link in the reminder e-mail' })
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  token: string
}

export class ReminderPreferenceDto {
  @ApiProperty({ description: 'Whether the study reminder e-mail is on', example: true })
  @IsBoolean()
  enabled: boolean
}

export class ReminderStateDto {
  @ApiProperty({ description: 'Whether the study reminder e-mail is on', example: false })
  enabled: boolean

  @ApiProperty({ description: 'Whether to ask the student: an account that never chose, where the reminder does go out', example: true })
  ask: boolean
}
