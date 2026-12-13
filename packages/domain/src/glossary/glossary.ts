import type { GlossaryLocale, GlossaryTerm } from './GlossaryTerm'
import { GLOSSARY_PT } from './glossary.pt'

// Spanish and English come later, with the same ids; until then they are empty.
export const GLOSSARY: Record<GlossaryLocale, GlossaryTerm[]> = {
  pt: GLOSSARY_PT,
  es: [],
  en: [],
}
