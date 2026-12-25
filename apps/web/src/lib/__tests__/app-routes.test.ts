import { readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { APP_ROUTES, routeOf, routeOfFile } from '../app-routes'

const APP = fileURLToPath(new URL('../../app', import.meta.url))

describe('APP_ROUTES', () => {
  it('has every page of src/app, and only them', () => {
    const pages = readdirSync(APP, { recursive: true, encoding: 'utf8' })
      .map((file) => `/${file.replaceAll('\\', '/')}`)
      .filter((file) => file.endsWith('/page.tsx') && !file.includes('/_'))
      .map((file) => routeOfFile(file.replace('.tsx', '')))
    expect([...APP_ROUTES].sort()).toEqual(pages.sort())
  })
})

describe('routeOf', () => {
  it.each([
    ['/', '/'],
    ['/en', '/'],
    ['/lessons/cmj3x8q0f0001l508abcd1234', '/lessons/[lessonId]'],
    ['/es/lessons/abc/', '/lessons/[lessonId]'],
    ['/diagnostico/lichess/ana', '/diagnostico/[plataforma]/[usuario]'],
    ['/resgatar', '/resgatar/[[...codigo]]'],
    ['/resgatar/ABCD-1234', '/resgatar/[[...codigo]]'],
    ['/admin/cursos/relatorio', '/admin/cursos/relatorio'],
    ['/ana@example.com', '?'],
    ['', '/'],
  ])('%s is %s', (address, route) => {
    expect(routeOf(address)).toBe(route)
  })
})

describe('routeOfFile', () => {
  it.each([
    ['/app/(app)/lessons/[lessonId]/page', '/lessons/[lessonId]'],
    ['/(app)/play/abertura/[slug]/route', '/play/abertura/[slug]'],
    ['/quiz/(perguntas)', '/quiz'],
    ['/app/page', '/'],
    ['/', '/'],
  ])('%s is %s', (file, route) => {
    expect(routeOfFile(file)).toBe(route)
  })
})
