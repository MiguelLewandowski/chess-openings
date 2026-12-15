import { METRICS_PERIODS, type FunnelStep, type FunnelStepKey, type MetricsPeriod, type RetentionCell } from '@chess-openings/domain'

const DEFAULT_PERIOD: MetricsPeriod = 30

// ?dias=7|30|90 on /admin/numeros; anything else is the default.
export function parsePeriod(value: string | string[] | undefined): MetricsPeriod {
  const first = Array.isArray(value) ? value[0] : value
  const days = Number(first)
  return (METRICS_PERIODS as readonly number[]).includes(days) ? (days as MetricsPeriod) : DEFAULT_PERIOD
}

// The step where the funnel loses the largest share of the previous step: where to look first.
export function biggestDrop(funnel: FunnelStep[]): FunnelStepKey | null {
  let worst: FunnelStep | null = null
  for (const step of funnel) {
    if (step.rateFromPrevious === null || step.rateFromPrevious >= 1) continue
    if (!worst || step.rateFromPrevious < (worst.rateFromPrevious ?? 1)) worst = step
  }
  return worst?.key ?? null
}

export function barShare(count: number, all: number[]): number {
  const max = Math.max(0, ...all)
  return max > 0 ? count / max : 0
}

export function retentionShare(cell: RetentionCell | null): number | null {
  return cell && cell.eligible > 0 ? cell.returned / cell.eligible : null
}
