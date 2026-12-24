import Link from 'next/link'
import type { TrailProgress } from '@chess-openings/domain'
import { cn } from '@/lib/cn'
import { phaseNumber, stepHref, TRAIL_FOLLOW_PATH, TRAIL_PATH } from '@/lib/trail'
import { buttonClasses } from '@/components/ui'
import { KnowsMovesLink } from './KnowsMovesLink'
import { TrailFile } from './TrailFile'
import { CheckBox } from '@/components/notebook'
import { format, formatNumber } from '@/i18n/format'
import type { Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'

type T = Messages['trail']

// The dashboard of someone who is only on the trail: the next step and its button, and under them
// the phase they are in, step by step, with their pawn on its file.
export function TrailToday({ trail, locale, messages }: { trail: TrailProgress; locale: Locale; messages: Messages }) {
  const t = messages.trail
  const words = messages.today.trail
  const phase = trail.phases.find((p) => p.key === trail.next?.phase)
  const next = phase?.steps.find((s) => s.key === trail.next?.step)
  if (!phase || !next) return null
  const step = t.steps[next.key as keyof T['steps']]
  return (
    <>
      <h1 className="font-display font-medium text-[34px] sm:text-[46px] leading-[1.12] tracking-[-0.015em] text-ink-900 text-balance">
        {format(words.next, { step: step.title })}
      </h1>
      <p className="mt-1.5 max-w-[780px] text-pretty text-[19px] sm:text-[21px] leading-snug text-ink-700">{step.why}</p>
      <p className="mt-5 flex flex-col gap-x-6 gap-y-2 sm:flex-row sm:items-center">
        <Link href={stepHref(next.to)} className={buttonClasses({ size: 'lg', className: 'w-full sm:w-auto sm:min-w-[260px]' })}>
          {t.continue}
        </Link>
        <span className="text-center text-body text-ink-600">{format(t.minutes, { minutes: formatNumber(locale, next.minutes) })}</span>
      </p>
      <div className="mt-9 flex flex-wrap items-start gap-x-16 gap-y-8">
        <section aria-labelledby="fase-de-agora" className="nb-clear min-w-0">
          <h2 id="fase-de-agora" className="font-display text-[21px] font-semibold leading-snug text-ink-900">
            <Link href={TRAIL_PATH} className="hover:text-accent">
              {format(t.today.title, { number: formatNumber(locale, phaseNumber(trail, phase.key)), phase: t.phases[phase.key as keyof T['phases']].name })}
            </Link>
          </h2>
          <ul aria-label={words.steps} className="mt-2 grid gap-x-10 sm:grid-cols-2 lg:grid-cols-1">
            {phase.steps.map((s) => (
              <li key={s.key} aria-current={s.key === next.key ? 'step' : undefined} className="flex min-h-9 items-center gap-3">
                <CheckBox done={s.done} />
                <span className={cn('text-[19px] leading-snug', s.done ? 'text-ink-600' : s.key === next.key ? 'font-semibold text-ink-900' : 'text-ink-700')}>
                  {t.steps[s.key as keyof T['steps']].title}
                  {s.done && <span className="sr-only"> ({words.done})</span>}
                </span>
              </li>
            ))}
          </ul>
        </section>
        <TrailFile trail={trail} shown={phase.key} locale={locale} t={messages} className="w-[300px] max-w-full" />
      </div>
    </>
  )
}

// The one question of a first visit, and the whole page then: knows how to move the pieces or not. The trail's first step is
// for the "not yet", the library for the "I do", which is remembered so the question is not asked again.
export function TrailQuestion({ userId, t }: { userId: string; t: T }) {
  return (
    <section aria-labelledby="sabe-mexer">
      <h1 id="sabe-mexer" className="font-display font-medium text-[34px] sm:text-[46px] leading-[1.12] tracking-[-0.015em] text-ink-900 text-balance">{t.ask.title}</h1>
      <div className="mt-6 grid max-w-[720px] grid-cols-1 gap-3 sm:grid-cols-2">
        <Link href={TRAIL_FOLLOW_PATH} prefetch={false} className="rounded-[8px] border border-border-default bg-surface-card px-5 py-4 no-underline transition-transform duration-150 hover:border-accent hover:bg-accent-soft/50 active:scale-[.98]">
          <span className="block font-display text-[21px] font-semibold leading-snug text-ink-900">{t.ask.no}</span>
          <span className="block text-caption text-ink-600">{t.ask.noDetail}</span>
        </Link>
        <KnowsMovesLink userId={userId} className="rounded-[8px] border border-border-default bg-surface-card px-5 py-4 no-underline transition-transform duration-150 hover:border-accent hover:bg-accent-soft/50 active:scale-[.98]">
          <span className="block font-display text-[21px] font-semibold leading-snug text-ink-900">{t.ask.yes}</span>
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
