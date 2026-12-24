import { Global, Module } from '@nestjs/common'
import { CatalogCache } from './catalog.cache'
import { PrismaService } from './prisma.service'

@Global()
@Module({
  providers: [PrismaService, { provide: CatalogCache, useFactory: () => new CatalogCache() }],
  exports: [PrismaService, CatalogCache],
})
export class PrismaModule {}
