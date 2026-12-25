import { NotFoundException, ServiceUnavailableException } from '@nestjs/common'
import { GameSourceUnavailableError, PlayerNotFoundError } from '@chess-openings/domain'

// What reading a player's games may answer instead of games. Stable codes, not sentences: the web
// writes the message in the reader's language.
export async function answeringForThePlatform<T>(read: () => Promise<T>): Promise<T> {
  try {
    return await read()
  } catch (error) {
    if (error instanceof PlayerNotFoundError) throw new NotFoundException({ code: 'PLAYER_NOT_FOUND', message: 'Player not found.' })
    if (error instanceof GameSourceUnavailableError) {
      throw new ServiceUnavailableException({ code: 'SOURCE_UNAVAILABLE', message: 'The game source did not answer.', retryAfterSeconds: error.retryAfterSeconds })
    }
    throw error
  }
}
