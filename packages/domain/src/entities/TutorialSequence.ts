// The tutorials, in the order a beginner takes them: first how the pieces move, then the
// fundamentals that lead to the first opening. Slugs of the imported courses (the importer
// makes them from the course name). The catalog would otherwise sort them by name, and
// "Fundamentos" comes before "Primeiros passos" in the alphabet.
export const FIRST_STEPS_SLUG = 'primeiros-passos-como-as-pecas-se-movem'
export const FUNDAMENTALS_SLUG = 'fundamentos-do-primeiro-lance-a-primeira-abertura'
export const TUTORIAL_SEQUENCE: readonly string[] = [FIRST_STEPS_SLUG, FUNDAMENTALS_SLUG]

interface CatalogEntry {
  slug: string
  isTutorial: boolean
}

// A tutorial outside the sequence goes after the known ones.
function tutorialRank(slug: string): number {
  const rank = TUTORIAL_SEQUENCE.indexOf(slug)
  return rank === -1 ? TUTORIAL_SEQUENCE.length : rank
}

// Two tutorials in the order a beginner takes them; the ones outside the sequence by slug.
export function byTutorialSequence(a: { slug: string }, b: { slug: string }): number {
  return tutorialRank(a.slug) - tutorialRank(b.slug) || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0)
}

// Catalog order: the tutorials first, in sequence. Everything else compares equal, so a stable
// sort keeps the order the courses came in (the database sorts them by name).
export function byCatalogOrder(a: CatalogEntry, b: CatalogEntry): number {
  if (a.isTutorial !== b.isTutorial) return a.isTutorial ? -1 : 1
  return a.isTutorial ? byTutorialSequence(a, b) : 0
}

export function firstTutorial<T extends CatalogEntry>(catalog: readonly T[]): T | null {
  return catalog.filter((c) => c.isTutorial).sort(byCatalogOrder)[0] ?? null
}

// The tutorial that follows this one, in the same language; null after the last one, when the
// student is ready for an opening.
export function nextTutorial<T extends CatalogEntry & { language: string }>(catalog: readonly T[], slug: string): T | null {
  const current = catalog.find((c) => c.slug === slug && c.isTutorial)
  if (!current) return null
  const tutorials = catalog.filter((c) => c.isTutorial && c.language === current.language).sort(byCatalogOrder)
  return tutorials[tutorials.indexOf(current) + 1] ?? null
}
