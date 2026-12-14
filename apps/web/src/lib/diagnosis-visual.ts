import type { GamePlatform, OpeningDiagnosis, OpeningStat, PieceColor } from '@chess-openings/domain'
import { format, formatNumber, plural } from '@/i18n/format'
import type { Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'
import { bandCrossesZero, openingTitle, openingWith, percent } from './diagnosis'

type DiagnosisText = Messages['diagnosis']

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/** Points the way the language writes them: one decimal only when it says something ("4,3", "7"). */
export function formatPoints(points: number, locale: Locale, { signed = false }: { signed?: boolean } = {}): string {
  const rounded = Math.round(points * 10) / 10
  const text = formatNumber(locale, Math.abs(rounded), { maximumFractionDigits: 1 })
  if (!signed || rounded === 0) return text
  return `${rounded < 0 ? '−' : '+'}${text}`
}

/**
 * "1 ponto", "1,8 pontos", "1.8 points": singular only for exactly one. (CLDR puts 1,8 with 1
 * in Portuguese; Brazilians write "1,8 pontos", like English and Spanish.)
 */
export function pointsText(points: number, t: DiagnosisText, locale: Locale, { signed = false } = {}): string {
  const form = Math.round(Math.abs(points) * 10) / 10 === 1 ? t.visual.points.one : t.visual.points.other
  return format(form, { amount: formatPoints(points, locale, { signed }) })
}

// The 95% margin of the score, as points over all the games of the opening.
export const marginPoints = (stat: Pick<OpeningStat, 'marginOfError' | 'games'>) => stat.marginOfError * stat.games

/** What the drawn 95% band says: wholly below zero, wholly above, or still compatible with chance. */
export function marginVerdict(stat: Pick<OpeningStat, 'pointsDiff' | 'marginOfError' | 'games'>): 'below' | 'above' | 'chance' {
  if (bandCrossesZero(stat)) return 'chance'
  return stat.pointsDiff < 0 ? 'below' : 'above'
}

function verdictSentence(stat: OpeningStat, t: DiagnosisText, locale: Locale): string {
  const verdict = marginVerdict(stat)
  if (verdict === 'chance') return format(t.visual.verdictChance, { games: plural(locale, stat.games, t.sentences.games) })
  return verdict === 'below' ? t.visual.verdictBelow : t.visual.verdictAbove
}

export interface Highlight {
  kind: 'weakness' | 'strength' | 'none'
  sentence: string
  detail: string | null
  confidence: string | null
  stat: OpeningStat | null
}

function statDetail(stat: OpeningStat, t: DiagnosisText, locale: Locale): string {
  return format(t.visual.detail, {
    games: plural(locale, stat.games, t.sentences.games),
    score: percent(locale, stat.score),
    expected: percent(locale, stat.expectedScore),
    margin: pointsText(marginPoints(stat), t, locale),
  })
}

/** The one finding the page and the card lead with: the costliest weakness, else the best strength. */
export function chooseHighlight(diagnosis: OpeningDiagnosis, t: DiagnosisText, locale: Locale): Highlight {
  const [weakness] = diagnosis.weaknesses
  if (weakness) {
    return {
      kind: 'weakness',
      sentence: format(marginVerdict(weakness) === 'chance' ? t.visual.headlineWeakMaybe : t.visual.headlineWeak, {
        points: pointsText(weakness.pointsDiff, t, locale),
        opening: openingWith(weakness.family, weakness.color, t.sentences, locale),
      }),
      detail: statDetail(weakness, t, locale),
      confidence: verdictSentence(weakness, t, locale),
      stat: weakness,
    }
  }

  const [strength] = diagnosis.strengths
  if (strength) {
    return {
      kind: 'strength',
      sentence: format(marginVerdict(strength) === 'chance' ? t.visual.headlineStrongMaybe : t.visual.headlineStrong, {
        opening: capitalize(openingWith(strength.family, strength.color, t.sentences, locale)),
        points: pointsText(strength.pointsDiff, t, locale),
      }),
      detail: statDetail(strength, t, locale),
      confidence: verdictSentence(strength, t, locale),
      stat: strength,
    }
  }

  return { kind: 'none', sentence: t.visual.headlineNone, detail: null, confidence: null, stat: null }
}

export interface ChartRow {
  key: string
  label: string
  games: number
  // Points made minus points expected, and its 95% interval.
  diff: number
  low: number
  high: number
  // 'chance' when the 95% band crosses zero: drawn neutral, never as a finding.
  tone: 'below' | 'above' | 'chance'
}

export interface ChartGroup {
  color: PieceColor
  title: string
  rows: ChartRow[]
}

/** Points above or below the expected, per opening, split by color, worst first. */
export function chartGroups(openings: OpeningStat[], t: DiagnosisText, locale: Locale): { groups: ChartGroup[]; scaleMax: number } {
  const groups = (['white', 'black'] as const)
    .map((color) => ({
      color,
      title: color === 'white' ? t.visual.groupWhite : t.visual.groupBlack,
      rows: openings
        .filter((o) => o.color === color)
        .map((o): ChartRow => {
          const margin = marginPoints(o)
          return {
            key: `${o.family}-${o.color}`,
            label: openingTitle(o.family, o.color, t.sentences, locale),
            games: o.games,
            diff: o.pointsDiff,
            low: o.pointsDiff - margin,
            high: o.pointsDiff + margin,
            tone: marginVerdict(o),
          }
        })
        .sort((a, b) => a.diff - b.diff),
    }))
    .filter((group) => group.rows.length > 0)

  const widest = Math.max(1, ...groups.flatMap((g) => g.rows.flatMap((r) => [Math.abs(r.low), Math.abs(r.high)])))
  return { groups, scaleMax: Math.ceil(widest / 2) * 2 }
}

/**
 * The rows the share card has room for: the largest gaps, worst first. The opening of the
 * headline (`pin`) always makes it in.
 */
export function cardRows(
  openings: OpeningStat[],
  limit: number,
  t: DiagnosisText,
  locale: Locale,
  pin?: Pick<OpeningStat, 'family' | 'color'>,
): ChartRow[] {
  const { groups } = chartGroups(openings, t, locale)
  const pinned = pin ? `${pin.family}-${pin.color}` : null
  return groups
    .flatMap((group) => group.rows)
    .sort((a, b) => Number(b.key === pinned) - Number(a.key === pinned) || Math.abs(b.diff) - Math.abs(a.diff))
    .slice(0, limit)
    .sort((a, b) => a.diff - b.diff)
}

/** The permanent, shareable address of a diagnosis (without the language prefix). */
export const diagnosisPath = (platform: GamePlatform, username: string) =>
  `/diagnostico/${platform}/${encodeURIComponent(username)}`
