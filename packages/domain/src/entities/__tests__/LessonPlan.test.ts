import { describe, expect, it } from 'vitest'
import { firstSentence, lessonPlanOf } from '../LessonPlan'

describe('lessonPlanOf', () => {
  it('returns the text after the "Plano:" label, without the move comment before it', () => {
    const comment = 'Reforçamos o d5 com peão. Posição sólida e equilibrada. Plano: Com o centro firme, o bispo de c8 sai para g4.'
    expect(lessonPlanOf(comment)).toBe('Com o centro firme, o bispo de c8 sai para g4.')
  })

  it('joins the hard line breaks of the PGN into single spaces', () => {
    const comment = 'Desenvolvemos o cavalo. Plano: As pretas querem seguir\ncom o ataque da minoria:  ...b4 contra c3.\n'
    expect(lessonPlanOf(comment)).toBe('As pretas querem seguir com o ataque da minoria: ...b4 contra c3.')
  })

  it('reads the English and Spanish label "Plan:"', () => {
    expect(lessonPlanOf('We castle. Plan: Trade the light-squared bishop.')).toBe('Trade the light-squared bishop.')
    expect(lessonPlanOf('Enrocamos. Plan: Cambiar el alfil bueno.')).toBe('Cambiar el alfil bueno.')
  })

  it('ignores "plano" used as an ordinary word', () => {
    expect(lessonPlanOf('Pressionar o d4 é o plano central da Francesa.')).toBeNull()
  })

  it('returns null for an empty plan or no comment', () => {
    expect(lessonPlanOf('Plano:   ')).toBeNull()
    expect(lessonPlanOf(null)).toBeNull()
    expect(lessonPlanOf(undefined)).toBeNull()
  })
})

describe('firstSentence', () => {
  it('stops at the first full stop followed by a new sentence', () => {
    expect(firstSentence('Rocar pequeno. Depois, dobrar as torres.')).toBe('Rocar pequeno.')
  })

  it('does not stop at a move number, black\'s dots or a move mark', () => {
    expect(firstSentence('Depois de 5. Cf3, jogue 6...Bd7 e 7.O-O! com calma. Ataque.')).toBe('Depois de 5. Cf3, jogue 6...Bd7 e 7.O-O! com calma.')
    expect(firstSentence('Contra 5... Cf6 jogue d4. Troque.')).toBe('Contra 5... Cf6 jogue d4.')
  })

  it('keeps a text of one sentence whole', () => {
    expect(firstSentence('Dominar a coluna e')).toBe('Dominar a coluna e')
  })
})
