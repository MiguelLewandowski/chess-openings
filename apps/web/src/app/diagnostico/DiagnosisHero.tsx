import Link from 'next/link'
import type { DiagnosisLead, NextStep, OpeningDiagnosis, OpeningStat } from '@chess-openings/domain'
import { PLATFORM_LABEL, percent } from '@/lib/diagnosis'
import { marginPoints, pointsText } from '@/lib/diagnosis-visual'
import { diagramOf, expectation, headline, nextStepHref, nextStepReason, verdictSentence } from '@/lib/diagnosis-reading'
import { annotatedBoardSvg } from '@/lib/annotated-board'
import { courseName } from '@/lib/course-name'
import { lessonTitleParts } from '@/lib/lesson-title'
import { buttonClasses } from '@/components/ui'
import { GuestEntryButton } from '@/components/GuestButton'
import { format, formatNumber } from '@/i18n/format'
import type { Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'
import { ShareActions } from './ShareActions'
import { CourseRequestButton } from './CourseRequestButton'

type DiagnosisText = Messages['diagnosis']

// The ink button of the mockup: the one strong action of the page.
const PRIMARY = 'bg-ink-900! text-surface-app! border border-ink-900 hover:bg-accent! hover:border-accent shadow-none!'

// Color is a claim: only a gap beyond luck gets one.
const VERDICT_COLOR = { below: 'var(--diag-loss)', above: 'var(--diag-gain)', chance: 'var(--color-ink-700)' } as const

/** A template cut at {played} and {course}, the two moves set apart like in a chess book. */
export function WithMoves({ template, played, course }: { template: string; played: string; course: string }) {
  return (
    <>
      {template.split(/(\{played\}|\{course\})/).map((piece, index) => {
        if (piece === '{played}') return <b key={index} className="font-semibold whitespace-nowrap text-ink-900">{played}</b>
        if (piece === '{course}') return <b key={index} className="font-semibold whitespace-nowrap text-(--diag-gain)">{course}</b>
        return piece
      })}
    </>
  )
}

/** The points made against the points predicted, on a line from 0 to 100%, over the 95% band. */
export function ScoreRuler({ stat, t, locale }: { stat: OpeningStat; t: DiagnosisText; locale: Locale }) {
  const v = t.visual
  const at = (share: number) => Math.max(0, Math.min(100, share * 100))
  const score = percent(locale, stat.score)
  const expected = percent(locale, stat.expectedScore)
  const margin = pointsText(marginPoints(stat), t, locale)
  const low = at(stat.score - stat.marginOfError)
  const color = VERDICT_COLOR[stat.verdict]

  return (
    <div role="img" aria-label={format(v.rulerLabel, { score, expected, margin })}>
      <div aria-hidden>
        <div className="relative h-9">
          <div className="absolute top-1/2 h-4 -translate-y-1/2 bg-(--diag-band)" style={{ left: `${low}%`, width: `${at(stat.score + stat.marginOfError) - low}%` }} />
          <div className="absolute inset-x-0 top-1/2 h-px bg-ink-400" />
          {[0, 25, 50, 75, 100].map((p) => (
            <div key={p} className="absolute top-1/2 h-2.5 w-px -translate-x-1/2 -translate-y-1/2 bg-ink-400" style={{ left: `${p}%` }} />
          ))}
          <div className="absolute inset-y-0 w-[3px] -translate-x-1/2 border border-ink-900 bg-surface-card" style={{ left: `${at(stat.expectedScore)}%` }} />
          <div className="absolute inset-y-0 w-[5px] -translate-x-1/2" style={{ left: `${at(stat.score)}%`, background: color }} />
        </div>
        <p className="mt-1.5 flex flex-wrap items-center gap-x-5 gap-y-1 font-display text-body text-ink-700">
          <span className="flex items-center gap-2">
            <span className="h-4 w-[5px]" style={{ background: color }} />
            {format(v.rulerScored, { score })}
          </span>
          <span className="flex items-center gap-2">
            <span className="h-4 w-[5px] border border-ink-900 bg-surface-card" />
            {format(v.rulerExpected, { expected })}
          </span>
          <span className="flex items-center gap-2">
            <span className="h-3 w-5 bg-(--diag-band)" />
            {format(v.rulerMargin, { margin })}
          </span>
        </p>
      </div>
    </div>
  )
}

// The one thing to do next: a book of ours, the lesson to open and the true reason for it.
function NextStepBlock({
  step,
  lead,
  diagnosis,
  signedIn,
  notices,
  t,
  locale,
}: {
  step: NextStep
  lead: DiagnosisLead
  diagnosis: OpeningDiagnosis
  signedIn: boolean
  // "Este livro é em português", by the language of the book.
  notices: Messages['common']['courseLanguage']['notice']
  t: DiagnosisText
  locale: Locale
}) {
  const n = t.next
  const href = nextStepHref(step)
  const label = step.lesson ? n.play : n.open
  const ownBook = lead.opening.course !== null

  return (
    <div className="border-l-2 border-ink-900 pl-4 sm:pl-5">
      <p className="text-caption leading-relaxed text-ink-600">
        {!ownBook && `${n.noBook} `}
        {nextStepReason(step, t, locale)}
      </p>
      {/* The names come from the API, in the language of the book. */}
      <p className="mt-1.5 font-display text-sub leading-snug text-ink-900" lang={step.course.language}>
        <b className="font-semibold">{courseName(step.course.name)}</b>
        {step.lesson && <span className="italic">, {lessonTitleParts(step.lesson.title, step.course.name).name}</span>}
      </p>
      {step.course.language !== locale && <p className="mt-1 text-caption text-ink-600">{notices[step.course.language]}.</p>}
      <div className="mt-4 flex flex-col sm:flex-row sm:items-center gap-x-4 gap-y-2">
        {signedIn ? (
          <Link href={href} className={buttonClasses({ size: 'lg', className: PRIMARY })}>
            {label}
          </Link>
        ) : (
          <>
            <GuestEntryButton label={label} variant="primary" size="lg" next={href} guided={step.lesson !== null} buttonClassName={PRIMARY} />
            <p className="text-caption text-ink-500">{n.free}</p>
          </>
        )}
      </div>
      {!ownBook && (
        <div className="mt-3">
          <CourseRequestButton family={lead.opening.family} color={lead.opening.color} platform={diagnosis.platform} />
        </div>
      )}
    </div>
  )
}

export function DiagnosisHero({
  diagnosis,
  lead,
  signedIn,
  sharePath,
  imageHref,
  notices,
  t,
  locale,
}: {
  diagnosis: OpeningDiagnosis
  lead: DiagnosisLead
  signedIn: boolean
  sharePath: string
  imageHref: string
  notices: Messages['common']['courseLanguage']['notice']
  t: DiagnosisText
  locale: Locale
}) {
  const v = t.visual
  const diagram = diagramOf(lead, t, locale)
  const { leaves } = diagram
  const board = annotatedBoardSvg({
    fen: diagram.fen,
    size: 520,
    label: diagram.caption ?? '',
    orientation: diagram.orientation,
    played: leaves?.played,
    course: leaves?.course,
    pieceHref: (color, role) => `/pieces/cburnett/${color}${role}.svg`,
    coordFont: 'var(--font-jetbrains-mono), monospace',
  })

  return (
    <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_minmax(0,520px)] gap-5 md:gap-16 items-start">
      <div className="contents md:block">
        <p className="diag-who order-1 text-body sm:text-sub">
          <b>{diagnosis.username}</b>,{' '}
          {format(v.whoGames, { count: formatNumber(locale, diagnosis.gamesAnalyzed), platform: PLATFORM_LABEL[diagnosis.platform] })}
        </p>
        <h2 id="resultado" className="diag-title order-2 pt-1 md:pt-3 text-title sm:text-display lg:text-display text-ink-900">
          {headline(lead, t, locale)}
        </h2>
        <p className="order-4 md:mt-5 max-w-[38ch] font-display text-body sm:text-sub leading-[1.4] text-ink-700">
          {leaves ? (
            <WithMoves template={leaves.lede} played={leaves.played.label} course={leaves.course.label} />
          ) : (
            expectation(lead, t, locale)
          )}
        </p>
        {diagnosis.nextStep && (
          <div className="order-5 md:mt-7">
            <NextStepBlock step={diagnosis.nextStep} lead={lead} diagnosis={diagnosis} signedIn={signedIn} notices={notices} t={t} locale={locale} />
          </div>
        )}
        <div className="order-6 md:mt-9 max-w-[520px]">
          <ScoreRuler stat={lead.opening} t={t} locale={locale} />
          <p className="mt-1 text-caption text-ink-600 leading-relaxed">
            {leaves && `${expectation(lead, t, locale)} `}
            {verdictSentence(lead.opening, diagnosis.minGames, t, locale)}
          </p>
        </div>
        <div className="order-7 md:mt-7">
          <ShareActions path={sharePath} imageHref={imageHref} fileName={`diagnostico-${diagnosis.username}.png`} />
        </div>
      </div>

      <figure className="order-3 w-full">
        <div className="w-full [&>svg]:w-full [&>svg]:h-auto" dangerouslySetInnerHTML={{ __html: board }} />
        {diagram.caption && <figcaption className="mt-2.5 font-display italic text-caption sm:text-body text-ink-500">{diagram.caption}</figcaption>}
        {leaves && (
          <dl className="mt-4 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-caption text-ink-600">
            <dt className="diag-note-move text-sub text-ink-900">{leaves.played.label}</dt>
            <dd className="font-display text-body self-center">{leaves.notePlayed}</dd>
            <dt className="diag-note-move text-sub text-(--diag-gain)">{leaves.course.label}</dt>
            <dd className="font-display text-body self-center">{leaves.noteCourse}</dd>
          </dl>
        )}
      </figure>
    </div>
  )
}
