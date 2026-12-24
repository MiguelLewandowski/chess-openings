import { describe, expect, it } from 'vitest'
import { chanceVerdicts } from '../ChanceRuler'

const even = (games: number) => new Array<number>(games).fill(0.5)

describe('chanceVerdicts', () => {
  it('golden: 1 win in 10 even games is beyond luck when it is the only opening looked at', () => {
    // (1 + 10) / 1024 = 1.07%, under 2.5%.
    expect(chanceVerdicts([{ expected: even(10), points: 1 }])).toEqual(['below'])
    // 2 wins: (1 + 10 + 45) / 1024 = 5.5%.
    expect(chanceVerdicts([{ expected: even(10), points: 2 }])).toEqual(['chance'])
    expect(chanceVerdicts([{ expected: even(10), points: 9 }])).toEqual(['above'])
  })

  it('asks for more when more openings are looked at', () => {
    const atPar = { expected: even(10), points: 5 }

    // 1.07% no longer passes 2.5% / 3.
    expect(chanceVerdicts([{ expected: even(10), points: 1 }, atPar, atPar])).toEqual(['chance', 'chance', 'chance'])
    expect(chanceVerdicts([{ expected: even(10), points: 0 }, atPar, atPar])).toEqual(['below', 'chance', 'chance'])
  })

  it('after the clearest one, the next is judged among those left', () => {
    // Among three, 1.07% fails (the bar is 0.83%); with the 0 of 20 out, the bar is 1.25%.
    const verdicts = chanceVerdicts([
      { expected: even(20), points: 0 },
      { expected: even(10), points: 1 },
      { expected: even(10), points: 5 },
    ])
    expect(verdicts).toEqual(['below', 'below', 'chance'])
  })

  it('counts against the odds of each game, not against 50%', () => {
    // 4 of 16 against much stronger opponents (24% expected) is on par.
    expect(chanceVerdicts([{ expected: new Array<number>(16).fill(0.24), points: 4 }])).toEqual(['chance'])
    // The same 4 of 16 as the favourite (76% expected) is not.
    expect(chanceVerdicts([{ expected: new Array<number>(16).fill(0.76), points: 4 }])).toEqual(['below'])
  })

  it('says nothing about no openings', () => {
    expect(chanceVerdicts([])).toEqual([])
  })
})
