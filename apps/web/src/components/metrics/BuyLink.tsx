'use client'

import Link from 'next/link'
import type { MouseEvent, ReactNode } from 'react'
import type { BuyPlace } from '@chess-openings/domain'
import { recordVisitorEvent } from '@/app/actions/metrics.actions'
import { withSource } from '@/lib/buy-link'
import { landingSource } from '@/lib/visit-source'

/**
 * The link to where a course is bought. The author's checkout opens in another tab, so counting the
 * touch neither holds it nor is cut by it, and the origin of the visit, which only the browser knows,
 * goes along. The house's own page opens here. Without scripts both are plain links.
 */
export function BuyLink({ href, course, place, className, children }: { href: string; course: string; place: BuyPlace; className?: string; children: ReactNode }) {
  if (href.startsWith('/')) {
    return (
      <Link href={href} onClick={() => void recordVisitorEvent('buy_click', { course, place }).catch(() => {})} className={className}>
        {children}
      </Link>
    )
  }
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
