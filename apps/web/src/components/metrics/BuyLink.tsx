'use client'

import type { MouseEvent, ReactNode } from 'react'
import type { BuyPlace } from '@chess-openings/domain'
import { recordVisitorEvent } from '@/app/actions/metrics.actions'
import { withSource } from '@/lib/buy-link'
import { landingSource } from '@/lib/visit-source'

/**
 * The link to the author's checkout. It opens in another tab, so counting the touch neither holds
 * it nor is cut by it; without scripts it is a plain link. The origin of the visit goes along, and
 * only the browser knows it.
 */
export function BuyLink({ href, course, place, className, children }: { href: string; course: string; place: BuyPlace; className?: string; children: ReactNode }) {
  const count = ({ currentTarget }: MouseEvent<HTMLAnchorElement>) => {
    currentTarget.href = withSource(href, landingSource())
    recordVisitorEvent('buy_click', { course, place }).catch(() => {})
  }
  return (
    <a href={href} target="_blank" rel="noopener" onClick={count} className={className}>
      {children}
    </a>
  )
}
