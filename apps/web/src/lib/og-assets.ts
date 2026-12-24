import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

// What the share images (next/og) read from disk: the fonts, the pieces and the logo. Next's
// standalone server runs from apps/web, so these paths hold in production too. The fonts are
// static OFL files (the app's own are variable woff2, which the renderer does not read).
export const fromPublic = (...parts: string[]) => readFile(join(process.cwd(), 'public', ...parts))

export const dataUri = (svg: string | Buffer) => `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`

export async function ogFonts() {
  const [regular, medium, semibold, italic] = await Promise.all([
    fromPublic('fonts', 'og', 'eb-garamond-latin-400-normal.woff'),
    fromPublic('fonts', 'og', 'eb-garamond-latin-500-normal.woff'),
    fromPublic('fonts', 'og', 'eb-garamond-latin-600-normal.woff'),
    fromPublic('fonts', 'og', 'eb-garamond-latin-400-italic.woff'),
  ])
  return [
    { name: 'Garamond', data: regular, weight: 400 as const, style: 'normal' as const },
    { name: 'Garamond', data: medium, weight: 500 as const, style: 'normal' as const },
    { name: 'Garamond', data: semibold, weight: 600 as const, style: 'normal' as const },
    { name: 'Garamond', data: italic, weight: 400 as const, style: 'italic' as const },
  ]
}

/** The cburnett pieces as SVG markup (the inside of each 45x45 file), for a board drawn inside a share image. */
export async function ogPieces(): Promise<(color: 'w' | 'b', role: string) => string> {
  const roles = ['king', 'queen', 'rook', 'bishop', 'knight', 'pawn']
  const pieces = new Map<string, string>()
  await Promise.all(
    (['w', 'b'] as const).flatMap((color) =>
      roles.map(async (role) => {
        const file = (await fromPublic('pieces', 'cburnett', `${color}${role}.svg`)).toString('utf8')
        pieces.set(`${color}${role}`, file.replace(/^[^]*?<svg[^>]*>|<\/svg>\s*$/g, ''))
      }),
    ),
  )
  return (color, role) => pieces.get(`${color}${role}`) ?? ''
}
