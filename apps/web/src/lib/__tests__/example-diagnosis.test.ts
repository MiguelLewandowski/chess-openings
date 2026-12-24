import { describe, expect, it } from 'vitest'
import { MESSAGE_AREAS } from '@/i18n/messages'
import { diagramOf, headline } from '../diagnosis-reading'
import { exampleDiagnosis } from '../example-diagnosis'

describe('exampleDiagnosis (landing page)', () => {
  it('shows a weakness the ruler really proves, and the place where the player leaves the book', async () => {
    const { lead, weaknesses } = await exampleDiagnosis()
    const t = MESSAGE_AREAS.diagnosis.pt

    expect(weaknesses).toHaveLength(1)
    expect(lead?.kind).toBe('weakness')
    expect(headline(lead!, t, 'pt')).toBe('Você deixou 10 pontos na mesa com a Defesa Francesa.')
    expect(diagramOf(lead!, t, 'pt').leaves?.lede).toBe('Em 21 das 48 partidas você saiu do livro no lance 3: jogou {played}, e o livro joga {course}.')
  })
})
