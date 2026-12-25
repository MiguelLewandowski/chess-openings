import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsEmail, IsIn, IsOptional, IsString, Matches, MaxLength } from 'class-validator'
import { NOTICE_PLATFORMS, SALES_PLATFORMS, type NoticePlatform, type SaleStatus, type SalesPlatform } from '@chess-openings/domain'
import { NormalizedEmail } from '../../../common/normalized-email.decorator'
import { SaleTallyDto } from '../../course/dto/course-report.dto'

const NO_SPACE = /^\S+$/

export class ProductKeyDto {
  @ApiProperty({ enum: NOTICE_PLATFORMS }) @IsIn(NOTICE_PLATFORMS) platform: NoticePlatform
  @ApiProperty({ description: 'The number the platform knows the product by.' }) @IsString() @MaxLength(100) @Matches(NO_SPACE) productId: string
}

export class LinkProductDto extends ProductKeyDto {
  @ApiProperty({ example: 'defesa-siciliana' }) @IsString() @MaxLength(200) course: string
}

export class SendCodeDto {
  @ApiProperty({ enum: SALES_PLATFORMS }) @IsIn(SALES_PLATFORMS) platform: SalesPlatform
  @ApiProperty({ description: 'For a sale of the house, the course.' }) @IsString() @MaxLength(200) @Matches(NO_SPACE) productId: string
  @ApiProperty() @IsString() @MaxLength(100) orderId: string
  @ApiPropertyOptional({ description: 'Another address, for a buyer who typed theirs wrong.' }) @IsOptional() @NormalizedEmail() @IsEmail() email?: string
}

export class SaleDto {
  @ApiProperty({ enum: SALES_PLATFORMS }) platform: SalesPlatform
  @ApiProperty() orderId: string
  @ApiProperty() productId: string
  @ApiProperty({ enum: ['APPROVED', 'REVERSED'] }) status: SaleStatus
  @ApiProperty({ type: String, nullable: true, description: 'null: the product is not linked to a course.' }) course: string | null
  @ApiProperty({ type: String, nullable: true }) email: string | null
  @ApiProperty({ type: Date, nullable: true }) emailedAt: Date | null
  @ApiProperty({ type: String, nullable: true }) code: string | null
  @ApiProperty({ description: 'The buyer already opened the course.' }) redeemed: boolean
  @ApiProperty() createdAt: Date
}

export class PlatformStateDto {
  @ApiProperty({ enum: NOTICE_PLATFORMS }) platform: NoticePlatform
  @ApiProperty({ description: 'Its secret is set here, so its notices are taken.' }) ready: boolean
  @ApiProperty({ type: String, nullable: true, description: 'What to paste in the platform; null when the public address of the API is not known.' })
  noticeUrl: string | null
}

export class SalesMonthDto extends SaleTallyDto {
  @ApiProperty({ example: '2026-12' }) month: string
}

export class SalesDto {
  @ApiProperty({ description: 'Approved purchases of a product not linked to a course yet: nobody got a code.' }) waiting: number
  @ApiProperty({ type: SalesMonthDto, description: 'The current month, in Brasília, of every product.' }) month: SalesMonthDto
  @ApiProperty({ type: [PlatformStateDto] }) platforms: PlatformStateDto[]
  @ApiProperty({ type: [LinkProductDto] }) products: LinkProductDto[]
  @ApiProperty({ type: [SaleDto], description: 'The latest ones first.' }) sales: SaleDto[]
}
