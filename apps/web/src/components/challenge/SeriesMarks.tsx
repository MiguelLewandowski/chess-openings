'use client'

import { isRunOver, type ChallengeRun } from '@chess-openings/domain'
import { useI18n } from '@/i18n/client'
import { format } from '@/i18n/format'
import { runMarks } from '@/lib/challenge-run'

// One ink mark per challenge: empty, full, and full with a pencil ring for the one that took help.
// `looking`: the one the student went back to look at.
export function SeriesMarks({ run, looking }: { run: ChallengeRun; looking?: number }) {
  const c = useI18n().t.challenge
  const label = looking === undefined && isRunOver(run) ? c.end.title : format(c.progress, { n: (looking ?? run.order[run.at]) + 1, total: run.results.length })
  return (
    <p className="ch-marks" role="img" aria-label={label}>
      {runMarks(run).map((state, i) => (
        <i key={i} data-state={state} data-looking={i === looking || undefined} />
      ))}
    </p>
  )
}
