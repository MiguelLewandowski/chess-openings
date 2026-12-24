import { describe, expect, it, vi } from 'vitest'
import type { PuzzleCard, PuzzleNext } from '@chess-openings/domain'
import { themesByNeed, trainingPuzzle } from '../training-page'

const card = (id: string) => ({ id }) as PuzzleCard
const next = (puzzle: PuzzleCard | null) => async () => ({ puzzle }) as PuzzleNext

describe('the puzzle on the training page', () => {
  it('is the one of the day until it is answered, without asking for another', async () => {
    const other = vi.fn(next(card('next')))
    expect(await trainingPuzzle(async () => ({ puzzle: card('day'), result: null }), other)).toEqual({ card: card('day'), daily: true, href: '/treino/jogar?modo=diario' })
    expect(other).not.toHaveBeenCalled()
  })

  it.each(['solved', 'solved-with-hint', 'failed'] as const)('is the next one once the day is %s', async (result) => {
    expect(await trainingPuzzle(async () => ({ puzzle: card('day'), result }), next(card('next')))).toEqual({ card: card('next'), daily: false, href: '/treino/jogar' })
  })

  it('is the next one when the day has none or fails, and none when both fail', async () => {
    const fails = () => Promise.reject(new Error('down'))
    expect((await trainingPuzzle(async () => null, next(card('next'))))?.daily).toBe(false)
    expect((await trainingPuzzle(fails, next(card('next'))))?.card.id).toBe('next')
    expect(await trainingPuzzle(fails, fails)).toBeNull()
    expect(await trainingPuzzle(fails, next(null))).toBeNull()
  })
})

describe('the list of themes', () => {
  it('opens with the ones missed most and names three of them', () => {
    expect(themesByNeed(['a', 'b', 'c', 'd', 'e'], ['e', 'c', 'zz', 'd', 'b'])).toEqual({ ordered: ['e', 'c', 'd', 'b', 'a'], weak: ['e', 'c', 'd'] })
    expect(themesByNeed(['a', 'b'], [])).toEqual({ ordered: ['a', 'b'], weak: [] })
  })
})
