import { describe, expect, it } from 'vitest'
import { CLOTHS, arrangeShelf, clothFor, shelfCover } from '../bookshelf'

const course = (slug: string, language: 'pt' | 'en' | 'es' = 'pt', isTutorial = false) => ({ slug, language, isTutorial })

describe('arrangeShelf', () => {
  const catalog = [
    course('defesa-francesa'),
    course('primeiros-passos', 'pt', true),
    course('caro-kann-exchange-variation', 'en'),
    course('caro-kann-variante-das-trocas'),
    course('abertura-do-bispo'),
  ]

  it('should face out the courses of the interface language, in slug order', () => {
    expect(arrangeShelf(catalog, 'pt').covers.map((c) => c.slug)).toEqual([
      'abertura-do-bispo',
      'caro-kann-variante-das-trocas',
      'defesa-francesa',
    ])
  })

  it('should shelve the tutorial by its spine before the covers and the other languages after', () => {
    const shelf = arrangeShelf(catalog, 'pt')
    expect(shelf.before.map((c) => c.slug)).toEqual(['primeiros-passos'])
    expect(shelf.after.map((c) => c.slug)).toEqual(['caro-kann-exchange-variation'])
  })

  it('should not depend on the order the API sends', () => {
    const reversed = arrangeShelf([...catalog].reverse(), 'pt')
    expect(reversed).toEqual(arrangeShelf(catalog, 'pt'))
  })

  it('should feature the first cover', () => {
    expect(arrangeShelf(catalog, 'pt').featured?.slug).toBe('abertura-do-bispo')
  })

  it('should face out the English course for an English visitor, the Portuguese ones going to the spines', () => {
    const shelf = arrangeShelf(catalog, 'en')
    expect(shelf.covers.map((c) => c.slug)).toEqual(['caro-kann-exchange-variation'])
    expect(shelf.after.map((c) => c.slug)).toEqual(['abertura-do-bispo', 'caro-kann-variante-das-trocas', 'defesa-francesa'])
    expect(shelf.before.map((c) => c.slug)).toEqual(['primeiros-passos'])
  })

  it('should have nothing to feature without a course', () => {
    const shelf = arrangeShelf([course('primeiros-passos', 'pt', true)], 'pt')
    expect(shelf.covers).toEqual([])
    expect(shelf.featured).toBeNull()
  })
})

describe('clothFor', () => {
  it('should always give the same cloth to the same slug', () => {
    expect(clothFor('defesa-francesa')).toBe(clothFor('defesa-francesa'))
    expect(CLOTHS).toContain(clothFor('qualquer-curso-novo'))
  })

  it('should bind the tutorial in its own cloth, whatever its slug', () => {
    expect(clothFor('primeiros-passos', true)).toBe('ochre')
    expect(clothFor('outro-tutorial', true)).toBe('ochre')
  })

  it('should not use the tutorial cloth for a course', () => {
    for (const slug of ['a', 'b', 'abertura-do-bispo', 'defesa-francesa', 'caro-kann-variante-das-trocas', 'x-y-z']) {
      expect(clothFor(slug)).not.toBe('ochre')
    }
  })

  // The colors Miguel approved in the mock-up (version 9): keep them if the palette changes.
  it('should bind the courses of today in the approved cloths', () => {
    expect(clothFor('abertura-do-bispo')).toBe('green')
    expect(clothFor('caro-kann-variante-das-trocas')).toBe('wine')
    expect(clothFor('defesa-francesa')).toBe('navy')
    expect(clothFor('caro-kann-exchange-variation')).toBe('plum')
  })

  it('should give different cloths to the courses on the shelf today', () => {
    const cloths = ['abertura-do-bispo', 'caro-kann-variante-das-trocas', 'defesa-francesa', 'caro-kann-exchange-variation'].map((s) => clothFor(s))
    expect(new Set(cloths).size).toBe(cloths.length)
  })
})

describe('shelfCover', () => {
  const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
  const bishop = {
    openingId: 'o1',
    initialFen: null,
    branch: '2...Cf6',
    moves: [
      { id: 'a', parentId: null, san: 'e4', isOpponentResponse: false, fen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1' },
      { id: 'b', parentId: 'a', san: 'e5', isOpponentResponse: true, fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2' },
      { id: 'c', parentId: 'b', san: 'Bc4', isOpponentResponse: false, fen: 'rnbqkbnr/pppp1ppp/8/4p3/2B1P3/8/PPPP1PPP/RNBQK1NR b KQkq - 1 2' },
      { id: 'd', parentId: 'c', san: 'Nf6', isOpponentResponse: true, fen: 'rnbqkb1r/pppp1ppp/5n2/4p3/2B1P3/8/PPPP1PPP/RNBQK1NR w KQkq - 2 3' },
    ],
  }

  it('should stop the cover right before the first lesson branch (after 2.Bc4 for 2...Cf6)', () => {
    expect(shelfCover(bishop)).toEqual({
      fen: 'rnbqkbnr/pppp1ppp/8/4p3/2B1P3/8/PPPP1PPP/RNBQK1NR b KQkq - 1 2',
      moves: '1.e4 e5 2.Bc4',
      player: 'white',
    })
  })

  it('should read a null initial position as the starting one', () => {
    expect(shelfCover({ ...bishop, initialFen: START })).toEqual(shelfCover(bishop))
  })

  it('should turn the board for a course of Black', () => {
    const french = {
      openingId: 'o2',
      initialFen: null,
      branch: '2.d4',
      moves: [
        { id: 'a', parentId: null, san: 'e4', isOpponentResponse: true, fen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1' },
        { id: 'b', parentId: 'a', san: 'e6', isOpponentResponse: false, fen: 'rnbqkbnr/pppp1ppp/4p3/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2' },
      ],
    }
    expect(shelfCover(french)).toMatchObject({ moves: '1.e4 e6', player: 'black' })
  })

  it('should have no cover without a line', () => {
    expect(shelfCover(undefined)).toBeNull()
    expect(shelfCover({ ...bishop, moves: [] })).toBeNull()
  })
})
