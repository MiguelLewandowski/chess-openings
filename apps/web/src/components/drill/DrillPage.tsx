import type { ReactNode } from 'react'
import Link from 'next/link'
import { ChevronLeft } from 'lucide-react'
import { SoundToggle } from '@/components/habit/SoundToggle'
import { PageBody } from '@/components/layout/Page'

// The page of every drill with a board: the way back in one line, then the board and its sheet.
export function DrillPage({ back, heading, sound = false, children }: {
  back: { href: string; label: string }
  heading: string
  // The drills that play sounds have the switch at hand.
  sound?: boolean
  children: ReactNode
}) {
  return (
    <div className="flex-1">
      <PageBody compact className="w-full">
        <div className="mb-1 flex min-h-9 items-center justify-between gap-3 sm:mb-4 lg:mb-2 short-wide:mb-1">
          <Link href={back.href} className="inline-flex min-h-9 items-center gap-1 rounded-[6px] pr-2 text-[17px] font-semibold text-ink-600 transition-colors hover:text-ink-900">
            <ChevronLeft className="h-4 w-4" aria-hidden />
            {back.label}
          </Link>
          {sound && <SoundToggle className="-my-0.5" />}
        </div>
        <h1 className="sr-only">{heading}</h1>
        {children}
      </PageBody>
    </div>
  )
}
