import Link from 'next/link'
import type { GamePlatform, OpeningDiagnosis, OpeningStat } from '@chess-openings/domain'
import { apiClient, type DiagnosisOutcome } from '@/lib/api-client'
import { PLATFORM_LABEL, evaluationSentence, openingTitle, partialSentence, percent, scoreSentence } from '@/lib/diagnosis'
import { getI18n } from '@/i18n/server'
import { localizedPath } from '@/i18n/negotiate'
import { diagnosisPath } from '@/lib/diagnosis-visual'
import { otherFindings } from '@/lib/diagnosis-reading'
import { bookOffer, type BookOfferView } from '@/lib/book-offer'
import { loadBook } from '@/lib/load-arrival'
import { DiagnosisBeacon } from '@/components/metrics/DiagnosisBeacon'
import { PointsChart } from './PointsChart'
import { DiagnosisHero } from './DiagnosisHero'
import { format, formatDate, formatNumber, plural, type DateOptions } from '@/i18n/format'
import type { Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'

type DiagnosisText = Messages['diagnosis']

const DATE: DateOptions = { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }

export async function DiagnosisPending({ platform }: { platform: GamePlatform }) {
  const { t } = await getI18n()
  const text = t.diagnosis.pending
  return (
    <section className="mt-12 flex items-center gap-4 sheet p-6" aria-live="polite">
      <div className="w-8 h-8 shrink-0 rounded-full border-[3px] border-border-default border-t-accent animate-spin" role="status" aria-label={text.loading} />
      <div>
        <p className="font-medium text-ink-900">{format(text.fetching, { platform: PLATFORM_LABEL[platform] })}</p>
        <p className="text-caption text-ink-500">{text.time}</p>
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
  const { t, locale } = await getI18n()
  const outcome = await apiClient.diagnosis.run(platform, username, locale)

  if (!outcome.ok) {
    const text = t.diagnosis.failure
    return (
      <section className="mt-12 sheet p-6" role="alert">
        <p className="font-display font-semibold text-sub text-ink-900">
          {outcome.status === 404 ? text.notFoundTitle : text.failedTitle}
        </p>
        <p className="mt-2 text-caption text-ink-500 leading-relaxed">{failureMessage(outcome, { platform, username }, text, locale)}</p>
      </section>
    )
  }

  const { diagnosis } = outcome
  // The cover is a courtesy: without the catalog the reading still stands.
  const book = diagnosis.nextStep && (await loadBook(diagnosis.nextStep.course.slug).catch(() => null))
  return (
    <>
      <DiagnosisBeacon />
      <Diagnosis diagnosis={diagnosis} book={book && bookOffer(book, locale, t)} signedIn={signedIn} t={t.diagnosis} locale={locale} />
    </>
  )
}

interface TextProps {
  t: DiagnosisText
  locale: Locale
}

function Diagnosis({
  diagnosis,
  book,
  signedIn,
  t,
  locale,
}: { diagnosis: OpeningDiagnosis; book: BookOfferView | null; signedIn: boolean } & TextProps) {
  const { lead, firstGameAt, lastGameAt } = diagnosis
  const r = t.result
  const partial = partialSentence(diagnosis, t.sentences, locale)

  if (!lead) {
    return (
      <section className="mt-12 sheet p-6">
        <p className="font-display font-semibold text-sub text-ink-900">{r.noGamesTitle}</p>
        <p className="mt-2 text-caption text-ink-500 leading-relaxed">
          {format(r.noGames, { username: diagnosis.username, platform: PLATFORM_LABEL[diagnosis.platform] })}
        </p>
      </section>
    )
  }

  const path = diagnosisPath(diagnosis.platform, diagnosis.username)
  const { weaknesses, strengths } = otherFindings(diagnosis)

  return (
    <section className="mt-4 sm:mt-6" aria-labelledby="resultado">
      {partial && (
        <p className="mb-5 max-w-3xl rounded-[2px] border-l-2 border-border-strong bg-surface-sunken px-4 py-3 text-caption text-ink-700 leading-relaxed">
          {partial}
        </p>
      )}
      <div>
        <DiagnosisHero
          diagnosis={diagnosis}
          lead={lead}
          book={book}
          signedIn={signedIn}
          sharePath={localizedPath(path, locale)}
          imageHref={`${localizedPath(`${path}/cartao`, locale)}?formato=retrato`}
          t={t}
          locale={locale}
        />
      </div>

      <Findings title={r.weakTitle} stats={weaknesses} t={t} locale={locale} />
      <Findings title={r.strongTitle} stats={strengths} t={t} locale={locale} />

      <PointsChart openings={diagnosis.openings} t={t} locale={locale} />

      {signedIn && (
        <p className="mt-10 max-w-3xl text-body leading-relaxed text-ink-700">
          {r.mistakes}{' '}
          <Link href="/treino/erros" className="inline-block py-1 font-semibold text-accent underline underline-offset-4 hover:text-accent-hover">{r.mistakesLink}</Link>
        </p>
      )}

      <details className="mt-12 sheet">
        <summary className="cursor-pointer select-none px-5 py-4 font-semibold text-ink-800">{r.allNumbers}</summary>
        <OpeningsTable openings={diagnosis.openings} t={t} locale={locale} />
      </details>

      <details className="mt-4 sheet">
        <summary className="cursor-pointer select-none px-5 py-4 font-semibold text-ink-800">{r.howTitle}</summary>
        <div className="px-5 pb-5 space-y-3 text-caption text-ink-600 leading-relaxed max-w-3xl">
          {firstGameAt && lastGameAt && (
            <p>{format(r.period, { from: formatDate(locale, firstGameAt, DATE), to: formatDate(locale, lastGameAt, DATE) })}</p>
          )}
          <p>{r.how1}</p>
          <p>{format(r.how2, { minGames: formatNumber(locale, diagnosis.minGames) })}</p>
          <p>{r.how3}</p>
        </div>
      </details>
    </section>
  )
}

// The other openings with a proven gap, one sentence each: most players have none.
function Findings({ title, stats, t, locale }: { title: string; stats: OpeningStat[] } & TextProps) {
  if (stats.length === 0) return null
  return (
    <section className="pt-14 max-w-3xl">
      <h3 className="font-display font-semibold text-title leading-tight">{title}</h3>
      <ul className="mt-4 divide-y divide-border-subtle">
        {stats.map((stat) => (
          <li key={`${stat.family}-${stat.color}`} className="py-4 font-display text-body sm:text-sub leading-snug text-ink-800">
            {scoreSentence(stat, t.sentences, locale)}
            {stat.evaluation && <span className="mt-1 block text-body text-ink-600">{evaluationSentence(stat.evaluation, t.sentences, locale)}</span>}
          </li>
        ))}
      </ul>
    </section>
  )
}

// Color is a claim: only a gap beyond luck gets one.
const VERDICT_TEXT = { below: 'text-danger-strong', above: 'text-success-strong', chance: 'text-ink-700' } as const

function OpeningsTable({ openings, t, locale }: { openings: OpeningStat[] } & TextProps) {
  const r = t.result
  return (
    <div className="overflow-x-auto border-t border-border-subtle">
      <table className="w-full text-left text-caption">
        <thead className="bg-surface-sunken text-caption text-ink-600">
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
              <td className="px-3 py-3 font-display oldstyle-nums text-body text-right text-ink-700">{formatNumber(locale, o.games)}</td>
              <td className={`px-3 py-3 font-display oldstyle-nums text-body text-right ${VERDICT_TEXT[o.verdict]}`}>
                {percent(locale, o.score)}
              </td>
              <td className="px-4 sm:px-5 py-3 font-display oldstyle-nums text-body text-right text-ink-700">{percent(locale, o.expectedScore)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
