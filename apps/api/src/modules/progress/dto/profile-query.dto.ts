import { ApiPropertyOptional } from '@nestjs/swagger'
import { IsIn, IsOptional } from 'class-validator'
import { LANGUAGES, type Language } from '@chess-openings/domain'

export class ProfileQueryDto {
  @ApiPropertyOptional({ enum: ['rules'], description: 'The student already knows how the pieces move: the next lesson is from an opening, not from a tutorial.' })
  @IsOptional()
  @IsIn(['rules'])
  skip?: 'rules'

  @ApiPropertyOptional({ enum: LANGUAGES, description: "The reader's language: among the books not started, those written in it come first." })
  @IsOptional()
  @IsIn(LANGUAGES)
  locale?: Language
}
