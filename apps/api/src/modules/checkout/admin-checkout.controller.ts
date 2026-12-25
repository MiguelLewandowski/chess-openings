import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, UseGuards } from '@nestjs/common'
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { Roles } from '../auth/roles.decorator'
import { RolesGuard } from '../auth/roles.guard'
import { AdminCheckoutService } from './admin-checkout.service'
import { AdminCheckoutDto, CoursePriceDto, EditPriceDto, PresaleTallyDto, RetriedDto, TellBuyersDto } from './dto/admin-checkout.dto'

@ApiTags('admin: checkout')
@ApiBearerAuth()
@ApiResponse({ status: 403, description: 'Forbidden — ADMIN role required.' })
@Controller('admin/checkout')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class AdminCheckoutController {
  constructor(private readonly checkout: AdminCheckoutService) {}

  @Get()
  @ApiOperation({ summary: 'How the house is set up to charge, the presales and the money going back (ADMIN only)' })
  @ApiResponse({ status: 200, type: AdminCheckoutDto })
  read() {
    return this.checkout.read()
  }

  @Get('prices')
  @ApiOperation({ summary: 'What the house charges for each course (ADMIN only)' })
  @ApiResponse({ status: 200, type: [CoursePriceDto] })
  prices() {
    return this.checkout.prices()
  }

  @Put('prices/:course')
  @ApiOperation({ summary: 'Set the price of a course (ADMIN only)', description: 'Replaces all of it: a field left out is cleared.' })
  @ApiResponse({ status: 200, type: CoursePriceDto })
  @ApiResponse({ status: 400, description: 'PRICE_INVALID, with `problem`.' })
  @ApiResponse({ status: 404, description: 'COURSE_NOT_FOUND.' })
  @ApiResponse({ status: 409, description: 'PRESALE_BEING_RETURNED. PRESALE_DELIVERY: buyers wait for the course, and clearing its day needs `delivered`.' })
  setPrice(@Param('course') course: string, @Body() dto: EditPriceDto) {
    return this.checkout.setPrice(course, dto)
  }

  @Delete('prices/:course')
  @HttpCode(204)
  @ApiOperation({ summary: 'Stop selling a course (ADMIN only)' })
  @ApiResponse({ status: 409, description: 'PRESALE_OWED: buyers wait for the course. PRESALE_BEING_RETURNED.' })
  async removePrice(@Param('course') course: string) {
    await this.checkout.setPrice(course, null)
  }

  @Post('presales/:course/call-off')
  @HttpCode(204)
  @ApiOperation({
    summary: 'The course will not be made: return every purchase of its presale (ADMIN only)',
    description: 'The money leaves one by one after the answer. Calling it again returns nothing twice.',
  })
  @ApiResponse({ status: 409, description: 'PRESALE_CHANGED: no longer the purchases and the total agreed to. NO_PRESALE. CHECKOUT_OFF: without the key no money can go back.' })
  callOff(@Param('course') course: string, @Body() agreed: PresaleTallyDto) {
    return this.checkout.callOff(course, agreed)
  }

  @Post('presales/:course/tell-buyers')
  @HttpCode(204)
  @ApiOperation({
    summary: 'The course arrived: e-mail whoever bought it in the presale (ADMIN only)',
    description: 'The e-mails leave one by one after the answer, once per purchase: calling it again only reaches who was not told.',
  })
  @ApiResponse({ status: 409, description: 'COURSE_NOT_READY: still being made, called off, a draft or without lessons.' })
  tellBuyers(@Param('course') course: string, @Body() { unsure }: TellBuyersDto) {
    return this.checkout.tellBuyers(course, unsure ?? false)
  }

  @Post('returns/retry')
  @HttpCode(200)
  @ApiOperation({ summary: 'Ask again for the money that did not leave (ADMIN only)' })
  @ApiResponse({ status: 200, type: RetriedDto })
  retry() {
    return this.checkout.retry()
  }
}
