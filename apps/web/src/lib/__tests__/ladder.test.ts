import { describe, expect, it } from 'vitest'
import { GAME_LADDER, ladderPlace, type LadderGame, type LadderPlace } from '@chess-openings/domain'
import { messagesFor } from '@/i18n/messages'
import { LOCALES } from '@/i18n/locales'
import { aheadWords, armyRows, armyWords, changeWords, chooseOpponentHref, placeHref } from '../ladder'

const pt = messagesFor('pt')

const win = (rung: number): LadderGame => ({ startFen: GAME_LADDER[rung].startFen, level: GAME_LADDER[rung].level, outcome: 'win', unaided: true, fromLesson: false })
// The place of a student who won every game from the first on.
const after = (...rungs: number[]): LadderPlace => ladderPlace(rungs.map(win), { fromZero: true })
const at = (rung: number, oneWin = false): LadderPlace => after(0, ...Array.from({ length: rung - 1 }, (_, i) => [i + 1, i + 1]).flat(), ...(oneWin ? [rung] : []))

describe('what the page says before a game of the ladder', () => {
  it('says what the wins bring, and how many are missing', () => {
    expect(aheadWords(pt, at(1))).toBe('Ganhe duas seguidas e o Bento recebe os cavalos e os bispos.')
    expect(aheadWords(pt, at(1, true))).toBe('Falta uma vitória para o Bento receber os cavalos e os bispos.')
    expect(aheadWords(pt, at(2))).toBe('Ganhe duas seguidas e o Bento recebe as torres.')
    expect(aheadWords(pt, at(4))).toBe('Ganhe duas seguidas e o Bento joga com mais atenção.')
    expect(aheadWords(pt, at(5, true))).toBe('Falta uma vitória para jogar contra a Clara.')
  })

  it('reads the two rows of pieces out loud', () => {
    expect(armyWords(pt, at(1))).toBe('O Bento tem rei e oito peões. Ainda recebe dois cavalos e dois bispos.')
    expect(armyWords(pt, at(5))).toBe('O Bento tem todas as peças.')
  })

  it.each(LOCALES)('leaves no slot open in %s', (locale) => {
    const t = messagesFor(locale)
    for (let rung = 1; rung <= 5; rung++) {
      const said = [aheadWords(t, at(rung)), aheadWords(t, at(rung, true)), armyWords(t, at(rung)), changeWords(t, rung - 1, at(rung)), changeWords(t, rung + 1, at(rung))]
      for (const sentence of said) expect(sentence).not.toMatch(/[{}]|undefined|null/)
    }
  })
})

describe('what the end of the game says when the rung changed', () => {
  it('up', () => {
    expect(changeWords(pt, 0, at(1))).toBe('O Bento recebe seis peões.')
    expect(changeWords(pt, 2, at(3))).toBe('O Bento recebe as torres.')
    expect(changeWords(pt, 4, at(5))).toBe('O Bento agora joga com mais atenção.')
    expect(changeWords(pt, 5, at(6))).toBe('Agora é contra a Clara.')
  })

  it('down', () => {
    expect(changeWords(pt, 3, at(2))).toBe('O Bento devolve as torres. Tente de novo.')
    expect(changeWords(pt, 5, at(4))).toBe('O Bento volta a se distrair mais. Tente de novo.')
    expect(changeWords(pt, 6, at(5))).toBe('Agora é contra o Bento. Tente de novo.')
  })
})

describe('the two rows of pieces', () => {
  const states = (rung: number, from?: number) => armyRows(rung, from).map((row) => row.map((piece) => `${piece.role}${{ has: '+', arrives: '*', missing: '-' }[piece.state]}`).join(' '))

  it('shows what he has and what is to come, where it stands on the board', () => {
    expect(states(1)).toEqual(['r- n- b- q- k+ b- n- r-', 'p+ p+ p+ p+ p+ p+ p+ p+'])
    expect(states(0)[1]).toBe('p- p- p- p+ p+ p- p- p-')
  })

  it('marks the pieces that have just come', () => {
    expect(states(3, 2)[0]).toBe('r* n+ b+ q- k+ b+ n+ r*')
    expect(states(1, 0)[1]).toBe('p* p* p* p+ p+ p* p* p*')
  })
})

describe('where the next game is', () => {
  it('keeps the way back to the trail', () => {
    expect(chooseOpponentHref('l300', { href: '/trilha', target: 'trail' })).toBe('/play?trocar&level=l400&from=%2Ftrilha')
    expect(placeHref(at(5), 'white', { href: '/openings', target: 'openings' })).toBe('/play')
    expect(placeHref(at(6), 'black', { href: '/openings', target: 'openings' })).toMatch(/^\/play\?color=black&level=l600&n=/)
  })
})
