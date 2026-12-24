import { ApiPropertyOptional } from '@nestjs/swagger'
import { IsOptional, IsString, MaxLength } from 'class-validator'

export class DeleteAccountDto {
  @ApiPropertyOptional({ description: 'The password of the account. A guest has none and leaves it out.' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  password?: string
}
