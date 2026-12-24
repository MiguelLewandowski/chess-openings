import { STYLE_QUIZ, type BoardQuestion } from '@chess-openings/domain'
import { getI18n } from '@/i18n/server'
import { localizedPath } from '@/i18n/negotiate'
import { previewImage, printedLink } from '@/lib/og-preview'

const [firstBoard] = STYLE_QUIZ.filter((q): q is BoardQuestion => q.kind === 'board')

// The preview of the quiz: the first position it asks about.
export async function GET(request: Request) {
  const { t, locale } = await getI18n()
  return previewImage({
    diagram: { fen: firstBoard.fen, orientation: firstBoard.sideToMove === 'w' ? 'white' : 'black' },
    title: t.quiz.meta.title,
    text: t.quiz.meta.description,
    link: printedLink(request, localizedPath('/quiz', locale)),
  })
}
