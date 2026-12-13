import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common'
import { getClientIpSecret } from './env'
import { CLIENT_IP_SECRET_HEADER, sameSecret } from './client-ip-throttler.guard'

/** Lets through only our own web server: it proves itself with the secret it shares with the API. */
@Injectable()
export class WebServerGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<{ headers: Record<string, string | string[] | undefined> }>()
    const given = req.headers[CLIENT_IP_SECRET_HEADER]
    if (typeof given === 'string' && sameSecret(given, getClientIpSecret())) return true
    throw new ForbiddenException()
  }
}
