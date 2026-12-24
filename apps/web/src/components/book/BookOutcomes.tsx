import type { Language } from '@chess-openings/domain'

/** What the student takes from the course, as its sheet says. Nothing for a course without one. */
export function BookOutcomes({ outcomes, language, title }: { outcomes: readonly string[]; language: Language; title: string }) {
  if (outcomes.length === 0) return null
  return (
    <section aria-labelledby="resultados">
      <h2 id="resultados" className="font-display text-sub font-semibold leading-tight text-ink-900">
        {title}
      </h2>
      <ul lang={language} className="mt-2 max-w-[34rem] list-disc space-y-1.5 pl-5 text-body leading-snug text-ink-800 marker:text-ink-500">
        {outcomes.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </section>
  )
}
