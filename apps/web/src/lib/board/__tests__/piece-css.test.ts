import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { PIECE_CSS, pieceCss } from '../../../../scripts/piece-css.mjs'

it('the pieces of the stylesheet are the drawings of public/pieces (node scripts/piece-css.mjs writes them)', () => {
  expect(readFileSync(PIECE_CSS, 'utf8').replace(/\r\n/g, '\n')).toBe(pieceCss().replace(/\r\n/g, '\n'))
})
