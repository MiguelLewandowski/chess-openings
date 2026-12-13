// The share card's footer: the brand line and the link. A production address is long
// ("app-production-4d47.up.railway.app/diagnostico/lichess/EricRosen"), so the two texts may
// not fit on one line. The image renderer does not measure text for us: estimate the width.

// Average advance of EB Garamond italic, in ems: measured ~0.38 on the rendered card; 0.42 leaves a margin.
const EM = 0.42
const GAP = 32
const MIN_SIZE = 14

export const textWidth = (text: string, fontSize: number) => text.length * fontSize * EM

/** "app.example.com/diagnostico/..." from a base URL and a path: no protocol, no trailing slash. */
export function shortLink(base: string, path: string): string {
  const { host } = new URL(base)
  return `${host}${path}`.replace(/\/$/, '')
}

/** One line when both fit; else two lines, with the link shrunk if it does not fit even alone. */
export function footerLayout(left: string, right: string, available: number, fontSize: number): { stacked: boolean; rightSize: number } {
  if (textWidth(left, fontSize) + GAP + textWidth(right, fontSize) <= available) return { stacked: false, rightSize: fontSize }
  const fits = Math.floor(available / (right.length * EM))
  return { stacked: true, rightSize: Math.max(MIN_SIZE, Math.min(fontSize, fits)) }
}

// Average advance of EB Garamond roman at weight 500, in ems, with room for the words that
// do not fit at the end of a line.
const TITLE_EM = 0.5

/** The largest of `sizes` whose lines (estimated) fit the height left above the board. */
export function titleSize(text: string, width: number, maxHeight: number, sizes: number[], lineHeight = 1.04): number {
  const fits = (size: number) => Math.ceil((text.length * size * TITLE_EM) / width) * size * lineHeight <= maxHeight
  return sizes.find(fits) ?? sizes[sizes.length - 1]
}
