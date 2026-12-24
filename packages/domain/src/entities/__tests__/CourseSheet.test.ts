import { describe, expect, it } from 'vitest'
import { readCourseSheet, sansOf } from '../CourseSheet'

const sheet = {
  promise: 'Um esquema só contra 1.d4.',
  audience: 'Quem joga de brancas',
  outcomes: ['Montar a pirâmide', 'Saltar para e5', 'Punir erros comuns'],
}

describe('readCourseSheet', () => {
  it('should read a complete sheet, with or without a cover line', () => {
    expect(readCourseSheet(sheet)).toEqual({ sheet: { ...sheet, cover: null, replies: {} }, problems: null })
    expect(readCourseSheet({ ...sheet, cover: ' 1.d4 d5 2.Bf4 ' }).sheet?.cover).toBe('1.d4 d5 2.Bf4')
  })

  it('should refuse a course that promises nothing', () => {
    expect(readCourseSheet({ ...sheet, promise: '  ' }).problems).toEqual(['falta promise'])
    expect(readCourseSheet({}).problems).toHaveLength(3)
    expect(readCourseSheet(null).problems).toEqual(['a ficha não é um objeto JSON'])
  })

  it('should read how often each reply is played', () => {
    expect(readCourseSheet({ ...sheet, replies: { '1...d5': 53 } }).sheet?.replies).toEqual({ '1...d5': 53 })
    expect(readCourseSheet({ ...sheet, replies: { '1...d5': 0.53 } }).problems).toHaveLength(1)
  })

  it('should refuse the ellipsis of a black move, which a beginner cannot read', () => {
    expect(readCourseSheet({ ...sheet, promise: 'Contra 1.e4: ...e6 e ...d5.' }).problems).toEqual(['promise tem reticências: escreva o lance sem elas'])
  })

  it('should ask for exactly three outcomes, one line each', () => {
    expect(readCourseSheet({ ...sheet, outcomes: sheet.outcomes.slice(1) }).problems).toEqual(['outcomes precisa de 3 resultados'])
    expect(readCourseSheet({ ...sheet, outcomes: ['a', 'b\nc', ''] }).problems).toEqual(['outcomes[1] tem mais de uma linha', 'falta outcomes[2]'])
  })

  it('should refuse a promise that does not fit the title page', () => {
    expect(readCourseSheet({ ...sheet, promise: 'x'.repeat(91) }).problems).toEqual(['promise tem 91 letras (o limite é 90)'])
  })
})

describe('sansOf', () => {
  it('should drop the move numbers', () => {
    expect(sansOf('1.d4 d5 2.Bf4')).toEqual(['d4', 'd5', 'Bf4'])
    expect(sansOf('1. e4 e5 2. Nf3')).toEqual(['e4', 'e5', 'Nf3'])
  })
})
