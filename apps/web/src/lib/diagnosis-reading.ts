import { Chess } from 'chess.js'
import type { DiagnosisLead, LessonRef, NextStep, OpeningDiagnosis, OpeningStat, PieceColor } from '@chess-openings/domain'
import { format, formatNumber, plural } from '@/i18n/format'
import type { Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'
import { cardBoard } from './card-board'
import { colorLabel, courseHref, fenAfterMoves, numberedLine, numberedMove, openingLabel, openingOwner, openingWith, percent } from './diagnosis'
import { pointsText } from './diagnosis-visual'
import { lessonTitleParts } from './lesson-title'

// What the diagnosis says, for the page and for the share card alike: the headline, what the
// ratings predicted, the diagram and the next step. Every sentence is a count or a comparison
// the domain already judged; none of them says why a game was lost.

type DiagnosisText = Messages['diagnosis']

// "Defesa Francesa" → "a Francesa", "French Defence" → "the French": the name players say. Only
// when what remains is still a name ("Abertura do Bispo" keeps its first word).
const LEADING_WORD = /^(Defesa|Abertura|Defensa|Apertura) (?=\p{Lu})/u
const TRAILING_WORD = / (Defence|Defense)$| (Opening|Game)$/

export function shortOpening(family: string, locale: Locale): string {
  const { name, article } = openingLabel(family, locale)
  if (!article) return name
  const short =
    locale === 'en'
      ? name.replace(TRAILING_WORD, (match, defence) => (defence || !/'s$/.test(name.slice(0, -match.length)) ? '' : match))
      : name.replace(LEADING_WORD, '')
  return `${article} ${short}`
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/** A proven gap in points or, without one, the plain fact of the most played opening. */
export function headline({ kind, opening }: DiagnosisLead, t: DiagnosisText, locale: Locale): string {
  const v = t.visual
  const points = pointsText(opening.pointsDiff, t, locale)
  if (kind === 'weakness') return format(v.headlineWeak, { points, opening: openingWith(opening.family, opening.color, t.sentences, locale) })
  if (kind === 'strength') {
    return format(v.headlineStrong, { points, opening: capitalize(openingWith(opening.family, opening.color, t.sentences, locale)) })
  }
  const owner = openingOwner(opening.family)
  const template = owner === null ? v.headlineFactColor : owner === opening.color ? v.headlineFactOwn : v.headlineFactAgainst
  return format(template, {
    opening: shortOpening(opening.family, locale),
    color: colorLabel(opening.color, t.sentences),
    games: plural(locale, opening.games, t.sentences.games),
    score: percent(locale, opening.score),
  })
}

/** What the ratings predicted; with the player's own score too when the headline did not say it. */
export function expectation({ kind, opening }: DiagnosisLead, t: DiagnosisText, locale: Locale): string {
  return format(kind === 'fact' ? t.visual.ledeExpected : t.visual.ledeBoth, {
    games: plural(locale, opening.games, t.sentences.games),
    score: percent(locale, opening.score),
    expected: percent(locale, opening.expectedScore),
  })
}

/** Whether the gap says something, in one sentence. */
export function verdictSentence(stat: OpeningStat, minGames: number, t: DiagnosisText, locale: Locale): string {
  if (stat.verdict === 'below') return t.visual.verdictBelow
  if (stat.verdict === 'above') return t.visual.verdictAbove
  return stat.games < minGames
    ? format(t.visual.verdictFew, { games: plural(locale, stat.games, t.sentences.games) })
    : t.visual.verdictChance
}

export interface BoardMove {
  from: string
  to: string
  label: string
}

export interface Diagram {
  fen: string
  orientation: PieceColor
  // "" for the starting position.
  line: string
  caption: string | null
  // Where the player leaves the book, when it is a habit: their move, the book's, the counts.
  leaves: { played: BoardMove; course: BoardMove; lede: string; notePlayed: string; noteCourse: string } | null
}

function boardMove(fen: string, ply: number, san: string, locale: Locale): BoardMove | null {
  try {
    const { from, to } = new Chess(fen).move(san)
    return { from, to, label: numberedMove(ply, san, locale) }
  } catch {
    return null
  }
}

/**
 * The board next to the headline: the position where the player usually leaves the book or,
 * without such a habit, the one their games in the opening reach most.
 */
export function diagramOf({ opening }: DiagnosisLead, t: DiagnosisText, locale: Locale): Diagram {
  const v = t.visual
  const deviation = opening.course?.deviation
  if (deviation) {
    const ply = deviation.line.length
    const fen = fenAfterMoves(deviation.line)
    const played = boardMove(fen, ply, deviation.played, locale)
    const course = boardMove(fen, ply, deviation.courseMoves[0], locale)
    if (played && course) {
      const counts = { count: formatNumber(locale, deviation.games), games: formatNumber(locale, opening.games) }
      const line = numberedLine(deviation.line, locale)
      return {
        fen,
        orientation: opening.color,
        line,
        caption: format(v.figcaptionLeaves, { line }),
        leaves: {
          played,
          course,
          lede: format(v.ledeLeaves, { ...counts, move: Math.floor(ply / 2) + 1 }),
          notePlayed: format(v.notePlayed, counts),
          noteCourse: v.noteCourse,
        },
      }
    }
  }

  const board = cardBoard(opening, { markOwnMove: false })
  const line = numberedLine(board.line, locale)
  const caption = board.source === 'typical' ? v.figcaptionTypical : board.source === 'defining' ? v.figcaptionDefining : null
  return { fen: board.fen, orientation: opening.color, line, caption: caption && format(caption, { line }), leaves: null }
}

export const nextStepHref = ({ course, lesson }: NextStep) => (lesson ? `/lessons/${lesson.id}` : courseHref(course))

/** Why this book comes next, in the words of the reason the domain found. */
export function nextStepReason(step: NextStep, t: DiagnosisText, locale: Locale): string {
  const texts = t.next.reason
  const { reason } = step
  switch (reason.kind) {
    case 'deviation':
      return texts.deviation
    case 'catalog':
      return texts.catalog
    case 'kinship':
      return texts[reason.kinship]
    case 'same-opening':
      return format(texts.sameOpening, { count: formatNumber(locale, reason.games), games: formatNumber(locale, reason.of) })
    case 'also-played': {
      const owner = openingOwner(reason.family)
      return format(owner === null || owner === reason.color ? texts.alsoPlayed : texts.alsoFaced, {
        opening: shortOpening(reason.family, locale),
        games: plural(locale, reason.games, t.sentences.games),
      })
    }
    case 'first-move':
      return format(reason.color === 'white' ? texts.firstMoveWhite : texts.firstMoveBlack, {
        move: numberedMove(0, reason.move, locale),
        count: formatNumber(locale, reason.games),
        games: formatNumber(locale, reason.of),
      })
  }
}

/** The proven findings the headline did not already tell. */
export function otherFindings({ lead, weaknesses, strengths }: OpeningDiagnosis) {
  const told = ({ family, color }: OpeningStat) => family === lead?.opening.family && color === lead.opening.color
  return {
    weaknesses: weaknesses.filter((stat) => !(lead?.kind === 'weakness' && told(stat))),
    strengths: strengths.filter((stat) => !(lead?.kind === 'strength' && told(stat))),
  }
}

/** A lesson by its idea; one titled by its moves ("2...Bc5 ...") says nothing to who is outside: its number. */
export function lessonLabel(lesson: LessonRef, courseName: string, t: DiagnosisText): string {
  if (/^\d+\./.test(lesson.title)) return format(t.next.lesson, { number: String(lesson.number) })
  return lessonTitleParts(lesson.title, courseName).name
}
