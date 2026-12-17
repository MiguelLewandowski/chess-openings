import Link from 'next/link'
import type { ReactNode } from 'react'
import { BrandLogo, BrandSymbol } from '@/components/ui'
import { LanguageSwitcher } from '@/components/LanguageSwitcher'
import { ThemeSwitcher } from '@/components/ThemeSwitcher'

// The walnut bar of the public pages (landing, log in, sign up): the logo on the left, the
// language, the theme and the page's own links on the right. Not sticky: the landing's first screen is the
// shelf, and a bar following the reader would only take its height.
export function PublicHeader({ homeLabel, children }: { homeLabel: string; children?: ReactNode }) {
  return (
    <header className="wood-bar relative z-20">
      <div className="mx-auto flex h-[58px] max-w-6xl items-center justify-between gap-3 px-4 sm:h-16 sm:px-6 lg:px-8">
        <Link href="/" aria-label={homeLabel} className="flex items-center no-underline">
          <BrandLogo tone="wood" className="h-7 sm:h-8 max-[359px]:hidden" />
          <BrandSymbol tone="wood" className="h-9 w-9 min-[360px]:hidden" />
        </Link>
        <div className="flex items-center gap-1 sm:gap-4">
          <LanguageSwitcher tone="wood" />
          <ThemeSwitcher tone="wood" />
          {children}
        </div>
      </div>
    </header>
  )
}

// A link on the walnut bar.
export const publicHeaderLink =
  'inline-flex min-h-11 items-center rounded-[6px] px-2 text-body text-on-wood no-underline hover:text-brass-light'
