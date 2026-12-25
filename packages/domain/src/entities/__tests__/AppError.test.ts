import { describe, expect, it } from 'vitest'
import { cleanErrorMessage, isNoise, ownFrames, readFailure, whatWasGoingOn, type RawFailure } from '../AppError'

const OUR_CHUNK = 'https://casaphilidor.com/_next/static/chunks/0a1b2c.js:1:2345'

const raw = (failure: Partial<RawFailure> = {}): RawFailure => ({
  origin: 'web',
  place: '/lessons/[lessonId]',
  kind: 'TypeError',
  message: "Cannot read properties of undefined (reading 'moves')",
  ...failure,
})
const browser = (failure: Partial<RawFailure> = {}) =>
  raw({ origin: 'browser', userAgent: 'Mozilla/5.0 (iPhone) Safari/605', stack: `TypeError: x\n    at f (${OUR_CHUNK})`, ...failure })
const print = (failure: Partial<RawFailure>) => readFailure(raw(failure)).fingerprint

describe('the fingerprint', () => {
  it('is one for the same failure with other ids, numbers and dates', () => {
    const say = (id: string, n: number, date: string) => `Lesson ${id} has 0 of ${n} moves since ${date}`
    expect(print({ message: say('cmj3x8q0f0001l508abcd1234', 12, '2026-12-24T22:15:03.120Z') })).toBe(
      print({ message: say('cmj9zz1k20007l508wxyz9876', 7, '2026-12-25T01:02:03.999Z') }),
    )
  })

  it('is one before and after a deploy that renames the files of the web', () => {
    expect(readFailure(browser()).fingerprint).toBe(readFailure(browser({ version: 'b2', stack: 'TypeError: x\n    at g (https://casaphilidor.com/_next/static/chunks/ffff.js:9:9)' })).fingerprint)
  })

  it('is another for another failure on the same route, and for the same one somewhere else', () => {
    const prints = [
      print({}),
      print({ message: "Cannot read properties of undefined (reading 'title')" }),
      print({ kind: 'TimeoutError', message: 'The operation was aborted due to timeout' }),
      print({ place: '/openings/[slug]' }),
      print({ message: 'Minified React error #418; visit https://react.dev/errors/418' }),
      print({ message: 'Minified React error #310; visit https://react.dev/errors/310' }),
      print({ message: 'API error 400: {}' }),
      print({ message: 'API error 404: {}' }),
    ]
    expect(new Set(prints).size).toBe(prints.length)
  })

  it('tells apart two places of the API that fail with the same words', () => {
    const at = (file: string, line: number) => raw({ origin: 'api', place: 'GET /api/progress/profile', stack: `TypeError: x\n    at Service.read (/repo/apps/api/dist/${file}.js:${line}:9)` })
    expect(readFailure(at('a.service', 10)).fingerprint).toBe(readFailure(at('a.service', 14)).fingerprint)
    expect(readFailure(at('a.service', 10)).fingerprint).not.toBe(readFailure(at('b.service', 10)).fingerprint)
  })
})

