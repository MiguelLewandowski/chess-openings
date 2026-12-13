import type { Metadata } from 'next'

// The name the student sees (brand decided on 13/12/2026; same in Portuguese and Spanish).
// Packages and code identifiers keep the old "chess-openings" name on purpose.
export const BRAND_NAME = 'Casa Philidor'

const TITLE = `${BRAND_NAME} · Aberturas de xadrez que ficam na memória`
const DESCRIPTION =
  'Veja cada linha comentada, jogue de memória e revise no dia certo: a repetição espaçada (SM-2) agenda cada linha pelo seu desempenho.'

export const siteMetadata: Metadata = {
  applicationName: BRAND_NAME,
  // Pages that set their own title show "<page> · Casa Philidor" in the tab.
  title: {
    default: TITLE,
    template: `%s · ${BRAND_NAME}`,
  },
  description: DESCRIPTION,
  openGraph: {
    siteName: BRAND_NAME,
    title: TITLE,
    description: DESCRIPTION,
    locale: 'pt_BR',
    type: 'website',
  },
}
