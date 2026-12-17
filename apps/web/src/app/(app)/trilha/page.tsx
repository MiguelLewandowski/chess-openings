import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ChevronDown } from 'lucide-react'
import type { TrailPhaseView, TrailProgress, TrailStepView } from '@chess-openings/domain'
import { apiClient } from '@/lib/api-client'
import { getSession } from '@/lib/session'
import { loginPathFor } from '@/lib/safe-next-path'
import { percent } from '@/lib/profile'
import { cookies } from 'next/headers'
import { KNOWS_MOVES_COOKIE, knowsTheMoves, stepHref, trailNextHref, trailOptions } from '@/lib/trail'
import { SkipRulesButton } from '@/components/trail/SkipRulesButton'
import { cn } from '@/lib/cn'
import { buttonClasses } from '@/components/ui'
import { CheckBox, NotebookSheet, PencilProgress } from '@/components/notebook'
import { getI18n } from '@/i18n/server'
import { format, formatNumber } from '@/i18n/format'
import type { Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'

type T = Messages['trail']

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n()
  return { title: t.trail.meta.title }
}

// "From zero to 1000": the beginner's guide, a path of five phases on the notebook page. Linear:
// one main action (continue: the first step not done, in order) and the steps after it marked
// "up next", without emphasis. Nothing is locked: any step still opens on a click.
export default async function TrailPage() {
  const session = await getSession()
  if (!session) redirect(loginPathFor('/trilha'))
  const cookieStore = await cookies()
  const options = trailOptions(cookieStore, session.userId)
  const [{ t: messages, locale }, trail] = await Promise.all([getI18n(), apiClient.trail.progress(session.apiToken, options)])
  const t = messages.trail
  // Who answered "I already know how the pieces move" may skip the rules as a whole; inside the
  // trail the way on never jumps.
  const rulesDone = trail.phases[0]?.state === 'done'
  const canSkipRules = !options.skipRules && !rulesDone && knowsTheMoves(cookieStore.get(KNOWS_MOVES_COOKIE)?.value, session.userId)
  const nextStep = trail.next ? findStep(trail, trail.next.step) : null
  const currentPhase = trail.next?.phase ?? null
  // Linear: every step after the next one, not done yet, waits as "up next", without emphasis.
  const order = trail.phases.flatMap((p) => p.steps)
  const nextIndex = trail.next ? order.findIndex((s) => s.key === trail.next?.step) : order.length
  const upNextSteps = new Set(order.slice(nextIndex + 1).filter((s) => !s.done).map((s) => s.key))

  return (
    <div className="flex-1 px-2 py-3 sm:px-6 sm:py-8 lg:px-8 2xl:px-10">
      <NotebookSheet ruled={false} className="mx-auto max-w-[920px] px-5 py-6 sm:px-10 sm:py-10">
        <header>
          <h1 className="font-display font-medium text-[40px] sm:text-[54px] leading-[1.1] tracking-[-0.02em] text-ink-900">{t.heading}</h1>
          <p className="mt-3 max-w-[40rem] font-display text-[19px] sm:text-[21px] leading-relaxed text-ink-700">{t.lead}</p>
          <div className="mt-5 flex flex-col sm:flex-row sm:items-center gap-x-6 gap-y-3">
            <Link href={trailNextHref(trail)} className={buttonClasses({ size: 'lg', className: 'w-full sm:w-auto' })}>
              {trail.started ? t.continue : t.start}
            </Link>
            <div className="min-w-0 flex-1">
              {nextStep ? (
                <p className="text-body text-ink-700">
                  <span className="font-semibold text-ink-900">{t.next}:</span> {t.steps[nextStep.key as keyof T['steps']].title}
                  <span className="text-ink-600"> · {format(t.minutes, { minutes: formatNumber(locale, nextStep.minutes) })}</span>
                </p>
              ) : (
                <p className="text-body font-semibold text-reward-strong">{t.finished}</p>
              )}
              <div className="mt-1.5 flex items-center gap-3">
                <PencilProgress value={percent(trail.doneSteps, trail.totalSteps)} label={format(t.overall, { done: trail.doneSteps, total: trail.totalSteps })} className="flex-1 max-w-[260px]" />
                <span className="text-caption font-semibold text-ink-600 tabular-nums">
                  {format(t.overall, { done: formatNumber(locale, trail.doneSteps), total: formatNumber(locale, trail.totalSteps) })}
                </span>
              </div>
            </div>
          </div>
          {canSkipRules && (
            <div className="mt-4 flex flex-col sm:flex-row sm:items-center gap-x-4 gap-y-2">
              <SkipRulesButton userId={session.userId} label={t.skipRules} />
              <p className="text-caption text-ink-600">{t.skipRulesDetail}</p>
            </div>
          )}
        </header>

        <ol aria-label={t.heading} className="mt-8 sm:mt-10">
          {trail.phases.map((phase, index) => (
            <PhaseBlock
              key={phase.key}
              phase={phase}
              number={index}
              total={trail.phases.length}
              current={phase.key === currentPhase}
              nextStep={trail.next?.step ?? null}
              upNext={upNextSteps.has.bind(upNextSteps)}
              skipped={options.skipRules && phase.key === 'rules' && phase.state !== 'done'}
              last={index === trail.phases.length - 1}
              locale={locale}
              t={t}
            />
          ))}
        </ol>
        <p className="mt-6 text-caption text-ink-600 max-w-[40rem]">{t.ratingNote}</p>
      </NotebookSheet>
    </div>
  )
}

function findStep(trail: TrailProgress, key: string): TrailStepView | null {
  for (const phase of trail.phases) {
    const step = phase.steps.find((s) => s.key === key)
    if (step) return step
  }
  return null
}

