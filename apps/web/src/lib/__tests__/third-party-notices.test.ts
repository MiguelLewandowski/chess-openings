import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { notices } from '../../../scripts/third-party-notices.mjs'

const root = join(__dirname, '..', '..', '..')

describe('the copyright notices served at /licencas/avisos.txt', () => {
  const text: string = notices()
  const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { dependencies: Record<string, string>; scripts: Record<string, string> }

  it('names every library the site is built with, and none of our own packages', () => {
    for (const name of Object.keys(manifest.dependencies)) {
      if (name.startsWith('@chess-openings/')) expect(text).not.toContain(name)
      else expect(text, name).toMatch(new RegExp(`^${name.replace(/[/.]/g, '\\$&')} \\d`, 'm'))
    }
  })

  it.each([
    ['chess.js (BSD)', 'Jeff Hlywa'],
    ['React', 'Meta Platforms'],
    ['Zustand', 'Paul Henschel'],
    ['jose', 'Filip Skokan'],
    ['ONNX Runtime', 'onnxruntime-web 1.23.0 (MIT)'],
    ['what is compiled into ONNX Runtime', 'Eigen'],
    ['scheduler inside Next', 'scheduler (inside Next.js)'],
    ['the chess pieces', 'Copyright (c) Colin M. L. Burnett'],
    ['EB Garamond', 'The EB Garamond Project Authors'],
  ])('carries the notice of %s', (_, notice) => {
    expect(text).toContain(notice)
  })

  it('is written by the build', () => {
    expect(manifest.scripts.build).toContain('third-party-notices.mjs')
  })
})
