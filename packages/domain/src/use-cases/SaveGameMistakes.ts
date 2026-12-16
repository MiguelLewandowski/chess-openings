import { MISTAKE_GAMES, MISTAKES_PER_GAME, MISTAKES_PER_IMPORT, isGameMistakeKind, isGameMistakePiece } from '../entities/GameMistake'
import type { IGameMistakeRepository, NewGameMistake } from '../repositories/IGameMistakeRepository'
import type { IGamePositions } from '../services/IGamePositions'
import type { GamePlatform, GameSpeed, IGameHistorySource, PlayedGame } from '../services/IGameHistorySource'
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
export class SaveGameMistakes {
  constructor(
    private readonly sources: GameSources,
    private readonly positions: IGamePositions,
    private readonly repo: IGameMistakeRepository,
  ) {}

  async execute({ userId, platform, username, found }: SaveGameMistakesInput): Promise<SavedGameMistakes> {
    const history = await this.sources[platform].recentGames({ username, maxGames: MISTAKE_GAMES, speeds: MISTAKE_SPEEDS, wholeGames: true })
    const games = new Map(history.games.map((g) => [g.id, g]))

    const accepted: NewGameMistake[] = []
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
      accepted.push(card)
    }

    const saved = accepted.length > 0 ? await this.repo.saveNew(userId, accepted) : 0
    return { saved, rejected: found.length - accepted.length, refused }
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
