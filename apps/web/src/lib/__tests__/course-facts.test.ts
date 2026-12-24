import { describe, expect, it } from 'vitest'
import { messagesFor } from '@/i18n/messages'
import { courseFacts, frequencyWords } from '../course-facts'

const t = messagesFor('pt').book

describe('frequencyWords', () => {
  it('counts games instead of printing a percentage', () => {
    const words = (percent: number) => frequencyWords(percent, t.frequency)
    expect(words(66)).toBe('7 em cada 10 partidas')
    expect(words(53)).toBe('metade das partidas')
    expect(words(35)).toBe('1 em cada 3 partidas')
    expect(words(20)).toBe('1 em cada 5 partidas')
    expect(words(12)).toBe('1 em cada 8 partidas')
    expect(words(9)).toBe('1 em cada 10 partidas')
    expect(words(5)).toBe('1 em cada 20 partidas')
    expect(words(1)).toBe('poucas partidas')
  })

  it('says nothing of a reply nobody measured', () => {
    expect(frequencyWords(undefined, t.frequency)).toBeNull()
  })
})

describe('courseFacts', () => {
  it('answers for whom, how long and by whom', () => {
    expect(courseFacts({ audience: 'Quem nunca jogou xadrez', minutesPerLesson: 3, author: 'Professor Exemplo' }, t.facts).map((f) => [f.label, f.value])).toEqual([
      ['Para quem', 'Quem nunca jogou xadrez'],
      ['Tempo', 'cerca de 3 min por lição'],
      ['Quem fez', 'Professor Exemplo'],
    ])
  })

  it('leaves out what is not known, and signs a house course with the house', () => {
    expect(courseFacts({ audience: null, minutesPerLesson: null, author: null }, t.facts).map((f) => f.value)).toEqual(['Casa Philidor'])
  })
})
