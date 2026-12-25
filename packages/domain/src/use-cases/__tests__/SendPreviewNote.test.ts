import { describe, it, expect } from 'vitest'
import { DraftLessonNotFoundError, SendPreviewNote } from '../SendPreviewNote'
import { CONTACT_EMAIL } from '../../entities/PreviewNote'
import type { MailMessage } from '../../services/IMailer'

function setup() {
  const sent: MailMessage[] = []
  const drafts = {
    findOpenLesson: async (userId: string, lessonId: string) =>
      userId === 'professor' && lessonId === 'l1' ? { course: 'Defesa Francesa', lesson: 'A cadeia\nde peões' } : null,
  }
  return { sent, note: new SendPreviewNote(drafts, { send: async (mail) => void sent.push(mail) }) }
}

const input = { userId: 'professor', lessonId: 'l1', move: '4.e5', text: '  Eu diria "ganha espaço".  ', webUrl: 'https://exemplo.com/' }

describe('SendPreviewNote', () => {
  it('reaches the house with the lesson, the move and where to read it', async () => {
    const { sent, note } = setup()
    await note.execute(input)
    expect(sent).toEqual([
      {
        to: CONTACT_EMAIL,
        subject: 'Prévia de Defesa Francesa: A cadeia de peões',
        text: 'Curso: Defesa Francesa\nLição: A cadeia\nde peões\nLance: 4.e5\nPágina: https://exemplo.com/lessons/l1\n\nEu diria "ganha espaço".\n',
      },
    ])
  })

  it('says when there is no move on the board yet', async () => {
    const { sent, note } = setup()
    await note.execute({ ...input, move: null })
    expect(sent[0].text).toContain('Lance: antes do primeiro lance')
  })

  it('refuses a lesson this reader has not opened as a draft', async () => {
    const { sent, note } = setup()
    await expect(note.execute({ ...input, userId: 'outro' })).rejects.toBeInstanceOf(DraftLessonNotFoundError)
    expect(sent).toEqual([])
  })
})
