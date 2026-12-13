import Link from 'next/link'
import { ArrowRight, ExternalLink } from 'lucide-react'
import type {
  CourseDeviation,
  GamePlatform,
  OpeningDiagnosis,
  OpeningStat,
  OpeningWeakness,
  RelatedCourse,
} from '@chess-openings/domain'
import { apiClient, type DiagnosisOutcome } from '@/lib/api-client'
import {
  PLATFORM_LABEL,
  courseHref,
  deviationParts,
  evaluationSentence,
  fenAfterMoves,
  marginSentence,
  numberedLine,
  openingTitle,
  percent,
  partialSentence,
  scoreSentence,
} from '@/lib/diagnosis'
import { MiniBoard } from '@/components/chess/MiniBoard'
import { buttonClasses } from '@/components/ui'
import { GuestEntryButton } from '@/components/GuestButton'
import { getI18n } from '@/i18n/server'
import { localizedPath } from '@/i18n/negotiate'
import { chooseHighlight, diagnosisPath, pointsText } from '@/lib/diagnosis-visual'
import { ShareActions } from './ShareActions'
import { CourseRequestButton } from './CourseRequestButton'
import { lichessExplorerUrl } from '@/lib/lichess-explorer'
import { PointsChart } from './PointsChart'
import { DiagnosisHero, OpeningFootnotes } from './DiagnosisHero'
import { lessonOf } from '@/lib/diagnosis-lesson'
import { cn } from '@/lib/cn'
import { format, formatDate, formatNumber, plural } from '@/i18n/format'
import type { Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'

type DiagnosisText = Messages['diagnosis']

const DATE: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }

export async function DiagnosisPending({ platform }: { platform: GamePlatform }) {
  const { t } = await getI18n()
  const text = t.diagnosis.pending
  return (
    <section className="mt-12 flex items-center gap-4 rounded-[14px] border border-border-subtle bg-surface-card p-6" aria-live="polite">
      <div className="w-8 h-8 shrink-0 rounded-full border-[3px] border-border-default border-t-accent animate-spin" role="status" aria-label={text.loading} />
      <div>
        <p className="font-medium text-ink-900">{format(text.fetching, { platform: PLATFORM_LABEL[platform] })}</p>
        <p className="text-[14px] text-ink-500">{text.time}</p>
      </div>
    </section>
  )
}

// The API names the failure with a code; the sentence is written here, in the visitor's language.
function failureMessage(
  outcome: Extract<DiagnosisOutcome, { ok: false }>,
  query: { platform: GamePlatform; username: string },
  t: DiagnosisText['failure'],
  locale: Locale,
): string {
  const platform = PLATFORM_LABEL[query.platform]
  if (outcome.code === 'PLAYER_NOT_FOUND' || outcome.status === 404) return format(t.notFound, { username: query.username, platform })
  if (outcome.code === 'SOURCE_UNAVAILABLE' || outcome.status === 503) {
    const wait = outcome.retryAfterSeconds ? plural(locale, Math.ceil(outcome.retryAfterSeconds / 60), t.retryIn) : t.retrySoon
    return `${format(t.unavailable, { platform })} ${wait}`
  }
  if (outcome.status === 400) return t.badRequest
  if (outcome.status === 429) return t.tooMany
  return t.generic
}

export default async function DiagnosisResult({
  platform,
  username,
  signedIn,
}: {
  platform: GamePlatform
  username: string
  signedIn: boolean
}) {
  const [outcome, { t, locale }] = await Promise.all([apiClient.diagnosis.run(platform, username), getI18n()])

  if (!outcome.ok) {
    const text = t.diagnosis.failure
    return (
      <section className="mt-12 rounded-[14px] border border-border-default bg-surface-card p-6" role="alert">
        <p className="font-display font-semibold text-[22px] text-ink-900">
          {outcome.status === 404 ? text.notFoundTitle : text.failedTitle}
        </p>
        <p className="mt-2 text-[15px] text-ink-500 leading-relaxed">{failureMessage(outcome, { platform, username }, text, locale)}</p>
      </section>
    )
  }

  return <Diagnosis diagnosis={outcome.diagnosis} signedIn={signedIn} t={t.diagnosis} locale={locale} />
}

