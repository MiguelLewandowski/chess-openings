import { describe, expect, it } from 'vitest'
import { coachVoice } from '../coach-voice'

const said = (comment: string) => coachVoice(comment).said

describe('coachVoice', () => {
  it('says a short comment whole', () => {
    const text = 'O bispo recua. A torre de g1 ficou sem defesa.'
    expect(coachVoice(text)).toEqual({ said: text, cut: false })
  })

  it('joins the line breaks a comment carries inside a sentence', () => {
    expect(coachVoice('O bispo sai antes\ndo peão de e3.')).toEqual({ said: 'O bispo sai antes do peão de e3.', cut: false })
  })

  it('stops at the end of a sentence, never past the limit', () => {
    const voice = coachVoice(
      'As brancas trocam em d4, a escolha de 48% dos amadores de 1600 a 2000. Por um lance ficam com um peão a mais, e o peão que chega a d4 ataca o nosso cavalo.',
    )
    expect(voice).toEqual({ said: 'As brancas trocam em d4, a escolha de 48% dos amadores de 1600 a 2000.', cut: true })
  })

  it('does not take the dot of a move number for the end of a sentence', () => {
    expect(said('Depois de 5. Cd5 a dama fica sem casa. Ela volta para d8.')).toBe('Depois de 5. Cd5 a dama fica sem casa. Ela volta para d8.')
  })

  // Real first sentences longer than the limit, one for each way of stopping.
  it.each([
    [
      'As pretas reforçam o peão de e5 com f6: agora o Cc6 e o peão de f6 o defendem contra o nosso Cf3, mas a diagonal do Bc4 até o rei em g8 fica aberta.',
      'As pretas reforçam o peão de e5 com f6: agora o Cc6 e o peão de f6 o defendem contra o nosso Cf3.',
    ],
    [
      'As pretas colocam o bispo na diagonal de f2, mas, com o nosso roque, esse ponto já está protegido pelo rei e pela torre de f1.',
      'As pretas colocam o bispo na diagonal de f2.',
    ],
    [
      'Seguimos o plano da Francesa: o peão de d5, apoiado pelo de e6 e pela dama, ataca ao mesmo tempo o peão de e4 e o centro inteiro das brancas nesta posição.',
      'Seguimos o plano da Francesa.',
    ],
    [
      'O cavalo de g1 vem por e2, e não por f3, por dois motivos: protege o cavalo de c3, para que uma troca ali não estrague nossos peões, e deixa o f livre.',
      'O cavalo de g1 vem por e2, e não por f3, por dois motivos.',
    ],
    [
      'Se em vez de proteger c7 as pretas tiram o cavalo de g8, o peão continua sem defensor e o nosso cavalo de d5 está a um salto do garfo.',
      'Se em vez de proteger c7 as pretas tiram o cavalo de g8, o peão continua sem defensor.',
    ],
  ])('stops a long sentence where it already stands alone', (comment, expected) => {
    expect(coachVoice(comment)).toEqual({ said: expected, cut: true })
  })

  it('gives a one-word sentence the start of the next', () => {
    expect(
      said('Erro. O bispo tapa a diagonal do Bc4 até f7, mas fica atacado pelo Cg5 e pelo Bc4, e só o peão de f7 o defende contra as duas peças brancas.'),
    ).toBe('Erro. O bispo tapa a diagonal do Bc4 até f7, mas fica atacado pelo Cg5 e pelo Bc4.')
  })

})
