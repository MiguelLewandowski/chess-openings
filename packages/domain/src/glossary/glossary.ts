import type { GlossaryLocale, GlossaryTerm } from './GlossaryTerm'
import { GLOSSARY_EN } from './glossary.en'
import { GLOSSARY_ES } from './glossary.es'
import { GLOSSARY_PT } from './glossary.pt'

// One list per language, all with the same ids in the same order, so a hint can switch language
// without losing its concept.
export const GLOSSARY: Record<GlossaryLocale, GlossaryTerm[]> = {
  pt: GLOSSARY_PT,
  es: GLOSSARY_ES,
  en: GLOSSARY_EN,
}
