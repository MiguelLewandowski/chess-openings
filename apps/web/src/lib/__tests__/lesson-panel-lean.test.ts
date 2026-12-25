import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

// The owner's ask (17/12/2026): "na parte da lição, na direita, na explicação, tem muitas coisas
// desnecessárias". During the lesson the page beside the board holds the move's comment, what to
// do now and the controls; no score of any kind shows, during the line or at its end, and the line, the engine's verdict, the notation, a game
// from here and the cards wait folded under "Ver mais". The prints and the element-by-element
// list are in docs/estudio/prototipos/licao-enxuta/; this locks the pieces that make it so.

const SRC = fileURLToPath(new URL('../..', import.meta.url))
const read = (path: string) => readFileSync(`${SRC}/${path}`, 'utf8')

// What is drawn only while "Ver mais" is open: most of it comes from a file of its own.
const fold = (source: string) => source.split('{more && More && (')[1]?.split('{margin}')[0].concat('{margin}') ?? ''

function leanViolations(along: string, more: string, page: string): string[] {
  const broken: string[] = []
  if (/<RunCounters\b/.test(along)) broken.push('the run counters (errors, hints) show during the line')
  if (/<KeyHint\b/.test(along)) broken.push('the keyboard hint takes a line under the buttons')
  if (/watchTitle|practiceTitle/.test(along)) broken.push('a stage label ("Veja a linha", "Agora de memória") heads the page')
  if (/ComboChip|xpEarned|dailyGoal|newAchievements|levelAfter/.test(along)) broken.push('a score (combo, XP, goal, level, achievement) shows in the lesson')
  const folded = fold(along).replace('<More', more)
  for (const [piece, name] of [
    ['<LineSoFar', 'the line'],
    ['<DiagramCaption', "the engine's verdict"],
    ['<NotationToggle', 'the notation switch'],
    ['<PlayFromHere', 'the game from here'],
    ['{margin}', 'the cards'],
  ] as const) {
    if (!folded.includes(piece) || along.replace(fold(along), '').includes(piece)) broken.push(`${name} is not folded under "Ver mais"`)
  }
  if (/titleParts\.moves/.test(page)) broken.push("the lesson's moves are repeated under its name")
  if (/reader\.lessonNumber/.test(page)) broken.push('the lesson number heads the page')
  return broken
}

describe('the checker (golden case)', () => {
  it('flags the panel the owner found too busy', () => {
    const along = `
      <p>{stage}{moveOf}{!watching && <RunCounters />}{!watching && <ComboChip className="ml-2" />}</p>
      <DiagramCaption variant="panel" /><Words /><LineSoFar />{watching && <PlayFromHere />}{margin}
      <div>{skip}<KeyHint /></div>
      const stage = watching ? t.chess.coach.watchTitle : t.chess.coach.practiceTitle`
    const page = `{titleParts.moves && <p>{titleParts.moves}</p>}{format(t.lesson.reader.lessonNumber, { number })}`
    expect(leanViolations(along, '', page)).toHaveLength(11)
  })
})

describe('the lesson page beside the board', () => {
  it('keeps the move, its sentence and the controls, and folds the rest', () => {
    expect(leanViolations(read('components/chess/PlayAlong.tsx'), read('components/chess/PlayAlongMore.tsx'), read('app/(app)/lessons/[lessonId]/page.tsx'))).toEqual([])
  })
})
