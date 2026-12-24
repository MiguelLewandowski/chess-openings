import { describe, expect, it } from 'vitest'
import { messagesFor } from '@/i18n/messages'
import { CONTACT_EMAIL } from '../contact'
import { reportMistakeMail, type MistakePlace } from '../report-mistake'

const place: MistakePlace = { course: 'Defesa Francesa & cia', lesson: 'Avanço: 3.e5', move: '3.e5', page: '/lessons/abc' }

function read(href: string) {
  const url = new URL(href)
  return { to: url.pathname, subject: url.searchParams.get('subject'), body: url.searchParams.get('body') ?? '' }
}

describe('reportMistakeMail', () => {
  it('writes to the house with the course, the lesson, the move and the page filled in', () => {
    const mail = read(reportMistakeMail(place, messagesFor('pt').legal.mistake))
    expect(mail.to).toBe(CONTACT_EMAIL)
    expect(mail.subject).toBe('Erro em Defesa Francesa & cia')
    expect(mail.body.split('\r\n').slice(0, 4)).toEqual(['Curso: Defesa Francesa & cia', 'Lição: Avanço: 3.e5', 'Lance: 3.e5', 'Página: /lessons/abc'])
  })

  it('names the start of the line before the first move', () => {
    expect(read(reportMistakeMail({ ...place, move: null }, messagesFor('en').legal.mistake)).body).toContain('Move: before the first move')
  })

  it('leaves no "+" for a space, which a mail app would show as written', () => {
    expect(reportMistakeMail(place, messagesFor('es').legal.mistake)).not.toContain('+')
  })
})