describe('what is kept of the message', () => {
  const secrets = ['ana@example.com', 'Ana Souza', '11987654321', '123.456.789-09', '189.4.12.200', '2804:14d:5c:1::9', 'cmj3x8q0f0001l508abcd1234', 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.abc-DEF_123', 'segredo99', 'db.internal']

  it.each([
    ['Unique constraint failed: Key (email)=(ana@example.com) already exists', 'Unique constraint failed: Key (email)=(…) already exists'],
    [`Unexpected token 'A', "Ana Souza"... is not valid JSON`, `Unexpected token '…', "…"... is not valid JSON`],
    ['No account for ana@example.com', 'No account for [e-mail]'],
    ['Call 11987654321 or 123.456.789-09 from 189.4.12.200 or 2804:14d:5c:1::9', 'Call [n] or [n] from [n] or [ip]'],
    ['Lesson cmj3x8q0f0001l508abcd1234 is gone', 'Lesson [id] is gone'],
    ['jwt eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.abc-DEF_123 expired', 'jwt [id] expired'],
    ['Refused: password=segredo99', 'Refused: password=[…]'],
    ['GET https://api.example.com/x?name=Ana failed', 'GET [link] failed'],
    ["Can't reach database server at `db.internal:5432`", "Can't reach database server at `…`"],
    ['API error 400: {"statusCode":400,"code":"BAD_MOVE","message":"Ana Souza"}', 'API error 400 BAD_MOVE'],
    ['He said "Ana Sou', 'He said "…"'],
    ["Cannot read properties of undefined (reading 'moves')", "Cannot read properties of undefined (reading 'moves')"],
    ['', ''],
  ])('%s', (message, kept) => {
    expect(cleanErrorMessage(message)).toBe(kept)
    for (const secret of secrets) expect(cleanErrorMessage(message)).not.toContain(secret)
  })

  it('leaves out the values Prisma prints between the call and the reason', () => {
    const message = '\nInvalid `prisma.user.create()` invocation:\n\n{\n  data: {\n    email: "ana@example.com",\n    name: Ana Souza\n  }\n}\n\nUnique constraint failed on the fields: (`email`)'
    expect(cleanErrorMessage(message)).toBe('Invalid `prisma.user.create()` invocation: Unique constraint failed on the fields: (`email`)')
  })

  it('is short', () => {
    expect(cleanErrorMessage('palavra '.repeat(500)).length).toBeLessThanOrEqual(200)
  })
})

describe('what is kept of the stack', () => {
  it('is our lines, without the folders of the machine', () => {
    const stack = [
      'Error: No account for ana@example.com',
      '    at Object.query (/repo/node_modules/@prisma/client/runtime/library.js:1:2)',
      '    at ProgressService.record (/repo/apps/api/dist/modules/progress/progress.service.js:120:15)',
      '    at async file:///C:/Users/ana/casa/packages/domain/dist/use-cases/A.js:3:4',
      '    at process.processTicksAndRejections (node:internal/process/task_queues:95:5)',
    ].join('\n')
    expect(ownFrames(stack)).toBe('at ProgressService.record (apps/api/dist/modules/progress/progress.service.js:120:15)\nat async packages/domain/dist/use-cases/A.js:3:4')
  })

  it('reads Safari and Firefox too, without the address of the page', () => {
    expect(ownFrames(`f@${OUR_CHUNK}?v=1`.replace('?v=1', ''))).toBe('f@/_next/static/chunks/0a1b2c.js:1:2345')
    expect(ownFrames(null)).toBeNull()
    expect(ownFrames('Error: only words')).toBeNull()
  })
})

describe('isNoise', () => {
  it.each<[string, RawFailure]>([
    ['an extension', browser({ stack: 'TypeError: x\n    at chrome-extension://abc/content.js:1:1' })],
    ['a script that is not ours', browser({ stack: 'TypeError: x\n    at window.webkit (https://casaphilidor.com/painel:3:1)' })],
    ['something thrown without a stack', browser({ stack: null })],
    ['Script error.', browser({ message: 'Script error.' })],
    ['ResizeObserver', browser({ message: 'ResizeObserver loop completed with undelivered notifications.' })],
    ['a robot', browser({ userAgent: 'Googlebot/2.1' })],
    ['no connection in Chrome', browser({ message: 'Failed to fetch' })],
    ['no connection in Safari', browser({ message: 'Load failed' })],
    ['someone who left the page', raw({ kind: 'AbortError', message: 'This operation was aborted' })],
    ['a connection the browser closed', raw({ kind: 'Error', message: 'aborted' })],
    ['a page of the previous deploy', raw({ message: 'Failed to find Server Action "x". This request might be from an older or newer deployment.' })],
    ['a redirect', raw({ message: 'NEXT_REDIRECT' })],
    ['what the API already keeps', raw({ message: 'API error 500: {}' })],
    ['a refusal', raw({ origin: 'action', message: 'API error 429: {}' })],
  ])('%s is', (_name, failure) => {
    expect(isNoise(failure)).toBe(true)
  })

  it.each<[string, RawFailure]>([
    ['our code in the browser', browser()],
    ['the chess engine', browser({ stack: 'RuntimeError: unreachable\n    at https://casaphilidor.com/stockfish/sf.js:1:1' })],
    ['the server without an answer from the API', raw({ kind: 'TimeoutError', message: 'The operation was aborted due to timeout' })],
    ['the API out of reach', raw({ message: 'fetch failed (ECONNREFUSED)' })],
    ['a request the API did not understand', raw({ origin: 'action', message: 'API error 400: {}' })],
    ['any 500 of the API', raw({ origin: 'api', kind: 'Error', message: 'boom' })],
  ])('%s is not', (_name, failure) => {
    expect(isNoise(failure)).toBe(false)
  })
})

describe('whatWasGoingOn', () => {
  it.each([
    ['/lessons/[lessonId]', 'estudando uma lição'],
    ['POST /api/progress/:exerciseId', 'estudando uma lição'],
    ['registerAction', 'criando a conta'],
    ['POST /api/sale-notices/hotmart', 'comprando um curso'],
    ['/admin/cursos', 'usando a administração do site'],
    ['/', 'abrindo a página inicial'],
    ['?', 'usando o site'],
  ])('%s: %s', (place, doing) => {
    expect(whatWasGoingOn(place)).toBe(doing)
  })
})
