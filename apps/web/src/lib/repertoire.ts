import { Chess } from 'chess.js'
import {
  FACTS_SHOWN,
  NEW_ANSWERS_PER_DAY,
  OPPONENTS,
  isCostlyMove,
  chesscomRange,
  type GamePlatform,
  type MoveFact,
  type MoveSummary,
  type OfferedAnswer,
  type PieceColor,
  type RatingBand,
  type RatingRead,
  type RepeatedMove,
  type RepertoireCard,
  type RepertoireGapDetail,
  type RepertoirePage,
} from '@chess-openings/domain'
import type { Square } from '@/lib/board/squares'
import type { Moves } from '@/lib/board/hand'
import { ChessWrapper } from '@/lib/chess'
import { sanToLanguage } from '@/lib/notation-words'
import { format, formatNumber, plural } from '@/i18n/format'
import type { Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'

type Text = Messages['repertoire']

// "1.d4", "1...d5": the move played after `ply` others.
export function numbered(ply: number, san: string, locale: Locale): string {
  return `${Math.floor(ply / 2) + 1}${ply % 2 === 0 ? '.' : '...'}${sanToLanguage(san, locale)}`
}

// "1.d4 d5 2.c4".
export function lineText(line: readonly string[], locale: Locale): string {
  return line.map((san, ply) => (ply % 2 === 0 ? numbered(ply, san, locale) : sanToLanguage(san, locale))).join(' ')
}

// The way to a move of the student's and the move itself, as the board of an exercise plays them.
export function practiceTree({ color, line, san }: RepertoireCard): MoveSummary[] {
  const game = new Chess()
  return [...line, san].map((move, ply) => ({
    id: `m${ply}`,
    parentId: ply === 0 ? null : `m${ply - 1}`,
    san: game.move(move).san,
    fen: game.fen(),
    isOpponentResponse: (ply % 2 === 0) !== (color === 'white'),
  }))
}

export interface BoardAfter {
  fen: string
  lastMove: readonly [Square, Square] | null
  // Where the side to move may go, and what each move is called.
  moves: Moves
  sanOf: (from: Square, to: Square) => string | null
}

export function boardAfter(line: readonly string[]): BoardAfter {
  const game = new Chess()
  for (const san of line) game.move(san)
  const last = game.history({ verbose: true }).at(-1)
  const fen = game.fen()
  return {
    fen,
    lastMove: last ? [last.from, last.to] : null,
    moves: ChessWrapper.getLegalMovesMap(fen),
    // A pawn that gets to the last rank this early becomes a queen.
    sanOf: (from, to) => ChessWrapper.playMove(fen, { from, to, promotion: 'q' })?.moveDetails.san ?? null,
  }
}

// Past this the way to the position no longer fits a sentence: the board shows it.
const LINE_IN_TITLE = 3

// The gap as something that will happen to the student: how many of the next 20 opponents, or one
// in how many when it is less than one and a half of them.
export function gapTitle(t: Text, locale: Locale, color: PieceColor, { line, reach }: Pick<RepertoireGapDetail, 'line' | 'reach'>): string {
  if (line.length === 0) return t.gap.first
  const opponents = Math.round(reach * OPPONENTS)
  const [forms, count] = opponents >= 2 ? [t.gap.many, opponents] : [t.gap.rare, Math.round(1 / reach)]
  const before = line.slice(0, -1)
  const template = before.length === 0 ? forms.play : before.length <= LINE_IN_TITLE ? forms.after : forms.reach
  return format(template, {
    side: t.side.with[color],
    count: formatNumber(locale, count),
    move: numbered(line.length - 1, line[line.length - 1], locale),
    line: lineText(before, locale),
  })
}

function factText(t: Text['facts'], fact: MoveFact): string {
  switch (fact.kind) {
    case 'castles':
    case 'claims-center':
      return t[fact.kind]
    case 'develops':
      return t.develops[fact.piece]
    case 'attacks':
    case 'takes':
      return format(t[fact.kind], { piece: t.pieces[fact.piece], square: fact.square })
    default:
      return format(t[fact.kind], { square: fact.square })
  }
}

// What the move does, in one sentence. First what it has to do with what the student already plays:
// that is one thing less to learn. Null when nothing was checked about it.
export function answerIdea(t: Text, locale: Locale, { setup, joins, facts }: Pick<OfferedAnswer, 'setup' | 'joins' | 'facts'>, ply: number): string | null {
  if (setup) return setup.courseName ? format(t.answers.setup, { course: setup.courseName }) : t.answers.setupOwn
  if (joins) {
    const move = numbered(ply + 1, joins.san, locale)
    return joins.courseName ? format(t.answers.joins, { move, course: joins.courseName }) : format(t.answers.joinsOwn, { move })
  }
  const [first, second] = facts.slice(0, FACTS_SHOWN).map((fact) => factText(t.facts, fact))
  if (!first) return null
  const text = second ? format(t.facts.and, { first, second }) : first
  return `${text[0].toUpperCase()}${text.slice(1)}.`
}

// The same percentage a player of the band would find in the explorer; none over few games.
export function shareText(t: Text['answers'], locale: Locale, { answers, volume }: Pick<RepertoireGapDetail, 'answers' | 'volume'>, { share }: Pick<OfferedAnswer, 'share'>): string | null {
  if (volume !== 'enough') return null
  const most = answers.length > 1 && answers.every((other) => other.share <= share)
  return format(most ? t.most : t.share, { share: formatNumber(locale, share, { style: 'percent', maximumFractionDigits: 0 }) })
}

export interface OwnMove {
  // `costly` is to confirm before keeping: it gives away a pawn or more. `unknown`: nobody evaluated it.
  verdict: 'sound' | 'costly' | 'unknown'
  text: string
}

export function judgeOwnMove(t: Text['own'], locale: Locale, san: string, { checked, line }: Pick<RepertoireGapDetail, 'checked' | 'line'>): OwnMove {
  const known = checked.find((move) => move.san === san)
  if (!known) return { verdict: 'unknown', text: t.unknown }
  if (!isCostlyMove(known.loss)) return { verdict: 'sound', text: t.sound }
  const loss = Math.round(known.loss * 10) / 10
  // Portuguese puts 1.1 with the singular; people do not.
  const pawns = format(loss === 1 ? t.pawns.one : t.pawns.other, { count: formatNumber(locale, loss) })
  return { verdict: 'costly', text: known.reply ? format(t.costly, { pawns, reply: numbered(line.length + 1, known.reply, locale) }) : format(t.costlyAlone, { pawns }) }
}

export interface NextGap {
  side: PieceColor
  // Enough for a day: enough answers, or nothing common left. Another one is still a click away.
  enough: boolean
}

// What to offer after an answer: the same side while something common is missing there, then the
// other one. Null when there is nothing left on either.
export function nextGap(page: RepertoirePage, side: PieceColor): NextGap | null {
  const other: PieceColor = side === 'white' ? 'black' : 'white'
  const next = [side, other].find((color) => page[color].gap?.essential) ?? [side, other].find((color) => page[color].gap)
  return next ? { side: next, enough: page.chosenToday >= NEW_ANSWERS_PER_DAY || !page[next].gap?.essential } : null
}

// The band in the numbers of who plays on Chess.com; null where nobody measured it.
export function chesscomText(t: Text['band'], band: RatingBand): string | null {
  const range = chesscomRange(band)
  if (!range) return null
  return range.to === null ? format(t.chesscom.above, { from: range.from }) : format(t.chesscom.between, { from: range.from, to: range.to })
}

export function sourceText(t: Text, locale: Locale, { games, band, date }: { games: number; band: RepertoirePage['band']; date: string }): string {
  return format(t.source.body, { games: plural(locale, games, t.source.games), band: t.band.names[band], date })
}

// "900 blitz on Chess.com is about 1360 on Lichess": what the last games say, always as an estimate.
export function ratingText(t: Text['games']['band'], locale: Locale, { speed, rating, games, lichess }: RatingRead, platform: GamePlatform): string {
  const template = platform === 'lichess' ? t.lichess : lichess === null ? t.chesscomOnly : t.chesscom
  return format(template, { games, speed: t.speeds[speed], rating: String(rating), lichess: String(lichess) })
}

// What the student plays in a position, as they would say it.
export function repeatedText(t: Text, locale: Locale, { color, line, san }: Pick<RepeatedMove, 'color' | 'line' | 'san'>): string {
  const { first, after, reach } = t.games.moves
  const template = line.length === 0 ? first : line.length <= LINE_IN_TITLE ? after : reach
  return format(template, { side: t.side.with[color], move: numbered(line.length, san, locale), line: lineText(line, locale) })
}

// The list without what only comes up behind the move at `at`.
export function withoutMove<T extends Pick<RepeatedMove, 'color' | 'line' | 'san'>>(moves: readonly T[], at: number): T[] {
  const { color, line, san } = moves[at]
  const way = [...line, san]
  return moves.filter((move, i) => i <= at || move.color !== color || !way.every((step, ply) => move.line[ply] === step))
}
