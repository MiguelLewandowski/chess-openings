import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const APP = path.join(__dirname, '..', '..', 'app')

const handlers = readdirSync(APP, { recursive: true, encoding: 'utf8' }).filter((file) => /(^|[\\/])route\.tsx?$/.test(file))

// Behind the platform's proxy, request.url carries the internal host (0.0.0.0:3000): a redirect
// built from it sends the browser to a dead address. It works on every developer's machine, so only
// this test tells. `redirect()` and a relative Location keep the address the visitor is on.
describe('route handlers that redirect', () => {
  it('finds the handlers', () => {
    expect(handlers.length).toBeGreaterThan(3)
  })

  it.each(handlers)('%s sends no one to the internal host', (file) => {
    const source = readFileSync(path.join(APP, file), 'utf8')
    expect(source).not.toMatch(/(NextResponse|Response)\.redirect\(/)
  })
})
