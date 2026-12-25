import { ApiProperty, OmitType } from '@nestjs/swagger'
import { IsBoolean, IsInt, IsOptional, Matches, Min } from 'class-validator'

const DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/

export class EditPriceDto {
  @ApiProperty({ example: 1000, description: 'In cents of a dollar.' }) @IsInt() amount: number
  @ApiProperty({ type: Number, nullable: true, description: 'Lower price while the course is being made.' }) @IsOptional() @IsInt() presaleAmount?: number | null
  @ApiProperty({ type: String, nullable: true, example: '2027-01-31', description: 'Last day of the lower price.' }) @IsOptional() @Matches(DAY) presaleEndsOn?: string | null
  @ApiProperty({ type: String, nullable: true, example: '2027-03-15', description: 'The day the course is promised for; empty once it is ready.' }) @IsOptional() @Matches(DAY) arrivesOn?: string | null
  @ApiProperty({ required: false, description: 'Confirms, when the day is cleared, that whoever bought in the presale has the whole course.' }) @IsOptional() @IsBoolean() delivered?: boolean
}

export class PresaleTallyDto {
  @ApiProperty() @IsInt() @Min(0) count: number
  @ApiProperty({ description: 'In cents.' }) @IsInt() @Min(0) total: number
}

export class CoursePriceDto extends OmitType(EditPriceDto, ['delivered']) {
  @ApiProperty({ example: 'defesa-siciliana' }) course: string
  @ApiProperty({ example: 'USD' }) currency: string
  @ApiProperty({ type: Date, nullable: true }) calledOffAt: Date | null
}

export class TellBuyersDto {
  @ApiProperty({ required: false, description: 'Also the ones that may have got the e-mail already.' }) @IsOptional() @IsBoolean() unsure?: boolean
}

export class ArrivalDto {
  @ApiProperty({ description: 'Published, with lessons, and no longer being made.' }) ready: boolean
  @ApiProperty() toTell: number
  @ApiProperty({ description: 'Asked for, and leaving.' }) sending: number
  @ApiProperty({ description: 'Did not leave; tried again by itself for a while.' }) failed: number
  @ApiProperty({ description: 'May have left or not; only sent again when asked to.' }) unsure: number
  @ApiProperty() told: number
}

export class PresaleDto {
  @ApiProperty() course: string
  @ApiProperty() currency: string
  @ApiProperty({ type: String, nullable: true }) arrivesOn: string | null
  @ApiProperty({ type: Date, nullable: true }) calledOffAt: Date | null
  @ApiProperty({ type: ArrivalDto, nullable: true, description: 'The notice that the course arrived; null while it is promised, or called off.' }) arrival: ArrivalDto | null
  @ApiProperty({ type: PresaleTallyDto, description: 'The purchases that wait for the course.' }) waiting: PresaleTallyDto
  @ApiProperty({ type: PresaleTallyDto, description: 'Called off, and the money is back.' }) returned: PresaleTallyDto
  @ApiProperty({ type: PresaleTallyDto, description: 'Called off, and the money has not left yet.' }) notReturned: PresaleTallyDto
}

export class MoneyBackDto {
  @ApiProperty() paymentId: string
  @ApiProperty() course: string
  @ApiProperty({ description: 'In cents.' }) amount: number
  @ApiProperty() currency: string
  @ApiProperty({ type: Date }) paidAt: Date
  @ApiProperty() disputed: boolean
  @ApiProperty({ type: String, nullable: true, enum: ['COUNTRY', 'REPEATED', 'PRESALE', 'BY_HAND'] }) returnReason: string | null
  @ApiProperty({ type: String, nullable: true, enum: ['ASKED', 'PENDING', 'DONE', 'FAILED'] }) returnState: string | null
  @ApiProperty({ type: String, nullable: true, description: "The payment company's word for what holds it." }) returnProblem: string | null
}

const MODES = ['OFF', 'TEST', 'LIVE'] as const

export class AdminCheckoutDto {
  @ApiProperty({ enum: MODES, description: 'TEST: only administrators can buy on the public site.' }) mode: (typeof MODES)[number]
  @ApiProperty({ description: 'The secret of the notices is set.' }) noticesReady: boolean
  @ApiProperty({ type: String, nullable: true, description: 'The address to give the payment company.' }) noticeUrl: string | null
  @ApiProperty({ type: [PresaleDto] }) presales: PresaleDto[]
  @ApiProperty({ description: 'Returns whose money has not left.' }) unfinished: number
  @ApiProperty({ type: [MoneyBackDto], description: 'Returns and disputes, those that did not leave first.' }) returns: MoneyBackDto[]
}

export class RetriedDto {
  @ApiProperty() retried: number
}
