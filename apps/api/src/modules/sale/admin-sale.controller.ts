import { Body, Controller, Delete, Get, HttpCode, Post, Put, Query, UseGuards } from '@nestjs/common'
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { Roles } from '../auth/roles.decorator'
import { RolesGuard } from '../auth/roles.guard'
import { LinkProductDto, ProductKeyDto, SalesDto, SendCodeDto } from './dto/sale.dto'
import { SaleService } from './sale.service'

@ApiTags('admin: sales')
@ApiBearerAuth()
@ApiResponse({ status: 403, description: 'Forbidden — ADMIN role required.' })
@Controller('admin/sales')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class AdminSaleController {
  constructor(private readonly sales: SaleService) {}

  @Get()
  @ApiOperation({ summary: 'The latest sales, the linked products and which platforms are set up (ADMIN only)' })
  @ApiResponse({ status: 200, type: SalesDto })
  list() {
    return this.sales.list()
  }

  @Put('products')
  @ApiOperation({ summary: 'Say which course a product opens (ADMIN only)', description: 'Approved sales of it that were waiting get their code.' })
  @ApiResponse({ status: 200, description: 'How many waiting sales got a code.' })
  @ApiResponse({ status: 404, description: 'COURSE_NOT_FOUND.' })
  link(@Body() dto: LinkProductDto) {
    return this.sales.linkProduct(dto)
  }

  @Delete('products')
  @HttpCode(204)
  @ApiOperation({ summary: 'Unlink a product; sales already delivered stay (ADMIN only)' })
  unlink(@Query() query: ProductKeyDto) {
    return this.sales.unlinkProduct(query)
  }

  @Post('send-code')
  @HttpCode(204)
  @ApiOperation({ summary: "E-mail a sale's code again, maybe to another address (ADMIN only)" })
  @ApiResponse({ status: 404, description: 'SALE_NOT_FOUND.' })
  @ApiResponse({ status: 409, description: 'SALE_NOT_DELIVERABLE (reversed, without a code or an e-mail) or MAIL_NOT_SENT.' })
  sendCode(@Body() dto: SendCodeDto) {
    return this.sales.sendCode(dto)
  }
}
