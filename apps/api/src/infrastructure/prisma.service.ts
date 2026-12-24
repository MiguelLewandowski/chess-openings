import { Injectable, type OnApplicationShutdown, type OnModuleInit } from '@nestjs/common'
import { PrismaClient } from '@prisma/client'

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnApplicationShutdown {
  async onModuleInit() {
    await this.$connect()
  }

  // This hook and not onModuleDestroy: it runs after the server closed, so the requests still being
  // answered keep their connection.
  async onApplicationShutdown() {
    await this.$disconnect()
  }
}
