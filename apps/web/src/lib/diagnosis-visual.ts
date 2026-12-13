import type { GamePlatform, OpeningDiagnosis, OpeningStat, PieceColor } from '@chess-openings/domain'
import { colorLabel, openingLabel, withArticle } from './diagnosis'
import { VISUAL_COPY } from '@/lib/diagnosis-visual-copy'

const percent = (fraction: number) => `${Math.round(fraction * 100)}%`

/** Points in Brazilian notation: one decimal only when it says something ("4,3", "7"). */
export function formatPoints(points: number, { signed = false }: { signed?: boolean } = {}): string {
  const rounded = Math.round(points * 10) / 10
  const text = Math.abs(rounded).toLocaleString('pt-BR', { maximumFractionDigits: 1 })
  if (!signed || rounded === 0) return text
  return `${rounded < 0 ? '−' : '+'}${text}`
}

const pointsWord = (points: number) => (formatPoints(points) === '1' ? 'ponto' : 'pontos')

// The 95% margin of the score, as points over all the games of the opening.
export const marginPoints = (stat: Pick<OpeningStat, 'marginOfError' | 'games'>) => stat.marginOfError * stat.games

const CONFIDENCE_SENTENCE: Record<OpeningStat['confidence'], string> = {
  high: 'Diferença grande demais para ser só azar.',
  moderate: 'Provavelmente não é azar, mas a amostra ainda é pequena.',
  low: 'A diferença ainda cabe no acaso.',
}

export interface Highlight {
  kind: 'weakness' | 'strength' | 'none'
  sentence: string
  detail: string | null
  confidence: string | null
  stat: OpeningStat | null
}

function statDetail(stat: OpeningStat): string {
  const margin = formatPoints(marginPoints(stat))
  return (
    `Em ${stat.games} partidas, você fez ${percent(stat.score)} dos pontos; pelo rating dos adversários, o esperado era ` +
    `${percent(stat.expectedScore)}. Margem de erro: ${margin} ${pointsWord(marginPoints(stat))} para mais ou para menos.`
  )
}

/** The one finding the page and the card lead with: the costliest weakness, else the best strength. */
export function chooseHighlight(diagnosis: OpeningDiagnosis): Highlight {
  const [weakness] = diagnosis.weaknesses
  if (weakness) {
    const lost = Math.abs(weakness.pointsDiff)
    return {
      kind: 'weakness',
      sentence: `Você deixa ${formatPoints(lost)} ${pointsWord(lost)} na mesa com ${withArticle(weakness.family)} ${colorLabel(weakness.color)}.`,
      detail: statDetail(weakness),
      confidence: CONFIDENCE_SENTENCE[weakness.confidence],
      stat: weakness,
    }
  }

  const [strength] = diagnosis.strengths
  if (strength) {
    return {
      kind: 'strength',
      sentence:
        `Com ${withArticle(strength.family)} ${colorLabel(strength.color)}, você faz ${formatPoints(strength.pointsDiff)} ` +
        `${pointsWord(strength.pointsDiff)} a mais do que o rating previa.`,
      detail: statDetail(strength),
      confidence: CONFIDENCE_SENTENCE[strength.confidence],
      stat: strength,
    }
  }

  return {
    kind: 'none',
    sentence: 'Nenhuma abertura sua está claramente abaixo do esperado.',
    detail: null,
    confidence: null,
    stat: null,
  }
}

export interface ChartRow {
  key: string
  label: string
  games: number
  // Points made minus points expected, and its 95% interval.
  diff: number
  low: number
  high: number
  // 'chance' when the gap fits in luck: drawn neutral, never as a finding.
  tone: 'below' | 'above' | 'chance'
}

export interface ChartGroup {
  color: PieceColor
  title: string
  rows: ChartRow[]
}

const GROUP_TITLE: Record<PieceColor, string> = { white: VISUAL_COPY.groupWhite, black: VISUAL_COPY.groupBlack }

/** Points above or below the expected, per opening, split by color, worst first. */
export function chartGroups(openings: OpeningStat[]): { groups: ChartGroup[]; scaleMax: number } {
  const groups = (['white', 'black'] as const)
    .map((color) => ({
      color,
      title: GROUP_TITLE[color],
      rows: openings
        .filter((o) => o.color === color)
        .map((o): ChartRow => {
          const margin = marginPoints(o)
          return {
            key: `${o.family}-${o.color}`,
            label: openingLabel(o.family).name,
            games: o.games,
            diff: o.pointsDiff,
            low: o.pointsDiff - margin,
            high: o.pointsDiff + margin,
            tone: o.confidence === 'low' ? 'chance' : o.pointsDiff < 0 ? 'below' : 'above',
          }
        })
        .sort((a, b) => a.diff - b.diff),
    }))
    .filter((group) => group.rows.length > 0)

  const widest = Math.max(1, ...groups.flatMap((g) => g.rows.flatMap((r) => [Math.abs(r.low), Math.abs(r.high)])))
  return { groups, scaleMax: Math.ceil(widest / 2) * 2 }
}

/** The permanent, shareable address of a diagnosis. */
export const diagnosisPath = (platform: GamePlatform, username: string) =>
  `/diagnostico/${platform}/${encodeURIComponent(username)}`

/** The rows the share card has room for: the largest gaps, worst first, named with their color. */
// The opening of the headline (`pin`) always makes it in.
export function cardRows(
  openings: OpeningStat[],
  limit: number,
  pin?: Pick<OpeningStat, 'family' | 'color'>,
): ChartRow[] {
  const { groups } = chartGroups(openings)
  const pinned = pin ? `${pin.family}-${pin.color}` : null
  return groups
    .flatMap((group) => group.rows.map((row) => ({ ...row, label: `${row.label} ${colorLabel(group.color)}` })))
    .sort((a, b) => Number(b.key === pinned) - Number(a.key === pinned) || Math.abs(b.diff) - Math.abs(a.diff))
    .slice(0, limit)
    .sort((a, b) => a.diff - b.diff)
}
