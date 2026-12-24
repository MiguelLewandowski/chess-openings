import type { CourseOffer } from '@chess-openings/domain'
import { buttonClasses } from '@/components/ui'
import type { Messages } from '@/i18n/messages'
import { buyLink, type BuyPlace } from '@/lib/buy-link'

export type SaleOffer = Pick<CourseOffer, 'buyUrl' | 'priceText'>

// The price and the way to the author's checkout. Nothing when the course has no address to buy at.
export function BuyCourse({ offer, place, t, className }: { offer: SaleOffer | null; place: BuyPlace; t: Messages['access']['buy']; className?: string }) {
  if (!offer?.buyUrl) return null
  return (
    <div className={className}>
      <div className="flex flex-col gap-x-5 gap-y-3 sm:flex-row sm:items-center">
        <a href={buyLink(offer.buyUrl, place)} target="_blank" rel="noopener" className={buttonClasses({ size: 'lg', className: 'w-full sm:w-auto' })}>
          {t.action}
        </a>
        {offer.priceText && <p className="font-display text-sub font-semibold text-ink-900 max-sm:order-first">{offer.priceText}</p>}
      </div>
      <p className="mt-3 text-body leading-snug text-ink-600">{t.after}</p>
    </div>
  )
}
