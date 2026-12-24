import { describe, it, expect } from 'vitest'
import { lessonTitleParts } from '../lesson-title'

const opening = 'Abertura do Bispo'

describe('lessonTitleParts', () => {
  it('should split a repertoire line into name and moves', () => {
    expect(lessonTitleParts('Berlinense: Defesa Paulsen (3...c6)', opening)).toEqual({
      kind: 'line',
      name: 'Berlinense: Defesa Paulsen',
      moves: '3...c6',
    })
  })

  it('should detect a trap and put the name after the dash', () => {
    expect(lessonTitleParts('Armadilha: 2...Cf6 3.d3 Bc5 4.Cf3 Cg4? — o sacrifício em f7', opening)).toEqual({
      kind: 'trap',
      name: 'O sacrifício em f7',
      moves: '2...Cf6 3.d3 Bc5 4.Cf3 Cg4?',
    })
  })

  it('should drop the opening name prefix', () => {
    expect(lessonTitleParts('Abertura do Bispo: Linha principal', opening)).toEqual({
      kind: 'line',
      name: 'Linha principal',
      moves: null,
    })
  })

  it('should keep a parenthetical without moves in the name', () => {
    expect(lessonTitleParts('Ideias gerais (introdução)', opening).name).toBe('Ideias gerais (introdução)')
  })

  it('should keep a dashed title without moves whole', () => {
    expect(lessonTitleParts('Plano — ala do rei', opening)).toEqual({ kind: 'line', name: 'Plano — ala do rei', moves: null })
  })
  it('should split "<moves>: <name>", the shape of the Caro-Kann chapters', () => {
    expect(lessonTitleParts('6...Bg4 7.Db3 Dd7: o cavalo salta para e5', opening)).toEqual({
      kind: 'line',
      name: 'O cavalo salta para e5',
      moves: '6...Bg4 7.Db3 Dd7',
    })
    expect(lessonTitleParts('6...Bg4 7.Db3: 7...Dc8 e a armadilha de 7...b6', opening).name).toBe('7...Dc8 e a armadilha de 7...b6')
  })
  it('should not capitalize a name that starts with a move', () => {
    expect(lessonTitleParts('4...Cf6 5.c3 Bg4 6.Db3 Dc7: h3 e Ce2', opening).name).toBe('h3 e Ce2')
  })

  it('should start a trap name with a capital, dash or not', () => {
    expect(lessonTitleParts('Armadilha: o cavalo em b4', opening)).toMatchObject({ kind: 'trap', name: 'O cavalo em b4' })
    expect(lessonTitleParts('Armadilha: o cavalo em b4 (4...Cb4)', opening).name).toBe('O cavalo em b4')
    expect(lessonTitleParts('h3 pergunta ao bispo', opening).name).toBe('h3 pergunta ao bispo')
  })
})
