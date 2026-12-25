import { Body, Controller, HttpCode, Post, Req, Request, UseGuards, type RawBodyRequest } from '@nestjs/common'
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger'
import { Throttle } from '@nestjs/throttler'
import type { Request as HttpRequest } from 'express'
import { OptionalJwtAuthGuard } from '../auth/optional-jwt-auth.guard'
import { CheckoutService, type Buyer } from './checkout.service'
import { CheckoutOutcomeDto, CheckoutPageDto, CheckoutReturnDto, OpenCheckoutDto } from './dto/checkout.dto'

@ApiTags('checkout')
@Controller()
export class CheckoutController {
  constructor(private readonly checkout: CheckoutService) {}

  @Post('checkout')
  @HttpCode(200)
  @UseGuards(OptionalJwtAuthGuard)
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @ApiOperation({ summary: 'Open the page to pay for a course', description: 'Login optional: without an account the purchase becomes a code. The price is the one of the house.' })
  @ApiResponse({ status: 200, type: CheckoutPageDto })
  @ApiResponse({ status: 403, description: 'COUNTRY_CLOSED, or CARD_NOT_SERVED: cards of that country cannot pay in this currency.' })
  @ApiResponse({ status: 404, description: 'COURSE_NOT_FOR_SALE.' })
  @ApiResponse({ status: 409, description: 'COURSE_ALREADY_OWNED.' })
  @ApiResponse({ status: 503, description: 'CHECKOUT_UNAVAILABLE: the payment company did not answer.' })
  open(@Body() dto: OpenCheckoutDto, @Request() req: { user: Buyer | null }) {
    return this.checkout.open(dto, req.user)
  }

  // The buyer's way back does the same as the notice, so the course opens even if the notice is late.
  @Post('checkout/return')
  @HttpCode(200)
  @Throttle({ default: { ttl: 60_000, limit: 30 } })
  @ApiOperation({ summary: 'What became of a purchase, for whoever comes back from paying' })
  @ApiResponse({ status: 200, type: CheckoutOutcomeDto })
  @ApiResponse({ status: 404, description: 'CHECKOUT_NOT_FOUND.' })
  comeBack(@Body() dto: CheckoutReturnDto) {
    return this.checkout.comeBack(dto.checkoutId)
  }

  // Called by Stripe, not by the web: the notice proves itself with the signature over its body.
  @Post('sale-notices/stripe')
  @HttpCode(200)
  @Throttle({ default: { ttl: 60_000, limit: 600 } })
  @ApiOperation({ summary: 'Take a Stripe notice (webhook)' })
  @ApiResponse({ status: 200, description: 'Taken, or about something else. The same notice may come again.' })
  @ApiResponse({ status: 401, description: 'The signature does not match.' })
  @ApiResponse({ status: 404, description: 'Stripe is not set up here.' })
  async notice(@Req() req: RawBodyRequest<HttpRequest>) {
    await this.checkout.takeNotice({ body: req.rawBody ?? Buffer.alloc(0), headers: req.headers, query: req.query })
    return { received: true }
  }
}
