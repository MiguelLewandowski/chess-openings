import { describe, expect, it } from 'vitest'
import { FIRST_STEPS_SLUG, FUNDAMENTALS_SLUG } from '@chess-openings/domain'
import { CLOTHS, TUTORIAL_COVER, arrangeShelf, bookCover, clothFor, coverSide, shelfCover } from '../bookshelf'

const course = (slug: string, language: 'pt' | 'en' | 'es' = 'pt', isTutorial = false) => ({ slug, language, isTutorial })

describe('arrangeShelf', () => {
  const catalog = [
    course('defesa-francesa'),
    course('primeiros-passos', 'pt', true),
    course('caro-kann-exchange-variation', 'en'),
    course('caro-kann-variante-das-trocas'),
    course('abertura-do-bispo'),
  ]
  const slugs = (items: { slug: string }[]) => items.map((c) => c.slug)

  it('should put every course on the shelf as a cover: tutorial, then the visitor language, then the others', () => {
    expect(slugs(arrangeShelf(catalog, 'pt').books)).toEqual([
      'primeiros-passos',
      'abertura-do-bispo',
      'caro-kann-variante-das-trocas',
      'defesa-francesa',
      'caro-kann-exchange-variation',
    ])
  })

  it('should list apart the courses of the interface language, without the tutorial', () => {
    expect(slugs(arrangeShelf(catalog, 'pt').inLocale)).toEqual(['abertura-do-bispo', 'caro-kann-variante-das-trocas', 'defesa-francesa'])
  })

  it('should not depend on the order the API sends', () => {
    const reversed = arrangeShelf([...catalog].reverse(), 'pt')
    expect(reversed).toEqual(arrangeShelf(catalog, 'pt'))
  })

  it('should feature the first course of the visitor language', () => {
    expect(arrangeShelf(catalog, 'pt').featured?.slug).toBe('abertura-do-bispo')
  })

  it('should bring the English course forward for an English visitor', () => {
    const shelf = arrangeShelf(catalog, 'en')
    expect(slugs(shelf.books)).toEqual([
      'primeiros-passos',
      'caro-kann-exchange-variation',
      'abertura-do-bispo',
      'caro-kann-variante-das-trocas',
      'defesa-francesa',
    ])
    expect(shelf.featured?.slug).toBe('caro-kann-exchange-variation')
  })

  it('should put the visitor tutorial before the tutorial of another language', () => {
    const shelf = arrangeShelf([course('first-steps', 'en', true), course('primeiros-passos', 'pt', true)], 'pt')
    expect(slugs(shelf.books)).toEqual(['primeiros-passos', 'first-steps'])
  })

  it('should shelve the tutorials in the order a beginner takes them, not by slug', () => {
    const shelf = arrangeShelf([course(FUNDAMENTALS_SLUG, 'pt', true), course('abertura-do-bispo'), course(FIRST_STEPS_SLUG, 'pt', true)], 'pt')
    expect(slugs(shelf.books)).toEqual([FIRST_STEPS_SLUG, FUNDAMENTALS_SLUG, 'abertura-do-bispo'])
  })

  it('should have nothing to feature without a course', () => {
    const shelf = arrangeShelf([course('primeiros-passos', 'pt', true)], 'pt')
    expect(slugs(shelf.books)).toEqual(['primeiros-passos'])
    expect(shelf.inLocale).toEqual([])
    expect(shelf.featured).toBeNull()
  })
})

describe('bookCover', () => {
  const french = { fen: 'rnbqkbnr/pppp1ppp/4p3/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', moves: '1.e4 e6', player: 'black' as const }

  it('should keep the cover the API line gives', () => {
    expect(bookCover({ isTutorial: false }, french)).toBe(french)
  })

  it('should show the starting position on the tutorial, which has no line', () => {
    expect(bookCover({ isTutorial: true }, null)).toEqual(TUTORIAL_COVER)
    expect(TUTORIAL_COVER.fen.startsWith('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR')).toBe(true)
  })

  it('should leave a course without a line without a board', () => {
    expect(bookCover({ isTutorial: false }, undefined)).toBeNull()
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

describe('coverSide', () => {
  const t = { tutorial: 'Tutorial', white: 'De brancas', black: 'De pretas', endgames: 'Finais' }
  const white = { fen: '8/8/8/8/8/8/8/8 w - - 0 1', moves: '', player: 'white' as const }

  it('does not print "De brancas" on an endgame book, played with White from a set-up position', () => {
    expect(coverSide({ isTutorial: false }, white, '8/8/8/8/2k5/8/6R1/K6R w - - 0 1', t)).toBe('Finais')
  })

  it('keeps the side of an opening and the tutorial label', () => {
    expect(coverSide({ isTutorial: false }, white, 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', t)).toBe('De brancas')
    expect(coverSide({ isTutorial: false }, { ...white, player: 'black' }, null, t)).toBe('De pretas')
    expect(coverSide({ isTutorial: true }, white, null, t)).toBe('Tutorial')
    expect(coverSide({ isTutorial: false }, null, null, t)).toBeNull()
  })
})
