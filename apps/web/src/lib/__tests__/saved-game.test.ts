import { describe, it, expect } from 'vitest'
import { clearSavedGame, readSavedGame, saveGame, type SavedGame } from '../saved-game'
import { plyAfter, redoFrom, type Ply } from '../sparring'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

function storage() {
  const values = new Map<string, string>()
  return {
    values,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    removeItem: (key: string) => void values.delete(key),
  }
}

function played(...moves: string[]): Ply[] {
  const plies: Ply[] = [{ fen: START, san: null, uci: null, lastMove: null }]
  for (const move of moves) plies.push(plyAfter(plies[plies.length - 1].fen, move)!)
  return plies
}

const game = (over: Partial<SavedGame> = {}): SavedGame => ({
  gameId: 'g1',
  plies: played('e2e4', 'c7c6', 'd2d4'),
  resigned: false,
  help: { hints: 1, undos: 2, evalShown: true },
  reward: null,
  ...over,
})

describe('the game kept in the tab', () => {
  it('comes back whole after a reload: same id, same moves, same help', () => {
    const tab = storage()
    saveGame(tab, 'start:white:l600:n1', game())
    expect(readSavedGame(tab, 'start:white:l600:n1')).toEqual(game())
  })

  it('comes back finished, so the game is not sent twice', () => {
    const tab = storage()
    const reward = { counted: true, xpEarned: 5 } as SavedGame['reward']
    saveGame(tab, 'a', game({ resigned: true, reward }))
    expect(readSavedGame(tab, 'a')).toMatchObject({ gameId: 'g1', resigned: true, reward })
  })

  it('keeps the move shown before a game redone from a mistake', () => {
    const tab = storage()
    const plies = redoFrom(played('e2e4', 'c7c6'), 2)
    saveGame(tab, 'a', game({ plies }))
    expect(readSavedGame(tab, 'a')?.plies).toEqual(plies)
  })

  it('belongs to the address that opened it, and is gone once cleared', () => {
    const tab = storage()
    saveGame(tab, 'a', game())
    expect(readSavedGame(tab, 'b')).toBeNull()
    clearSavedGame(tab)
    expect(readSavedGame(tab, 'a')).toBeNull()
  })

  it('never puts an impossible game on the board', () => {
    const tab = storage()
    saveGame(tab, 'a', game())
    const [key, value] = [...tab.values.entries()][0]
    tab.values.set(key, value.replace('c7c6', 'c7c1'))
    expect(readSavedGame(tab, 'a')).toBeNull()
    tab.values.set(key, '{cut')
    expect(readSavedGame(tab, 'a')).toBeNull()
  })

  it('goes on without storage', () => {
    expect(() => saveGame(null, 'a', game())).not.toThrow()
    expect(readSavedGame(null, 'a')).toBeNull()
  })
})
