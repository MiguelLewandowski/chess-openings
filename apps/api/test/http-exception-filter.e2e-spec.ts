import { BadRequestException, NotFoundException, ServiceUnavailableException, type ArgumentsHost } from '@nestjs/common'
import { HttpExceptionFilter } from '../src/common/filters/http-exception.filter'

// Runs the filter on a fake HTTP context and returns the JSON body it would send.
function bodyFor(exception: unknown): Record<string, unknown> {
  let sent: Record<string, unknown> = {}
  const response = {
    status: () => response,
    json: (body: Record<string, unknown>) => {
      sent = body
      return response
    },
  }
  const host = {
    switchToHttp: () => ({ getResponse: () => response, getRequest: () => ({ method: 'GET', url: '/api/x' }) }),
  } as unknown as ArgumentsHost
  new HttpExceptionFilter().catch(exception, host)
  return sent
}

describe('HttpExceptionFilter', () => {
  it('keeps the extra fields of the exception body: a stable code and its details', () => {
    const body = bodyFor(new NotFoundException({ code: 'PLAYER_NOT_FOUND', message: 'Player not found.' }))

    expect(body).toMatchObject({ statusCode: 404, code: 'PLAYER_NOT_FOUND', message: 'Player not found.', path: '/api/x' })
  })

  it('keeps how long to wait before trying again', () => {
    const body = bodyFor(new ServiceUnavailableException({ code: 'SOURCE_UNAVAILABLE', message: 'Slow.', retryAfterSeconds: 120 }))

    expect(body).toMatchObject({ statusCode: 503, code: 'SOURCE_UNAVAILABLE', retryAfterSeconds: 120 })
  })

  it('leaves out any other field of the exception body', () => {
    expect(bodyFor(new BadRequestException({ message: 'x', secret: 'do not send' }))).not.toHaveProperty('secret')
  })

  it("keeps the ingestor's pending list", () => {
    const body = bodyFor(new BadRequestException({ message: 'Not reviewed.', pending: ['Chapter 1'] }))

    expect(body).toMatchObject({ statusCode: 400, message: 'Not reviewed.', pending: ['Chapter 1'] })
  })

  it("does not leak Nest's own error label nor let the body overwrite the status", () => {
    const body = bodyFor(new BadRequestException({ message: 'x', statusCode: 200, error: 'Bad Request' }))

    expect(body.statusCode).toBe(400)
    expect(body).not.toHaveProperty('error')
  })

  it('a plain string exception stays a plain message', () => {
    expect(bodyFor(new NotFoundException('Gone.'))).toMatchObject({ statusCode: 404, message: 'Gone.' })
  })
})
