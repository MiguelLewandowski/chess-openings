import type { CourseOffer } from '@chess-openings/domain'
import { BuyCourse } from '@/components/course/BuyCourse'
import type { Messages } from '@/i18n/messages'

export const SALE_ID = 'curso-completo'

/** The end of a paid course's public page: what the whole book brings, its price and where to buy it. */
export function BookSale({ offer, title, includes, t }: { offer: CourseOffer | null; title: string; includes: readonly string[]; t: Messages['access']['buy'] }) {
  if (!offer?.buyUrl) return null
  return (
    <section aria-labelledby={SALE_ID} className="border-t border-border-default pt-8">
      <h2 id={SALE_ID} className="scroll-mt-6 font-display text-title font-medium text-ink-900">
        {title}
      </h2>
      <ul className="mt-3 list-disc space-y-1 pl-5 text-body leading-relaxed text-ink-700">
        {includes.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      <BuyCourse offer={offer} place="curso" t={t} className="mt-6" />
    </section>
  )
}
