import Link from 'next/link'
import type { TrailProgress } from '@chess-openings/domain'
import { percent } from '@/lib/profile'
import { phaseNumber, stepHref, TRAIL_PATH } from '@/lib/trail'
import { buttonClasses } from '@/components/ui'
import { KnowsMovesLink } from './KnowsMovesLink'
import { PencilProgress } from '@/components/notebook'
import { format, formatNumber } from '@/i18n/format'
import type { Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'

type T = Messages['trail']

// On the dashboard, for someone on the trail: the phase they are in, how far along, and the next
// step with its button. The trail page holds the rest.
export function TrailTodayCard({ trail, locale, t }: { trail: TrailProgress; locale: Locale; t: T }) {
  if (!trail.next) return null
  const phase = trail.phases.find((p) => p.key === trail.next?.phase)
  const step = phase?.steps.find((s) => s.key === trail.next?.step)
  if (!phase || !step) return null
  const number = phaseNumber(trail, phase.key)
  return (
    <section aria-labelledby="sua-trilha" className="mt-6 rounded-[10px] border border-border-default bg-surface-card px-4 py-4 sm:px-5">
      <h2 id="sua-trilha" className="font-display font-medium text-[22px] sm:text-[24px] leading-tight text-ink-900">
        <Link href={TRAIL_PATH} className="hover:text-accent">
          {format(t.today.title, { number: formatNumber(locale, number), phase: t.phases[phase.key as keyof T['phases']].name })}
        </Link>
      </h2>
      <div className="mt-2 flex items-center gap-3">
        <PencilProgress value={percent(phase.doneSteps, phase.totalSteps)} label={format(t.stepsDone, { done: phase.doneSteps, total: phase.totalSteps })} className="flex-1 max-w-[260px]" />
        <span className="text-caption font-semibold text-ink-600 tabular-nums">
          {format(t.stepsDone, { done: formatNumber(locale, phase.doneSteps), total: formatNumber(locale, phase.totalSteps) })}
        </span>
      </div>
      <div className="mt-3 flex flex-col sm:flex-row sm:items-center gap-3">
        <p className="min-w-0 flex-1 text-body text-ink-700">
          {format(t.today.detail, {
            step: t.steps[step.key as keyof T['steps']].title,
            minutes: format(t.minutes, { minutes: formatNumber(locale, step.minutes) }),
          })}
        </p>
        <Link href={stepHref(step.to)} className={buttonClasses({ variant: 'secondary', size: 'md', className: 'w-full sm:w-auto' })}>
          {t.continue}
        </Link>
      </div>
    </section>
  )
}

// The one question of a first visit: knows how to move the pieces or not. The trail is for the
// "not yet", the library for the "I do", which is remembered so the question is not asked again.
export function TrailQuestion({ userId, t }: { userId: string; t: T }) {
  return (
    <section aria-labelledby="sabe-mexer" className="mt-6 rounded-[10px] border border-border-default bg-surface-card px-4 py-4 sm:px-5">
      <h2 id="sabe-mexer" className="font-display font-medium text-[22px] sm:text-[24px] leading-tight text-ink-900">{t.ask.title}</h2>
      <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Link href={TRAIL_PATH} className="rounded-[8px] border border-border-default px-4 py-3 no-underline hover:border-accent hover:bg-accent-soft/50">
          <span className="block font-semibold text-body text-ink-900">{t.ask.no}</span>
          <span className="block text-caption text-ink-600">{t.ask.noDetail}</span>
        </Link>
        <KnowsMovesLink userId={userId} className="rounded-[8px] border border-border-default px-4 py-3 no-underline hover:border-accent hover:bg-accent-soft/50">
          <span className="block font-semibold text-body text-ink-900">{t.ask.yes}</span>
          <span className="block text-caption text-ink-600">{t.ask.yesDetail}</span>
        </KnowsMovesLink>
      </div>
    </section>
  )
}

// A short way into the trail from the library: for someone who arrived there without knowing
// how to play.
export function TrailEntry({ t }: { t: T }) {
  return (
    <Link
      href={TRAIL_PATH}
      className="group flex flex-col sm:flex-row sm:items-center gap-x-4 gap-y-1 rounded-[10px] border border-border-default bg-surface-card px-4 py-3 no-underline hover:border-accent"
    >
      <span className="min-w-0 flex-1">
        <span className="block font-display font-medium text-[21px] leading-tight text-ink-900 group-hover:text-accent">{t.entry.title}</span>
        <span className="block text-caption text-ink-600">{t.entry.detail}</span>
      </span>
      <span className="text-caption font-semibold text-accent underline-offset-4 group-hover:underline">{t.entry.action} →</span>
    </Link>
  )
}
