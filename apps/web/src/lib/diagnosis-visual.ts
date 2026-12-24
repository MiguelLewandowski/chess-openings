import type { ChanceVerdict, GamePlatform, OpeningStat, PieceColor } from '@chess-openings/domain'
import { format, formatNumber } from '@/i18n/format'
import type { Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'
import { openingTitle } from './diagnosis'

type DiagnosisText = Messages['diagnosis']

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

export interface ChartRow {
  key: string
  label: string
  games: number
  // Points made minus points expected, and its 95% interval.
  diff: number
  low: number
  high: number
  // The verdict of the domain: 'chance' is drawn neutral, never as a finding.
  tone: ChanceVerdict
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
            tone: o.verdict,
          }
        })
        .sort((a, b) => a.diff - b.diff),
    }))
    .filter((group) => group.rows.length > 0)

  const widest = Math.max(1, ...groups.flatMap((g) => g.rows.flatMap((r) => [Math.abs(r.low), Math.abs(r.high)])))
  return { groups, scaleMax: Math.ceil(widest / 2) * 2 }
}

/** The permanent, shareable address of a diagnosis (without the language prefix). */
export const diagnosisPath = (platform: GamePlatform, username: string) =>
  `/diagnostico/${platform}/${encodeURIComponent(username)}`
