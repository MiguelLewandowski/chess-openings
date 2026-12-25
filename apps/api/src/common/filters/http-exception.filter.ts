import { DATABASE_PLACE } from '@chess-openings/domain'
import { ExceptionFilter, Catch, ArgumentsHost, HttpException, HttpStatus, Logger, ServiceUnavailableException } from '@nestjs/common'
import type { Request, Response } from 'express'
import type { ErrorInbox } from '../../modules/app-error/error-inbox'
import { trackerFor } from '../client-ip-throttler.guard'
import { isDatabaseOut } from '../database-out'
import { getClientIpSecret } from '../env'

interface RequestWithUser extends Request {
  user?: { userId?: string }
}

// The body parser refuses a request with its own error (not an HttpException): a body over the
// limit (413), an unknown charset or encoding (415). Without this those came out as 500.
function bodyParserStatus(exception: unknown): number | null {
  if (!(exception instanceof Error)) return null
  const { type, status } = exception as Error & { type?: unknown; status?: unknown }
  return typeof type === 'string' && typeof status === 'number' && status >= 400 && status < 500 ? status : null
}

// A database out of reach passes, so the answer is "come back in a moment" (503) and not "this is
// broken" (500).
const RETRY_AFTER_SECONDS = 5

function fromDatabase(exception: unknown): unknown {
  if (!isDatabaseOut(exception)) return exception
  return new ServiceUnavailableException(
    { code: 'DATABASE_UNAVAILABLE', message: 'The service is busy. Try again in a few seconds.', retryAfterSeconds: RETRY_AFTER_SECONDS },
    { cause: exception },
  )
}

/**
 * ValidationPipe puts the per-field messages in the response body and leaves `.message` as
 * the generic "Bad Request Exception". Reading only `.message` threw those away, so a user
 * typing a short password got "Bad Request Exception" instead of being told what was wrong.
 */
function extractMessage(exception: unknown): string | string[] {
  if (!(exception instanceof HttpException)) return bodyParserStatus(exception) ? (exception as Error).message : 'Internal server error'

  const response = exception.getResponse()
  if (typeof response === 'string') return response

  const detail = (response as { message?: unknown }).message
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail) && detail.every((item) => typeof item === 'string')) return detail

  return exception.message
}

// Errors the web must tell apart carry a stable `code` (e.g. COURSE_LOCKED, PLAYER_NOT_FOUND)
// that the web translates, and may carry the `course` it is about, how long to wait
// (`retryAfterSeconds`) or the ingestor's `pending` list. Those pass through; nothing else from
// the exception body does.
function extractDetails(exception: unknown): Record<string, unknown> {
  if (!(exception instanceof HttpException)) return {}
  const response = exception.getResponse()
  if (typeof response !== 'object' || response === null) return {}
  const { code, course, retryAfterSeconds, pending } = response as {
    code?: unknown
    course?: unknown
    retryAfterSeconds?: unknown
    pending?: unknown
  }
  return {
    ...(typeof code === 'string' && { code }),
    ...(typeof course === 'object' && course !== null && { course }),
    ...(typeof retryAfterSeconds === 'number' && { retryAfterSeconds }),
    ...(Array.isArray(pending) && { pending }),
  }
}

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name)

  constructor(private readonly inbox?: Pick<ErrorInbox, 'report'>) {}

  catch(thrown: unknown, host: ArgumentsHost) {
    const exception = fromDatabase(thrown)
    const ctx = host.switchToHttp()
    const response = ctx.getResponse<Response>()
    const request = ctx.getRequest<RequestWithUser>()

    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : (bodyParserStatus(exception) ?? HttpStatus.INTERNAL_SERVER_ERROR)

    const message = extractMessage(exception)

    // 5xx means the server broke and nobody would otherwise know: log it with enough
    // context to locate the request. 4xx is the client being told "no" and is not an
    // incident, so it stays out of the log to keep real failures visible.
    //
    // Deliberately never logged: the request body and the Authorization header — both
    // carry credentials that would then live in the deployment's log retention.
    if (status >= HttpStatus.INTERNAL_SERVER_ERROR) {
      const who = request.user?.userId ?? 'anonymous'
      const stack = thrown instanceof Error ? thrown.stack : String(thrown)
      this.logger.error(`${request.method} ${request.url} → ${status} (user: ${who})`, stack)
      this.keep(thrown, request)
    }

    const details = extractDetails(exception)
    if (typeof details.retryAfterSeconds === 'number') response.setHeader('Retry-After', details.retryAfterSeconds)

    response.status(status).json({
      statusCode: status,
      message,
      ...details,
      path: request.url,
      timestamp: new Date().toISOString(),
    })
  }

  // For the owner's list. A 503 the code answers on purpose (a chess site that is out, the health
  // check) is not a failure of ours; the database out of reach arrives here as Prisma's own error.
  private keep(thrown: unknown, request: RequestWithUser): void {
    if (!this.inbox || thrown instanceof ServiceUnavailableException) return
    const who = request.user?.userId ?? trackerFor(request, getClientIpSecret())
    if (isDatabaseOut(thrown)) {
      // One line for the whole outage: Prisma's words change with the query that met it.
      this.inbox.report({ origin: 'api', place: DATABASE_PLACE, kind: 'DatabaseOut', message: 'The database did not answer', who })
      return
    }
    const error = thrown instanceof Error ? thrown : new Error(String(thrown))
    const code = extractDetails(thrown).code
    // The route as its controller writes it, without the ids; absent when the failure came before it.
    const route = request.route as { path?: string } | undefined
    this.inbox.report({
      origin: 'api',
      place: `${request.method} ${route?.path ?? '?'}`,
      kind: error.name,
      message: typeof code === 'string' ? `${code}: ${error.message}` : error.message,
      stack: error.stack,
      who,
    })
  }
}
