import { Module } from '@nestjs/common'
import { LichessGamesSource } from './services/lichess-games.source'
import { ChessComGamesSource } from './services/chesscom-games.source'

// One client per platform for the whole API: the diagnosis and "learn from your mistakes" share
// its queue (both platforms ask for one request at a time), its 429 cooldown and its cache.
@Module({
  providers: [LichessGamesSource, ChessComGamesSource],
  exports: [LichessGamesSource, ChessComGamesSource],
})
export class GameSourcesModule {}
