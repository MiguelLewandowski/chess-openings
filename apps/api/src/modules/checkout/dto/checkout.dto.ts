import { ApiProperty } from '@nestjs/swagger'
import { IsIn, IsString, Matches, MaxLength } from 'class-validator'
import { LANGUAGES, type Language } from '@chess-openings/domain'

export class OpenCheckoutDto {
  @ApiProperty({ example: 'defesa-siciliana' }) @IsString() @MaxLength(200) course: string
  @ApiProperty({ example: 'US', description: 'The country the buyer lives in (ISO 3166, two letters).' }) @Matches(/^[A-Z]{2}$/) country: string
  @ApiProperty({ enum: LANGUAGES, description: 'The language of the page to pay on and of the e-mails about the money.' }) @IsIn(LANGUAGES) language: Language
}

export class CheckoutPageDto {
  @ApiProperty({ description: "The payment company's page." }) url: string
}

export class CheckoutReturnDto {
  @ApiProperty({ description: 'The number the payment company puts in the address the buyer comes back to.' }) @IsString() @Matches(/^cs_\w{10,250}$/) checkoutId: string
}

const OUTCOMES = ['WAITING', 'OPENED', 'CODE', 'RETURNED'] as const

export class CheckoutOutcomeDto {
  @ApiProperty({ enum: OUTCOMES, description: 'WAITING: the bank has not answered. OPENED: in the account that paid. CODE: paid without an account, the code opens it. RETURNED: the money goes back.' })
  status: (typeof OUTCOMES)[number]
  @ApiProperty({ type: String, nullable: true }) course: string | null
  @ApiProperty({ type: String, nullable: true, description: 'Only with CODE.' }) code: string | null
  @ApiProperty({ type: String, nullable: true, enum: ['COUNTRY', 'REPEATED', 'PRESALE', 'BY_HAND', 'DISPUTED'], description: 'Only with RETURNED.' })
  reason: string | null
}
