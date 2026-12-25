import { Controller, HttpCode, Post, Req, type RawBodyRequest } from '@nestjs/common'
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger'
import { Throttle } from '@nestjs/throttler'
import type { NoticePlatform } from '@chess-openings/domain'
import type { Request } from 'express'
import { SaleService } from './sale.service'

// Called by the sales platforms, not by the web. No login: each notice proves itself with the
// platform's secret, checked over the body as it arrived.
@ApiTags('sale notices')
@ApiResponse({ status: 200, description: 'Taken, or about something else. The same notice may come again.' })
@ApiResponse({ status: 401, description: 'The signature does not match.' })
@ApiResponse({ status: 404, description: 'This platform is not set up here.' })
@ApiResponse({ status: 422, description: 'NOTICE_UNREADABLE: a needed field is missing.' })
@Controller('sale-notices')
// The day of a launch, every sale comes from the platform's few addresses.
@Throttle({ default: { ttl: 60_000, limit: 600 } })
export class SaleNoticeController {
  constructor(private readonly sales: SaleService) {}

  @Post('hotmart')
  @HttpCode(200)
  @ApiOperation({ summary: 'Take a Hotmart purchase notice (webhook 2.0.0)' })
  hotmart(@Req() req: RawBodyRequest<Request>) {
    return this.receive('HOTMART', req)
  }

  @Post('kiwify')
  @HttpCode(200)
  @ApiOperation({ summary: 'Take a Kiwify order notice' })
  kiwify(@Req() req: RawBodyRequest<Request>) {
    return this.receive('KIWIFY', req)
  }

  private async receive(platform: NoticePlatform, req: RawBodyRequest<Request>) {
    await this.sales.receive(platform, { body: req.rawBody ?? Buffer.alloc(0), headers: req.headers, query: req.query })
    return { received: true }
  }
}
