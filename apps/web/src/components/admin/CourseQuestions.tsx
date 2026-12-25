import { MiniBoard } from '@/components/chess/MiniBoard'
import { format, formatNumber, plural } from '@/i18n/format'
import { getI18n } from '@/i18n/server'
import type { CourseQuestions as Questions } from '@/lib/api-client'
import { AssistantSwitch } from './AssistantSwitch'

// What the students of a course asked in the month, for its author: a sheet to print with the
// report. Nothing at all while the assistant was never on.
export async function CourseQuestions({ questions: { enabled, asked, side, positions, withoutLecture } }: { questions: Questions }) {
  const { t, locale } = await getI18n()
  const text = t.courses.assistant
  if (!enabled && asked === 0) return null

  return (
    <section className="print-sheet rounded-[2px] border border-border-default bg-surface-card p-5 shadow-sm sm:p-8">
      <h2 className="font-display text-title font-semibold leading-tight text-ink-900">{text.title}</h2>
      <p className="mt-1 text-body text-ink-700">{asked === 0 ? text.none : plural(locale, asked, text.asked)}</p>
      {positions.length > 0 && (
        <>
          <h3 className="mt-6 font-display text-sub font-semibold text-ink-900">{text.positions}</h3>
          <ol className="mt-3 divide-y divide-border-subtle">
            {positions.map(({ fen, count, questions: written }, i) => (
              <li key={fen} className="flex break-inside-avoid gap-4 py-4">
                <MiniBoard fen={fen} label={format(text.board, { place: i + 1 })} orientation={side} className="w-28 shrink-0 self-start sm:w-36" />
                <div className="min-w-0 text-body">
                  <p className="font-semibold text-ink-900">{plural(locale, count, text.times)}</p>
                  <ul className="mt-1 space-y-1 text-ink-700">
                    {written.map((question) => (
                      <li key={question} className="[overflow-wrap:anywhere]">
                        {question}
                      </li>
                    ))}
                  </ul>
                </div>
              </li>
            ))}
          </ol>
        </>
      )}
      {withoutLecture.length > 0 && (
        <>
          <h3 className="mt-6 font-display text-sub font-semibold text-ink-900">{text.without}</h3>
          <p className="mt-1 text-body text-ink-700">{text.withoutIntro}</p>
          <ul className="mt-2 divide-y divide-border-subtle border-y border-border-subtle text-body text-ink-900">
            {withoutLecture.map((question) => (
              <li key={question} className="py-2 [overflow-wrap:anywhere]">
                {question}
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="mt-6 text-caption leading-relaxed text-ink-600">{text.intro}</p>
    </section>
  )
}

// The course's own switch and what it spent: only on the screen.
export async function AssistantSettings({ course, questions: { enabled, hasKey, spentCents, ceilingCents } }: { course: string; questions: Questions }) {
  const { t, locale } = await getI18n()
  const text = t.courses.assistant
  const dollars = (cents: number) => formatNumber(locale, cents / 100, { minimumFractionDigits: 2, maximumFractionDigits: 2 })

  return (
    <section className="border-t border-border-subtle pt-6 print:hidden">
      <h2 className="font-display text-sub font-semibold text-ink-900">{text.settings}</h2>
      <p className="mt-1 text-body text-ink-700">{enabled ? text.on : text.off}</p>
      {!hasKey && <p className="mt-1 text-body text-ink-700">{text.noKey}</p>}
      <p className="mt-1 text-body text-ink-700">{format(text.spent, { spent: dollars(spentCents), ceiling: dollars(ceilingCents) })}</p>
      <AssistantSwitch key={`${course} ${enabled} ${ceilingCents}`} course={course} enabled={enabled} ceilingCents={ceilingCents} />
    </section>
  )
}