interface TextProps {
  t: DiagnosisText
  locale: Locale
}

function Diagnosis({ diagnosis, signedIn, t, locale }: { diagnosis: OpeningDiagnosis; signedIn: boolean } & TextProps) {
  const { gamesAnalyzed, weaknesses, strengths, firstGameAt, lastGameAt } = diagnosis
  const where = PLATFORM_LABEL[diagnosis.platform]
  const r = t.result
  const minGames = formatNumber(locale, diagnosis.minGames)
  const partial = partialSentence(diagnosis, t.sentences, locale)

  if (gamesAnalyzed === 0) {
    return (
      <section className="mt-12 rounded-[14px] border border-border-default bg-surface-card p-6">
        <p className="font-display font-semibold text-[22px] text-ink-900">{r.noGamesTitle}</p>
        <p className="mt-2 text-[15px] text-ink-500 leading-relaxed">
          {format(r.noGames, { username: diagnosis.username, platform: where })}
        </p>
      </section>
    )
  }

  const highlight = chooseHighlight(diagnosis, t, locale)
  const path = diagnosisPath(diagnosis.platform, diagnosis.username)
  const sharePath = localizedPath(path, locale)
  const imageHref = `${localizedPath(`${path}/cartao`, locale)}?formato=retrato`
  // Direction A: the costliest weakness, when the player leaves a course's line, becomes the
  // annotated diagram at the top; the other openings follow as footnotes.
  const [lead] = weaknesses
  const lesson = lead ? lessonOf(lead, t, locale) : null
  const leadKey = lead ? `${lead.family}-${lead.color}` : null
  const footnotes = diagnosis.openings
    .filter((o) => `${o.family}-${o.color}` !== leadKey)
    .sort((a, b) => Math.abs(b.pointsDiff) - Math.abs(a.pointsDiff))
    .slice(0, 8)
  const cardWeaknesses = lesson ? weaknesses.slice(1) : weaknesses

  return (
    <section className="mt-4 sm:mt-6" aria-labelledby="resultado">
      <p className={cn('text-[14px] text-ink-500', lesson && 'sr-only')}>
        {plural(locale, gamesAnalyzed, r.analyzed)} <span className="font-semibold text-ink-700">{diagnosis.username}</span>{' '}
        {format(r.onPlatform, { platform: where })}
        {firstGameAt &&
          lastGameAt &&
          format(r.range, { from: formatDate(locale, firstGameAt, DATE), to: formatDate(locale, lastGameAt, DATE) })}
        .
      </p>
      {partial && (
        <p className="mt-4 max-w-2xl rounded-[10px] border border-border-default bg-surface-sunken px-4 py-3 text-[15px] text-ink-700 leading-relaxed">
          {partial}
        </p>
      )}
      {lesson && lead ? (
        <div className="pt-6">
          <DiagnosisHero
            diagnosis={diagnosis}
            weakness={lead}
            lesson={lesson}
            highlight={highlight}
            signedIn={signedIn}
            sharePath={sharePath}
            imageHref={imageHref}
            t={t}
            locale={locale}
          />
          <OpeningFootnotes openings={footnotes} t={t} locale={locale} />
        </div>
      ) : (
        <>
          <h2 id="resultado" className="pt-6 max-w-3xl diag-title font-display text-[34px] sm:text-[48px] text-ink-900">
            {highlight.sentence}
          </h2>
          {highlight.detail && (
            <p className="mt-4 max-w-2xl text-[16px] sm:text-[17px] text-ink-700 leading-relaxed">
              {highlight.detail} {highlight.confidence}
            </p>
          )}
          {highlight.kind === 'none' && (
            <p className="mt-4 max-w-2xl text-[16px] text-ink-500 leading-relaxed">{format(t.visual.noneChart, { minGames })}</p>
          )}
          <div className="mt-6">
            <ShareActions path={sharePath} imageHref={imageHref} fileName={`diagnostico-${diagnosis.username}.png`} />
          </div>
        </>
      )}

      {cardWeaknesses.length > 0 && (
        <>
          <h3 className="pt-16 font-display font-semibold text-[28px] sm:text-[34px] leading-tight">{r.weakTitle}</h3>
          <ol className="mt-6 space-y-6">
            {cardWeaknesses.map((weakness) => (
              <WeaknessCard
                key={`${weakness.family}-${weakness.color}`}
                weakness={weakness}
                platform={diagnosis.platform}
                returnPath={path}
                signedIn={signedIn}
                t={t}
                locale={locale}
              />
            ))}
          </ol>
        </>
      )}

      {strengths.length > 0 && (
        <>
          <h3 className="pt-16 font-display font-semibold text-[28px] sm:text-[34px] leading-tight">{t.visual.strengthsTitle}</h3>
          <ul className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4">
            {strengths.map((strength) => (
              <StrengthCard key={`${strength.family}-${strength.color}`} strength={strength} t={t} locale={locale} />
            ))}
          </ul>
        </>
      )}

      <PointsChart openings={diagnosis.openings} t={t} locale={locale} />

      <details className="mt-12 rounded-[14px] border border-border-default bg-surface-card">
        <summary className="cursor-pointer select-none px-5 py-4 font-semibold text-ink-800">{r.allOpenings}</summary>
        <OpeningsTable openings={diagnosis.openings} t={t} locale={locale} />
      </details>

      <details className="mt-4 rounded-[14px] border border-border-default bg-surface-card">
        <summary className="cursor-pointer select-none px-5 py-4 font-semibold text-ink-800">{r.howTitle}</summary>
        <div className="px-5 pb-5 space-y-3 text-[15px] text-ink-600 leading-relaxed max-w-3xl">
          <p>{r.how1}</p>
          <p>{format(r.how2, { minGames })}</p>
          <p>{r.how3}</p>
        </div>
      </details>
    </section>
  )
}

