// Records the tablebase answers that solved.test.ts needs, so it runs offline and still judges real
// chess. Re-run after changing a case or how a line is followed:
//   pnpm --filter @chess-openings/lesson-author exec tsx src/__tests__/record-solved.ts
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { cache } from '../setup'
import { askOf } from '../reasons'
import { solvedAnswer } from '../solved'
import { fromLichessAnswer, LichessTablebase, type LichessTablebaseAnswer, type Tablebase } from '../sources/tablebase'
import { CASES } from './solved-cases'

const live = new LichessTablebase(cache)
const recorded: Record<string, LichessTablebaseAnswer> = {}
const recorder: Tablebase = {
  name: 'gravador',
  async probe(fen) {
    await live.probe(fen)
    const answer = await cache.get<LichessTablebaseAnswer>('tablebase', fen)
    if (!answer) return null
    const { category, dtz, dtm, moves } = answer
    recorded[fen] = { category, dtz, dtm, moves: moves.map((m) => ({ uci: m.uci, san: m.san, category: m.category, dtz: m.dtz, dtm: m.dtm })) }
    return fromLichessAnswer(recorded[fen])
  },
}
for (const { fen, san, prompt = '' } of CASES) await solvedAnswer(fen, san, recorder, { ask: askOf(prompt, san) })
const lines = Object.entries(recorded).map(([fen, answer]) => `${JSON.stringify(fen)}: ${JSON.stringify(answer)}`)
const target = fileURLToPath(new URL('./fixtures/solved.json', import.meta.url))
writeFileSync(target, `{\n${lines.join(',\n')}\n}\n`)
console.log(`${lines.length} posições → ${target}`)
