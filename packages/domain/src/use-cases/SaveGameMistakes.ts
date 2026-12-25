import { MISTAKE_GAMES, MISTAKES_PER_GAME, MISTAKES_PER_IMPORT, isGameMistakeKind, isGameMistakePiece } from '../entities/GameMistake'
import { positionKey } from '../entities/GameStart'
import { reviewDueFrom } from '../entities/UserProgress'
import type { IGameMistakeRepository, NewGameMistake } from '../repositories/IGameMistakeRepository'
import type { IRepertoireReviewRepository } from '../repositories/IRepertoireReviewRepository'
import type { IGamePositions } from '../services/IGamePositions'
import type { GamePlatform, GameSpeed, IGameHistorySource, PlayedGame } from '../services/IGameHistorySource'
import { BROUGHT_BACK_LIMIT } from './CompareGameWithBook'
import type { FoundGameMistake, MistakeGames, SavedGameMistakes } from '../read-models/game-mistake.read-model'

// Bullet is played on reflex: its slips are the clock's, not a pattern worth training.
export const MISTAKE_SPEEDS: GameSpeed[] = ['blitz', 'rapid', 'classical']

export type GameSources = Record<GamePlatform, IGameHistorySource>

export interface SaveGameMistakesInput {
  userId: string
  platform: GamePlatform
  username: string
  found: FoundGameMistake[]
}

// The recent games of a player, whole, for the browser to analyse. Nothing is stored.
export class LoadMistakeGames {
  constructor(private readonly sources: GameSources) {}

  async execute(platform: GamePlatform, username: string, gaveUp?: () => boolean): Promise<MistakeGames> {
    const history = await this.sources[platform].recentGames({ username, maxGames: MISTAKE_GAMES, speeds: MISTAKE_SPEEDS, wholeGames: true, gaveUp })
    return {
      platform,
      username,
      partial: !history.complete,
      games: history.games.map((g) => ({
        id: g.id,
        url: g.url,
        playedAt: g.playedAt,
        speed: g.speed,
        playerColor: g.playerColor,
        moves: g.moves,
        evals: g.plyEvals ?? null,
      })),
    }
  }
}

// Turns what the browser found into the student's cards. The browser ran the engine, so the
// server cannot re-judge how much a move lost; what it can, it checks against the real game it
// reads itself from the platform: the game is one of the player's recent ones, the move is the
// player's, the position comes from replaying the game (never from the browser) and the better
// move is legal and not the one played. A made-up position never becomes a card.
// Where the student already has an answer and played another move, that answer is what they forgot:
// its review comes sooner, and no second card asks about the same position.
export class SaveGameMistakes {
  constructor(
    private readonly sources: GameSources,
    private readonly positions: IGamePositions,
    private readonly repo: IGameMistakeRepository,
    private readonly repertoire: IRepertoireReviewRepository,
  ) {}

  async execute({ userId, platform, username, found }: SaveGameMistakesInput, now: Date = new Date()): Promise<SavedGameMistakes> {
    const history = await this.sources[platform].recentGames({ username, maxGames: MISTAKE_GAMES, speeds: MISTAKE_SPEEDS, wholeGames: true })
    const games = new Map(history.games.map((g) => [g.id, g]))

    const accepted: (NewGameMistake & { game: PlayedGame })[] = []
    const refused = { gameGone: 0, notConfirmed: 0, overLimit: 0 }
    const seen = new Set<string>()
    const perGame = new Map<string, number>()
    for (const mistake of found) {
      const key = `${mistake.gameId}:${mistake.ply}`
      const game = games.get(mistake.gameId)
      if (!game) {
        refused.gameGone++
        continue
      }
      const card = seen.has(key) ? null : this.check(platform, game, mistake)
      if (!card) {
        refused.notConfirmed++
        continue
      }
      if (accepted.length >= MISTAKES_PER_IMPORT || (perGame.get(game.id) ?? 0) >= MISTAKES_PER_GAME) {
        refused.overLimit++
        continue
      }
      seen.add(key)
      perGame.set(game.id, (perGame.get(game.id) ?? 0) + 1)
      accepted.push({ ...card, game })
    }

    const forgotten = await this.bringForward(userId, accepted, now)
    const cards = accepted.filter((_, i) => !forgotten.has(i)).map(({ game: _game, ...card }) => card)
    const saved = cards.length > 0 ? await this.repo.saveNew(userId, cards) : 0
    return { saved, inRepertoire: forgotten.size, rejected: found.length - accepted.length, refused }
  }

  // The indexes of the mistakes in positions the student has an answer for.
  private async bringForward(userId: string, mistakes: readonly { game: PlayedGame; fen: string; playedSan: string }[], now: Date): Promise<ReadonlySet<number>> {
    const forgotten = new Set<number>()
    if (mistakes.length === 0) return forgotten
    const reviews = await this.repertoire.findReviews(userId, mistakes.map(({ game, fen }) => ({ color: game.playerColor, key: positionKey(fen) })))
    const tomorrow = reviewDueFrom(now, 1)
    const brought = new Set<string>()
    for (const [i, { game, playedSan }] of mistakes.entries()) {
      const review = reviews[i]
      // The move of the repertoire itself went wrong: nothing was forgotten.
      if (!review || review.san === playedSan) continue
      forgotten.add(i)
      const id = review.card.kind === 'own' ? review.card.moveId : review.card.exerciseId
      // Practised after that game, or due by tomorrow anyway: the schedule already knows.
      if (new Date(game.playedAt) <= review.seenAt || review.nextReview <= tomorrow || brought.has(id) || brought.size >= BROUGHT_BACK_LIMIT) continue
      brought.add(id)
      await this.repertoire.bringForward(userId, review.card, tomorrow, now)
    }
    return forgotten
  }

  private check(platform: GamePlatform, game: PlayedGame, mistake: FoundGameMistake): NewGameMistake | null {
    if (!Number.isInteger(mistake.ply) || mistake.ply < 0) return null
    if (!isGameMistakeKind(mistake.kind) || (mistake.piece !== null && !isGameMistakePiece(mistake.piece))) return null
    // White plays the even plies.
    const studentPlies = game.playerColor === 'white' ? 0 : 1
    if (mistake.ply % 2 !== studentPlies) return null

    const position = this.positions.positionBefore(game.moves, mistake.ply)
    if (!position) return null
    const best = this.positions.legalMove(position.fen, mistake.bestMove)
    if (!best || best.uci === position.uci) return null

    return {
      platform,
      gameId: game.id,
      gameUrl: game.url,
      ply: mistake.ply,
      fen: position.fen,
      playedMove: position.uci,
      playedSan: position.san,
      bestMove: best.uci,
      bestSan: best.san,
      kind: mistake.kind,
      piece: mistake.piece,
    }
  }
}
