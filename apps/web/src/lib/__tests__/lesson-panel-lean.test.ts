import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

// The owner's ask (17/12/2026): "na parte da lição, na direita, na explicação, tem muitas coisas
// desnecessárias". During the lesson the page beside the board holds the move's comment, what to
// do now and the controls; the combo shows only when it grows (beside "Certo!", see
// comboOnScreen), the XP only at the end, and the line, the engine's verdict, the notation, a game
// from here and the cards wait folded under "Ver mais". The prints and the element-by-element
// list are in docs/estudio/prototipos/licao-enxuta/; this locks the pieces that make it so.

const SRC = fileURLToPath(new URL('../..', import.meta.url))
const read = (path: string) => readFileSync(`${SRC}/${path}`, 'utf8')

// The source between `<details data-lesson-more` and its closing tag.
function fold(reader: string): string {
  const at = reader.indexOf('<details data-lesson-more')
  if (at < 0) return ''
  return reader.slice(at, reader.indexOf('</details>', at))
}

function leanViolations(reader: string, page: string): string[] {
  const broken: string[] = []
  if (/<RunCounters\b/.test(reader)) broken.push('the run counters (errors, hints) show during the practice')
  if (/<KeyHint\b/.test(reader)) broken.push('the keyboard hint takes a line under the buttons')
  if (/watchTitle|practiceTitle/.test(reader)) broken.push('a stage label ("Veja a linha", "Agora de memória") heads the page')
  if (!/<ComboChip combo=\{combo\}/.test(reader) || !/comboOnScreen\(/.test(reader)) broken.push('the combo is not tied to the right move that made it grow')
  const folded = fold(reader)
  for (const [piece, name] of [
    ['<LineText', 'the line'],
    ['<DiagramCaption', "the engine's verdict"],
    ['<NotationToggle', 'the notation switch'],
    ['<PlayFromHere', 'the game from here'],
    ['{margin}', 'the cards'],
  ] as const) {
    if (!folded.includes(piece)) broken.push(`${name} is not folded under "Ver mais"`)
  }
  if (/titleParts\.moves/.test(page)) broken.push("the lesson's moves are repeated under its name")
  if (/reader\.lessonNumber/.test(page)) broken.push('the lesson number heads the page')
  return broken
}

describe('the checker (golden case)', () => {
  it('flags the panel the owner found too busy', () => {
    const reader = `
      <p>{stage}{moveOf}{!watching && <RunCounters />}{!watching && <ComboChip className="ml-2" />}</p>
      <DiagramCaption variant="panel" /><Words /><LineText />{watching && <PlayFromHere />}{margin}
      <div>{skip}<KeyHint /></div>
      const stage = watching ? t.chess.coach.watchTitle : t.chess.coach.practiceTitle`
    const page = `{titleParts.moves && <p>{titleParts.moves}</p>}{format(t.lesson.reader.lessonNumber, { number })}`
    expect(leanViolations(reader, page)).toHaveLength(11)
  })
})

describe('the lesson page beside the board', () => {
  it('keeps the comment, what to do and the controls, and folds the rest', () => {
    expect(leanViolations(read('components/chess/LessonReader.tsx'), read('app/(app)/lessons/[lessonId]/page.tsx'))).toEqual([])
  })
})
