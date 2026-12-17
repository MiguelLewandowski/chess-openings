import { ApiPropertyOptional } from '@nestjs/swagger'
import { IsIn, IsOptional } from 'class-validator'

export class TrailQueryDto {
  @ApiPropertyOptional({ enum: ['rules'], description: 'The student already knows how the pieces move: the next step starts at phase 1.' })
  @IsOptional()
  @IsIn(['rules'])
  skip?: 'rules'
}
