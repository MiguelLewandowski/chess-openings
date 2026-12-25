import { Injectable, NotFoundException, type CanActivate } from '@nestjs/common'
import { getAnthropicApiKey } from '../../common/env'

// Without the key the assistant does not exist, not even for who is signed out: 404 before the 401.
@Injectable()
export class AssistantKeyGuard implements CanActivate {
  canActivate(): boolean {
    if (!getAnthropicApiKey()) throw new NotFoundException('Not found.')
    return true
  }
}
