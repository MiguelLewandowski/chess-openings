import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common'
import { setTimeout as sleep } from 'node:timers/promises'
import { RecordAppError, type ReportedFailure } from '@chess-openings/domain'
import { isDatabaseOut } from '../../common/database-out'
import { getAppVersion } from '../../common/env'
import { PrismaAppErrorRepository } from '../../infrastructure/repositories/prisma-app-error.repository'
import { DailyVisitorHasher } from '../../infrastructure/services/daily-visitor-hasher'

// What waits in memory. Past it a report is dropped: a storm of the same error is told by the first ones.
const MAX_WAITING = 200
const RETRY_MS = 30_000

// Takes a failure without making anyone wait, and writes one at a time behind the answers. It never
// throws and never reports itself: when the failure is the database, what waits is written once it is back.
@Injectable()
export class ErrorInbox implements OnModuleDestroy {
  private readonly logger = new Logger('AppErrors')
  private readonly recordError: RecordAppError
  private readonly waiting: ReportedFailure[] = []
  private writing: Promise<void> | null = null
  private readonly stopping = new AbortController()

  constructor(errors: PrismaAppErrorRepository, visitors: DailyVisitorHasher) {
    this.recordError = new RecordAppError(errors, visitors)
  }

  report(failure: Omit<ReportedFailure, 'at' | 'version'> & { version?: string | null }): void {
    if (this.waiting.length >= MAX_WAITING) return
    this.waiting.push({ version: getAppVersion(), ...failure, at: new Date() })
    this.writing ??= this.writeAll().finally(() => (this.writing = null))
  }

  onModuleDestroy(): void {
    this.stopping.abort()
  }

  // Everything reported so far is written, or was given up on.
  async settled(): Promise<void> {
    await this.writing
  }

  private async writeAll(): Promise<void> {
    let told = false
    while (this.waiting.length > 0 && !this.stopping.signal.aborted) {
      const [failure] = this.waiting
      try {
        await this.recordError.execute(failure)
        this.waiting.shift()
        told = false
      } catch (error) {
        const wait = isDatabaseOut(error)
        // Once per silence of the database, not once per try.
        if (!told) this.logger.error(`An error was not kept${wait ? ' yet' : ''}: ${error instanceof Error ? error.name : 'unknown'}`)
        told = wait
        // Neither holds a process that is being stopped nor writes after it: the abort ends the wait.
        if (wait) await sleep(RETRY_MS, undefined, { ref: false, signal: this.stopping.signal }).catch(() => {})
        else this.waiting.shift()
      }
    }
  }
}
