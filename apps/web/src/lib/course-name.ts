import { OPENING_STYLE_NAMES } from '@chess-openings/domain'

const STYLES = [...new Set(Object.values(OPENING_STYLE_NAMES).flatMap((names) => Object.values(names)))]
const STYLE_SUFFIX = new RegExp(` — (${STYLES.join('|')})$`)

// The import names each path "<opening> — <Style>", the style in the course language. The student
// studies the opening: the style only matters where there is a choice between paths, and that
// screen labels it on its own.
export function courseName(openingName: string): string {
  return openingName.replace(STYLE_SUFFIX, '')
}
