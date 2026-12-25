'use client'

import type { ReactNode } from 'react'
import type { BuyPlace } from '@chess-openings/domain'
import { recordVisitorEvent } from '@/app/actions/metrics.actions'

/**
 * The link to the author's checkout. It opens in another tab, so counting the touch neither holds
 * it nor is cut by it; without scripts it is a plain link.
 */
export function BuyLink({ href, course, place, className, children }: { href: string; course: string; place: BuyPlace; className?: string; children: ReactNode }) {
  const count = () => {
    recordVisitorEvent('buy_click', { course, place }).catch(() => {})
  }
  return (
    <a href={href} target="_blank" rel="noopener" onClick={count} className={className}>
      {children}
    </a>
  )
}
