import { describe, expect, it } from 'vitest'
import { findSpeech, saysExactly } from '../LectureSpeech'

const spoken = (text: string, sure = true) => text.split(' ').map((word, i) => ({ at: 100 + i * 2, word, sure }))
const SPEECH = 'bom pessoal então olha aqui o cavalo f3 é o lance que segura tudo no centro'

describe('findSpeech', () => {
  it('finds the sentence and opens two seconds before it', () => {
    expect(findSpeech({ words: spoken(SPEECH), startsAt: 100 }, 'o lance que segura tudo')).toEqual({ second: 116, quote: 'o lance que segura tudo' })
  })

  it('finds the closest stretch when the tidied text wrote the move another way', () => {
    // Said at 112 ("cavalo"): the text the model copied from says "Cf3".
    const { second } = findSpeech({ words: spoken(SPEECH), startsAt: 60 }, 'Cf3 é o lance que segura tudo')
    expect(Math.abs(second - 112)).toBeLessThanOrEqual(5)
  })

  it('does not quote words the transcript is not sure of', () => {
    expect(findSpeech({ words: spoken(SPEECH, false), startsAt: 100 }, 'o lance que segura tudo')).toEqual({ second: 116, quote: null })
  })

  it('falls back to the start of the excerpt when there are no times', () => {
    expect(findSpeech({ words: [], startsAt: 1 }, 'qualquer frase aqui')).toEqual({ second: 0, quote: null })
  })
})

describe('saysExactly', () => {
  it('ignores commas and accents, and nothing else', () => {
    expect(saysExactly('Não levar o C4, né', 'nao levar o c4')).toBe(true)
    expect(saysExactly('Não levar o C4, né', 'nao levar c4')).toBe(false)
    expect(saysExactly('qualquer', '')).toBe(false)
  })
})
