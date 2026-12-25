import type { NoticePlatform, SaleNotice } from '../entities/CourseSale'
import type { UnreadableNotice } from '../entities/SaleAlert'

// A request as it arrived: the body still in bytes, because a signature covers them exactly.
export interface RawNotice {
  body: Uint8Array
  headers: Readonly<Record<string, string | string[] | undefined>>
  query: Readonly<Record<string, unknown>>
}

// 'off': the platform is not set up here. 'forged': the signature does not match. 'unreadable': a
// field the app needs is missing or strange, and guessing it could open a course to the wrong
// person. 'ignored': a notice about something else (a boleto printed, a card refused).
export type ReadNotice = { kind: 'off' } | { kind: 'forged' } | { kind: 'ignored' } | ({ kind: 'unreadable' } & Omit<UnreadableNotice, 'platform'>) | { kind: 'sale'; notice: SaleNotice }

// One per sales platform.
export interface ISaleNoticeReader {
  readonly platform: NoticePlatform
  read(notice: RawNotice): ReadNotice
}
