import { describe, it, expect } from 'vitest'
import { DraftLessonNotFoundError, SendPreviewNote } from '../SendPreviewNote'
import { CONTACT_EMAIL } from '../../entities/PreviewNote'
import type { MailMessage } from '../../services/IMailer'

const FEN = 'rnbqkbnr/ppp2ppp/4p3/3pP3/3P4/8/PPP2PPP/RNBQKBNR b KQkq -'

function setup() {
  const sent: MailMessage[] = []
  const drafts = {
    findOpenLesson: async (userId: string, lessonId: string, fen: string | null) =>
      userId !== 'outro' && lessonId === 'l1'
        ? { course: 'Defesa Francesa', lesson: 'A cadeia\nde peões', current: fen === FEN ? 'O peão avança.' : null, reader: userId === 'professor' ? 'Professor Exemplo' : null }
        : null,
  }
  return { sent, note: new SendPreviewNote(drafts, { send: async (mail) => void sent.push(mail) }) }
}

const input = { userId: 'professor', lessonId: 'l1', move: '4.e5', fen: FEN, text: '  Eu diria "ganha espaço".  ', webUrl: 'https://exemplo.com/' }

describe('SendPreviewNote', () => {
  it('reaches the house with the lesson, the move and where to read it', async () => {
    const { sent, note } = setup()
    await note.execute(input)
    expect(sent).toEqual([
      {
        to: CONTACT_EMAIL,
        subject: 'Prévia de Defesa Francesa: A cadeia de peões',
        text: 'Curso: Defesa Francesa\nLição: A cadeia\nde peões\nLance: 4.e5\nQuem escreveu: Professor Exemplo\nPágina: https://exemplo.com/lessons/l1\n\nComo está hoje:\nO peão avança.\n\nComo a pessoa diria:\nEu diria "ganha espaço".\n',
      },
    ])
  })

  it('says when there is no move on the board yet', async () => {
    const { sent, note } = setup()
    await note.execute({ ...input, move: null, fen: null })
    expect(sent[0].text).toContain('Lance: antes do primeiro lance')
    expect(sent[0].text).not.toContain('Como está hoje')
  })

  it('says when whoever wrote has no account', async () => {
    const { sent, note } = setup()
    await note.execute({ ...input, userId: 'visitante' })
    expect(sent[0].text).toContain('Quem escreveu: alguém com o link, sem conta')
  })

  it('refuses a lesson this reader has not opened as a draft', async () => {
    const { sent, note } = setup()
    await expect(note.execute({ ...input, userId: 'outro' })).rejects.toBeInstanceOf(DraftLessonNotFoundError)
    expect(sent).toEqual([])
  })
})