interface WeaknessProps {
  weakness: OpeningWeakness
  platform: GamePlatform
  // This diagnosis, where a sign-up brings the visitor back to.
  returnPath: string
  signedIn: boolean
}

function WeaknessCard({ weakness, platform, returnPath, signedIn, t, locale }: WeaknessProps & TextProps) {
  const deviation = weakness.course?.deviation ?? null
  const boardLine = deviation ? deviation.line : weakness.typicalLine
  const line = numberedLine(boardLine, locale)

  return (
    <li className="rounded-[16px] border border-border-default bg-surface-card shadow-sm overflow-hidden">
      <div className="p-5 sm:p-7 grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_220px] gap-6 md:gap-8">
        <div className="min-w-0">
          <h3 className="font-display font-semibold text-[26px] sm:text-[30px] leading-tight">
            {openingTitle(weakness.family, weakness.color, t.sentences, locale)}
          </h3>
          <p className="mt-3 text-[16px] sm:text-[17px] text-ink-800 leading-relaxed">{scoreSentence(weakness, t.sentences, locale)}</p>

          <ScoreBars score={weakness.score} expected={weakness.expectedScore} tone="below" t={t} locale={locale} />

          <p className="mt-4 text-[14px] text-ink-500 leading-relaxed">{marginSentence(weakness, t.sentences, locale)}</p>
          {weakness.evaluation && (
            <p className="mt-2 text-[14px] text-ink-500 leading-relaxed">{evaluationSentence(weakness.evaluation, t.sentences, locale)}</p>
          )}
        </div>

        {boardLine.length > 0 && (
          <figure className="w-full max-w-[260px] md:max-w-none mx-auto md:mx-0">
            <MiniBoard fen={fenAfterMoves(boardLine)} orientation={weakness.color} label={format(t.result.positionAfter, { line })} />
            <figcaption className="mt-2 text-[13px] text-ink-500 leading-snug">
              {deviation ? t.result.whereYouLeave : t.result.typicalPosition}
              <span className="moves text-ink-800">{line}</span>
              {deviation && <DeviationMoves deviation={deviation} t={t} locale={locale} />}
            </figcaption>
          </figure>
        )}
      </div>

      {weakness.course ? (
        <CourseBox weakness={weakness} signedIn={signedIn} t={t} locale={locale} />
      ) : (
        <NoCourseBox weakness={weakness} platform={platform} returnPath={returnPath} signedIn={signedIn} t={t} locale={locale} />
      )}
    </li>
  )
}

