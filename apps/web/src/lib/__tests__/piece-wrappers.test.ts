import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// A piece is only an attribute: without the stylesheet that draws it the board is empty, and
// nothing else fails. Every file that writes one brings pieces.css along.
const SRC = join(__dirname, '../..')

const files = readdirSync(join(SRC, 'components'), { recursive: true, encoding: 'utf8' })
  .filter((file) => file.endsWith('.tsx'))
  .map((file) => ({ file: file.replaceAll('\\', '/'), source: readFileSync(join(SRC, 'components', file), 'utf8') }))
  .filter(({ source }) => /data-piece=|miniBoardPiecesHtml\(/.test(source))

describe('the components that draw a piece', () => {
  it('are found', () => {
    expect(files.map(({ file }) => file).sort()).toEqual(['chess/MiniBoard.tsx', 'chess/PlayAlong.tsx', 'chess/board/ChessBoard.tsx', 'safety/SafetyBoard.tsx'])
  })

  it.each(files)('$file brings the drawings of the pieces', ({ source }) => {
    expect(source).toMatch(/import '[^']*pieces\.css'/)
  })
})
