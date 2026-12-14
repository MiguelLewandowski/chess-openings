import { describe, it, expect } from 'vitest'
import type { OpeningWeakness } from '@chess-openings/domain'
import { MESSAGE_AREAS } from '@/i18n/messages'
import { lessonOf, shortOpening } from '../diagnosis-lesson'

const pt = MESSAGE_AREAS.diagnosis.pt
const en = MESSAGE_AREAS.diagnosis.en
const es = MESSAGE_AREAS.diagnosis.es

// EricRosen on Lichess (13/12/2026): 13 Frenches with Black, 5 of them leave the course with 3...Bd7.
const ERIC_FRENCH: OpeningWeakness = {
  family: 'French Defense',
  color: 'black',
  games: 13,
  wins: 5,
  draws: 3,
  losses: 5,
  score: 0.5,
  expectedScore: 0.68,
  pointsDiff: -2.3,
  marginOfError: 2.9 / 13,
  zScore: -1.2,
  confidence: 'moderate',
  averageOpponentRating: 2300,
  evaluation: null,
  typicalLine: ['e4', 'e6', 'd4', 'd5'],
  ecos: ['C00'],
  relatedCourse: null,
  course: {
    slug: 'defesa-francesa-equilibrado',
    name: 'Defesa Francesa — Equilibrado',
    family: 'defesa-francesa',
    style: 'BALANCED',
    coveredGames: 13,
    deviation: { line: ['e4', 'e6', 'd4', 'd5', 'e5'], played: 'Bd7', courseMoves: ['c5'], games: 5 },
  },
}

const withDeviation = (line: string[], played: string, courseMoves: string[], over: Partial<OpeningWeakness> = {}): OpeningWeakness => ({
  ...ERIC_FRENCH,
  ...over,
  course: { ...ERIC_FRENCH.course!, deviation: { line, played, courseMoves, games: 5 } },
})

describe('shortOpening', () => {
  it('drops the "Defence"/"Opening" word when what remains is a name', () => {
    expect(shortOpening('French Defense', 'pt')).toEqual({ name: 'Francesa', article: 'a' })
    expect(shortOpening('French Defense', 'en')).toEqual({ name: 'French', article: 'the' })
    expect(shortOpening('French Defense', 'es')).toEqual({ name: 'Francesa', article: 'la' })
    expect(shortOpening("Bishop's Opening", 'pt')).toEqual({ name: 'Abertura do Bispo', article: 'a' })
    expect(shortOpening("Queen's Gambit Declined", 'pt')).toEqual({ name: 'Gambito da Dama Recusado', article: 'o' })
    expect(shortOpening('Amar Opening', 'pt')).toBeNull()
  })
})

describe('lessonOf', () => {
  // Golden (audit of 14/12): the page said "Sua Francesa se perde no terceiro lance" and, under
  // it, "ainda pode ser azar". With a band that crosses zero the title only raises the suspicion.
  it('golden: EricRosen\'s French (band crosses zero) only may be costing points on the third move', () => {
    expect(lessonOf(ERIC_FRENCH, pt, 'pt')?.title).toBe('Sua Francesa pode estar te custando pontos no terceiro lance.')
    expect(lessonOf(ERIC_FRENCH, en, 'en')?.title).toBe('Your French may be costing you points on move 3.')
    expect(lessonOf(ERIC_FRENCH, es, 'es')?.title).toBe('Tu Francesa puede estar costándote puntos en la tercera jugada.')
  })

  it('states the loss only when the whole band is below what the rating predicted', () => {
    // −7 points ± 6 in 38 games: the band runs from −13 to −1.
    const clear = { ...ERIC_FRENCH, games: 38, pointsDiff: -7, marginOfError: 0.159 }
    expect(lessonOf(clear, pt, 'pt')?.title).toBe('Sua Francesa se perde no terceiro lance.')
    expect(lessonOf(clear, en, 'en')?.title).toBe('Your French goes wrong on move 3.')
    expect(lessonOf(clear, es, 'es')?.title).toBe('Tu Francesa se pierde en la tercera jugada.')
  })

  it('draws the position before the player\'s move, with both moves as squares', () => {
    const lesson = lessonOf(ERIC_FRENCH, pt, 'pt')!

    expect(lesson.fen.split(' ')[0]).toBe('rnbqkbnr/ppp2ppp/4p3/3pP3/3P4/8/PPP2PPP/RNBQKBNR')
    expect(lesson.orientation).toBe('black')
    expect(lesson.played).toEqual({ from: 'c8', to: 'd7', label: '3...Bd7?!' })
    expect(lesson.course).toEqual({ from: 'c7', to: 'c5', label: '3...c5!' })
    expect(lesson.line).toBe('1.e4 e6 2.d4 d5 3.e5')
  })

  it('writes the notes and the lede from the counts, nothing more', () => {
    const lesson = lessonOf(ERIC_FRENCH, pt, 'pt')!

    expect(lesson.notePlayed).toBe('o seu lance em 5 das 13 partidas.')
    expect(lesson.noteCourse).toBe('o que o curso joga.')
    expect(lesson.lede).toBe('Em 5 das 13 partidas você jogou {played}. O curso joga {course}. Você fez 50% dos pontos; o rating previa 68%.')
  })

  it('says "against" when the lost opening is the opponent\'s', () => {
    const kia = withDeviation(['Nf3', 'd5', 'g3'], 'Nc6', ['Nf6'], { family: "King's Indian Attack", color: 'black' })

    expect(lessonOf(kia, pt, 'pt')?.title).toBe('Contra o Ataque Índio do Rei, você pode estar perdendo pontos no segundo lance.')
    expect(lessonOf(kia, en, 'en')?.title).toBe("Against the King's Indian Attack, you may be losing points on move 2.")
    expect(lessonOf(kia, es, 'es')?.title).toBe('Contra el Ataque Indio de Rey, puede que estés perdiendo puntos en la segunda jugada.')
    const clear = { ...kia, games: 38, pointsDiff: -7, marginOfError: 0.159 }
    expect(lessonOf(clear, pt, 'pt')?.title).toBe('Contra o Ataque Índio do Rei, você se perde no segundo lance.')
  })

  it('uses the masculine possessive and a numeral past the tenth move', () => {
    const line = ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Be7', 'e3', 'O-O', 'Nf3', 'h6', 'Bh4', 'b6', 'cxd5', 'Nxd5', 'Bxe7', 'Qxe7', 'Nxd5', 'exd5', 'Rc1', 'Be6', 'Qa4']
    const qgd = withDeviation(line, 'c5', ['a6'], { family: "Queen's Gambit Declined", color: 'black' })

    expect(lessonOf(qgd, pt, 'pt')?.title).toBe('Seu Gambito da Dama Recusado pode estar te custando pontos no 12º lance.')
    expect(lessonOf({ ...qgd, games: 38, pointsDiff: -7, marginOfError: 0.159 }, pt, 'pt')?.title).toBe('Seu Gambito da Dama Recusado se perde no 12º lance.')
  })

  it('has nothing to show without a deviation from a course', () => {
    expect(lessonOf({ ...ERIC_FRENCH, course: null }, pt, 'pt')).toBeNull()
    expect(lessonOf({ ...ERIC_FRENCH, course: { ...ERIC_FRENCH.course!, deviation: null } }, pt, 'pt')).toBeNull()
  })
})
