import { nextTutorial, type Language } from '@chess-openings/domain'

// Where the last lesson of a tutorial leads: to the next tutorial of the sequence (how the
// pieces move → the fundamentals), and after the last one to the catalog, to pick an opening.
export type TutorialEnd = { kind: 'tutorial'; url: string; name: string } | { kind: 'openings'; url: string }

interface CatalogCourse {
  slug: string
  name: string
  isTutorial: boolean
  language: Language
}

export function tutorialEnd(catalog: readonly CatalogCourse[], slug: string): TutorialEnd {
  const next = nextTutorial(catalog, slug)
  // "Fundamentos: do primeiro lance à primeira abertura" fits a button as "Fundamentos".
  return next ? { kind: 'tutorial', url: `/openings/${next.slug}`, name: next.name.split(':')[0].trim() } : { kind: 'openings', url: '/openings' }
}
