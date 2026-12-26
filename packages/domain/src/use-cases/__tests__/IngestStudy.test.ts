import { describe, it, expect, vi } from 'vitest'
import { ContentNotReviewedError, IngestStudy, ProgressAtRiskError, groupLessons } from '../IngestStudy'
import type { IPgnParser, ParsedChapter, ParsedNode } from '../../services/IPgnParser'
import type { IEngineService } from '../../services/IEngineService'
import type { ICoachService } from '../../services/ICoachService'
import type { IContentRepository } from '../../repositories/IContentRepository'
import type { IngestStudyData } from '../../entities/StudyContent'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

function node(id: string, san: string, player: 'WHITE' | 'BLACK', comment = '', children: ParsedNode[] = []): ParsedNode {
  return {
    id,
    san,
    fen: `fen-${id}`,
    player,
    originalComment: comment,
    visualMarkers: null,
    children,
    isMainLine: true,
    pieceMoved: 'p',
    isCheck: false,
  }
}

function chapter(title: string, studentColor: 'WHITE' | 'BLACK', rootNodes: ParsedNode[], intro = ''): ParsedChapter {
  return { title, studyName: 'Inglesa', studentColor, intro, initialFen: START, rootNodes }
}

// A main line from the initial position, as nested nodes (White moves first).
function chain(prefix: string, moves: string): ParsedNode[] {
  const nodes = moves.split(' ').map((san, i) => node(`${prefix}${i}`, san, i % 2 === 0 ? 'WHITE' : 'BLACK'))
  nodes.slice(1).forEach((child, i) => nodes[i].children.push(child))
  return [nodes[0]]
}

function setup(chapters: ParsedChapter[], storedProgress = 0) {
  const parser: IPgnParser = { parseStudy: vi.fn().mockReturnValue(chapters) }
  const engine: IEngineService = { getEvaluationsBatch: vi.fn().mockResolvedValue({}) }
  const coach: ICoachService = {
    generateExplanationsBatch: vi.fn().mockImplementation(async (requests: { id: string }[]) =>
      Object.fromEntries(requests.map((r) => [r.id, { comment: `coach ${r.id}`, theme: 'Development' }])),
    ),
  }
  let saved: IngestStudyData | undefined
  const repo: IContentRepository = {
    countProgress: vi.fn().mockResolvedValue(storedProgress),
    upsertStudy: vi.fn().mockImplementation(async (data: IngestStudyData) => {
      saved = data
      return { id: 'op-1', name: data.openingName }
    }),
  }
  return { useCase: new IngestStudy(parser, engine, coach, repo), engine, coach, saved: () => saved! }
}

describe('groupLessons', () => {
  it('makes one lesson of the chapters named "Desafio", with nothing to demonstrate', () => {
    const groups = groupLessons([chapter('O mate | Desafio 1', 'WHITE', []), chapter('O mate | Desafio 2', 'WHITE', []), chapter('O peão', 'WHITE', [])])
    expect(groups.map((g) => [g.lesson.title, g.challenges?.length])).toEqual([['O mate', 2], ['O peão', undefined]])
  })

  it('should attach card chapters to the lesson with the same title', () => {
    const groups = groupLessons([
      chapter('Linha principal', 'WHITE', []),
      chapter('Linha principal | Crítica: após 2...Cf6', 'WHITE', []),
      chapter('Linha principal | Armadilha: 4...Bg4?', 'WHITE', []),
      chapter('Simétrica', 'WHITE', []),
    ])
    expect(groups).toHaveLength(2)
    expect(groups[0].cards.map((c) => [c.kind, c.title])).toEqual([
      ['CRITICAL', 'Crítica: após 2...Cf6'],
      ['TRAP', 'Armadilha: 4...Bg4?'],
    ])
  })

  it('should attach a practice chapter to its lesson instead of making it a lesson', () => {
    const groups = groupLessons([
      chapter('A torre', 'WHITE', []),
      chapter('A torre | Prática: capture os peões', 'WHITE', []),
    ])
    expect(groups).toHaveLength(1)
    expect(groups[0].practice?.title).toBe('A torre | Prática: capture os peões')
    expect(groups[0].cards).toHaveLength(0)
  })

  it('should keep a card whose lesson is missing as a lesson of its own', () => {
    const groups = groupLessons([chapter('Outra | Crítica: após 1...e5', 'WHITE', [])])
    expect(groups).toHaveLength(1)
    expect(groups[0].cards).toHaveLength(0)
  })
})

