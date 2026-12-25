import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { installed, notices } from '../../../scripts/third-party-notices.mjs'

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

  // The code of the site is not free software: a library under these licences, even one that came in
  // through another, would ask for all of it to be. Stockfish and Maia are files served whole from
  // public/, each with its own section at /licencas.
  it('has no library under a GPL licence among them', () => {
    // A choice, as in "(MIT OR GPL-3.0)", is fine while one of its sides is.
    const copyleft = ([, { license }]: [string, { license?: string }]) => !license || license.split(/ OR /i).every((one) => /GPL|GNU/i.test(one))
    expect([...(installed() as Map<string, { license?: string }>)].filter(copyleft).map(([name]) => name)).toEqual([])
  })

  it('is written by the build', () => {
    expect(manifest.scripts.build).toContain('third-party-notices.mjs')
  })
})
