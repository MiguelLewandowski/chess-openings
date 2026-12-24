import type { DiagnosisLead, NextStep, OpeningDiagnosis, OpeningStat } from '@chess-openings/domain'
import { PLATFORM_LABEL, percent } from '@/lib/diagnosis'
import { marginPoints, pointsText } from '@/lib/diagnosis-visual'
import { diagramOf, expectation, headline, lessonLabel, nextStepHref, nextStepReason, verdictSentence } from '@/lib/diagnosis-reading'
import { annotatedBoardSvg } from '@/lib/annotated-board'
import type { BookOfferView } from '@/lib/book-offer'
import { BookOffer } from '@/components/shelf/BookOffer'
import { format, formatNumber } from '@/i18n/format'
import type { Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'
import { ShareActions } from './ShareActions'
import { CourseRequestButton } from './CourseRequestButton'

type DiagnosisText = Messages['diagnosis']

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
function NextStepOffer({
  step,
  book,
  lead,
  diagnosis,
  signedIn,
  t,
  locale,
}: {
  step: NextStep
  book: BookOfferView
  lead: DiagnosisLead
  diagnosis: OpeningDiagnosis
  signedIn: boolean
  t: DiagnosisText
  locale: Locale
}) {
  const n = t.next
  const ownBook = lead.opening.course !== null
  return (
    <BookOffer
      book={book}
      why={`${ownBook ? '' : `${n.noBook} `}${nextStepReason(step, t, locale)}`}
      lesson={step.lesson ? lessonLabel(step.lesson, step.course.name, t) : undefined}
      href={nextStepHref(step)}
      action={step.lesson ? n.play : n.open}
      free={n.free}
      guided={step.lesson !== null}
      signedIn={signedIn}
    >
      {!ownBook && (
        <div className="mt-2">
          <CourseRequestButton family={lead.opening.family} color={lead.opening.color} platform={diagnosis.platform} />
        </div>
      )}
    </BookOffer>
  )
}

export function DiagnosisHero({
  diagnosis,
  lead,
  book,
  signedIn,
  sharePath,
  imageHref,
  t,
  locale,
}: {
  diagnosis: OpeningDiagnosis
  lead: DiagnosisLead
  // The book of the next step; null without one (or when the catalog did not answer).
  book: BookOfferView | null
  signedIn: boolean
  sharePath: string
  imageHref: string
  t: DiagnosisText
  locale: Locale
}) {
  const v = t.visual
  const diagram = diagramOf(lead, t, locale)
  const { leaves } = diagram
  const shareTitle = format(t.result.metaTitle, { username: diagnosis.username })
  const board = annotatedBoardSvg({
    fen: diagram.fen,
    size: 520,
    label: diagram.caption ?? '',
    orientation: diagram.orientation,
    played: leaves?.played,
    course: leaves?.course,
    pieceHref: (color, role) => `/pieces/cburnett/${color}${role}.svg`,
    coordFont: 'var(--font-display)',
    print: true,
  })

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,460px)] gap-x-14 gap-y-5 items-start">
      <div className="contents lg:block">
        <p className="diag-who order-1 text-body sm:text-sub">
          <b>{diagnosis.username}</b>,{' '}
          {format(v.whoGames, { count: formatNumber(locale, diagnosis.gamesAnalyzed), platform: PLATFORM_LABEL[diagnosis.platform] })}
        </p>
        <h2 id="resultado" className="diag-title order-2 lg:mt-2 text-title sm:text-display text-ink-900">
          {headline(lead, t, locale)}
        </h2>
        <p className="order-3 lg:mt-3 max-w-[44ch] font-display text-body sm:text-sub leading-[1.4] text-ink-700">
          {leaves ? (
            <WithMoves template={leaves.lede} played={leaves.played.label} course={leaves.course.label} />
          ) : (
            expectation(lead, t, locale)
          )}
        </p>
        {diagnosis.nextStep && book && (
          <div className="order-4 lg:mt-5">
            <NextStepOffer step={diagnosis.nextStep} book={book} lead={lead} diagnosis={diagnosis} signedIn={signedIn} t={t} locale={locale} />
          </div>
        )}
        <div className="order-6 mt-3 lg:mt-7 max-w-[560px]">
          <ScoreRuler stat={lead.opening} t={t} locale={locale} />
          <p className="mt-1.5 text-caption text-ink-600 leading-relaxed">
            {leaves && `${expectation(lead, t, locale)} `}
            {verdictSentence(lead.opening, diagnosis.minGames, t, locale)}
          </p>
        </div>
      </div>

      <figure className="order-5 w-full max-w-[460px] mx-auto lg:mx-0">
        <div className="w-full shadow-(--shadow-paper) [&>svg]:w-full [&>svg]:h-auto" dangerouslySetInnerHTML={{ __html: board }} />
        {diagram.caption && <figcaption className="mt-2.5 font-display italic text-caption leading-snug text-ink-600">{diagram.caption}</figcaption>}
        {leaves && (
          <dl className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-caption text-ink-700">
            <dt className="diag-note-move text-sub text-ink-900">{leaves.played.label}</dt>
            <dd className="font-display self-center">{leaves.notePlayed}</dd>
            <dt className="diag-note-move text-sub text-(--diag-gain)">{leaves.course.label}</dt>
            <dd className="font-display self-center">{leaves.noteCourse}</dd>
          </dl>
        )}
        <ShareActions path={sharePath} title={shareTitle} imageHref={imageHref} fileName={`diagnostico-${diagnosis.username}.png`} className="mt-4" />
      </figure>
    </div>
  )
}
