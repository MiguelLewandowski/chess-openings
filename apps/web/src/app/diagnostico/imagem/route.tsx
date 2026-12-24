import { getI18n } from '@/i18n/server'
import { localizedPath } from '@/i18n/negotiate'
import { diagramOf } from '@/lib/diagnosis-reading'
import { exampleDiagnosis } from '@/lib/example-diagnosis'
import { previewImage, printedLink } from '@/lib/og-preview'

// The preview of the diagnosis page: the invented player's diagram and the question it answers.
export async function GET(request: Request) {
  const [{ t, locale }, { lead }] = await Promise.all([getI18n(), exampleDiagnosis()])
  const text = t.diagnosis
  if (!lead) return new Response('Not found', { status: 404 })
  const { fen, orientation, leaves } = diagramOf(lead, text, locale)
  return previewImage({
    diagram: { fen, orientation, played: leaves?.played, course: leaves?.course },
    title: text.page.title,
    text: text.visual.cardInviteNote,
    link: printedLink(request, localizedPath('/diagnostico', locale)),
  })
}