describe('IngestStudy', () => {
  it('should mark the opponent moves by the chapter orientation (Black repertoire)', async () => {
    const { useCase, saved } = setup([
      chapter('Defesa', 'BLACK', [node('n1', 'e4', 'WHITE', '', [node('n2', 'c5', 'BLACK')])]),
    ])
    await useCase.execute('pgn', { useAuthorComments: true })

    const practice = saved().lessons[0].exercises.find((e) => e.type === 'PRACTICE')!
    expect(practice.moves[0].isOpponentResponse).toBe(true) // 1.e4 is White's, the opponent
    expect(practice.moves[0].children[0].isOpponentResponse).toBe(false)
  })

  it('should store the author comments as they are when asked, without calling the coach', async () => {
    const { useCase, coach, saved } = setup([chapter('Linha', 'WHITE', [node('n1', 'c4', 'WHITE', 'Controla d5.')])])
    await useCase.execute('pgn', { useAuthorComments: true })

    expect(coach.generateExplanationsBatch).toHaveBeenCalledWith([], 10)
    const theory = saved().lessons[0].exercises.find((e) => e.type === 'THEORY')!
    expect(theory.moves[0].coachInsights?.comment).toBe('Controla d5.')
    expect(saved().openingName).toBe('Inglesa')
  })

  it('should turn card chapters into commented practice exercises of their lesson', async () => {
    const { useCase, saved } = setup([
      chapter('Linha', 'WHITE', [node('n1', 'c4', 'WHITE')]),
      chapter('Linha | Crítica: após 1...e5', 'WHITE', [node('k1', 'Nc3', 'WHITE', 'Controla d5.')], 'Como seguimos?'),
    ])
    await useCase.execute('pgn', { useAuthorComments: true })

    const exercises = saved().lessons[0].exercises
    expect(saved().lessons).toHaveLength(1)
    expect(exercises.map((e) => [e.type, e.cardKind])).toEqual([
      ['THEORY', null],
      ['PRACTICE', null],
      ['PRACTICE', 'CRITICAL'],
    ])
    expect(exercises[2].description).toBe('Como seguimos?')
    expect(exercises[2].moves[0].coachInsights?.comment).toBe('Controla d5.')
    expect(exercises[1].moves[0].coachInsights).toBeNull() // main practice hides comments
  })

  it('should build the practice from a practice chapter: every answer, comments and intro', async () => {
    const { useCase, saved } = setup([
      chapter('A torre', 'WHITE', [node('d1', 'Ra5', 'WHITE', 'Anda em linha reta.')]),
      chapter(
        'A torre | Prática: mova a torre',
        'WHITE',
        [
          { ...node('p1', 'Ra7', 'WHITE', 'Isso!'), isMainLine: true },
          { ...node('p2', 'Ra6', 'WHITE', 'Também vale.'), isMainLine: false },
        ],
        'Mova a torre pela coluna a.',
      ),
    ])
    await useCase.execute('pgn', { useAuthorComments: true, tutorial: true })

    expect(saved().isTutorial).toBe(true)
    const [theory, practice] = saved().lessons[0].exercises
    expect(theory.moves[0].san).toBe('Ra5')
    expect(practice.type).toBe('PRACTICE')
    expect(practice.cardKind).toBeNull()
    expect(practice.description).toBe('Mova a torre pela coluna a.')
    expect(practice.moves.map((m) => m.san)).toEqual(['Ra7', 'Ra6'])
    expect(practice.moves[1].coachInsights?.comment).toBe('Também vale.')
  })

  it('should not mark an opening as a tutorial by default', async () => {
    const { useCase, saved } = setup([chapter('Linha', 'WHITE', [node('n1', 'c4', 'WHITE')])])
    await useCase.execute('pgn', { useAuthorComments: true })
    expect(saved().isTutorial).toBe(false)
  })

  it('should leave an opening without paths out of any family by default', async () => {
    const { useCase, saved } = setup([chapter('Linha', 'WHITE', [node('n1', 'c4', 'WHITE')])])
    await useCase.execute('pgn', { useAuthorComments: true })
    expect(saved()).toMatchObject({ openingName: 'Inglesa', openingSlug: 'inglesa', family: null, style: null })
  })

  it('should save a path of a family under "<family> — <style>", with the family slug', async () => {
    const { useCase, saved } = setup([chapter('Linha', 'WHITE', [node('n1', 'e4', 'WHITE')])])
    await useCase.execute('pgn', { useAuthorComments: true, family: 'Abertura do Bispo', style: 'TACTICAL' })
    expect(saved()).toMatchObject({
      openingName: 'Abertura do Bispo — Tático',
      openingSlug: 'abertura-do-bispo-tatico',
      family: 'abertura-do-bispo',
      style: 'TACTICAL',
    })
  })

  it('should drop an apostrophe from the address', async () => {
    const { useCase, saved } = setup([{ ...chapter('Main line', 'WHITE', [node('n1', 'e4', 'WHITE')]), language: 'en' }])
    await useCase.execute('pgn', { useAuthorComments: true, family: "Bishop's Opening", style: 'BALANCED' })
    expect(saved()).toMatchObject({ openingSlug: 'bishops-opening-balanced', family: 'bishops-opening' })
  })

  it('should name the family path even when an opening name is also given', async () => {
    const { useCase, saved } = setup([chapter('Linha', 'WHITE', [node('n1', 'e4', 'WHITE')])])
    await useCase.execute('pgn', { openingName: 'Outro nome', family: 'Abertura do Bispo', style: 'BALANCED' })
    expect(saved().openingName).toBe('Abertura do Bispo — Equilibrado')
  })

  it('should store a course as Portuguese when nothing says otherwise', async () => {
    const { useCase, saved } = setup([chapter('Linha', 'WHITE', [node('n1', 'c4', 'WHITE')])])
    await useCase.execute('pgn', { useAuthorComments: true })
    expect(saved().language).toBe('pt')
  })

  it('should read the course language from the Language header of the PGN', async () => {
    const { useCase, saved } = setup([{ ...chapter('Main line', 'BLACK', [node('n1', 'e4', 'WHITE')]), language: 'en' }])
    await useCase.execute('pgn', { useAuthorComments: true })
    expect(saved().language).toBe('en')
  })

  it('should let the command line language win over the PGN header', async () => {
    const { useCase, saved } = setup([{ ...chapter('Main line', 'BLACK', [node('n1', 'e4', 'WHITE')]), language: 'en' }])
    await useCase.execute('pgn', { useAuthorComments: true, language: 'es' })
    expect(saved().language).toBe('es')
  })

  it('should name a path with the style in the language of the course', async () => {
    const { useCase, saved } = setup([chapter('Main line', 'BLACK', [node('n1', 'e4', 'WHITE')])])
    await useCase.execute('pgn', { useAuthorComments: true, family: 'Caro-Kann Defence', style: 'TACTICAL', language: 'en' })
    expect(saved()).toMatchObject({ openingName: 'Caro-Kann Defence — Tactical', family: 'caro-kann-defence', language: 'en' })
  })

  it('should refuse a family without a style, and a style without a family', async () => {
    const { useCase } = setup([chapter('Linha', 'WHITE', [node('n1', 'e4', 'WHITE')])])
    await expect(useCase.execute('pgn', { family: 'Abertura do Bispo' })).rejects.toThrow(/família e estilo/)
    await expect(useCase.execute('pgn', { style: 'POSITIONAL' })).rejects.toThrow(/família e estilo/)
  })

  it('should refuse a tutorial with paths', async () => {
    const { useCase } = setup([chapter('Linha', 'WHITE', [node('n1', 'e4', 'WHITE')])])
    await expect(
      useCase.execute('pgn', { tutorial: true, family: 'Abertura do Bispo', style: 'POSITIONAL' }),
    ).rejects.toThrow(/tutorial/)
  })

  it('should refuse a study that still has review markers', async () => {
    const { useCase } = setup([
      chapter('Linha', 'WHITE', [node('n1', 'c4', 'WHITE', '[REVISAR: casa errada] Controla d6.')]),
    ])
    await expect(useCase.execute('pgn')).rejects.toBeInstanceOf(ContentNotReviewedError)
  })

  it('should filter by lesson, counting a lesson and its cards as one', async () => {
    const { useCase, saved } = setup([
      chapter('A', 'WHITE', [node('a1', 'c4', 'WHITE')]),
      chapter('A | Crítica: após 1...e5', 'WHITE', [node('a2', 'Nc3', 'WHITE')]),
      chapter('B', 'WHITE', [node('b1', 'c4', 'WHITE')]),
    ])
    await useCase.execute('pgn', { specificChapter: 2, useAuthorComments: true })
    expect(saved().lessons.map((l) => l.title)).toEqual(['B'])
  })

  it('should store the branch of each lesson, following the main line past its variations', async () => {
    const lewis = chain('l', 'e4 e5 Bc4 Bc5 d4')
    const twoKnights = chain('k', 'e4 e5 Bc4 Nf6 d4 d6')
    // A variation on move 2 inside the lesson (2...Cc6) must not make a branch of its own.
    twoKnights[0].children[0].children[0].children.push({ ...node('k-alt', 'Nc6', 'BLACK'), isMainLine: false })
    const { useCase, saved } = setup([
      chapter('Gambito Lewis', 'WHITE', lewis),
      chapter('Dois Cavalos', 'WHITE', twoKnights),
      chapter('Dois Cavalos | Armadilha: 3...d6?', 'WHITE', [node('t1', 'dxe5', 'WHITE')]),
    ])
    await useCase.execute('pgn', { useAuthorComments: true, family: 'Abertura do Bispo', style: 'TACTICAL' })

    expect(saved().lessons.map((l) => [l.title, l.branch])).toEqual([
      ['Gambito Lewis', '2...Bc5'],
      ['Dois Cavalos', '2...Cf6'],
    ])
  })

  it('should give branches to an opening without paths too, and none when it has one line', async () => {
    const { useCase, saved } = setup([chapter('Única', 'WHITE', chain('u', 'c4 e5 Nc3'))])
    await useCase.execute('pgn', { useAuthorComments: true })
    expect(saved().lessons[0].branch).toBeNull()
  })
})