function StrengthCard({ strength, t, locale }: { strength: OpeningStat } & TextProps) {
  return (
    <li className="rounded-[16px] border border-border-default bg-surface-card p-5 sm:p-6">
      <p className="font-display font-semibold text-[22px] leading-tight text-ink-900">
        {openingTitle(strength.family, strength.color, t.sentences, locale)}
      </p>
      <p className="mt-2 text-[15px] text-ink-700 leading-relaxed">
        {format(t.visual.strengthPoints, {
          points: pointsText(strength.pointsDiff, t, locale, { signed: true }),
          games: plural(locale, strength.games, t.sentences.games),
        })}
      </p>
      <ScoreBars score={strength.score} expected={strength.expectedScore} tone="above" t={t} locale={locale} />
      <p className="mt-3 text-[13px] text-ink-500 leading-relaxed">{marginSentence(strength, t.sentences, locale)}</p>
    </li>
  )
}

function DeviationMoves({ deviation, t, locale }: { deviation: CourseDeviation } & TextProps) {
  const parts = deviationParts(deviation, t.sentences, locale)
  return (
    <span className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-[14px]">
      <span className="text-ink-500">{t.visual.youPlay}</span>
      <span className="moves text-chart-below font-semibold">{parts.played}</span>
      <span className="text-ink-500">{t.visual.coursePlays}</span>
      <span className="moves text-accent font-semibold">{parts.course}</span>
    </span>
  )
}

function ScoreBars({ score, expected, tone, t, locale }: { score: number; expected: number; tone: 'below' | 'above' } & TextProps) {
  const rows = [
    { label: t.result.youScored, value: score, bar: tone === 'below' ? 'bg-chart-below' : 'bg-chart-above' },
    { label: t.result.expected, value: expected, bar: 'bg-ink-700' },
  ]
  return (
    <dl className="mt-5 space-y-2.5 max-w-md">
      {rows.map((row) => (
        <div key={row.label} className="grid grid-cols-[76px_minmax(0,1fr)_44px] items-center gap-3">
          <dt className="text-[13px] text-ink-500">{row.label}</dt>
          <div className="h-2.5 rounded-full bg-surface-sunken overflow-hidden">
            <div className={`h-full rounded-full ${row.bar}`} style={{ width: `${Math.max(2, row.value * 100)}%` }} />
          </div>
          <dd className="font-display oldstyle-nums text-[19px] leading-none text-ink-900 text-right">{percent(locale, row.value)}</dd>
        </div>
      ))}
    </dl>
  )
}

function CourseLink({ href, label, signedIn, t }: { href: string; label: string; signedIn: boolean; t: DiagnosisText }) {
  if (signedIn) {
    return (
      <Link href={href} className={buttonClasses({ className: 'shrink-0' })}>
        {label}
        <ArrowRight className="w-4 h-4" />
      </Link>
    )
  }
  // Without a session the course page would send the visitor to the login and lose the
  // click: enter as a guest and land on the course.
  return (
    <div className="shrink-0 flex flex-col items-stretch sm:items-end gap-1.5">
      <GuestEntryButton label={label} variant="primary" next={href} />
      <p className="text-[12px] text-ink-500">{t.result.asGuest}</p>
    </div>
  )
}

