import type { Metadata } from 'next'
import { CookieTable } from '@/components/legal/CookieTable'
import { LegalPage } from '@/components/legal/LegalPage'
import { LEGAL_PAGES } from '@/i18n/legal-pages'
import { getI18n, getLocale } from '@/i18n/server'

export async function generateMetadata(): Promise<Metadata> {
  return { title: LEGAL_PAGES[await getLocale()].privacy.title }
}

export default async function PrivacyPage() {
  const { t, locale } = await getI18n()
  const { title, sections, cookies } = LEGAL_PAGES[locale].privacy
  return <LegalPage title={title} sections={sections} extra={{ cookies: <CookieTable t={cookies} /> }} locale={locale} t={t} />
}