describe('IngestStudy: the key of each lesson', () => {
  it('should take it from the PGN, or from the title of a new lesson', async () => {
    const { useCase, saved } = setup([
      chapter('Defesa Francesa', 'WHITE', chain('a', 'e4 e6')),
      { ...chapter('Avanço', 'WHITE', chain('b', 'e4 e6 d4')), sourceKey: 'defesa-francesa' },
      chapter('Defesa Francesa!', 'WHITE', chain('c', 'e4 e6 d3')),
    ])
    await useCase.execute('pgn', { useAuthorComments: true })
    // The key written in the PGN names a lesson students may know: a title never takes it.
    expect(saved().lessons.map((l) => l.sourceKey)).toEqual(['defesa-francesa-2', 'defesa-francesa', 'defesa-francesa-3'])
  })
})

describe('IngestStudy over an opening students already practice', () => {
  const chapters = () => [chapter('Lição 1', 'WHITE', chain('a', 'e4 e5'))]

  it('should refuse before spending any engine or coach call', async () => {
    const { useCase, engine, coach, saved } = setup(chapters(), 3)
    const attempt = useCase.execute('pgn')
    await expect(attempt).rejects.toThrow(ProgressAtRiskError)
    await expect(attempt).rejects.toMatchObject({ openingSlug: 'inglesa', records: 3 })
    expect(engine.getEvaluationsBatch).not.toHaveBeenCalled()
    expect(coach.generateExplanationsBatch).not.toHaveBeenCalled()
    expect(saved()).toBeUndefined()
  })

  it('should only accept the exact number of records it would erase', async () => {
    const { useCase, saved } = setup(chapters(), 3)
    await expect(useCase.execute('pgn', { eraseProgress: 2 })).rejects.toThrow(ProgressAtRiskError)
    await useCase.execute('pgn', { eraseProgress: 3 })
    expect(saved().openingSlug).toBe('inglesa')
  })
})