// A weakness the catalog has no course for: the closest course when a true kinship exists,
// the "I want this course" vote, and free help at the exact position on Lichess.
function NoCourseBox({ weakness, platform, returnPath, signedIn, t }: WeaknessProps & TextProps) {
  const n = t.noCourse
  const related: RelatedCourse | null = weakness.relatedCourse
  const explorerLine = weakness.typicalLine

  return (
    <div className="border-t border-border-subtle bg-surface-raised divide-y divide-border-subtle">
      {related && (
        <div className="bg-accent-subtle px-5 sm:px-7 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-[14px] font-semibold text-accent">{n.relatedLabel}</p>
            {/* The course name comes from the API in the course language. */}
            <p className="font-display font-semibold text-[22px] text-ink-900 leading-tight">{related.name}</p>
            <p className="text-[14px] text-ink-600 mt-1 leading-relaxed">{n.kinship[related.kinship]}</p>
          </div>
          <CourseLink href={courseHref(related)} label={n.seeRelated} signedIn={signedIn} t={t} />
        </div>
      )}
      <div className="px-5 sm:px-7 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[15px] font-semibold text-ink-900">{t.result.noCourse}</p>
          {explorerLine.length > 0 && (
            <a
              href={lichessExplorerUrl(explorerLine, weakness.color)}
              target="_blank"
              rel="noopener"
              className="mt-1.5 inline-flex items-center gap-1.5 text-[14px] text-accent font-medium underline underline-offset-4 hover:no-underline"
            >
              {n.explorer}
              <ExternalLink className="w-3.5 h-3.5" aria-hidden />
              <span className="sr-only">{n.newTab}</span>
            </a>
          )}
        </div>
        <CourseRequestButton
          family={weakness.family}
          color={weakness.color}
          platform={platform}
          returnPath={returnPath}
          primary={!related}
        />
      </div>
    </div>
  )
}

function CourseBox({ weakness, signedIn, t, locale }: { weakness: OpeningWeakness; signedIn: boolean } & TextProps) {
  const { course } = weakness
  const r = t.result
  if (!course) return null

  return (
    <div className="border-t border-border-subtle bg-accent-subtle px-5 sm:px-7 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="min-w-0">
        <p className="text-[14px] font-semibold text-accent">{t.visual.theFix}</p>
        {/* The course name comes from the API in the course language. */}
        <p className="font-display font-semibold text-[22px] text-ink-900 leading-tight">{course.name}</p>
        <p className="text-[14px] text-ink-600 mt-1 leading-relaxed">
          {format(r.coverage, { covered: formatNumber(locale, course.coveredGames), games: formatNumber(locale, weakness.games) })}
          {course.deviation && <> <Deviation deviation={course.deviation} t={t} locale={locale} /></>}
        </p>
      </div>
      <CourseLink href={courseHref(course)} label={r.seeCourse} signedIn={signedIn} t={t} />
    </div>
  )
}

// The sentence with its moves set apart like a chess book: the template is cut at each slot.
function Deviation({ deviation, t, locale }: { deviation: CourseDeviation } & TextProps) {
  const parts = deviationParts(deviation, t.sentences, locale)
  const pieces = t.sentences.deviation.split(/(\{\w+\})/)
  return (
    <>
      {pieces.map((piece, index) => {
        if (piece === '{games}') return parts.games
        if (piece === '{played}') return <span key={index} className="moves">{parts.played}</span>
        if (piece === '{course}') return <span key={index} className="moves">{parts.course}</span>
        return piece
      })}
    </>
  )
}

function OpeningsTable({ openings, t, locale }: { openings: OpeningStat[] } & TextProps) {
  const r = t.result
  return (
    <div className="overflow-x-auto border-t border-border-subtle">
      <table className="w-full text-left text-[14px]">
        <thead className="bg-surface-sunken text-[13px] text-ink-600">
          <tr>
            <th className="px-4 sm:px-5 py-3 font-semibold">{r.tableOpening}</th>
            <th className="px-3 py-3 font-semibold text-right">{r.tableGames}</th>
            <th className="px-3 py-3 font-semibold text-right">{r.tableYou}</th>
            <th className="px-4 sm:px-5 py-3 font-semibold text-right">{r.tableExpected}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border-subtle">
          {openings.map((o) => (
            <tr key={`${o.family}-${o.color}`}>
              <td className="px-4 sm:px-5 py-3 text-ink-900">
                {openingTitle(o.family, o.color, t.sentences, locale)}
              </td>
              <td className="px-3 py-3 font-display oldstyle-nums text-[17px] text-right text-ink-700">{formatNumber(locale, o.games)}</td>
              <td className={`px-3 py-3 font-display oldstyle-nums text-[17px] text-right ${o.pointsDiff < 0 ? 'text-danger-strong' : 'text-success-strong'}`}>
                {percent(locale, o.score)}
              </td>
              <td className="px-4 sm:px-5 py-3 font-display oldstyle-nums text-[17px] text-right text-ink-700">{percent(locale, o.expectedScore)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
