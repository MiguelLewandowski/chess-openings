import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// Every screen with a board that sounds has the speaker button on it, with a finger's 40 px (as
// on the game against the bot). The training screens played sounds with no way to turn them off
// there, and the lesson's button was 28 px, far under the comment on a phone.

const read = (path: string) => readFileSync(join(__dirname, '../..', path), 'utf8')

describe('the sound switch', () => {
  it.each([
    ['the lesson, above the board on a phone', 'app/(app)/lessons/[lessonId]/page.tsx'],
    ['the lesson, beside the board', 'components/chess/LessonReader.tsx'],
    ['the game', 'components/chess/SparringBoard.tsx'],
  ])('is on %s', (_name, file) => {
    expect(read(file).match(/<SoundToggle\b/g)).toHaveLength(1)
  })

  it.each([
    ['the puzzles', 'jogar'],
    ['the quick puzzles', 'rapido'],
    ['the mistakes', 'erros/jogar'],
  ])('is on %s, through the drills\u2019 page', (_name, folder) => {
    expect(read(`app/(app)/treino/${folder}/page.tsx`)).toMatch(/<DrillPage\b.* sound>/)
    expect(read('components/drill/DrillPage.tsx').match(/<SoundToggle\b/g)).toHaveLength(1)
  })

  it('is 40 px wide and tall, and no screen makes it smaller', () => {
    expect(read('components/habit/SoundToggle.tsx')).toMatch(/\bh-10 w-10\b/)
    for (const file of ['app/(app)/lessons/[lessonId]/page.tsx', 'components/chess/LessonReader.tsx']) {
      expect(read(file)).not.toMatch(/<SoundToggle className="[^"]*\b[hw]-\d/)
    }
  })
})
