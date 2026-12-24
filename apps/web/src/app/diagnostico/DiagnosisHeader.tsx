import Link from 'next/link'
import { PublicHeader, publicHeaderLink } from '@/components/layout/PublicHeader'
import { getI18n } from '@/i18n/server'

/** The shop's walnut bar over the diagnosis and the quiz: both are rooms of the same house. */
export async function DiagnosisHeader({ signedIn }: { signedIn: boolean }) {
  const { t } = await getI18n()
  const header = t.home.header
  const page = t.diagnosis.page
  return (
    <PublicHeader homeLabel={header.home}>
      <nav aria-label={header.nav} className="hidden md:flex items-center gap-1 lg:gap-3">
        {!signedIn && (
          <Link href="/#estante" className={publicHeaderLink}>
            {header.shelf}
          </Link>
        )}
        <Link href="/diagnostico" className={publicHeaderLink}>
          {header.diagnosis}
        </Link>
        <Link href="/quiz" className={publicHeaderLink}>
          {header.quiz}
        </Link>
      </nav>
      <Link href={signedIn ? '/openings' : '/login'} className={`${publicHeaderLink} font-semibold`}>
        {signedIn ? page.goToOpenings : header.login}
      </Link>
    </PublicHeader>
  )
}
