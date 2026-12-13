import Link from 'next/link'
import type { OpeningDiagnosis, OpeningStat, OpeningWeakness } from '@chess-openings/domain'
import { PLATFORM_LABEL, colorLabel, courseHref, openingTitle, percent } from '@/lib/diagnosis'
import { formatPoints, marginPoints, pointsText, type Highlight } from '@/lib/diagnosis-visual'
import type { Lesson } from '@/lib/diagnosis-lesson'
import { annotatedBoardSvg } from '@/lib/annotated-board'
import { buttonClasses } from '@/components/ui'
import { GuestEntryButton } from '@/components/GuestButton'
import { cn } from '@/lib/cn'
import { format, formatNumber, plural } from '@/i18n/format'
import type { Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'
import { ShareActions } from './ShareActions'

type DiagnosisText = Messages['diagnosis']

// The ink button of the mockup: the one strong action of the page.
const PRIMARY = 'bg-ink-900! text-surface-app! border border-ink-900 hover:bg-accent! hover:border-accent shadow-none!'

/** A template cut at {played} and {course}, the two moves set in color like a chess book. */
function WithMoves({ template, played, course }: { template: string; played: string; course: string }) {
  return (
    <>
      {template.split(/(\{played\}|\{course\})/).map((piece, index) => {
        if (piece === '{played}') return <b key={index} className="font-semibold text-(--diag-loss)">{played}</b>
        if (piece === '{course}') return <b key={index} className="font-semibold text-(--diag-gain)">{course}</b>
        return piece
      })}
    </>
  )
}

/** The dimension line of the mockup: 0–100% of the points, what was made, what was predicted, the 95% band. */
export function ScoreRuler({ stat, t, locale }: { stat: OpeningStat; t: DiagnosisText; locale: Locale }) {
  const w = 520
  const x = (p: number) => 8 + ((w - 16) * Math.max(0, Math.min(100, p))) / 100
  const score = stat.score * 100
  const expected = stat.expectedScore * 100
  const band = (marginPoints(stat) / stat.games) * 100
  const y = 70
  const scored = format(t.visual.rulerScored, { score: percent(locale, stat.score) })
  const predicted = format(t.visual.rulerExpectedShort, { expected: percent(locale, stat.expectedScore) })
  const margin = pointsText(marginPoints(stat), t, locale)
  const left = Math.min(score, expected)
  const right = Math.max(score, expected)
  const diffColor = stat.pointsDiff < 0 ? 'var(--diag-loss)' : 'var(--diag-gain)'

  return (
    <svg
      viewBox={`0 0 ${w} 150`}
      width="100%"
      role="img"
      aria-label={format(t.visual.rulerLabel, { score: percent(locale, stat.score), expected: percent(locale, stat.expectedScore), margin })}
      className="block font-display"
    >
      <rect x={x(score - band)} y={y - 9} width={x(score + band) - x(score - band)} height={18} fill="var(--diag-band)" />
      <line x1={x(0)} y1={y} x2={x(100)} y2={y} stroke="var(--color-ink-400)" />
      {Array.from({ length: 11 }, (_, i) => i * 10).map((p) => (
        <line key={p} x1={x(p)} y1={y - (p % 50 ? 4 : 8)} x2={x(p)} y2={y + (p % 50 ? 4 : 8)} stroke="var(--color-ink-400)" />
      ))}
      <line x1={x(score)} y1={y - 30} x2={x(score)} y2={y + 12} stroke={diffColor} strokeWidth={3} />
      <line x1={x(expected)} y1={y - 30} x2={x(expected)} y2={y + 12} stroke="var(--color-ink-900)" strokeWidth={3} />
      <line x1={x(left) + 4} y1={y - 22} x2={x(right) - 4} y2={y - 22} stroke="var(--color-ink-900)" />
      <text x={(x(score) + x(expected)) / 2} y={y - 34} textAnchor="middle" fontWeight={600} fontSize={26} fill={diffColor}>
        {pointsText(stat.pointsDiff, t, locale, { signed: true })}
      </text>
      <text x={x(left) - 8} y={y + 34} textAnchor="end" fontStyle="italic" fontSize={19} fill="var(--color-ink-600)">
        {score <= expected ? scored : predicted}
      </text>
      <text x={x(right) + 8} y={y + 34} fontStyle="italic" fontSize={19} fill="var(--color-ink-600)">
        {score <= expected ? predicted : scored}
      </text>
      <text x={x(Math.min(score - band, left))} y={y + 62} fontStyle="italic" fontSize={17} fill="var(--color-ink-500)">
        {format(t.visual.rulerBand, { margin, games: plural(locale, stat.games, t.sentences.games) })}
      </text>
    </svg>
  )
}

export function DiagnosisHero({
  diagnosis,
  weakness,
  lesson,
  highlight,
  signedIn,
  sharePath,
  imageHref,
  t,
  locale,
}: {
  diagnosis: OpeningDiagnosis
  weakness: OpeningWeakness
  lesson: Lesson
  highlight: Highlight
  signedIn: boolean
  sharePath: string
  imageHref: string
  t: DiagnosisText
  locale: Locale
}) {
  const v = t.visual
  const course = weakness.course
  const board = annotatedBoardSvg({
    fen: lesson.fen,
    size: 520,
    label: format(v.figcaption, { line: lesson.line }),
    played: lesson.played,
    course: lesson.course,
    pieceHref: (color, role) => `/pieces/cburnett/${color}${role}.svg`,
    coordFont: 'var(--font-jetbrains-mono), monospace',
  })

  return (
    <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_minmax(0,520px)] gap-5 md:gap-16 items-start">
      <div className="contents md:block">
        <p className="diag-who order-1 text-[18px] sm:text-[20px]">
          <b>{diagnosis.username}</b>,{' '}
          {format(v.whoGames, { count: formatNumber(locale, diagnosis.gamesAnalyzed), platform: PLATFORM_LABEL[diagnosis.platform] })}
        </p>
        <h2 id="resultado" className="diag-title order-2 pt-1 md:pt-3 text-[38px] sm:text-[52px] lg:text-[64px] text-ink-900">
          {lesson.title ?? highlight.sentence}
        </h2>
        <p className="order-4 md:mt-5 max-w-[34ch] font-display text-[19px] sm:text-[23px] leading-[1.4] text-ink-600">
          <WithMoves template={lesson.lede} played={lesson.played.label.replace(/[?!]+$/, '')} course={lesson.course.label.replace(/[?!]+$/, '')} />
        </p>
        <div className="order-5 md:mt-7">
          <ShareActions path={sharePath} imageHref={imageHref} fileName={`diagnostico-${diagnosis.username}.png`}>
            {course &&
              (signedIn ? (
                <Link href={courseHref(course)} className={buttonClasses({ size: 'lg', className: PRIMARY })}>
                  {v.seeCourseOf}
                </Link>
              ) : (
                <GuestEntryButton label={v.seeCourseOf} variant="primary" size="lg" next={courseHref(course)} buttonClassName={PRIMARY} />
              ))}
          </ShareActions>
        </div>
        <div className="order-6 md:mt-8 max-w-[520px]">
          <ScoreRuler stat={weakness} t={t} locale={locale} />
          {highlight.confidence && <p className="mt-1 text-[15px] text-ink-600 leading-relaxed">{highlight.confidence}</p>}
        </div>
      </div>

      <figure className="order-3 w-full">
        <div className="w-full [&>svg]:w-full [&>svg]:h-auto" dangerouslySetInnerHTML={{ __html: board }} />
        <figcaption className="mt-2.5 font-display italic text-[15px] sm:text-[17px] text-ink-500">
          {format(v.figcaption, { line: lesson.line })}
        </figcaption>
        <dl className="mt-4 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-[15px] text-ink-600">
          <dt className="diag-note-move text-[20px] text-(--diag-loss)">{lesson.played.label}</dt>
          <dd className="font-display text-[17px] self-center">{lesson.notePlayed}</dd>
          <dt className="diag-note-move text-[20px] text-(--diag-gain)">{lesson.course.label}</dt>
          <dd className="font-display text-[17px] self-center">{lesson.noteCourse}</dd>
        </dl>
      </figure>
    </div>
  )
}

