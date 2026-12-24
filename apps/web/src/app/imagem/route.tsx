import { getI18n } from '@/i18n/server'
import { localizedPath } from '@/i18n/negotiate'
import { previewImage, printedLink } from '@/lib/og-preview'

// The Bishop's Opening, the landing's lesson (components/chess/demo-line.ts), after 2.Bc4.
const BISHOPS_OPENING = 'rnbqkbnr/pppp1ppp/8/4p3/2B1P3/8/PPPP1PPP/RNBQK1NR b KQkq - 1 2'

// The preview of the landing, and of every page without one of its own.
export async function GET(request: Request) {
  const { t, locale } = await getI18n()
  const { hero, closing } = t.home
  return previewImage({
    diagram: { fen: BISHOPS_OPENING, course: { from: 'f1', to: 'c4' } },
    title: hero.title.replace('{play}', hero.play),
    text: closing.title,
    note: hero.free,
    link: printedLink(request, localizedPath('/', locale)),
  })
}