function ratingText(phase: TrailPhaseView, locale: Locale, t: T): string {
  if (!phase.rating) return t.ratingNone
  const { from, to } = phase.rating
  return from === to
    ? format(t.ratingTarget, { to: formatNumber(locale, to) })
    : format(t.ratingRange, { from: formatNumber(locale, from), to: formatNumber(locale, to) })
}

// One phase: its node on the path (the number, or a tick once done), the name, the goal in plain
// words and the usual rating on leaving it; the steps beneath, folded unless it is the current one.
function PhaseBlock({
  phase,
  number,
  total,
  current,
  nextStep,
  upNext,
  skipped,
  last,
  locale,
  t,
}: {
  phase: TrailPhaseView
  number: number
  total: number
  current: boolean
  nextStep: string | null
  upNext: (key: string) => boolean
  skipped: boolean
  last: boolean
  locale: Locale
  t: T
}) {
  const text = t.phases[phase.key as keyof T['phases']]
  const done = phase.state === 'done'
  const ahead = phase.state === 'ahead'
  return (
    <li className="relative grid grid-cols-[48px_minmax(0,1fr)] gap-x-3 sm:gap-x-5">
      {/* The path: a pen line from node to node; solid where the student has walked. */}
      {!last && (
        <span
          aria-hidden
          className={cn('absolute left-[23px] top-12 bottom-0 w-0 border-l-2', done ? 'border-ink-700' : 'border-dashed border-ink-300')}
        />
      )}
      <span
        aria-hidden
        className={cn(
          'relative z-[1] flex h-12 w-12 items-center justify-center rounded-full border-2 font-display text-[22px] font-semibold tabular-nums',
          done && 'border-reward-strong bg-reward-soft text-reward-strong',
          current && 'border-ribbon bg-ribbon text-on-ribbon shadow-[0_0_0_5px_var(--color-reward-soft)]',
          !done && !current && 'border-ink-300 bg-surface-card text-ink-600',
        )}
      >
        {done ? '✓' : number}
      </span>
      <details open={current} className={cn('group/fase min-w-0 pb-8', ahead && 'opacity-75')}>
        <summary className="flex cursor-pointer list-none flex-col gap-0.5 pt-1 [&::-webkit-details-marker]:hidden">
          <span className="text-caption font-semibold uppercase tracking-[0.08em] text-ink-600">
            {format(t.phaseOf, { number: formatNumber(locale, number), total: formatNumber(locale, total - 1) })}
            {current && <span className="ml-2 normal-case tracking-normal text-ribbon-ink">· {t.youAreHere}</span>}
          </span>
          <span className="flex items-center gap-2">
            <span className="font-display font-medium text-[26px] sm:text-[30px] leading-tight text-ink-900">{text.name}</span>
            <ChevronDown aria-hidden className="h-5 w-5 shrink-0 text-ink-500 transition-transform group-open/fase:rotate-180" />
          </span>
          <span className="font-display text-[18px] sm:text-[19px] leading-snug text-ink-700">{text.goal}</span>
          <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-ink-600">
            <span>{ratingText(phase, locale, t)}</span>
            <span aria-hidden>·</span>
            <span className="font-semibold tabular-nums">
              {format(t.stepsDone, { done: formatNumber(locale, phase.doneSteps), total: formatNumber(locale, phase.totalSteps) })}
            </span>
            {done && <span className="nb-stamp">{t.milestone}</span>}
            {skipped ? <span className="italic">{t.rulesSkipped}</span> : ahead && <span className="italic">{t.ahead}</span>}
          </span>
        </summary>
        <ul className="mt-3">
          {phase.steps.map((step) => (
            <StepRow key={step.key} step={step} next={step.key === nextStep} upNext={!skipped && upNext(step.key)} locale={locale} t={t} />
          ))}
        </ul>
      </details>
    </li>
  )
}

function StepRow({ step, next, upNext, locale, t }: { step: TrailStepView; next: boolean; upNext: boolean; locale: Locale; t: T }) {
  const text = t.steps[step.key as keyof T['steps']]
  const missing = step.to.kind === 'lesson' && step.to.lessonId === null
  return (
    <li>
      <Link
        href={stepHref(step.to)}
        aria-current={next ? 'step' : undefined}
        className={cn(
          'group grid grid-cols-[32px_minmax(0,1fr)] items-start gap-x-2 rounded-[8px] px-2 py-3 -mx-2 no-underline transition-colors hover:bg-accent-soft/60',
          next && 'bg-reward-subtle outline-2 outline-reward hover:bg-reward-subtle',
        )}
      >
        <CheckBox done={step.done} className="mt-1" />
        <span className="min-w-0">
          <span className={cn('block font-display font-medium text-[20px] sm:text-[22px] leading-snug group-hover:text-accent', upNext ? 'text-ink-700' : 'text-ink-900', step.done && 'nb-done')}>
            {text.title}
            {step.done && <span className="sr-only"> ({t.doneLabel})</span>}
            {next && <span className="ml-2 align-middle text-caption font-semibold text-ribbon-ink not-italic">{t.next}</span>}
            {upNext && <span className="ml-2 align-middle text-caption font-normal text-ink-600 not-italic">{t.upNext}</span>}
          </span>
          <span className="block text-body leading-snug text-ink-700">{missing ? t.missingCourse : text.why}</span>
          <span className="mt-0.5 block text-caption text-ink-600 tabular-nums">
            {format(text.progress, { current: formatNumber(locale, step.current), target: formatNumber(locale, step.target) })}
            {' · '}
            {format(t.minutes, { minutes: formatNumber(locale, step.minutes) })}
          </span>
        </span>
      </Link>
    </li>
  )
}
