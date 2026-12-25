import { describe, expect, it } from 'vitest'
import { questionText } from '../question-text'

const card = 'As brancas atacaram o bispo de g7. O centro está aberto. O que você joga?'

describe('questionText', () => {
  it('splits a card into the position and what is asked', () => {
    expect(questionText({ card, reply: null, answer: 'Nf3', alone: false })).toEqual({ context: 'As brancas atacaram o bispo de g7. O centro está aberto.', question: 'O que você joga?' })
  })

  it('gives a long card up inside the lesson and keeps it whole by itself', () => {
    const long = `${'As pretas ainda não rocaram e a torre olha a coluna aberta. '.repeat(5)}E agora?`
    expect(questionText({ card: long, reply: 'O cavalo sai.', answer: 'Nf3', alone: false })).toEqual({ context: 'O cavalo sai.', question: null })
    expect(questionText({ card: long, reply: null, answer: 'Nf3', alone: true }).question).toBe('E agora?')
  })

  it('never quotes the square of the answer', () => {
    expect(questionText({ card: null, reply: 'As pretas deixam f3 livre.', answer: 'Nf3+', alone: false })).toEqual({ context: '', question: null })
    expect(questionText({ card: null, reply: 'O rei ficou no centro.', answer: 'O-O', alone: false }).context).toBe('O rei ficou no centro.')
  })
})
