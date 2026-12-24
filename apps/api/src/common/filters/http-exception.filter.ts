import { ExceptionFilter, Catch, ArgumentsHost, HttpException, HttpStatus, Logger, ServiceUnavailableException } from '@nestjs/common'
import { Prisma } from '@prisma/client'
import type { Request, Response } from 'express'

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

// The database is out of reach or has no connection to spare. It passes, so the answer is "come
// back in a moment" (503) and not "this is broken" (500): cannot connect, timed out, connection
// closed, too many connections, no free connection in the pool, no transaction started in time.
const DATABASE_BUSY_CODES = new Set(['P1001', 'P1002', 'P1008', 'P1017', 'P2024', 'P2028', 'P2037'])
const RETRY_AFTER_SECONDS = 5

function fromDatabase(exception: unknown): unknown {
  const busy =
    exception instanceof Prisma.PrismaClientInitializationError ||
    (exception instanceof Prisma.PrismaClientKnownRequestError && DATABASE_BUSY_CODES.has(exception.code))
  if (!busy) return exception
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
}
