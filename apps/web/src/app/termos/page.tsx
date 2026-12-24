import type { Metadata } from 'next'
import { LegalPage } from '@/components/legal/LegalPage'
import { LEGAL_PAGES } from '@/i18n/legal-pages'
import { getI18n, getLocale } from '@/i18n/server'

export async function generateMetadata(): Promise<Metadata> {
  return { title: LEGAL_PAGES[await getLocale()].terms.title }
}

export default async function TermsPage() {
  const { t, locale } = await getI18n()
  const { title, sections } = LEGAL_PAGES[locale].terms
  return <LegalPage title={title} sections={sections} locale={locale} t={t} />
}
