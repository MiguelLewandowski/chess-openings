import { GAME_LADDER, isBotRung, type LadderPlace } from '@chess-openings/domain'
import { format } from '@/i18n/format'
import type { Messages } from '@/i18n/messages'
import { playHref, type PlayBackLink, type SparringColor } from './sparring'
import { opponentKey, type GameLevelKey } from './sparring-bot'

// The ladder of free games on the web side: its sentences, the two rows of Bento's pieces, and
// where the next game is. The rungs and the climbing are the domain's (GameLadder).

type T = Messages
type LadderText = T['gameEnd']['ladder']

const giftOf = (m: LadderText, key: string): string | null => (m.gifts as Record<string, string>)[key] ?? null

// What comes with the wins still missing.
export function aheadWords(t: T, place: LadderPlace): string | null {
  const m = t.gameEnd.ladder
  if (!place.next) return null
  const missing = place.winsToGo > 1 ? 'two' : 'one'
  const gift = giftOf(m, place.next.key)
  if (gift) return format(m.ahead.gift[missing], { gift })
  if (isBotRung(place.rung + 1)) return m.ahead.sharper[missing]
  return format(m.ahead.opponent[missing], { opponent: t.chess.sparring.opponents[opponentKey(place.next.level)] })
}

// Said once, at the end of the game that changed the rung.
export function changeWords(t: T, from: number, place: LadderPlace): string {
  const m = t.gameEnd.ladder
  const up = place.rung > from
  const words = up ? m.up : m.down
  const gift = giftOf(m, GAME_LADDER[up ? place.rung : from].key)
  const opponent = t.chess.sparring.opponents[opponentKey(place.level)]
  return gift ? format(words.gift, { gift }) : isBotRung(Math.max(from, place.rung)) ? words.sharper : format(words.opponent, { opponent })
}

// The two rows of pieces, for who does not see them.
export function armyWords(t: T, place: LadderPlace): string {
  const m = t.gameEnd.ladder
  const pieces = (m.has as Record<string, string>)[place.key] ?? m.has.all
  const gift = place.next && (m.gets as Record<string, string>)[place.next.key]
  return gift ? format(m.armyNext, { pieces, gift }) : format(m.army, { pieces })
}

export type ArmyRole = 'p' | 'n' | 'b' | 'r' | 'q' | 'k'
export interface ArmyPiece {
  role: ArmyRole
  state: 'has' | 'arrives' | 'missing'
}

const BACK_ROW: readonly ArmyRole[] = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r']
const squares = (rank: string) => rank.replace(/\d/g, (empty) => ' '.repeat(Number(empty)))

// Bento's sixteen pieces where they stand on the board, his first row on top: the ones he has, the
// ones that came with this rung (`from`: the rung before), and the ones he does not have yet.
export function armyRows(rung: number, from = rung): ArmyPiece[][] {
  const [now, before] = [rung, from].map((r) => GAME_LADDER[r].startFen.split('/').slice(0, 2).map(squares))
  return [BACK_ROW, Array<ArmyRole>(8).fill('p')].map((row, rank) =>
    row.map((role, file) => ({
      role,
      state: now[rank][file] !== role ? 'missing' : before[rank][file] === role ? 'has' : 'arrives',
    })),
  )
}

const fromQuery = (back: PlayBackLink) => (back.target === 'openings' ? undefined : back.href)

export function chooseOpponentHref(level: GameLevelKey, back: PlayBackLink): string {
  const from = fromQuery(back)
  return `/play?trocar&level=${opponentKey(level)}${from ? `&from=${encodeURIComponent(from)}` : ''}`
}

// Where the student plays next once the rung changed in a game of the list: the ladder page, or
// a game against the opponent of that rung.
export function placeHref(place: LadderPlace, player: SparringColor, back: PlayBackLink): string {
  const from = fromQuery(back)
  if (isBotRung(place.rung)) return `/play${from ? `?from=${encodeURIComponent(from)}` : ''}`
  return playHref({ color: player, level: place.level, from })
}

