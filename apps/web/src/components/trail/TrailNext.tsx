'use client'

import { useCallback, useRef, useState } from 'react'
import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { trailAdvance, type TrailAdvance, type TrailProgress } from '@chess-openings/domain'
import { trailProgressAction } from '@/app/actions/trail.actions'
import { TRAIL_PATH, latestOnly, phaseNumber, trailFollowHref, trailFollowPath } from '@/lib/trail'
import { buttonClasses } from '@/components/ui'
import { cn } from '@/lib/cn'
import { useI18n } from '@/i18n/client'
import { format, formatNumber } from '@/i18n/format'
import type { Messages } from '@/i18n/messages'

type T = Messages['trail']

export interface TrailRead {
  advance: TrailAdvance
  after: TrailProgress
}

// A screen opened from the trail reads it again once its work is saved, and compares with the
// trail as it was when the screen opened (kept from the first render: a refreshed page hands a
// newer one). What is next, which step and which phase this closed, all come from the domain.
export function useTrailAdvance(trail: TrailProgress | null | undefined) {
  const [before] = useState(() => trail ?? null)
  const [read, setRead] = useState<TrailRead | null>(null)
  const latest = useRef(latestOnly())
  const refresh = useCallback(async () => {
    if (!before) return
    const isLatest = latest.current.start()
    const after = await trailProgressAction().catch(() => null)
    // An older answer arriving late would show an older trail (a goal "not met yet" blinking).
    if (after && isLatest()) setRead({ advance: trailAdvance(before, after), after })
  }, [before])
  return { onTrail: before !== null, read, refresh }
}

// The way on: straight to the next step, named. Until the trail is read again, the same button
// reads it on the click (trailFollowPath), so it is never a dead end nor a detour; `from` is the
// step this screen worked on, so that read leads on from it and not back to an earlier step.
export function TrailNextButton({ read, from = null, size = 'lg', className }: { read: TrailRead | null; from?: string | null; size?: 'md' | 'lg'; className?: string }) {
  const { t } = useI18n()
  const href = read ? trailFollowHref(read.advance.next) : trailFollowPath(from)
  const label = read ? (read.advance.next ? format(t.trail.nextNamed, { step: stepTitle(t.trail, read.advance.next.step) }) : t.trail.seeTrail) : t.trail.next
  return (
    // A long step name wraps to a second line instead of being cut (the size's height is a floor).
    // No prefetch: the follow address reads the trail on the click, after the work is saved; a
    // prefetch would read it before and lead to the step just done.
    <Link href={href} prefetch={false} data-trail-next data-go data-onward className={buttonClasses({ size, className: cn('h-auto! py-2 text-center leading-snug', size === 'lg' ? 'min-h-12' : 'min-h-11', className) })}>
      <span className="min-w-0 text-balance">{label}</span>
      <ChevronRight className="w-5 h-5 shrink-0" aria-hidden />
    </Link>
  )
}

export function SeeTrailLink({ className }: { className?: string }) {
  const { t } = useI18n()
  return (
    <Link href={TRAIL_PATH} className={className ?? 'py-1 text-accent underline-offset-4 hover:underline'}>
      {t.trail.seeTrail}
    </Link>
  )
}

// A phase closed by this very action: one short line, then the way on. Shown once, since the next
// screen opens with the phase already done.
export function PhaseClosedNote({ read }: { read: TrailRead | null }) {
  const { t, locale } = useI18n()
  const key = read?.advance.closedPhase
  if (!read || !key) return null
  const phases = t.trail.phases as Record<string, { name: string }>
  const nextPhase = read.advance.next?.phase
  return (
    <p role="status" className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 font-display text-[19px] leading-snug text-ink-900">
      <span className="font-semibold text-ink-900">
        {format(t.trail.phaseClosed, { number: formatNumber(locale, phaseNumber(read.after, key)), phase: phases[key]?.name ?? key })}
      </span>
      {nextPhase && nextPhase !== key && <span className="text-ink-700">· {format(t.trail.phaseClosedNext, { phase: phases[nextPhase]?.name ?? nextPhase })}</span>}
    </p>
  )
}

// The goal of the step this screen trains (a block of puzzles, of safety answers) was just met.
export function StepGoalNote({ read }: { read: TrailRead | null }) {
  const { t } = useI18n()
  const step = read?.advance.doneSteps[0]
  if (!step) return null
  return <p role="status" className="font-display text-[19px] font-semibold leading-snug text-reward-strong">{format(t.trail.stepGoal, { step: stepTitle(t.trail, step) })}</p>
}

function stepTitle(t: T, key: string): string {
  return (t.steps as Record<string, { title: string }>)[key]?.title ?? key
}
