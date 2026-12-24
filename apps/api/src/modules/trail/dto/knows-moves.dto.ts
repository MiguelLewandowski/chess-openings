import { ApiProperty } from '@nestjs/swagger'
import { IsIn } from 'class-validator'
import { KNOWS_MOVES, type KnowsMoves } from '@chess-openings/domain'

export class KnowsMovesDto {
  @ApiProperty({ enum: KNOWS_MOVES, description: 'Where the student answered: on the first visit ("library") or on the trail ("trail").' })
  @IsIn([...KNOWS_MOVES])
  from!: KnowsMoves
}
