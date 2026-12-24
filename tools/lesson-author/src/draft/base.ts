import { positionKey } from '@chess-openings/domain'
import { formatLine } from '../chess/notation'
import type { Color, LineNode } from '../chess/types'
import { readRepertoireText } from '../pgn/lines'

// Our moves in an approved repertoire, by position, so the draft keeps the chosen system. Two
// answers to one position are the author's to settle: the draft cannot guess which one to keep.
export function readBase(text: string, student: Color): Map<string, string> {
  const base = new Map<string, { san: string; line: string }>()
  const visit = (nodes: LineNode[], before: LineNode[]) => {
    for (const node of nodes) {
      const line = [...before, node]
      if (node.color === student) {
        const key = positionKey(node.fenBefore)
        const written = formatLine(line[0].fenBefore, line.map((n) => n.san))
        const known = base.get(key)
        if (known && known.san !== node.san) {
          throw new Error(`o repertório base responde de dois jeitos à mesma posição (${key}):\n  ${known.line}\n  ${written}`)
        }
        if (!known) base.set(key, { san: node.san, line: written })
      }
      visit(node.children, line)
    }
  }
  for (const chapter of readRepertoireText(text).chapters) visit(chapter.roots, [])
  return new Map([...base].map(([key, { san }]) => [key, san]))
}
