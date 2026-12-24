import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import type { TrailStepView } from '@chess-openings/domain'
import { apiClient } from '@/lib/api-client'
import { getSession } from '@/lib/session'
import { loginPathFor } from '@/lib/safe-next-path'
import { cookies } from 'next/headers'
import { TRAIL_PATH, TRAIL_PHASE_PARAM, followsTrail, shownPhase, stepHref, trailAnswers, trailNextHref, trailOptions } from '@/lib/trail'
import { SkipRulesButton } from '@/components/trail/SkipRulesButton'
import { TrailFile } from '@/components/trail/TrailFile'
import { cn } from '@/lib/cn'
import { buttonClasses } from '@/components/ui'
import { CheckBox, NotebookSheet } from '@/components/notebook'
import { getI18n } from '@/i18n/server'
import { format, formatNumber } from '@/i18n/format'
import type { Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'

type T = Messages['trail']

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n()
  return { title: t.trail.meta.title }
}

// "From zero to 1000": the student is a pawn, and each phase closed takes it a square up. One phase
// at a time: its steps and one button, to the first step not done. The other phases are only a
// name beside their square; nothing is locked, so the name opens them.
export default async function TrailPage({ searchParams }: { searchParams: Promise<{ [TRAIL_PHASE_PARAM]?: string }> }) {
  const session = await getSession()
  if (!session) redirect(loginPathFor(TRAIL_PATH))
  const cookieStore = await cookies()
  const options = trailOptions(cookieStore, session.userId)
  const [{ t: messages, locale }, trail, search] = await Promise.all([getI18n(), apiClient.trail.progress(session.apiToken, options), searchParams])
  const t = messages.trail
  const phase = shownPhase(trail, search[TRAIL_PHASE_PARAM])
  const words = t.phases[phase.key as keyof T['phases']]
  const current = phase.key === trail.next?.phase
  const finished = trail.next === null
  // This student's day is elsewhere (an opening's notebook): the trail's button goes quiet, beside
  // the way to today's page.
  const follows = finished || followsTrail(trail, trailAnswers(cookieStore, session.userId))

  return (
    <div className="flex-1 px-2 py-3 sm:px-6 sm:py-8 lg:px-8 2xl:px-10">
      <NotebookSheet className="mx-auto max-w-[1180px] lg:min-h-[calc(100dvh-4rem)]">
        <div className="grid grid-cols-1 gap-x-16 gap-y-8 lg:grid-cols-[minmax(0,1fr)_auto]">
          <div className="min-w-0">
            <p className="nb-ink text-[20px] leading-9 sm:text-[22px]">{t.heading}</p>
            <h1 className="font-display text-[34px] font-medium leading-[1.12] tracking-[-0.015em] text-ink-900 text-balance sm:text-[46px]">{words.name}</h1>
            <p className="mt-1.5 max-w-[34ch] text-[19px] leading-snug text-ink-700 sm:max-w-[52ch] sm:text-[21px]">{finished ? t.finished : words.goal}</p>
            {(current || finished) && (
              <p className="mt-5 flex flex-col gap-x-6 gap-y-3 sm:flex-row sm:items-center">
                <Link href={finished ? '/play' : trailNextHref(trail)} className={buttonClasses({ size: 'lg', variant: follows ? 'primary' : 'secondary', className: cn('w-full sm:w-auto sm:min-w-[260px]', !follows && 'not-hover:bg-paper!') })}>
                  {finished ? t.play : t.continue}
                </Link>
                {/* Asked once, and only here: past the rules nothing asks again. */}
                {phase.key === 'rules' && current && <SkipRulesButton userId={session.userId} label={t.skipRules} />}
                {!follows && <Link href="/painel" className="nb-clear link-pen w-fit text-body">{t.toToday}</Link>}
              </p>
            )}
            <ul className="nb-clear mt-6 max-w-[620px]">
              {phase.steps.map((step) => (
                <StepRow key={step.key} step={step} next={step.key === trail.next?.step} locale={locale} t={t} />
              ))}
            </ul>
            {!current && !finished && (
              <p className="nb-clear mt-4 w-fit">
                <Link href={TRAIL_PATH} className="link-pen">{t.backToNow}</Link>
              </p>
            )}
          </div>
          <TrailFile trail={trail} shown={phase.key} locale={locale} t={messages} className="lg:h-[min(56dvh,460px)] lg:w-[300px]" />
        </div>
      </NotebookSheet>
    </div>
  )
}

function StepRow({ step, next, locale, t }: { step: TrailStepView; next: boolean; locale: Locale; t: T }) {
  const text = t.steps[step.key as keyof T['steps']]
  const missing = step.to.kind === 'lesson' && step.to.lessonId === null
  return (
    <li>
      <Link href={stepHref(step.to)} aria-current={next ? 'step' : undefined} className="group flex items-start gap-3 py-2 no-underline sm:py-1.5">
        <CheckBox done={step.done} className="mt-1 shrink-0" />
        <span className="min-w-0">
          <span className={cn('text-[19px] leading-snug underline-offset-4 group-hover:underline', next ? 'font-semibold text-ink-900' : step.done ? 'text-ink-600' : 'text-ink-700')}>
            {text.title}
            {step.done && <span className="sr-only"> ({t.doneLabel})</span>}
          </span>
          {next && (
            <>
              <span className="block text-body leading-snug text-ink-700">{missing ? t.missingCourse : text.why}</span>
              <span className="nb-ink block text-[18px] leading-snug">
                {format(text.progress, { current: formatNumber(locale, step.current), target: formatNumber(locale, step.target) })}
                {', '}
                {format(t.minutes, { minutes: formatNumber(locale, step.minutes) })}
              </span>
            </>
          )}
        </span>
      </Link>
    </li>
  )
}