/** The other openings, as numbered footnotes: name, color, points above or below, games. */
export function OpeningFootnotes({ openings, t, locale }: { openings: OpeningStat[]; t: DiagnosisText; locale: Locale }) {
  if (openings.length === 0) return null
  return (
    <section className="mt-14 border-t border-border-subtle pt-5" aria-labelledby="outras-aberturas">
      <h3 id="outras-aberturas" className="font-display text-[20px] text-ink-700">
        {t.visual.footnotesTitle}
      </h3>
      <ol className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-1.5">
        {openings.map((o, i) => (
          <li key={`${o.family}-${o.color}`} className="font-display text-[18px] leading-snug text-ink-600">
            <sup className="mr-1 text-[12px] text-ink-400">{i + 1}</sup>
            {t.visual.footnote.split(/(\{points\})/).map((piece, k) =>
              piece === '{points}' ? (
                <span key={k} className={cn('font-semibold tabular-nums', o.pointsDiff < 0 ? 'text-(--diag-loss)' : 'text-(--diag-gain)')}>
                  {formatPoints(o.pointsDiff, locale, { signed: true })}
                </span>
              ) : (
                format(piece, {
                  opening: openingTitle(o.family, o.color, t.sentences, locale),
                  color: colorLabel(o.color, t.sentences),
                  count: formatNumber(locale, o.games),
                })
              ),
            )}
          </li>
        ))}
      </ol>
    </section>
  )
}
