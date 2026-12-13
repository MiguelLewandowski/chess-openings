import { describe, it, expect } from 'vitest'
import { courseName } from '../course-name'

describe('courseName', () => {
  it('shows a path by its opening alone, without the style the import appends', () => {
    expect(courseName('Caro-Kann, Variante das Trocas — Equilibrado')).toBe('Caro-Kann, Variante das Trocas')
    expect(courseName('Abertura do Bispo — Posicional')).toBe('Abertura do Bispo')
    expect(courseName('Abertura do Bispo — Tático')).toBe('Abertura do Bispo')
  })

  it('also takes off the style of a course written in English or Spanish', () => {
    expect(courseName('Caro-Kann Defence — Tactical')).toBe('Caro-Kann Defence')
    expect(courseName('Defensa Caro-Kann — Táctico')).toBe('Defensa Caro-Kann')
  })

  it('keeps names that carry no style', () => {
    expect(courseName('Defesa Francesa')).toBe('Defesa Francesa')
    expect(courseName('Primeiros passos: o tabuleiro e as peças')).toBe('Primeiros passos: o tabuleiro e as peças')
  })

  it('keeps a dash that is part of the name', () => {
    expect(courseName('Siciliana — Najdorf')).toBe('Siciliana — Najdorf')
  })
})
