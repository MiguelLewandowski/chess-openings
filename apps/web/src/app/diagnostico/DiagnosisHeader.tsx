import Link from 'next/link'
import { BrandLogo, BrandSymbol, buttonClasses } from '@/components/ui'
import { LanguageSwitcher } from '@/components/LanguageSwitcher'
import { ThemeSwitcher } from '@/components/ThemeSwitcher'
import type { Messages } from '@/i18n/messages'

export function DiagnosisHeader({ signedIn, text }: { signedIn: boolean; text: Messages['diagnosis']['page'] }) {
  return (
    <header className="border-b border-border-subtle bg-surface-card/90 backdrop-blur-md sticky top-0 z-10">
      <div className="max-w-[1120px] mx-auto px-5 sm:px-6 h-16 flex items-center justify-between gap-3">
        <Link href="/" className="flex items-center gap-2.5 no-underline" aria-label={text.home}>
          <BrandLogo className="h-8 sm:h-9 max-[479px]:hidden" />
          <BrandSymbol className="h-9 w-9 min-[480px]:hidden" />
        </Link>
        <nav className="flex items-center gap-1.5 sm:gap-2">
          {/* Under 360px the language shows as its icon, so both buttons still fit. */}
          <LanguageSwitcher className="max-[359px]:[&>span]:hidden" />
          <ThemeSwitcher />
          {signedIn ? (
            <Link href="/openings" className={buttonClasses({ variant: 'ghost', size: 'sm', className: 'whitespace-nowrap' })}>
              {text.goToOpenings}
            </Link>
          ) : (
            <>
              <Link href="/login" className={buttonClasses({ variant: 'ghost', size: 'sm', className: 'whitespace-nowrap' })}>
                {text.login}
              </Link>
              <Link href="/register" className={buttonClasses({ size: 'sm', className: 'whitespace-nowrap' })}>
                {text.register}
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  )
}
