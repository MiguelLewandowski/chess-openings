import { ApiProperty } from '@nestjs/swagger'
import { ArrayMaxSize, IsArray, IsUUID, Matches } from 'class-validator'

export class SafetyAttemptDto {
  @ApiProperty({ example: ['e5', 'c3'], description: 'The squares the student tapped (empty: "nothing is in danger").' })
  @IsArray()
  // Never more than the pieces of one side.
  @ArrayMaxSize(16)
  @Matches(/^[a-h][1-8]$/, { each: true })
  squares: string[]

  @ApiProperty({ description: 'Names the answer: a resend with the same id returns the first result.' })
  @IsUUID()
  attemptId: string
}
