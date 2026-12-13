import Link from 'next/link'
import { BrandLogo, BrandSymbol, buttonClasses } from '@/components/ui'

export function DiagnosisHeader({ signedIn }: { signedIn: boolean }) {
  return (
    <header className="border-b border-border-subtle bg-surface-card/90 backdrop-blur-md sticky top-0 z-10">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
        <Link href="/" className="flex items-center gap-2.5 no-underline" aria-label="Início">
          <BrandLogo className="h-8 sm:h-9 max-[359px]:hidden" />
          <BrandSymbol className="h-9 w-9 min-[360px]:hidden" />
        </Link>
        <nav className="flex items-center gap-2">
          {signedIn ? (
            <Link href="/openings" className={buttonClasses({ variant: 'ghost', size: 'sm' })}>
              Ir para as aberturas
            </Link>
          ) : (
            <>
              <Link href="/login" className={buttonClasses({ variant: 'ghost', size: 'sm' })}>
                Entrar
              </Link>
              <Link href="/register" className={buttonClasses({ size: 'sm' })}>
                Criar conta
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  )
}
