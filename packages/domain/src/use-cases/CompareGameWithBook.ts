import { bookDeparture, type BookDeparture, type GamePly } from '../entities/GameBook'
import { reviewDueFrom } from '../entities/UserProgress'
import type { IGameBookRepository } from '../repositories/IGameBookRepository'

// Games may bring back a few lines, never a pile: past this many still waiting, the end of the
// game tells the move and leaves the schedule alone.
export const BROUGHT_BACK_LIMIT = 3

export interface GameBookResult extends BookDeparture {
  // The review the game brings forward, for the caller to persist; null when none.
  comesBack: { exerciseId: string; nextReview: Date } | null
}

// The end of a game: where the student left the book. A studied line forgotten in a game is a line
// to review tomorrow, or sooner if it was due sooner; a move as good as the book's costs nothing.
export class CompareGameWithBook {
  constructor(private readonly book: IGameBookRepository) {}

  async execute({ userId, player, plies }: { userId: string; player: 'white' | 'black'; plies: readonly GamePly[] }, now: Date = new Date()): Promise<GameBookResult | null> {
    const departure = bookDeparture(plies, await this.book.findLessons(userId, player))
    if (!departure) return null
    if (departure.kind !== 'left') return { ...departure, comesBack: null }

    const { exerciseId } = departure.lesson
    const [due, waiting] = await Promise.all([this.book.findNextReview(userId, exerciseId), this.book.countBroughtBack(userId)])
    if (!due || waiting >= BROUGHT_BACK_LIMIT) return { ...departure, comesBack: null }
    const tomorrow = reviewDueFrom(now, 1)
    return { ...departure, comesBack: { exerciseId, nextReview: due < tomorrow ? due : tomorrow } }
  }
}
