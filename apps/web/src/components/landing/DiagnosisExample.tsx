import { ScoreRuler, WithMoves } from '@/app/diagnostico/DiagnosisHero'
import { getI18n } from '@/i18n/server'
import { annotatedBoardSvg } from '@/lib/annotated-board'
import { diagramOf, headline } from '@/lib/diagnosis-reading'
import { exampleDiagnosis } from '@/lib/example-diagnosis'

/** What the diagnosis answers, for an invented player: the same sentences, board and ruler. */
export async function DiagnosisExample({ example, note }: { example: string; note: string }) {
  const [{ t, locale }, { lead }] = await Promise.all([getI18n(), exampleDiagnosis()])
  if (!lead) return null
  const text = t.diagnosis
  const diagram = diagramOf(lead, text, locale)
  const { leaves } = diagram
  const board = annotatedBoardSvg({
    fen: diagram.fen,
    size: 520,
    label: diagram.caption ?? '',
    orientation: diagram.orientation,
    played: leaves?.played,
    course: leaves?.course,
    pieceHref: (color, role) => `/pieces/cburnett/${color}${role}.svg`,
    coords: false,
    print: true,
  })

  return (
    <figure className="diag-a relative">
      <span className="absolute -top-3.5 left-5 z-[1] rounded-[4px] border border-border-default bg-surface-card px-3 py-1 text-caption font-medium text-ink-700">
        {example}
      </span>
      <div className="rounded-[3px] bg-surface-card p-5 pt-7 sm:p-7 shadow-(--shadow-stack) grid grid-cols-1 sm:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] gap-6 items-center">
        <div className="[&>svg]:w-full [&>svg]:h-auto" dangerouslySetInnerHTML={{ __html: board }} />
        <div>
          <p className="diag-title font-display text-[26px] sm:text-[30px] text-ink-900">{headline(lead, text, locale)}</p>
          {leaves && (
            <p className="mt-3 font-display text-body leading-snug text-ink-700">
              <WithMoves template={leaves.lede} played={leaves.played.label} course={leaves.course.label} />
            </p>
          )}
          <div className="mt-3">
            <ScoreRuler stat={lead.opening} t={text} locale={locale} />
          </div>
        </div>
      </div>
      <figcaption className="mt-3 text-[16px] text-ink-600 leading-relaxed">{note}</figcaption>
    </figure>
  )
}
