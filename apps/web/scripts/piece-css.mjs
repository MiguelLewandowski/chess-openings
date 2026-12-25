// Writes src/components/chess/board/pieces.css from the twelve drawings of public/pieces: inside the
// stylesheet the pieces arrive with the page, instead of twelve requests after it. Run it by hand
// after changing a drawing: node scripts/piece-css.mjs. A test fails when the two differ.
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const web = join(dirname(fileURLToPath(import.meta.url)), '..')
export const PIECE_CSS = join(web, 'src', 'components', 'chess', 'board', 'pieces.css')
const NAMES = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' }

const asUrl = (svg) =>
  svg
    .replace(/<\?xml[\s\S]*?\?>|<!DOCTYPE[\s\S]*?>/g, '')
    .replace(/\s+/g, ' ')
    .replace(/> </g, '><')
    .trim()
    .replaceAll('"', "'")
    .replace(/[%#<>]/g, encodeURIComponent)

export function pieceCss() {
  const rules = ['w', 'b'].flatMap((color) =>
    Object.entries(NAMES).map(([letter, name]) => {
      const svg = readFileSync(join(web, 'public', 'pieces', 'cburnett', `${color}${name}.svg`), 'utf8')
      return `[data-piece='${color}${letter}'] { background-image: url("data:image/svg+xml,${asUrl(svg)}"); }`
    }),
  )
  return `/* Written by scripts/piece-css.mjs. Drawings by Colin M. L. Burnett: licenses/chess-pieces. */\n[data-piece] { background: center / 100% 100% no-repeat; }\n${rules.join('\n')}\n`
}

if (process.argv[1] === fileURLToPath(import.meta.url)) writeFileSync(PIECE_CSS, pieceCss())
