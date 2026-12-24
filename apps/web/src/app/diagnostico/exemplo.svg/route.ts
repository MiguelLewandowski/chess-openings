import { messagesFor } from '@/i18n/messages'
import { annotatedBoardSvg } from '@/lib/annotated-board'
import { diagramOf } from '@/lib/diagnosis-reading'
import { exampleDiagnosis } from '@/lib/example-diagnosis'
import { ogPieces } from '@/lib/og-assets'

// The board of the invented player's diagnosis, drawn once at build time: the landing and the
// diagnosis page show it as a picture, instead of carrying its 13 KB and asking for each piece.
// Nothing written in it, so it is the same in every language.
export const dynamic = 'force-static'

export async function GET() {
  const { lead } = await exampleDiagnosis()
  if (!lead) return new Response('Not found', { status: 404 })
  const { fen, orientation, leaves } = diagramOf(lead, messagesFor('pt').diagnosis, 'pt')
  const board = annotatedBoardSvg({
    fen,
    orientation,
    size: 520,
    label: '',
    played: leaves?.played,
    course: leaves?.course,
    pieceArt: await ogPieces(),
    coords: false,
    print: true,
  })
  return new Response(board, { headers: { 'content-type': 'image/svg+xml', 'cache-control': 'public, max-age=86400' } })
}
