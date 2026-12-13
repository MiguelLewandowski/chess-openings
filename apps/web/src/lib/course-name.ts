import { OPENING_STYLE_LABELS } from '@chess-openings/domain'

const STYLE_SUFFIX = new RegExp(` — (${Object.values(OPENING_STYLE_LABELS).join('|')})$`)

// The import names each path "<opening> — <Style>". The student studies the opening: the style
// only matters where there is a choice between paths, and that screen labels it on its own.
export function courseName(openingName: string): string {
  return openingName.replace(STYLE_SUFFIX, '')
}
