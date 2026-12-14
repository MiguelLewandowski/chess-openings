import { Chess } from 'chess.js'
import type { OpeningWeakness, PieceColor } from '@chess-openings/domain'
import { format } from '@/i18n/format'
import type { Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'
import { fenAfterMoves, numberedLine, openingLabel, openingOwner, percent } from './diagnosis'
import { sanToLanguage } from './notation-words'
import { marginVerdict } from './diagnosis-visual'

type DiagnosisText = Messages['diagnosis']

// "Defesa Francesa" → "Francesa", "French Defence" → "French": the name players say. Only when
// what remains is still a name ("Abertura do Bispo" keeps its first word).
const LEADING_WORD = /^(Defesa|Abertura|Defensa|Apertura) (?=\p{Lu})/u
const TRAILING_WORD = / (Defence|Defense)$| (Opening|Game)$/

export function shortOpening(family: string, locale: Locale): { name: string; article: string } | null {
  const { name, article } = openingLabel(family, locale)
  if (!article) return null
  if (locale === 'en') {
    const short = name.replace(TRAILING_WORD, (match, defence) => (defence || !/'s$/.test(name.slice(0, -match.length)) ? '' : match))
    return { name: short, article }
  }
  return { name: name.replace(LEADING_WORD, ''), article }
}

export interface BoardMove {
  from: string
  to: string
  label: string
}

export interface Lesson {
  // null when the name does not allow the sentence ("Sua ..."): the page keeps its own headline.
  title: string | null
  fen: string
  orientation: PieceColor
  sideToMove: PieceColor
  played: BoardMove
  course: BoardMove
  line: string
  lede: string
  notePlayed: string
  noteCourse: string
}

const FEMININE = new Set(['a', 'la'])

function squares(fen: string, san: string): { from: string; to: string } | null {
  try {
    const move = new Chess(fen).move(san)
    return { from: move.from, to: move.to }
  } catch {
    return null
  }
}

export function moveLabel(ply: number, san: string, locale: Locale, mark: string): string {
  const number = Math.floor(ply / 2) + 1
  return `${number}${ply % 2 === 0 ? '.' : '...'}${sanToLanguage(san, locale)}${mark}`
}

/**
 * The position where the player most often leaves the course, as a chess book would show it:
 * the board before their move, their move and the course's, and a title that says on which
 * move the opening is lost. Only from measured data: no comment on why a move is worse.
 */
export function lessonOf(weakness: OpeningWeakness, t: DiagnosisText, locale: Locale): Lesson | null {
  const deviation = weakness.course?.deviation
  if (!deviation || deviation.courseMoves.length === 0) return null

  const ply = deviation.line.length
  const fen = fenAfterMoves(deviation.line)
  const played = squares(fen, deviation.played)
  const courseSan = deviation.courseMoves[0]
  const course = squares(fen, courseSan)
  if (!played || !course) return null

  const v = t.visual
  const moveNumber = Math.floor(ply / 2) + 1
  const ordinals = [v.ordinal1, v.ordinal2, v.ordinal3, v.ordinal4, v.ordinal5, v.ordinal6, v.ordinal7, v.ordinal8, v.ordinal9, v.ordinal10]
  const move = ordinals[moveNumber - 1] ?? format(v.ordinalOther, { n: moveNumber })

  const short = shortOpening(weakness.family, locale)
  const owner = openingOwner(weakness.family)
  // "Se perde" only when the whole 95% band is below the rating's prediction; otherwise the
  // title would convict and the line under it ("could still be chance") take it back.
  const firm = marginVerdict(weakness) === 'below'
  let title: string | null = null
  if (short) {
    if (owner !== null && owner !== weakness.color) {
      title = format(firm ? v.lossAgainst : v.lossAgainstMaybe, { opening: `${short.article} ${short.name}`, move })
    } else {
      const feminine = FEMININE.has(short.article)
      const template = firm ? (feminine ? v.lossOwnF : v.lossOwnM) : feminine ? v.lossOwnMaybeF : v.lossOwnMaybeM
      title = format(template, { opening: short.name, move })
    }
  }

  const counts = { count: deviation.games, games: weakness.games }
  return {
    title,
    fen,
    orientation: weakness.color,
    sideToMove: ply % 2 === 0 ? 'white' : 'black',
    played: { ...played, label: moveLabel(ply, deviation.played, locale, '?!') },
    course: { ...course, label: moveLabel(ply, courseSan, locale, '!') },
    line: numberedLine(deviation.line, locale),
    lede: format(v.lede, { ...counts, score: percent(locale, weakness.score), expected: percent(locale, weakness.expectedScore) }),
    notePlayed: format(v.notePlayed, counts),
    noteCourse: v.noteCourse,
  }
}
