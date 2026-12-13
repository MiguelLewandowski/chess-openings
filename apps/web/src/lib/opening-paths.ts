import type { OpeningPathSummary, OpeningStyle, OpeningSummary } from '@chess-openings/domain'

export type OpeningView = 'track' | 'choose'

// What the opening page shows. A family with two or more paths asks for one until the student
// chooses, and again when they ask to switch. A path opened by its own slug, a family with a
// single path and an opening without paths go straight to the track.
export function openingView(opening: OpeningSummary, { switching }: { switching: boolean }): OpeningView {
  const isFamilyEntry = opening.family !== null && opening.slug === opening.family
  if (!isFamilyEntry || opening.paths.length < 2) return 'track'
  return switching || opening.chosenStyle === null ? 'choose' : 'track'
}

// The style names come from the interface messages (`t.openings.styles`), not from the
// domain's Portuguese labels.
export function pathsLabel(paths: OpeningPathSummary[], styles: Record<OpeningStyle, { label: string }>): string {
  return paths.map((path) => styles[path.style].label).join(' · ')
}
