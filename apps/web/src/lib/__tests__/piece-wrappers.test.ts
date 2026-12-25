import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// A chessground <piece> outside chessground's own board has no size until globals.css gives it one:
// renaming the rule and not the component leaves an empty board, and nothing else fails.
const SRC = join(__dirname, '../..')
const css = readFileSync(join(SRC, 'app/globals.css'), 'utf8')

const wrappers = readdirSync(join(SRC, 'components'), { recursive: true, encoding: 'utf8' })
  .filter((file) => file.endsWith('.tsx'))
  .flatMap((file) => [...readFileSync(join(SRC, 'components', file), 'utf8').matchAll(/"cg-wrap ([\w-]+)"/g)].map((match) => ({ file, name: match[1] })))

describe('pieces drawn outside the interactive board', () => {
  it('finds them', () => {
    expect(wrappers.map((wrapper) => wrapper.name).sort()).toEqual(['mini-pieces', 'square-piece'])
  })

  it.each(wrappers)('$name, in $file, has a size in globals.css', ({ name }) => {
    expect(css).toMatch(new RegExp(`\\.${name} piece \\{[^}]*width: 100%`))
  })
})
