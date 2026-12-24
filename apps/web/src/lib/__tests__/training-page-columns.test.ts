import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

// The page once had eight sections and as many buttons, and the owner reported a blank column
// beside the tallest one (17/12/2026). Now it is one puzzle, one button and a fold; this keeps the
// next drill from growing a second button on it, and every drill reachable from the fold.
const page = readFileSync(fileURLToPath(new URL('../../app/(app)/treino/page.tsx', import.meta.url)), 'utf8')
const fold = page.slice(page.indexOf('<details'), page.indexOf('</details>'))

describe('the training page', () => {
  it('has a single button', () => {
    expect(page.match(/buttonClasses\(/g)).toHaveLength(1)
    expect(fold).not.toContain('buttonClasses(')
  })

  it.each(['/treino/erros', '/treino/seguranca', '/treino/rapido', '/treino/coordenadas', 'modo=aberturas', 'modo=diario', 'modo=tema'])('leads to %s from the fold', (address) => {
    expect(fold).toContain(address)
  })
})
