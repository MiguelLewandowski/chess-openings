// Writes every tutorial to content/ (content/primeiros-passos.pgn, content/fundamentos.pgn).
// Check it with `tutorial:check` and import each file with:
//   pnpm lessons:import content/fundamentos.pgn --tutorial
// One file per call; never re-import primeiros-passos.pgn: re-importing a course replaces its
// lessons and wipes the students' progress on them, and two files in one call become one course.
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { TUTORIALS } from './catalog'
import { tutorialToPgn } from './pgn'

for (const { file, content } of TUTORIALS) {
  const target = fileURLToPath(new URL(`../../../../content/${file}`, import.meta.url))
  writeFileSync(target, tutorialToPgn(content))
  console.log(`${content.lessons.length} lições → ${target}`)
}
