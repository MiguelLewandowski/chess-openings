'use client'

import { isRunOver, type ChallengeRun } from '@chess-openings/domain'
import { useI18n } from '@/i18n/client'
import { format } from '@/i18n/format'
import { runMarks } from '@/lib/challenge-run'

// One ink mark per challenge: empty, full, and full with a pencil ring for the one that took help.
export function SeriesMarks({ run }: { run: ChallengeRun }) {
  const c = useI18n().t.challenge
  const label = isRunOver(run) ? c.end.title : format(c.progress, { n: run.order[run.at] + 1, total: run.results.length })
  return (
    <p className="ch-marks" role="img" aria-label={label}>
      {runMarks(run).map((state, i) => (
        <i key={i} data-state={state} />
      ))}
    </p>
  )
}
